"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { Order, OrderStatus, StockReturn } from "@/lib/types";
import { formatDateVi, ORDER_STATUS_META } from "@/lib/format";
import { getAllowedNextStatuses, requiresRefundReason } from "@/lib/order-state";
import { Button, Input, Select } from "@/components/ui/Primitives";
import { StockReturnSection } from "@/components/admin/StockReturnSection";

interface OrderLifecycleControlsProps {
  order: Order;
  stockReturns: StockReturn[];
  canWriteOrders?: boolean;
  canWriteStockReturns?: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
  onRefresh: () => Promise<void>;
}

export function OrderLifecycleControls({
  order,
  stockReturns,
  canWriteOrders = true,
  canWriteStockReturns = true,
  onNotice,
  onRefresh,
}: OrderLifecycleControlsProps) {
  const allowedNext = getAllowedNextStatuses(order.status);
  const [nextStatus, setNextStatus] = useState<OrderStatus>(allowedNext[0] ?? order.status);
  const [note, setNote] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [lateNote, setLateNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const next = getAllowedNextStatuses(order.status);
    setNextStatus(next[0] ?? order.status);
    setNote("");
    setRefundReason("");
    setLateNote("");
  }, [order.id, order.status]);

  const needRefund = requiresRefundReason(order.status, nextStatus);

  const runPatch = async (payload: Record<string, unknown>, okText: string) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không cập nhật được đơn hàng.");
        return;
      }
      onNotice("ok", okText);
      await onRefresh();
    } catch {
      onNotice("err", "Lỗi kết nối khi cập nhật đơn.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransition = async () => {
    if (needRefund && !refundReason.trim()) {
      onNotice("err", "Hủy đơn đã thanh toán bắt buộc nhập lý do hoàn tiền.");
      return;
    }
    await runPatch(
      {
        orderId: order.id,
        newStatus: nextStatus,
        note: note.trim(),
        refundReason: refundReason.trim(),
      },
      `Đã cập nhật đơn ${order.order_code}.`
    );
  };

  return (
    <div className="space-y-4">
      {order.needs_attention && (
        <div className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] rounded p-3.5 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle size={15} aria-hidden="true" />
            Cần xử lý (tiền về sau khi hủy)
          </div>
          <div>{order.attention_reason || "Cần đối soát chuyển khoản và hoàn tiền hoặc tạo đơn mới."}</div>
          {canWriteOrders && (
            <Button
              variant="secondary"
              disabled={submitting}
              className="min-h-[36px] px-3 text-xs"
              onClick={() =>
                runPatch(
                  { action: "resolveAttention", orderId: order.id, note: lateNote.trim() },
                  `Đã đánh dấu đã xử lý đơn ${order.order_code}.`
                )
              }
            >
              Đánh dấu đã xử lý
            </Button>
          )}
        </div>
      )}

      <div className="text-xs text-[#525C69] flex flex-wrap gap-x-4 gap-y-1">
        {order.status === "pending" && order.expires_at && (
          <span>Hạn giữ kho: <strong className="tabular-nums text-[#8A5A00]">{formatDateVi(order.expires_at, true)}</strong></span>
        )}
        {order.restocked_at && (
          <span>Đã hoàn kho: <strong className="tabular-nums text-[#166534]">{formatDateVi(order.restocked_at, true)}</strong></span>
        )}
        {order.refund_reason && (
          <span>Lý do hoàn tiền: <strong className="text-[#14181D]">{order.refund_reason}</strong></span>
        )}
      </div>

      {canWriteOrders && allowedNext.length > 0 ? (
        <div className="bg-[#F7F8FA] border border-[#D9DFE6] rounded p-4 space-y-3">
          <div className="font-bold">Cập nhật trạng thái</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Trạng thái hợp lệ tiếp theo"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
            >
              {allowedNext.map((st) => (
                <option key={st} value={st}>{ORDER_STATUS_META[st].label}</option>
              ))}
            </Select>
            <Input
              label="Ghi chú thay đổi"
              placeholder="VD: Đã nhận CK MB Bank..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {needRefund && (
            <Input
              label="Lý do hoàn tiền (bắt buộc)"
              required
              placeholder="VD: Khách đổi ý / Hết hàng kho thực tế"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
            />
          )}
          <Button disabled={submitting} onClick={handleTransition}>
            {submitting ? "Đang lưu..." : "Lưu trạng thái"}
          </Button>
        </div>
      ) : canWriteOrders && order.status === "cancelled" ? (
        <div className="bg-[#F7F8FA] border border-[#D9DFE6] rounded p-4 space-y-2.5">
          <div className="font-bold text-xs text-[#14181D]">Đơn đã hủy — Tiền về muộn?</div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Ghi chú giao dịch tiền về sau hủy..."
              value={lateNote}
              onChange={(e) => setLateNote(e.target.value)}
              className="flex-1 min-h-[40px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md"
            />
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() =>
                runPatch(
                  { orderId: order.id, newStatus: "paid", latePayment: true, note: lateNote.trim() },
                  `Đã đưa đơn ${order.order_code} vào danh sách Cần xử lý.`
                )
              }
            >
              Gắn cờ cần xử lý
            </Button>
          </div>
        </div>
      ) : null}

      <StockReturnSection
        order={order}
        stockReturns={stockReturns}
        canWriteStockReturns={canWriteStockReturns}
        onNotice={onNotice}
        onRefresh={onRefresh}
      />
    </div>
  );
}
