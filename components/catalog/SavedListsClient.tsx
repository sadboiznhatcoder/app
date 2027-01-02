"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock, GitCompareArrows, Heart, Trash2, Wrench } from "lucide-react";
import {
  CUSTOMER_LISTS_EVENT,
  MAX_COMPARE,
  clearList,
  getCompareProducts,
  getFavoriteProducts,
  getRecentProducts,
  removeFromList,
  type SavedProductItem,
} from "@/lib/customer-lists";
import { formatVnd } from "@/lib/format";
import { EmptyState } from "@/components/ui/Primitives";

type TabKey = "vua-xem" | "yeu-thich" | "so-sanh";

function parseTab(raw: string | null): TabKey {
  if (raw === "yeu-thich" || raw === "so-sanh") return raw;
  return "vua-xem";
}

function priceLabel(item: SavedProductItem): string {
  if (item.isContactPrice || !item.priceVnd || item.priceVnd <= 0) {
    return "Liên hệ báo giá";
  }
  return formatVnd(item.priceVnd);
}

export function SavedListsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));

  const [hydrated, setHydrated] = useState(false);
  const [recent, setRecent] = useState<SavedProductItem[]>([]);
  const [favorites, setFavorites] = useState<SavedProductItem[]>([]);
  const [compare, setCompare] = useState<SavedProductItem[]>([]);

  useEffect(() => {
    const sync = () => {
      setRecent(getRecentProducts());
      setFavorites(getFavoriteProducts());
      setCompare(getCompareProducts());
      setHydrated(true);
    };
    sync();
    window.addEventListener(CUSTOMER_LISTS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CUSTOMER_LISTS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const specLabels = useMemo(() => {
    const labels: string[] = [];
    const seen = new Set<string>();
    for (const item of compare) {
      for (const spec of item.specs) {
        if (!seen.has(spec.label)) {
          seen.add(spec.label);
          labels.push(spec.label);
        }
      }
    }
    return labels;
  }, [compare]);

  const activeKind = tab === "yeu-thich" ? "favorites" : tab === "so-sanh" ? "compare" : "recent";
  const activeItems = tab === "yeu-thich" ? favorites : tab === "so-sanh" ? compare : recent;

  const tabs: Array<{ key: TabKey; label: string; count: number; icon: typeof Clock }> = [
    { key: "vua-xem", label: "Vừa xem", count: recent.length, icon: Clock },
    { key: "yeu-thich", label: "Yêu thích", count: favorites.length, icon: Heart },
    { key: "so-sanh", label: `So sánh (tối đa ${MAX_COMPARE})`, count: compare.length, icon: GitCompareArrows },
  ];

  const handleSelectTab = (next: TabKey) => {
    router.replace(next === "vua-xem" ? "/da-luu" : `/da-luu?tab=${next}`);
  };

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Danh sách sản phẩm đã lưu"
        className="flex flex-wrap gap-2 border-b border-[#D9DFE6] pb-3"
      >
        {tabs.map(({ key, label, count, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectTab(key)}
              className={`min-h-[44px] px-4 rounded-md text-sm font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                active
                  ? "bg-[#0B4F8A] border-[#0B4F8A] text-white"
                  : "bg-white border-[#B8C2CE] text-[#14181D] hover:bg-[#F1F4F8]"
              }`}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
              <span className="tabular-nums text-xs opacity-90">({hydrated ? count : 0})</span>
            </button>
          );
        })}

        {hydrated && activeItems.length > 0 && (
          <button
            type="button"
            onClick={() => clearList(activeKind)}
            className="min-h-[44px] px-3 ml-auto text-xs font-semibold text-[#525C69] hover:text-[#14181D] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 size={14} aria-hidden="true" />
            Xóa danh sách này
          </button>
        )}
      </div>

      {!hydrated ? (
        <div className="h-48 rounded-md border border-[#D9DFE6] bg-[#EFF2F6] animate-pulse" />
      ) : activeItems.length === 0 ? (
        <EmptyState
          title={
            tab === "so-sanh"
              ? "Chưa có sản phẩm để so sánh"
              : tab === "yeu-thich"
              ? "Chưa có sản phẩm yêu thích"
              : "Bạn chưa xem sản phẩm nào gần đây"
          }
          description="Danh sách được lưu ngay trên thiết bị của bạn, không cần đăng nhập."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/linh-kien"
                className="min-h-[44px] inline-flex items-center px-4 bg-[#0B4F8A] text-white text-sm font-semibold rounded-md hover:bg-[#083B67]"
              >
                Xem linh kiện CNC
              </Link>
              <Link
                href="/mua-ban"
                className="min-h-[44px] inline-flex items-center px-4 bg-white border border-[#B8C2CE] text-[#14181D] text-sm font-semibold rounded-md hover:bg-[#F1F4F8]"
              >
                Xem máy CNC
              </Link>
            </div>
          }
        />
      ) : tab === "so-sanh" ? (
        <div className="overflow-x-auto bg-white border border-[#D9DFE6] rounded-md">
          <table className="w-full min-w-[600px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#B8C2CE] bg-[#F7F8FA]">
                <th className="text-left p-3 w-40 font-semibold text-[#525C69]">Tiêu chí</th>
                {compare.map((item) => (
                  <th key={item.id} className="text-left p-3 align-top border-l border-[#D9DFE6]">
                    <div className="space-y-2">
                      <Link href={`/san-pham/${item.slug}`} className="block relative aspect-[4/3] bg-white border border-[#D9DFE6] rounded overflow-hidden">
                        {item.image ? (
                          <Image src={item.image} alt={item.name} fill sizes="220px" className="object-contain p-1" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#7A8694]">
                            <Wrench size={20} aria-hidden="true" />
                          </div>
                        )}
                      </Link>
                      <Link href={`/san-pham/${item.slug}`} className="font-bold text-[#14181D] hover:text-[#0B4F8A] line-clamp-2">
                        {item.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeFromList("compare", item.id)}
                        className="text-xs font-normal text-[#525C69] hover:text-[#B42318] underline cursor-pointer"
                      >
                        Bỏ khỏi so sánh
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF3]">
              <tr>
                <td className="p-3 font-semibold text-[#525C69]">Giá</td>
                {compare.map((item) => (
                  <td key={item.id} className="p-3 font-bold text-[#0B4F8A] tabular-nums border-l border-[#D9DFE6]">
                    {priceLabel(item)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-semibold text-[#525C69]">Mã SKU</td>
                {compare.map((item) => (
                  <td key={item.id} className="p-3 tabular-nums border-l border-[#D9DFE6]">
                    {item.sku || "—"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-semibold text-[#525C69]">Tình trạng kho</td>
                {compare.map((item) => (
                  <td key={item.id} className="p-3 border-l border-[#D9DFE6]">
                    {item.quantity > 0 ? `Còn ${item.quantity}` : "Hết hàng / Đặt trước"}
                  </td>
                ))}
              </tr>
              {specLabels.map((label) => (
                <tr key={label}>
                  <td className="p-3 font-semibold text-[#525C69]">{label}</td>
                  {compare.map((item) => {
                    const match = item.specs.find((s) => s.label === label);
                    return (
                      <td key={item.id} className="p-3 border-l border-[#D9DFE6]">
                        {match?.value || "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {activeItems.map((item) => (
            <div key={item.id} className="bg-white border border-[#D9DFE6] rounded-md overflow-hidden flex flex-col">
              <Link href={`/san-pham/${item.slug}`} className="relative aspect-[4/3] bg-[#EFF2F6] block">
                {item.image ? (
                  <Image src={item.image} alt={item.name} fill sizes="(max-width: 768px) 50vw, 25vw" className="object-contain p-2" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#7A8694]">
                    <Wrench size={24} aria-hidden="true" />
                  </div>
                )}
              </Link>
              <div className="p-3.5 flex flex-col flex-1 gap-1.5">
                {item.sku && <div className="text-[11px] text-[#525C69] tabular-nums">SKU: {item.sku}</div>}
                <Link href={`/san-pham/${item.slug}`} className="text-sm font-bold text-[#14181D] hover:text-[#0B4F8A] line-clamp-2">
                  {item.name}
                </Link>
                <div className="text-sm font-bold text-[#0B4F8A] tabular-nums mt-auto pt-1">
                  {priceLabel(item)}
                </div>
                <button
                  type="button"
                  onClick={() => removeFromList(activeKind, item.id)}
                  className="mt-1 min-h-[36px] text-xs font-semibold text-[#525C69] hover:text-[#B42318] border border-[#D9DFE6] rounded hover:bg-[#F7F8FA] cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
