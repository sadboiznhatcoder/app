import type { MetadataRoute } from "next";
import { getAllPublicSlugsForSitemap } from "@/lib/catalog";
import { SITE_CONFIG } from "@/lib/site-config";

export const revalidate = 300;

const localServiceSlugs = [
  "sua-may-cnc-tay-ninh",
  "sua-may-cnc-tphcm",
  "sua-may-cnc-binh-duong",
  "sua-may-cnc-dong-nai",
  "sua-may-cnc-ha-noi",
  "sua-may-cnc-long-an",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_CONFIG.siteUrl;
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/mua-ban`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/linh-kien`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/sua-chua`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/bao-duong`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/bao-gia`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/kien-thuc`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${baseUrl}/gioi-thieu`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/lien-he`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/chinh-sach/bao-hanh`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${baseUrl}/chinh-sach/doi-tra`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${baseUrl}/chinh-sach/van-chuyen`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${baseUrl}/chinh-sach/dieu-khoan`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${baseUrl}/chinh-sach/quyen-rieng-tu`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  const localRoutes: MetadataRoute.Sitemap = localServiceSlugs.map((slug) => ({
    url: `${baseUrl}/dich-vu/${slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  let productRoutes: MetadataRoute.Sitemap = [];
  let postRoutes: MetadataRoute.Sitemap = [];

  try {
    const { posts, products } = await getAllPublicSlugsForSitemap();
    productRoutes = products.map((p) => ({
      url: `${baseUrl}/san-pham/${p.slug}`,
      lastModified: new Date(p.updated_at || now),
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    postRoutes = posts.map((post) => ({
      url: `${baseUrl}/kien-thuc/${post.slug}`,
      lastModified: new Date(post.updated_at || now),
      changeFrequency: "weekly",
      priority: 0.6,
    }));
  } catch {
    // Graceful fallback if DB is unreachable at build time
  }

  return [...staticRoutes, ...localRoutes, ...productRoutes, ...postRoutes];
}