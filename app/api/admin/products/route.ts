export const runtime = "nodejs";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/format";
import { isSafeUrl } from "@/lib/sanitize";
import { getProductMutationTags, invalidateCacheTags } from "@/lib/cache-tags";
import { recordAdminAudit } from "@/lib/audit-log";
import {
  buildPaginatedResult,
  escapeLikePattern,
  normalizePagination,
  sanitizeSearchQuery,
  tokenizeUnaccentSearch,
} from "@/lib/catalog-query";

const specSchema = z.object({
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(200),
});

const productSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(2, "Tên sản phẩm tối thiểu 2 ký tự").max(200),
  slug: z.string().trim().max(220).optional(),
  sku: z.string().trim().max(80).optional().nullable(),
  category: z.string().trim().min(1).max(80),
  category_id: z.string().uuid().optional().nullable(),
  description: z.string().max(8000).optional().default(""),
  specs: z.array(specSchema).max(40).optional().default([]),
  price_vnd: z.number().int().positive().max(100_000_000_000).optional().nullable(),
  is_contact_price: z.boolean().default(false),
  quantity: z.number().int().min(0).max(1_000_000).default(0),
  images: z
    .array(z.string().trim().refine((u) => isSafeUrl(u), "URL ảnh không hợp lệ"))
    .max(12)
    .optional()
    .default([]),
  is_published: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  vat_rate_pct: z.union([z.literal(0), z.literal(8), z.literal(10)]).nullable().optional().default(null),
});

