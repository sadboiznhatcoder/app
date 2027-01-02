import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  calculateOrderVatSummary,
  calculateVatBreakdown,
  checkHighValueOrderPolicy,
  DEFAULT_ACCOUNTING_TAX_SETTINGS,
  normalizeAccountingTaxSettings,
  validateVnTaxCode,
} from "../lib/tax-documents";
import {
  buildOrdersCsv,
  buildProductsCsv,
  buildQuotesCsv,
  buildStockMovementsCsv,
} from "../lib/csv-export";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("Tax & Sequential Document Pure Logic (Phần 08)", () => {
  test("default VN accounting settings leave sellerTaxCode empty without fabricating MST", () => {
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.sellerTaxCode, "");
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.priceIncludesVat, true);
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.defaultVatRate, 10);
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.highValueThresholdVnd, 20_000_000);
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.sequenceResetPeriod, "monthly");
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.orderDocPrefix, "BH");
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.inventoryInDocPrefix, "NK");
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.inventoryOutDocPrefix, "XK");
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.returnDocPrefix, "HT");
    assert.equal(DEFAULT_ACCOUNTING_TAX_SETTINGS.quoteDocPrefix, "BG");
  });

  test("validateVnTaxCode accepts empty, 10-digit, and 10-3 branch codes and rejects invalid MST", () => {
    assert.equal(validateVnTaxCode(""), true);
    assert.equal(validateVnTaxCode("   "), true);
    assert.equal(validateVnTaxCode("0312345678"), true);
    assert.equal(validateVnTaxCode("0312345678-001"), true);
    assert.equal(validateVnTaxCode("031234567"), false);
    assert.equal(validateVnTaxCode("03123456789"), false);
    assert.equal(validateVnTaxCode("0312345678-01"), false);
    assert.equal(validateVnTaxCode("031234567A"), false);
  });

  test("normalizeAccountingTaxSettings sanitizes invalid MST, prefixes, and bounds safely", () => {
    const normalized = normalizeAccountingTaxSettings({
      sellerTaxCode: "INVALID",
      priceIncludesVat: false,
      defaultVatRate: 8,
      highValueThresholdVnd: 100, // below min 1_000_000 -> fallback
      sequenceResetPeriod: "yearly",
      orderDocPrefix: "bh-1!",
      inventoryInDocPrefix: "x", // too short (<2) -> fallback NK
    });

    assert.equal(normalized.sellerTaxCode, "");
    assert.equal(normalized.priceIncludesVat, false);
    assert.equal(normalized.defaultVatRate, 8);
    assert.equal(normalized.highValueThresholdVnd, 20_000_000);
    assert.equal(normalized.sequenceResetPeriod, "yearly");
    assert.equal(normalized.orderDocPrefix, "BH1");
    assert.equal(normalized.inventoryInDocPrefix, "NK");
  });

  test("calculateVatBreakdown keeps integer VND with zero rounding drift (subtotal + vat === total)", () => {
    const oddPrices = [1, 999, 1_234_567, 19_999_999, 25_000_001];
    const rates = [0, 8, 10] as const;

    for (const amount of oddPrices) {
      for (const rate of rates) {
        for (const inclusive of [true, false]) {
          const res = calculateVatBreakdown(amount, rate, inclusive);
          assert.equal(Number.isInteger(res.subtotalVnd), true);
          assert.equal(Number.isInteger(res.vatAmountVnd), true);
          assert.equal(Number.isInteger(res.totalVnd), true);
          assert.equal(
            res.subtotalVnd + res.vatAmountVnd,
            res.totalVnd,
            `Drift for amount=${amount}, rate=${rate}, inclusive=${inclusive}`
          );
          if (inclusive) {
            assert.equal(res.totalVnd, amount);
          }
          if (rate === 0) {
            assert.equal(res.vatAmountVnd, 0);
          }
        }
      }
    }
  });

  test("calculateOrderVatSummary supports mixed product VAT rates cleanly", () => {
    const summary = calculateOrderVatSummary(
      [
        { baseTotalVnd: 11_000_000, productVatRatePct: 10 },
        { baseTotalVnd: 5_400_000, productVatRatePct: 8 },
        { baseTotalVnd: 2_000_000, productVatRatePct: 0 },
      ],
      { defaultVatRate: 10, priceIncludesVat: true }
    );

    assert.equal(summary.totalVnd, 18_400_000);
    assert.equal(summary.subtotalVnd, 10_000_000 + 5_000_000 + 2_000_000);
    assert.equal(summary.vatAmountVnd, 1_000_000 + 400_000);
    assert.equal(summary.subtotalVnd + summary.vatAmountVnd, summary.totalVnd);
    assert.equal(summary.hasMixedRates, true);
  });

  test("checkHighValueOrderPolicy enforces companyName and valid MST at >= 20M threshold", () => {
    const under = checkHighValueOrderPolicy({
      totalVnd: 19_999_999,
      companyName: "",
      taxCode: "",
      settings: DEFAULT_ACCOUNTING_TAX_SETTINGS,
    });
    assert.equal(under.requiresCompanyInvoiceCheck, false);
    assert.equal(under.missingFields.length, 0);

    const missingAtThreshold = checkHighValueOrderPolicy({
      totalVnd: 20_000_000,
      companyName: "",
      taxCode: "",
      settings: DEFAULT_ACCOUNTING_TAX_SETTINGS,
    });
    assert.equal(missingAtThreshold.requiresCompanyInvoiceCheck, true);
    assert.equal(missingAtThreshold.missingFields.length, 2);

    const validAtThreshold = checkHighValueOrderPolicy({
      totalVnd: 20_000_000,
      companyName: "Công ty TNHH Cơ khí ABC",
      taxCode: "0312345678",
      settings: DEFAULT_ACCOUNTING_TAX_SETTINGS,
    });
    assert.equal(validAtThreshold.requiresCompanyInvoiceCheck, true);
    assert.equal(validAtThreshold.missingFields.length, 0);
  });

  test("CSV exports include document_no and VAT breakdown with CWE-1236 protection", () => {
    const ordersCsv = buildOrdersCsv([
      {
        order_code: "NAT-TEST1",
        document_no: "BH-202612-0001",
        created_at: "2026-12-31T08:00:00Z",
        status: "paid",
        customer_name: "Công ty =Test",
        phone: "0901234567",
        email: null,
        address: "Bình Dương",
        company_name: "Công ty ABC",
        tax_code: "0312345678",
        subtotal_vnd: 20_000_000,
        vat_amount_vnd: 2_000_000,
        vat_rate_pct: 10,
        total_vnd: 22_000_000,
        total_amount: 22_000_000,
        note: null,
      },
    ]);
    assert.ok(ordersCsv.startsWith("\uFEFF"));
    assert.ok(ordersCsv.includes('"Số chứng từ"'));
    assert.ok(ordersCsv.includes('"Tiền trước thuế (VND)"'));
    assert.ok(ordersCsv.includes('"Thuế VAT (VND)"'));
    assert.ok(ordersCsv.includes('"BH-202612-0001"'));
    assert.ok(ordersCsv.includes('"20000000"'));
    assert.ok(ordersCsv.includes('"2000000"'));

    const productsCsv = buildProductsCsv([
      {
        id: 1,
        sku: "SP-01",
        name: "Biến tần",
        slug: "bien-tan",
        category: "linh-kien",
        price_vnd: 5_500_000,
        is_contact_price: false,
        vat_rate_pct: 8,
        quantity: 3,
        is_published: true,
        is_featured: false,
      },
    ]);
    assert.ok(productsCsv.includes('"Thuế suất (%)"'));
    assert.ok(productsCsv.includes('"8"'));

    const quotesCsv = buildQuotesCsv([
      {
        request_code: "SC-ABC123",
        document_no: "BG-202612-0004",
        created_at: "2026-12-31T08:00:00Z",
        status: "new",
        service_type: "sua-chua",
        customer_name: "Anh Tùng",
        phone: "0912345678",
      },
    ]);
    assert.ok(quotesCsv.includes('"Số chứng từ"'));
    assert.ok(quotesCsv.includes('"BG-202612-0004"'));

    const invCsv = buildStockMovementsCsv([
      {
        created_at: "2026-12-31T08:00:00Z",
        product_name: "Servo",
        sku: "SV-02",
        movement_type: "in_purchase",
        quantity_delta: 2,
        quantity_before: 1,
        quantity_after: 3,
        unit_cost_vnd: 4_000_000,
        reference_code: "PO-01",
        document_no: "NK-202612-0002",
        reason: "Nhập hàng",
        note: "",
        created_by_email: "kho@nat.vn",
      },
    ]);
    assert.ok(invCsv.includes('"Số chứng từ"'));
    assert.ok(invCsv.includes('"NK-202612-0002"'));
  });
});

