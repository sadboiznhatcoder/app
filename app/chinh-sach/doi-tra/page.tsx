import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Chính sách đổi trả",
  description: `Quy trình kiểm tra và đổi trả hàng hóa tại ${SITE_CONFIG.brandName}.`,
  pathname: "/chinh-sach/doi-tra",
});

export default function DoiTraPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Chính sách đổi trả</span>
      </nav>

      <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D] pb-4 border-b border-[#D9DFE6]">
        Chính sách đổi trả
      </h1>

      <article className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 space-y-5 text-sm sm:text-base text-[#14181D] leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-bold">1. Kiểm tra khi nhận hàng</h2>
          <p className="text-[#525C69]">
            Khi nhận kiện hàng, khách hàng nên đối chiếu đúng mã sản phẩm (SKU), số lượng và tình trạng ngoại quan trước khi ký nhận. Nếu phát hiện thiếu hàng hoặc hư hỏng do vận chuyển, vui lòng chụp ảnh/quay video và liên hệ ngay để được phối hợp xử lý.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">2. Trường hợp hỗ trợ đổi trả</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#525C69]">
            <li>Giao nhầm mã linh kiện hoặc sai số lượng so với đơn hàng đã xác nhận.</li>
            <li>Sản phẩm lỗi kỹ thuật khi kiểm tra ban đầu theo thỏa thuận mua bán.</li>
            <li>Thời hạn và điều kiện đổi trả cụ thể cho linh kiện điện tử hoặc máy đặt hàng riêng được thống nhất rõ trên báo giá từng đơn.</li>
          </ul>
        </section>

        <section className="space-y-2 pt-2 border-t border-[#ECEFF3]">
          <p className="text-sm text-[#525C69]">
            Hotline hỗ trợ đổi trả: <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">{SITE_CONFIG.phoneDisplay}</a>
          </p>
        </section>
      </article>
    </div>
  );
}
