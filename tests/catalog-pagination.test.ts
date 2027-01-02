import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  PRODUCT_CARD_COLUMNS,
  PRODUCT_DETAIL_COLUMNS,
  buildPaginatedResult,
  escapeLikePattern,
  normalizePagination,
  normalizeProduct,
  sanitizeSearchQuery,
  tokenizeUnaccentSearch,
} from "../lib/catalog-query";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("Catalog query pure helpers (Phần 02)", () => {
  test("list card columns omit heavy description and specs while detail columns include them", () => {
    const cardCols = PRODUCT_CARD_COLUMNS.split(",").map((c) => c.trim());
    const detailCols = PRODUCT_DETAIL_COLUMNS.split(",").map((c) => c.trim());
    assert.ok(!cardCols.includes("description"));
    assert.ok(!cardCols.includes("specs"));
    assert.ok(detailCols.includes("description"));
    assert.ok(detailCols.includes("specs"));
  });

  test("sanitizeSearchQuery collapses whitespace and caps length", () => {
    assert.equal(sanitizeSearchQuery("  động   cơ   servo  "), "động cơ servo");
    assert.equal(sanitizeSearchQuery("a".repeat(200)).length, 120);
    assert.equal(sanitizeSearchQuery(undefined), "");
  });

  test("escapeLikePattern neutralizes LIKE wildcards and PostgREST delimiters", () => {
    assert.equal(escapeLikePattern("100%_a\\b,()\"'"), "100\\%\\_a\\\\b");
  });

  test("tokenizeUnaccentSearch removes Vietnamese accents including đ/Đ and caps token count", () => {
    assert.deepEqual(tokenizeUnaccentSearch("Động cơ Servo Fanuc"), [
      "dong",
      "co",
      "servo",
      "fanuc",
    ]);
    const tokens = tokenizeUnaccentSearch("a b c d e f g h", 6);
    assert.equal(tokens.length, 6);
    assert.deepEqual(tokenizeUnaccentSearch("50%,test"), ["50\\%test"]);
  });

  test("normalizePagination clamps invalid, zero, negative, and oversized inputs", () => {
    assert.deepEqual(normalizePagination(0, 0, 12, 48), {
      page: 1,
      pageSize: 12,
      from: 0,
      to: 11,
    });
    assert.deepEqual(normalizePagination(-5, 999, 12, 48), {
      page: 1,
      pageSize: 48,
      from: 0,
      to: 47,
    });
    assert.deepEqual(normalizePagination(3, 25, 25, 100), {
      page: 3,
      pageSize: 25,
      from: 50,
      to: 74,
    });
  });

  test("buildPaginatedResult computes totalPages and clamps page bounds", () => {
    assert.deepEqual(buildPaginatedResult(["a", "b"], 5000, 2, 12), {
      items: ["a", "b"],
      total: 5000,
      page: 2,
      pageSize: 12,
      totalPages: 417,
    });
    assert.deepEqual(buildPaginatedResult([], 0, 5, 12), {
      items: [],
      total: 0,
      page: 1,
      pageSize: 12,
      totalPages: 1,
    });
    assert.equal(buildPaginatedResult([], 25, 99, 12).page, 3);
  });

  test("normalizeProduct handles legacy price text, negative qty, and malformed specs", () => {
    const p1 = normalizeProduct({
      id: 42,
      name: "Biến tần",
      slug: "",
      price: "2.500.000",
      quantity: -3,
      specs: [{ label: "Điện áp", value: "220V" }, { label: "", value: "bad" }, null],
    });
    assert.equal(p1.slug, "san-pham-42");
    assert.equal(p1.price_vnd, 2500000);
    assert.equal(p1.is_contact_price, false);
    assert.equal(p1.quantity, 0);
    assert.deepEqual(p1.specs, [{ label: "Điện áp", value: "220V" }]);

    const p2 = normalizeProduct({ id: 43, name: "Máy phay", price: "Liên hệ" });
    assert.equal(p2.is_contact_price, true);
    assert.equal(p2.price_vnd, null);
  });
});

