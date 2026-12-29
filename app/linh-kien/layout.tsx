import type { Metadata } from "next";
import { SITE_CONFIG } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Linh kiện CNC & tự động hóa",
  description:
    "Servo motor, servo driver, spindle, encoder, bo mạch điều khiển và phụ kiện máy CNC Fanuc, Siemens, Mitsubishi.",
  alternates: { canonical: `${SITE_CONFIG.siteUrl}/linh-kien` },
  openGraph: {
    title: `Linh kiện CNC & tự động hóa | ${SITE_CONFIG.brandName}`,
    description:
      "Tìm nhanh linh kiện thay thế máy CNC theo tên hoặc mã vật tư SKU.",
    url: `${SITE_CONFIG.siteUrl}/linh-kien`,
  },
};

export default function LinhKienLayout({ children }: { children: React.ReactNode }) {
  return children;
}
