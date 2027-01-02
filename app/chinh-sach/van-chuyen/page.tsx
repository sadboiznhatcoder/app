import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Chính sách vận chuyển",
  description: `Thông tin giao nhận và vận chuyển linh kiện, máy CNC tại ${SITE_CONFIG.brandName}.`,
  pathname: "/chinh-sach/van-chuyen",
});

export default function VanChuyenPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Chính sách vận chuyển</span>
      </nav>

      <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D] pb-4 border-b border-[#D9DFE6]">
        Chính sách vận chuyển & giao nhận
      </h1>

      <article className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 space-y-5 text-sm sm:text-base text-[#14181D] leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-bold">1. Phương thức giao hàng</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#525C69]">
            <li>Linh kiện nhỏ gọn: gửi qua đơn vị chuyển phát nhanh hoặc chành xe theo thỏa thuận với khách hàng.</li>
            <li>Máy CNC và thiết bị nặng: vận chuyển bằng xe chuyên dụng, lịch trình cẩu/hạ và chi phí được xác nhận trước bằng báo giá riêng.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">2. Chi phí và thời gian giao hàng</h2>
          <p className="text-[#525C69]">
            Chi phí vận chuyển và thời gian dự kiến phụ thuộc vào trọng lượng, kích thước hàng hóa và địa chỉ nhận. Chúng tôi sẽ thông báo cụ thể khi xác nhận đơn hàng để khách hàng đồng ý trước khi gửi hàng.
          </p>
        </section>

        <section className="space-y-2 pt-2 border-t border-[#ECEFF3]">
          <p className="text-sm text-[#525C69]">
            Kiểm tra tiến độ đơn hàng tại <Link href="/tra-cuu-don" className="font-semibold text-[#0B4F8A] hover:underline">trang Tra cứu đơn</Link> hoặc gọi <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">{SITE_CONFIG.phoneDisplay}</a>.
          </p>
        </section>
      </article>
    </div>
  );
}
