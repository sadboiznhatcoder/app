import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/sanitize";
import { buildWebsiteSchema } from "@/lib/seo";
import { CartProvider } from "./utils/CartContext";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { NetworkStatusBanner } from "@/components/ui/NetworkStatusBanner";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.siteUrl),
  title: {
    template: `%s | ${SITE_CONFIG.brandName}`,
    default: `${SITE_CONFIG.brandName} | Máy CNC, linh kiện tự động hóa và sửa chữa kỹ thuật`,
  },
  description:
    "Cung cấp máy CNC, linh kiện servo, driver, spindle, dịch vụ sửa chữa và bảo dưỡng định kỳ. Đặt hàng minh bạch, hỗ trợ kỹ thuật thực tế.",
  openGraph: {
    title: `${SITE_CONFIG.brandName} — Máy CNC & linh kiện tự động hóa`,
    description:
      "Mua bán máy CNC, linh kiện chính hãng, sửa chữa bảo dưỡng và báo giá gia công cơ khí chính xác.",
    url: SITE_CONFIG.siteUrl,
    siteName: SITE_CONFIG.brandName,
    locale: "vi_VN",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: SITE_CONFIG.brandName }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_CONFIG.brandName} — Máy CNC & linh kiện tự động hóa`,
    description:
      "Mua bán máy CNC, linh kiện chính hãng, sửa chữa và bảo dưỡng máy CNC.",
    images: ["/og-image.png"],
  },
  alternates: { canonical: SITE_CONFIG.siteUrl },
  robots: { index: true, follow: true },
};

const localBusinessSchema = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: SITE_CONFIG.companyName,
  alternateName: SITE_CONFIG.brandName,
  url: SITE_CONFIG.siteUrl,
  telephone: `+84${SITE_CONFIG.phoneRaw.replace(/^0/, "")}`,
  email: SITE_CONFIG.email,
  areaServed: SITE_CONFIG.serviceAreas.map((name) => ({
    "@type": "AdministrativeArea",
    name,
  })),
  address: {
    "@type": "PostalAddress",
    streetAddress: SITE_CONFIG.address,
    addressCountry: "VN",
  },
};

const websiteSchema = buildWebsiteSchema();

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={beVietnamPro.className}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(localBusinessSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteSchema) }}
        />
      </head>
      <body className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#14181D] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-[#0B4F8A] focus:text-white focus:px-4 focus:py-2 focus:rounded-md"
        >
          Bỏ qua đến nội dung chính
        </a>
        <CartProvider>
          <SiteHeader />
          <NetworkStatusBanner />
          <div id="main-content" className="flex-1">
            {children}
          </div>
          <SiteFooter />
          <ChatWidget />
        </CartProvider>
      </body>
    </html>
  );
}