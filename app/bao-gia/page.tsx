import type { Metadata } from "next";
import { Phone, MessageCircle } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo";
import { QuoteForm } from "@/components/forms/QuoteForm";

export const metadata: Metadata = buildPageMetadata({
  title: "Yêu cầu báo giá",
  description:
    "Gửi yêu cầu báo giá sửa chữa máy CNC, bảo dưỡng định kỳ, gia công cơ khí hoặc linh kiện tự động hóa tại N.A.T Automation.",
  pathname: "/bao-gia",
});

export default async function BaoGiaPage({
  searchParams,
}: {
  searchParams: Promise<{ sanpham?: string; dichvu?: string }>;
}) {
  const params = await searchParams;
  const productNote = params.sanpham
    ? `Tôi muốn hỏi giá và tình trạng tồn kho cho sản phẩm: ${params.sanpham}.`
    : "";
  const defaultService =
    params.dichvu === "bao-duong"
      ? "bao-duong"
      : params.dichvu === "gia-cong"
      ? "gia-cong"
      : params.sanpham
      ? "linh-kien"
      : "sua-chua";

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <header className="space-y-1.5 pb-4 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Yêu cầu báo giá kỹ thuật</h1>
        <p className="text-sm text-[#525C69] max-w-2xl">
          Gửi model máy, mã linh kiện hoặc mô tả lỗi để đội ngũ kỹ thuật kiểm tra và phản hồi.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8">
          <QuoteForm defaultServiceType={defaultService} defaultMessage={productNote} />
        </div>

        <aside className="lg:col-span-4 bg-white border border-[#D9DFE6] rounded-md p-5 space-y-4">
          <h2 className="text-base font-bold text-[#14181D]">Liên hệ nhanh</h2>
          <p className="text-sm text-[#525C69]">
            Trường hợp máy dừng đột xuất cần trao đổi ngay, bạn có thể gọi hoặc nhắn Zalo trực tiếp.
          </p>
          <div className="space-y-2.5">
            <a
              href={`tel:${SITE_CONFIG.phoneRaw}`}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md transition-colors tabular-nums"
            >
              <Phone size={16} aria-hidden="true" />
              {SITE_CONFIG.phoneDisplay}
            </a>
            <a
              href={SITE_CONFIG.zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-[#14181D] text-sm font-semibold rounded-md transition-colors"
            >
              <MessageCircle size={16} aria-hidden="true" />
              Trao đổi qua Zalo
            </a>
          </div>
          {SITE_CONFIG.workingHours && (
            <p className="text-xs text-[#525C69] pt-2 border-t border-[#ECEFF3]">
              Giờ làm việc: {SITE_CONFIG.workingHours}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
