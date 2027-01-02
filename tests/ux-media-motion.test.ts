import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sanitizePostHtml } from "../lib/sanitize";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("Loading skeletons & double-submit protection (Phần 03 Bước 1)", () => {
  test("key customer and admin routes provide loading.tsx skeletons", () => {
    const loadingRoutes = [
      "app/dich-vu/[slug]/loading.tsx",
      "app/da-luu/loading.tsx",
      "app/tra-cuu-don/loading.tsx",
    ];
    for (const rel of loadingRoutes) {
      assert.ok(existsSync(join(ROOT, rel)), `Missing ${rel}`);
    }
    const pageSkeletons = readProjectFile("components/ui/PageSkeletons.tsx");
    assert.ok(pageSkeletons.includes("ServiceAreaSkeleton"));
    assert.ok(pageSkeletons.includes("OrderLookupSkeleton"));
    assert.ok(pageSkeletons.includes("SavedListsSkeleton"));
  });

  test("Button supports loading state with aria-busy and spinner", () => {
    const primitives = readProjectFile("components/ui/Primitives.tsx");
    assert.ok(primitives.includes("loading?: boolean"));
    assert.ok(primitives.includes("loadingText?: string"));
    assert.ok(primitives.includes("aria-busy"));
    assert.ok(primitives.includes("disabled || loading"));
    assert.ok(primitives.includes("Loader2"));
  });

  test("critical forms use synchronous useRef locks against double submission", () => {
    const forms = [
      "components/forms/QuoteForm.tsx",
      "app/thanh-toan/page.tsx",
      "app/tra-cuu-don/page.tsx",
      "components/admin/AdminLoginForm.tsx",
      "components/admin/AdminDashboardClient.tsx",
    ];
    for (const rel of forms) {
      const src = readProjectFile(rel);
      assert.ok(src.includes("useRef"), `${rel} must guard submit with useRef`);
    }
    const adminClient = readProjectFile("components/admin/AdminDashboardClient.tsx");
    assert.ok(adminClient.includes("savingFormRef"));
    assert.ok(adminClient.includes("savingForm"));
  });
});

describe("Cart undo & offline network banner (Phần 03 Bước 2)", () => {
  test("CartContext supports Strict-Mode-safe undo snapshot via itemsRef", () => {
    const src = readProjectFile("app/utils/CartContext.tsx");
    assert.ok(src.includes("itemsRef"));
    assert.ok(src.includes("undoLastAction"));
    assert.ok(src.includes("undoSnapshot"));
    assert.ok(src.includes("Hoàn tác"));
    assert.ok(src.includes("4500"));
    assert.ok(src.includes("bottom-20 md:bottom-6"));
    assert.ok(src.includes("ui-toast-enter"));
  });

  test("NetworkStatusBanner handles offline/reconnect and is mounted in RootLayout", () => {
    const banner = readProjectFile("components/ui/NetworkStatusBanner.tsx");
    assert.ok(banner.includes('window.addEventListener("offline"'));
    assert.ok(banner.includes('window.addEventListener("online"'));
    assert.ok(banner.includes('role="alert"'));
    assert.ok(banner.includes("Dữ liệu bạn đã nhập vẫn được giữ trên máy"));
    assert.ok(banner.includes("Đã kết nối lại mạng"));

    const layout = readProjectFile("app/layout.tsx");
    assert.ok(layout.includes("NetworkStatusBanner"));
  });
});

