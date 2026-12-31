import type { OrderStatus, QuoteStatus, Product } from "./types";

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} ₫`;
}

export function formatProductPrice(product: Pick<Product, "price_vnd" | "is_contact_price" | "price">): string {
  if (product.is_contact_price) return "Liên hệ báo giá";
  if (typeof product.price_vnd === "number" && product.price_vnd > 0) {
    return formatVnd(product.price_vnd);
  }
  if (product.price && product.price.trim()) {
    const cleaned = product.price.replace(/[^\d]/g, "");
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0 && !/li[eê]n\s*h[eệ]/i.test(product.price)) {
      return formatVnd(parsed);
    }
  }
  return "Liên hệ báo giá";
}

export function getPurchasablePriceVnd(product: Pick<Product, "price_vnd" | "is_contact_price">): number | null {
  if (product.is_contact_price) return null;
  if (typeof product.price_vnd === "number" && Number.isInteger(product.price_vnd) && product.price_vnd > 0) {
    return product.price_vnd;
  }
  return null;
}

export function removeVietnameseTones(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function slugify(input: string): string {
  return removeVietnameseTones(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function formatDateVi(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  if (withTime) {
    return d.toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; description: string; textClass: string; borderClass: string }
> = {
  pending: {
    label: "Chờ thanh toán",
    description: "Đơn hàng đã được tiếp nhận, đang chờ xác nhận chuyển khoản.",
    textClass: "text-[#8A5A00]",
    borderClass: "border-[#E3C16F]",
  },
  paid: {
    label: "Đã thanh toán",
    description: "Đã xác nhận thanh toán, đang chuẩn bị hàng tại kho.",
    textClass: "text-[#0B4F8A]",
    borderClass: "border-[#9EC2E0]",
  },
  shipped: {
    label: "Đang giao hàng",
    description: "Đơn hàng đã bàn giao đơn vị vận chuyển.",
    textClass: "text-[#175A4E]",
    borderClass: "border-[#8FC2B8]",
  },
  completed: {
    label: "Hoàn thành",
    description: "Khách hàng đã nhận hàng và hoàn tất đơn.",
    textClass: "text-[#166534]",
    borderClass: "border-[#86EFAC]",
  },
  cancelled: {
    label: "Đã hủy",
    description: "Đơn hàng đã bị hủy.",
    textClass: "text-[#991B1B]",
    borderClass: "border-[#FCA5A5]",
  },
};

export const QUOTE_STATUS_META: Record<QuoteStatus, { label: string; textClass: string }> = {
  new: { label: "Mới tiếp nhận", textClass: "text-[#0B4F8A]" },
  contacted: { label: "Đã liên hệ", textClass: "text-[#8A5A00]" },
  scheduled: { label: "Đã hẹn kiểm tra", textClass: "text-[#0B4F8A]" },
  repairing: { label: "Đang sửa chữa", textClass: "text-[#8A5A00]" },
  testing: { label: "Đang chạy thử", textClass: "text-[#175A4E]" },
  quoted: { label: "Đã báo giá", textClass: "text-[#175A4E]" },
  completed: { label: "Hoàn tất", textClass: "text-[#166534]" },
  closed: { label: "Đã đóng", textClass: "text-[#525C69]" },
  cancelled: { label: "Đã hủy", textClass: "text-[#991B1B]" },
};

/**
 * Neutralize CSV formula injection (CWE-1236) and properly quote fields for Excel.
 */
export function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s.\-()]/g, "");
}

export const VN_PHONE_REGEX = /^0[35789][0-9]{8}$/;

export function maskEmailForLog(email: string): string {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "***";
  return `${name.slice(0, 2)}***@${domain}`;
}

export function maskPhoneForLog(phone: string): string {
  const digits = normalizePhone(phone);
  if (digits.length < 4) return "***";
  return `***${digits.slice(-3)}`;
}

export function cn(...classes: Array<string | undefined | null | false>): string {
  return classes.filter(Boolean).join(" ");
}
