import Link from "next/link";
import { Suspense } from "react";
import { getPublicProducts } from "@/lib/catalog";
import { ProductCard } from "@/components/ui/ProductCard";
import { EmptyState } from "@/components/ui/Primitives";
import { CatalogControls, CatalogPagination } from "@/components/catalog/CatalogControls";

export const dynamic = "force-dynamic";

type SortOption = "newest" | "price-asc" | "price-desc" | "name-asc";

function parseSort(value: string | undefined): SortOption {
  if (value === "price-asc" || value === "price-desc" || value === "name-asc") {
    return value;
  }
  return "newest";
}

export default async function MuaBanPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string; stock?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const sort = parseSort(params.sort);
  const inStockOnly = params.stock === "1";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const result = await getPublicProducts({
    group: "mua-ban",
    search: query || undefined,
    sort,
    inStockOnly,
    page,
    pageSize: 12,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <nav aria-label="Đường dẫn" className="text-xs text-[#525C69] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#0B4F8A]">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181D] font-semibold">Máy CNC</span>
      </nav>

      <header className="space-y-1.5 pb-4 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Mua bán máy CNC</h1>
        <p className="text-sm text-[#525C69] max-w-2xl">
          Máy phay CNC, máy tiện CNC và thiết bị cơ khí chính xác. Nhấn vào từng máy để xem bảng thông số và gửi yêu cầu tư vấn.
        </p>
      </header>

      <Suspense fallback={null}>
        <CatalogControls
          initialQuery={query}
          initialSort={sort}
          initialInStock={inStockOnly}
          total={result.total}
          page={result.page}
          totalPages={result.totalPages}
          placeholder="Tìm máy phay, máy tiện, Fanuc, mã SKU..."
        />
      </Suspense>

      {result.items.length > 0 ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {result.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          <CatalogPagination
            page={result.page}
            totalPages={result.totalPages}
            basePath="/mua-ban"
            query={query}
            sort={sort}
            inStock={inStockOnly}
          />
        </>
      ) : (
        <EmptyState
          title="Chưa tìm thấy máy CNC phù hợp"
          description={
            query || inStockOnly
              ? "Thử xóa bộ lọc hoặc tìm bằng từ khóa ngắn gọn hơn."
              : "Danh sách máy đang được cập nhật. Vui lòng gửi yêu cầu để đội ngũ tư vấn máy phù hợp."
          }
          action={
            <div className="flex flex-wrap justify-center gap-3">
              {(query || inStockOnly) && (
                <Link
                  href="/mua-ban"
                  className="min-h-[44px] inline-flex items-center px-4 bg-white border border-[#B8C2CE] rounded-md text-sm font-semibold text-[#14181D] hover:bg-[#F1F4F8]"
                >
                  Xem tất cả máy
                </Link>
              )}
              <Link
                href="/bao-gia"
                className="min-h-[44px] inline-flex items-center px-4 bg-[#0B4F8A] rounded-md text-sm font-semibold text-white hover:bg-[#083B67]"
              >
                Yêu cầu báo giá
              </Link>
            </div>
          }
        />
      )}
    </div>
  );
}