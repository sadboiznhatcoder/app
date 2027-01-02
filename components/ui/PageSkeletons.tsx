export function ServiceAreaSkeleton() {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10"
      aria-busy="true"
      aria-label="Đang tải thông tin khu vực dịch vụ"
    >
      <div className="h-4 w-56 max-w-full rounded bg-[#E5EAF0] animate-pulse" />

      <div className="bg-[#14181D] rounded-md p-6 sm:p-10 space-y-4">
        <div className="h-3.5 w-32 rounded bg-white/15 animate-pulse" />
        <div className="h-9 sm:h-10 w-full max-w-lg rounded bg-white/20 animate-pulse" />
        <div className="h-5 w-full max-w-2xl rounded bg-white/10 animate-pulse" />
        <div className="flex flex-wrap gap-3 pt-2">
          <div className="h-[44px] w-40 rounded-md bg-white/20 animate-pulse" />
          <div className="h-[44px] w-40 rounded-md bg-white/15 animate-pulse" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-[#D9DFE6] rounded-md p-6 space-y-3">
            <div className="h-5 w-52 rounded bg-[#E5EAF0] animate-pulse" />
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-4 w-full rounded bg-[#EFF2F6] animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-[44px] rounded bg-[#E5EAF0] animate-pulse" />
            ))}
          </div>
        </div>
        <div className="lg:col-span-6 space-y-3">
          <div className="h-5 w-56 rounded bg-[#E5EAF0] animate-pulse" />
          <div className="bg-white border border-[#D9DFE6] rounded-md p-6 space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-[44px] w-full rounded bg-[#EFF2F6] animate-pulse" />
            ))}
            <div className="h-24 w-full rounded bg-[#EFF2F6] animate-pulse" />
            <div className="h-[48px] w-40 rounded-md bg-[#E5EAF0] animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrderLookupSkeleton() {
  return (
    <div
      className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6"
      aria-busy="true"
      aria-label="Đang tải trang tra cứu"
    >
      <div className="space-y-2 pb-4 border-b border-[#D9DFE6]">
        <div className="h-8 w-72 max-w-full rounded bg-[#E5EAF0] animate-pulse" />
        <div className="h-4 w-full max-w-xl rounded bg-[#EFF2F6] animate-pulse" />
      </div>
      <div className="bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-[68px] rounded bg-[#EFF2F6] animate-pulse" />
          <div className="h-[68px] rounded bg-[#EFF2F6] animate-pulse" />
        </div>
        <div className="h-[44px] w-40 rounded-md bg-[#E5EAF0] animate-pulse" />
      </div>
    </div>
  );
}

export function SavedListsSkeleton() {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6"
      aria-busy="true"
      aria-label="Đang tải danh sách đã lưu"
    >
      <div className="space-y-2 pb-4 border-b border-[#D9DFE6]">
        <div className="h-8 w-64 max-w-full rounded bg-[#E5EAF0] animate-pulse" />
        <div className="h-4 w-full max-w-lg rounded bg-[#EFF2F6] animate-pulse" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-[44px] w-28 rounded-md bg-[#E5EAF0] animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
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
  );
}
