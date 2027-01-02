"use client";

import React, { useEffect, useState } from "react";
import { Printer, X } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { formatDateVi, formatVnd, ORDER_STATUS_META, QUOTE_STATUS_META } from "@/lib/format";
import { calculateVatBreakdown } from "@/lib/tax-documents";
import { EINVOICE_STATUS_META } from "@/lib/einvoice";
import { MOVEMENT_TYPE_LABELS, SERVICE_TYPE_LABELS } from "@/lib/csv-export";
import type {
  AccountingTaxSettings,
  Order,
  QuoteRequest,
  StockMovement,
} from "@/lib/types";
import { Button } from "@/components/ui/Primitives";

export type PrintableVoucherData =
  | { kind: "order"; data: Order }
  | { kind: "stock_movement"; data: StockMovement }
  | { kind: "quote"; data: QuoteRequest };

interface PrintableVoucherModalProps {
  voucher: PrintableVoucherData | null;
  onClose: () => void;
}

export function PrintableVoucherModal({ voucher, onClose }: PrintableVoucherModalProps) {
  const [sellerTaxCode, setSellerTaxCode] = useState<string>("");

  useEffect(() => {
    if (!voucher) return;
    let active = true;
    fetch("/api/admin/accounting-settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { success?: boolean; settings?: AccountingTaxSettings } | null) => {
        if (!active || !d?.success || !d.settings) return;
        setSellerTaxCode(d.settings.sellerTaxCode || "");
      })
      .catch(() => {
        // Leave sellerTaxCode empty; never fabricate MST
      });
    return () => {
      active = false;
    };
  }, [voucher]);

  useEffect(() => {
    if (!voucher) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [voucher, onClose]);

  if (!voucher) return null;

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const title =
    voucher.kind === "order"
      ? "PHIẾU BÁN HÀNG / ĐỀ NGHỊ THANH TOÁN"
      : voucher.kind === "stock_movement"
        ? voucher.data.movement_type === "out_adjust"
          ? "PHIẾU XUẤT KHO"
          : "PHIẾU NHẬP KHO"
        : "PHIẾU TIẾP NHẬN / BÁO GIÁ KỸ THUẬT";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white rounded-md border border-[#D9DFE6] shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="no-print flex items-center justify-between px-5 py-3 border-b border-[#ECEFF3] bg-[#F7F8FA]">
          <div className="text-sm font-bold text-[#14181D]">Xem trước bản in</div>
          <div className="flex items-center gap-2">
            <Button type="button" onClick={handlePrint} className="min-h-[38px] px-3 text-xs">
              <Printer size={15} aria-hidden="true" />
              In phiếu
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              className="min-h-[38px] px-3 text-xs"
              aria-label="Đóng bản in"
            >
              <X size={15} aria-hidden="true" />
              Đóng
            </Button>
          </div>
        </div>

        <div className="printable-voucher-area p-6 sm:p-8 space-y-6 text-sm text-[#14181D]">
          {/* Seller header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#14181D]">
            <div className="space-y-1">
              <div className="text-base font-bold uppercase">{SITE_CONFIG.companyName}</div>
              <div className="text-xs text-[#525C69]">{SITE_CONFIG.address}</div>
              <div className="text-xs text-[#525C69] tabular-nums">
                Điện thoại: {SITE_CONFIG.phoneDisplay} · Email: {SITE_CONFIG.email}
              </div>
              <div className="text-xs text-[#525C69] tabular-nums">
                Mã số thuế:{" "}
                <strong className="text-[#14181D]">
                  {sellerTaxCode || "Chưa cấu hình"}
                </strong>
              </div>
            </div>
            <div className="text-left sm:text-right space-y-1 shrink-0 text-xs">
              {voucher.kind === "order" && (
                <>
                  <div>
                    Số chứng từ:{" "}
                    <strong className="tabular-nums">{voucher.data.document_no || "Chưa cấp số"}</strong>
                  </div>
                  <div>
                    Mã đơn: <strong className="tabular-nums">{voucher.data.order_code}</strong>
                  </div>
                  <div className="text-[#525C69] tabular-nums">
                    Ngày: {formatDateVi(voucher.data.created_at, true)}
                  </div>
                </>
              )}
              {voucher.kind === "stock_movement" && (
                <>
                  <div>
                    Số chứng từ:{" "}
                    <strong className="tabular-nums">{voucher.data.document_no || "Chưa cấp số"}</strong>
                  </div>
                  <div>
                    Tham chiếu: <strong className="tabular-nums">{voucher.data.reference_code || "—"}</strong>
                  </div>
                  <div className="text-[#525C69] tabular-nums">
                    Ngày: {formatDateVi(voucher.data.created_at, true)}
                  </div>
                </>
              )}
              {voucher.kind === "quote" && (
                <>
                  <div>
                    Số chứng từ:{" "}
                    <strong className="tabular-nums">{voucher.data.document_no || "Chưa cấp số"}</strong>
                  </div>
                  <div>
                    Mã YC: <strong className="tabular-nums">{voucher.data.request_code}</strong>
                  </div>
                  <div className="text-[#525C69] tabular-nums">
                    Ngày: {formatDateVi(voucher.data.created_at, true)}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="text-center">
            <h2 className="text-lg font-bold tracking-wide">{title}</h2>
          </div>

          {voucher.kind === "order" && <OrderVoucherBody order={voucher.data} />}
          {voucher.kind === "stock_movement" && <StockVoucherBody movement={voucher.data} />}
          {voucher.kind === "quote" && <QuoteVoucherBody quote={voucher.data} />}

          {/* Signature block */}
          <div className="grid grid-cols-3 gap-4 pt-6 text-center text-xs">
            <div>
              <div className="font-bold">Người lập phiếu</div>
              <div className="text-[#525C69] italic">(Ký, ghi rõ họ tên)</div>
              <div className="h-16" />
            </div>
            <div>
              <div className="font-bold">Kế toán / Thủ kho</div>
              <div className="text-[#525C69] italic">(Ký, ghi rõ họ tên)</div>
              <div className="h-16" />
            </div>
            <div>
              <div className="font-bold">Khách hàng / Người nhận</div>
              <div className="text-[#525C69] italic">(Ký, ghi rõ họ tên)</div>
              <div className="h-16" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderVoucherBody({ order }: { order: Order }) {
  const totalVnd = Math.max(0, Math.round(Number(order.total_vnd ?? order.total_amount ?? 0)));
  const vatRate = order.vat_rate_pct === 0 || order.vat_rate_pct === 8 || order.vat_rate_pct === 10
    ? order.vat_rate_pct
    : 10;
  const hasSnapshot =
    typeof order.subtotal_vnd === "number" &&
    typeof order.vat_amount_vnd === "number" &&
    order.subtotal_vnd + order.vat_amount_vnd === totalVnd;
  const fallback = calculateVatBreakdown(totalVnd, vatRate, order.price_includes_vat !== false);
  const subtotalVnd = hasSnapshot ? order.subtotal_vnd! : fallback.subtotalVnd;
  const vatAmountVnd = hasSnapshot ? order.vat_amount_vnd! : totalVnd - subtotalVnd;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border border-[#D9DFE6] rounded p-3">
        <div>
          <span className="text-[#525C69]">Khách hàng:</span>{" "}
          <strong>{order.customer_name}</strong>
        </div>
        <div>
          <span className="text-[#525C69]">Điện thoại:</span>{" "}
          <strong className="tabular-nums">{order.phone}</strong>
        </div>
        {order.company_name && (
          <div>
            <span className="text-[#525C69]">Đơn vị:</span> <strong>{order.company_name}</strong>
          </div>
        )}
        {order.tax_code && (
          <div>
            <span className="text-[#525C69]">MST bên mua:</span>{" "}
            <strong className="tabular-nums">{order.tax_code}</strong>
          </div>
        )}
        <div className="sm:col-span-2">
          <span className="text-[#525C69]">Địa chỉ giao:</span> {order.address}
        </div>
        <div>
          <span className="text-[#525C69]">Trạng thái:</span>{" "}
          <strong>{ORDER_STATUS_META[order.status]?.label || order.status}</strong>
        </div>
        <div>
          <span className="text-[#525C69]">Hóa đơn điện tử:</span>{" "}
          <strong>
            {order.einvoice_status && order.einvoice_status !== "pending"
              ? `${EINVOICE_STATUS_META[order.einvoice_status]?.label || order.einvoice_status}${
                  order.einvoice_number
                    ? ` (${order.einvoice_series || ""}-${order.einvoice_number})`
                    : ""
                }`
              : "Chưa phát hành"}
          </strong>
        </div>
      </div>

      <table className="w-full text-xs border-collapse border border-[#B8C2CE]">
        <thead>
          <tr className="bg-[#F1F4F8]">
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-center w-10">STT</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-left">Tên hàng hóa / Linh kiện</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-center w-14">SL</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-right w-28">Đơn giá</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-right w-32">Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          {(Array.isArray(order.items) ? order.items : []).map((item, idx) => (
            <tr key={`${item.id}-${idx}`}>
              <td className="border border-[#B8C2CE] px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
              <td className="border border-[#B8C2CE] px-2 py-1.5">
                {item.name}
                {item.sku ? <span className="text-[#525C69]"> ({item.sku})</span> : null}
              </td>
              <td className="border border-[#B8C2CE] px-2 py-1.5 text-center tabular-nums">{item.quantity}</td>
              <td className="border border-[#B8C2CE] px-2 py-1.5 text-right tabular-nums">
                {formatVnd(item.price)}
              </td>
              <td className="border border-[#B8C2CE] px-2 py-1.5 text-right tabular-nums font-semibold">
                {formatVnd(item.line_total ?? item.price * item.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end">
        <div className="w-full sm:w-72 space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-[#525C69]">Cộng tiền hàng (trước thuế):</span>
            <span className="tabular-nums font-semibold">{formatVnd(subtotalVnd)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#525C69]">Thuế GTGT ({vatRate}%):</span>
            <span className="tabular-nums font-semibold">{formatVnd(vatAmountVnd)}</span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-[#14181D] text-sm font-bold">
            <span>Tổng thanh toán:</span>
            <span className="tabular-nums">{formatVnd(totalVnd)}</span>
          </div>
        </div>
      </div>

      <div className="text-xs text-[#525C69] pt-2 border-t border-[#ECEFF3]">
        Chuyển khoản: {SITE_CONFIG.vietQr.bankName} · STK{" "}
        <strong className="tabular-nums">{SITE_CONFIG.vietQr.accountNumber}</strong> · Chủ TK{" "}
        <strong>{SITE_CONFIG.vietQr.accountName}</strong> · Nội dung:{" "}
        <strong className="tabular-nums">{order.transfer_content}</strong>
      </div>
    </div>
  );
}

function StockVoucherBody({ movement }: { movement: StockMovement }) {
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-[#D9DFE6] rounded p-3">
        <div>
          <span className="text-[#525C69]">Loại phiếu:</span>{" "}
          <strong>{MOVEMENT_TYPE_LABELS[movement.movement_type] || movement.movement_type}</strong>
        </div>
        <div>
          <span className="text-[#525C69]">Người thực hiện:</span>{" "}
          <strong>{movement.created_by_email}</strong>
        </div>
        <div className="sm:col-span-2">
          <span className="text-[#525C69]">Lý do:</span> {movement.reason || "—"}
        </div>
        {movement.note && (
          <div className="sm:col-span-2">
            <span className="text-[#525C69]">Ghi chú:</span> {movement.note}
          </div>
        )}
      </div>

      <table className="w-full border-collapse border border-[#B8C2CE]">
        <thead>
          <tr className="bg-[#F1F4F8]">
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-left">Sản phẩm / SKU</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-center w-20">Tồn trước</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-center w-20">Thay đổi</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-center w-20">Tồn sau</th>
            <th className="border border-[#B8C2CE] px-2 py-1.5 text-right w-28">Đơn giá nhập</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-[#B8C2CE] px-2 py-1.5 font-semibold">
              {movement.product_name}
              {movement.sku ? <span className="font-normal text-[#525C69]"> ({movement.sku})</span> : null}
            </td>
            <td className="border border-[#B8C2CE] px-2 py-1.5 text-center tabular-nums">
              {movement.quantity_before}
            </td>
            <td className="border border-[#B8C2CE] px-2 py-1.5 text-center tabular-nums font-bold">
              {movement.quantity_delta > 0 ? `+${movement.quantity_delta}` : movement.quantity_delta}
            </td>
            <td className="border border-[#B8C2CE] px-2 py-1.5 text-center tabular-nums">
              {movement.quantity_after}
            </td>
            <td className="border border-[#B8C2CE] px-2 py-1.5 text-right tabular-nums">
              {typeof movement.unit_cost_vnd === "number" ? formatVnd(movement.unit_cost_vnd) : "—"}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function QuoteVoucherBody({ quote }: { quote: QuoteRequest }) {
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-[#D9DFE6] rounded p-3">
        <div>
          <span className="text-[#525C69]">Khách hàng:</span>{" "}
          <strong>{quote.customer_name}</strong>
        </div>
        <div>
          <span className="text-[#525C69]">Điện thoại:</span>{" "}
          <strong className="tabular-nums">{quote.phone}</strong>
        </div>
        {quote.company_name && (
          <div>
            <span className="text-[#525C69]">Công ty:</span> <strong>{quote.company_name}</strong>
          </div>
        )}
        <div>
          <span className="text-[#525C69]">Hạng mục:</span>{" "}
          <strong>{SERVICE_TYPE_LABELS[quote.service_type] || quote.service_type}</strong>
        </div>
        <div>
          <span className="text-[#525C69]">Trạng thái:</span>{" "}
          <strong>{QUOTE_STATUS_META[quote.status]?.label || quote.status}</strong>
        </div>
        <div>
          <span className="text-[#525C69]">Hệ điều khiển / Máy:</span>{" "}
          <strong>{quote.controller || quote.machine_type || "—"}</strong>
        </div>
        {quote.alarm_code && (
          <div>
            <span className="text-[#525C69]">Mã lỗi:</span> <strong>{quote.alarm_code}</strong>
          </div>
        )}
        {quote.area && (
          <div>
            <span className="text-[#525C69]">Khu vực:</span> <strong>{quote.area}</strong>
          </div>
        )}
        <div className="sm:col-span-2">
          <span className="text-[#525C69]">Mô tả yêu cầu:</span> {quote.message || "—"}
        </div>
        {quote.diagnosis_summary && (
          <div className="sm:col-span-2">
            <span className="text-[#525C69]">Chẩn đoán kỹ thuật:</span> {quote.diagnosis_summary}
          </div>
        )}
      </div>

      <div className="flex justify-end text-sm font-bold border-t border-[#14181D] pt-2">
        <span>
          Giá báo dự kiến:{" "}
          <span className="tabular-nums">
            {typeof quote.quoted_amount_vnd === "number"
              ? formatVnd(quote.quoted_amount_vnd)
              : "Liên hệ sau kiểm tra"}
          </span>
        </span>
      </div>
    </div>
  );
}
