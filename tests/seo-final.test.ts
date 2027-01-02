import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_OG_IMAGE,
  buildAbsoluteUrl,
  buildBreadcrumbSchema,
  buildPageMetadata,
  buildWebsiteSchema,
  stripHtmlForMeta,
} from "../lib/seo";
import { SITE_CONFIG } from "../lib/site-config";
import robots from "../app/robots";
import manifest from "../app/manifest";

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("Phần 10 — Helper SEO & dữ liệu có cấu trúc (lib/seo.ts)", () => {
  it("stripHtmlForMeta loại bỏ HTML/entity và cắt gọn đúng biên từ", () => {
    const cleaned = stripHtmlForMeta(
      "<p>Sửa <strong>máy CNC</strong> &amp; cung cấp&nbsp;linh kiện   servo Fanuc chính hãng.</p>",
      158
    );
    assert.equal(cleaned, "Sửa máy CNC & cung cấp linh kiện servo Fanuc chính hãng.");

    const longText = "Từ khóa kỹ thuật máy phay tiện CNC Fanuc Siemens Mitsubishi ".repeat(5);
    const trimmed = stripHtmlForMeta(longText, 90);
    assert.equal(trimmed.length <= 90, true);
    assert.equal(trimmed.endsWith("…"), true);
  });

  it("buildAbsoluteUrl chuẩn hóa URL tuyệt đối đúng SITE_CONFIG.siteUrl", () => {
    assert.equal(buildAbsoluteUrl("/"), SITE_CONFIG.siteUrl);
    assert.equal(buildAbsoluteUrl("/mua-ban"), `${SITE_CONFIG.siteUrl}/mua-ban`);
    assert.equal(buildAbsoluteUrl("bao-gia"), `${SITE_CONFIG.siteUrl}/bao-gia`);
    assert.equal(buildAbsoluteUrl("https://cdn.example.com/a.webp"), "https://cdn.example.com/a.webp");
  });

  it("buildPageMetadata trả đủ canonical, OpenGraph, Twitter và chặn ảnh không an toàn", () => {
    const meta = buildPageMetadata({
      title: "Driver Servo Fanuc",
      description: "<p>Bán và sửa <b>driver</b> Fanuc.</p>",
      pathname: "/san-pham/driver-servo-fanuc",
      image: "javascript:alert(1)",
    });

    assert.equal(meta.title, "Driver Servo Fanuc");
    assert.equal(meta.description, "Bán và sửa driver Fanuc.");
    assert.equal(meta.alternates?.canonical, `${SITE_CONFIG.siteUrl}/san-pham/driver-servo-fanuc`);
    assert.equal(meta.openGraph?.url, `${SITE_CONFIG.siteUrl}/san-pham/driver-servo-fanuc`);
    assert.equal(meta.openGraph?.siteName, SITE_CONFIG.brandName);
    const ogImages = Array.isArray(meta.openGraph?.images) ? meta.openGraph.images : [];
    assert.equal((ogImages[0] as { url?: string })?.url, DEFAULT_OG_IMAGE);
    assert.equal(meta.twitter?.images && (meta.twitter.images as string[])[0], DEFAULT_OG_IMAGE);
  });

  it("buildBreadcrumbSchema và buildWebsiteSchema sinh JSON-LD chuẩn Schema.org", () => {
    const crumb = buildBreadcrumbSchema([
      { name: "Trang chủ", pathname: "/" },
      { name: "Linh kiện", pathname: "/linh-kien" },
    ]);
    assert.equal(crumb["@type"], "BreadcrumbList");
    assert.equal(crumb.itemListElement.length, 2);
    assert.equal(crumb.itemListElement[0].position, 1);
    assert.equal(crumb.itemListElement[1].item, `${SITE_CONFIG.siteUrl}/linh-kien`);

    const site = buildWebsiteSchema();
    assert.equal(site["@type"], "WebSite");
    assert.equal(site.url, SITE_CONFIG.siteUrl);
    assert.equal(
      site.potentialAction.target.urlTemplate,
      `${SITE_CONFIG.siteUrl}/linh-kien?q={search_term_string}`
    );
  });
});

