import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { QuoteForm } from "@/components/forms/QuoteForm";

export const metadata: Metadata = {
  title: "Bảo dưỡng máy CNC định kỳ",
  description:
    "Dịch vụ bảo trì, kiểm tra độ chính xác hình học, vệ sinh tủ điện, thay dầu bôi trơn và phòng ngừa sự cố cho máy CNC.",
  alternates: { canonical: `${SITE_CONFIG.siteUrl}/bao-duong` },
};

const CHECKLIST = [
  "Kiểm tra hệ thống bôi trơn, bơm dầu và đường ống dẫn dầu trục X/Y/Z",
  "Đánh giá tình trạng vít me bi, thanh trượt tuyến tính và ổ đỡ",
  "Vệ sinh tủ điện điều khiển, quạt làm mát, kiểm tra đầu cốt và tiếp điểm",
  "Kiểm tra dây cáp encoder, cảm biến hành trình và công tắc cửa an toàn",
  "Đo kiểm nhiệt độ và độ rung bất thường của trục chính (spindle)",
  "Sao lưu tham số (parameter) và chương trình PLC phòng ngừa mất dữ liệu",
];

export default function BaoDuongPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Bảo dưỡng định kỳ</span>
      </nav>

      <header className="space-y-2 pb-5 border-b border-[#D9DFE6] max-w-3xl">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Bảo dưỡng máy CNC định kỳ</h1>
        <p className="text-sm sm:text-base text-[#525C69] leading-relaxed">
          Bảo trì chủ động giúp giảm thời gian dừng máy ngoài kế hoạch và phát hiện sớm hao mòn cơ khí, linh kiện điện.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-4">
          <section className="bg-white border border-[#D9DFE6] rounded-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#14181D]">Danh mục kiểm tra đề xuất</h2>
            <ul className="space-y-3">
              {CHECKLIST.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-[#14181D]">
                  <CheckCircle2 size={18} className="text-[#0B4F8A] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-xs text-[#525C69]">
            Lịch trình bảo dưỡng cụ thể sẽ được thống nhất theo số lượng máy và tần suất vận hành tại xưởng của khách hàng.
          </p>
        </div>

        <div className="lg:col-span-6 space-y-3">
          <h2 className="text-lg font-bold text-[#14181D]">Đăng ký khảo sát lịch bảo dưỡng</h2>
          <QuoteForm defaultServiceType="bao-duong" />
        </div>
      </div>
    </div>
  );
}