import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { BookOpen, Search } from "lucide-react";
import { getPublicPosts } from "@/lib/catalog";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatDateVi, removeVietnameseTones } from "@/lib/format";
import { EmptyState } from "@/components/ui/Primitives";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Kiến thức & tài liệu CNC",
  description:
    "Tổng hợp hướng dẫn vận hành, tra cứu mã lỗi alarm, bảo dưỡng máy phay/tiện CNC và kinh nghiệm kỹ thuật từ N.A.T Automation.",
  alternates: { canonical: `${SITE_CONFIG.siteUrl}/kien-thuc` },
};

export default async function KienThucPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const allPosts = await getPublicPosts(60);

  const posts = query
    ? allPosts.filter((post) => {
        const needle = removeVietnameseTones(query.toLowerCase());
        const hay = removeVietnameseTones(
          `${post.title} ${post.excerpt} ${post.meta_description}`.toLowerCase()
        );
        return hay.includes(needle);
      })
    : allPosts;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Kiến thức</span>
      </nav>

      <header className="space-y-1.5 pb-4 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Kiến thức & tài liệu CNC</h1>
        <p className="text-sm text-[#525C69] max-w-2xl">
          Bài viết kỹ thuật, hướng dẫn xử lý lỗi thường gặp và lưu ý vận hành máy CNC.
        </p>
      </header>

      <form action="/kien-thuc" method="GET" className="flex gap-2 max-w-md" role="search">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#525C69]"
            aria-hidden="true"
          />
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Tìm bài viết, mã lỗi Fanuc, Siemens..."
            className="w-full min-h-[44px] pl-9 pr-3 text-sm bg-white border border-[#B8C2CE] rounded-md placeholder:text-[#7A8694]"
          />
        </div>
        <button
          type="submit"
          className="min-h-[44px] px-4 bg-[#0B4F8A] hover:bg-[#083B67] text-white text-sm font-semibold rounded-md cursor-pointer"
        >
          Tìm
        </button>
      </form>

      {posts.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {posts.map((post) => (
            <Link
              key={post.id}
              href={`/kien-thuc/${post.slug}`}
              className="group bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md overflow-hidden flex flex-col transition-colors"
            >
              {post.image ? (
                <div className="relative aspect-[16/10] bg-[#EFF2F6] overflow-hidden">
                  <Image
                    src={post.image}
                    alt={post.title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover"
                  />
                </div>
              ) : (
                <div className="aspect-[16/10] bg-[#EFF2F6] flex items-center justify-center text-[#7A8694]">
                  <BookOpen size={24} aria-hidden="true" />
                </div>
              )}
              <div className="p-5 flex flex-col flex-1 gap-2">
                <div className="text-xs text-[#525C69] tabular-nums">
                  {formatDateVi(post.created_at)}
                </div>
                <h2 className="text-base font-bold text-[#14181D] line-clamp-2 group-hover:text-[#0B4F8A] transition-colors">
                  {post.title}
                </h2>
                {(post.excerpt || post.meta_description) && (
                  <p className="text-sm text-[#525C69] line-clamp-3 leading-relaxed">
                    {post.excerpt || post.meta_description}
                  </p>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          title="Chưa tìm thấy bài viết phù hợp"
          description={
            query
              ? "Thử tìm bằng từ khóa khác hoặc xem toàn bộ bài viết."
              : "Kho tài liệu kỹ thuật đang được biên soạn và cập nhật."
          }
          action={
            query ? (
              <Link
                href="/kien-thuc"
                className="min-h-[44px] inline-flex items-center px-4 bg-white border border-[#B8C2CE] rounded-md text-sm font-semibold text-[#14181D] hover:bg-[#F1F4F8]"
              >
                Xem tất cả bài viết
              </Link>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
