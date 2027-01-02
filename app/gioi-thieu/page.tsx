import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Giới thiệu",
  description: `Tìm hiểu về ${SITE_CONFIG.companyName} — đơn vị cung cấp máy CNC, linh kiện tự động hóa và dịch vụ kỹ thuật.`,
  pathname: "/gioi-thieu",
});

export default function GioiThieuPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Giới thiệu</span>
      </nav>

      <header className="space-y-2 pb-5 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">{SITE_CONFIG.companyName}</h1>
        <p className="text-sm sm:text-base text-[#525C69] max-w-2xl leading-relaxed">
          {SITE_CONFIG.tagline}.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-7 space-y-4 text-sm sm:text-base text-[#14181D] leading-relaxed">
          <p>
            <strong>{SITE_CONFIG.brandName}</strong> tập trung vào ba mảng hoạt động chính cho xưởng gia công cơ khí và nhà máy sản xuất:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>Mua bán máy phay CNC, máy tiện CNC và thiết bị cơ khí chính xác.</li>
            <li>Cung cấp linh kiện tự động hóa CNC: servo motor, driver, spindle, encoder và bo mạch thay thế.</li>
            <li>Dịch vụ sửa chữa, kiểm tra lỗi hệ điều khiển (Fanuc, Siemens, Mitsubishi) và bảo dưỡng định kỳ.</li>
          </ul>
          <p className="text-[#525C69]">
            Chúng tôi ưu tiên trao đổi minh bạch về thông số kỹ thuật, tình trạng hàng hóa và phương án xử lý trước khi thực hiện giao dịch hoặc sửa chữa.
          </p>
        </div>

        <div className="md:col-span-5">
          <div className="relative aspect-[4/3] rounded-md overflow-hidden border border-[#D9DFE6] bg-[#EFF2F6]">
            <Image
              src="/images/servos-inspection.jpg"
              alt="Kiểm tra linh kiện servo và mạch điều khiển CNC"
              fill
              sizes="(max-width: 768px) 100vw, 40vw"
              className="object-cover"
            />
          </div>
        </div>
      </div>

      <section className="spec-grid grid grid-cols-1 sm:grid-cols-2">
        <div className="spec-cell p-4">
          <div className="text-xs font-semibold text-[#525C69]">Địa chỉ</div>
          <div className="text-sm font-semibold text-[#14181D] mt-1">{SITE_CONFIG.address}</div>
        </div>
        <div className="spec-cell p-4">
          <div className="text-xs font-semibold text-[#525C69]">Hotline</div>
          <div className="text-sm font-semibold text-[#0B4F8A] tabular-nums mt-1">
            <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="hover:underline">{SITE_CONFIG.phoneDisplay}</a>
          </div>
        </div>
        <div className="spec-cell p-4">
          <div className="text-xs font-semibold text-[#525C69]">Email</div>
          <div className="text-sm font-semibold text-[#14181D] mt-1">{SITE_CONFIG.email}</div>
        </div>
        <div className="spec-cell p-4">
          <div className="text-xs font-semibold text-[#525C69]">Giờ làm việc</div>
          <div className="text-sm font-semibold text-[#14181D] mt-1">{SITE_CONFIG.workingHours}</div>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/bao-gia"
          className="min-h-[44px] inline-flex items-center px-5 bg-[#0B4F8A] text-white text-sm font-semibold rounded-md hover:bg-[#083B67]"
        >
          Yêu cầu báo giá
        </Link>
        <Link
          href="/lien-he"
          className="min-h-[44px] inline-flex items-center px-5 bg-white border border-[#B8C2CE] text-[#14181D] text-sm font-semibold rounded-md hover:bg-[#F1F4F8]"
        >
          Thông tin liên hệ
        </Link>
      </div>
    </div>
  );
}
