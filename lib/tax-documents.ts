import type { AccountingTaxSettings, SequenceResetPeriod, VatRateOption } from "./types";

export const DEFAULT_ACCOUNTING_TAX_SETTINGS: AccountingTaxSettings = {
  sellerTaxCode: "",
  priceIncludesVat: true,
  defaultVatRate: 10,
  highValueThresholdVnd: 20_000_000,
  requireCompanyInfoOverThreshold: true,
  sequenceResetPeriod: "monthly",
  orderDocPrefix: "BH",
  inventoryInDocPrefix: "NK",
  inventoryOutDocPrefix: "XK",
  returnDocPrefix: "HT",
  quoteDocPrefix: "BG",
};

const VALID_VAT_RATES = new Set<VatRateOption>([0, 8, 10]);

export function normalizeVatRate(raw: unknown, fallback: VatRateOption = 10): VatRateOption {
  const num = Number(raw);
  if (VALID_VAT_RATES.has(num as VatRateOption)) {
    return num as VatRateOption;
  }
  return fallback;
}

export function normalizeResetPeriod(raw: unknown): SequenceResetPeriod {
  if (raw === "yearly" || raw === "continuous" || raw === "monthly") {
    return raw;
  }
  return "monthly";
}

export function normalizeDocPrefix(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  return cleaned.length >= 2 ? cleaned : fallback;
}

/**
 * Validate Vietnam Enterprise Tax Code (10 digits or 10-3 branch suffix).
 * Empty string is allowed when the accountant has not configured it yet.
 */
export function validateVnTaxCode(raw: string | null | undefined): boolean {
  const cleaned = String(raw ?? "").trim();
  if (!cleaned) return true;
  return /^[0-9]{10}(-[0-9]{3})?$/.test(cleaned);
}

export function normalizeAccountingTaxSettings(raw: unknown): AccountingTaxSettings {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_ACCOUNTING_TAX_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const rawTax = typeof obj.sellerTaxCode === "string" ? obj.sellerTaxCode.trim() : "";
  const threshold = Number(obj.highValueThresholdVnd);

  return {
    sellerTaxCode: validateVnTaxCode(rawTax) ? rawTax : "",
    priceIncludesVat:
      typeof obj.priceIncludesVat === "boolean"
        ? obj.priceIncludesVat
        : DEFAULT_ACCOUNTING_TAX_SETTINGS.priceIncludesVat,
    defaultVatRate: normalizeVatRate(obj.defaultVatRate, DEFAULT_ACCOUNTING_TAX_SETTINGS.defaultVatRate),
    highValueThresholdVnd:
      Number.isFinite(threshold) && threshold >= 1_000_000 && threshold <= 500_000_000
        ? Math.round(threshold)
        : DEFAULT_ACCOUNTING_TAX_SETTINGS.highValueThresholdVnd,
    requireCompanyInfoOverThreshold:
      typeof obj.requireCompanyInfoOverThreshold === "boolean"
        ? obj.requireCompanyInfoOverThreshold
        : DEFAULT_ACCOUNTING_TAX_SETTINGS.requireCompanyInfoOverThreshold,
    sequenceResetPeriod: normalizeResetPeriod(obj.sequenceResetPeriod),
    orderDocPrefix: normalizeDocPrefix(obj.orderDocPrefix, DEFAULT_ACCOUNTING_TAX_SETTINGS.orderDocPrefix),
    inventoryInDocPrefix: normalizeDocPrefix(
      obj.inventoryInDocPrefix,
      DEFAULT_ACCOUNTING_TAX_SETTINGS.inventoryInDocPrefix
    ),
    inventoryOutDocPrefix: normalizeDocPrefix(
      obj.inventoryOutDocPrefix,
      DEFAULT_ACCOUNTING_TAX_SETTINGS.inventoryOutDocPrefix
    ),
    returnDocPrefix: normalizeDocPrefix(obj.returnDocPrefix, DEFAULT_ACCOUNTING_TAX_SETTINGS.returnDocPrefix),
    quoteDocPrefix: normalizeDocPrefix(obj.quoteDocPrefix, DEFAULT_ACCOUNTING_TAX_SETTINGS.quoteDocPrefix),
  };
}

export interface VatBreakdown {
  subtotalVnd: number;
  vatAmountVnd: number;
  totalVnd: number;
  vatRatePct: VatRateOption;
  priceIncludesVat: boolean;
}

