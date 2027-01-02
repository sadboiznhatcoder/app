export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { getAccountingTaxSettings } from "@/lib/accounting-server";
import { calculateVatBreakdown, normalizeVatRate } from "@/lib/tax-documents";
import {
  buildAccountingVatLedgerCsv,
  getAccountingLedgerFilename,
  type AccountingVatLedgerRow,
} from "@/lib/csv-export";

const EXPORT_MAX_ROWS = 2000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(raw: string): boolean {
  if (!DATE_RE.test(raw)) return false;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw;
}

function getDefaultMonthRange(): { fromDate: string; toDate: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const lastDay = String(new Date(year, now.getMonth() + 1, 0).getDate()).padStart(2, "0");
  return {
    fromDate: `${year}-${month}-01`,
    toDate: `${year}-${month}-${lastDay}`,
  };
}

interface RawLedgerOrderRow {
  order_code: string;
  document_no?: string | null;
  created_at: string;
  status: string;
  customer_name: string;
  company_name?: string | null;
  tax_code?: string | null;
  subtotal_vnd?: number | null;
  vat_amount_vnd?: number | null;
  vat_rate_pct?: number | null;
  price_includes_vat?: boolean | null;
  total_vnd?: number | null;
  total_amount?: number | string | null;
  reconciled_amount_vnd?: number | null;
  bank_ref?: string | null;
  einvoice_status?: string | null;
  einvoice_series?: string | null;
  einvoice_number?: string | null;
  einvoice_issued_at?: string | null;
}

export async function GET(request: Request) {
  const { admin, response } = await requireAdminApi();
  if (response || !admin) return response;

  if (!hasPermission(admin.role, "orders:reconcile") && !hasPermission(admin.role, "settings:write")) {
    return NextResponse.json(
      { success: false, error: "Chỉ Chủ hệ thống hoặc Kế toán được phép xuất bảng kê thuế GTGT." },
      { status: 403 }
    );
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const defaults = getDefaultMonthRange();
  const fromDate = searchParams.get("from")?.trim() || defaults.fromDate;
  const toDate = searchParams.get("to")?.trim() || defaults.toDate;
  const scope = searchParams.get("scope")?.trim() || "paid_or_done";

  if (!isValidIsoDate(fromDate) || !isValidIsoDate(toDate)) {
    return NextResponse.json(
      { success: false, error: "Khoảng ngày không hợp lệ (định dạng YYYY-MM-DD)." },
      { status: 400 }
    );
  }
  if (fromDate > toDate) {
    return NextResponse.json(
      { success: false, error: "Ngày bắt đầu không được lớn hơn ngày kết thúc." },
      { status: 400 }
    );
  }

  const startIso = `${fromDate}T00:00:00+07:00`;
  const endIso = `${toDate}T23:59:59.999+07:00`;

  const m014Cols: string =
    "order_code, document_no, created_at, status, customer_name, company_name, tax_code, subtotal_vnd, vat_amount_vnd, vat_rate_pct, price_includes_vat, total_vnd, total_amount, reconciled_amount_vnd, bank_ref, einvoice_status, einvoice_series, einvoice_number, einvoice_issued_at";
  const m013Cols: string =
    "order_code, document_no, created_at, status, customer_name, company_name, tax_code, subtotal_vnd, vat_amount_vnd, vat_rate_pct, price_includes_vat, total_vnd, total_amount, reconciled_amount_vnd, bank_ref";
  const baseCols: string =
    "order_code, created_at, status, customer_name, company_name, tax_code, total_vnd, total_amount";

  const runQuery = async (cols: string, allowEinvoiceFilter: boolean) => {
    let query = supabase
      .from("orders")
      .select(cols)
      .gte("created_at", startIso)
      .lte("created_at", endIso)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(EXPORT_MAX_ROWS);

    if (scope === "paid_or_done") {
      query = query.in("status", ["paid", "shipped", "completed"]);
    } else if (scope === "issued" && allowEinvoiceFilter) {
      query = query.eq("einvoice_status", "issued");
    } else if (scope === "pending" || scope === "cancelled") {
      query = query.eq("status", scope);
    }

    return query;
  };

  let res = await runQuery(m014Cols, true);
  if (res.error?.message?.includes("column")) {
    res = await runQuery(m013Cols, false);
    if (res.error?.message?.includes("column")) {
      res = await runQuery(baseCols, false);
    }
  }

  if (res.error) {
    return NextResponse.json(
      { success: false, error: "Không thể xuất bảng kê bán hàng & thuế GTGT." },
      { status: 500 }
    );
  }

  const { settings: taxSettings } = await getAccountingTaxSettings(supabase);
  const rawRows = (res.data || []) as unknown as RawLedgerOrderRow[];

  const ledgerRows: AccountingVatLedgerRow[] = rawRows.map((o) => {
    const totalVnd = Math.max(
      0,
      Math.round(typeof o.total_vnd === "number" ? o.total_vnd : Number(o.total_amount ?? 0))
    );
    const vatRatePct = normalizeVatRate(o.vat_rate_pct, taxSettings.defaultVatRate);

    let subtotalVnd = typeof o.subtotal_vnd === "number" ? Math.max(0, Math.round(o.subtotal_vnd)) : -1;
    let vatAmountVnd = typeof o.vat_amount_vnd === "number" ? Math.max(0, Math.round(o.vat_amount_vnd)) : -1;

    if (subtotalVnd < 0 || vatAmountVnd < 0 || subtotalVnd + vatAmountVnd !== totalVnd) {
      const breakdown = calculateVatBreakdown(
        totalVnd,
        vatRatePct,
        typeof o.price_includes_vat === "boolean" ? o.price_includes_vat : taxSettings.priceIncludesVat
      );
      subtotalVnd = breakdown.subtotalVnd;
      vatAmountVnd = totalVnd - subtotalVnd;
    }

    return {
      order_code: o.order_code,
      document_no: o.document_no ?? null,
      created_at: o.created_at,
      status: o.status,
      customer_name: o.customer_name,
      company_name: o.company_name ?? null,
      tax_code: o.tax_code ?? null,
      subtotal_vnd: subtotalVnd,
      vat_rate_pct: vatRatePct,
      vat_amount_vnd: vatAmountVnd,
      total_vnd: totalVnd,
      reconciled_amount_vnd:
        typeof o.reconciled_amount_vnd === "number" ? o.reconciled_amount_vnd : null,
      bank_ref: o.bank_ref ?? null,
      einvoice_status: o.einvoice_status ?? null,
      einvoice_series: o.einvoice_series ?? null,
      einvoice_number: o.einvoice_number ?? null,
      einvoice_issued_at: o.einvoice_issued_at ?? null,
    };
  });

  const csvBody = buildAccountingVatLedgerCsv(ledgerRows);
  const filename = getAccountingLedgerFilename(fromDate, toDate);

  await recordAdminAudit({
    actor: admin,
    action: "accounting_export.csv",
    entityType: "orders",
    entityId: filename,
    after: { fromDate, toDate, scope, rowCount: ledgerRows.length },
    note: `Xuất bảng kê VAT từ ${fromDate} đến ${toDate} (${ledgerRows.length} dòng)`,
  });

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
