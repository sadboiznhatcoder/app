"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Primitives";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
      <p className="text-sm font-semibold text-[#991B1B] tabular-nums">Lỗi 500</p>
      <h1 className="text-2xl md:text-3xl font-bold text-[#14181D]">Trang đang gặp sự cố</h1>
      <p className="text-sm text-[#525C69] max-w-md mx-auto">
        Hệ thống chưa tải được nội dung lúc này. Anh/chị vui lòng thử lại hoặc quay về trang chủ.
      </p>
      <div className="pt-2 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Thử lại</Button>
        <Link
          href="/"
          className="min-h-[44px] px-5 inline-flex items-center justify-center rounded-md bg-white border border-[#B8C2CE] text-[#14181D] text-sm font-semibold hover:bg-[#F1F4F8]"
        >
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
