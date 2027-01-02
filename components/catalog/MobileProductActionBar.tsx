"use client";

import Link from "next/link";
import { Phone, ShoppingCart } from "lucide-react";
import { useCart } from "@/app/utils/CartContext";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatProductPrice, getPurchasablePriceVnd } from "@/lib/format";
import type { Product } from "@/lib/types";

export function MobileProductActionBar({ product }: { product: Product }) {
  const { addItem } = useCart();
  const unitPrice = getPurchasablePriceVnd(product);
  const inStock = product.quantity > 0;
  const canBuy = unitPrice !== null && inStock;

  const handleAdd = () => {
    if (!canBuy || unitPrice === null) return;
    addItem(
      {
        id: product.id,
        slug: product.slug,
        name: product.name,
        sku: product.sku ?? undefined,
        priceVnd: unitPrice,
        maxStock: product.quantity,
        image: product.images[0] ?? "",
      },
      1
    );
  };

  return (
    <div
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#D9DFE6] px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(20,24,29,0.08)]"
      role="region"
      aria-label="Thao tác nhanh sản phẩm"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-[#525C69] leading-none">Đơn giá</div>
          <div className="text-sm font-bold text-[#0B4F8A] tabular-nums truncate mt-0.5">
            {formatProductPrice(product)}
          </div>
        </div>

        {canBuy ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAdd}
              aria-label="Thêm vào giỏ hàng"
              className="min-h-[44px] px-3.5 rounded-md bg-[#F2A900] hover:bg-[#D99700] text-[#14181D] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart size={16} aria-hidden="true" />
              Thêm giỏ
            </button>
            <Link
              href="/thanh-toan"
              onClick={handleAdd}
              className="min-h-[44px] px-3.5 rounded-md bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold inline-flex items-center justify-center whitespace-nowrap"
            >
              Mua ngay
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/bao-gia?sanpham=${encodeURIComponent(product.name)}`}
              className="min-h-[44px] px-3.5 rounded-md bg-[#F2A900] hover:bg-[#D99700] text-[#14181D] text-sm font-semibold inline-flex items-center justify-center whitespace-nowrap"
            >
              Báo giá
            </Link>
            <a
              href={`tel:${SITE_CONFIG.phoneRaw}`}
              className="min-h-[44px] px-3.5 rounded-md bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Phone size={15} aria-hidden="true" />
              Gọi
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
