"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE_CONFIG } from "@/lib/site-config";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="bg-[#14181D] text-[#E6EBF1] mt-16 border-t border-[#262E38]">
      <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
        <div className="space-y-3">
          <p className="text-base font-bold text-white">{SITE_CONFIG.companyName}</p>
          <p className="text-[#AEB8C4] leading-relaxed">{SITE_CONFIG.tagline}</p>
          {SITE_CONFIG.workingHours && (
            <p className="text-[#AEB8C4] text-xs">{SITE_CONFIG.workingHours}</p>
          )}
          {SITE_CONFIG.serviceAreas.length > 0 && (
            <p className="text-[#9AA5B2] text-xs leading-relaxed">
              Khu vực hỗ trợ: {SITE_CONFIG.serviceAreas.join(", ")}
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          <p className="font-semibold text-white">Danh mục &amp; Dịch vụ</p>
          <ul className="space-y-1 text-[#AEB8C4]">
            <li><Link href="/mua-ban" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Mua bán máy CNC</Link></li>
            <li><Link href="/linh-kien" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Linh kiện &amp; phụ tùng</Link></li>
            <li><Link href="/sua-chua" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Sửa chữa máy CNC</Link></li>
            <li><Link href="/bao-duong" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Bảo dưỡng định kỳ</Link></li>
            <li><Link href="/bao-gia" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Báo giá gia công</Link></li>
            <li><Link href="/kien-thuc" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Kiến thức kỹ thuật</Link></li>
            <li><Link href="/tra-cuu-don" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Tra cứu đơn hàng</Link></li>
            <li><Link href="/da-luu" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Đã lưu &amp; so sánh</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <p className="font-semibold text-white">Thông tin &amp; Chính sách</p>
          <ul className="space-y-1 text-[#AEB8C4]">
            <li><Link href="/gioi-thieu" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Giới thiệu</Link></li>
            <li><Link href="/lien-he" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Liên hệ</Link></li>
            <li><Link href="/chinh-sach/bao-hanh" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Chính sách bảo hành</Link></li>
            <li><Link href="/chinh-sach/doi-tra" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Chính sách đổi trả</Link></li>
            <li><Link href="/chinh-sach/van-chuyen" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Chính sách vận chuyển</Link></li>
            <li><Link href="/chinh-sach/dieu-khoan" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Điều khoản giao dịch</Link></li>
            <li><Link href="/chinh-sach/quyen-rieng-tu" className="inline-flex items-center min-h-[36px] sm:min-h-0 py-0.5 hover:text-white transition-colors">Quyền riêng tư</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <p className="font-semibold text-white">Liên hệ</p>
          <ul className="space-y-2 text-[#AEB8C4]">
            {SITE_CONFIG.address && (
              <li>
                <a
                  href={SITE_CONFIG.mapUrl || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors leading-relaxed block"
                >
                  {SITE_CONFIG.address}
                </a>
              </li>
            )}
            {SITE_CONFIG.phoneDisplay && (
              <li>
                <a
                  href={`tel:${SITE_CONFIG.phoneRaw}`}
                  className="font-semibold text-[#F2A900] hover:underline tabular-nums"
                >
                  {SITE_CONFIG.phoneDisplay}
                </a>
              </li>
            )}
            {SITE_CONFIG.email && (
              <li>
                <a href={`mailto:${SITE_CONFIG.email}`} className="hover:text-white transition-colors">
                  {SITE_CONFIG.email}
                </a>
              </li>
            )}
            {SITE_CONFIG.zaloUrl && (
              <li>
                <a
                  href={SITE_CONFIG.zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  Zalo kỹ thuật
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="border-t border-[#262E38]">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#9AA5B2]">
          <span>© {new Date().getFullYear()} {SITE_CONFIG.companyName}</span>
          <Link href="/admin" className="hover:text-white transition-colors">
            Quản trị
          </Link>
        </div>
      </div>
    </footer>
  );
}
