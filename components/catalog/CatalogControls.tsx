"use client";

import React, { useEffect, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Search, ChevronLeft, ChevronRight, SlidersHorizontal, X } from "lucide-react";

const SORT_LABELS: Record<string, string> = {
  newest: "Mới nhất",
  "price-asc": "Giá thấp đến cao",
  "price-desc": "Giá cao đến thấp",
  "name-asc": "Tên A – Z",
};

interface CatalogControlsProps {
  initialQuery: string;
  initialSort: string;
  initialInStock: boolean;
  total: number;
  page: number;
  totalPages: number;
  placeholder?: string;
}

export function CatalogControls({
  initialQuery,
  initialSort,
  initialInStock,
  total,
  page,
  totalPages,
  placeholder = "Tìm theo tên, mã SKU hoặc thông số...",
}: CatalogControlsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const buildUrl = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) params.delete(k);
      else params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  const applyFilter = (updates: Record<string, string | null>) => {
    router.push(buildUrl(updates));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applyFilter({ q: query.trim() || null, page: null });
  };

  const clearAll = () => {
    setQuery("");
    router.push(pathname);
  };

  const sortActive = Boolean(initialSort && initialSort !== "newest");
  const activeFilterCount = (initialInStock ? 1 : 0) + (sortActive ? 1 : 0);
  const hasFilters = Boolean(initialQuery || activeFilterCount > 0);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-[#D9DFE6] rounded-md p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex flex-1 gap-2">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2 min-w-0" role="search">
            <div className="relative flex-1 min-w-0">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#525C69]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                aria-label="Tìm kiếm sản phẩm"
                className="w-full min-h-[44px] pl-9 pr-3 text-sm bg-white border border-[#B8C2CE] rounded-md placeholder:text-[#7A8694]"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tìm
            </button>
          </form>

          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            className="lg:hidden min-h-[44px] px-3 inline-flex items-center gap-1.5 border border-[#B8C2CE] bg-white hover:bg-[#F1F4F8] text-[#14181D] text-sm font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Lọc</span>
            {activeFilterCount > 0 && (
              <span className="tabular-nums text-xs bg-[#0B4F8A] text-white rounded-full min-w-[18px] h-[18px] px-1 leading-[18px] text-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <div
          className={`${
            filtersOpen ? "flex ui-panel-enter" : "hidden"
          } lg:flex flex-wrap items-center gap-3 pt-2 border-t border-[#ECEFF3] lg:pt-0 lg:border-t-0`}
        >
          <label className="inline-flex items-center gap-2 text-sm text-[#14181D] min-h-[44px] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={initialInStock}
              onChange={(e) =>
                applyFilter({ stock: e.target.checked ? "1" : null, page: null })
              }
              className="w-4 h-4 accent-[#0B4F8A]"
            />
            Chỉ hiện còn hàng
          </label>

          <select
            aria-label="Sắp xếp sản phẩm"
            value={initialSort}
            onChange={(e) =>
              applyFilter({
                sort: e.target.value === "newest" ? null : e.target.value,
                page: null,
              })
            }
            className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md text-[#14181D]"
          >
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="min-h-[44px] inline-flex items-center gap-1 px-3 text-sm text-[#525C69] hover:text-[#14181D] cursor-pointer"
            >
              <X size={15} aria-hidden="true" />
              Xóa hết
            </button>
          )}
        </div>
      </div>

      {hasFilters && (
        <div className="flex flex-wrap items-center gap-2 text-xs" aria-label="Bộ lọc đang áp dụng">
          {initialQuery && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                applyFilter({ q: null, page: null });
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 bg-[#E8F1F8] text-[#0B4F8A] border border-[#BFD5E8] rounded-md font-semibold hover:bg-[#DCEAF5] cursor-pointer"
            >
              <span>Từ khóa: {initialQuery}</span>
              <X size={13} aria-hidden="true" />
            </button>
          )}
          {initialInStock && (
            <button
              type="button"
              onClick={() => applyFilter({ stock: null, page: null })}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 bg-[#E8F1F8] text-[#0B4F8A] border border-[#BFD5E8] rounded-md font-semibold hover:bg-[#DCEAF5] cursor-pointer"
            >
              <span>Chỉ còn hàng</span>
              <X size={13} aria-hidden="true" />
            </button>
          )}
          {sortActive && (
            <button
              type="button"
              onClick={() => applyFilter({ sort: null, page: null })}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 bg-[#E8F1F8] text-[#0B4F8A] border border-[#BFD5E8] rounded-md font-semibold hover:bg-[#DCEAF5] cursor-pointer"
            >
              <span>{SORT_LABELS[initialSort] ?? initialSort}</span>
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between text-xs sm:text-sm text-[#525C69]">
        <span className="tabular-nums">
          Tìm thấy <strong className="text-[#14181D]">{total}</strong> sản phẩm
          {initialQuery ? (
            <>
              {" "}cho từ khóa <strong className="text-[#14181D]">&ldquo;{initialQuery}&rdquo;</strong>
            </>
          ) : null}
        </span>
        {totalPages > 1 && (
          <span className="tabular-nums">
            Trang {page} / {totalPages}
          </span>
        )}
      </div>
    </div>
  );
}

export function CatalogPagination({
  page,
  totalPages,
  basePath,
  query,
  sort,
  inStock,
}: {
  page: number;
  totalPages: number;
  basePath: string;
  query: string;
  sort: string;
  inStock: boolean;
}) {
  if (totalPages <= 1) return null;

  const makeHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (sort && sort !== "newest") params.set("sort", sort);
    if (inStock) params.set("stock", "1");
    if (targetPage > 1) params.set("page", String(targetPage));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const pages: number[] = [];
  for (let i = Math.max(1, page - 2); i <= Math.min(totalPages, page + 2); i++) {
    pages.push(i);
  }

  return (
    <nav aria-label="Phân trang danh mục" className="flex items-center justify-center gap-1.5 pt-8">
      {page > 1 ? (
        <Link
          href={makeHref(page - 1)}
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#B8C2CE] bg-white rounded-md hover:bg-[#F1F4F8] text-[#14181D]"
          aria-label="Trang trước"
        >
          <ChevronLeft size={18} />
        </Link>
      ) : (
        <span className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#E5EAF0] bg-[#F7F8FA] rounded-md text-[#9AA5B4]">
          <ChevronLeft size={18} />
        </span>
      )}

      {pages.map((p) => (
        <Link
          key={p}
          href={makeHref(p)}
          aria-current={p === page ? "page" : undefined}
          className={`min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center rounded-md text-sm font-semibold tabular-nums border transition-colors ${
            p === page
              ? "bg-[#0B4F8A] text-white border-[#0B4F8A]"
              : "bg-white text-[#14181D] border-[#B8C2CE] hover:bg-[#F1F4F8]"
          }`}
        >
          {p}
        </Link>
      ))}

      {page < totalPages ? (
        <Link
          href={makeHref(page + 1)}
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#B8C2CE] bg-white rounded-md hover:bg-[#F1F4F8] text-[#14181D]"
          aria-label="Trang sau"
        >
          <ChevronRight size={18} />
        </Link>
      ) : (
        <span className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#E5EAF0] bg-[#F7F8FA] rounded-md text-[#9AA5B4]">
          <ChevronRight size={18} />
        </span>
      )}
    </nav>
  );
}
