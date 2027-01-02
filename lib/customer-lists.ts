import type { ProductSpec } from "./types";

export interface SavedProductItem {
  id: number;
  slug: string;
  name: string;
  sku: string | null;
  category: string;
  priceVnd: number | null;
  isContactPrice: boolean;
  quantity: number;
  image: string;
  specs: ProductSpec[];
  savedAt: string;
}

export const LIST_STORAGE_KEYS = {
  recent: "nat_recent_products_v1",
  favorites: "nat_favorite_products_v1",
  compare: "nat_compare_products_v1",
} as const;

export const MAX_RECENT = 12;
export const MAX_FAVORITES = 50;
export const MAX_COMPARE = 3;

export const CUSTOMER_LISTS_EVENT = "nat:customer-lists-changed";

export function isValidSavedItem(value: unknown): value is SavedProductItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "number" &&
    Number.isInteger(v.id) &&
    v.id > 0 &&
    typeof v.slug === "string" &&
    v.slug.length > 0 &&
    typeof v.name === "string" &&
    v.name.length > 0
  );
}

function readList(key: string): SavedProductItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidSavedItem).map((item) => ({
      ...item,
      specs: Array.isArray(item.specs)
        ? item.specs
            .filter(
              (s): s is ProductSpec =>
                Boolean(s) && typeof s.label === "string" && typeof s.value === "string"
            )
            .slice(0, 12)
        : [],
    }));
  } catch {
    return [];
  }
}

function writeList(key: string, items: SavedProductItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(CUSTOMER_LISTS_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function getRecentProducts(): SavedProductItem[] {
  return readList(LIST_STORAGE_KEYS.recent);
}

export function getFavoriteProducts(): SavedProductItem[] {
  return readList(LIST_STORAGE_KEYS.favorites);
}

export function getCompareProducts(): SavedProductItem[] {
  return readList(LIST_STORAGE_KEYS.compare);
}

export function getCustomerListCounts(): {
  recent: number;
  favorites: number;
  compare: number;
} {
  return {
    recent: getRecentProducts().length,
    favorites: getFavoriteProducts().length,
    compare: getCompareProducts().length,
  };
}

export function recordRecentProduct(item: Omit<SavedProductItem, "savedAt">): void {
  const current = getRecentProducts().filter((p) => p.id !== item.id);
  const next: SavedProductItem[] = [
    { ...item, savedAt: new Date().toISOString() },
    ...current,
  ].slice(0, MAX_RECENT);
  writeList(LIST_STORAGE_KEYS.recent, next);
}

export function toggleFavoriteProduct(item: Omit<SavedProductItem, "savedAt">): boolean {
  const current = getFavoriteProducts();
  const exists = current.some((p) => p.id === item.id);
  if (exists) {
    writeList(
      LIST_STORAGE_KEYS.favorites,
      current.filter((p) => p.id !== item.id)
    );
    return false;
  }
  const next: SavedProductItem[] = [
    { ...item, savedAt: new Date().toISOString() },
    ...current,
  ].slice(0, MAX_FAVORITES);
  writeList(LIST_STORAGE_KEYS.favorites, next);
  return true;
}

export function toggleCompareProduct(
  item: Omit<SavedProductItem, "savedAt">
): { added: boolean; full: boolean } {
  const current = getCompareProducts();
  const exists = current.some((p) => p.id === item.id);
  if (exists) {
    writeList(
      LIST_STORAGE_KEYS.compare,
      current.filter((p) => p.id !== item.id)
    );
    return { added: false, full: false };
  }
  if (current.length >= MAX_COMPARE) {
    return { added: false, full: true };
  }
  const next: SavedProductItem[] = [
    ...current,
    { ...item, savedAt: new Date().toISOString() },
  ];
  writeList(LIST_STORAGE_KEYS.compare, next);
  return { added: true, full: false };
}

export function removeFromList(kind: keyof typeof LIST_STORAGE_KEYS, productId: number): void {
  const key = LIST_STORAGE_KEYS[kind];
  const current = readList(key);
  writeList(
    key,
    current.filter((p) => p.id !== productId)
  );
}

export function clearList(kind: keyof typeof LIST_STORAGE_KEYS): void {
  writeList(LIST_STORAGE_KEYS[kind], []);
}
