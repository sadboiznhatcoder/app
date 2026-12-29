export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { csvCell, formatDateVi, ORDER_STATUS_META } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

export async function GET(request: Request) {
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const status = new URL(request.url).searchParams.get("status");
  let query = supabase
    .from("orders")
    .select("order_code, created_at, status, customer_name, phone, email, address, company_name, tax_code, total_vnd, total_amount, note")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (status && ["pending", "paid", "shipped", "completed", "cancelled"].includes(status)) {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ success: false, error: "Không thể xuất CSV." }, { status: 500 });
  }

  const header = [
    "Mã đơn",
    "Ngày tạo",
    "Trạng thái",
    "Khách hàng",
    "Điện thoại",
    "Email",
    "Địa chỉ",
    "Công ty",
    "MST",
    "Tổng tiền (VND)",
    "Ghi chú",
  ]
    .map(csvCell)
    .join(",");

  const rows = (data || []).map((o) => {
    const statusLabel = ORDER_STATUS_META[o.status as OrderStatus]?.label || o.status;
    const total = typeof o.total_vnd === "number" ? o.total_vnd : Math.round(Number(o.total_amount || 0));
    return [
      o.order_code,
      formatDateVi(o.created_at, true),
      statusLabel,
      o.customer_name,
      o.phone,
      o.email,
      o.address,
      o.company_name || "",
      o.tax_code || "",
      total,
      o.note || "",
    ]
      .map(csvCell)
      .join(",");
  });

  // Prefix UTF-8 BOM for proper Vietnamese rendering in Excel
  const csvBody = `\uFEFF${[header, ...rows].join("\r\n")}`;
  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="don-hang-nat-cnc-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
