"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Banknote, ClipboardList, Package, RefreshCw, Wrench } from "lucide-react";
import { formatDateVi, formatVnd, ORDER_STATUS_META } from "@/lib/format";
import { Button, ErrorState } from "@/components/ui/Primitives";
import type { OrderStatus } from "@/lib/types";

interface OverviewResponse {
  success: boolean;
  monthLabel: string;
  metrics: {
    pendingOrders: number | null;
    paidOrders: number | null;
    needsAttentionOrders: number | null;
    paidRevenueVnd: number | null;
    revenueTruncated: boolean;
    lowStockCount: number | null;
    newQuotes: number | null;
  };
  actionQueue: {
    orders: Array<{
      id: string;
      order_code: string;
      customer_name: string;
      total_vnd: number | null;
      total_amount: number;
      status: OrderStatus;
      created_at: string;
    }>;
    lowStock: Array<{
      id: number;
      name: string;
      sku: string | null;
      quantity: number;
    }>;
    quotes: Array<{
      id: string;
      request_code: string;
      customer_name: string;
      service_type: string;
      created_at: string;
    }>;
  };
  integrations?: {
    resendConfigured: boolean;
    telegramConfigured: boolean;
    einvoiceProviderConfigured: boolean;
  };
}

interface AdminOverviewPanelProps {
  onJumpTab: (tab: "orders" | "products" | "quotes") => void;
  onSelectOrder?: (orderId: string) => void;
}

