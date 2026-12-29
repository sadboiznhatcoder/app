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
        </div>

        <div className="space-y-2.5">
          <p className="font-semibold text-white">Danh mục & Dịch vụ</p>
          <ul className="space-y-1.5 text-[#AEB8C4]">
            <li><Link href="/mua-ban" className="hover:text-white transition-colors">Mua bán máy CNC</Link></li>
            <li><Link href="/linh-kien" className="hover:text-white transition-colors">Linh kiện & phụ tùng</Link></li>
            <li><Link href="/sua-chua" className="hover:text-white transition-colors">Sửa chữa máy CNC</Link></li>
            <li><Link href="/bao-duong" className="hover:text-white transition-colors">Bảo dưỡng định kỳ</Link></li>
            <li><Link href="/bao-gia" className="hover:text-white transition-colors">Báo giá gia công</Link></li>
            <li><Link href="/tra-cuu-don" className="hover:text-white transition-colors">Tra cứu đơn hàng</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <p className="font-semibold text-white">Thông tin & Chính sách</p>
          <ul className="space-y-1.5 text-[#AEB8C4]">
            <li><Link href="/gioi-thieu" className="hover:text-white transition-colors">Giới thiệu</Link></li>
            <li><Link href="/lien-he" className="hover:text-white transition-colors">Liên hệ</Link></li>
            <li><Link href="/chinh-sach/bao-hanh" className="hover:text-white transition-colors">Chính sách bảo hành</Link></li>
            <li><Link href="/chinh-sach/doi-tra" className="hover:text-white transition-colors">Chính sách đổi trả</Link></li>
            <li><Link href="/chinh-sach/van-chuyen" className="hover:text-white transition-colors">Chính sách vận chuyển</Link></li>
            <li><Link href="/chinh-sach/quyen-rieng-tu" className="hover:text-white transition-colors">Quyền riêng tư</Link></li>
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
