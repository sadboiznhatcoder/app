"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Wrench } from "lucide-react";
import {
  CUSTOMER_LISTS_EVENT,
  getRecentProducts,
  type SavedProductItem,
} from "@/lib/customer-lists";
import { formatVnd } from "@/lib/format";

export function RecentlyViewedStrip({ currentProductId }: { currentProductId: number }) {
  const [items, setItems] = useState<SavedProductItem[]>([]);

  useEffect(() => {
    const sync = () => {
      const recent = getRecentProducts().filter((p) => p.id !== currentProductId);
      setItems(recent.slice(0, 4));
    };
    sync();
    window.addEventListener(CUSTOMER_LISTS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CUSTOMER_LISTS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [currentProductId]);

  if (items.length === 0) return null;

  return (
    <section className="space-y-4 pt-2">
      <div className="flex items-center justify-between pb-3 border-b border-[#D9DFE6]">
        <h2 className="text-lg sm:text-xl font-bold text-[#14181D]">Sản phẩm vừa xem</h2>
        <Link
          href="/da-luu"
          className="text-sm font-semibold text-[#0B4F8A] hover:underline whitespace-nowrap"
        >
          Xem tất cả
        </Link>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/san-pham/${item.slug}`}
            className="group bg-white border border-[#D9DFE6] rounded-md overflow-hidden flex flex-col hover:border-[#0B4F8A] transition-colors duration-150"
          >
            <div className="relative aspect-[4/3] bg-[#EFF2F6]">
              {item.image ? (
                <Image
                  src={item.image}
                  alt={item.name}
                  fill
                  sizes="(max-width: 1024px) 50vw, 25vw"
                  className="object-contain p-1.5"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#7A8694]">
                  <Wrench size={20} aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="p-3 flex flex-col flex-1 gap-1">
              <div className="text-xs sm:text-sm font-semibold text-[#14181D] line-clamp-2 group-hover:text-[#0B4F8A]">
                {item.name}
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#0B4F8A] tabular-nums mt-auto pt-1">
                {item.isContactPrice || !item.priceVnd || item.priceVnd <= 0
                  ? "Liên hệ báo giá"
                  : formatVnd(item.priceVnd)}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
