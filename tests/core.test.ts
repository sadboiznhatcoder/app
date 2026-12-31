import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  csvCell,
  formatProductPrice,
  formatVnd,
  getPurchasablePriceVnd,
  normalizePhone,
  removeVietnameseTones,
  slugify,
  VN_PHONE_REGEX,
} from "../lib/format";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  redactPiiForAi,
  stripReasoningBlocks,
} from "../lib/ai-utils";
import { isSafeUrl, safeJsonLd, sanitizePostHtml } from "../lib/sanitize";
import { SITE_CONFIG } from "../lib/site-config";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("Price formatting & purchasability rules", () => {
  test("formatVnd formats integer VND amounts with Vietnamese locale", () => {
    const formatted = formatVnd(1250000);
    assert.ok(formatted.includes("1.250.000"));
    assert.ok(formatted.includes("₫"));
  });

  test("contact-price products cannot be purchased online", () => {
    assert.equal(getPurchasablePriceVnd({ is_contact_price: true, price_vnd: 5000000 }), null);
    assert.equal(getPurchasablePriceVnd({ is_contact_price: false, price_vnd: null }), null);
    assert.equal(getPurchasablePriceVnd({ is_contact_price: false, price_vnd: 0 }), null);
    assert.equal(getPurchasablePriceVnd({ is_contact_price: false, price_vnd: 1234.5 }), null);
    assert.equal(getPurchasablePriceVnd({ is_contact_price: false, price_vnd: 3500000 }), 3500000);
  });

  test("formatProductPrice shows Liên hệ báo giá when no valid numeric price exists", () => {
    assert.equal(
      formatProductPrice({ is_contact_price: true, price_vnd: 1000000, price: "1000000" }),
      "Liên hệ báo giá",
    );
    assert.equal(
      formatProductPrice({ is_contact_price: false, price_vnd: null, price: "Liên hệ" }),
      "Liên hệ báo giá",
    );
    assert.ok(
      formatProductPrice({ is_contact_price: false, price_vnd: 2500000, price: "2.500.000" }).includes(
        "2.500.000",
      ),
    );
  });
});

describe("Phone normalization & Vietnamese slug helpers", () => {
  test("normalizePhone and VN_PHONE_REGEX accept valid Vietnamese mobile numbers", () => {
    assert.equal(normalizePhone("0912.258-461"), "0912258461");
    assert.equal(VN_PHONE_REGEX.test(normalizePhone("0912.258.461")), true);
    assert.equal(VN_PHONE_REGEX.test("0123456789"), false);
    assert.equal(VN_PHONE_REGEX.test("091234567"), false);
  });

  test("removeVietnameseTones and slugify handle đ/Đ and accents", () => {
    assert.equal(removeVietnameseTones("Sửa chữa động cơ Servo"), "Sua chua dong co Servo");
    assert.equal(slugify("Sửa chữa máy CNC tại Hà Nội!"), "sua-chua-may-cnc-tai-ha-noi");
  });
});

describe("AI safety helpers", () => {
  test("default models match verified Groq primary and Gemini fallback", () => {
    assert.equal(DEFAULT_GROQ_MODEL, "openai/gpt-oss-120b");
    assert.equal(DEFAULT_GEMINI_MODEL, "gemini-3.5-flash-lite");
  });

  test("stripReasoningBlocks removes closed and unclosed reasoning tags", () => {
    assert.equal(stripReasoningBlocks("<think>internal notes</think>Xin chào"), "Xin chào");
    assert.equal(stripReasoningBlocks("<reasoning>step 1</reasoning>\nTrả lời ngắn"), "Trả lời ngắn");
    assert.equal(stripReasoningBlocks("Kiểm tra nguồn<think>unclosed chain"), "Kiểm tra nguồn");
  });

  test("redactPiiForAi masks Vietnamese phone numbers and emails", () => {
    const out1 = redactPiiForAi("Liên hệ 0912.258.461 hoặc test.user@example.com để báo giá");
    assert.ok(!out1.includes("0912.258.461"));
    assert.ok(!out1.includes("test.user@example.com"));
    assert.ok(out1.includes("[sđt-đã-ẩn]"));
    assert.ok(out1.includes("[email-đã-ẩn]"));

    const out2 = redactPiiForAi("Số khác: +84 987 654 321 hoặc 0987654321");
    assert.ok(!out2.includes("987 654 321"));
    assert.ok(!out2.includes("0987654321"));
  });
});

