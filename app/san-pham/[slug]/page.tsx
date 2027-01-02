import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicProductBySlug, getRelatedProducts } from "@/lib/catalog";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatProductPrice, getPurchasablePriceVnd } from "@/lib/format";
import { safeJsonLd } from "@/lib/sanitize";
import { buildBreadcrumbSchema, buildPageMetadata, stripHtmlForMeta } from "@/lib/seo";
import { SpecTitleBlock } from "@/components/ui/SpecTitleBlock";
import { ProductCard } from "@/components/ui/ProductCard";
import { ProductGallery, ProductPurchaseBox } from "@/components/catalog/ProductPurchaseBox";
import { ProductListActions, RecentlyViewedTracker } from "@/components/catalog/ProductListActions";
import { MobileProductActionBar } from "@/components/catalog/MobileProductActionBar";
import { RecentlyViewedStrip } from "@/components/catalog/RecentlyViewedStrip";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);
  if (!product) {
    return { title: "Không tìm thấy sản phẩm" };
  }

  const description =
    stripHtmlForMeta(product.description, 155) ||
    `${product.name} - ${formatProductPrice(product)} tại ${SITE_CONFIG.brandName}.`;

  return buildPageMetadata({
    title: product.name,
    description,
    pathname: `/san-pham/${product.slug}`,
    image: product.images[0] || null,
  });
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);

  if (!product) {
    notFound();
  }

  const related = await getRelatedProducts(product, 4);
  const categoryLabel = product.category === "mua-ban" ? "Máy CNC" : "Linh kiện";
  const categoryHref = product.category === "mua-ban" ? "/mua-ban" : "/linh-kien";
  const unitPrice = getPurchasablePriceVnd(product);

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: stripHtmlForMeta(product.description, 300) || product.name,
    sku: product.sku || undefined,
    image: product.images.length > 0 ? product.images : undefined,
    url: `${SITE_CONFIG.siteUrl}/san-pham/${product.slug}`,
    brand: {
      "@type": "Brand",
      name: SITE_CONFIG.brandName,
    },
    ...(unitPrice !== null
      ? {
          offers: {
            "@type": "Offer",
            priceCurrency: "VND",
            price: unitPrice,
            availability:
              product.quantity > 0
                ? "https://schema.org/InStock"
                : "https://schema.org/PreOrder",
            url: `${SITE_CONFIG.siteUrl}/san-pham/${product.slug}`,
          },
        }
      : {}),
  };

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Trang chủ", pathname: "/" },
    { name: categoryLabel, pathname: categoryHref },
    { name: product.name, pathname: `/san-pham/${product.slug}` },
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:py-10 pb-24 lg:pb-10 space-y-10">
      <RecentlyViewedTracker product={product} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(productSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }}
      />

      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <Link href={categoryHref} className="hover:text-[#0B4F8A]">{categoryLabel}</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold truncate max-w-[60vw]">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6">
          <ProductGallery name={product.name} images={product.images} />
        </div>

        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#525C69] flex items-center gap-2">
              <Link href={categoryHref} className="text-[#0B4F8A] hover:underline">
                {categoryLabel}
              </Link>
              {product.sku && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">SKU: {product.sku}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D] leading-snug">
              {product.name}
            </h1>
          </div>

          <ProductPurchaseBox product={product} />
          <ProductListActions product={product} />

          <div className="space-y-2">
            <h2 className="text-base font-bold text-[#14181D]">Thông số kỹ thuật</h2>
            <SpecTitleBlock
              sku={product.sku}
              categoryLabel={categoryLabel}
              specs={product.specs}
              stockQuantity={product.quantity}
            />
          </div>
        </div>
      </div>

      {product.description && (
        <section className="bg-white border border-[#D9DFE6] rounded-md p-6 space-y-3 max-w-4xl">
          <h2 className="text-lg font-bold text-[#14181D]">Mô tả chi tiết</h2>
          <p className="text-sm sm:text-base text-[#14181D] leading-relaxed whitespace-pre-line">
            {product.description}
          </p>
        </section>
      )}

      {related.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#D9DFE6]">
            <h2 className="text-xl font-bold text-[#14181D]">Sản phẩm cùng nhóm</h2>
            <Link href={categoryHref} className="text-sm font-semibold text-[#0B4F8A] hover:underline">
              Xem thêm
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      <RecentlyViewedStrip currentProductId={product.id} />
      <MobileProductActionBar product={product} />
    </div>
  );
}
