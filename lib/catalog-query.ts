import { removeVietnameseTones } from "./format";
import type { PaginatedResult, Product, ProductSpec } from "./types";

export const PRODUCT_CARD_COLUMNS =
  "id, name, slug, sku, category, category_id, price_vnd, is_contact_price, price, quantity, images, is_published, is_featured, created_at";

export const PRODUCT_DETAIL_COLUMNS =
  "id, name, slug, sku, category, category_id, description, specs, price_vnd, is_contact_price, price, quantity, images, is_published, is_featured, created_at, updated_at";

export const POST_SUMMARY_COLUMNS =
  "id, title, slug, excerpt, meta_description, category, image, created_at";

export const POST_DETAIL_COLUMNS =
  "id, title, slug, content, excerpt, meta_description, category, image, author_name, is_published, created_at, updated_at";

export const CATEGORY_LIST_COLUMNS =
  "id, name, slug, parent_group, description, sort_order, is_active, created_at";

export function sanitizeSearchQuery(raw?: string): string {
  if (!raw) return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * Escapes LIKE/ILIKE wildcards and PostgREST filter delimiters so untrusted
 * user search input cannot alter query semantics.
 */
export function escapeLikePattern(token: string): string {
  return token
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/[,()"']/g, "");
}

export function tokenizeUnaccentSearch(raw?: string, maxTokens = 6): string[] {
  const cleaned = sanitizeSearchQuery(raw);
  if (!cleaned) return [];
  return removeVietnameseTones(cleaned.toLowerCase())
    .split(/\s+/)
    .map((t) => escapeLikePattern(t))
    .filter((t) => t.length > 0)
    .slice(0, maxTokens);
}

export function normalizePagination(
  page?: number,
  pageSize?: number,
  defaultSize = 12,
  maxSize = 48
): { page: number; pageSize: number; from: number; to: number } {
  const safeSize = Math.min(maxSize, Math.max(1, Math.floor(Number(pageSize) || defaultSize)));
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const from = (safePage - 1) * safeSize;
  const to = from + safeSize - 1;
  return { page: safePage, pageSize: safeSize, from, to };
}

export function buildPaginatedResult<T>(
  items: T[],
  totalRaw: number | null | undefined,
  page: number,
  pageSize: number
): PaginatedResult<T> {
  const total = Math.max(0, Math.floor(Number(totalRaw) || 0));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return {
    items,
    total,
    page: Math.min(Math.max(1, page), totalPages),
    pageSize,
    totalPages,
  };
}

export function normalizeSpecs(raw: unknown): ProductSpec[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is { label?: unknown; value?: unknown } =>
        Boolean(entry) && typeof entry === "object"
    )
    .map((entry) => ({
      label: String(entry.label ?? "").trim(),
      value: String(entry.value ?? "").trim(),
    }))
    .filter((spec) => spec.label.length > 0 && spec.value.length > 0);
}

export function normalizeProduct(row: Record<string, unknown>): Product {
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
    description: typeof row.description === "string" ? row.description : "",
    specs: normalizeSpecs(row.specs),
    price_vnd: priceVnd,
    is_contact_price: isContactPrice,
    price: legacyPrice,
    quantity: Number.isFinite(Number(row.quantity)) ? Math.max(0, Number(row.quantity)) : 0,
    images: Array.isArray(row.images)
      ? row.images.filter((i): i is string => typeof i === "string" && i.length > 0)
      : [],
    is_published: row.is_published === undefined ? true : Boolean(row.is_published),
    is_featured: Boolean(row.is_featured),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}
