"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ShoppingCart, MessageCircle, Minus, Plus, Wrench, Phone } from "lucide-react";
import { useCart } from "@/app/utils/CartContext";
import { SITE_CONFIG, buildZaloInquiryUrl } from "@/lib/site-config";
import { formatProductPrice, getPurchasablePriceVnd } from "@/lib/format";
import type { Product } from "@/lib/types";
import { Button } from "@/components/ui/Primitives";

export function ProductGallery({ name, images }: { name: string; images: string[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = images[activeIndex];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] bg-white border border-[#D9DFE6] rounded-md overflow-hidden">
        {current ? (
          <Image
            src={current}
            alt={name}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-contain p-2"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#7A8694] gap-2">
            <Wrench size={32} aria-hidden="true" />
            <span className="text-sm">Chưa có ảnh sản phẩm</span>
          </div>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, idx) => (
            <button
              key={`${img}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Xem ảnh ${idx + 1}`}
              className={`relative w-20 h-16 shrink-0 rounded border overflow-hidden cursor-pointer bg-white ${
                idx === activeIndex ? "border-[#0B4F8A] ring-1 ring-[#0B4F8A]" : "border-[#D9DFE6] hover:border-[#7A8694]"
              }`}
            >
              <Image src={img} alt={`${name} - ảnh ${idx + 1}`} fill sizes="80px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProductPurchaseBox({ product }: { product: Product }) {
  const { addItem } = useCart();
  const [qty, setQty] = useState(1);

  const unitPrice = getPurchasablePriceVnd(product);
  const inStock = product.quantity > 0;
  const canBuy = unitPrice !== null && inStock;
  const maxQty = Math.max(1, product.quantity);
  const zaloUrl = buildZaloInquiryUrl(product.name);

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
      qty
    );
  };

  return (
    <div className="bg-white border border-[#D9DFE6] rounded-md p-5 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#ECEFF3]">
        <div>
          <div className="text-xs text-[#525C69]">Đơn giá</div>
          <div className="text-2xl font-bold text-[#0B4F8A] tabular-nums mt-0.5">
            {formatProductPrice(product)}
          </div>
        </div>
        <div className="text-sm font-semibold text-[#14181D]">
          {inStock ? `Còn ${product.quantity} sản phẩm` : "Tạm hết hàng / Đặt trước"}
        </div>
      </div>

      {canBuy ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-[#14181D]">Số lượng:</span>
            <div className="inline-flex items-center border border-[#B8C2CE] rounded-md overflow-hidden bg-white">
              <button
                type="button"
                aria-label="Giảm số lượng"
                onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center hover:bg-[#F1F4F8] cursor-pointer"
              >
                <Minus size={16} />
              </button>
              <input
                type="number"
                min={1}
                max={maxQty}
                value={qty}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(val)) {
                    setQty(Math.min(maxQty, Math.max(1, val)));
                  }
                }}
                aria-label="Số lượng mua"
                className="w-14 min-h-[44px] text-center text-sm font-semibold tabular-nums border-x border-[#D9DFE6]"
              />
              <button
                type="button"
                aria-label="Tăng số lượng"
                onClick={() => setQty((prev) => Math.min(maxQty, prev + 1))}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center hover:bg-[#F1F4F8] cursor-pointer"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Button variant="buy" size="lg" onClick={handleAdd} className="w-full">
              <ShoppingCart size={18} aria-hidden="true" />
              Thêm vào giỏ
            </Button>
            <Link
              href="/thanh-toan"
              onClick={handleAdd}
              className="min-h-[48px] px-5 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md inline-flex items-center justify-center transition-colors"
            >
              Mua ngay
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-[#525C69]">
            Sản phẩm này hiện cần xác nhận cấu hình hoặc thời gian đặt hàng trước khi chốt đơn.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link
              href={`/bao-gia?sanpham=${encodeURIComponent(product.name)}`}
              className="min-h-[48px] px-5 bg-[#F2A900] hover:bg-[#D99700] text-[#14181D] text-sm font-semibold rounded-md inline-flex items-center justify-center transition-colors"
            >
              Yêu cầu báo giá
            </Link>
            <a
              href={`tel:${SITE_CONFIG.phoneRaw}`}
              className="min-h-[48px] px-5 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md inline-flex items-center justify-center gap-2 transition-colors tabular-nums"
            >
              <Phone size={16} aria-hidden="true" />
              {SITE_CONFIG.phoneDisplay}
            </a>
          </div>
        </div>
      )}

      {zaloUrl && (
        <div className="pt-2 border-t border-[#ECEFF3] flex flex-wrap gap-3 text-sm">
          <a
            href={zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#0B4F8A] hover:underline min-h-[44px]"
          >
            <MessageCircle size={16} aria-hidden="true" />
            Hỏi kỹ thuật qua Zalo
          </a>
          <Link
            href="/chinh-sach/bao-hanh"
            className="inline-flex items-center text-[#525C69] hover:text-[#14181D] hover:underline min-h-[44px]"
          >
            Xem chính sách bảo hành
          </Link>
        </div>
      )}
    </div>
  );
}
