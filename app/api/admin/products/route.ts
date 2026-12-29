export const runtime = "nodejs";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/format";
import { isSafeUrl } from "@/lib/sanitize";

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
});

function revalidateProductPaths(slug?: string) {
  revalidatePath("/");
  revalidatePath("/mua-ban");
  revalidatePath("/linh-kien");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/san-pham/${slug}`);
}

export async function GET() {
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được danh sách sản phẩm." }, { status: 500 });
  }

  return NextResponse.json({ success: true, items: data || [] });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { response } = await requireAdminApi();
  if (response) return response;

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
  const payload = {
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

  const { data, error } = await supabase.from("products").insert(payload).select().single();
  if (error) {
    if (error.message.includes("duplicate") || error.message.includes("unique")) {
      return NextResponse.json({ success: false, error: "Slug sản phẩm đã tồn tại." }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: "Không thể thêm sản phẩm." }, { status: 500 });
  }

  revalidateProductPaths(data?.slug);
  return NextResponse.json({ success: true, item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { response } = await requireAdminApi();
  if (response) return response;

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

  const payload = {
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

  const { data, error } = await supabase.from("products").update(payload).eq("id", v.id).select().single();
  if (error) {
    return NextResponse.json({ success: false, error: "Không thể cập nhật sản phẩm." }, { status: 500 });
  }

  revalidateProductPaths(data?.slug);
  return NextResponse.json({ success: true, item: data });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, error: "ID sản phẩm không hợp lệ." }, { status: 400 });
  }

  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ success: false, error: "Không thể xóa sản phẩm." }, { status: 500 });
  }

  revalidateProductPaths();
  return NextResponse.json({ success: true });
}
