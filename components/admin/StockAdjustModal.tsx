"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button, Input, Modal, Select } from "@/components/ui/Primitives";
import type { StockMovementType } from "@/lib/types";

export interface InventoryProductRow {
  id: number;
  name: string;
  sku: string | null;
  category: string;
  quantity: number;
  low_stock_threshold?: number;
}

interface StockAdjustModalProps {
  product: InventoryProductRow | null;
  onClose: () => void;
  onNotice: (type: "ok" | "err", text: string) => void;
  onSaved: () => Promise<void>;
}

export function StockAdjustModal({ product, onClose, onNotice, onSaved }: StockAdjustModalProps) {
  const [movementType, setMovementType] = useState<Exclude<StockMovementType, "in_return">>("in_purchase");
  const [quantity, setQuantity] = useState("1");
  const [unitCostVnd, setUnitCostVnd] = useState("");
  const [referenceCode, setReferenceCode] = useState("");
  const [reason, setReason] = useState("");
  const [thresholdInput, setThresholdInput] = useState("3");
  const [submitting, setSubmitting] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    if (!product) return;
    setMovementType("in_purchase");
    setQuantity("1");
    setUnitCostVnd("");
    setReferenceCode("");
    setReason("");
    setThresholdInput(String(product.low_stock_threshold ?? 3));
  }, [product]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || lockRef.current) return;
    const qty = Number.parseInt(quantity, 10);
    if (!Number.isInteger(qty) || qty <= 0) {
      onNotice("err", "Số lượng điều chỉnh phải là số nguyên dương.");
      return;
    }
    const costRaw = unitCostVnd.trim().replace(/[^\d]/g, "");
    const cost = costRaw ? Number.parseInt(costRaw, 10) : null;
    if (!reason.trim()) {
      onNotice("err", "Vui lòng nhập lý do nhập/xuất kho.");
      return;
    }

    lockRef.current = true;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          movementType,
          quantity: qty,
          unitCostVnd: movementType === "in_purchase" ? cost : null,
          referenceCode: referenceCode.trim(),
          reason: reason.trim(),
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không cập nhật được tồn kho.");
        return;
      }

      const nextThreshold = Number.parseInt(thresholdInput, 10);
      if (
        Number.isInteger(nextThreshold) &&
        nextThreshold >= 0 &&
        nextThreshold !== (product.low_stock_threshold ?? 3)
      ) {
        await fetch("/api/admin/inventory", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: product.id, lowStockThreshold: nextThreshold }),
        }).catch(() => undefined);
      }

      onNotice("ok", `Đã ghi thẻ kho cho ${product.name}.`);
      onClose();
      await onSaved();
    } catch {
      onNotice("err", "Lỗi kết nối khi ghi phiếu kho.");
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal open={Boolean(product)} title={product ? `Phiếu kho · ${product.name}` : ""} onClose={onClose}>
      {product && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-[#F7F8FA] border border-[#D9DFE6] rounded px-3.5 py-2.5 text-xs text-[#525C69] flex flex-wrap justify-between gap-2">
            <span>SKU: <strong className="text-[#14181D] tabular-nums">{product.sku || "—"}</strong></span>
            <span>Tồn hiện tại: <strong className="text-[#0B4F8A] tabular-nums">{product.quantity}</strong></span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Loại phiếu kho"
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as Exclude<StockMovementType, "in_return">)}
            >
              <option value="in_purchase">Nhập mua hàng (+)</option>
              <option value="in_adjust">Kiểm kê thừa / Cộng kho (+)</option>
              <option value="out_adjust">Xuất kiểm kê thiếu / Hỏng (-)</option>
            </Select>
            <Input
              label="Số lượng"
              type="number"
              min={1}
              max={100000}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {movementType === "in_purchase" && (
              <Input
                label="Đơn giá nhập (VND, tùy chọn)"
                inputMode="numeric"
                placeholder="VD: 2500000"
                value={unitCostVnd}
                onChange={(e) => setUnitCostVnd(e.target.value)}
              />
            )}
            <Input
              label="Mã chứng từ / PO"
              placeholder="VD: NK-2026-01"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
            />
            <Input
              label="Ngưỡng cảnh báo hết"
              type="number"
              min={0}
              max={10000}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
            />
          </div>

          <Input
            label="Lý do nhập / điều chỉnh"
            required
            placeholder="VD: Nhập lô mới từ NCC / Kiểm kê cuối tháng"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={submitting} loadingText="Đang ghi kho...">
              Lưu phiếu kho
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