describe("Phần 10 — Hợp đồng SEO toàn site, manifest, robots, sitemap & bàn giao", () => {
  it("robots.txt, sitemap.xml và manifest.ts đồng bộ, không xung đột URL noindex", () => {
    const robotsCfg = robots();
    assert.equal(robotsCfg.sitemap, `${SITE_CONFIG.siteUrl}/sitemap.xml`);
    const rules = Array.isArray(robotsCfg.rules) ? robotsCfg.rules : [robotsCfg.rules];
    const disallowed = rules.flatMap((r) =>
      Array.isArray(r.disallow) ? r.disallow : r.disallow ? [r.disallow] : []
    );
    for (const blocked of ["/admin", "/api", "/thanh-toan", "/tra-cuu-don"]) {
      assert.equal(disallowed.includes(blocked), true, `robots.ts thiếu disallow ${blocked}`);
    }

    const sitemapSrc = read("app/sitemap.ts");
    for (const excluded of ["/tra-cuu-don", "/admin", "/thanh-toan", "/da-luu", "/api"]) {
      assert.equal(sitemapSrc.includes(`"${excluded}"`), false);
      assert.equal(sitemapSrc.includes(`/${excluded.slice(1)}\``), false);
    }

    const manifestCfg = manifest();
    assert.equal(manifestCfg.short_name, SITE_CONFIG.shortName);
    assert.equal(manifestCfg.theme_color, "#0B4F8A");
    assert.equal(manifestCfg.lang, "vi");

    const ogStats = fs.statSync(path.join(ROOT, "public/og-image.png"));
    assert.equal(ogStats.size > 10_000, true);
  });

  it("layout gốc và trang động gắn JSON-LD qua safeJsonLd, không bịa rating/review giả", () => {
    const layoutSrc = read("app/layout.tsx");
    assert.equal(layoutSrc.includes("buildWebsiteSchema"), true);
    assert.equal(layoutSrc.includes("localBusinessSchema"), true);
    assert.equal(layoutSrc.includes("safeJsonLd(localBusinessSchema)"), true);
    assert.equal(layoutSrc.includes("safeJsonLd(websiteSchema)"), true);

    const dynamicPages = [
      "app/san-pham/[slug]/page.tsx",
      "app/kien-thuc/[slug]/page.tsx",
      "app/dich-vu/[slug]/page.tsx",
    ];
    for (const file of dynamicPages) {
      const src = read(file);
      assert.equal(src.includes("buildPageMetadata"), true, `${file} thiếu buildPageMetadata`);
      assert.equal(src.includes("buildBreadcrumbSchema"), true, `${file} thiếu buildBreadcrumbSchema`);
      assert.equal(src.includes("safeJsonLd"), true, `${file} thiếu safeJsonLd`);
      assert.equal(/aggregateRating|reviewCount/i.test(src), false, `${file} chứa review/rating giả`);
    }
  });

  it("10 trang tĩnh chính đều dùng buildPageMetadata", () => {
    const staticPages = [
      "app/bao-gia/page.tsx",
      "app/bao-duong/page.tsx",
      "app/gioi-thieu/page.tsx",
      "app/lien-he/page.tsx",
      "app/kien-thuc/page.tsx",
      "app/chinh-sach/bao-hanh/page.tsx",
      "app/chinh-sach/doi-tra/page.tsx",
      "app/chinh-sach/van-chuyen/page.tsx",
      "app/chinh-sach/dieu-khoan/page.tsx",
      "app/chinh-sach/quyen-rieng-tu/page.tsx",
    ];
    for (const file of staticPages) {
      const src = read(file);
      assert.equal(src.includes("buildPageMetadata"), true, `${file} thiếu buildPageMetadata`);
    }
  });

  it("tài liệu bàn giao vận hành liệt kê đủ migrations 001–014 và giữ nguyên VietQR", () => {
    const checklist = read("docs/CHECKLIST_BAN_GIAO_VAN_HANH.md");
    for (let i = 1; i <= 14; i += 1) {
      const prefix = String(i).padStart(3, "0");
      assert.equal(checklist.includes(`${prefix}_`), true, `Thiếu migration ${prefix} trong checklist`);
    }
    assert.equal(checklist.includes("EINVOICE_PROVIDER_WEBHOOK_URL"), true);
    assert.equal(checklist.includes("RESEND_API_KEY"), true);
    assert.equal(checklist.includes("TELEGRAM_BOT_TOKEN"), true);
    assert.equal(checklist.includes("a.user_id"), true);

    assert.equal(SITE_CONFIG.vietQr.bankCode, "MB");
    assert.equal(SITE_CONFIG.vietQr.accountNumber, "86886688686686");
    assert.equal(SITE_CONFIG.vietQr.accountName, "N.A.T AUTOMATION");
  });
});