describe("Image upload pipeline with sharp (Phần 03 Bước 3)", () => {
  test("upload API hardens image input, auto-rotates, converts to WebP, and returns blurDataURL", () => {
    const src = readProjectFile("app/api/admin/upload/route.ts");
    assert.ok(src.includes("isSameOriginRequest"));
    assert.ok(src.includes("requireAdminApi"));
    assert.ok(src.includes("matchesMagicBytes"));
    assert.ok(src.includes("MAX_INPUT_PIXELS = 40_000_000"));
    assert.ok(src.includes('failOn: "error"'));
    assert.ok(src.includes(".rotate()"));
    assert.ok(src.includes(".webp({ quality: 82 })"));
    assert.ok(src.includes("blurDataURL"));
    assert.ok(!src.includes(".withMetadata("), "must strip EXIF/GPS metadata by default");
  });

  test("AdminImageUploader supports drag-and-drop, XHR progress, retry, and cleanup", () => {
    const src = readProjectFile("components/admin/AdminImageUploader.tsx");
    assert.ok(src.includes("resizeImageForUpload"));
    assert.ok(src.includes("XMLHttpRequest"));
    assert.ok(src.includes("xhr.upload.onprogress"));
    assert.ok(src.includes("onDrop"));
    assert.ok(src.includes("Thử lại"));
    assert.ok(src.includes("URL.revokeObjectURL"));
  });
});

describe("Image CLS safety & HTML sanitization (Phần 03 Bước 4)", () => {
  test("sanitizePostHtml keeps valid dimensions, sets lazy/async/sizes, and drops unsafe imgs", () => {
    const html = sanitizePostHtml(
      '<p>Hi</p><img src="https://example.com/cnc.webp" alt="CNC" width="800" height="500" onerror="alert(1)"><img src="javascript:alert(1)" alt="bad"><img src="/img/diagram.png" width="99999" height="-5">'
    );
    assert.ok(html.includes('src="https://example.com/cnc.webp"'));
    assert.ok(html.includes('width="800"'));
    assert.ok(html.includes('height="500"'));
    assert.ok(html.includes('loading="lazy"'));
    assert.ok(html.includes('decoding="async"'));
    assert.ok(html.includes('sizes="(max-width: 896px) 100vw, 800px"'));
    assert.ok(!html.includes("onerror"));
    assert.ok(!html.includes("javascript:"));
    assert.ok(!html.includes('alt="bad"'), "unsafe img must be completely removed");
    assert.ok(html.includes('src="/img/diagram.png"'));
    assert.ok(!html.includes("99999"));
    assert.ok(!html.includes("-5"));
  });

  test("article detail page applies article-content class for embedded image aspect ratio", () => {
    const article = readProjectFile("app/kien-thuc/[slug]/page.tsx");
    assert.ok(article.includes("article-content"));

    const css = readProjectFile("app/globals.css");
    assert.ok(css.includes(".article-content img"));
    assert.ok(css.includes("aspect-ratio: 16 / 10"));
    assert.ok(css.includes("object-fit: contain"));
  });

  test("only above-the-fold LCP images declare priority and quote thumbnails define sizes", () => {
    const quoteModal = readProjectFile("components/admin/QuoteDetailModal.tsx");
    assert.ok(quoteModal.includes('sizes="80px"'));
    assert.ok(quoteModal.includes("aspect-square"));

    const hero = readProjectFile("app/page.tsx");
    assert.ok(hero.includes("priority"));
    const postCardImg = hero.slice(hero.indexOf("aspect-[16/10]"));
    assert.ok(!postCardImg.includes("priority"), "below-the-fold homepage post cards must not use priority");
  });
});

describe("CSS-only motion & View Transitions (Phần 03 Bước 5)", () => {
  test("globals.css defines GPU-only keyframes, View Transitions, and reduced-motion override", () => {
    const css = readProjectFile("app/globals.css");
    assert.ok(css.includes("--ease-ui:"));
    assert.ok(css.includes("--dur-ui: 200ms"));
    assert.ok(css.includes(".ui-toast-enter"));
    assert.ok(css.includes(".ui-panel-enter"));
    assert.ok(css.includes(".ui-drawer-enter"));
    assert.ok(css.includes("@view-transition"));
    assert.ok(css.includes("navigation: auto;"));
    assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"));
    assert.ok(css.includes("navigation: none;"));
  });

  test("SiteHeader uses ui-panel-enter for search bar and MobileMenuDrawer uses ui-drawer-enter", () => {
    const header = readProjectFile("components/layout/SiteHeader.tsx");
    assert.ok(header.includes("ui-panel-enter"));
    const drawer = readProjectFile("components/layout/MobileMenuDrawer.tsx");
    assert.ok(drawer.includes("ui-drawer-enter"));
  });
});
