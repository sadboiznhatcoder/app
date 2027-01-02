import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildOrderEinvoiceSnapshot,
  isValidInvoiceNumber,
  isValidInvoiceSeries,
  normalizeInvoiceNumber,
  normalizeInvoiceSeries,
  sanitizeEinvoiceLookupUrl,
  validateSafeProviderWebhookUrl,
} from "../lib/einvoice";
import {
  buildAccountingVatLedgerCsv,
  getAccountingLedgerFilename,
} from "../lib/csv-export";
import { SITE_CONFIG } from "../lib/site-config";

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const stripSqlComments = (sql: string) =>
  sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");

describe("Phần 09 — Helper hóa đơn điện tử thuần (lib/einvoice.ts)", () => {
  it("chuẩn hóa và kiểm tra ký hiệu / số hóa đơn", () => {
    assert.equal(normalizeInvoiceSeries(" 1c26tna!@# "), "1C26TNA");
    assert.equal(normalizeInvoiceNumber(" 0000123 * "), "0000123");
    assert.equal(isValidInvoiceSeries("1C26TNA"), true);
    assert.equal(isValidInvoiceSeries("A1"), false);
    assert.equal(isValidInvoiceNumber("0000123"), true);
    assert.equal(isValidInvoiceNumber(""), false);
  });

  it("chặn XSS trên đường dẫn tra cứu HĐĐT", () => {
    assert.equal(sanitizeEinvoiceLookupUrl("javascript:alert(1)"), "");
    assert.equal(sanitizeEinvoiceLookupUrl("data:text/html,<script>alert(1)</script>"), "");
    assert.equal(sanitizeEinvoiceLookupUrl("file:///etc/passwd"), "");
    assert.equal(sanitizeEinvoiceLookupUrl("ftp://example.com/a"), "");
    assert.equal(
      sanitizeEinvoiceLookupUrl("https://www.meinvoice.vn/tra-cuu/?code=ABC"),
      "https://www.meinvoice.vn/tra-cuu/?code=ABC"
    );
    assert.equal(
      sanitizeEinvoiceLookupUrl("http://einvoice.example.vn/lookup"),
      "http://einvoice.example.vn/lookup"
    );
  });

  it("chặn SSRF trên webhook nhà cung cấp HĐĐT", () => {
    assert.equal(validateSafeProviderWebhookUrl(""), null);
    assert.equal(validateSafeProviderWebhookUrl("http://provider.example.com/hook"), null);
    assert.equal(validateSafeProviderWebhookUrl("https://localhost/hook"), null);
    assert.equal(validateSafeProviderWebhookUrl("https://127.0.0.1/hook"), null);
    assert.equal(validateSafeProviderWebhookUrl("https://10.0.0.5/hook"), null);
    assert.equal(validateSafeProviderWebhookUrl("https://192.168.1.1/hook"), null);
    assert.equal(validateSafeProviderWebhookUrl("https://172.16.0.10/hook"), null);
    assert.equal(validateSafeProviderWebhookUrl("https://169.254.169.254/latest/meta-data"), null);
    assert.equal(validateSafeProviderWebhookUrl("https://internal.local/hook"), null);
    assert.equal(
      validateSafeProviderWebhookUrl("https://api.einvoice-gateway.vn/v1/issue"),
      "https://api.einvoice-gateway.vn/v1/issue"
    );
  });

  it("tạo snapshot hóa đơn không lệch làm tròn nguyên VND và loại MST sai", () => {
    const snap = buildOrderEinvoiceSnapshot({
      customer_name: "Nguyễn Văn A",
      company_name: "Công ty TNHH Cơ khí Thử nghiệm",
      tax_code: "0312345678",
      address: "Tây Ninh",
      email: "a@example.com",
      total_vnd: 1_000_000,
      total_amount: 1_000_000,
      subtotal_vnd: null,
      vat_amount_vnd: null,
      vat_rate_pct: 10,
      price_includes_vat: true,
    });
    assert.equal(snap.subtotalVnd + snap.vatAmountVnd, snap.totalVnd);
    assert.equal(snap.totalVnd, 1_000_000);
    assert.equal(snap.buyerTaxCode, "0312345678");

    const invalidTaxSnap = buildOrderEinvoiceSnapshot({
      customer_name: "Khách lẻ",
      company_name: "",
      tax_code: "INVALID-TAX",
      address: "TP.HCM",
      email: "",
      total_vnd: 500_001,
      total_amount: 500_001,
      subtotal_vnd: 100_000,
      vat_amount_vnd: 100_000,
      vat_rate_pct: 8,
      price_includes_vat: true,
    });
    assert.equal(invalidTaxSnap.buyerTaxCode, "");
    assert.equal(invalidTaxSnap.subtotalVnd + invalidTaxSnap.vatAmountVnd, 500_001);
  });
});