/**
 * Compute integer-VND subtotal, VAT amount, and total without rounding drift:
 * always satisfies subtotalVnd + vatAmountVnd === totalVnd.
 */
export function calculateVatBreakdown(
  baseAmountVnd: number,
  vatRatePct: VatRateOption,
  priceIncludesVat: boolean
): VatBreakdown {
  const safeBase = Math.max(0, Math.round(baseAmountVnd));
  if (vatRatePct === 0) {
    return {
      subtotalVnd: safeBase,
      vatAmountVnd: 0,
      totalVnd: safeBase,
      vatRatePct,
      priceIncludesVat,
    };
  }

  if (priceIncludesVat) {
    const subtotalVnd = Math.round((safeBase * 100) / (100 + vatRatePct));
    const vatAmountVnd = Math.max(0, safeBase - subtotalVnd);
    return {
      subtotalVnd,
      vatAmountVnd,
      totalVnd: safeBase,
      vatRatePct,
      priceIncludesVat,
    };
  }

  const vatAmountVnd = Math.round((safeBase * vatRatePct) / 100);
  return {
    subtotalVnd: safeBase,
    vatAmountVnd,
    totalVnd: safeBase + vatAmountVnd,
    vatRatePct,
    priceIncludesVat,
  };
}

export interface HighValueCheckResult {
  requiresCompanyInvoiceCheck: boolean;
  missingFields: string[];
}

export function checkHighValueOrderPolicy(params: {
  totalVnd: number;
  companyName?: string | null;
  taxCode?: string | null;
  settings: Pick<AccountingTaxSettings, "highValueThresholdVnd" | "requireCompanyInfoOverThreshold">;
}): HighValueCheckResult {
  if (
    !params.settings.requireCompanyInfoOverThreshold ||
    params.totalVnd < params.settings.highValueThresholdVnd
  ) {
    return { requiresCompanyInvoiceCheck: false, missingFields: [] };
  }

  const missingFields: string[] = [];
  if (!String(params.companyName ?? "").trim()) {
    missingFields.push("tên công ty / đơn vị nhận hóa đơn");
  }
  const cleanTax = String(params.taxCode ?? "").trim();
  if (!cleanTax) {
    missingFields.push("mã số thuế công ty");
  } else if (!validateVnTaxCode(cleanTax)) {
    missingFields.push("mã số thuế hợp lệ (10 số hoặc 10-3 số)");
  }

  return {
    requiresCompanyInvoiceCheck: true,
    missingFields,
  };
}

export interface OrderVatLine {
  baseTotalVnd: number;
  productVatRatePct?: number | null;
}

export interface OrderVatSummary extends VatBreakdown {
  lineCount: number;
  hasMixedRates: boolean;
}

export function calculateOrderVatSummary(
  lines: OrderVatLine[],
  settings: Pick<AccountingTaxSettings, "defaultVatRate" | "priceIncludesVat">
): OrderVatSummary {
  if (!lines.length) {
    return {
      subtotalVnd: 0,
      vatAmountVnd: 0,
      totalVnd: 0,
      vatRatePct: settings.defaultVatRate,
      priceIncludesVat: settings.priceIncludesVat,
      lineCount: 0,
      hasMixedRates: false,
    };
  }

  let subtotalVnd = 0;
  let vatAmountVnd = 0;
  let totalVnd = 0;
  let dominantRate: VatRateOption = settings.defaultVatRate;
  let maxLineAmount = -1;
  const seenRates = new Set<VatRateOption>();

  for (const line of lines) {
    const rate =
      line.productVatRatePct === null || line.productVatRatePct === undefined
        ? settings.defaultVatRate
        : normalizeVatRate(line.productVatRatePct, settings.defaultVatRate);
    seenRates.add(rate);

    const lineBreakdown = calculateVatBreakdown(line.baseTotalVnd, rate, settings.priceIncludesVat);
    subtotalVnd += lineBreakdown.subtotalVnd;
    vatAmountVnd += lineBreakdown.vatAmountVnd;
    totalVnd += lineBreakdown.totalVnd;

    if (lineBreakdown.totalVnd >= maxLineAmount) {
      maxLineAmount = lineBreakdown.totalVnd;
      dominantRate = rate;
    }
  }

  return {
    subtotalVnd,
    vatAmountVnd,
    totalVnd,
    vatRatePct: seenRates.size === 1 ? dominantRate : settings.defaultVatRate,
    priceIncludesVat: settings.priceIncludesVat,
    lineCount: lines.length,
    hasMixedRates: seenRates.size > 1,
  };
}

