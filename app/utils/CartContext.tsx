"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export interface CartItem {
  id: number;
  slug: string;
  name: string;
  sku?: string;
  priceVnd: number; // Strictly integer VND from server/catalog
  quantity: number;
  maxStock?: number;
  image: string;
}

interface CartContextValue {
  items: CartItem[];
  isHydrated: boolean;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (id: number) => void;
  updateQuantity: (id: number, quantity: number) => void;
  clearCart: () => void;
  getTotal: () => number;
  totalItems: number;
  toastText: string | null;
  dismissToast: () => void;
}

const CART_KEY = "nat_cart_v2";
const CartContext = createContext<CartContextValue | null>(null);

function readStoredCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((i): i is CartItem => {
        if (!i || typeof i !== "object") return false;
        const c = i as Partial<CartItem>;
        return (
          typeof c.id === "number" &&
          typeof c.name === "string" &&
          typeof c.priceVnd === "number" &&
          Number.isFinite(c.priceVnd) &&
          c.priceVnd > 0 &&
          typeof c.quantity === "number" &&
          c.quantity > 0
        );
      })
      .map((i) => ({
        id: Math.trunc(i.id),
        slug: typeof i.slug === "string" ? i.slug : `san-pham-${i.id}`,
        name: i.name,
        sku: typeof i.sku === "string" ? i.sku : undefined,
        priceVnd: Math.round(i.priceVnd),
        quantity: Math.min(999, Math.max(1, Math.trunc(i.quantity))),
        maxStock: typeof i.maxStock === "number" ? Math.max(0, Math.trunc(i.maxStock)) : undefined,
        image: typeof i.image === "string" ? i.image : "",
      }));
  } catch {
    return [];
  }
}

function writeStoredCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota failures
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  useEffect(() => {
    setItems(readStoredCart());
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (isHydrated) {
      writeStoredCart(items);
    }
  }, [items, isHydrated]);

  useEffect(() => {
    if (!toastText) return;
    const t = setTimeout(() => setToastText(null), 2600);
    return () => clearTimeout(t);
  }, [toastText]);

  const addItem = useCallback((incoming: Omit<CartItem, "quantity">, qty = 1) => {
    if (!Number.isFinite(incoming.priceVnd) || incoming.priceVnd <= 0) return;
    const addQty = Math.max(1, Math.trunc(qty));
    setItems((prev) => {
      const existing = prev.find((i) => i.id === incoming.id);
      if (existing) {
        const cap = incoming.maxStock && incoming.maxStock > 0 ? incoming.maxStock : 999;
        const nextQty = Math.min(cap, existing.quantity + addQty);
        return prev.map((i) => (i.id === incoming.id ? { ...i, quantity: nextQty } : i));
      }
      return [...prev, { ...incoming, quantity: addQty }];
    });
    setToastText(`Đã thêm "${incoming.name}" vào giỏ hàng`);
  }, []);

  const removeItem = useCallback((id: number) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const updateQuantity = useCallback((id: number, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.id !== id));
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const cap = i.maxStock && i.maxStock > 0 ? i.maxStock : 999;
        return { ...i, quantity: Math.min(cap, Math.max(1, Math.trunc(quantity))) };
      })
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(CART_KEY);
      } catch {
        // ignore
      }
    }
  }, []);

  const getTotal = useCallback(
    () => items.reduce((sum, item) => sum + item.priceVnd * item.quantity, 0),
    [items]
  );

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        isHydrated,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        getTotal,
        totalItems,
        toastText,
        dismissToast: () => setToastText(null),
      }}
    >
      {children}
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#14181D] text-white text-sm px-4 py-3 rounded-lg shadow-lg border border-white/10 max-w-[92vw] flex items-center gap-3"
        >
          <span className="truncate">{toastText}</span>
          <button
            type="button"
            onClick={() => setToastText(null)}
            className="text-xs text-[#F2A900] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart phải được dùng bên trong CartProvider");
  }
  return ctx;
}
