"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import type { Order } from "@/lib/types";
import { formatDateVi, formatVnd } from "@/lib/format";
import { Button, Input } from "@/components/ui/Primitives";

interface AdminReconcileFormProps {
  order: Order;
  onNotice: (type: "ok" | "err", text: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminReconcileForm({ order, onNotice, onRefresh }: AdminReconcileFormProps) {
  const expectedAmount = Math.round(Number(order.total_vnd ?? order.total_amount ?? 0));
  const [bankRef, setBankRef] = useState(order.bank_ref || "");
  const [amountInput, setAmountInput] = useState(
    String(order.reconciled_amount_vnd ?? (expectedAmount > 0 ? expectedAmount : ""))
  );
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  useEffect(() => {
    const exp = Math.round(Number(order.total_vnd ?? order.total_amount ?? 0));
    setBankRef(order.bank_ref || "");
    setAmountInput(String(order.reconciled_amount_vnd ?? (exp > 0 ? exp : "")));
    setNote("");
  }, [order.id, order.bank_ref, order.reconciled_amount_vnd, order.total_vnd, order.total_amount]);

  if (order.status === "cancelled") {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;

    const cleanRef = bankRef.trim();
    const parsedAmount = Number.parseInt(amountInput.replace(/[^\d]/g, ""), 10);
    if (cleanRef.length < 3) {
      onNotice("err", "Nhập mã giao dịch ngân hàng (tối thiểu 3 ký tự).");
      return;
    }
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      onNotice("err", "Số tiền đối soát phải là số nguyên dương (VND).");
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reconcile",
          orderId: order.id,
          bankRef: cleanRef,
          reconciledAmountVnd: parsedAmount,
          note: note.trim(),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        matched?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không lưu được đối soát chuyển khoản.");
        return;
      }
      onNotice(
        "ok",
        data.matched
          ? `Đã đối soát khớp 100% đơn ${order.order_code}.`
          : `Đã ghi nhận đối soát đơn ${order.order_code} (có chênh lệch số tiền, kiểm tra lịch sử).`
      );
      await onRefresh();
    } catch {
      onNotice("err", "Mất kết nối khi lưu đối soát chuyển khoản.");
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const reconciledDiff =
    order.reconciled_amount_vnd !== undefined && order.reconciled_amount_vnd !== null
      ? order.reconciled_amount_vnd - expectedAmount
      : null;

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#F7F8FA] border border-[#D9DFE6] rounded p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-sm text-[#14181D]">Đối soát chuyển khoản ngân hàng</div>
        {order.reconciled_at && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#166534] bg-[#F0FDF4] border border-[#86EFAC] px-2 py-0.5 rounded">
            <CheckCircle2 size={13} aria-hidden="true" />
            Đã đối soát {formatDateVi(order.reconciled_at, true)}
          </span>
        )}
      </div>

      {order.reconciled_at && (
        <div className="text-xs text-[#525C69] flex flex-wrap gap-x-4 gap-y-1">
          <span>
            Mã GD: <strong className="text-[#14181D] tabular-nums">{order.bank_ref}</strong>
          </span>
          <span>
            Thực nhận:{" "}
            <strong className="text-[#14181D] tabular-nums">
              {formatVnd(order.reconciled_amount_vnd ?? 0)}
            </strong>
          </span>
          {reconciledDiff !== null && reconciledDiff !== 0 && (
            <span className="font-semibold text-[#B42318] tabular-nums">
              Lệch {reconciledDiff > 0 ? `+${formatVnd(reconciledDiff)}` : `-${formatVnd(Math.abs(reconciledDiff))}`}
            </span>
          )}
          {order.reconciled_by_email && <span>Bởi: {order.reconciled_by_email}</span>}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Mã giao dịch / bút toán sao kê"
          required
          placeholder="VD: FT26123456789"
          value={bankRef}
          onChange={(e) => setBankRef(e.target.value)}
        />
        <Input
          label="Số tiền thực nhận (VND)"
          required
          inputMode="numeric"
          placeholder={String(expectedAmount)}
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          hint={`Giá trị đơn: ${formatVnd(expectedAmount)}`}
        />
      </div>

      <Input
        label="Ghi chú đối soát"
        placeholder="VD: Khách CK đủ nội dung NAT-..."
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <Button type="submit" loading={submitting} loadingText="Đang lưu đối soát...">
        {order.reconciled_at ? "Cập nhật đối soát CK" : "Xác nhận đối soát CK"}
      </Button>
    </form>
  );
}
