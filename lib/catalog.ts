import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabasePublicClient } from "./supabase/server";
import { CACHE_TAGS, CATALOG_CACHE_SECONDS } from "./cache-tags";
import {
  CATEGORY_LIST_COLUMNS,
  POST_DETAIL_COLUMNS,
  POST_SUMMARY_COLUMNS,
  PRODUCT_CARD_COLUMNS,
  PRODUCT_DETAIL_COLUMNS,
  buildPaginatedResult,
  normalizePagination,
  normalizeProduct,
  sanitizeSearchQuery,
  tokenizeUnaccentSearch,
} from "./catalog-query";
import type { Category, PaginatedResult, Post, PostSummary, Product } from "./types";

export interface ProductQueryOptions {
  group?: "mua-ban" | "linh-kien" | "all";
  categorySlug?: string;
  search?: string;
  sort?: "newest" | "price-asc" | "price-desc" | "name-asc";
  inStockOnly?: boolean;
  page?: number;
  pageSize?: number;
  featuredOnly?: boolean;
}

export interface PostQueryOptions {
  search?: string;
  page?: number;
  pageSize?: number;
}

const SITEMAP_BATCH_SIZE = 1000;
const SITEMAP_MAX_BATCHES = 50;

export const getPublicCategories = unstable_cache(
  async (): Promise<Category[]> => {
    const supabase = getSupabasePublicClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("categories")
      .select(CATEGORY_LIST_COLUMNS)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (error || !data) return [];
    return data as Category[];
  },
  ["public-categories"],
  { tags: [CACHE_TAGS.categories], revalidate: CATALOG_CACHE_SECONDS }
);

async function fetchPublicProductsUncached(
  options: ProductQueryOptions
): Promise<PaginatedResult<Product>> {
  const { page, pageSize, from, to } = normalizePagination(options.page, options.pageSize, 12, 48);
  const empty = buildPaginatedResult<Product>([], 0, page, pageSize);

  const supabase = getSupabasePublicClient();
  if (!supabase) return empty;

  let categoryIdFilter: string | null = null;
  if (options.categorySlug) {
    const cats = await getPublicCategories();
    const match = cats.find((c) => c.slug === options.categorySlug);
    if (!match) return empty;
    categoryIdFilter = match.id;
  }

  const tokens = tokenizeUnaccentSearch(options.search);
  const sort = options.sort ?? "newest";

  const buildQuery = (useSearchText: boolean) => {
    let q = supabase
      .from("products")
      .select(PRODUCT_CARD_COLUMNS, { count: "exact" })
      .eq("is_published", true);

    if (options.group && options.group !== "all") {
      q = q.eq("category", options.group);
    }
    if (categoryIdFilter) {
      q = q.eq("category_id", categoryIdFilter);
    }
    if (options.featuredOnly) {
      q = q.eq("is_featured", true);
    }
    if (options.inStockOnly) {
      q = q.gt("quantity", 0);
    }

    if (tokens.length > 0) {
      if (useSearchText) {
        for (const token of tokens) {
          q = q.ilike("search_text", `%${token}%`);
        }
      } else {
        for (const token of tokens) {
          q = q.or(`name.ilike.%${token}%,sku.ilike.%${token}%`);
        }
      }
    }

    switch (sort) {
      case "price-asc":
        return q
          .order("is_contact_price", { ascending: true })
          .order("price_vnd", { ascending: true, nullsFirst: false })
          .order("id", { ascending: false })
          .range(from, to);
      case "price-desc":
        return q
          .order("is_contact_price", { ascending: true })
          .order("price_vnd", { ascending: false, nullsFirst: false })
          .order("id", { ascending: false })
          .range(from, to);
      case "name-asc":
        return q
          .order("name", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to);
      default:
        return q
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to);
    }
  };

  let { data, count, error } = await buildQuery(tokens.length > 0);
  // Safe fallback if migration 009 (search_text column) hasn't run on DB yet
  if (error && tokens.length > 0 && error.message?.includes("search_text")) {
    const retry = await buildQuery(false);
    data = retry.data;
    count = retry.count;
    error = retry.error;
  }

  if (error || !data) return empty;
  const items = data.map((r) => normalizeProduct(r as Record<string, unknown>));
  return buildPaginatedResult(items, count, page, pageSize);
}

