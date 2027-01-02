"use client";

import React, { useRef, useState } from "react";
import type { Order, StockReturn } from "@/lib/types";
import { formatDateVi } from "@/lib/format";
import { Button, Input } from "@/components/ui/Primitives";

interface StockReturnSectionProps {
  order: Order;
  stockReturns: StockReturn[];
  canWriteStockReturns?: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
  onRefresh: () => Promise<void>;
}

export function StockReturnSection({
  order,
  stockReturns,
  canWriteStockReturns = true,
  onNotice,
  onRefresh,
}: StockReturnSectionProps) {
  const [returnReason, setReturnReason] = useState("");
  const [returnQtyMap, setReturnQtyMap] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const lockRef = useRef(false);

  const canCreate =
    canWriteStockReturns &&
    (order.status === "shipped" || order.status === "completed") &&
    Array.isArray(order.items) &&
    order.items.length > 0;

  if (!canCreate && stockReturns.length === 0) return null;

  const handleCreateReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockRef.current) return;
    const items = (order.items || [])
      .map((it) => {
        const productId = Number(it.product_id ?? it.id);
        const qty = Number(returnQtyMap[productId] || 0);
        return { productId, quantity: Math.floor(qty) };
      })
      .filter((it) => it.productId > 0 && it.quantity > 0);

    if (!returnReason.trim() || items.length === 0) {
      onNotice("err", "Vui lòng nhập lý do và số lượng sản phẩm nhập trả (> 0).");
      return;
    }

    lockRef.current = true;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/stock-returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, reason: returnReason.trim(), items }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        adjustmentDocNo?: string | null;
        returnReceipt?: { return_code?: string };
      };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không lập được phiếu nhập trả.");
        return;
      }
      setReturnReason("");
      setReturnQtyMap({});
      const docLabel = data.adjustmentDocNo ? ` (${data.adjustmentDocNo})` : "";
      onNotice("ok", `Đã lập phiếu nhập trả ${data.returnReceipt?.return_code || ""}${docLabel}.`);
      await onRefresh();
    } catch {
      onNotice("err", "Lỗi kết nối khi lập phiếu nhập trả.");
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {canCreate && (
        <form onSubmit={handleCreateReturn} className="bg-[#F7F8FA] border border-[#D9DFE6] rounded p-4 space-y-3">
          <div className="font-bold text-sm">Lập phiếu nhập trả (hàng đã gửi quay về)</div>
          <div className="space-y-2">
            {order.items.map((item, idx) => {
              const pid = Number(item.product_id ?? item.id);
              return (
                <div key={`${pid}-${idx}`} className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate">{item.name} (đã mua: {item.quantity})</span>
                  <input
                    type="number"
                    min={0}
                    max={item.quantity}
                    placeholder="SL trả"
                    value={returnQtyMap[pid] ?? ""}
                    onChange={(e) => setReturnQtyMap((m) => ({ ...m, [pid]: e.target.value }))}
                    className="w-24 min-h-[36px] px-2 bg-white border border-[#B8C2CE] rounded tabular-nums"
                  />
                </div>
              );
            })}
          </div>
          <Input
            label="Lý do nhập trả"
            placeholder="VD: Khách giao không nhận / Hoàn về kiểm tra"
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
          />
          <Button type="submit" variant="secondary" loading={submitting} loadingText="Đang tạo...">
            Tạo phiếu nhập trả
          </Button>
        </form>
      )}

      {stockReturns.length > 0 && (
        <div className="space-y-1.5 text-xs">
          <div className="font-bold text-[#14181D]">Phiếu nhập trả đã lập</div>
          <ul className="divide-y divide-[#ECEFF3] border border-[#D9DFE6] rounded">
            {stockReturns.map((sr) => (
              <li key={sr.id} className="px-3 py-2 space-y-0.5">
                <div className="font-semibold tabular-nums">
                  {sr.return_code}
                  {sr.adjustment_doc_no ? (
                    <span className="ml-1.5 text-[#0B4F8A]">({sr.adjustment_doc_no})</span>
                  ) : null}
                  {" · "}
                  {formatDateVi(sr.created_at, true)}
                </div>
                <div className="text-[#525C69]">Lý do: {sr.reason}</div>
                {sr.stock_return_items && sr.stock_return_items.length > 0 && (
                  <div className="text-[#525C69]">
                    {sr.stock_return_items.map((it) => `${it.product_name} (+${it.quantity})`).join(", ")}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
