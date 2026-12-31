"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { formatDateVi, formatVnd, normalizePhone, ORDER_STATUS_META, QUOTE_STATUS_META } from "@/lib/format";
import type { OrderItemSnapshot, OrderStatus, QuoteStatus } from "@/lib/types";
import { Button, Input } from "@/components/ui/Primitives";

interface LookupOrder {
  orderCode: string;
  status: OrderStatus;
  totalAmount: number;
  transferContent: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemSnapshot[];
  history: Array<{ status: string; note: string; createdAt: string }>;
}

interface LookupQuote {
  requestCode: string;
  serviceType: string;
  area: string;
  controller: string;
  alarmCode: string;
  status: QuoteStatus;
  createdAt: string;
  updatedAt: string;
}

const REPAIR_TIMELINE: QuoteStatus[] = [
  "new",
  "contacted",
  "scheduled",
  "repairing",
  "testing",
  "completed",
];

function TraCuuDonContent() {
  const searchParams = useSearchParams();
  const [orderCode, setOrderCode] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<LookupOrder | null>(null);
  const [quote, setQuote] = useState<LookupQuote | null>(null);

  useEffect(() => {
    const code = searchParams.get("code");
    if (code) setOrderCode(code.toUpperCase());
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOrder(null);
    setQuote(null);

    if (!orderCode.trim() || !phone.trim()) {
      setError("Vui lòng nhập đầy đủ mã tra cứu và số điện thoại.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCode: orderCode.trim().toUpperCase(),
          phone: normalizePhone(phone),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        kind?: "order" | "quote";
        error?: string;
        order?: LookupOrder;
        quote?: LookupQuote;
      };
      if (!res.ok || !data.success) {
        setError(data.error || "Không tìm thấy thông tin khớp với mã và số điện thoại.");
        return;
      }
      if (data.kind === "quote" && data.quote) {
        setQuote(data.quote);
      } else if (data.order) {
        setOrder(data.order);
      }
    } catch {
      setError("Không thể kết nối máy chủ. Vui lòng thử lại sau.");
    } finally {
      setLoading(false);
    }
  };

  const statusMeta = order ? ORDER_STATUS_META[order.status] : null;
  const quoteMeta = quote ? QUOTE_STATUS_META[quote.status] : null;
  const currentStepIdx = quote ? REPAIR_TIMELINE.indexOf(quote.status) : -1;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <header className="space-y-1.5 pb-4 border-b border-[#D9DFE6]">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Tra cứu đơn hàng & sửa chữa</h1>
        <p className="text-sm text-[#525C69]">
          Nhập mã đơn hàng (VD: <strong>NAT-AB12CD34</strong>) hoặc mã yêu cầu sửa chữa (VD: <strong>SC-AB12CD</strong>) cùng số điện thoại đã đăng ký.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id="lookup-code"
            label="Mã đơn / mã yêu cầu"
            required
            placeholder="NAT-AB12CD34 hoặc SC-AB12CD"
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
          />
          <Input
            id="lookup-phone"
            label="Số điện thoại"
            type="tel"
            required
            placeholder="0912258461"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        {error && (
          <div role="alert" className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] text-sm px-4 py-3 rounded-md">
            {error}
          </div>
        )}

        <Button type="submit" disabled={loading}>
          <Search size={16} aria-hidden="true" />
          {loading ? "Đang tra cứu..." : "Kiểm tra tiến độ"}
        </Button>
      </form>

      {quote && quoteMeta && (
        <section className="bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEFF3]">
            <div>
              <div className="text-xs text-[#525C69]">Mã yêu cầu sửa chữa / báo giá</div>
              <div className="text-xl font-bold text-[#14181D] tabular-nums">{quote.requestCode}</div>
              <div className="text-xs text-[#525C69] mt-0.5 tabular-nums">
                Gửi lúc: {formatDateVi(quote.createdAt, true)}
              </div>
            </div>
            <div className={`px-3 py-1.5 border border-[#D9DFE6] rounded text-sm font-semibold ${quoteMeta.textClass}`}>
              {quoteMeta.label}
            </div>
          </div>

          <div className="spec-grid grid grid-cols-1 sm:grid-cols-3">
            <div className="spec-cell px-4 py-2.5">
              <div className="text-xs text-[#525C69]">Khu vực</div>
              <div className="text-sm font-semibold text-[#14181D]">{quote.area || "—"}</div>
            </div>
            <div className="spec-cell px-4 py-2.5">
              <div className="text-xs text-[#525C69]">Hệ điều khiển</div>
              <div className="text-sm font-semibold text-[#14181D]">{quote.controller || "—"}</div>
            </div>
            <div className="spec-cell px-4 py-2.5">
              <div className="text-xs text-[#525C69]">Mã lỗi</div>
              <div className="text-sm font-semibold text-[#14181D] tabular-nums">{quote.alarmCode || "—"}</div>
            </div>
          </div>

          {quote.status !== "cancelled" && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[#14181D]">Dòng thời gian xử lý</h2>
              <ol className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {REPAIR_TIMELINE.map((step, idx) => {
                  const done = currentStepIdx >= idx;
                  const meta = QUOTE_STATUS_META[step];
                  return (
                    <li
                      key={step}
                      className={`px-3 py-2 rounded border text-xs font-semibold ${
                        done
                          ? "bg-[#EFF6FF] border-[#0B4F8A] text-[#0B4F8A]"
                          : "bg-[#F7F8FA] border-[#D9DFE6] text-[#525C69]"
                      }`}
                    >
                      {idx + 1}. {meta.label}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </section>
      )}

      {order && statusMeta && (
        <section className="bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEFF3]">
            <div>
              <div className="text-xs text-[#525C69]">Mã đơn hàng</div>
              <div className="text-xl font-bold text-[#14181D] tabular-nums">{order.orderCode}</div>
              <div className="text-xs text-[#525C69] mt-0.5 tabular-nums">
                Đặt lúc: {formatDateVi(order.createdAt, true)}
              </div>
            </div>
            <div className={`px-3 py-1.5 border rounded text-sm font-semibold ${statusMeta.textClass} ${statusMeta.borderClass}`}>
              {statusMeta.label}
            </div>
          </div>

          <p className="text-sm text-[#525C69]">{statusMeta.description}</p>

          <div className="spec-grid grid grid-cols-1 sm:grid-cols-2">
            <div className="spec-cell px-4 py-2.5">
              <div className="text-xs text-[#525C69]">Tổng tiền</div>
              <div className="text-base font-bold text-[#0B4F8A] tabular-nums">{formatVnd(order.totalAmount)}</div>
            </div>
            <div className="spec-cell px-4 py-2.5">
              <div className="text-xs text-[#525C69]">Nội dung chuyển khoản</div>
              <div className="text-base font-bold text-[#14181D] tabular-nums">{order.transferContent}</div>
            </div>
          </div>

          {order.items.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[#14181D]">Sản phẩm trong đơn</h2>
              <ul className="divide-y divide-[#ECEFF3] border border-[#D9DFE6] rounded-md">
                {order.items.map((item, idx) => (
                  <li key={`${item.id}-${idx}`} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#14181D] truncate">{item.name}</div>
                      <div className="text-xs text-[#525C69] tabular-nums">
                        SL: {item.quantity} × {formatVnd(item.price)}
                      </div>
                    </div>
                    <div className="font-semibold text-[#14181D] tabular-nums shrink-0">
                      {formatVnd(item.line_total ?? item.price * item.quantity)}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {order.history.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-[#14181D]">Lịch sử trạng thái</h2>
              <ol className="space-y-2.5 border-l-2 border-[#D9DFE6] pl-4 ml-1.5">
                {order.history.map((h, idx) => {
                  const meta = ORDER_STATUS_META[h.status as OrderStatus];
                  return (
                    <li key={`${h.createdAt}-${idx}`} className="text-sm">
                      <div className="font-semibold text-[#14181D]">
                        {meta ? meta.label : h.status}
                      </div>
                      <div className="text-xs text-[#525C69] tabular-nums">
                        {formatDateVi(h.createdAt, true)}
                        {h.note ? ` · ${h.note}` : ""}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function TraCuuDonPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 text-sm text-[#525C69]">
          Đang tải trang tra cứu...
        </div>
      }
    >
      <TraCuuDonContent />
    </Suspense>
  );
}
