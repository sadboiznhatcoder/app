"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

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
  canUndo: boolean;
  undoLastAction: () => void;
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
  const [undoSnapshot, setUndoSnapshot] = useState<CartItem[] | null>(null);
  const itemsRef = useRef<CartItem[]>([]);

  useEffect(() => {
    const stored = readStoredCart();
    itemsRef.current = stored;
    setItems(stored);
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    itemsRef.current = items;
    if (isHydrated) {
      writeStoredCart(items);
    }
  }, [items, isHydrated]);

  useEffect(() => {
    if (!toastText) return;
    const t = setTimeout(() => {
      setToastText(null);
      setUndoSnapshot(null);
    }, 4500);
    return () => clearTimeout(t);
  }, [toastText]);

  const dismissToast = useCallback(() => {
    setToastText(null);
    setUndoSnapshot(null);
  }, []);

  const addItem = useCallback((incoming: Omit<CartItem, "quantity">, qty = 1) => {
    if (!Number.isFinite(incoming.priceVnd) || incoming.priceVnd <= 0) return;
    const addQty = Math.max(1, Math.trunc(qty));
    const prev = itemsRef.current;
    const existing = prev.find((i) => i.id === incoming.id);
    const next = existing
      ? prev.map((i) => {
          if (i.id !== incoming.id) return i;
          const cap = incoming.maxStock && incoming.maxStock > 0 ? incoming.maxStock : 999;
          return { ...i, quantity: Math.min(cap, i.quantity + addQty) };
        })
      : [...prev, { ...incoming, quantity: addQty }];

    setUndoSnapshot(prev.map((i) => ({ ...i })));
    itemsRef.current = next;
    setItems(next);
    setToastText(`Đã thêm "${incoming.name}" vào giỏ hàng`);
  }, []);

  const removeItem = useCallback((id: number) => {
    const prev = itemsRef.current;
    const removed = prev.find((i) => i.id === id);
    if (!removed) return;
    const next = prev.filter((i) => i.id !== id);
    setUndoSnapshot(prev.map((i) => ({ ...i })));
    itemsRef.current = next;
    setItems(next);
    setToastText(`Đã xóa "${removed.name}" khỏi giỏ hàng`);
  }, []);

  const undoLastAction = useCallback(() => {
    if (!undoSnapshot) return;
    itemsRef.current = undoSnapshot;
    setItems(undoSnapshot);
    setUndoSnapshot(null);
    setToastText("Đã hoàn tác thao tác giỏ hàng");
  }, [undoSnapshot]);

  const updateQuantity = useCallback((id: number, quantity: number) => {
    if (quantity <= 0) {
      removeItem(id);
      return;
    }
    const next = itemsRef.current.map((i) => {
      if (i.id !== id) return i;
      const cap = i.maxStock && i.maxStock > 0 ? i.maxStock : 999;
      return { ...i, quantity: Math.min(cap, Math.max(1, Math.trunc(quantity))) };
    });
    itemsRef.current = next;
    setItems(next);
  }, [removeItem]);

  const clearCart = useCallback(() => {
    itemsRef.current = [];
    setItems([]);
    setUndoSnapshot(null);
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
        canUndo: Boolean(undoSnapshot),
        undoLastAction,
        dismissToast,
      }}
    >
      {children}
      {toastText && (
        <div className="fixed bottom-20 md:bottom-6 inset-x-0 z-50 px-4 flex justify-center pointer-events-none">
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto ui-toast-enter bg-[#14181D] text-white text-sm px-4 py-2.5 rounded-lg shadow-lg border border-white/10 max-w-[92vw] flex items-center gap-3"
          >
            <span className="truncate">{toastText}</span>
            {undoSnapshot && (
              <button
                type="button"
                onClick={undoLastAction}
                className="min-h-[36px] px-2.5 text-xs font-semibold text-[#14181D] bg-[#F2A900] hover:bg-[#D99700] rounded whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
              >
                Hoàn tác
              </button>
            )}
            <button
              type="button"
              onClick={dismissToast}
              className="min-h-[36px] px-1.5 text-xs text-white/80 hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150"
            >
              Đóng
            </button>
          </div>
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
