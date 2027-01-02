"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface AdminPaginationProps {
  page: number;
  totalPages: number;
  total: number;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
}

export function AdminPagination({
  page,
  totalPages,
  total,
  loading = false,
  onPageChange,
}: AdminPaginationProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);

  return (
    <nav
      aria-label="Phân trang danh sách"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-sm text-[#525C69]"
    >
      <div className="tabular-nums">
        Trang <strong className="text-[#14181D]">{safePage}</strong> /{" "}
        <strong className="text-[#14181D]">{safeTotalPages}</strong> · Tổng{" "}
        <strong className="text-[#14181D]">{total}</strong> mục
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={loading || safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center gap-1 bg-white border border-[#B8C2CE] rounded-md font-semibold text-[#14181D] hover:bg-[#F1F4F8] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Trước
        </button>
        <button
          type="button"
          disabled={loading || safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center gap-1 bg-white border border-[#B8C2CE] rounded-md font-semibold text-[#14181D] hover:bg-[#F1F4F8] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          Sau
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
