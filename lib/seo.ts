import type { Metadata } from "next";
import { SITE_CONFIG } from "./site-config";

export const DEFAULT_OG_IMAGE = "/og-image.png";

/**
 * Strip HTML tags, collapse whitespace, and trim to a clean meta description length.
 */
export function stripHtmlForMeta(raw: string | null | undefined, maxLength = 158): string {
  const plain = String(raw ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxLength) return plain;
  const sliced = plain.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function buildAbsoluteUrl(pathname: string): string {
  if (/^https?:\/\//i.test(pathname)) return pathname;
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return normalized === "/" ? SITE_CONFIG.siteUrl : `${SITE_CONFIG.siteUrl}${normalized}`;
}

export interface PageMetadataInput {
  title: string;
  description: string;
  pathname: string;
  image?: string | null;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  noIndex?: boolean;
}

/**
 * Build consistent canonical, OpenGraph, and Twitter metadata using real SITE_CONFIG values.
 */
export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const url = buildAbsoluteUrl(input.pathname);
  const cleanDescription = stripHtmlForMeta(input.description, 160);
  const imageUrl =
    input.image && /^(\/|https?:\/\/)/i.test(input.image.trim())
      ? input.image.trim()
      : DEFAULT_OG_IMAGE;
  const socialTitle = `${input.title} | ${SITE_CONFIG.brandName}`;

  return {
    title: input.title,
    description: cleanDescription,
    alternates: { canonical: url },
    ...(input.noIndex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: socialTitle,
      description: cleanDescription,
      url,
      siteName: SITE_CONFIG.brandName,
      locale: "vi_VN",
      type: input.type || "website",
      ...(input.type === "article" && input.publishedTime
        ? { publishedTime: input.publishedTime }
        : {}),
      ...(input.type === "article" && input.modifiedTime
        ? { modifiedTime: input.modifiedTime }
        : {}),
      images: [
        {
          url: imageUrl,
          alt: input.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description: cleanDescription,
      images: [imageUrl],
    },
  };
}

export interface BreadcrumbItem {
  name: string;
  pathname: string;
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: buildAbsoluteUrl(item.pathname),
    })),
  };
}

export function buildWebsiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_CONFIG.brandName,
    alternateName: SITE_CONFIG.companyName,
    url: SITE_CONFIG.siteUrl,
    inLanguage: "vi-VN",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_CONFIG.siteUrl}/linh-kien?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}
