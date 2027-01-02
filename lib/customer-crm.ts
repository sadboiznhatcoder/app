import { normalizePhone, removeVietnameseTones } from "./format";
import type { CustomerGroup, CustomerSummary, OrderStatus } from "./types";

export const CUSTOMER_GROUP_LABELS: Record<CustomerGroup, string> = {
  retail: "Khách lẻ",
  workshop: "Xưởng gia công",
  factory: "Nhà máy / KCN",
  dealer: "Đại lý / Thợ đối tác",
};

export interface CustomerOrderSource {
  phone: string;
  customer_name?: string | null;
  email?: string | null;
  address?: string | null;
  company_name?: string | null;
  tax_code?: string | null;
  total_vnd?: number | null;
  total_amount?: number | null;
  status?: OrderStatus | string | null;
  created_at?: string | null;
}

export interface CustomerQuoteSource {
  phone: string;
  customer_name?: string | null;
  email?: string | null;
  company_name?: string | null;
  area?: string | null;
  created_at?: string | null;
}

export interface CustomerCrmRow {
  phone: string;
  customer_name?: string | null;
  email?: string | null;
  address?: string | null;
  company_name?: string | null;
  tax_code?: string | null;
  customer_group?: string | null;
  internal_note?: string | null;
  updated_at?: string | null;
}

const PAID_ORDER_STATUSES = new Set(["paid", "shipped", "completed"]);

export function canonicalizePhone(raw: string | null | undefined): string {
  const cleaned = normalizePhone(String(raw ?? "")).trim();
  if (cleaned.startsWith("+84") && cleaned.length >= 11) {
    return `0${cleaned.slice(3)}`;
  }
  if (cleaned.startsWith("84") && cleaned.length === 11) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function getPhoneLookupVariants(canonicalPhone: string): string[] {
  const clean = canonicalizePhone(canonicalPhone);
  if (!clean) return [];
  const variants = new Set<string>([clean]);
  if (clean.startsWith("0") && clean.length >= 9) {
    const tail = clean.slice(1);
    variants.add(`+84${tail}`);
    variants.add(`84${tail}`);
  }
  return Array.from(variants);
}

function normalizeGroup(raw: unknown): CustomerGroup {
  if (raw === "workshop" || raw === "factory" || raw === "dealer") {
    return raw;
  }
  return "retail";
}

function maxIso(a: string, b: string | null | undefined): string {
  if (!b) return a;
  if (!a) return b;
  return b > a ? b : a;
}

export function buildCustomerDirectory(params: {
  orders: CustomerOrderSource[];
  quotes: CustomerQuoteSource[];
  crmRows?: CustomerCrmRow[];
  q?: string;
  group?: string;
}): CustomerSummary[] {
  const map = new Map<string, CustomerSummary>();

  const getOrCreate = (phoneKey: string): CustomerSummary => {
    const existing = map.get(phoneKey);
    if (existing) return existing;
    const created: CustomerSummary = {
      phone: phoneKey,
      customer_name: "",
      email: "",
      address: "",
      company_name: "",
      tax_code: "",
      customer_group: "retail",
      internal_note: "",
      orders_count: 0,
      quotes_count: 0,
      total_spent_vnd: 0,
      last_activity_at: "",
    };
    map.set(phoneKey, created);
    return created;
  };

  for (const order of params.orders) {
    const phoneKey = canonicalizePhone(order.phone);
    if (!phoneKey) continue;
    const entry = getOrCreate(phoneKey);
    entry.orders_count += 1;
    if (PAID_ORDER_STATUSES.has(String(order.status ?? ""))) {
      const amount = Number(order.total_vnd ?? order.total_amount ?? 0);
      if (Number.isFinite(amount) && amount > 0) {
        entry.total_spent_vnd += Math.round(amount);
      }
    }
    if (!entry.customer_name && order.customer_name) entry.customer_name = order.customer_name.trim();
    if (!entry.email && order.email) entry.email = order.email.trim();
    if (!entry.address && order.address) entry.address = order.address.trim();
    if (!entry.company_name && order.company_name) entry.company_name = order.company_name.trim();
    if (!entry.tax_code && order.tax_code) entry.tax_code = order.tax_code.trim();
    entry.last_activity_at = maxIso(entry.last_activity_at, order.created_at);
  }

  for (const quote of params.quotes) {
    const phoneKey = canonicalizePhone(quote.phone);
    if (!phoneKey) continue;
    const entry = getOrCreate(phoneKey);
    entry.quotes_count += 1;
    if (!entry.customer_name && quote.customer_name) entry.customer_name = quote.customer_name.trim();
    if (!entry.email && quote.email) entry.email = quote.email.trim();
    if (!entry.company_name && quote.company_name) entry.company_name = quote.company_name.trim();
    if (!entry.address && quote.area) entry.address = quote.area.trim();
    entry.last_activity_at = maxIso(entry.last_activity_at, quote.created_at);
  }

  for (const row of params.crmRows ?? []) {
    const phoneKey = canonicalizePhone(row.phone);
    if (!phoneKey) continue;
    const entry = getOrCreate(phoneKey);
    if (row.customer_name?.trim()) entry.customer_name = row.customer_name.trim();
    if (row.email?.trim()) entry.email = row.email.trim();
    if (row.address?.trim()) entry.address = row.address.trim();
    if (row.company_name?.trim()) entry.company_name = row.company_name.trim();
    if (row.tax_code?.trim()) entry.tax_code = row.tax_code.trim();
    entry.customer_group = normalizeGroup(row.customer_group);
    if (row.internal_note) entry.internal_note = row.internal_note;
    entry.last_activity_at = maxIso(entry.last_activity_at, row.updated_at);
  }

  const groupFilter = params.group?.trim() || "";
  const rawQuery = removeVietnameseTones((params.q || "").trim().toLowerCase());

  const list = Array.from(map.values()).filter((item) => {
    if (groupFilter && item.customer_group !== groupFilter) {
      return false;
    }
    if (!rawQuery) return true;
    const haystack = removeVietnameseTones(
      `${item.phone} ${item.customer_name} ${item.company_name} ${item.tax_code} ${item.email} ${item.address}`.toLowerCase()
    );
    return haystack.includes(rawQuery);
  });

  list.sort((a, b) => {
    if (a.last_activity_at !== b.last_activity_at) {
      return b.last_activity_at.localeCompare(a.last_activity_at);
    }
    return b.total_spent_vnd - a.total_spent_vnd;
  });

  return list;
}
