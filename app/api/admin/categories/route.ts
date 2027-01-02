export const runtime = "nodejs";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/format";
import { getCategoryMutationTags, invalidateCacheTags } from "@/lib/cache-tags";
import { recordAdminAudit } from "@/lib/audit-log";

function revalidateCategoryPaths() {
  revalidatePath("/");
  revalidatePath("/mua-ban");
  revalidatePath("/linh-kien");
  invalidateCacheTags(getCategoryMutationTags());
}

const categorySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(120).optional(),
  parent_group: z.enum(["mua-ban", "linh-kien", "dich-vu"]),
  description: z.string().max(400).optional().default(""),
  sort_order: z.number().int().min(0).max(9999).default(0),
  is_active: z.boolean().default(true),
});

export async function GET() {
  const { response } = await requireAdminApi("categories:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được danh mục." }, { status: 500 });
  }

  return NextResponse.json({ success: true, items: data || [] });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("categories:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = categorySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu danh mục không hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const { data, error } = await supabase
    .from("categories")
    .insert({
      name: v.name,
      slug: slugify(v.slug || v.name),
      parent_group: v.parent_group,
      description: v.description,
      sort_order: v.sort_order,
      is_active: v.is_active,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: "Không tạo được danh mục (slug có thể bị trùng)." }, { status: 409 });
  }

  revalidateCategoryPaths();
  await recordAdminAudit({
    actor: admin,
    action: "category.create",
    entityType: "category",
    entityId: String(data?.id ?? ""),
    after: { name: data?.name, slug: data?.slug, parent_group: data?.parent_group },
  });
  return NextResponse.json({ success: true, item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("categories:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = categorySchema.extend({ id: z.string().uuid() }).safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const { data, error } = await supabase
    .from("categories")
    .update({
      name: v.name,
      slug: slugify(v.slug || v.name),
      parent_group: v.parent_group,
      description: v.description,
      sort_order: v.sort_order,
      is_active: v.is_active,
    })
    .eq("id", v.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: "Không cập nhật được danh mục." }, { status: 500 });
  }

  revalidateCategoryPaths();
  await recordAdminAudit({
    actor: admin,
    action: "category.update",
    entityType: "category",
    entityId: String(data?.id ?? v.id),
    after: { name: data?.name, slug: data?.slug, parent_group: data?.parent_group },
  });
  return NextResponse.json({ success: true, item: data });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("categories:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ success: false, error: "Thiếu ID danh mục." }, { status: 400 });
  }

  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ success: false, error: "Không xóa được danh mục." }, { status: 500 });
  }

  revalidateCategoryPaths();
  await recordAdminAudit({
    actor: admin,
    action: "category.delete",
    entityType: "category",
    entityId: String(id),
  });
  return NextResponse.json({ success: true });
}