describe("XSS, JSON-LD, URL & CSV injection guards", () => {
  test("sanitizePostHtml removes script tags, event handlers, and javascript URLs", () => {
    const dirty =
      '<h2>Tiêu đề</h2><p onclick="alert(1)">Nội dung</p><script>alert(2)</script><a href="javascript:alert(3)">Link xấu</a><a href="https://tailieucnc.xyz">Link tốt</a>';
    const clean = sanitizePostHtml(dirty);
    assert.ok(!clean.includes("<script"));
    assert.ok(!clean.includes("onclick"));
    assert.ok(!clean.includes("javascript:"));
    assert.ok(clean.includes("<h2>Tiêu đề</h2>"));
    assert.ok(clean.includes('href="https://tailieucnc.xyz"'));
  });

  test("isSafeUrl allows relative/http(s)/mailto/tel and blocks javascript/data", () => {
    assert.equal(isSafeUrl("https://tailieucnc.xyz/sua-chua"), true);
    assert.equal(isSafeUrl("/sua-chua"), true);
    assert.equal(isSafeUrl("tel:0912258461"), true);
    assert.equal(isSafeUrl("javascript:alert(1)"), false);
    assert.equal(isSafeUrl("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeUrl("//evil.example/x"), false);
  });

  test("safeJsonLd escapes '<' to prevent breaking out of script tags", () => {
    const out = safeJsonLd({ name: "</script><script>alert(1)</script>" });
    assert.ok(!out.includes("</script>"));
    assert.ok(out.includes("\\u003c/script>"));
  });

  test("csvCell neutralizes spreadsheet formula injection", () => {
    assert.equal(csvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
    assert.equal(csvCell("+123"), `"'+123"`);
    assert.equal(csvCell("-50"), `"'-50"`);
    assert.equal(csvCell("@SUM(A1)"), `"'@SUM(A1)"`);
    assert.equal(csvCell('Tên "A"'), `"Tên ""A"""`);
  });
});

describe("VietQR config integrity", () => {
  test("preserves exact original MB Bank account information", () => {
    assert.equal(SITE_CONFIG.vietQr.bankCode, "MB");
    assert.equal(SITE_CONFIG.vietQr.accountNumber, "86886688686686");
    assert.equal(SITE_CONFIG.vietQr.accountName, "N.A.T AUTOMATION");
  });
});

describe("Server security & idempotency contracts", () => {
  test("orders API enforces idempotencyKey and server-side atomic RPC", () => {
    const src = readProjectFile("app/api/orders/route.ts");
    assert.ok(src.includes("idempotencyKey"));
    assert.ok(src.includes("create_order_atomic"));
  });

  test("all privileged admin CRUD/upload routes enforce requireAdminApi()", () => {
    const routes = [
      "app/api/admin/products/route.ts",
      "app/api/admin/categories/route.ts",
      "app/api/admin/posts/route.ts",
      "app/api/admin/orders/route.ts",
      "app/api/admin/quotes/route.ts",
      "app/api/admin/upload/route.ts",
    ];
    for (const rel of routes) {
      const src = readProjectFile(rel);
      assert.ok(src.includes("requireAdminApi"), `${rel} must call requireAdminApi`);
    }
  });

  test("server-only guard is present on privileged server helpers", () => {
    const files = [
      "lib/supabase/server.ts",
      "lib/auth.ts",
      "lib/rate-limit.ts",
      "lib/notify.ts",
      "lib/gemini.ts",
    ];
    for (const rel of files) {
      const src = readProjectFile(rel);
      assert.ok(src.includes('import "server-only"'), `${rel} must import server-only`);
    }
  });

  test("admin dashboard page protects access server-side", () => {
    const src = readProjectFile("app/admin/dashboard/page.tsx");
    assert.ok(src.includes("requireAdminPage"));
  });
});
