import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SavedListsClient } from "@/components/catalog/SavedListsClient";

export const metadata: Metadata = {
  title: "Đã xem, yêu thích & so sánh",
  description:
    "Quản lý các máy CNC và linh kiện bạn vừa xem, đánh dấu yêu thích hoặc so sánh thông số kỹ thuật tối đa 3 sản phẩm ngay trên thiết bị.",
  robots: { index: false, follow: true },
};

export default function DaLuuPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Đã lưu &amp; so sánh</span>
      </nav>

      <header className="space-y-1.5 pb-4 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">
          Vừa xem, yêu thích &amp; so sánh
        </h1>
        <p className="text-sm text-[#525C69] max-w-2xl">
          Lưu ngay trên trình duyệt của bạn — không cần tạo tài khoản, dễ dàng đối chiếu thông số trước khi đặt hàng hoặc hỏi báo giá.
        </p>
      </header>

      <Suspense fallback={<div className="h-48 rounded-md bg-[#EFF2F6] animate-pulse" />}>
        <SavedListsClient />
      </Suspense>
    </div>
  );
}