export async function getPublicProducts(
  options: ProductQueryOptions = {}
): Promise<PaginatedResult<Product>> {
  const normalized: ProductQueryOptions = {
    group: options.group ?? "all",
    categorySlug: options.categorySlug || undefined,
    search: sanitizeSearchQuery(options.search) || undefined,
    sort: options.sort ?? "newest",
    inStockOnly: Boolean(options.inStockOnly),
    featuredOnly: Boolean(options.featuredOnly),
    page: Math.max(1, Math.floor(Number(options.page) || 1)),
    pageSize: Math.min(48, Math.max(1, Math.floor(Number(options.pageSize) || 12))),
  };

  const groupTag =
    normalized.group === "mua-ban" || normalized.group === "linh-kien"
      ? CACHE_TAGS.productGroup(normalized.group)
      : CACHE_TAGS.products;

  const key = JSON.stringify(normalized);
  const cached = unstable_cache(
    () => fetchPublicProductsUncached(normalized),
    ["public-products", key],
    {
      tags: [CACHE_TAGS.products, groupTag],
      revalidate: CATALOG_CACHE_SECONDS,
    }
  );
  return cached();
}

export async function getPublicProductBySlug(slug: string): Promise<Product | null> {
  const safeSlug = slug.trim().slice(0, 220);
  if (!safeSlug) return null;

  const cached = unstable_cache(
    async (): Promise<Product | null> => {
      const supabase = getSupabasePublicClient();
      if (!supabase) return null;
      const { data, error } = await supabase
        .from("products")
        .select(PRODUCT_DETAIL_COLUMNS)
        .eq("slug", safeSlug)
        .eq("is_published", true)
        .maybeSingle();

      if (!error && data) return normalizeProduct(data as Record<string, unknown>);

      const idMatch = safeSlug.match(/(\d+)$/);
      if (idMatch) {
        const id = Number(idMatch[1]);
        if (Number.isInteger(id) && id > 0) {
          const byId = await supabase
            .from("products")
            .select(PRODUCT_DETAIL_COLUMNS)
            .eq("id", id)
            .eq("is_published", true)
            .maybeSingle();
          if (!byId.error && byId.data) return normalizeProduct(byId.data as Record<string, unknown>);
        }
      }
      return null;
    },
    ["public-product-slug", safeSlug],
    {
      tags: [CACHE_TAGS.products, CACHE_TAGS.productSlug(safeSlug)],
      revalidate: CATALOG_CACHE_SECONDS,
    }
  );

  return cached();
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  const res = await getPublicProducts({
    group: product.category === "mua-ban" || product.category === "linh-kien" ? product.category : "all",
    pageSize: limit + 4,
  });
  return res.items.filter((p) => p.id !== product.id).slice(0, limit);
}

