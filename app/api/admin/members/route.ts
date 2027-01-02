export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";

const updateMemberSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["owner", "sales", "warehouse", "accountant", "technician"]),
  isActive: z.boolean(),
});

export async function GET() {
  const { response } = await requireAdminApi("members:manage");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const { data, error } = await supabase
    .from("admins")
    .select("user_id, email, role, is_active, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { success: false, error: "Không tải được danh sách tài khoản quản trị." },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true, items: data || [] });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("members:manage");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const parsed = updateMemberSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Dữ liệu cập nhật thành viên chưa hợp lệ." },
      { status: 400 }
    );
  }

  const { userId, role, isActive } = parsed.data;

  // Prevent owner from locking or demoting themselves out of the system
  if (userId === admin.userId && (!isActive || role !== "owner")) {
    return NextResponse.json(
      { success: false, error: "Không thể tự khóa hoặc tự hạ quyền tài khoản đang đăng nhập." },
      { status: 400 }
    );
  }

  const { data: prev } = await supabase
    .from("admins")
    .select("user_id, email, role, is_active")
    .eq("user_id", userId)
    .maybeSingle();

  if (!prev) {
    return NextResponse.json(
      { success: false, error: "Không tìm thấy tài khoản quản trị." },
      { status: 404 }
    );
  }

  const { data, error } = await supabase
    .from("admins")
    .update({ role, is_active: isActive })
    .eq("user_id", userId)
    .select("user_id, email, role, is_active, created_at")
    .single();

  if (error) {
    return NextResponse.json(
      {
        success: false,
        error: "Không cập nhật được vai trò (kiểm tra migration 010 đã chạy chưa).",
      },
      { status: 500 }
    );
  }

  await recordAdminAudit({
    actor: admin,
    action: "member.update_role",
    entityType: "admin_member",
    entityId: userId,
    before: { role: prev.role, is_active: prev.is_active },
    after: { role: data.role, is_active: data.is_active },
  });

  return NextResponse.json({ success: true, item: data });
}