describe("Server pagination, caching, and SQL index contracts (Phần 02)", () => {
  test("lib/catalog.ts removes 200/500 caps and caches reads by tag", () => {
    const src = readProjectFile("lib/catalog.ts");
    assert.ok(!src.includes(".limit(200)"));
    assert.ok(!src.includes(".limit(500)"));
    assert.ok(src.includes('count: "exact"'));
    assert.ok(src.includes(".range(from, to)"));
    assert.ok(src.includes("unstable_cache"));
    assert.ok(src.includes("CACHE_TAGS"));
    assert.ok(src.includes("SITEMAP_BATCH_SIZE = 1000"));
  });

  test("public listing pages and sitemap use tagged ISR instead of force-dynamic or 60-post cap", () => {
    for (const rel of ["app/linh-kien/page.tsx", "app/mua-ban/page.tsx", "app/sitemap.ts"]) {
      const src = readProjectFile(rel);
      assert.ok(!src.includes('dynamic = "force-dynamic"'), `${rel} must not use force-dynamic`);
      assert.ok(src.includes("export const revalidate = 300"), `${rel} must export revalidate = 300`);
    }
    const postsPage = readProjectFile("app/kien-thuc/page.tsx");
    assert.ok(!postsPage.includes("getPublicPosts(60)"));
    assert.ok(postsPage.includes("getPublicPostsPaginated"));
  });

  test("admin APIs paginate on Postgres without legacy caps and invalidate cache tags", () => {
    for (const rel of [
      "app/api/admin/products/route.ts",
      "app/api/admin/posts/route.ts",
      "app/api/admin/orders/route.ts",
      "app/api/admin/quotes/route.ts",
    ]) {
      const src = readProjectFile(rel);
      assert.ok(!src.includes(".limit(200)"), `${rel} must not cap at 200`);
      assert.ok(!src.includes(".limit(300)"), `${rel} must not cap at 300`);
      assert.ok(!src.includes(".limit(500)"), `${rel} must not cap at 500`);
      assert.ok(src.includes('count: "exact"'), `${rel} must request exact count`);
      assert.ok(src.includes(".range(from, to)"), `${rel} must use range() pagination`);
    }

    for (const rel of [
      "app/api/admin/products/route.ts",
      "app/api/admin/posts/route.ts",
      "app/api/admin/categories/route.ts",
    ]) {
      const src = readProjectFile(rel);
      assert.ok(src.includes("invalidateCacheTags"), `${rel} must call invalidateCacheTags`);
    }

    const cacheTags = readProjectFile("lib/cache-tags.ts");
    assert.ok(cacheTags.includes("revalidateTag(tag, { expire: 0 })"));
  });

  test("migration 009 and benchmark script obey safety rules", () => {
    const stripSqlComments = (sql: string) =>
      sql
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n");

    const mig = readProjectFile("supabase/migrations/009_search_unaccent_trgm_indexes.sql");
    const migCode = stripSqlComments(mig);
    assert.ok(!/\bDROP\s+TABLE\b/i.test(migCode));
    assert.ok(!/\bTRUNCATE\b/i.test(migCode));
    assert.ok(!/\bDELETE\s+FROM\b/i.test(migCode));
    assert.ok(mig.includes("public.nat_unaccent"));
    assert.ok(mig.includes("gin_trgm_ops"));
    assert.ok(mig.includes("SET search_path = ''"));
    assert.ok(mig.includes("CÁCH HOÀN TÁC"));

    const bench = readProjectFile("supabase/benchmarks/seed_and_bench_5k_products_1k_posts.sql");
    const benchCode = stripSqlComments(bench);
    assert.ok(bench.includes("TUYỆT ĐỐI KHÔNG CHẠY TRÊN DATABASE THẬT"));
    assert.ok(bench.includes("generate_series(1, 5000)"));
    assert.ok(bench.includes("generate_series(1, 1000)"));
    assert.ok(bench.trim().endsWith("ROLLBACK;"));
    assert.ok(!/\bDROP\s+TABLE\b/i.test(benchCode));
    assert.ok(!/\bTRUNCATE\b/i.test(benchCode));
    assert.ok(!/\bDELETE\s+FROM\b/i.test(benchCode));
  });
});
