"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDownUp, Boxes, Download, Printer, RefreshCw } from "lucide-react";
import type { StockMovement, StockMovementType } from "@/lib/types";
import { formatDateVi, formatVnd } from "@/lib/format";
import { Button, DataTable } from "@/components/ui/Primitives";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { StockAdjustModal, type InventoryProductRow } from "@/components/admin/StockAdjustModal";
import {
  PrintableVoucherModal,
  type PrintableVoucherData,
} from "@/components/admin/PrintableVoucherModal";

const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  in_purchase: "Nhập mua",
  in_adjust: "Cộng kiểm kê",
  out_adjust: "Xuất điều chỉnh",
  in_return: "Nhập trả hàng",
};

interface AdminInventoryPanelProps {
  canWriteInventory: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
}

export function AdminInventoryPanel({ canWriteInventory, onNotice }: AdminInventoryPanelProps) {
  const [view, setView] = useState<"stock" | "movements">("stock");
  const [search, setSearch] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);

  const [stockRows, setStockRows] = useState<InventoryProductRow[]>([]);
  const [stockMeta, setStockMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [movementsMeta, setMovementsMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [activeProduct, setActiveProduct] = useState<InventoryProductRow | null>(null);
  const [printVoucher, setPrintVoucher] = useState<PrintableVoucherData | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadData = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          view,
          page: String(page),
          pageSize: "25",
        });
        if (debouncedQ) params.set("q", debouncedQ);
        if (view === "stock" && lowOnly) params.set("lowOnly", "1");

        const res = await fetch(`/api/admin/inventory?${params.toString()}`);
        const data = (await res.json()) as {
          success?: boolean;
          items?: InventoryProductRow[] & StockMovement[];
          page?: number;
          total?: number;
          totalPages?: number;
          migrationMissing?: boolean;
          error?: string;
        };
        if (!res.ok || !data.success) {
          onNotice("err", data.error || "Không tải được dữ liệu kho.");
          return;
        }
        setMigrationMissing(Boolean(data.migrationMissing));
        const meta = {
          page: data.page || page,
          total: data.total || 0,
          totalPages: data.totalPages || 1,
        };
        if (view === "stock") {
          setStockRows((data.items || []) as InventoryProductRow[]);
          setStockMeta(meta);
        } else {
          setMovements((data.items || []) as StockMovement[]);
          setMovementsMeta(meta);
        }
      } catch {
        onNotice("err", "Lỗi kết nối khi tải dữ liệu kho.");
      } finally {
        setLoading(false);
      }
    },
    [view, debouncedQ, lowOnly, onNotice]
  );

  useEffect(() => {
    void loadData(1);
  }, [loadData]);

  const currentMeta = view === "stock" ? stockMeta : movementsMeta;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setView("stock")}
            className={`min-h-[40px] px-3.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
              view === "stock"
                ? "bg-[#0B4F8A] border-[#0B4F8A] text-white"
                : "bg-white border-[#B8C2CE] text-[#14181D] hover:bg-[#F1F4F8]"
            }`}
          >
            <Boxes size={15} aria-hidden="true" />
            Tồn kho & cảnh báo
          </button>
          <button
            type="button"
            onClick={() => setView("movements")}
            className={`min-h-[40px] px-3.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 border cursor-pointer ${
              view === "movements"
                ? "bg-[#0B4F8A] border-[#0B4F8A] text-white"
                : "bg-white border-[#B8C2CE] text-[#14181D] hover:bg-[#F1F4F8]"
            }`}
          >
            <ArrowDownUp size={15} aria-hidden="true" />
            Sổ xuất nhập kho
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            placeholder={view === "stock" ? "Tìm tên hoặc SKU..." : "Tìm SP, chứng từ, lý do..."}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[40px] px-3 text-xs bg-white border border-[#B8C2CE] rounded-md min-w-[200px]"
          />
          {view === "stock" && (
            <button
              type="button"
              onClick={() => setLowOnly((v) => !v)}
              className={`min-h-[40px] px-3 text-xs font-semibold border rounded-md cursor-pointer ${
                lowOnly
                  ? "bg-[#FEF2F2] border-[#991B1B] text-[#991B1B]"
                  : "bg-white border-[#B8C2CE] text-[#14181D] hover:bg-[#F1F4F8]"
              }`}
            >
              Chỉ sắp hết (≤ 3)
            </button>
          )}
          <Button
            variant="secondary"
            onClick={() => void loadData(currentMeta.page)}
            loading={loading}
            className="min-h-[40px] px-3 text-xs"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Tải lại
          </Button>
          <a
            href="/api/admin/export?type=inventory"
            className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-xs font-semibold text-[#14181D] rounded-md"
          >
            <Download size={14} aria-hidden="true" />
            Xuất thẻ kho (CSV)
          </a>
        </div>
      </div>

      {migrationMissing && (
        <div className="bg-[#FFFBEB] border border-[#FCD34D] text-[#8A5A00] text-xs px-4 py-3 rounded-md">
          Chưa chạy migration <code>011_inventory_ledger_and_customers.sql</code> nên thẻ kho & ngưỡng tùy chỉnh chưa kích hoạt trên DB.
        </div>
      )}

      {view === "stock" ? (
        <DataTable headers={["Sản phẩm", "SKU", "Tồn hiện tại", "Ngưỡng cảnh báo", "Trạng thái", "Thao tác"]}>
          {stockRows.map((item) => {
            const threshold = item.low_stock_threshold ?? 3;
            const isOut = item.quantity <= 0;
            const isLow = item.quantity > 0 && item.quantity <= threshold;
            return (
              <tr key={item.id} className="hover:bg-[#F7F8FA]">
                <td className="px-4 py-3 font-semibold max-w-[260px] truncate">{item.name}</td>
                <td className="px-4 py-3 tabular-nums text-[#525C69]">{item.sku || "—"}</td>
                <td className="px-4 py-3 tabular-nums font-bold text-[#14181D]">{item.quantity}</td>
                <td className="px-4 py-3 tabular-nums text-[#525C69]">{threshold}</td>
                <td className="px-4 py-3 text-xs font-semibold">
                  {isOut ? (
                    <span className="text-[#991B1B]">Hết hàng</span>
                  ) : isLow ? (
                    <span className="text-[#8A5A00]">Sắp hết</span>
                  ) : (
                    <span className="text-[#166534]">Đủ kho</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {canWriteInventory ? (
                    <Button
                      variant="secondary"
                      onClick={() => setActiveProduct(item)}
                      className="min-h-[36px] px-3 text-xs"
                    >
                      Nhập / Điều chỉnh
                    </Button>
                  ) : (
                    <span className="text-xs text-[#525C69]">Chỉ xem</span>
                  )}
                </td>
              </tr>
            );
          })}
          {stockRows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-4 py-6 text-center text-[#525C69]">
                {loading ? "Đang tải..." : "Không có sản phẩm phù hợp."}
              </td>
            </tr>
          )}
        </DataTable>
      ) : (
        <DataTable headers={["Thời gian", "Sản phẩm", "Loại", "Biến động", "Tồn sau", "Chứng từ / Lý do", "Người lập", "In"]}>
          {movements.map((mv) => (
            <tr key={mv.id} className="hover:bg-[#F7F8FA]">
              <td className="px-4 py-2.5 text-xs text-[#525C69] tabular-nums whitespace-nowrap">
                {formatDateVi(mv.created_at, true)}
              </td>
              <td className="px-4 py-2.5 text-xs font-semibold max-w-[200px] truncate">{mv.product_name}</td>
              <td className="px-4 py-2.5 text-xs">{MOVEMENT_LABELS[mv.movement_type] || mv.movement_type}</td>
              <td
                className={`px-4 py-2.5 text-xs font-bold tabular-nums ${
                  mv.quantity_delta > 0 ? "text-[#166534]" : "text-[#B42318]"
                }`}
              >
                {mv.quantity_delta > 0 ? `+${mv.quantity_delta}` : mv.quantity_delta}
              </td>
              <td className="px-4 py-2.5 text-xs tabular-nums">{mv.quantity_after}</td>
              <td className="px-4 py-2.5 text-xs text-[#525C69] max-w-[240px]">
                {mv.document_no && (
                  <div className="font-semibold text-[#0B4F8A] tabular-nums">{mv.document_no}</div>
                )}
                <div className="text-[#14181D]">
                  {mv.reference_code ? `[${mv.reference_code}] ` : ""}
                  {mv.reason}
                </div>
                {mv.unit_cost_vnd !== null && mv.unit_cost_vnd > 0 && (
                  <div className="text-[11px] tabular-nums">Giá nhập: {formatVnd(mv.unit_cost_vnd)}</div>
                )}
              </td>
              <td className="px-4 py-2.5 text-xs text-[#525C69]">{mv.created_by_email || "—"}</td>
              <td className="px-4 py-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setPrintVoucher({ kind: "stock_movement", data: mv })}
                  className="min-h-[34px] px-2.5 text-xs whitespace-nowrap"
                >
                  <Printer size={13} aria-hidden="true" />
                  In phiếu
                </Button>
              </td>
            </tr>
          ))}
          {movements.length === 0 && (
            <tr>
              <td colSpan={8} className="px-4 py-6 text-center text-[#525C69]">
                {loading ? "Đang tải..." : "Chưa có giao dịch sổ kho nào."}
              </td>
            </tr>
          )}
        </DataTable>
      )}

      <AdminPagination
        page={currentMeta.page}
        totalPages={currentMeta.totalPages}
        total={currentMeta.total}
        loading={loading}
        onPageChange={(nextPage) => void loadData(nextPage)}
      />

      <StockAdjustModal
        product={activeProduct}
        onClose={() => setActiveProduct(null)}
        onNotice={onNotice}
        onSaved={() => loadData(currentMeta.page)}
      />

      <PrintableVoucherModal
        voucher={printVoucher}
        onClose={() => setPrintVoucher(null)}
      />
    </div>
  );
}
