import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/site-config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_CONFIG.brandName} — ${SITE_CONFIG.tagline}`,
    short_name: SITE_CONFIG.shortName,
    description:
      "Cung cấp máy CNC, linh kiện servo, driver, spindle, dịch vụ sửa chữa và bảo dưỡng định kỳ.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F8FA",
    theme_color: "#0B4F8A",
    lang: "vi",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
