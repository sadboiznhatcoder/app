import Link from "next/link";

export default function NotFound() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
      <p className="text-sm font-semibold text-[#0B4F8A] tabular-nums">Lỗi 404</p>
      <h1 className="text-2xl md:text-3xl font-bold text-[#14181D]">Không tìm thấy trang này</h1>
      <p className="text-sm text-[#525C69] max-w-md mx-auto">
        Đường dẫn có thể đã thay đổi hoặc sản phẩm/bài viết đã được gỡ xuống.
      </p>
      <div className="pt-2 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="min-h-[44px] px-5 inline-flex items-center justify-center rounded-md bg-[#0B4F8A] text-white text-sm font-semibold hover:bg-[#083B67]"
        >
          Về trang chủ
        </Link>
        <Link
          href="/linh-kien"
          className="min-h-[44px] px-5 inline-flex items-center justify-center rounded-md bg-white border border-[#B8C2CE] text-[#14181D] text-sm font-semibold hover:bg-[#F1F4F8]"
        >
          Xem linh kiện
        </Link>
      </div>
    </main>
  );
}