function revalidateProductPaths(slug?: string, category?: string, oldSlug?: string, oldCategory?: string) {
  revalidatePath("/");
  revalidatePath("/mua-ban");
  revalidatePath("/linh-kien");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/san-pham/${slug}`);
  if (oldSlug && oldSlug !== slug) revalidatePath(`/san-pham/${oldSlug}`);

  const tags = [
    ...getProductMutationTags(slug, category),
    ...(oldSlug || oldCategory ? getProductMutationTags(oldSlug, oldCategory) : []),
  ];
  invalidateCacheTags(tags);
}

export async function GET(request: Request) {
  const { response } = await requireAdminApi("products:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const { page, pageSize, from, to } = normalizePagination(
    Number(searchParams.get("page") || 1),
    Number(searchParams.get("pageSize") || 25),
    25,
    100
  );
  const category = searchParams.get("category")?.trim() || "";
  const rawQ = searchParams.get("q") || "";
  const tokens = tokenizeUnaccentSearch(rawQ);
  const safeFallbackQ = escapeLikePattern(sanitizeSearchQuery(rawQ));

  const runQuery = async (useSearchText: boolean) => {
    let query = supabase
      .from("products")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (category === "mua-ban" || category === "linh-kien") {
      query = query.eq("category", category);
    }

    if (tokens.length > 0 && useSearchText) {
      for (const token of tokens) {
        query = query.ilike("search_text", `%${token}%`);
      }
    } else if (safeFallbackQ) {
      query = query.or(`name.ilike.%${safeFallbackQ}%,sku.ilike.%${safeFallbackQ}%`);
    }

    return query;
  };

  let { data, error, count } = await runQuery(true);
  if (error?.message?.includes("search_text")) {
    const retry = await runQuery(false);
    data = retry.data;
    error = retry.error;
    count = retry.count;
  }

  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được danh sách sản phẩm." }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    ...buildPaginatedResult(data || [], count, page, pageSize),
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("products:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = productSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu sản phẩm chưa hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const priceVnd = v.is_contact_price ? null : v.price_vnd ?? null;
  if (!v.is_contact_price && (!priceVnd || priceVnd <= 0)) {
    return NextResponse.json(
      { success: false, error: "Nhập giá nguyên dương (VND) hoặc bật chế độ 'Liên hệ báo giá'." },
      { status: 400 }
    );
  }

  const baseSlug = slugify(v.slug || v.name) || `san-pham-${Date.now()}`;
  const basePayload = {
    name: v.name,
    slug: baseSlug,
    sku: v.sku || null,
    category: v.category,
    category_id: v.category_id || null,
    description: v.description,
    specs: v.specs,
    price_vnd: priceVnd,
    is_contact_price: v.is_contact_price,
    price: v.is_contact_price ? "Liên hệ" : String(priceVnd),
    quantity: v.quantity,
    images: v.images,
    is_published: v.is_published,
    is_featured: v.is_featured,
  };
  const fullPayload = { ...basePayload, vat_rate_pct: v.vat_rate_pct ?? null };

  let { data, error } = await supabase.from("products").insert(fullPayload).select().single();
  if (error?.message?.includes("vat_rate_pct")) {
    if (v.vat_rate_pct !== null && v.vat_rate_pct !== undefined) {
      return NextResponse.json(
        { success: false, error: "Chưa áp dụng migration 013_document_sequences_and_tax.sql để đặt thuế suất riêng." },
        { status: 503 }
      );
    }
    const retry = await supabase.from("products").insert(basePayload).select().single();
    data = retry.data;
    error = retry.error;
  }
  if (error) {
    if (error.message.includes("duplicate") || error.message.includes("unique")) {
      return NextResponse.json({ success: false, error: "Slug sản phẩm đã tồn tại." }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: "Không thể thêm sản phẩm." }, { status: 500 });
  }

  revalidateProductPaths(data?.slug, data?.category);
  await recordAdminAudit({
    actor: admin,
    action: "product.create",
    entityType: "product",
    entityId: String(data?.id ?? ""),
    after: {
      name: data?.name,
      slug: data?.slug,
      price_vnd: data?.price_vnd,
      quantity: data?.quantity,
      vat_rate_pct: data?.vat_rate_pct ?? null,
    },
  });
  return NextResponse.json({ success: true, item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("products:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = productSchema.extend({ id: z.number().int().positive() }).safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật chưa hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const priceVnd = v.is_contact_price ? null : v.price_vnd ?? null;
  if (!v.is_contact_price && (!priceVnd || priceVnd <= 0)) {
    return NextResponse.json(
      { success: false, error: "Nhập giá nguyên dương (VND) hoặc bật 'Liên hệ báo giá'." },
      { status: 400 }
    );
  }

  const basePayload = {
    name: v.name,
    slug: slugify(v.slug || v.name) || `san-pham-${v.id}`,
    sku: v.sku || null,
    category: v.category,
    category_id: v.category_id || null,
    description: v.description,
    specs: v.specs,
    price_vnd: priceVnd,
    is_contact_price: v.is_contact_price,
    price: v.is_contact_price ? "Liên hệ" : String(priceVnd),
    quantity: v.quantity,
    images: v.images,
    is_published: v.is_published,
    is_featured: v.is_featured,
  };
  const fullPayload = { ...basePayload, vat_rate_pct: v.vat_rate_pct ?? null };

  const { data: prev } = await supabase
    .from("products")
    .select("slug, category")
    .eq("id", v.id)
    .maybeSingle();

  let { data, error } = await supabase.from("products").update(fullPayload).eq("id", v.id).select().single();
  if (error?.message?.includes("vat_rate_pct")) {
    if (v.vat_rate_pct !== null && v.vat_rate_pct !== undefined) {
      return NextResponse.json(
        { success: false, error: "Chưa áp dụng migration 013_document_sequences_and_tax.sql để đặt thuế suất riêng." },
        { status: 503 }
      );
    }
    const retry = await supabase.from("products").update(basePayload).eq("id", v.id).select().single();
    data = retry.data;
    error = retry.error;
  }
  if (error) {
    return NextResponse.json({ success: false, error: "Không thể cập nhật sản phẩm." }, { status: 500 });
  }

  revalidateProductPaths(data?.slug, data?.category, prev?.slug, prev?.category);
  await recordAdminAudit({
    actor: admin,
    action: "product.update",
    entityType: "product",
    entityId: String(data?.id ?? v.id),
    before: prev,
    after: {
      name: data?.name,
      slug: data?.slug,
      price_vnd: data?.price_vnd,
      quantity: data?.quantity,
      vat_rate_pct: data?.vat_rate_pct ?? null,
    },
  });
  return NextResponse.json({ success: true, item: data });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("products:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, error: "ID sản phẩm không hợp lệ." }, { status: 400 });
  }

  const { data: deleted, error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .select("slug, category")
    .maybeSingle();
  if (error) {
    return NextResponse.json({ success: false, error: "Không thể xóa sản phẩm." }, { status: 500 });
  }

  revalidateProductPaths(deleted?.slug, deleted?.category);
  await recordAdminAudit({
    actor: admin,
    action: "product.delete",
    entityType: "product",
    entityId: String(id),
    before: deleted,
  });
  return NextResponse.json({ success: true });
}
