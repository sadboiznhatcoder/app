import { getSupabasePublicClient } from "./supabase/server";
import { removeVietnameseTones } from "./format";
import type { Category, PaginatedResult, Post, PostSummary, Product, ProductSpec } from "./types";

const PRODUCT_LIST_COLUMNS =
  "id, name, slug, sku, category, category_id, description, specs, price_vnd, is_contact_price, price, quantity, images, is_published, is_featured, created_at, updated_at";

const POST_SUMMARY_COLUMNS =
  "id, title, slug, excerpt, meta_description, category, image, created_at";

function normalizeSpecs(raw: unknown): ProductSpec[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is { label?: unknown; value?: unknown } => Boolean(entry) && typeof entry === "object")
    .map((entry) => ({
      label: String(entry.label ?? "").trim(),
      value: String(entry.value ?? "").trim(),
    }))
    .filter((spec) => spec.label.length > 0 && spec.value.length > 0);
}

function normalizeProduct(row: Record<string, unknown>): Product {
  const rawPriceVnd = row.price_vnd;
  const legacyPrice = typeof row.price === "string" ? row.price : undefined;
  let priceVnd: number | null = typeof rawPriceVnd === "number" ? rawPriceVnd : null;
  let isContactPrice = Boolean(row.is_contact_price);

  if (priceVnd === null && !isContactPrice && legacyPrice) {
    if (/li[eê]n\s*h[eệ]/i.test(legacyPrice)) {
      isContactPrice = true;
    } else {
      const digits = legacyPrice.replace(/[^\d]/g, "");
      const num = Number(digits);
      if (Number.isFinite(num) && num > 0) {
        priceVnd = Math.round(num);
      } else {
        isContactPrice = true;
      }
    }
  }

  return {
    id: Number(row.id),
    name: String(row.name ?? ""),
    slug: String(row.slug || `san-pham-${row.id}`),
    sku: row.sku ? String(row.sku) : null,
    category: String(row.category ?? "mua-ban"),
    category_id: row.category_id ? String(row.category_id) : null,
    description: String(row.description ?? ""),
    specs: normalizeSpecs(row.specs),
    price_vnd: priceVnd,
    is_contact_price: isContactPrice,
    price: legacyPrice,
    quantity: Number.isFinite(Number(row.quantity)) ? Math.max(0, Number(row.quantity)) : 0,
    images: Array.isArray(row.images) ? row.images.filter((i): i is string => typeof i === "string" && i.length > 0) : [],
    is_published: row.is_published === undefined ? true : Boolean(row.is_published),
    is_featured: Boolean(row.is_featured),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function getPublicCategories(): Promise<Category[]> {
  const supabase = getSupabasePublicClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, parent_group, description, sort_order, is_active, created_at")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error || !data) return [];
  return data as Category[];
}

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

export async function getPublicProducts(
  options: ProductQueryOptions = {}
): Promise<PaginatedResult<Product>> {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, options.pageSize ?? 12));
  const empty: PaginatedResult<Product> = { items: [], total: 0, page, pageSize, totalPages: 1 };

  const supabase = getSupabasePublicClient();
  if (!supabase) return empty;

  let query = supabase
    .from("products")
    .select(PRODUCT_LIST_COLUMNS)
    .eq("is_published", true);

  if (options.group && options.group !== "all") {
    query = query.eq("category", options.group);
  }
  if (options.featuredOnly) {
    query = query.eq("is_featured", true);
  }
  if (options.inStockOnly) {
    query = query.gt("quantity", 0);
  }

  // Fallback safely if new columns aren't migrated yet
  const { data, error } = await query.order("created_at", { ascending: false }).limit(200);
  if (error || !data) {
    if (error?.message?.includes("column")) {
      const legacyQuery = supabase
        .from("products")
        .select("id, name, category, description, price, quantity, images, created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      const legacyRes =
        options.group && options.group !== "all"
          ? await legacyQuery.eq("category", options.group)
          : await legacyQuery;
      if (legacyRes.error || !legacyRes.data) return empty;
      return filterSortPaginate(
        legacyRes.data.map((r) => normalizeProduct(r as Record<string, unknown>)),
        options,
        page,
        pageSize
      );
    }
    return empty;
  }

  const normalized = data.map((r) => normalizeProduct(r as Record<string, unknown>));
  return filterSortPaginate(normalized, options, page, pageSize);
}

function filterSortPaginate(
  all: Product[],
  options: ProductQueryOptions,
  page: number,
  pageSize: number
): PaginatedResult<Product> {
  let list = all;

  if (options.inStockOnly) {
    list = list.filter((p) => p.quantity > 0);
  }

  if (options.search && options.search.trim()) {
    const tokens = removeVietnameseTones(options.search.trim().toLowerCase())
      .split(/\s+/)
      .filter(Boolean);
    list = list.filter((p) => {
      const haystack = removeVietnameseTones(
        `${p.name} ${p.sku ?? ""} ${p.description} ${p.specs.map((s) => `${s.label} ${s.value}`).join(" ")}`.toLowerCase()
      );
      return tokens.every((t) => haystack.includes(t));
    });
  }

  switch (options.sort) {
    case "price-asc":
      list = [...list].sort((a, b) => {
        const pa = a.is_contact_price || !a.price_vnd ? Number.MAX_SAFE_INTEGER : a.price_vnd;
        const pb = b.is_contact_price || !b.price_vnd ? Number.MAX_SAFE_INTEGER : b.price_vnd;
        return pa - pb;
      });
      break;
    case "price-desc":
      list = [...list].sort((a, b) => {
        const pa = a.is_contact_price || !a.price_vnd ? -1 : a.price_vnd;
        const pb = b.is_contact_price || !b.price_vnd ? -1 : b.price_vnd;
        return pb - pa;
      });
      break;
    case "name-asc":
      list = [...list].sort((a, b) => a.name.localeCompare(b.name, "vi"));
      break;
    default:
      list = [...list].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }

  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: list.slice(start, start + pageSize),
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}

export async function getPublicProductBySlug(slug: string): Promise<Product | null> {
  const supabase = getSupabasePublicClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_LIST_COLUMNS)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!error && data) {
    return normalizeProduct(data as Record<string, unknown>);
  }

  // Fallback: match numeric id suffix (e.g., san-pham-123 or direct id)
  const idMatch = slug.match(/(\d+)$/);
  if (idMatch) {
    const id = Number(idMatch[1]);
    if (Number.isInteger(id) && id > 0) {
      const byId = await supabase
        .from("products")
        .select("id, name, category, description, price, quantity, images, created_at")
        .eq("id", id)
        .maybeSingle();
      if (!byId.error && byId.data) {
        return normalizeProduct(byId.data as Record<string, unknown>);
      }
    }
  }

  return null;
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  const res = await getPublicProducts({
    group: product.category === "mua-ban" || product.category === "linh-kien" ? product.category : "all",
    pageSize: limit + 4,
  });
  return res.items.filter((p) => p.id !== product.id).slice(0, limit);
}