async function fetchPublicPostsPaginatedUncached(
  options: PostQueryOptions
): Promise<PaginatedResult<PostSummary>> {
  const { page, pageSize, from, to } = normalizePagination(options.page, options.pageSize, 12, 48);
  const empty = buildPaginatedResult<PostSummary>([], 0, page, pageSize);

  const supabase = getSupabasePublicClient();
  if (!supabase) return empty;

  const tokens = tokenizeUnaccentSearch(options.search);
  const buildQuery = (useSearchText: boolean) => {
    let q = supabase
      .from("posts")
      .select(POST_SUMMARY_COLUMNS, { count: "exact" })
      .eq("is_published", true);

    if (tokens.length > 0) {
      if (useSearchText) {
        for (const token of tokens) {
          q = q.ilike("search_text", `%${token}%`);
        }
      } else {
        for (const token of tokens) {
          q = q.or(`title.ilike.%${token}%,meta_description.ilike.%${token}%`);
        }
      }
    }
    return q.order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to);
  };

  let { data, count, error } = await buildQuery(tokens.length > 0);
  if (error && tokens.length > 0 && error.message?.includes("search_text")) {
    const retry = await buildQuery(false);
    data = retry.data;
    count = retry.count;
    error = retry.error;
  }

  if (error || !data) return empty;
  const items = (data as PostSummary[]).filter((p) => p.slug && p.slug.trim().length > 0);
  return buildPaginatedResult(items, count, page, pageSize);
}

export async function getPublicPostsPaginated(
  options: PostQueryOptions = {}
): Promise<PaginatedResult<PostSummary>> {
  const normalized = {
    search: sanitizeSearchQuery(options.search) || undefined,
    page: Math.max(1, Math.floor(Number(options.page) || 1)),
    pageSize: Math.min(48, Math.max(1, Math.floor(Number(options.pageSize) || 12))),
  };
  const key = JSON.stringify(normalized);
  const cached = unstable_cache(
    () => fetchPublicPostsPaginatedUncached(normalized),
    ["public-posts-paginated", key],
    { tags: [CACHE_TAGS.posts], revalidate: CATALOG_CACHE_SECONDS }
  );
  return cached();
}

export async function getPublicPosts(limit = 30): Promise<PostSummary[]> {
  const res = await getPublicPostsPaginated({ page: 1, pageSize: Math.min(48, Math.max(1, limit)) });
  return res.items;
}

export async function getPublicPostBySlug(slug: string): Promise<Post | null> {
  const safeSlug = slug.trim().slice(0, 220);
  if (!safeSlug) return null;

  const cached = unstable_cache(
    async (): Promise<Post | null> => {
      const supabase = getSupabasePublicClient();
      if (!supabase) return null;
      const { data, error } = await supabase
        .from("posts")
        .select(POST_DETAIL_COLUMNS)
        .eq("slug", safeSlug)
        .eq("is_published", true)
        .maybeSingle();
      if (!error && data) return data as Post;
      return null;
    },
    ["public-post-slug", safeSlug],
    { tags: [CACHE_TAGS.posts, CACHE_TAGS.postSlug(safeSlug)], revalidate: CATALOG_CACHE_SECONDS }
  );
  return cached();
}

async function fetchAllTableSlugs(table: "posts" | "products") {
  const supabase = getSupabasePublicClient();
  if (!supabase) return [];
  const results: Array<{ slug: string; updated_at: string }> = [];

  for (let batch = 0; batch < SITEMAP_MAX_BATCHES; batch++) {
    const from = batch * SITEMAP_BATCH_SIZE;
    const to = from + SITEMAP_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from(table)
      .select("slug, updated_at")
      .eq("is_published", true)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (error || !data || data.length === 0) break;
    for (const r of data) {
      if (typeof r.slug === "string" && r.slug.length > 0) {
        results.push({
          slug: r.slug,
          updated_at: String(r.updated_at || new Date().toISOString()),
        });
      }
    }
    if (data.length < SITEMAP_BATCH_SIZE) break;
  }
  return results;
}

export const getAllPublicSlugsForSitemap = unstable_cache(
  async (): Promise<{
    posts: Array<{ slug: string; updated_at: string }>;
    products: Array<{ slug: string; updated_at: string }>;
  }> => {
    const [posts, products] = await Promise.all([
      fetchAllTableSlugs("posts"),
      fetchAllTableSlugs("products"),
    ]);
    return { posts, products };
  },
  ["sitemap-public-slugs"],
  { tags: [CACHE_TAGS.sitemap], revalidate: CATALOG_CACHE_SECONDS }
);