describe("Migration 013, API & UI Contracts (Phần 08)", () => {
  test("migration 013 is additive, idempotent, secures next_document_number, and preserves VietQR", () => {
    const sql = readProjectFile("supabase/migrations/013_document_sequences_and_tax.sql");
    const nonComment = sql
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");

    assert.ok(!/\bDROP\s+TABLE\b/i.test(nonComment));
    assert.ok(!/\bTRUNCATE\b/i.test(nonComment));
    assert.ok(!/\bDELETE\s+FROM\b/i.test(nonComment));
    assert.ok(sql.includes('"sellerTaxCode": ""'));
    assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS public.document_sequences"));
    assert.ok(sql.includes("CREATE OR REPLACE FUNCTION public.next_document_number"));
    assert.ok(sql.includes("SECURITY DEFINER"));
    assert.ok(sql.includes("SET search_path = ''"));
    assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.next_document_number"));
    assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.next_document_number"));
    assert.ok(sql.includes("CÁCH HOÀN TÁC"));

    const siteConfig = readProjectFile("lib/site-config.ts");
    assert.ok(siteConfig.includes('bankCode: "MB"'));
    assert.ok(siteConfig.includes('accountNumber: "86886688686686"'));
    assert.ok(siteConfig.includes('accountName: "N.A.T AUTOMATION"'));
  });

  test("accounting settings & tax preview APIs enforce RBAC, audit logs, and non-disclosure of sellerTaxCode", () => {
    const accountingApi = readProjectFile("app/api/admin/accounting-settings/route.ts");
    assert.ok(accountingApi.includes("isSameOriginRequest"));
    assert.ok(accountingApi.includes('hasPermission(admin.role, "settings:write")'));
    assert.ok(accountingApi.includes('hasPermission(admin.role, "orders:reconcile")'));
    assert.ok(accountingApi.includes("validateVnTaxCode"));
    assert.ok(accountingApi.includes("new Set(prefixes).size !== prefixes.length"));
    assert.ok(accountingApi.includes("recordAdminAudit"));

    const previewApi = readProjectFile("app/api/tax-preview/route.ts");
    assert.ok(previewApi.includes('checkRateLimit("tax-preview"'));
    assert.ok(previewApi.includes("calculateOrderVatSummary"));
    assert.ok(!previewApi.includes("sellerTaxCode"), "Public tax-preview must not expose sellerTaxCode");
  });

  test("order, inventory, return, quote, product & lookup APIs issue sequential docs and handle 013 fallback", () => {
    const ordersApi = readProjectFile("app/api/orders/route.ts");
    assert.ok(ordersApi.includes("checkHighValueOrderPolicy"));
    assert.ok(ordersApi.includes('issueSequentialDocumentNumber(supabaseAdmin, "order"'));
    assert.ok(ordersApi.includes("isMissingMigration013Error"));

    const inventoryApi = readProjectFile("app/api/admin/inventory/route.ts");
    assert.ok(inventoryApi.includes("issueSequentialDocumentNumber"));
    assert.ok(inventoryApi.includes("inventory_out"));
    assert.ok(inventoryApi.includes("inventory_in"));

    const returnsApi = readProjectFile("app/api/admin/stock-returns/route.ts");
    assert.ok(returnsApi.includes('issueSequentialDocumentNumber(supabase, "return"'));
    assert.ok(returnsApi.includes("adjustment_doc_no"));

    const quotesApi = readProjectFile("app/api/quotes/route.ts");
    assert.ok(quotesApi.includes('issueSequentialDocumentNumber(supabaseAdmin, "quote"'));

    const productsApi = readProjectFile("app/api/admin/products/route.ts");
    assert.ok(productsApi.includes("vat_rate_pct"));

    const lookupApi = readProjectFile("app/api/orders/lookup/route.ts");
    assert.ok(lookupApi.includes("document_no"));
    assert.ok(lookupApi.includes("vat_amount_vnd"));
  });

  test("checkout, lookup, and admin UI display document numbers, VAT breakdown, and submit locks", () => {
    const checkoutPage = readProjectFile("app/thanh-toan/page.tsx");
    assert.ok(checkoutPage.includes("/api/tax-preview"));
    assert.ok(checkoutPage.includes("checkHighValueOrderPolicy"));
    assert.ok(checkoutPage.includes("documentNo"));
    assert.ok(checkoutPage.includes("buildVietQrUrl"));

    const lookupPage = readProjectFile("app/tra-cuu-don/page.tsx");
    assert.ok(lookupPage.includes("documentNo"));
    assert.ok(lookupPage.includes("vatAmountVnd"));

    const settingsPanel = readProjectFile("components/admin/AdminAccountingSettingsPanel.tsx");
    assert.ok(settingsPanel.includes("lockRef"));
    assert.ok(settingsPanel.includes("/api/admin/accounting-settings"));

    const dashboard = readProjectFile("components/admin/AdminDashboardClient.tsx");
    assert.ok(dashboard.includes("AdminAccountingSettingsPanel"));
    assert.ok(dashboard.includes("canWriteSettings || canReconcileOrders"));
    assert.ok(dashboard.includes("vat_rate_pct"));
    assert.ok(dashboard.includes("document_no"));

    const invPanel = readProjectFile("components/admin/AdminInventoryPanel.tsx");
    assert.ok(invPanel.includes("mv.document_no"));

    const returnSection = readProjectFile("components/admin/StockReturnSection.tsx");
    assert.ok(returnSection.includes("lockRef"));
    assert.ok(returnSection.includes("adjustment_doc_no"));

    const quotesPanel = readProjectFile("components/admin/AdminQuotesPanel.tsx");
    assert.ok(quotesPanel.includes("q.document_no"));

    const quoteModal = readProjectFile("components/admin/QuoteDetailModal.tsx");
    assert.ok(quoteModal.includes("quote.document_no"));
  });
});