describe("Phần 09 — Bảng kê GTGT CSV chuẩn Excel & chống công thức độc hại", () => {
  it("tạo tên file an toàn và xuất CSV có BOM UTF-8, CRLF, lọc CWE-1236 và dòng TỔNG CỘNG", () => {
    assert.equal(
      getAccountingLedgerFilename("2026-12-01", "2026-12-31"),
      "bang-ke-vat-nat-cnc-2026-12-01_den_2026-12-31.csv"
    );

    const csv = buildAccountingVatLedgerCsv([
      {
        order_code: "NAT-0001",
        document_no: "BH-202612-0001",
        created_at: "2026-12-05T03:00:00.000Z",
        status: "paid",
        customer_name: "=SUM(1,2)",
        company_name: "+CMD|' /C calc'!A0",
        tax_code: "0312345678",
        subtotal_vnd: 1_000_000,
        vat_rate_pct: 10,
        vat_amount_vnd: 100_000,
        total_vnd: 1_100_000,
        reconciled_amount_vnd: 1_100_000,
        bank_ref: "FT261205001",
        einvoice_status: "issued",
        einvoice_series: "1C26TNA",
        einvoice_number: "0000123",
        einvoice_issued_at: "2026-12-05T04:00:00.000Z",
      },
      {
        order_code: "NAT-0002",
        document_no: "BH-202612-0002",
        created_at: "2026-12-06T03:00:00.000Z",
        status: "completed",
        customer_name: "Xưởng CNC An Phú",
        company_name: null,
        tax_code: null,
        subtotal_vnd: 2_000_000,
        vat_rate_pct: 8,
        vat_amount_vnd: 160_000,
        total_vnd: 2_160_000,
        reconciled_amount_vnd: 2_160_000,
        bank_ref: "FT261206002",
        einvoice_status: null,
        einvoice_series: null,
        einvoice_number: null,
        einvoice_issued_at: null,
      },
    ]);

    assert.equal(csv.startsWith("\uFEFF"), true);
    assert.equal(csv.includes("\r\n"), true);
    assert.equal(csv.includes("'+CMD|"), true);
    assert.equal(csv.includes("TỔNG CỘNG"), true);
    assert.equal(csv.includes("3000000"), true);
    assert.equal(csv.includes("260000"), true);
    assert.equal(csv.includes("3260000"), true);
    assert.equal(csv.includes("Đã phát hành"), true);
    assert.equal(csv.includes("Chưa xuất"), true);
  });
});

