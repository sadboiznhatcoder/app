"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Trash2, Minus, Plus, CheckCircle2, Copy, Check, ArrowLeft, Wrench, AlertTriangle } from "lucide-react";
import { useCart } from "@/app/utils/CartContext";
import { SITE_CONFIG, buildVietQrUrl } from "@/lib/site-config";
import { formatVnd, normalizePhone, VN_PHONE_REGEX } from "@/lib/format";
import { Button, Input, Textarea, EmptyState } from "@/components/ui/Primitives";
import { OrderExpiryCountdown } from "@/components/orders/OrderExpiryCountdown";
import {
  calculateOrderVatSummary,
  checkHighValueOrderPolicy,
  DEFAULT_ACCOUNTING_TAX_SETTINGS,
  validateVnTaxCode,
} from "@/lib/tax-documents";
import type { AccountingTaxSettings, VatRateOption } from "@/lib/types";

const DRAFT_KEY = "nat_checkout_draft_v1";
const IDEMPOTENCY_KEY_STORAGE = "nat_checkout_idem_v1";

interface CheckoutDraft {
  customerName: string;
  phone: string;
  email: string;
  address: string;
  companyName: string;
  taxCode: string;
  note: string;
}

const EMPTY_DRAFT: CheckoutDraft = {
  customerName: "",
  phone: "",
  email: "",
  address: "",
  companyName: "",
  taxCode: "",
  note: "",
};

interface OrderSuccessData {
  orderCode: string;
  documentNo?: string | null;
  transferContent: string;
  totalAmount: number;
  subtotalVnd?: number;
  vatAmountVnd?: number;
  vatRatePct?: VatRateOption;
  priceIncludesVat?: boolean;
  status: string;
  duplicate?: boolean;
  expiresAt?: string | null;
}

interface TaxPreviewResponse {
  rules: Pick<
    AccountingTaxSettings,
    "priceIncludesVat" | "defaultVatRate" | "highValueThresholdVnd" | "requireCompanyInfoOverThreshold"
  >;
  summary: {
    subtotalVnd: number;
    vatAmountVnd: number;
    totalVnd: number;
    vatRatePct: VatRateOption;
    priceIncludesVat: boolean;
    hasMixedRates: boolean;
  } | null;
  requiresCompanyInvoice: boolean;
}

