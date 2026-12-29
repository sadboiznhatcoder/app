import Link from "next/link";
import { MapPin, CheckCircle2 } from "lucide-react";
import { QuoteForm } from "@/components/forms/QuoteForm";

const FAULTS = [
  "Lỗi hệ điều khiển Fanuc, Siemens, Mitsubishi, Yaskawa",
  "Máy CNC mất trục X, Y, Z hoặc báo lỗi vị trí",
  "Lỗi Servo Overload, đứt cáp hoặc sai lệch encoder",
  "Lỗi Spindle Alarm, hư bạc đạn hoặc bộ biến tần trục chính",
  "Sửa chữa bo mạch nguồn, I/O và bộ điều khiển PLC",
  "Khắc phục sự cố thủy lực, khí nén và hệ thống bôi trơn",
];

const AREAS = [
  { slug: "sua-may-cnc-ha-noi", name: "Hà Nội" },
  { slug: "sua-may-cnc-tphcm", name: "TP.HCM" },
  { slug: "sua-may-cnc-binh-duong", name: "Bình Dương" },
  { slug: "sua-may-cnc-dong-nai", name: "Đồng Nai" },
  { slug: "sua-may-cnc-tay-ninh", name: "Tây Ninh" },
  { slug: "sua-may-cnc-long-an", name: "Long An" },
];

export default function SuaChuaPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Sửa chữa máy CNC</span>
      </nav>

      <header className="space-y-2 pb-5 border-b border-[#D9DFE6] max-w-3xl">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Dịch vụ sửa chữa máy CNC</h1>
        <p className="text-sm sm:text-base text-[#525C69] leading-relaxed">
          Chẩn đoán lỗi, sửa chữa điện điều khiển, phần cơ khí chính xác và thay thế linh kiện cho máy phay, máy tiện CNC. Báo phương án và chi phí rõ ràng trước khi sửa.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-6">
          <section className="bg-white border border-[#D9DFE6] rounded-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#14181D]">Các hạng mục xử lý thường gặp</h2>
            <ul className="space-y-3">
              {FAULTS.map((fault) => (
                <li key={fault} className="flex items-start gap-2.5 text-sm text-[#14181D]">
                  <CheckCircle2 size={18} className="text-[#0B4F8A] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{fault}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white border border-[#D9DFE6] rounded-md p-6 space-y-3">
            <h2 className="text-base font-bold text-[#14181D] flex items-center gap-2">
              <MapPin size={18} className="text-[#0B4F8A]" aria-hidden="true" />
              Khu vực hỗ trợ
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {AREAS.map((area) => (
                <Link
                  key={area.slug}
                  href={`/dich-vu/${area.slug}`}
                  className="min-h-[44px] flex items-center justify-center px-3 border border-[#D9DFE6] hover:border-[#0B4F8A] rounded text-sm font-semibold text-[#14181D] hover:text-[#0B4F8A] transition-colors"
                >
                  {area.name}
                </Link>
              ))}
            </div>
          </section>
        </div>

        <div className="lg:col-span-6 space-y-3">
          <h2 className="text-lg font-bold text-[#14181D]">Gửi yêu cầu kiểm tra & sửa chữa</h2>
          <QuoteForm defaultServiceType="sua-chua" />
        </div>
      </div>
    </div>
  );
}