describe("Phần 09 — Hợp đồng an toàn SQL 014, API, tích hợp tùy chọn & pháp lý", () => {
  it("migration 014 an toàn, idempotent, bật RLS và không có lệnh phá hủy", () => {
    const rawSql = read("supabase/migrations/014_einvoices_and_accounting.sql");
    const activeSql = stripSqlComments(rawSql);
    assert.equal(/DROP\s+TABLE/i.test(activeSql), false);
    assert.equal(/\bTRUNCATE\b/i.test(activeSql), false);
    assert.equal(/\bDELETE\s+FROM\b/i.test(activeSql), false);
    assert.equal(rawSql.includes("CREATE TABLE IF NOT EXISTS public.einvoice_records"), true);
    assert.equal(rawSql.includes("ENABLE ROW LEVEL SECURITY"), true);
    assert.equal(rawSql.includes("idx_einvoice_records_active_serial_unique"), true);
    assert.equal(rawSql.includes("has_admin_role(ARRAY['accountant'])"), true);
  });

  it("biến môi trường tùy chọn (Resend, Telegram, HĐĐT) để trống, không có giá trị giả", () => {
    const envExample = read(".env.example");
    assert.match(envExample, /^EINVOICE_PROVIDER_WEBHOOK_URL=$/m);
    assert.match(envExample, /^EINVOICE_PROVIDER_API_KEY=$/m);

    const notifySrc = read("lib/notify.ts");
    assert.equal(notifySrc.includes("getNotificationIntegrationStatus"), true);
    assert.equal(notifySrc.includes("if (!token || !chatId) return;"), true);
    assert.equal(notifySrc.includes("if (!apiKey || !from || !to) return;"), true);

    const einvoiceServerSrc = read("lib/einvoice-server.ts");
    assert.equal(einvoiceServerSrc.includes('import "server-only"'), true);
    assert.equal(einvoiceServerSrc.includes("validateSafeProviderWebhookUrl"), true);
    assert.equal(einvoiceServerSrc.includes("configured: false"), true);
  });

  it("API /api/admin/einvoices và /api/admin/accounting-export kiểm tra RBAC, audit và header bảo mật", () => {
    const einvoiceApi = read("app/api/admin/einvoices/route.ts");
    assert.equal(einvoiceApi.includes("isSameOriginRequest"), true);
    assert.equal(einvoiceApi.includes('hasPermission(admin.role, "orders:reconcile")'), true);
    assert.equal(einvoiceApi.includes('hasPermission(admin.role, "settings:write")'), true);
    assert.equal(einvoiceApi.includes("recordAdminAudit"), true);
    assert.equal(einvoiceApi.includes("status: 503"), true);
    assert.equal(einvoiceApi.includes("sanitizeEinvoiceLookupUrl"), true);

    const exportApi = read("app/api/admin/accounting-export/route.ts");
    assert.equal(exportApi.includes('hasPermission(admin.role, "orders:reconcile")'), true);
    assert.equal(exportApi.includes('hasPermission(admin.role, "settings:write")'), true);
    assert.equal(exportApi.includes("EXPORT_MAX_ROWS = 2000"), true);
    assert.equal(exportApi.includes("X-Content-Type-Options"), true);
    assert.equal(exportApi.includes("no-store"), true);
    assert.equal(exportApi.includes("recordAdminAudit"), true);
  });

  it("trang điều khoản, footer, sitemap và tra cứu đơn giữ nguyên VietQR và không bịa MST/ĐKKD", () => {
    assert.equal(SITE_CONFIG.vietQr.bankCode, "MB");
    assert.equal(SITE_CONFIG.vietQr.accountNumber, "86886688686686");
    assert.equal(SITE_CONFIG.vietQr.accountName, "N.A.T AUTOMATION");

    const termsPage = read("app/chinh-sach/dieu-khoan/page.tsx");
    assert.equal(termsPage.includes("SITE_CONFIG.vietQr.accountNumber"), true);
    assert.equal(termsPage.includes("20.000.000 đ"), true);
    assert.equal(/GPKD|ĐKKD\s*:\s*\d{8,}/i.test(termsPage), false);

    assert.equal(read("components/layout/SiteFooter.tsx").includes("/chinh-sach/dieu-khoan"), true);
    assert.equal(read("app/sitemap.ts").includes("/chinh-sach/dieu-khoan"), true);
    assert.equal(read("app/tra-cuu-don/page.tsx").includes("sanitizeEinvoiceLookupUrl"), true);
  });

  it("giao diện Admin gắn HĐĐT, trạng thái 'Chưa cấu hình', in chứng từ và xuất bảng kê GTGT", () => {
    const einvoiceUi = read("components/admin/AdminEinvoiceSection.tsx");
    assert.equal(einvoiceUi.includes("chưa cấu hình"), true);
    assert.equal(einvoiceUi.includes("lockRef"), true);
    assert.equal(einvoiceUi.includes("sanitizeEinvoiceLookupUrl"), true);
    assert.equal(/window\.(alert|prompt|confirm)/.test(einvoiceUi), false);

    const overviewUi = read("components/admin/AdminOverviewPanel.tsx");
    assert.equal(overviewUi.includes("Tích hợp tùy chọn"), true);
    assert.equal(overviewUi.includes("Chưa cấu hình"), true);
    assert.equal(overviewUi.includes("Email (Resend)"), true);
    assert.equal(overviewUi.includes("Telegram báo đơn"), true);
    assert.equal(overviewUi.includes("Cổng HĐĐT API"), true);

    const printModal = read("components/admin/PrintableVoucherModal.tsx");
    assert.equal(printModal.includes("Chưa cấu hình"), true);
    assert.equal(printModal.includes("SITE_CONFIG.vietQr.accountNumber"), true);

    assert.equal(read("components/admin/AdminInventoryPanel.tsx").includes("PrintableVoucherModal"), true);
    assert.equal(read("components/admin/QuoteDetailModal.tsx").includes("PrintableVoucherModal"), true);

    const dashboardUi = read("components/admin/AdminDashboardClient.tsx");
    assert.equal(dashboardUi.includes("AdminEinvoiceSection"), true);
    assert.equal(dashboardUi.includes("PrintableVoucherModal"), true);
    assert.equal(dashboardUi.includes("/api/admin/accounting-export"), true);
  });
});
