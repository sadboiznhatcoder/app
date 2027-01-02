export const runtime = "nodejs";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/format";
import { isSafeUrl, sanitizePostHtml, looksLikeHtml } from "@/lib/sanitize";
import { getPostMutationTags, invalidateCacheTags } from "@/lib/cache-tags";
import { recordAdminAudit } from "@/lib/audit-log";
import {
  buildPaginatedResult,
  escapeLikePattern,
  normalizePagination,
  sanitizeSearchQuery,
  tokenizeUnaccentSearch,
} from "@/lib/catalog-query";

const postSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3, "Tiêu đề tối thiểu 3 ký tự").max(220),
  slug: z.string().trim().max(220).optional(),
  content: z.string().trim().min(10, "Nội dung tối thiểu 10 ký tự").max(60000),
  excerpt: z.string().trim().max(320).optional().default(""),
  meta_description: z.string().trim().max(160).optional().default(""),
  category: z.string().trim().min(1).max(60).default("kien-thuc"),
  image: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((u) => !u || isSafeUrl(u), "URL ảnh không hợp lệ"),
  is_published: z.boolean().default(true),
});

const togglePublishSchema = z.object({
  action: z.literal("toggle_publish"),
  id: z.string().uuid(),
  is_published: z.boolean(),
});

function revalidatePostPaths(slug?: string, oldSlug?: string) {
  revalidatePath("/");
  revalidatePath("/kien-thuc");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/kien-thuc/${slug}`);
  if (oldSlug && oldSlug !== slug) revalidatePath(`/kien-thuc/${oldSlug}`);

  invalidateCacheTags([
    ...getPostMutationTags(slug),
    ...(oldSlug ? getPostMutationTags(oldSlug) : []),
  ]);
}

export async function GET(request: Request) {
  const { response } = await requireAdminApi("posts:read");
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
  const status = searchParams.get("status")?.trim() || "";
  const category = searchParams.get("category")?.trim() || "";
  const rawQ = searchParams.get("q") || "";
  const tokens = tokenizeUnaccentSearch(rawQ);
  const safeFallbackQ = escapeLikePattern(sanitizeSearchQuery(rawQ));

  const runQuery = async (useSearchText: boolean) => {
    let query = supabase
      .from("posts")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (status === "published") {
      query = query.eq("is_published", true);
    } else if (status === "draft") {
      query = query.eq("is_published", false);
    }

    if (category && /^[a-z0-9-]{1,60}$/.test(category)) {
      query = query.eq("category", category);
    }

    if (tokens.length > 0 && useSearchText) {
      for (const token of tokens) {
        query = query.ilike("search_text", `%${token}%`);
      }
    } else if (safeFallbackQ) {
      query = query.or(`title.ilike.%${safeFallbackQ}%,slug.ilike.%${safeFallbackQ}%`);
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
    return NextResponse.json({ success: false, error: "Không tải được danh sách bài viết." }, { status: 500 });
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
  const { admin, response } = await requireAdminApi("posts:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu bài viết không hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const cleanContent = looksLikeHtml(v.content) ? sanitizePostHtml(v.content) : v.content;
  const slug = slugify(v.slug || v.title) || `bai-viet-${Date.now()}`;

  const { data, error } = await supabase
    .from("posts")
    .insert({
      title: v.title,
      slug,
      content: cleanContent,
      excerpt: v.excerpt,
      meta_description: v.meta_description,
      category: v.category,
      image: v.image,
      is_published: v.is_published,
    })
    .select()
    .single();

  if (error) {
    if (error.message.includes("duplicate") || error.message.includes("unique")) {
      return NextResponse.json({ success: false, error: "Slug bài viết đã tồn tại." }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: "Không tạo được bài viết." }, { status: 500 });
  }

  revalidatePostPaths(data?.slug);
  await recordAdminAudit({
    actor: admin,
    action: "post.create",
    entityType: "post",
    entityId: String(data?.id ?? ""),
    after: { title: data?.title, slug: data?.slug, is_published: data?.is_published },
  });
  return NextResponse.json({ success: true, item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("posts:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const rawBody = await request.json().catch(() => null);
  const toggleParsed = togglePublishSchema.safeParse(rawBody);
  if (toggleParsed.success) {
    const { id, is_published } = toggleParsed.data;
    const { data: prev } = await supabase
      .from("posts")
      .select("slug, title, is_published")
      .eq("id", id)
      .maybeSingle();

    if (!prev) {
      return NextResponse.json({ success: false, error: "Không tìm thấy bài viết." }, { status: 404 });
    }

    const { data, error } = await supabase
      .from("posts")
      .update({ is_published })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ success: false, error: "Không cập nhật được trạng thái bài viết." }, { status: 500 });
    }

    revalidatePostPaths(data?.slug, prev.slug);
    await recordAdminAudit({
      actor: admin,
      action: "post.toggle_publish",
      entityType: "post",
      entityId: id,
      before: { is_published: prev.is_published },
      after: { is_published: data?.is_published },
    });
    return NextResponse.json({ success: true, item: data });
  }

  const parsed = postSchema.extend({ id: z.string().uuid() }).safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật chưa hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const cleanContent = looksLikeHtml(v.content) ? sanitizePostHtml(v.content) : v.content;
  const slug = slugify(v.slug || v.title) || `bai-viet-${v.id.slice(0, 8)}`;

  const { data: prev } = await supabase
    .from("posts")
    .select("slug")
    .eq("id", v.id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("posts")
    .update({
      title: v.title,
      slug,
      content: cleanContent,
      excerpt: v.excerpt,
      meta_description: v.meta_description,
      category: v.category,
      image: v.image,
      is_published: v.is_published,
    })
    .eq("id", v.id)
    .select()
    .single();

  if (error) {
    if (error.message.includes("duplicate") || error.message.includes("unique")) {
      return NextResponse.json({ success: false, error: "Slug bài viết đã tồn tại." }, { status: 409 });
    }
    return NextResponse.json({ success: false, error: "Không cập nhật được bài viết." }, { status: 500 });
  }

  revalidatePostPaths(data?.slug, prev?.slug);
  await recordAdminAudit({
    actor: admin,
    action: "post.update",
    entityType: "post",
    entityId: String(data?.id ?? v.id),
    before: prev,
    after: { title: data?.title, slug: data?.slug, is_published: data?.is_published },
  });
  return NextResponse.json({ success: true, item: data });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("posts:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ success: false, error: "ID bài viết không hợp lệ." }, { status: 400 });
  }

  const { data: deleted, error } = await supabase
    .from("posts")
    .delete()
    .eq("id", id)
    .select("slug")
    .maybeSingle();
  if (error) {
    return NextResponse.json({ success: false, error: "Không xóa được bài viết." }, { status: 500 });
  }

  revalidatePostPaths(deleted?.slug);
  await recordAdminAudit({
    actor: admin,
    action: "post.delete",
    entityType: "post",
    entityId: String(id),
    before: deleted,
  });
  return NextResponse.json({ success: true });
}
