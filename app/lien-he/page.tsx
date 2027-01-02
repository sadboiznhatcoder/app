import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Phone, Mail, Clock, MessageCircle, ExternalLink } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";
import { QuoteForm } from "@/components/forms/QuoteForm";

export const metadata: Metadata = buildPageMetadata({
  title: "Liên hệ",
  description: `Liên hệ ${SITE_CONFIG.companyName}: ${SITE_CONFIG.phoneDisplay}, địa chỉ ${SITE_CONFIG.address}.`,
  pathname: "/lien-he",
});

export default function LienHePage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Liên hệ</span>
      </nav>

      <header className="space-y-1.5 pb-4 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Liên hệ</h1>
        <p className="text-sm text-[#525C69]">
          Trao đổi trực tiếp về máy CNC, linh kiện thay thế hoặc lịch kiểm tra sửa chữa.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white border border-[#D9DFE6] rounded-md p-6 space-y-5">
          <h2 className="text-lg font-bold text-[#14181D]">{SITE_CONFIG.companyName}</h2>

          <ul className="space-y-4 text-sm text-[#14181D]">
            <li className="flex items-start gap-3">
              <MapPin size={18} className="text-[#0B4F8A] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">Địa chỉ</div>
                <p className="text-[#525C69]">{SITE_CONFIG.address}</p>
                {SITE_CONFIG.mapUrl && (
                  <a
                    href={SITE_CONFIG.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4F8A] hover:underline mt-1"
                  >
                    Mở trên Google Maps <ExternalLink size={12} aria-hidden="true" />
                  </a>
                )}
              </div>
            </li>

            <li className="flex items-start gap-3">
              <Phone size={18} className="text-[#0B4F8A] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">Hotline</div>
                <a
                  href={`tel:${SITE_CONFIG.phoneRaw}`}
                  className="text-[#0B4F8A] font-semibold hover:underline tabular-nums"
                >
                  {SITE_CONFIG.phoneDisplay}
                </a>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <Mail size={18} className="text-[#0B4F8A] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">Email</div>
                <a href={`mailto:${SITE_CONFIG.email}`} className="text-[#525C69] hover:text-[#0B4F8A] hover:underline">
                  {SITE_CONFIG.email}
                </a>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <Clock size={18} className="text-[#0B4F8A] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">Giờ làm việc</div>
                <p className="text-[#525C69]">{SITE_CONFIG.workingHours}</p>
              </div>
            </li>
          </ul>

          <div className="pt-3 border-t border-[#ECEFF3] flex flex-wrap gap-3">
            <a
              href={SITE_CONFIG.zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center gap-2 px-4 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md transition-colors"
            >
              <MessageCircle size={16} aria-hidden="true" />
              Chat Zalo
            </a>
            <a
              href={SITE_CONFIG.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center gap-2 px-4 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-[#14181D] text-sm font-semibold rounded-md transition-colors"
            >
              Facebook
            </a>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-lg font-bold text-[#14181D]">Gửi tin nhắn / yêu cầu tư vấn</h2>
          <QuoteForm defaultServiceType="khac" />
        </div>
      </div>
    </div>
  );
}