export async function getPublicPosts(limit = 30): Promise<PostSummary[]> {
  const supabase = getSupabasePublicClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("posts")
    .select(POST_SUMMARY_COLUMNS)
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) {
    if (error?.message?.includes("column")) {
      const legacy = await supabase
        .from("posts")
        .select("id, title, slug, meta_description, category, image, created_at")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (legacy.error || !legacy.data) return [];
      return legacy.data.map((p) => ({
        id: String(p.id),
        title: String(p.title ?? ""),
        slug: String(p.slug ?? ""),
        excerpt: "",
        meta_description: String(p.meta_description ?? ""),
        category: String(p.category ?? "kien-thuc"),
        image: String(p.image ?? ""),
        created_at: String(p.created_at ?? ""),
      })).filter((p) => p.slug.length > 0);
    }
    return [];
  }

  return (data as PostSummary[]).filter((p) => p.slug && p.slug.trim().length > 0);
}

export async function getPublicPostBySlug(slug: string): Promise<Post | null> {
  const supabase = getSupabasePublicClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("posts")
    .select("id, title, slug, content, excerpt, meta_description, category, image, author_name, is_published, created_at, updated_at")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!error && data) return data as Post;

  if (error?.message?.includes("column")) {
    const legacy = await supabase
      .from("posts")
      .select("id, title, slug, content, meta_description, category, image, created_at, updated_at")
      .eq("slug", slug)
      .maybeSingle();
    if (!legacy.error && legacy.data) {
      return {
        ...(legacy.data as Omit<Post, "excerpt" | "author_name" | "is_published">),
        excerpt: "",
        author_name: "N.A.T Automation",
        is_published: true,
      };
    }
  }

  return null;
}

export async function getAllPublicSlugsForSitemap(): Promise<{
  posts: Array<{ slug: string; updated_at: string }>;
  products: Array<{ slug: string; updated_at: string }>;
}> {
  const supabase = getSupabasePublicClient();
  if (!supabase) return { posts: [], products: [] };

  const [postsRes, productsRes] = await Promise.all([
    supabase
      .from("posts")
      .select("slug, updated_at")
      .eq("is_published", true)
      .order("updated_at", { ascending: false })
      .limit(500),
    supabase
      .from("products")
      .select("slug, updated_at")
      .eq("is_published", true)
      .order("updated_at", { ascending: false })
      .limit(500),
  ]);

  const posts =
    postsRes.error || !postsRes.data
      ? []
      : postsRes.data
          .filter((r) => typeof r.slug === "string" && r.slug.length > 0)
          .map((r) => ({ slug: r.slug as string, updated_at: String(r.updated_at || new Date().toISOString()) }));

  const products =
    productsRes.error || !productsRes.data
      ? []
      : productsRes.data
          .filter((r) => typeof r.slug === "string" && r.slug.length > 0)
          .map((r) => ({ slug: r.slug as string, updated_at: String(r.updated_at || new Date().toISOString()) }));

  return { posts, products };
}
