import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { QUOTE_STATUS_META } from "../lib/format";
import {
  SERVICE_TYPE_LABELS,
  buildCustomersCsv,
  buildExcelCsv,
  buildOrdersCsv,
  buildProductsCsv,
  buildQuotesCsv,
  buildStockMovementsCsv,
  getExportFilename,
} from "../lib/csv-export";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("Excel CSV export & CWE-1236 formula neutralization (Phần 07)", () => {
  test("buildExcelCsv prefixes UTF-8 BOM, joins CRLF, and neutralizes formula triggers", () => {
    const csv = buildExcelCsv(
      ["Cột A", "Cột B"],
      [
        ["=HYPERLINK(\"http://evil\")", "+1+1"],
        ["-cmd|'/C calc'!A0", "@SUM(1+1)"],
        ["\tTAB", "Bình thường \"NCC\""],
      ]
    );
    assert.ok(csv.startsWith("\uFEFF"), "CSV must start with UTF-8 BOM for Vietnamese Excel");
    assert.ok(csv.includes("\r\n"));
    assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"")"'));
    assert.ok(csv.includes('"\'+1+1"'));
    assert.ok(csv.includes('"\'-cmd|\'/C calc\'!A0"'));
    assert.ok(csv.includes('"\'@SUM(1+1)"'));
    assert.ok(csv.includes('"\'\tTAB"'));
    assert.ok(csv.includes('"Bình thường ""NCC"""'));
  });

  test("all 5 dataset CSV builders output integer VND and safe formulas", () => {
    const ordersCsv = buildOrdersCsv([
      {
        order_code: "NAT-001",
        created_at: "2026-04-01T08:00:00Z",
        status: "paid",
        customer_name: "=evil()",
        phone: "0901234567",
        email: null,
        address: "Bình Dương",
        company_name: "Công ty A",
        tax_code: "3700123456",
        total_vnd: 15_500_000,
        total_amount: 15_500_000,
        bank_ref: "FT26091001",
        reconciled_amount_vnd: 15_500_000,
        note: null,
      },
    ]);
    assert.ok(ordersCsv.includes('"Đã thanh toán"'));
    assert.ok(ordersCsv.includes('"\'=evil()"'));
    assert.ok(ordersCsv.includes('"15500000"'));

    const quotesCsv = buildQuotesCsv([
      {
        request_code: "SC-99AABB",
        created_at: "2026-04-02T09:00:00Z",
        status: "repairing",
        service_type: "sua-chua",
        customer_name: "Xưởng Cơ Khí A",
        phone: "0912345678",
        assigned_to_email: "kt@nat.vn",
        quoted_amount_vnd: 4_200_000,
        diagnosis_summary: "Hỏng board servo",
      },
    ]);
    assert.ok(quotesCsv.includes('"Đang sửa chữa"'));
    assert.ok(quotesCsv.includes('"Sửa chữa CNC"'));
    assert.ok(quotesCsv.includes('"4200000"'));

    const productsCsv = buildProductsCsv([
      {
        id: 12,
        sku: "SV-01",
        name: "Driver Fanuc",
        slug: "driver-fanuc",
        category: "linh-kien",
        price_vnd: 8_900_000,
        is_contact_price: false,
        quantity: 2,
        low_stock_threshold: 3,
        is_published: true,
        is_featured: false,
      },
    ]);
    assert.ok(productsCsv.includes('"Linh kiện"'));
    assert.ok(productsCsv.includes('"8900000"'));

    const invCsv = buildStockMovementsCsv([
      {
        created_at: "2026-04-02T10:00:00Z",
        product_name: "Driver Fanuc",
        sku: "SV-01",
        movement_type: "in_purchase",
        quantity_delta: 5,
        quantity_before: 1,
        quantity_after: 6,
        unit_cost_vnd: 6_500_000,
        reference_code: "PO-2026-01",
        reason: "Nhập lô tháng 4",
        note: "",
        created_by_email: "kho@nat.vn",
      },
    ]);
    assert.ok(invCsv.includes('"Nhập mua hàng"'));
    assert.ok(invCsv.includes('"6500000"'));

    const custCsv = buildCustomersCsv([
      {
        phone: "0901234567",
        customer_name: "Anh Nam",
        email: "nam@example.com",
        address: "Đồng Nai",
        company_name: "Cơ Khí Nam",
        tax_code: "3600112233",
        customer_group: "factory",
        internal_note: "",
        orders_count: 3,
        quotes_count: 1,
        total_spent_vnd: 45_000_000,
        last_activity_at: "2026-04-02T10:00:00Z",
      },
    ]);
    assert.ok(custCsv.includes('"Nhà máy / KCN"'));
    assert.ok(custCsv.includes('"45000000"'));

    assert.equal(getExportFilename("quotes", "2026-04-02T10:00:00Z"), "bao-gia-sua-chua-nat-cnc-2026-04-02.csv");
  });

  test("quote statuses and service labels remain complete", () => {
    assert.equal(Object.keys(QUOTE_STATUS_META).length, 9);
    for (const key of ["sua-chua", "bao-duong", "gia-cong", "linh-kien", "khac"]) {
      assert.ok(SERVICE_TYPE_LABELS[key], `Missing label for ${key}`);
    }
  });
});

