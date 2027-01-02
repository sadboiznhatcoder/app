import "server-only";
import { revalidateTag } from "next/cache";

/**
 * Centralized Next.js cache tags for public catalog, posts, categories, and sitemap.
 * Used with unstable_cache() reads and revalidateTag(tag, { expire: 0 }) on admin mutations.
 */
export const CACHE_TAGS = {
  products: "products",
  categories: "categories",
  posts: "posts",
  sitemap: "sitemap",
  productGroup: (group: string) => `products:group:${group}`,
  productSlug: (slug: string) => `product:${slug}`,
  postSlug: (slug: string) => `post:${slug}`,
} as const;

export const CATALOG_CACHE_SECONDS = 300;

export function invalidateCacheTags(tags: string[]): void {
  const unique = new Set(tags.filter((t) => t.trim().length > 0));
  for (const tag of unique) {
    // Next.js 16 signature: { expire: 0 } purges immediately from Route Handlers
    revalidateTag(tag, { expire: 0 });
  }
}

export function getProductMutationTags(slug?: string, category?: string): string[] {
  const tags: string[] = [CACHE_TAGS.products, CACHE_TAGS.sitemap];
  if (category === "mua-ban" || category === "linh-kien") {
    tags.push(CACHE_TAGS.productGroup(category));
  } else {
    tags.push(CACHE_TAGS.productGroup("mua-ban"), CACHE_TAGS.productGroup("linh-kien"));
  }
  if (slug) tags.push(CACHE_TAGS.productSlug(slug));
  return tags;
}

export function getPostMutationTags(slug?: string): string[] {
  const tags: string[] = [CACHE_TAGS.posts, CACHE_TAGS.sitemap];
  if (slug) tags.push(CACHE_TAGS.postSlug(slug));
  return tags;
}

export function getCategoryMutationTags(): string[] {
  return [
    CACHE_TAGS.categories,
    CACHE_TAGS.products,
    CACHE_TAGS.productGroup("mua-ban"),
    CACHE_TAGS.productGroup("linh-kien"),
  ];
}
