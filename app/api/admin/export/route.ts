export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import type { AdminPermission } from "@/lib/rbac";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { buildCustomerDirectory } from "@/lib/customer-crm";
import { escapeLikePattern, sanitizeSearchQuery } from "@/lib/catalog-query";
import {
  buildCustomersCsv,
  buildOrdersCsv,
  buildProductsCsv,
  buildQuotesCsv,
  buildStockMovementsCsv,
  getExportFilename,
} from "@/lib/csv-export";
import type { ExportDatasetType } from "@/lib/types";

const EXPORT_MAX_ROWS = 2000;

const EXPORT_PERMISSIONS: Record<ExportDatasetType, AdminPermission> = {
  orders: "orders:read",
  quotes: "quotes:read",
  products: "products:read",
  inventory: "inventory:read",
  customers: "customers:read",
};

function parseDatasetType(raw: string | null): ExportDatasetType | null {
  if (
    raw === "orders" ||
    raw === "quotes" ||
    raw === "products" ||
    raw === "inventory" ||
    raw === "customers"
  ) {
    return raw;
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = parseDatasetType(searchParams.get("type"));
  if (!type) {
    return NextResponse.json(
      { success: false, error: "Loại dữ liệu xuất Excel không hợp lệ." },
      { status: 400 }
    );
  }

  const { admin, response } = await requireAdminApi(EXPORT_PERMISSIONS[type]);
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  let csvBody = "";
  let rowCount = 0;

  if (type === "orders") {
    const status = searchParams.get("status")?.trim() || "";
    const runOrders = async (withDocAndVat: boolean, withReconcileColumns: boolean) => {
      const cols: string = withDocAndVat
        ? "order_code, document_no, created_at, status, customer_name, phone, email, address, company_name, tax_code, subtotal_vnd, vat_amount_vnd, vat_rate_pct, total_vnd, total_amount, bank_ref, reconciled_amount_vnd, note"
        : withReconcileColumns
          ? "order_code, created_at, status, customer_name, phone, email, address, company_name, tax_code, total_vnd, total_amount, bank_ref, reconciled_amount_vnd, note"
          : "order_code, created_at, status, customer_name, phone, email, address, company_name, tax_code, total_vnd, total_amount, note";
      let query = supabase
        .from("orders")
        .select(cols)
        .order("created_at", { ascending: false })
        .limit(EXPORT_MAX_ROWS);
      if (["pending", "paid", "shipped", "completed", "cancelled"].includes(status)) {
        query = query.eq("status", status);
      }
      return query;
    };

    let res = await runOrders(true, true);
    if (res.error?.message?.includes("column")) {
      res = await runOrders(false, true);
    }
    if (res.error?.message?.includes("bank_ref") || res.error?.message?.includes("reconciled_amount_vnd")) {
      res = await runOrders(false, false);
    }
    if (res.error) {
      return NextResponse.json({ success: false, error: "Không thể xuất danh sách đơn hàng." }, { status: 500 });
    }
    const items = (res.data || []) as unknown as Parameters<typeof buildOrdersCsv>[0];
    rowCount = items.length;
    csvBody = buildOrdersCsv(items);
  } else if (type === "quotes") {
    const status = searchParams.get("status")?.trim() || "";
    const serviceType = searchParams.get("serviceType")?.trim() || "";
    const runQuotes = async (withDocNo: boolean, withWorkflowCols: boolean) => {
      const cols: string = withWorkflowCols
        ? `${withDocNo ? "request_code, document_no" : "request_code"}, created_at, status, service_type, customer_name, phone, company_name, area, controller, alarm_code, assigned_to_email, quoted_amount_vnd, scheduled_at, diagnosis_summary, admin_note`
        : "request_code, created_at, status, service_type, customer_name, phone, company_name, area, controller, alarm_code, admin_note";
      let query = supabase
        .from("quote_requests")
        .select(cols)
        .order("created_at", { ascending: false })
        .limit(EXPORT_MAX_ROWS);
      if (status) query = query.eq("status", status);
      if (serviceType) query = query.eq("service_type", serviceType);
      return query;
    };

    let res = await runQuotes(true, true);
    if (res.error?.message?.includes("document_no")) {
      res = await runQuotes(false, true);
    }
    if (res.error?.message?.includes("assigned_to") || res.error?.message?.includes("quoted_amount_vnd")) {
      res = await runQuotes(false, false);
    }
    if (res.error) {
      return NextResponse.json({ success: false, error: "Không thể xuất yêu cầu báo giá." }, { status: 500 });
    }
    const items = (res.data || []) as unknown as Parameters<typeof buildQuotesCsv>[0];
    rowCount = items.length;
    csvBody = buildQuotesCsv(items);
  } else if (type === "products") {
    const category = searchParams.get("category")?.trim() || "";
    const safeQ = escapeLikePattern(sanitizeSearchQuery(searchParams.get("q") || undefined));
    const runProducts = async (withVat: boolean, withThreshold: boolean) => {
      const cols = [
        "id, sku, name, slug, category, price_vnd",
        withVat ? "vat_rate_pct" : null,
        "is_contact_price, quantity",
        withThreshold ? "low_stock_threshold" : null,
        "is_published, is_featured, updated_at",
      ]
        .filter(Boolean)
        .join(", ");
      let query = supabase
        .from("products")
        .select(cols)
        .order("created_at", { ascending: false })
        .limit(EXPORT_MAX_ROWS);
      if (category === "mua-ban" || category === "linh-kien") {
        query = query.eq("category", category);
      }
      if (safeQ) {
        query = query.or(`name.ilike.%${safeQ}%,sku.ilike.%${safeQ}%`);
      }
      return query;
    };

    let res = await runProducts(true, true);
    if (res.error?.message?.includes("vat_rate_pct")) {
      res = await runProducts(false, true);
    }
    if (res.error?.message?.includes("low_stock_threshold")) {
      res = await runProducts(false, false);
    }
    if (res.error) {
      return NextResponse.json({ success: false, error: "Không thể xuất danh sách sản phẩm." }, { status: 500 });
    }
    const items = (res.data || []) as unknown as Parameters<typeof buildProductsCsv>[0];
    rowCount = items.length;
    csvBody = buildProductsCsv(items);
  } else if (type === "inventory") {
    const runInventory = async (withDocNo: boolean) => {
      const cols: string = withDocNo
        ? "created_at, document_no, product_name, sku, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost_vnd, reference_code, reason, note, created_by_email"
        : "created_at, product_name, sku, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost_vnd, reference_code, reason, note, created_by_email";
      return supabase
        .from("stock_movements")
        .select(cols)
        .order("created_at", { ascending: false })
        .limit(EXPORT_MAX_ROWS);
    };

    let res = await runInventory(true);
    if (res.error?.message?.includes("document_no") && !res.error.message.includes("stock_movements")) {
      res = await runInventory(false);
    }

    if (res.error) {
      const missing = res.error.message.includes("stock_movements") || res.error.message.includes("does not exist");
      return NextResponse.json(
        {
          success: false,
          error: missing
            ? "Chưa áp dụng migration 011_inventory_ledger_and_customers.sql để xuất thẻ kho."
            : "Không thể xuất sổ kho.",
        },
        { status: missing ? 503 : 500 }
      );
    }
    const items = (res.data || []) as unknown as Parameters<typeof buildStockMovementsCsv>[0];
    rowCount = items.length;
    csvBody = buildStockMovementsCsv(items);
  } else {
    const q = searchParams.get("q") || "";
    const group = searchParams.get("group") || "";
    const [ordersRes, quotesRes, crmRes] = await Promise.all([
      supabase
        .from("orders")
        .select("phone, customer_name, email, address, company_name, tax_code, total_amount, total_vnd, status, created_at")
        .order("created_at", { ascending: false })
        .range(0, EXPORT_MAX_ROWS - 1),
      supabase
        .from("quote_requests")
        .select("phone, customer_name, email, company_name, area, created_at")
        .order("created_at", { ascending: false })
        .range(0, EXPORT_MAX_ROWS - 1),
      supabase
        .from("customers")
        .select("phone, customer_name, email, address, company_name, tax_code, customer_group, internal_note, updated_at")
        .order("updated_at", { ascending: false })
        .range(0, EXPORT_MAX_ROWS - 1),
    ]);

    if (ordersRes.error && quotesRes.error) {
      return NextResponse.json({ success: false, error: "Không thể xuất danh bạ khách hàng." }, { status: 500 });
    }

    const items = buildCustomerDirectory({
      orders: ordersRes.data || [],
      quotes: quotesRes.data || [],
      crmRows: crmRes.error ? [] : crmRes.data || [],
      q,
      group,
    }).slice(0, EXPORT_MAX_ROWS);

    rowCount = items.length;
    csvBody = buildCustomersCsv(items);
  }

  await recordAdminAudit({
    actor: admin,
    action: "export.csv",
    entityType: type,
    entityId: getExportFilename(type),
    after: { rowCount },
    note: `Xuất Excel (CSV) bảng ${type}`,
  });

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${getExportFilename(type)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
