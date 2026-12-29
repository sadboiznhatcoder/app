import Image from "next/image";
import Link from "next/link";
import { Wrench } from "lucide-react";
import type { Product } from "@/lib/types";
import { formatProductPrice } from "@/lib/format";

export function ProductCard({ product }: { product: Product }) {
  const thumb = product.images[0];
  const priceLabel = formatProductPrice(product);
  const categoryLabel = product.category === "mua-ban" ? "Máy CNC" : "Linh kiện";
  const inStock = product.quantity > 0;

  return (
    <Link
      href={`/san-pham/${product.slug}`}
      className="group bg-white border border-[#D9DFE6] rounded-md overflow-hidden flex flex-col hover:border-[#0B4F8A] transition-colors"
    >
      <div className="relative aspect-[4/3] bg-[#EFF2F6] overflow-hidden">
        {thumb ? (
          <Image
            src={thumb}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover group-hover:scale-[1.02] transition-transform duration-200"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#7A8694] gap-1.5 px-3 text-center">
            <Wrench size={24} aria-hidden="true" />
            <span className="text-xs">Chưa có ảnh</span>
          </div>
        )}
      </div>

      <div className="p-3.5 flex flex-col flex-1 gap-1.5">
        <div className="text-xs text-[#525C69] flex items-center gap-1.5 truncate">
          <span>{categoryLabel}</span>
          {product.sku && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums truncate">{product.sku}</span>
            </>
          )}
        </div>

        <h3 className="text-sm font-semibold text-[#14181D] line-clamp-2 min-h-[2.5em] leading-snug group-hover:text-[#0B4F8A] transition-colors">
          {product.name}
        </h3>

        <div className="mt-auto pt-2 flex items-baseline justify-between gap-2 border-t border-[#ECEFF3]">
          <span className="text-sm font-bold text-[#0B4F8A] tabular-nums">{priceLabel}</span>
          <span className="text-xs text-[#525C69] whitespace-nowrap shrink-0">
            {inStock ? `Còn ${product.quantity}` : "Đặt hàng"}
          </span>
        </div>
      </div>
    </Link>
  );
}
