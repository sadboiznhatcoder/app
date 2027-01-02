"use client";

import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, FileCheck2, Send, XCircle } from "lucide-react";
import type { EinvoiceProvider, EinvoiceRecord, Order } from "@/lib/types";
import {
  EINVOICE_PROVIDER_LABELS,
  EINVOICE_STATUS_META,
  sanitizeEinvoiceLookupUrl,
} from "@/lib/einvoice";
import { formatDateVi } from "@/lib/format";
import { Button, Input, Select } from "@/components/ui/Primitives";

interface AdminEinvoiceSectionProps {
  order: Order;
  records: EinvoiceRecord[];
  canManage: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
  onRefresh: () => Promise<void>;
}

const PROVIDER_OPTIONS: EinvoiceProvider[] = [
  "manual",
  "misa",
  "viettel",
  "vnpt",
  "bkav",
  "softdreams",
];

export function AdminEinvoiceSection({
  order,
  records,
  canManage,
  onNotice,
  onRefresh,
}: AdminEinvoiceSectionProps) {
  const [providerConfigured, setProviderConfigured] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [metaLoaded, setMetaLoaded] = useState(false);

  const [provider, setProvider] = useState<EinvoiceProvider>("manual");
  const [invoiceSeries, setInvoiceSeries] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [lookupCode, setLookupCode] = useState("");
  const [lookupUrl, setLookupUrl] = useState("");

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [submitting, setSubmitting] = useState<"manual" | "provider" | "cancel" | null>(null);
  const lockRef = useRef(false);

  useEffect(() => {
    let active = true;
    setMetaLoaded(false);
    fetch(`/api/admin/einvoices?orderId=${encodeURIComponent(order.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            success?: boolean;
            migrationMissing?: boolean;
            integrations?: { einvoiceProviderConfigured?: boolean };
          } | null
        ) => {
          if (!active || !data) return;
          setMigrationMissing(Boolean(data.migrationMissing));
          setProviderConfigured(Boolean(data.integrations?.einvoiceProviderConfigured));
        }
      )
      .catch(() => {
        // Keep safe defaults (not configured)
      })
      .finally(() => {
        if (active) setMetaLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [order.id]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || order.status === "cancelled" || lockRef.current) return;

    if (!invoiceSeries.trim() || !invoiceNumber.trim()) {
      onNotice("err", "Vui lòng nhập đầy đủ ký hiệu và số hóa đơn điện tử.");
      return;
    }

    lockRef.current = true;
    setSubmitting("manual");
    try {
      const res = await fetch("/api/admin/einvoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "manual",
          orderId: order.id,
          provider,
          invoiceSeries: invoiceSeries.trim(),
          invoiceNumber: invoiceNumber.trim(),
          lookupCode: lookupCode.trim(),
          lookupUrl: lookupUrl.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không lưu được thông tin hóa đơn điện tử.");
        return;
      }
      setInvoiceSeries("");
      setInvoiceNumber("");
      setLookupCode("");
      setLookupUrl("");
      onNotice("ok", `Đã ghi nhận HĐĐT cho đơn ${order.order_code}.`);
      await onRefresh();
    } catch {
      onNotice("err", "Lỗi kết nối khi lưu hóa đơn điện tử.");
    } finally {
      lockRef.current = false;
      setSubmitting(null);
    }
  };

  const handleProviderIssue = async () => {
    if (!canManage || !providerConfigured || order.status === "cancelled" || lockRef.current) return;
    const apiProvider = provider === "manual" ? "misa" : provider;
    lockRef.current = true;
    setSubmitting("provider");
    try {
      const res = await fetch("/api/admin/einvoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "provider",
          orderId: order.id,
          provider: apiProvider,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không phát hành được HĐĐT qua cổng API.");
        return;
      }
      onNotice("ok", `Đã phát hành HĐĐT qua cổng cho đơn ${order.order_code}.`);
      await onRefresh();
    } catch {
      onNotice("err", "Lỗi kết nối khi gọi cổng hóa đơn điện tử.");
    } finally {
      lockRef.current = false;
      setSubmitting(null);
    }
  };

  const handleCancelRecord = async (recordId: string) => {
    if (!canManage || lockRef.current) return;
    if (cancelReason.trim().length < 3) {
      onNotice("err", "Vui lòng nhập lý do hủy hóa đơn (tối thiểu 3 ký tự).");
      return;
    }

    lockRef.current = true;
    setSubmitting("cancel");
    try {
      const res = await fetch("/api/admin/einvoices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: recordId,
          cancelReason: cancelReason.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không hủy được hồ sơ hóa đơn điện tử.");
        return;
      }
      setCancelTargetId(null);
      setCancelReason("");
      onNotice("ok", "Đã cập nhật trạng thái hủy hóa đơn điện tử.");
      await onRefresh();
    } catch {
      onNotice("err", "Lỗi kết nối khi hủy hóa đơn điện tử.");
    } finally {
      lockRef.current = false;
      setSubmitting(null);
    }
  };

  return (
    <section className="border border-[#D9DFE6] rounded-md p-4 space-y-4 bg-[#F7F8FA]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#14181D] flex items-center gap-1.5">
          <FileCheck2 size={16} aria-hidden="true" className="text-[#0B4F8A]" />
          Hóa đơn điện tử (HĐĐT)
        </h3>
        {metaLoaded && (
          <span
            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
              providerConfigured
                ? "bg-[#F0FDF4] border-[#86EFAC] text-[#166534]"
                : "bg-[#FFFBEB] border-[#FCD34D] text-[#8A5A00]"
            }`}
          >
            {providerConfigured
              ? "Cổng HĐĐT API: Đã cấu hình"
              : "Cổng HĐĐT API: chưa cấu hình"}
          </span>
        )}
      </div>

      {migrationMissing && (
        <div className="px-3 py-2 text-xs rounded border border-[#FCD34D] bg-[#FFFBEB] text-[#8A5A00]">
          Chưa chạy migration <code>014_einvoices_and_accounting.sql</code> nên chưa lưu được hồ sơ HĐĐT trên DB.
        </div>
      )}

      {records.length === 0 ? (
        <p className="text-xs text-[#525C69]">
          Chưa có hóa đơn điện tử nào được ghi nhận cho đơn hàng này.
        </p>
      ) : (
        <ul className="space-y-2">
          {records.map((rec) => {
            const statusMeta = EINVOICE_STATUS_META[rec.status];
            const safeUrl = sanitizeEinvoiceLookupUrl(rec.lookup_url);
            const isCancelling = cancelTargetId === rec.id;
            return (
              <li
                key={rec.id}
                className="bg-white border border-[#D9DFE6] rounded-md p-3 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[#14181D] tabular-nums">
                    {rec.invoice_series || "—"} / {rec.invoice_number || "—"}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>
                <div className="text-[#525C69] space-y-0.5">
                  <div>
                    Nguồn: {EINVOICE_PROVIDER_LABELS[rec.provider] || rec.provider}
                    {rec.issued_at ? ` · Ngày phát hành: ${formatDateVi(rec.issued_at, true)}` : ""}
                  </div>
                  {rec.lookup_code && (
                    <div className="tabular-nums">
                      Mã tra cứu: <strong className="text-[#14181D]">{rec.lookup_code}</strong>
                    </div>
                  )}
                  {safeUrl && (
                    <div>
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0B4F8A] hover:underline"
                      >
                        Mở trang tra cứu HĐĐT
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    </div>
                  )}
                  {rec.status === "cancelled" && rec.cancel_reason && (
                    <div className="text-[#991B1B]">
                      Lý do hủy: {rec.cancel_reason}
                    </div>
                  )}
                </div>

                {canManage && rec.status === "issued" && !isCancelling && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCancelTargetId(rec.id);
                        setCancelReason("");
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#991B1B] hover:underline cursor-pointer"
                    >
                      <XCircle size={13} aria-hidden="true" />
                      Đánh dấu hủy HĐĐT
                    </button>
                  </div>
                )}

                {canManage && isCancelling && (
                  <div className="pt-2 border-t border-[#ECEFF3] space-y-2">
                    <Input
                      label="Lý do hủy hóa đơn"
                      placeholder="VD: Điều chỉnh thông tin MST theo biên bản hủy..."
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setCancelTargetId(null)}
                        className="min-h-[34px] px-3 text-xs"
                      >
                        Hủy bỏ
                      </Button>
                      <Button
                        type="button"
                        loading={submitting === "cancel"}
                        loadingText="Đang cập nhật..."
                        onClick={() => void handleCancelRecord(rec.id)}
                        className="min-h-[34px] px-3 text-xs bg-[#991B1B] hover:bg-[#7F1D1D]"
                      >
                        Xác nhận hủy HĐ
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canManage && order.status !== "cancelled" && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white border border-[#D9DFE6] rounded-md p-3 space-y-3"
        >
          <div className="text-xs font-semibold text-[#14181D]">
            Ghi nhận số HĐĐT sau đối soát (nhập tay)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Select
              label="Nhà cung cấp"
              value={provider}
              onChange={(e) => setProvider(e.target.value as EinvoiceProvider)}
            >
              {PROVIDER_OPTIONS.map((key) => (
                <option key={key} value={key}>
                  {EINVOICE_PROVIDER_LABELS[key]}
                </option>
              ))}
            </Select>
            <Input
              label="Ký hiệu HĐ"
              placeholder="VD: 1C26TNA"
              value={invoiceSeries}
              onChange={(e) => setInvoiceSeries(e.target.value)}
            />
            <Input
              label="Số hóa đơn"
              placeholder="VD: 0000123"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Input
              label="Mã tra cứu (tùy chọn)"
              placeholder="Mã bí mật / mã CQT"
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
            />
            <Input
              label="Link tra cứu https:// (tùy chọn)"
              type="url"
              placeholder="https://..."
              value={lookupUrl}
              onChange={(e) => setLookupUrl(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="submit"
              loading={submitting === "manual"}
              loadingText="Đang lưu..."
              disabled={migrationMissing}
              className="min-h-[38px] px-3 text-xs"
            >
              Lưu số HĐĐT
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={submitting === "provider"}
              loadingText="Đang gửi..."
              disabled={!providerConfigured || migrationMissing}
              onClick={() => void handleProviderIssue()}
              className="min-h-[38px] px-3 text-xs"
            >
              <Send size={14} aria-hidden="true" />
              {providerConfigured
                ? "Phát hành qua cổng API"
                : "Phát hành qua cổng (chưa cấu hình)"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
