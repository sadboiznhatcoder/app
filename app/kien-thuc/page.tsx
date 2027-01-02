import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { BookOpen, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { getPublicPostsPaginated } from "@/lib/catalog";
import { buildPageMetadata } from "@/lib/seo";
import { formatDateVi } from "@/lib/format";
import { EmptyState } from "@/components/ui/Primitives";

export const revalidate = 300;

export const metadata: Metadata = buildPageMetadata({
  title: "Kiến thức & tài liệu CNC",
  description:
    "Tổng hợp hướng dẫn vận hành, tra cứu mã lỗi alarm, bảo dưỡng máy phay/tiện CNC và kinh nghiệm kỹ thuật từ N.A.T Automation.",
  pathname: "/kien-thuc",
});

export default async function KienThucPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const result = await getPublicPostsPaginated({
    search: query || undefined,
    page,
    pageSize: 12,
  });
  const posts = result.items;

  const makeHref = (targetPage: number) => {
    const qs = new URLSearchParams();
    if (query) qs.set("q", query);
    if (targetPage > 1) qs.set("page", String(targetPage));
    const str = qs.toString();
    return str ? `/kien-thuc?${str}` : "/kien-thuc";
  };

  const pageNumbers: number[] = [];
  for (
    let i = Math.max(1, result.page - 2);
    i <= Math.min(result.totalPages, result.page + 2);
    i++
  ) {
    pageNumbers.push(i);
  }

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

      <div className="flex items-center justify-between text-xs sm:text-sm text-[#525C69]">
        <span className="tabular-nums">
          Tìm thấy <strong className="text-[#14181D]">{result.total}</strong> bài viết
          {query ? (
            <>
              {" "}cho từ khóa <strong className="text-[#14181D]">&ldquo;{query}&rdquo;</strong>
            </>
          ) : null}
        </span>
        {result.totalPages > 1 && (
          <span className="tabular-nums">
            Trang {result.page} / {result.totalPages}
          </span>
        )}
      </div>

      {posts.length > 0 ? (
        <>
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

          {result.totalPages > 1 && (
            <nav aria-label="Phân trang bài viết" className="flex items-center justify-center gap-1.5 pt-6">
              {result.page > 1 ? (
                <Link
                  href={makeHref(result.page - 1)}
                  aria-label="Trang trước"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#B8C2CE] bg-white rounded-md hover:bg-[#F1F4F8] text-[#14181D]"
                >
                  <ChevronLeft size={18} />
                </Link>
              ) : (
                <span className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#E5EAF0] bg-[#F7F8FA] rounded-md text-[#9AA5B4]">
                  <ChevronLeft size={18} />
                </span>
              )}

              {pageNumbers.map((p) => (
                <Link
                  key={p}
                  href={makeHref(p)}
                  aria-current={p === result.page ? "page" : undefined}
                  className={`min-h-[44px] min-w-[44px] px-3 inline-flex items-center justify-center rounded-md text-sm font-semibold tabular-nums border transition-colors ${
                    p === result.page
                      ? "bg-[#0B4F8A] text-white border-[#0B4F8A]"
                      : "bg-white text-[#14181D] border-[#B8C2CE] hover:bg-[#F1F4F8]"
                  }`}
                >
                  {p}
                </Link>
              ))}

              {result.page < result.totalPages ? (
                <Link
                  href={makeHref(result.page + 1)}
                  aria-label="Trang sau"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#B8C2CE] bg-white rounded-md hover:bg-[#F1F4F8] text-[#14181D]"
                >
                  <ChevronRight size={18} />
                </Link>
              ) : (
                <span className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#E5EAF0] bg-[#F7F8FA] rounded-md text-[#9AA5B4]">
                  <ChevronRight size={18} />
                </span>
              )}
            </nav>
          )}
        </>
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
