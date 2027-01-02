"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function OrderExpiryCountdown({ expiresAt }: { expiresAt?: string | null }) {
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    if (!expiresAt) {
      setRemainingMs(null);
      return;
    }
    const target = new Date(expiresAt).getTime();
    if (Number.isNaN(target)) {
      setRemainingMs(null);
      return;
    }
    const tick = () => setRemainingMs(Math.max(0, target - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (!expiresAt || remainingMs === null) return null;
  const expired = remainingMs <= 0;

  return (
    <div
      role="status"
      className={`flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-sm ${
        expired
          ? "bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]"
          : "bg-[#FFFBEB] border-[#FCD34D] text-[#8A5A00]"
      }`}
    >
      <Clock size={16} className="shrink-0" aria-hidden="true" />
      {expired ? (
        <span>
          Đơn hàng đã hết thời gian giữ kho. Nếu bạn đã chuyển khoản, vui lòng gọi kỹ thuật để được đối soát.
        </span>
      ) : (
        <span>
          Thời gian giữ kho còn lại:{" "}
          <strong className="tabular-nums font-bold">{formatRemaining(remainingMs)}</strong>
          {" "}— sau hạn này đơn chưa thanh toán sẽ tự hủy và hoàn kho.
        </span>
      )}
    </div>
  );
}
