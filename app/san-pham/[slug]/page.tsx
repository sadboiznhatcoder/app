import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicProductBySlug, getRelatedProducts } from "@/lib/catalog";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatProductPrice, getPurchasablePriceVnd } from "@/lib/format";
import { safeJsonLd } from "@/lib/sanitize";
import { SpecTitleBlock } from "@/components/ui/SpecTitleBlock";
import { ProductCard } from "@/components/ui/ProductCard";
import { ProductGallery, ProductPurchaseBox } from "@/components/catalog/ProductPurchaseBox";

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
    product.description.slice(0, 155) ||
    `${product.name} - ${formatProductPrice(product)} tại ${SITE_CONFIG.brandName}.`;
  const canonicalUrl = `${SITE_CONFIG.siteUrl}/san-pham/${product.slug}`;

  return {
    title: product.name,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: `${product.name} | ${SITE_CONFIG.brandName}`,
      description,
      url: canonicalUrl,
      type: "website",
      images: product.images[0] ? [{ url: product.images[0], alt: product.name }] : undefined,
    },
  };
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
    description: product.description || product.name,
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

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_CONFIG.siteUrl },
      { "@type": "ListItem", position: 2, name: categoryLabel, item: `${SITE_CONFIG.siteUrl}${categoryHref}` },
      { "@type": "ListItem", position: 3, name: product.name, item: `${SITE_CONFIG.siteUrl}/san-pham/${product.slug}` },
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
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
    </div>
  );
}
