import type { EinvoiceProvider, EinvoiceStatus, Order } from "./types";
import { calculateVatBreakdown, validateVnTaxCode } from "./tax-documents";

export const EINVOICE_PROVIDER_LABELS: Record<EinvoiceProvider, string> = {
  manual: "Nhập tay / phần mềm ngoài",
  misa: "MISA meInvoice",
  viettel: "Viettel SInvoice",
  vnpt: "VNPT Invoice",
  bkav: "Bkav eHoadon",
  softdreams: "SoftDreams EasyInvoice",
};

export const EINVOICE_STATUS_META: Record<
  EinvoiceStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: "HĐ nháp",
    badgeClass: "bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]",
  },
  issued: {
    label: "Đã phát hành HĐĐT",
    badgeClass: "bg-[#F0FDF4] text-[#166534] border-[#86EFAC]",
  },
  cancelled: {
    label: "HĐ đã hủy",
    badgeClass: "bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]",
  },
  error: {
    label: "Lỗi phát hành HĐĐT",
    badgeClass: "bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]",
  },
};

export function normalizeInvoiceSeries(raw: string | null | undefined): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9/-]/g, "")
    .slice(0, 20);
}

export function normalizeInvoiceNumber(raw: string | null | undefined): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 24);
}

export function isValidInvoiceSeries(raw: string): boolean {
  const cleaned = normalizeInvoiceSeries(raw);
  return /^[A-Z0-9/-]{3,20}$/.test(cleaned);
}

export function isValidInvoiceNumber(raw: string): boolean {
  const cleaned = normalizeInvoiceNumber(raw);
  return /^[A-Z0-9-]{1,24}$/.test(cleaned);
}

/**
 * Only permit http(s) URLs for customer lookup links (blocks javascript:/data:/file: XSS).
 */
export function sanitizeEinvoiceLookupUrl(raw: string | null | undefined): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "";
    }
    return parsed.toString();
  } catch {
    return "";
  }
}

function isBlockedPrivateIpv4(hostname: string): boolean {
  const match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const parts = match.slice(1).map(Number);
  if (parts.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

/**
 * SSRF protection for optional server-side e-invoice provider webhooks.
 * Enforces HTTPS and blocks localhost/loopback/private/link-local hosts.
 */
export function validateSafeProviderWebhookUrl(raw: string | null | undefined): string | null {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host === "::1" ||
      host === "[::1]" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      isBlockedPrivateIpv4(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export interface NormalizedEinvoiceSnapshot {
  buyerCompanyName: string;
  buyerTaxCode: string;
  buyerAddress: string;
  buyerEmail: string;
  subtotalVnd: number;
  vatRatePct: 0 | 8 | 10;
  vatAmountVnd: number;
  totalVnd: number;
}

export function buildOrderEinvoiceSnapshot(order: Pick<
  Order,
  | "customer_name"
  | "company_name"
  | "tax_code"
  | "address"
  | "email"
  | "total_vnd"
  | "total_amount"
  | "subtotal_vnd"
  | "vat_amount_vnd"
  | "vat_rate_pct"
  | "price_includes_vat"
>): NormalizedEinvoiceSnapshot {
  const totalVnd = Math.max(0, Math.round(Number(order.total_vnd ?? order.total_amount ?? 0)));
  const rawRate = order.vat_rate_pct;
  const vatRatePct: 0 | 8 | 10 = rawRate === 0 || rawRate === 8 || rawRate === 10 ? rawRate : 10;

  let subtotalVnd = typeof order.subtotal_vnd === "number" ? Math.max(0, Math.round(order.subtotal_vnd)) : -1;
  let vatAmountVnd = typeof order.vat_amount_vnd === "number" ? Math.max(0, Math.round(order.vat_amount_vnd)) : -1;

  if (subtotalVnd < 0 || vatAmountVnd < 0 || subtotalVnd + vatAmountVnd !== totalVnd) {
    const computed = calculateVatBreakdown(
      totalVnd,
      vatRatePct,
      order.price_includes_vat !== false
    );
    subtotalVnd = computed.subtotalVnd;
    vatAmountVnd = totalVnd - subtotalVnd;
  }

  const rawTax = String(order.tax_code ?? "").trim();
  const cleanTax = rawTax && validateVnTaxCode(rawTax) ? rawTax : "";

  return {
    buyerCompanyName: String(order.company_name || order.customer_name || "").trim(),
    buyerTaxCode: cleanTax,
    buyerAddress: String(order.address || "").trim(),
    buyerEmail: String(order.email || "").trim(),
    subtotalVnd,
    vatRatePct,
    vatAmountVnd,
    totalVnd,
  };
}
