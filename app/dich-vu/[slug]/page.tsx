import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, CheckCircle2, Phone, MessageCircle } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/sanitize";
import { buildBreadcrumbSchema, buildPageMetadata } from "@/lib/seo";
import { QuoteForm } from "@/components/forms/QuoteForm";

export const revalidate = 3600;

const serviceAreas: Record<string, { name: string; fullName: string; description: string }> = {
  "sua-may-cnc-tay-ninh": {
    name: "Tây Ninh",
    fullName: "Sửa máy CNC tại Tây Ninh",
    description:
      "Dịch vụ kiểm tra, sửa chữa máy CNC và cung cấp linh kiện thay thế Fanuc, Siemens, Mitsubishi cho các xưởng cơ khí tại Tây Ninh.",
  },
  "sua-may-cnc-tphcm": {
    name: "TP.HCM",
    fullName: "Sửa máy CNC tại TP. Hồ Chí Minh",
    description:
      "Hỗ trợ xử lý lỗi máy phay, máy tiện CNC, servo driver và spindle cho nhà máy, xưởng gia công tại TP.HCM.",
  },
  "sua-may-cnc-binh-duong": {
    name: "Bình Dương",
    fullName: "Sửa máy CNC tại Bình Dương",
    description:
      "Sửa chữa điện điều khiển, cơ khí chính xác và bảo dưỡng định kỳ máy CNC tại các khu công nghiệp Bình Dương.",
  },
  "sua-may-cnc-dong-nai": {
    name: "Đồng Nai",
    fullName: "Sửa máy CNC tại Đồng Nai",
    description:
      "Sửa lỗi trục X/Y/Z, servo, driver, spindle cho máy phay và máy tiện CNC tại Đồng Nai (Biên Hòa, Long Thành, Nhơn Trạch).",
  },
  "sua-may-cnc-ha-noi": {
    name: "Hà Nội",
    fullName: "Sửa máy CNC tại Hà Nội",
    description:
      "Trụ sở N.A.T Automation tại Hà Nội — sửa chữa máy CNC, bảo trì định kỳ và cung cấp linh kiện tự động hóa.",
  },
  "sua-may-cnc-long-an": {
    name: "Long An",
    fullName: "Sửa máy CNC tại Long An",
    description:
      "Hỗ trợ sửa chữa lỗi servo, driver, spindle, trục X/Y/Z và bảo dưỡng máy CNC cho xưởng sản xuất tại Long An.",
  },
};

export async function generateStaticParams() {
  return Object.keys(serviceAreas).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const area = serviceAreas[slug];
  if (!area) {
    return { title: "Không tìm thấy trang dịch vụ" };
  }

  return buildPageMetadata({
    title: area.fullName,
    description: area.description,
    pathname: `/dich-vu/${slug}`,
  });
}

export default async function DichVuLocalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const area = serviceAreas[slug];
  if (!area) notFound();

  const schema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: area.fullName,
    description: area.description,
    provider: {
      "@type": "LocalBusiness",
      name: SITE_CONFIG.companyName,
      telephone: `+84${SITE_CONFIG.phoneRaw.replace(/^0/, "")}`,
      url: SITE_CONFIG.siteUrl,
    },
    areaServed: {
      "@type": "AdministrativeArea",
      name: area.name,
    },
    url: `${SITE_CONFIG.siteUrl}/dich-vu/${slug}`,
  };

  const services = [
    "Sửa lỗi hệ điều khiển Fanuc, Siemens, Mitsubishi",
    "Kiểm tra và thay thế servo motor, driver, spindle CNC",
    "Xử lý lỗi trục X, Y, Z và sai lệch định vị",
    "Kiểm tra cảnh báo Spindle Alarm, Servo Overload",
    "Bảo dưỡng máy CNC định kỳ theo lịch hẹn",
    "Tư vấn nâng cấp tủ điện, PLC và biến tần",
  ];

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Trang chủ", pathname: "/" },
    { name: "Sửa chữa máy CNC", pathname: "/sua-chua" },
    { name: area.name, pathname: `/dich-vu/${slug}` },
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }}
      />

      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <Link href="/sua-chua" className="hover:text-[#0B4F8A]">Sửa chữa máy CNC</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">{area.name}</span>
      </nav>

      <header className="bg-[#14181D] text-white rounded-md p-6 sm:p-10 space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F2A900] uppercase tracking-wider">
          <MapPin size={15} aria-hidden="true" />
          Khu vực {area.name}
        </div>
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold">{area.fullName}</h1>
        <p className="text-sm sm:text-base text-[#E5EAF0] max-w-2xl leading-relaxed">
          {area.description}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <a
            href={`tel:${SITE_CONFIG.phoneRaw}`}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 bg-[#F2A900] hover:bg-[#D99700] text-[#14181D] text-sm font-semibold rounded-md transition-colors tabular-nums"
          >
            <Phone size={16} aria-hidden="true" />
            {SITE_CONFIG.phoneDisplay}
          </a>
          <a
            href={SITE_CONFIG.zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 bg-white/10 hover:bg-white/20 text-white border border-white/30 text-sm font-semibold rounded-md transition-colors"
          >
            <MessageCircle size={16} aria-hidden="true" />
            Trao đổi qua Zalo
          </a>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-6">
          <section className="bg-white border border-[#D9DFE6] rounded-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#14181D]">Hạng mục hỗ trợ tại {area.name}</h2>
            <ul className="space-y-3">
              {services.map((service) => (
                <li key={service} className="flex items-start gap-2.5 text-sm text-[#14181D]">
                  <CheckCircle2 size={18} className="text-[#0B4F8A] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{service}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-[#14181D]">Các khu vực khác</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {Object.entries(serviceAreas)
                .filter(([key]) => key !== slug)
                .map(([key, value]) => (
                  <Link
                    key={key}
                    href={`/dich-vu/${key}`}
                    className="min-h-[44px] flex items-center justify-center px-3 bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded text-sm font-semibold text-[#14181D] hover:text-[#0B4F8A] transition-colors"
                  >
                    {value.name}
                  </Link>
                ))}
            </div>
          </section>
        </div>

        <div className="lg:col-span-6 space-y-3">
          <h2 className="text-lg font-bold text-[#14181D]">Gửi yêu cầu khảo sát tại {area.name}</h2>
          <QuoteForm defaultServiceType="sua-chua" defaultMessage={`Khu vực: ${area.name}. `} />
        </div>
      </div>
    </div>
  );
}
