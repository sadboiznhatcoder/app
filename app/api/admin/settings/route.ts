export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";

const settingsSchema = z.object({
  pendingOrderTtlMinutes: z.number().int().min(5, "Tối thiểu 5 phút").max(1440, "Tối đa 1440 phút (24 giờ)"),
  maxPendingOrdersPerPhone: z.number().int().min(1).max(20),
  maxPendingOrdersPerIp: z.number().int().min(1).max(50),
});

const DEFAULTS = {
  pendingOrderTtlMinutes: 45,
  maxPendingOrdersPerPhone: 3,
  maxPendingOrdersPerIp: 5,
};

function parseSettingInt(raw: unknown, fallback: number): number {
  const num = typeof raw === "number" ? raw : Number(raw);
  return Number.isInteger(num) && num > 0 ? num : fallback;
}

export async function GET() {
  const { response } = await requireAdminApi("orders:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("app_settings")
    .select("key, value_json")
    .in("key", [
      "pending_order_ttl_minutes",
      "max_pending_orders_per_phone",
      "max_pending_orders_per_ip",
    ]);

  if (error) {
    return NextResponse.json({ success: true, settings: DEFAULTS, migrationMissing: true });
  }

  const map = new Map<string, unknown>((data || []).map((r) => [r.key, r.value_json]));
  return NextResponse.json({
    success: true,
    settings: {
      pendingOrderTtlMinutes: parseSettingInt(map.get("pending_order_ttl_minutes"), DEFAULTS.pendingOrderTtlMinutes),
      maxPendingOrdersPerPhone: parseSettingInt(map.get("max_pending_orders_per_phone"), DEFAULTS.maxPendingOrdersPerPhone),
      maxPendingOrdersPerIp: parseSettingInt(map.get("max_pending_orders_per_ip"), DEFAULTS.maxPendingOrdersPerIp),
    },
  });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("settings:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Cấu hình không hợp lệ." },
      { status: 400 }
    );
  }

  const rows = [
    {
      key: "pending_order_ttl_minutes",
      value_json: parsed.data.pendingOrderTtlMinutes,
      description: "Thời hạn giữ tồn kho cho đơn chờ thanh toán (phút).",
      updated_by: admin.userId,
    },
    {
      key: "max_pending_orders_per_phone",
      value_json: parsed.data.maxPendingOrdersPerPhone,
      description: "Số đơn chờ thanh toán tối đa cho mỗi số điện thoại.",
      updated_by: admin.userId,
    },
    {
      key: "max_pending_orders_per_ip",
      value_json: parsed.data.maxPendingOrdersPerIp,
      description: "Số đơn chờ thanh toán tối đa cho mỗi địa chỉ IP (đã băm).",
      updated_by: admin.userId,
    },
  ];

  const { error } = await supabase.from("app_settings").upsert(rows, { onConflict: "key" });
  if (error) {
    return NextResponse.json(
      { success: false, error: "Chưa lưu được cấu hình (kiểm tra migration 004 đã chạy chưa)." },
      { status: 500 }
    );
  }

  await recordAdminAudit({
    actor: admin,
    action: "settings.update",
    entityType: "app_settings",
    entityId: "order_limits",
    after: parsed.data,
  });

  return NextResponse.json({ success: true, settings: parsed.data });
}