export function AdminOverviewPanel({ onJumpTab, onSelectOrder }: AdminOverviewPanelProps) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/overview");
      const json = (await res.json()) as OverviewResponse & { error?: string };
      if (!res.ok || !json.success) {
        setError(json.error || "Không tải được dữ liệu tổng quan.");
      } else {
        setData(json);
      }
    } catch {
      setError("Lỗi kết nối khi tải tổng quan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="bg-white border border-[#D9DFE6] rounded-md p-4 h-24 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return <ErrorState description={error} onRetry={() => void loadOverview()} />;
  }

  if (!data) return null;

  const { metrics, actionQueue, monthLabel, integrations } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#14181D]">Tổng quan vận hành</h2>
          <p className="text-xs text-[#525C69]">Số liệu trực tiếp theo quyền tài khoản · Tháng {monthLabel}</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => void loadOverview()}
          loading={loading}
          className="min-h-[38px] px-3 text-xs"
        >
          <RefreshCw size={14} aria-hidden="true" />
          Làm mới số liệu
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {metrics.pendingOrders !== null && (
          <button
            type="button"
            onClick={() => onJumpTab("orders")}
            className="text-left bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md p-4 space-y-1 cursor-pointer transition-colors"
          >
            <div className="text-xs text-[#525C69]">Đơn chờ thanh toán</div>
            <div className="text-2xl font-bold text-[#8A5A00] tabular-nums">{metrics.pendingOrders}</div>
          </button>
        )}

        {metrics.paidOrders !== null && (
          <button
            type="button"
            onClick={() => onJumpTab("orders")}
            className="text-left bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md p-4 space-y-1 cursor-pointer transition-colors"
          >
            <div className="text-xs text-[#525C69]">Đã thu CK (chờ giao)</div>
            <div className="text-2xl font-bold text-[#0B4F8A] tabular-nums">{metrics.paidOrders}</div>
          </button>
        )}

        {metrics.needsAttentionOrders !== null && (
          <button
            type="button"
            onClick={() => onJumpTab("orders")}
            className={`text-left rounded-md p-4 space-y-1 border cursor-pointer transition-colors ${
              metrics.needsAttentionOrders > 0
                ? "bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]"
                : "bg-white border-[#D9DFE6] hover:border-[#0B4F8A]"
            }`}
          >
            <div className="text-xs flex items-center gap-1 opacity-85">
              <AlertTriangle size={13} aria-hidden="true" />
              Đơn cần xử lý
            </div>
            <div className="text-2xl font-bold tabular-nums">{metrics.needsAttentionOrders}</div>
          </button>
        )}

        {metrics.paidRevenueVnd !== null && (
          <div className="bg-white border border-[#D9DFE6] rounded-md p-4 space-y-1">
            <div className="text-xs text-[#525C69] flex items-center gap-1">
              <Banknote size={13} aria-hidden="true" />
              Doanh thu tháng {monthLabel}
            </div>
            <div className="text-xl sm:text-2xl font-bold text-[#166534] tabular-nums">
              {formatVnd(metrics.paidRevenueVnd)}
            </div>
            {metrics.revenueTruncated && (
              <p className="text-[11px] text-[#8A5A00]">Tạm tính 1.000 đơn gần nhất trong tháng.</p>
            )}
          </div>
        )}

        {metrics.lowStockCount !== null && (
          <button
            type="button"
            onClick={() => onJumpTab("products")}
            className="text-left bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md p-4 space-y-1 cursor-pointer transition-colors"
          >
            <div className="text-xs text-[#525C69] flex items-center gap-1">
              <Package size={13} aria-hidden="true" />
              Sản phẩm sắp hết (≤ 3)
            </div>
            <div className="text-2xl font-bold text-[#14181D] tabular-nums">{metrics.lowStockCount}</div>
          </button>
        )}

        {metrics.newQuotes !== null && (
          <button
            type="button"
            onClick={() => onJumpTab("quotes")}
            className="text-left bg-white border border-[#D9DFE6] hover:border-[#0B4F8A] rounded-md p-4 space-y-1 cursor-pointer transition-colors"
          >
            <div className="text-xs text-[#525C69] flex items-center gap-1">
              <Wrench size={13} aria-hidden="true" />
              Yêu cầu báo giá / sửa mới
            </div>
            <div className="text-2xl font-bold text-[#0B4F8A] tabular-nums">{metrics.newQuotes}</div>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {metrics.pendingOrders !== null && (
          <section className="bg-white border border-[#D9DFE6] rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#14181D] flex items-center gap-1.5">
                <ClipboardList size={15} aria-hidden="true" className="text-[#0B4F8A]" />
                Đơn cần xử lý ngay
              </h3>
              <button
                type="button"
                onClick={() => onJumpTab("orders")}
                className="text-xs font-semibold text-[#0B4F8A] hover:underline cursor-pointer"
              >
                Mở tab Đơn
              </button>
            </div>
            {actionQueue.orders.length === 0 ? (
              <p className="text-xs text-[#525C69]">Chưa có đơn pending hoặc chờ giao.</p>
            ) : (
              <ul className="divide-y divide-[#ECEFF3] text-xs">
                {actionQueue.orders.map((ord) => (
                  <li key={ord.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => (onSelectOrder ? onSelectOrder(ord.id) : onJumpTab("orders"))}
                        className="font-bold text-[#0B4F8A] hover:underline tabular-nums cursor-pointer"
                      >
                        {ord.order_code}
                      </button>
                      <div className="text-[#525C69] truncate">
                        {ord.customer_name} · {ORDER_STATUS_META[ord.status]?.label ?? ord.status}
                      </div>
                    </div>
                    <span className="font-semibold text-[#14181D] tabular-nums shrink-0">
                      {formatVnd(ord.total_vnd ?? ord.total_amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {metrics.lowStockCount !== null && (
          <section className="bg-white border border-[#D9DFE6] rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#14181D]">Tồn kho thấp</h3>
              <button
                type="button"
                onClick={() => onJumpTab("products")}
                className="text-xs font-semibold text-[#0B4F8A] hover:underline cursor-pointer"
              >
                Mở tab Kho
              </button>
            </div>
            {actionQueue.lowStock.length === 0 ? (
              <p className="text-xs text-[#525C69]">Không có sản phẩm nào dưới mức cảnh báo.</p>
            ) : (
              <ul className="divide-y divide-[#ECEFF3] text-xs">
                {actionQueue.lowStock.map((prod) => (
                  <li key={prod.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#14181D] truncate">{prod.name}</div>
                      {prod.sku && <div className="text-[#525C69] tabular-nums">SKU: {prod.sku}</div>}
                    </div>
                    <span className="font-bold tabular-nums shrink-0 text-[#B42318]">
                      Còn {prod.quantity}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {metrics.newQuotes !== null && (
          <section className="bg-white border border-[#D9DFE6] rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#14181D]">Báo giá / sửa chữa mới</h3>
              <button
                type="button"
                onClick={() => onJumpTab("quotes")}
                className="text-xs font-semibold text-[#0B4F8A] hover:underline cursor-pointer"
              >
                Mở tab Yêu cầu
              </button>
            </div>
            {actionQueue.quotes.length === 0 ? (
              <p className="text-xs text-[#525C69]">Không có yêu cầu mới cần liên hệ.</p>
            ) : (
              <ul className="divide-y divide-[#ECEFF3] text-xs">
                {actionQueue.quotes.map((q) => (
                  <li key={q.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#14181D] tabular-nums">{q.request_code}</div>
                      <div className="text-[#525C69] truncate">
                        {q.customer_name} · {q.service_type}
                      </div>
                    </div>
                    <span className="text-[#525C69] tabular-nums shrink-0">
                      {formatDateVi(q.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {integrations && (
        <section className="bg-white border border-[#D9DFE6] rounded-md p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#525C69]">
            Tích hợp tùy chọn
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {[
              { label: "Email (Resend)", ok: integrations.resendConfigured },
              { label: "Telegram báo đơn", ok: integrations.telegramConfigured },
              { label: "Cổng HĐĐT API", ok: integrations.einvoiceProviderConfigured },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-[#ECEFF3] bg-[#F7F8FA]"
              >
                <span className="font-semibold text-[#14181D]">{item.label}</span>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    item.ok ? "text-[#166534]" : "text-[#8A5A00]"
                  }`}
                >
                  {item.ok ? "Đã cấu hình" : "Chưa cấu hình"}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
