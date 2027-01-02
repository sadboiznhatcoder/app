"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GitCompareArrows, Heart } from "lucide-react";
import {
  CUSTOMER_LISTS_EVENT,
  MAX_COMPARE,
  getCompareProducts,
  getFavoriteProducts,
  recordRecentProduct,
  toggleCompareProduct,
  toggleFavoriteProduct,
  type SavedProductItem,
} from "@/lib/customer-lists";
import type { Product } from "@/lib/types";

export function toSavedProductSnapshot(product: Product): Omit<SavedProductItem, "savedAt"> {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    sku: product.sku ?? null,
    category: product.category,
    priceVnd: product.price_vnd ?? null,
    isContactPrice: Boolean(product.is_contact_price),
    quantity: product.quantity,
    image: product.images[0] ?? "",
    specs: Array.isArray(product.specs) ? product.specs.slice(0, 12) : [],
  };
}

export function RecentlyViewedTracker({ product }: { product: Product }) {
  useEffect(() => {
    recordRecentProduct(toSavedProductSnapshot(product));
  }, [product]);

  return null;
}

export function ProductListActions({ product }: { product: Product }) {
  const [isFavorite, setIsFavorite] = useState(false);
  const [isCompared, setIsCompared] = useState(false);
  const [compareNotice, setCompareNotice] = useState("");

  useEffect(() => {
    const sync = () => {
      setIsFavorite(getFavoriteProducts().some((p) => p.id === product.id));
      setIsCompared(getCompareProducts().some((p) => p.id === product.id));
    };
    sync();
    window.addEventListener(CUSTOMER_LISTS_EVENT, sync);
    return () => window.removeEventListener(CUSTOMER_LISTS_EVENT, sync);
  }, [product.id]);

  const handleToggleFavorite = () => {
    const next = toggleFavoriteProduct(toSavedProductSnapshot(product));
    setIsFavorite(next);
    setCompareNotice("");
  };

  const handleToggleCompare = () => {
    const result = toggleCompareProduct(toSavedProductSnapshot(product));
    if (result.full) {
      setCompareNotice(`Chỉ so sánh tối đa ${MAX_COMPARE} sản phẩm. Hãy bỏ bớt 1 món trong mục So sánh.`);
      return;
    }
    setIsCompared(result.added);
    setCompareNotice(result.added ? "Đã thêm vào danh sách so sánh." : "Đã bỏ khỏi danh sách so sánh.");
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleToggleFavorite}
          aria-pressed={isFavorite}
          className={`min-h-[44px] px-3.5 rounded-md border text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            isFavorite
              ? "bg-[#FFF6E0] border-[#F2A900] text-[#14181D]"
              : "bg-white border-[#B8C2CE] text-[#14181D] hover:bg-[#F1F4F8]"
          }`}
        >
          <Heart
            size={16}
            aria-hidden="true"
            className={isFavorite ? "fill-[#F2A900] text-[#B87D00]" : "text-[#525C69]"}
          />
          {isFavorite ? "Đã yêu thích" : "Yêu thích"}
        </button>

        <button
          type="button"
          onClick={handleToggleCompare}
          aria-pressed={isCompared}
          className={`min-h-[44px] px-3.5 rounded-md border text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            isCompared
              ? "bg-[#E8F1F8] border-[#0B4F8A] text-[#0B4F8A]"
              : "bg-white border-[#B8C2CE] text-[#14181D] hover:bg-[#F1F4F8]"
          }`}
        >
          <GitCompareArrows size={16} aria-hidden="true" />
          {isCompared ? "Đang so sánh" : "So sánh"}
        </button>
      </div>

      {compareNotice && (
        <p className="text-xs text-[#525C69] flex flex-wrap items-center gap-2" role="status">
          <span>{compareNotice}</span>
          <Link href="/da-luu?tab=so-sanh" className="font-semibold text-[#0B4F8A] hover:underline">
            Mở bảng so sánh
          </Link>
        </p>
      )}
    </div>
  );
}
