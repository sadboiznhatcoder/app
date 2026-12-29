export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

const updateStatusSchema = z.object({
  orderId: z.string().uuid(),
  newStatus: z.enum(["pending", "paid", "shipped", "completed", "cancelled"]),
  note: z.string().trim().max(400).optional().default(""),
});

export async function GET(request: Request) {
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const q = searchParams.get("q")?.trim().toLowerCase() || "";
  const detailId = searchParams.get("id");

  if (detailId) {
    const [{ data: order, error }, { data: history }] = await Promise.all([
      supabase.from("orders").select("*").eq("id", detailId).maybeSingle(),
      supabase
        .from("order_status_history")
        .select("*")
        .eq("order_id", detailId)
        .order("created_at", { ascending: true }),
    ]);
    if (error || !order) {
      return NextResponse.json({ success: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
    }
    return NextResponse.json({ success: true, item: order, history: history || [] });
  }

  let query = supabase
    .from("orders")
    .select("id, order_code, customer_name, phone, email, total_amount, total_vnd, status, company_name, created_at, updated_at, payment_confirmed_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (status && ["pending", "paid", "shipped", "completed", "cancelled"].includes(status)) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được danh sách đơn hàng." }, { status: 500 });
  }

  const items = (data || []).filter((o) => {
    if (!q) return true;
    return (
      String(o.order_code || "").toLowerCase().includes(q) ||
      String(o.customer_name || "").toLowerCase().includes(q) ||
      String(o.phone || "").includes(q)
    );
  });

  return NextResponse.json({ success: true, items });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi();
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = updateStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Trạng thái không hợp lệ." },
      { status: 400 }
    );
  }

  const { data: existing } = await supabase
    .from("orders")
    .select("id, status, payment_confirmed_at")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ success: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
  }

  const updates: Record<string, unknown> = { status: parsed.data.newStatus };
  if (parsed.data.newStatus === "paid" && !existing.payment_confirmed_at) {
    updates.payment_confirmed_at = new Date().toISOString();
    updates.payment_confirmed_by = admin.userId;
  }

  const { error: updateError } = await supabase
    .from("orders")
    .update(updates)
    .eq("id", existing.id);

  if (updateError) {
    return NextResponse.json({ success: false, error: "Không cập nhật được trạng thái đơn." }, { status: 500 });
  }

  await supabase.from("order_status_history").insert({
    order_id: existing.id,
    old_status: existing.status,
    new_status: parsed.data.newStatus,
    changed_by: admin.userId,
    changed_by_email: admin.email,
    note: parsed.data.note || "Quản trị viên cập nhật trạng thái",
  });

  return NextResponse.json({ success: true });
}
