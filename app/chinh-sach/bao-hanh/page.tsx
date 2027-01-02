import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Chính sách bảo hành",
  description: `Khung chính sách bảo hành linh kiện, máy CNC và dịch vụ sửa chữa tại ${SITE_CONFIG.brandName}.`,
  pathname: "/chinh-sach/bao-hanh",
});

export default function BaoHanhPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Chính sách bảo hành</span>
      </nav>

      <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D] pb-4 border-b border-[#D9DFE6]">
        Chính sách bảo hành
      </h1>

      <article className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 space-y-5 text-sm sm:text-base text-[#14181D] leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-bold">1. Thời hạn và phạm vi bảo hành</h2>
          <p className="text-[#525C69]">
            Thời hạn bảo hành cụ thể cho từng máy CNC, linh kiện thay thế hoặc hạng mục sửa chữa sẽ được ghi rõ trên báo giá, biên bản bàn giao hoặc hóa đơn khi giao dịch. Khách hàng vui lòng xác nhận trực tiếp với {SITE_CONFIG.brandName} trước khi đặt hàng.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">2. Điều kiện tiếp nhận bảo hành</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#525C69]">
            <li>Sản phẩm/hạng mục còn trong thời hạn ghi trên chứng từ bàn giao.</li>
            <li>Có mã đơn hàng, tem hoặc biên bản đối chiếu thông tin thiết bị.</li>
            <li>Lỗi phát sinh từ kỹ thuật lắp đặt hoặc bản thân linh kiện trong điều kiện vận hành đúng khuyến cáo.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">3. Các trường hợp ngoài phạm vi bảo hành</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#525C69]">
            <li>Hư hỏng do đấu nối sai nguồn điện, chập cháy, ngập nước hoặc môi trường vượt giới hạn thiết kế.</li>
            <li>Tự ý tháo mở, can thiệp bo mạch hoặc thay đổi thông số khi chưa có trao đổi kỹ thuật.</li>
            <li>Hao mòn tự nhiên của vật tư tiêu hao trong quá trình gia công.</li>
          </ul>
        </section>

        <section className="space-y-2 pt-2 border-t border-[#ECEFF3]">
          <p className="text-sm text-[#525C69]">
            Liên hệ xác nhận bảo hành: <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">{SITE_CONFIG.phoneDisplay}</a> · {SITE_CONFIG.email}
          </p>
        </section>
      </article>
    </div>
  );
}
