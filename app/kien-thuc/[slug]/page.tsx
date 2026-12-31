import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getPublicPostBySlug, getPublicPosts } from "@/lib/catalog";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatDateVi, slugify } from "@/lib/format";
import { looksLikeHtml, safeJsonLd, sanitizePostHtml } from "@/lib/sanitize";
import { QuoteForm } from "@/components/forms/QuoteForm";

export const revalidate = 300;

interface TocItem {
  id: string;
  label: string;
  level: 2 | 3;
}

function injectHeadingIdsAndExtractToc(html: string): { htmlWithIds: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const seen = new Map<string, number>();

  const htmlWithIds = html.replace(
    /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi,
    (_full, lvl: string, attrs: string, inner: string) => {
      const plain = inner.replace(/<[^>]+>/g, "").trim();
      if (!plain) return _full;
      const base = slugify(plain) || "muc";
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      toc.push({ id, label: plain, level: lvl === "3" ? 3 : 2 });
      const cleanAttrs = attrs.replace(/\s+id=(["']).*?\1/gi, "");
      return `<h${lvl}${cleanAttrs} id="${id}">${inner}</h${lvl}>`;
    }
  );

  return { htmlWithIds, toc };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublicPostBySlug(slug);
  if (!post) {
    return { title: "Không tìm thấy bài viết" };
  }

  const description = post.meta_description || post.excerpt || post.title;
  const url = `${SITE_CONFIG.siteUrl}/kien-thuc/${post.slug}`;

  return {
    title: post.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: post.title,
      description,
      url,
      type: "article",
      publishedTime: post.created_at,
      modifiedTime: post.updated_at || post.created_at,
      images: post.image ? [{ url: post.image, alt: post.title }] : undefined,
    },
  };
}

export default async function KienThucDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPublicPostBySlug(slug);
  if (!post) notFound();

  const related = (await getPublicPosts(6)).filter((p) => p.slug !== post.slug).slice(0, 3);
  const isHtml = looksLikeHtml(post.content);
  const rawSafeHtml = isHtml ? sanitizePostHtml(post.content) : "";
  const { htmlWithIds, toc } = isHtml
    ? injectHeadingIdsAndExtractToc(rawSafeHtml)
    : { htmlWithIds: "", toc: [] };

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.meta_description || post.excerpt || post.title,
    image: post.image || undefined,
    datePublished: post.created_at,
    dateModified: post.updated_at || post.created_at,
    author: {
      "@type": "Organization",
      name: post.author_name || SITE_CONFIG.brandName,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_CONFIG.brandName,
      url: SITE_CONFIG.siteUrl,
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_CONFIG.siteUrl },
      { "@type": "ListItem", position: 2, name: "Kiến thức", item: `${SITE_CONFIG.siteUrl}/kien-thuc` },
      { "@type": "ListItem", position: 3, name: post.title, item: `${SITE_CONFIG.siteUrl}/kien-thuc/${post.slug}` },
    ],
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(articleSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }}
      />

      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <Link href="/kien-thuc" className="hover:text-[#0B4F8A]">Kiến thức</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold truncate max-w-[60vw]">{post.title}</span>
      </nav>

      <article className="bg-white border border-[#D9DFE6] rounded-md overflow-hidden">
        {post.image && (
          <div className="relative aspect-[16/9] bg-[#EFF2F6]">
            <Image
              src={post.image}
              alt={post.title}
              fill
              priority
              sizes="(max-width: 896px) 100vw, 896px"
              className="object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-5">
          <header className="space-y-2 pb-4 border-b border-[#ECEFF3]">
            <div className="text-xs text-[#525C69] tabular-nums">
              {formatDateVi(post.created_at)}
              {post.author_name ? ` · ${post.author_name}` : ""}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D] leading-snug">
              {post.title}
            </h1>
            {(post.excerpt || post.meta_description) && (
              <p className="text-sm sm:text-base text-[#525C69] leading-relaxed">
                {post.excerpt || post.meta_description}
              </p>
            )}
          </header>

          {toc.length >= 2 && (
            <nav aria-label="Mục lục bài viết" className="bg-[#F7F8FA] border border-[#D9DFE6] rounded-md p-4 space-y-2">
              <div className="text-xs font-bold text-[#14181D] uppercase tracking-wider">Mục lục</div>
              <ul className="space-y-1 text-sm">
                {toc.map((item) => (
                  <li key={item.id} className={item.level === 3 ? "pl-4" : ""}>
                    <a href={`#${item.id}`} className="text-[#0B4F8A] hover:underline">
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {isHtml ? (
            <div
              className="space-y-4 text-base text-[#14181D] leading-relaxed [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-[#0B4F8A] [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-[#B8C2CE] [&_blockquote]:pl-4 [&_blockquote]:text-[#525C69] [&_code]:bg-[#F1F4F8] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-[#14181D] [&_pre]:text-[#E5EAF0] [&_pre]:p-4 [&_pre]:rounded [&_pre]:overflow-x-auto [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[#D9DFE6] [&_th]:bg-[#F1F4F8] [&_th]:px-3 [&_th]:py-2 [&_td]:border [&_td]:border-[#D9DFE6] [&_td]:px-3 [&_td]:py-2"
              dangerouslySetInnerHTML={{ __html: htmlWithIds }}
            />
          ) : (
            <div className="text-base text-[#14181D] leading-relaxed whitespace-pre-line">
              {post.content}
            </div>
          )}
        </div>
      </article>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/kien-thuc"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B4F8A] hover:underline"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Quay lại danh sách bài viết
        </Link>
      </div>

      {related.length > 0 && (
        <section className="space-y-4 pt-6 border-t border-[#D9DFE6]">
          <h2 className="text-lg font-bold text-[#14181D]">Bài viết liên quan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {related.map((item) => (
              <Link
                key={item.id}
                href={`/kien-thuc/${item.slug}`}
                className="bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md p-4 space-y-1.5 transition-colors"
              >
                <div className="text-xs text-[#525C69] tabular-nums">{formatDateVi(item.created_at)}</div>
                <div className="text-sm font-bold text-[#14181D] line-clamp-2">{item.title}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Form gửi yêu cầu sửa / tư vấn ở cuối bài */}
      <section className="space-y-3 pt-6 border-t border-[#D9DFE6]">
        <h2 className="text-lg font-bold text-[#14181D]">Cần hỗ trợ kiểm tra lỗi này?</h2>
        <QuoteForm defaultServiceType="sua-chua" />
      </section>
    </div>
  );
}
