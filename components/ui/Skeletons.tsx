export function CatalogGridSkeleton({ titleWidth = "w-64" }: { titleWidth?: string }) {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6"
      aria-busy="true"
      aria-label="Đang tải danh sách sản phẩm"
    >
      <div className="h-4 w-36 rounded bg-[#E5EAF0] animate-pulse" />

      <div className="space-y-2 pb-4 border-b border-[#D9DFE6]">
        <div className={`h-8 sm:h-9 ${titleWidth} max-w-full rounded bg-[#E5EAF0] animate-pulse`} />
        <div className="h-4 w-full max-w-xl rounded bg-[#EFF2F6] animate-pulse" />
      </div>

      {/* Controls bar matching CatalogControls */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="h-[44px] w-full sm:max-w-sm rounded-md bg-[#E5EAF0] animate-pulse" />
        <div className="flex gap-2">
          <div className="h-[44px] w-36 rounded-md bg-[#E5EAF0] animate-pulse" />
          <div className="h-[44px] w-28 rounded-md bg-[#E5EAF0] animate-pulse" />
        </div>
      </div>

      {/* Product cards grid matching ProductCard (aspect-[4/3] + body) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white border border-[#D9DFE6] rounded-md overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] bg-[#EFF2F6] animate-pulse" />
            <div className="p-3 sm:p-4 space-y-2.5 flex-1">
              <div className="h-3 w-20 rounded bg-[#EFF2F6] animate-pulse" />
              <div className="h-4 w-full rounded bg-[#E5EAF0] animate-pulse" />
              <div className="h-4 w-3/4 rounded bg-[#E5EAF0] animate-pulse" />
              <div className="pt-2 h-5 w-28 rounded bg-[#E5EAF0] animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10"
      aria-busy="true"
      aria-label="Đang tải thông tin sản phẩm"
    >
      <div className="h-4 w-56 max-w-full rounded bg-[#E5EAF0] animate-pulse" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-3">
          <div className="aspect-[4/3] w-full rounded-md bg-[#EFF2F6] border border-[#D9DFE6] animate-pulse" />
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-[4/3] rounded bg-[#E5EAF0] animate-pulse" />
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-2">
            <div className="h-3.5 w-32 rounded bg-[#EFF2F6] animate-pulse" />
            <div className="h-8 sm:h-9 w-full rounded bg-[#E5EAF0] animate-pulse" />
            <div className="h-8 w-2/3 rounded bg-[#E5EAF0] animate-pulse" />
          </div>

          <div className="bg-white border border-[#D9DFE6] rounded-md p-5 space-y-4">
            <div className="h-8 w-44 rounded bg-[#E5EAF0] animate-pulse" />
            <div className="h-4 w-32 rounded bg-[#EFF2F6] animate-pulse" />
            <div className="h-[48px] w-full rounded-md bg-[#E5EAF0] animate-pulse" />
            <div className="h-[44px] w-full rounded-md bg-[#EFF2F6] animate-pulse" />
          </div>

          <div className="space-y-2">
            <div className="h-5 w-40 rounded bg-[#E5EAF0] animate-pulse" />
            <div className="border border-[#D9DFE6] rounded-md divide-y divide-[#D9DFE6] bg-white">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex justify-between gap-4 p-3">
                  <div className="h-4 w-28 rounded bg-[#EFF2F6] animate-pulse" />
                  <div className="h-4 w-36 rounded bg-[#E5EAF0] animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PostListSkeleton() {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6"
      aria-busy="true"
      aria-label="Đang tải danh sách bài viết"
    >
      <div className="h-4 w-36 rounded bg-[#E5EAF0] animate-pulse" />

      <div className="space-y-2 pb-4 border-b border-[#D9DFE6]">
        <div className="h-8 sm:h-9 w-72 max-w-full rounded bg-[#E5EAF0] animate-pulse" />
        <div className="h-4 w-full max-w-lg rounded bg-[#EFF2F6] animate-pulse" />
      </div>

      <div className="flex gap-2 max-w-md">
        <div className="h-[44px] flex-1 rounded-md bg-[#E5EAF0] animate-pulse" />
        <div className="h-[44px] w-20 rounded-md bg-[#E5EAF0] animate-pulse" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white border border-[#D9DFE6] rounded-md overflow-hidden flex flex-col"
          >
            <div className="aspect-[16/10] bg-[#EFF2F6] animate-pulse" />
            <div className="p-5 space-y-2.5">
              <div className="h-3 w-24 rounded bg-[#EFF2F6] animate-pulse" />
              <div className="h-5 w-full rounded bg-[#E5EAF0] animate-pulse" />
              <div className="h-4 w-5/6 rounded bg-[#EFF2F6] animate-pulse" />
              <div className="h-4 w-2/3 rounded bg-[#EFF2F6] animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PostDetailSkeleton() {
  return (
    <div
      className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8"
      aria-busy="true"
      aria-label="Đang tải bài viết"
    >
      <div className="h-4 w-52 max-w-full rounded bg-[#E5EAF0] animate-pulse" />

      <div className="bg-white border border-[#D9DFE6] rounded-md overflow-hidden">
        <div className="aspect-[16/9] bg-[#EFF2F6] animate-pulse" />
        <div className="p-6 sm:p-8 space-y-5">
          <div className="space-y-2 pb-4 border-b border-[#ECEFF3]">
            <div className="h-3.5 w-36 rounded bg-[#EFF2F6] animate-pulse" />
            <div className="h-8 sm:h-9 w-full rounded bg-[#E5EAF0] animate-pulse" />
            <div className="h-4 w-4/5 rounded bg-[#EFF2F6] animate-pulse" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className={`h-4 rounded bg-[#EFF2F6] animate-pulse ${i % 3 === 2 ? "w-3/4" : "w-full"}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải trang chủ">
      <div className="bg-[#14181D] py-14 md:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="h-10 sm:h-12 w-full max-w-xl rounded bg-white/15 animate-pulse" />
          <div className="h-5 w-full max-w-2xl rounded bg-white/10 animate-pulse" />
          <div className="flex flex-wrap gap-3 pt-1">
            <div className="h-[48px] w-44 rounded-md bg-white/20 animate-pulse" />
            <div className="h-[48px] w-32 rounded-md bg-white/15 animate-pulse" />
            <div className="h-[48px] w-40 rounded-md bg-white/10 animate-pulse" />
          </div>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="h-7 w-56 rounded bg-[#E5EAF0] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-[#D9DFE6] rounded-md overflow-hidden">
              <div className="aspect-[4/3] bg-[#EFF2F6] animate-pulse" />
              <div className="p-4 space-y-2">
                <div className="h-4 w-full rounded bg-[#E5EAF0] animate-pulse" />
                <div className="h-5 w-24 rounded bg-[#E5EAF0] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6"
      aria-busy="true"
      aria-label="Đang tải trang quản trị"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#D9DFE6]">
        <div className="space-y-1.5">
          <div className="h-7 w-48 rounded bg-[#E5EAF0] animate-pulse" />
          <div className="h-4 w-56 rounded bg-[#EFF2F6] animate-pulse" />
        </div>
        <div className="h-[40px] w-28 rounded-md bg-[#E5EAF0] animate-pulse" />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[40px] w-24 shrink-0 rounded-md bg-[#E5EAF0] animate-pulse" />
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white border border-[#D9DFE6] rounded-md p-4 space-y-2">
            <div className="h-3.5 w-24 rounded bg-[#EFF2F6] animate-pulse" />
            <div className="h-7 w-20 rounded bg-[#E5EAF0] animate-pulse" />
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#D9DFE6] rounded-md divide-y divide-[#ECEFF3]">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4">
            <div className="h-4 w-1/3 rounded bg-[#E5EAF0] animate-pulse" />
            <div className="h-4 w-1/4 rounded bg-[#EFF2F6] animate-pulse" />
            <div className="h-7 w-20 rounded bg-[#E5EAF0] animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
