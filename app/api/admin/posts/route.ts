export const runtime = "nodejs";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/format";
import { isSafeUrl, sanitizePostHtml, looksLikeHtml } from "@/lib/sanitize";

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

function revalidatePostPaths(slug?: string) {
  revalidatePath("/");
  revalidatePath("/kien-thuc");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/kien-thuc/${slug}`);
}

export async function GET() {
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(300);

  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được danh sách bài viết." }, { status: 500 });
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

  const parsed = postSchema.extend({ id: z.string().uuid() }).safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật chưa hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const cleanContent = looksLikeHtml(v.content) ? sanitizePostHtml(v.content) : v.content;
  const slug = slugify(v.slug || v.title) || `bai-viet-${v.id.slice(0, 8)}`;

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
    return NextResponse.json({ success: false, error: "Không cập nhật được bài viết." }, { status: 500 });
  }

  revalidatePostPaths(data?.slug);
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

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ success: false, error: "Thiếu ID bài viết." }, { status: 400 });
  }

  const { error } = await supabase.from("posts").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ success: false, error: "Không xóa được bài viết." }, { status: 500 });
  }

  revalidatePostPaths();
  return NextResponse.json({ success: true });
}