describe("Migration 012 & API/UI contracts for quotes, posts, export (Phần 07)", () => {
  test("migration 012 is strictly additive, idempotent, and secures quote_status_history with RLS", () => {
    const sql = readProjectFile("supabase/migrations/012_quotes_repair_workflow.sql");
    const nonComment = sql
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");

    assert.ok(!/\bDROP\s+TABLE\b/i.test(nonComment));
    assert.ok(!/\bTRUNCATE\b/i.test(nonComment));
    assert.ok(!/\bDELETE\s+FROM\b/i.test(nonComment));
    assert.ok(sql.includes("ADD COLUMN IF NOT EXISTS assigned_to"));
    assert.ok(sql.includes("ADD COLUMN IF NOT EXISTS quoted_amount_vnd BIGINT"));
    assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS public.quote_status_history"));
    assert.ok(sql.includes("ALTER TABLE public.quote_status_history ENABLE ROW LEVEL SECURITY"));
    assert.ok(sql.includes("CÁCH HOÀN TÁC"));
  });

  test("quotes, posts, and export API routes enforce RBAC, audit logging, and safe limits", () => {
    const quotesApi = readProjectFile("app/api/admin/quotes/route.ts");
    assert.ok(quotesApi.includes('requireAdminApi("quotes:read")'));
    assert.ok(quotesApi.includes('requireAdminApi("quotes:write")'));
    assert.ok(quotesApi.includes("isSameOriginRequest"));
    assert.ok(quotesApi.includes("quote_status_history"));
    assert.ok(quotesApi.includes("recordAdminAudit"));
    assert.ok(quotesApi.includes("isMissingMigration012Error"));

    const exportApi = readProjectFile("app/api/admin/export/route.ts");
    assert.ok(exportApi.includes("EXPORT_MAX_ROWS = 2000"));
    assert.ok(exportApi.includes("requireAdminApi(EXPORT_PERMISSIONS[type])"));
    assert.ok(exportApi.includes("recordAdminAudit"));
    assert.ok(exportApi.includes('"X-Content-Type-Options": "nosniff"'));

    const postsApi = readProjectFile("app/api/admin/posts/route.ts");
    assert.ok(postsApi.includes("toggle_publish"));
    assert.ok(postsApi.includes('status === "published"'));
    assert.ok(postsApi.includes('status === "draft"'));
    assert.ok(postsApi.includes("recordAdminAudit"));
    assert.ok(postsApi.includes("revalidatePostPaths"));
  });

  test("admin UI separates Quotes & Posts panels cleanly with submit locks and export links", () => {
    const dashboard = readProjectFile("components/admin/AdminDashboardClient.tsx");
    assert.ok(dashboard.includes("AdminQuotesPanel"));
    assert.ok(dashboard.includes("AdminPostsPanel"));
    assert.ok(dashboard.includes("/api/admin/export?type=products"));
    assert.ok(dashboard.includes("/api/admin/orders/export"));

    const quotesPanel = readProjectFile("components/admin/AdminQuotesPanel.tsx");
    assert.ok(quotesPanel.includes("/api/admin/export?"));
    assert.ok(quotesPanel.includes("QuoteDetailModal"));

    const quoteModal = readProjectFile("components/admin/QuoteDetailModal.tsx");
    assert.ok(quoteModal.includes("lockRef"));
    assert.ok(quoteModal.includes("quoted_amount_vnd"));
    assert.ok(quoteModal.includes("diagnosis_summary"));

    const postsPanel = readProjectFile("components/admin/AdminPostsPanel.tsx");
    assert.ok(postsPanel.includes("toggle_publish"));
    assert.ok(postsPanel.includes("Xác nhận xóa"));
    assert.ok(!postsPanel.includes("window.alert"));

    const postModal = readProjectFile("components/admin/PostEditorModal.tsx");
    assert.ok(postModal.includes("lockRef"));
    assert.ok(postModal.includes("/160 ký tự"));
  });
});
