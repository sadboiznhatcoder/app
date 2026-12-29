import type { Metadata } from "next";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/sanitize";

export const metadata: Metadata = {
  title: "Dịch vụ sửa chữa máy CNC",
  description:
    "Sửa chữa máy phay CNC, máy tiện CNC, xử lý lỗi hệ điều khiển Fanuc, Siemens, Mitsubishi, servo driver và spindle.",
  alternates: { canonical: `${SITE_CONFIG.siteUrl}/sua-chua` },
  openGraph: {
    title: `Dịch vụ sửa chữa máy CNC | ${SITE_CONFIG.brandName}`,
    description:
      "Kiểm tra lỗi trục X/Y/Z, servo overload, spindle alarm và thay thế linh kiện CNC.",
    url: `${SITE_CONFIG.siteUrl}/sua-chua`,
  },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Máy CNC không chạy trục X là do đâu?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Nguyên nhân thường gặp gồm lỗi servo driver trục X, đứt dây encoder, lỗi board điều khiển hoặc kẹt cơ khí vít me/thanh trượt. Cần đối chiếu mã lỗi (alarm) trên bộ điều khiển và đo kiểm tín hiệu để kết luận chính xác.",
      },
    },
    {
      "@type": "Question",
      name: "Servo báo lỗi overload xử lý như thế nào?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Cần kiểm tra tải cơ khí, tình trạng motor servo, dây cáp động lực/encoder và tham số cài đặt. Thời gian xử lý thực tế phụ thuộc vào mức độ hư hỏng và tình trạng linh kiện thay thế.",
      },
    },
    {
      "@type": "Question",
      name: "Chi phí sửa chữa máy CNC được tính ra sao?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Chi phí phụ thuộc vào loại máy, mức độ lỗi và linh kiện cần thay. Chúng tôi kiểm tra, thông báo phương án và báo giá cụ thể để khách hàng duyệt trước khi thực hiện.",
      },
    },
  ],
};

export default function SuaChuaLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }}
      />
      {children}
    </>
  );
}
