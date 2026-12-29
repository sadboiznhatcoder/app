import type { Metadata } from "next";
import { SITE_CONFIG } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Mua bán máy CNC",
  description:
    "Danh mục máy phay CNC, máy tiện CNC và thiết bị gia công cơ khí chính xác tại N.A.T Automation.",
  alternates: { canonical: `${SITE_CONFIG.siteUrl}/mua-ban` },
  openGraph: {
    title: `Mua bán máy CNC | ${SITE_CONFIG.brandName}`,
    description:
      "Danh mục máy phay CNC, máy tiện CNC với thông số kỹ thuật rõ ràng.",
    url: `${SITE_CONFIG.siteUrl}/mua-ban`,
  },
};

export default function MuaBanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
