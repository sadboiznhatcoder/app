export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { buildOrdersCsv, getExportFilename } from "@/lib/csv-export";

export async function GET(request: Request) {
  const { admin, response } = await requireAdminApi("orders:read");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const status = new URL(request.url).searchParams.get("status");
  const runQuery = async (withDocAndVat: boolean, withReconcileColumns: boolean) => {
    const cols: string = withDocAndVat
      ? "order_code, document_no, created_at, status, customer_name, phone, email, address, company_name, tax_code, subtotal_vnd, vat_amount_vnd, vat_rate_pct, total_vnd, total_amount, bank_ref, reconciled_amount_vnd, note"
      : withReconcileColumns
        ? "order_code, created_at, status, customer_name, phone, email, address, company_name, tax_code, total_vnd, total_amount, bank_ref, reconciled_amount_vnd, note"
        : "order_code, created_at, status, customer_name, phone, email, address, company_name, tax_code, total_vnd, total_amount, note";
    let query = supabase
      .from("orders")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(2000);

    if (status && ["pending", "paid", "shipped", "completed", "cancelled"].includes(status)) {
      query = query.eq("status", status);
    }
    return query;
  };

  let { data, error } = await runQuery(true, true);
  if (error?.message?.includes("column")) {
    const retry010 = await runQuery(false, true);
    data = retry010.data;
    error = retry010.error;
  }
  if (error?.message?.includes("bank_ref") || error?.message?.includes("reconciled_amount_vnd")) {
    const retry = await runQuery(false, false);
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return NextResponse.json({ success: false, error: "Không thể xuất CSV." }, { status: 500 });
  }

  const items = (data || []) as unknown as Parameters<typeof buildOrdersCsv>[0];
  const csvBody = buildOrdersCsv(items);

  await recordAdminAudit({
    actor: admin,
    action: "export.csv",
    entityType: "orders",
    entityId: status || "all",
    after: { rowCount: items.length },
    note: status ? `Xuất CSV đơn hàng (${status})` : "Xuất CSV đơn hàng",
  });

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${getExportFilename("orders")}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
