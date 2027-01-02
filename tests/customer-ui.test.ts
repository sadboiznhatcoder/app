import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CUSTOMER_LISTS_EVENT,
  MAX_COMPARE,
  MAX_FAVORITES,
  MAX_RECENT,
  isValidSavedItem,
} from "../lib/customer-lists";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("Customer lists helpers (Phần 04)", () => {
  test("list caps and sync event match spec", () => {
    assert.equal(MAX_RECENT, 12);
    assert.equal(MAX_FAVORITES, 50);
    assert.equal(MAX_COMPARE, 3);
    assert.equal(CUSTOMER_LISTS_EVENT, "nat:customer-lists-changed");
  });

  test("isValidSavedItem rejects malformed payloads and accepts valid items", () => {
    assert.equal(isValidSavedItem(null), false);
    assert.equal(isValidSavedItem({ id: 0, slug: "a", name: "A" }), false);
    assert.equal(isValidSavedItem({ id: 1.5, slug: "a", name: "A" }), false);
    assert.equal(isValidSavedItem({ id: 1, slug: "", name: "A" }), false);
    assert.equal(isValidSavedItem({ id: 1, slug: "a", name: "" }), false);
    assert.equal(
      isValidSavedItem({
        id: 7,
        slug: "servo-fanuc",
        name: "Động cơ Servo Fanuc",
      }),
      true
    );
  });
});

describe("Header & slide-over mobile drawer (Phần 04 Bước 2)", () => {
  test("MobileMenuDrawer enforces scroll lock, Escape close, focus trap, and /da-luu links", () => {
    const src = readProjectFile("components/layout/MobileMenuDrawer.tsx");
    assert.ok(src.includes("ui-drawer-enter"));
    assert.ok(src.includes('role="dialog"'));
    assert.ok(src.includes('aria-modal="true"'));
    assert.ok(src.includes("document.body.style.overflow = \"hidden\""));
    assert.ok(src.includes('event.key === "Escape"'));
    assert.ok(src.includes('event.key === "Tab"'));
    assert.ok(src.includes("/da-luu?tab=yeu-thich"));
    assert.ok(src.includes("/da-luu?tab=so-sanh"));
    assert.ok(src.includes("tel:${SITE_CONFIG.phoneRaw}"));
  });

  test("SiteHeader links /da-luu with live event sync and separates search from drawer", () => {
    const src = readProjectFile("components/layout/SiteHeader.tsx");
    assert.ok(src.includes("MobileMenuDrawer"));
    assert.ok(src.includes("CUSTOMER_LISTS_EVENT"));
    assert.ok(src.includes('href="/da-luu"'));
    assert.ok(src.includes('event.key === "Escape"'));
    assert.ok(src.includes("whitespace-nowrap shrink-0"));
    assert.ok(src.includes("setMenuOpen(false)"));
    assert.ok(src.includes("setSearchOpen(false)"));
  });
});

describe("Footer, ProductCard, CatalogControls & ProductDetail UX (Phần 04 Bước 3–5)", () => {
  test("SiteFooter includes /da-luu, /kien-thuc, and serviceAreas", () => {
    const src = readProjectFile("components/layout/SiteFooter.tsx");
    assert.ok(src.includes('href="/da-luu"'));
    assert.ok(src.includes('href="/kien-thuc"'));
    assert.ok(src.includes("SITE_CONFIG.serviceAreas"));
  });

  test("ProductCard displays clear stock states without truncation overflow", () => {
    const src = readProjectFile("components/ui/ProductCard.tsx");
    assert.ok(src.includes("Sắp hết"));
    assert.ok(src.includes("Đặt trước"));
    assert.ok(src.includes("Còn ${product.quantity}"));
    assert.ok(src.includes("flex-wrap items-baseline"));
  });

  test("CatalogControls provides mobile filter collapse, active chips, and query sync", () => {
    const src = readProjectFile("components/catalog/CatalogControls.tsx");
    assert.ok(src.includes("filtersOpen"));
    assert.ok(src.includes("aria-expanded={filtersOpen}"));
    assert.ok(src.includes("Bộ lọc đang áp dụng"));
    assert.ok(src.includes("setQuery(initialQuery)"));
    assert.ok(src.includes("SlidersHorizontal"));
  });

  test("product detail page wires tracking, actions, recently viewed strip, and sticky mobile bar", () => {
    const page = readProjectFile("app/san-pham/[slug]/page.tsx");
    assert.ok(page.includes("<RecentlyViewedTracker product={product} />"));
    assert.ok(page.includes("<ProductListActions product={product} />"));
    assert.ok(page.includes("<RecentlyViewedStrip currentProductId={product.id} />"));
    assert.ok(page.includes("<MobileProductActionBar product={product} />"));
    assert.ok(page.includes("pb-24 lg:pb-10"));

    const bar = readProjectFile("components/catalog/MobileProductActionBar.tsx");
    assert.ok(bar.includes("safe-area-inset-bottom"));
    assert.ok(bar.includes("lg:hidden fixed bottom-0"));
    assert.ok(bar.includes("getPurchasablePriceVnd"));
  });
});
