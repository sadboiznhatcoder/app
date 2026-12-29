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

export default async function LinhKienPage({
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
    group: "linh-kien",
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
        <span className="text-[#14181D] font-semibold">Linh kiện</span>
      </nav>

      <header className="space-y-1.5 pb-4 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Linh kiện CNC & tự động hóa</h1>
        <p className="text-sm text-[#525C69] max-w-2xl">
          Servo, driver, spindle, encoder và phụ tùng thay thế. Tìm kiếm hỗ trợ tiếng Việt có dấu hoặc không dấu và mã vật tư.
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
          placeholder="Tìm servo, driver, spindle, Fanuc, mã SKU..."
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
            basePath="/linh-kien"
            query={query}
            sort={sort}
            inStock={inStockOnly}
          />
        </>
      ) : (
        <EmptyState
          title="Chưa tìm thấy linh kiện phù hợp"
          description={
            query || inStockOnly
              ? "Thử xóa bộ lọc hoặc nhập mã linh kiện ngắn hơn."
              : "Kho linh kiện đang được cập nhật. Gửi mã linh kiện cần tìm qua trang báo giá để được kiểm tra tồn kho."
          }
          action={
            <div className="flex flex-wrap justify-center gap-3">
              {(query || inStockOnly) && (
                <Link
                  href="/linh-kien"
                  className="min-h-[44px] inline-flex items-center px-4 bg-white border border-[#B8C2CE] rounded-md text-sm font-semibold text-[#14181D] hover:bg-[#F1F4F8]"
                >
                  Xem tất cả linh kiện
                </Link>
              )}
              <Link
                href="/bao-gia"
                className="min-h-[44px] inline-flex items-center px-4 bg-[#0B4F8A] rounded-md text-sm font-semibold text-white hover:bg-[#083B67]"
              >
                Gửi mã cần báo giá
              </Link>
            </div>
          }
        />
      )}
    </div>
  );
}