function getOrCreateIdempotencyKey(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = localStorage.getItem(IDEMPOTENCY_KEY_STORAGE);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `nat-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(IDEMPOTENCY_KEY_STORAGE, generated);
    return generated;
  } catch {
    return `nat-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export default function ThanhToanPage() {
  const { items, isHydrated, updateQuantity, removeItem, getTotal, clearCart } = useCart();

  const [draft, setDraft] = useState<CheckoutDraft>(EMPTY_DRAFT);
  const [website, setWebsite] = useState(""); // honeypot
  const [needInvoice, setNeedInvoice] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutDraft, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successData, setSuccessData] = useState<OrderSuccessData | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [taxPreview, setTaxPreview] = useState<TaxPreviewResponse | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CheckoutDraft>;
        const restored: CheckoutDraft = {
          customerName: String(parsed.customerName ?? ""),
          phone: String(parsed.phone ?? ""),
          email: String(parsed.email ?? ""),
          address: String(parsed.address ?? ""),
          companyName: String(parsed.companyName ?? ""),
          taxCode: String(parsed.taxCode ?? ""),
          note: String(parsed.note ?? ""),
        };
        setDraft(restored);
        if (restored.companyName || restored.taxCode) {
          setNeedInvoice(true);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setDraftLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!draftLoaded || successData) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [draft, draftLoaded, successData]);

  useEffect(() => {
    if (!isHydrated || items.length === 0) {
      setTaxPreview(null);
      return;
    }
    const controller = new AbortController();
    fetch("/api/tax-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: (TaxPreviewResponse & { success?: boolean }) | null) => {
        if (payload?.success && payload.rules) {
          setTaxPreview({
            rules: payload.rules,
            summary: payload.summary ?? null,
            requiresCompanyInvoice: Boolean(payload.requiresCompanyInvoice),
          });
        }
      })
      .catch(() => {
        // Silent fallback to local calculation
      });
    return () => controller.abort();
  }, [items, isHydrated]);

  const activeTaxRules = taxPreview?.rules ?? {
    priceIncludesVat: DEFAULT_ACCOUNTING_TAX_SETTINGS.priceIncludesVat,
    defaultVatRate: DEFAULT_ACCOUNTING_TAX_SETTINGS.defaultVatRate,
    highValueThresholdVnd: DEFAULT_ACCOUNTING_TAX_SETTINGS.highValueThresholdVnd,
    requireCompanyInfoOverThreshold: DEFAULT_ACCOUNTING_TAX_SETTINGS.requireCompanyInfoOverThreshold,
  };
  const computedVat =
    taxPreview?.summary ??
    calculateOrderVatSummary(
      items.map((item) => ({ baseTotalVnd: item.priceVnd * item.quantity })),
      activeTaxRules
    );
  const displayTotalVnd = computedVat.totalVnd > 0 ? computedVat.totalVnd : getTotal();
  const requiresHighValueCompanyInfo =
    activeTaxRules.requireCompanyInfoOverThreshold &&
    displayTotalVnd >= activeTaxRules.highValueThresholdVnd;

  useEffect(() => {
    if (requiresHighValueCompanyInfo && !needInvoice) {
      setNeedInvoice(true);
    }
  }, [requiresHighValueCompanyInfo, needInvoice]);

  const updateField = (key: keyof CheckoutDraft, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const validate = (): boolean => {
    const next: Partial<Record<keyof CheckoutDraft, string>> = {};
    if (draft.customerName.trim().length < 2) {
      next.customerName = "Vui lòng nhập họ tên người nhận (ít nhất 2 ký tự).";
    }
    if (!VN_PHONE_REGEX.test(normalizePhone(draft.phone))) {
      next.phone = "Số điện thoại Việt Nam chưa hợp lệ (VD: 0912258461).";
    }
    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
      next.email = "Email chưa đúng định dạng.";
    }
    if (draft.address.trim().length < 5) {
      next.address = "Vui lòng nhập địa chỉ nhận hàng đầy đủ.";
    }
    if (needInvoice && draft.taxCode.trim() && !validateVnTaxCode(draft.taxCode)) {
      next.taxCode = "Mã số thuế chưa đúng định dạng Việt Nam (10 số hoặc 10-3 số).";
    }
    const policy = checkHighValueOrderPolicy({
      totalVnd: displayTotalVnd,
      companyName: draft.companyName,
      taxCode: draft.taxCode,
      settings: activeTaxRules,
    });
    if (policy.requiresCompanyInvoiceCheck && policy.missingFields.length > 0) {
      if (!draft.companyName.trim()) {
        next.companyName = "Đơn từ 20 triệu cần tên công ty / đơn vị nhận hóa đơn.";
      }
      if (!draft.taxCode.trim()) {
        next.taxCode = "Đơn từ 20 triệu cần mã số thuế để đối soát hóa đơn.";
      } else if (!validateVnTaxCode(draft.taxCode)) {
        next.taxCode = "Mã số thuế chưa đúng định dạng Việt Nam (10 số hoặc 10-3 số).";
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback: no alert
    }
  };

  const submittingRef = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setSubmitError(null);

    if (items.length === 0) {
      setSubmitError("Giỏ hàng của bạn đang trống.");
      return;
    }
    if (!validate()) return;

    const idempotencyKey = getOrCreateIdempotencyKey();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          idempotencyKey,
          customerName: draft.customerName.trim(),
          phone: normalizePhone(draft.phone),
          email: draft.email.trim(),
          address: draft.address.trim(),
          companyName: needInvoice || requiresHighValueCompanyInfo ? draft.companyName.trim() : "",
          taxCode: needInvoice || requiresHighValueCompanyInfo ? draft.taxCode.trim() : "",
          note: draft.note.trim(),
          website,
          items: items.map((item) => ({
            id: item.id,
            quantity: item.quantity,
          })),
        }),
      });

      const payload = (await response.json()) as {
        success?: boolean;
        error?: string;
        orderCode?: string;
        documentNo?: string | null;
        transferContent?: string;
        totalAmount?: number;
        subtotalVnd?: number;
        vatAmountVnd?: number;
        vatRatePct?: VatRateOption;
        priceIncludesVat?: boolean;
        status?: string;
        duplicate?: boolean;
        expiresAt?: string | null;
      };

      if (!response.ok || !payload.success || !payload.orderCode || !payload.transferContent) {
        setSubmitError(
          payload.error || "Chưa tạo được đơn hàng. Vui lòng kiểm tra lại thông tin và thử lại."
        );
        return;
      }

      setSuccessData({
        orderCode: payload.orderCode,
        documentNo: payload.documentNo ?? null,
        transferContent: payload.transferContent,
        totalAmount: Number(payload.totalAmount ?? 0),
        subtotalVnd: typeof payload.subtotalVnd === "number" ? payload.subtotalVnd : undefined,
        vatAmountVnd: typeof payload.vatAmountVnd === "number" ? payload.vatAmountVnd : undefined,
        vatRatePct: payload.vatRatePct,
        priceIncludesVat: payload.priceIncludesVat,
        status: payload.status ?? "pending",
        duplicate: payload.duplicate,
        expiresAt: payload.expiresAt ?? null,
      });

      clearCart();
      try {
        localStorage.removeItem(DRAFT_KEY);
        localStorage.removeItem(IDEMPOTENCY_KEY_STORAGE);
      } catch {
        // ignore
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setSubmitError(
          "Kết nối mạng chậm, yêu cầu quá thời gian chờ. Bạn có thể bấm Đặt hàng lại — hệ thống tự chống tạo đơn trùng."
        );
      } else {
        setSubmitError(
          "Mất kết nối tới máy chủ. Vui lòng thử lại — thông tin và giỏ hàng của bạn vẫn được giữ nguyên."
        );
      }
    } finally {
      clearTimeout(timeoutId);
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (successData) {
    const qrUrl = buildVietQrUrl(successData.totalAmount, successData.transferContent);
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="bg-white border border-[#86EFAC] rounded-md p-6 sm:p-8 space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={28} className="text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-[#14181D]">
                Đã tiếp nhận đơn hàng
              </h1>
              <p className="text-sm text-[#525C69]">
                {successData.duplicate
                  ? "Đơn hàng này đã được ghi nhận trước đó (hệ thống đã chống tạo đơn trùng)."
                  : "Vui lòng chuyển khoản đúng số tiền và nội dung bên dưới để chúng tôi xác nhận và chuẩn bị hàng."}
              </p>
            </div>
          </div>

          <div className="spec-grid grid grid-cols-1 sm:grid-cols-2">
            <div className="spec-cell px-4 py-3">
              <div className="text-xs text-[#525C69]">Mã đơn hàng</div>
              <div className="flex items-center justify-between gap-2 mt-0.5">
                <span className="text-lg font-bold text-[#0B4F8A] tabular-nums">
                  {successData.orderCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy("orderCode", successData.orderCode)}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-[#14181D] border border-[#B8C2CE] rounded hover:bg-[#F1F4F8] cursor-pointer"
                >
                  {copiedField === "orderCode" ? <Check size={14} /> : <Copy size={14} />}
                  {copiedField === "orderCode" ? "Đã chép" : "Chép"}
                </button>
              </div>
              {successData.documentNo && (
                <div className="text-xs text-[#525C69] mt-1 tabular-nums">
                  Số chứng từ: <strong className="text-[#14181D]">{successData.documentNo}</strong>
                </div>
              )}
            </div>

            <div className="spec-cell px-4 py-3">
              <div className="text-xs text-[#525C69]">Tổng thanh toán</div>
              <div className="text-lg font-bold text-[#14181D] tabular-nums mt-0.5">
                {formatVnd(successData.totalAmount)}
              </div>
              {typeof successData.subtotalVnd === "number" && typeof successData.vatAmountVnd === "number" && (
                <div className="text-xs text-[#525C69] mt-1 tabular-nums">
                  Trước thuế: {formatVnd(successData.subtotalVnd)} · VAT ({successData.vatRatePct ?? 10}%): {formatVnd(successData.vatAmountVnd)}
                </div>
              )}
            </div>
          </div>

          {successData.status === "pending" && successData.expiresAt && (
            <OrderExpiryCountdown expiresAt={successData.expiresAt} />
          )}
        </div>

        <div className="bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 flex flex-col items-center gap-2">
            <div className="relative w-56 h-56 bg-white border border-[#D9DFE6] rounded-md overflow-hidden p-2">
              <Image
                src={qrUrl}
                alt={`Mã VietQR thanh toán đơn ${successData.orderCode}`}
                fill
                sizes="224px"
                className="object-contain"
              />
            </div>
            <p className="text-xs text-[#525C69] text-center">
              Quét bằng ứng dụng ngân hàng để tự điền số tiền & nội dung.
            </p>
          </div>

          <div className="md:col-span-7 space-y-3 text-sm">
            <h2 className="text-base font-bold text-[#14181D]">Thông tin chuyển khoản VietQR</h2>

            <div className="space-y-2.5 border-t border-[#ECEFF3] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#525C69]">Ngân hàng</span>
                <span className="font-semibold text-[#14181D] text-right">{SITE_CONFIG.vietQr.bankName}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#525C69]">Chủ tài khoản</span>
                <span className="font-semibold text-[#14181D] text-right">{SITE_CONFIG.vietQr.accountName}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#525C69]">Số tài khoản</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#14181D] tabular-nums">
                    {SITE_CONFIG.vietQr.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy("account", SITE_CONFIG.vietQr.accountNumber)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2 text-xs font-semibold border border-[#B8C2CE] rounded hover:bg-[#F1F4F8] cursor-pointer"
                  >
                    {copiedField === "account" ? <Check size={13} /> : <Copy size={13} />}
                    {copiedField === "account" ? "Đã chép" : "Chép"}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[#525C69]">Số tiền</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#0B4F8A] tabular-nums">
                    {formatVnd(successData.totalAmount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy("amount", String(successData.totalAmount))}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2 text-xs font-semibold border border-[#B8C2CE] rounded hover:bg-[#F1F4F8] cursor-pointer"
                  >
                    {copiedField === "amount" ? <Check size={13} /> : <Copy size={13} />}
                    {copiedField === "amount" ? "Đã chép" : "Chép"}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#F7F8FA] border border-[#D9DFE6] rounded px-3 py-2">
                <span className="text-[#525C69]">Nội dung CK</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#14181D] tabular-nums">
                    {successData.transferContent}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy("content", successData.transferContent)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2 text-xs font-semibold bg-white border border-[#B8C2CE] rounded hover:bg-[#F1F4F8] cursor-pointer"
                  >
                    {copiedField === "content" ? <Check size={13} /> : <Copy size={13} />}
                    {copiedField === "content" ? "Đã chép" : "Chép"}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 text-xs text-[#525C69] space-y-1">
              <p><strong>Bước tiếp theo:</strong> Sau khi chuyển khoản, bạn có thể lưu lại mã đơn <strong>{successData.orderCode}</strong> để kiểm tra tiến độ xử lý.</p>
              <p>Cần hỗ trợ gấp? Gọi <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">{SITE_CONFIG.phoneDisplay}</a>.</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href={`/tra-cuu-don?code=${encodeURIComponent(successData.orderCode)}`}
            className="min-h-[44px] inline-flex items-center px-5 bg-[#0B4F8A] text-white text-sm font-semibold rounded-md hover:bg-[#083B67]"
          >
            Tra cứu trạng thái đơn hàng
          </Link>
          <Link
            href="/linh-kien"
            className="min-h-[44px] inline-flex items-center px-5 bg-white border border-[#B8C2CE] text-[#14181D] text-sm font-semibold rounded-md hover:bg-[#F1F4F8]"
          >
            Tiếp tục xem linh kiện
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#D9DFE6]">
        <div>
          <Link href="/linh-kien" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F8A] hover:underline mb-2">
            <ArrowLeft size={14} aria-hidden="true" />
            Quay lại danh mục
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14181D]">Đặt hàng & Thanh toán</h1>
        </div>
      </div>

      {!isHydrated ? (
        <div className="bg-white border border-[#D9DFE6] rounded-md p-8 text-sm text-[#525C69]">
          Đang tải giỏ hàng...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Giỏ hàng đang trống"
          description="Chọn máy CNC hoặc linh kiện từ danh mục để thêm vào giỏ và đặt hàng."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/linh-kien"
                className="min-h-[44px] inline-flex items-center px-5 bg-[#0B4F8A] text-white text-sm font-semibold rounded-md hover:bg-[#083B67]"
              >
                Xem linh kiện
              </Link>
              <Link
                href="/mua-ban"
                className="min-h-[44px] inline-flex items-center px-5 bg-white border border-[#B8C2CE] text-[#14181D] text-sm font-semibold rounded-md hover:bg-[#F1F4F8]"
              >
                Xem máy CNC
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Customer Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 space-y-5" noValidate>
            <h2 className="text-lg font-bold text-[#14181D] pb-3 border-b border-[#ECEFF3]">
              Thông tin nhận hàng
            </h2>

            {/* Honeypot input */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="order-website">Website</label>
              <input
                id="order-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="checkout-name"
                label="Họ và tên"
                required
                autoComplete="name"
                placeholder="Nguyễn Văn A"
                value={draft.customerName}
                onChange={(e) => updateField("customerName", e.target.value)}
                error={errors.customerName}
              />
              <Input
                id="checkout-phone"
                label="Số điện thoại"
                type="tel"
                required
                autoComplete="tel"
                placeholder="0912258461"
                value={draft.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                error={errors.phone}
              />
            </div>

            <Input
              id="checkout-email"
              label="Email (không bắt buộc)"
              type="email"
              autoComplete="email"
              placeholder="you@congty.vn"
              value={draft.email}
              onChange={(e) => updateField("email", e.target.value)}
              error={errors.email}
            />

            <Textarea
              id="checkout-address"
              label="Địa chỉ nhận hàng"
              required
              autoComplete="street-address"
              placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
              value={draft.address}
              onChange={(e) => updateField("address", e.target.value)}
              error={errors.address}
            />

            {requiresHighValueCompanyInfo && (
              <div
                role="status"
                className="flex items-start gap-2.5 bg-[#FFFBEB] border border-[#FCD34D] text-[#92400E] text-xs sm:text-sm px-4 py-3 rounded-md"
              >
                <AlertTriangle size={18} className="shrink-0 mt-0.5 text-[#B45309]" aria-hidden="true" />
                <div>
                  <strong>Đơn hàng từ {formatVnd(activeTaxRules.highValueThresholdVnd)}:</strong> theo quy định thanh toán không dùng tiền mặt và đối soát hóa đơn VAT, vui lòng điền <strong>Tên công ty</strong>, <strong>Mã số thuế</strong> và chuyển khoản đúng từ tài khoản công ty (nếu lấy hóa đơn doanh nghiệp).
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#14181D] min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={needInvoice || requiresHighValueCompanyInfo}
                disabled={requiresHighValueCompanyInfo}
                onChange={(e) => setNeedInvoice(e.target.checked)}
                className="w-4 h-4 accent-[#0B4F8A]"
              />
              {requiresHighValueCompanyInfo
                ? "Thông tin công ty & hóa đơn VAT (bắt buộc cho đơn giá trị lớn)"
                : "Cần xuất hóa đơn công ty (VAT)"}
            </label>

            {(needInvoice || requiresHighValueCompanyInfo) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-[#F7F8FA] border border-[#D9DFE6] rounded-md">
                <Input
                  id="checkout-company"
                  label="Tên công ty / xưởng"
                  required={requiresHighValueCompanyInfo}
                  placeholder="Công ty TNHH Cơ khí..."
                  value={draft.companyName}
                  onChange={(e) => updateField("companyName", e.target.value)}
                  error={errors.companyName}
                />
                <Input
                  id="checkout-tax"
                  label="Mã số thuế"
                  required={requiresHighValueCompanyInfo}
                  placeholder="0312345678 hoặc 0312345678-001"
                  value={draft.taxCode}
                  onChange={(e) => updateField("taxCode", e.target.value)}
                  error={errors.taxCode}
                />
              </div>
            )}

            <Textarea
              id="checkout-note"
              label="Ghi chú đơn hàng"
              placeholder="Ghi chú giao hàng, yêu cầu kiểm tra trước khi gửi..."
              value={draft.note}
              onChange={(e) => updateField("note", e.target.value)}
            />

            {submitError && (
              <div
                role="alert"
                className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] text-sm px-4 py-3 rounded-md"
              >
                {submitError}
              </div>
            )}

            <div className="pt-2 space-y-2">
              <Button
                type="submit"
                variant="buy"
                size="lg"
                loading={isSubmitting}
                loadingText="Đang tạo đơn hàng..."
                className="w-full"
              >
                {`Xác nhận đặt hàng · ${formatVnd(displayTotalVnd)}`}
              </Button>
              <p className="text-xs text-[#525C69] text-center">
                Giá và tồn kho được kiểm tra lại trực tiếp từ máy chủ khi bạn đặt hàng. Không cần đăng nhập.
              </p>
            </div>
          </form>

          {/* Order Summary */}
          <aside className="lg:col-span-5 bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#14181D] pb-3 border-b border-[#ECEFF3]">
              Giỏ hàng ({items.reduce((sum, i) => sum + i.quantity, 0)})
            </h2>

            <ul className="divide-y divide-[#ECEFF3]">
              {items.map((item) => (
                <li key={item.id} className="py-3.5 flex gap-3">
                  <div className="relative w-16 h-16 shrink-0 bg-[#EFF2F6] border border-[#D9DFE6] rounded overflow-hidden">
                    {item.image ? (
                      <Image src={item.image} alt={item.name} fill sizes="64px" className="object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#7A8694]">
                        <Wrench size={18} />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <Link
                      href={`/san-pham/${item.slug}`}
                      className="text-sm font-semibold text-[#14181D] hover:text-[#0B4F8A] line-clamp-2"
                    >
                      {item.name}
                    </Link>
                    <div className="text-xs text-[#525C69] tabular-nums">
                      {formatVnd(item.priceVnd)} / cái
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="inline-flex items-center border border-[#B8C2CE] rounded overflow-hidden">
                        <button
                          type="button"
                          aria-label={`Giảm số lượng ${item.name}`}
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center hover:bg-[#F1F4F8] cursor-pointer"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-9 text-center text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tăng số lượng ${item.name}`}
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center hover:bg-[#F1F4F8] cursor-pointer"
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#14181D] tabular-nums">
                          {formatVnd(item.priceVnd * item.quantity)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Xóa ${item.name}`}
                          onClick={() => removeItem(item.id)}
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#525C69] hover:text-[#B42318] cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="pt-3 border-t border-[#D9DFE6] space-y-2 text-sm">
              <div className="flex items-center justify-between text-xs text-[#525C69]">
                <span>Tạm tính trước thuế</span>
                <span className="font-semibold text-[#14181D] tabular-nums">
                  {formatVnd(computedVat.subtotalVnd)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#525C69]">
                <span>
                  {computedVat.hasMixedRates
                    ? "Thuế GTGT (theo từng mặt hàng)"
                    : `Thuế GTGT (VAT ${computedVat.vatRatePct}%)`}
                </span>
                <span className="font-semibold text-[#14181D] tabular-nums">
                  {formatVnd(computedVat.vatAmountVnd)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#ECEFF3]">
                <span className="font-semibold text-[#14181D]">Tổng thanh toán</span>
                <span className="font-bold text-lg text-[#0B4F8A] tabular-nums">
                  {formatVnd(displayTotalVnd)}
                </span>
              </div>
              <p className="text-xs text-[#525C69]">
                {computedVat.priceIncludesVat
                  ? "Giá niêm yết đã bao gồm VAT. Phương thức thanh toán: chuyển khoản ngân hàng qua mã VietQR sau khi xác nhận đơn."
                  : "Giá chưa bao gồm VAT — tổng thanh toán đã cộng thuế GTGT theo cấu hình. Chuyển khoản qua mã VietQR sau khi xác nhận đơn."}
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
