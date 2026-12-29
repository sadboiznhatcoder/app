import type { ProductSpec } from "@/lib/types";
import { SITE_CONFIG } from "@/lib/site-config";

interface SpecTitleBlockProps {
  sku?: string | null;
  categoryLabel: string;
  specs: ProductSpec[];
  stockQuantity: number;
}

/**
 * Signature visual motif: CNC Engineering Drawing Title-Block specification table.
 * Clean hairline 1px grid with tabular numerals — zero decorative gradients or pills.
 */
export function SpecTitleBlock({ sku, categoryLabel, specs, stockQuantity }: SpecTitleBlockProps) {
  const rows: ProductSpec[] = [
    ...(sku ? [{ label: "Mã vật tư (SKU)", value: sku }] : []),
    { label: "Nhóm sản phẩm", value: categoryLabel },
    { label: "Tình trạng kho", value: stockQuantity > 0 ? `Còn ${stockQuantity}` : "Liên hệ đặt hàng" },
    ...specs,
  ];

  return (
    <section aria-label="Bảng thông số kỹ thuật" className="bg-white">
      <div className="spec-grid grid grid-cols-1 sm:grid-cols-2">
        {rows.map((spec, idx) => (
          <div key={`${spec.label}-${idx}`} className="spec-cell px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-[#525C69] tracking-wide">
              {spec.label}
            </div>
            <div className="text-sm font-semibold text-[#14181D] tabular-nums mt-0.5 break-words">
              {spec.value}
            </div>
          </div>
        ))}
        <div className="spec-cell px-3.5 py-2.5 sm:col-span-2 bg-[#F7F8FA] flex flex-wrap items-center justify-between gap-2 text-xs text-[#525C69]">
          <span>Đơn vị cung cấp: {SITE_CONFIG.brandName}</span>
          {SITE_CONFIG.phoneDisplay && (
            <span className="tabular-nums">Hỗ trợ kỹ thuật: {SITE_CONFIG.phoneDisplay}</span>
          )}
        </div>
      </div>
    </section>
  );
}
