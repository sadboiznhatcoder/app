import type { Metadata } from "next";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Chính sách quyền riêng tư",
  description: `Cách ${SITE_CONFIG.brandName} thu thập, sử dụng và bảo vệ thông tin khách hàng.`,
  pathname: "/chinh-sach/quyen-rieng-tu",
});

export default function QuyenRiengTuPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Quyền riêng tư</span>
      </nav>

      <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D] pb-4 border-b border-[#D9DFE6]">
        Chính sách quyền riêng tư
      </h1>

      <article className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 space-y-5 text-sm sm:text-base text-[#14181D] leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-lg font-bold">1. Thông tin chúng tôi thu thập</h2>
          <p className="text-[#525C69]">
            Khi bạn đặt hàng hoặc gửi yêu cầu báo giá, chúng tôi chỉ thu thập các thông tin cần thiết để liên hệ và giao hàng: họ tên, số điện thoại, email (nếu cung cấp), địa chỉ giao nhận, thông tin xuất hóa đơn công ty (nếu yêu cầu) và nội dung kỹ thuật bạn gửi.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">2. Mục đích sử dụng</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#525C69]">
            <li>Xác nhận đơn hàng, giao nhận và hỗ trợ sau bán hàng.</li>
            <li>Phản hồi yêu cầu báo giá hoặc tư vấn sửa chữa máy CNC.</li>
            <li>Bảo vệ hệ thống khỏi spam và lạm dụng tự động (giới hạn tần suất bằng mã băm địa chỉ mạng).</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold">3. Bảo mật dữ liệu</h2>
          <p className="text-[#525C69]">
            Đơn hàng và yêu cầu báo giá không hiển thị công khai. Tra cứu đơn yêu cầu đồng thời mã đơn hàng ngẫu nhiên và đúng số điện thoại đặt hàng. Nội dung chuyển khoản VietQR chỉ sử dụng mã đơn hàng, không hiển thị tên hoặc số điện thoại.
          </p>
        </section>

        <section className="space-y-2 pt-2 border-t border-[#ECEFF3]">
          <p className="text-sm text-[#525C69]">
            Yêu cầu chỉnh sửa hoặc xóa thông tin liên hệ: <a href={`mailto:${SITE_CONFIG.email}`} className="font-semibold text-[#0B4F8A] hover:underline">{SITE_CONFIG.email}</a>
          </p>
        </section>
      </article>
    </div>
  );
}
