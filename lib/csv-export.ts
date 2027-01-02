import { csvCell, formatDateVi, ORDER_STATUS_META, QUOTE_STATUS_META } from "./format";
import { CUSTOMER_GROUP_LABELS } from "./customer-crm";
import type {
  CustomerSummary,
  ExportDatasetType,
  OrderStatus,
  QuoteStatus,
  StockMovementType,
} from "./types";

export const SERVICE_TYPE_LABELS: Record<string, string> = {
  "sua-chua": "Sửa chữa CNC",
  "bao-duong": "Bảo dưỡng định kỳ",
  "gia-cong": "Gia công cơ khí",
  "linh-kien": "Tư vấn linh kiện",
  khac: "Hỗ trợ khác",
};

export const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  in_purchase: "Nhập mua hàng",
  in_adjust: "Nhập kiểm kê",
  out_adjust: "Xuất điều chỉnh",
  in_return: "Khách trả hàng",
};

const EXPORT_FILENAME_PREFIX: Record<ExportDatasetType, string> = {
  orders: "don-hang-nat-cnc",
  quotes: "bao-gia-sua-chua-nat-cnc",
  products: "san-pham-nat-cnc",
  inventory: "the-kho-nat-cnc",
  customers: "khach-hang-nat-cnc",
};

export function getExportFilename(type: ExportDatasetType, dateIso?: string): string {
  const day = (dateIso || new Date().toISOString()).slice(0, 10);
  return `${EXPORT_FILENAME_PREFIX[type]}-${day}.csv`;
}

/**
 * Render an Excel-compatible UTF-8 BOM CSV string where every cell is neutralized
 * against formula injection (CWE-1236) via csvCell.
 */
export function buildExcelCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(csvCell).join(",");
  const bodyLines = rows.map((row) => row.map(csvCell).join(","));
  return `\uFEFF${[headerLine, ...bodyLines].join("\r\n")}`;
}

export interface OrderExportRow {
  order_code: string;
  document_no?: string | null;
  created_at: string;
  status: string;
  customer_name: string;
  phone: string;
  email: string | null;
  address: string;
  company_name: string | null;
  tax_code: string | null;
  subtotal_vnd?: number | null;
  vat_amount_vnd?: number | null;
  vat_rate_pct?: number | null;
  total_vnd: number | null;
  total_amount: number | null;
  bank_ref?: string | null;
  reconciled_amount_vnd?: number | null;
  note: string | null;
}

export function buildOrdersCsv(items: OrderExportRow[]): string {
  const headers = [
    "Mã đơn",
    "Số chứng từ",
    "Ngày tạo",
    "Trạng thái",
    "Khách hàng",
    "Điện thoại",
    "Email",
    "Địa chỉ",
    "Công ty",
    "MST",
    "Tiền trước thuế (VND)",
    "Thuế VAT (VND)",
    "Thuế suất (%)",
    "Tổng tiền (VND)",
    "Mã GD ngân hàng",
    "Thực nhận CK (VND)",
    "Ghi chú",
  ];
  const rows = items.map((o) => {
    const statusLabel = ORDER_STATUS_META[o.status as OrderStatus]?.label || o.status;
    const total = typeof o.total_vnd === "number" ? o.total_vnd : Math.round(Number(o.total_amount || 0));
    return [
      o.order_code,
      o.document_no || "",
      formatDateVi(o.created_at, true),
      statusLabel,
      o.customer_name,
      o.phone,
      o.email || "",
      o.address,
      o.company_name || "",
      o.tax_code || "",
      typeof o.subtotal_vnd === "number" ? o.subtotal_vnd : "",
      typeof o.vat_amount_vnd === "number" ? o.vat_amount_vnd : "",
      typeof o.vat_rate_pct === "number" ? o.vat_rate_pct : "",
      total,
      o.bank_ref || "",
      typeof o.reconciled_amount_vnd === "number" ? o.reconciled_amount_vnd : "",
      o.note || "",
    ];
  });
  return buildExcelCsv(headers, rows);
}

export interface QuoteExportRow {
  request_code: string;
  document_no?: string | null;
  created_at: string;
  status: string;
  service_type: string;
  customer_name: string;
  phone: string;
  company_name?: string | null;
  area?: string | null;
  controller?: string | null;
  alarm_code?: string | null;
  assigned_to_email?: string | null;
  quoted_amount_vnd?: number | null;
  scheduled_at?: string | null;
  diagnosis_summary?: string | null;
  admin_note?: string | null;
}

export function buildQuotesCsv(items: QuoteExportRow[]): string {
  const headers = [
    "Mã YC",
    "Số chứng từ",
    "Ngày gửi",
    "Trạng thái",
    "Hạng mục",
    "Khách hàng",
    "Điện thoại",
    "Công ty",
    "Khu vực",
    "Hệ điều khiển",
    "Mã lỗi",
    "Phụ trách",
    "Báo giá (VND)",
    "Lịch hẹn",
    "Chẩn đoán kỹ thuật",
    "Ghi chú nội bộ",
  ];
  const rows = items.map((q) => [
    q.request_code,
    q.document_no || "",
    formatDateVi(q.created_at, true),
    QUOTE_STATUS_META[q.status as QuoteStatus]?.label || q.status,
    SERVICE_TYPE_LABELS[q.service_type] || q.service_type,
    q.customer_name,
    q.phone,
    q.company_name || "",
    q.area || "",
    q.controller || "",
    q.alarm_code || "",
    q.assigned_to_email || "",
    typeof q.quoted_amount_vnd === "number" ? q.quoted_amount_vnd : "",
    q.scheduled_at ? formatDateVi(q.scheduled_at, true) : "",
    q.diagnosis_summary || "",
    q.admin_note || "",
  ]);
  return buildExcelCsv(headers, rows);
}

export interface ProductExportRow {
  id: number;
  sku: string | null;
  name: string;
  slug: string;
  category: string;
  price_vnd: number | null;
  vat_rate_pct?: number | null;
  is_contact_price: boolean;
  quantity: number;
  low_stock_threshold?: number | null;
  is_published: boolean;
  is_featured: boolean;
  updated_at?: string | null;
}

export function buildProductsCsv(items: ProductExportRow[]): string {
  const headers = [
    "ID",
    "SKU",
    "Tên sản phẩm",
    "Slug",
    "Nhóm",
    "Giá bán (VND)",
    "Thuế suất (%)",
    "Giá liên hệ",
    "Tồn kho",
    "Ngưỡng cảnh báo",
    "Công khai",
    "Nổi bật",
    "Cập nhật",
  ];
  const rows = items.map((p) => [
    p.id,
    p.sku || "",
    p.name,
    p.slug,
    p.category === "mua-ban" ? "Máy CNC" : p.category === "linh-kien" ? "Linh kiện" : p.category,
    typeof p.price_vnd === "number" ? p.price_vnd : "",
    typeof p.vat_rate_pct === "number" ? p.vat_rate_pct : "Mặc định",
    p.is_contact_price ? "Có" : "Không",
    p.quantity,
    typeof p.low_stock_threshold === "number" ? p.low_stock_threshold : 3,
    p.is_published !== false ? "Công khai" : "Đang ẩn",
    p.is_featured ? "Có" : "Không",
    formatDateVi(p.updated_at, true),
  ]);
  return buildExcelCsv(headers, rows);
}

export interface StockMovementExportRow {
  created_at: string;
  document_no?: string | null;
  product_name: string;
  sku: string | null;
  movement_type: string;
  quantity_delta: number;
  quantity_before: number;
  quantity_after: number;
  unit_cost_vnd: number | null;
  reference_code: string;
  reason: string;
  note: string;
  created_by_email: string;
}

export function buildStockMovementsCsv(items: StockMovementExportRow[]): string {
  const headers = [
    "Thời gian",
    "Số chứng từ",
    "Sản phẩm",
    "SKU",
    "Loại phiếu",
    "Thay đổi",
    "Tồn trước",
    "Tồn sau",
    "Đơn giá nhập (VND)",
    "Mã tham chiếu",
    "Lý do",
    "Ghi chú",
    "Người thực hiện",
  ];
  const rows = items.map((m) => [
    formatDateVi(m.created_at, true),
    m.document_no || "",
    m.product_name,
    m.sku || "",
    MOVEMENT_TYPE_LABELS[m.movement_type as StockMovementType] || m.movement_type,
    m.quantity_delta,
    m.quantity_before,
    m.quantity_after,
    typeof m.unit_cost_vnd === "number" ? m.unit_cost_vnd : "",
    m.reference_code,
    m.reason,
    m.note,
    m.created_by_email,
  ]);
  return buildExcelCsv(headers, rows);
}

export function buildCustomersCsv(items: CustomerSummary[]): string {
  const headers = [
    "Điện thoại",
    "Khách hàng",
    "Nhóm khách",
    "Công ty",
    "MST",
    "Email",
    "Địa chỉ",
    "Số đơn",
    "Số báo giá",
    "Tổng chi tiêu (VND)",
    "Hoạt động gần nhất",
    "Ghi chú nội bộ",
  ];
  const rows = items.map((c) => [
    c.phone,
    c.customer_name,
    CUSTOMER_GROUP_LABELS[c.customer_group] || c.customer_group,
    c.company_name,
    c.tax_code,
    c.email,
    c.address,
    c.orders_count,
    c.quotes_count,
    c.total_spent_vnd,
    formatDateVi(c.last_activity_at, true),
    c.internal_note,
  ]);
  return buildExcelCsv(headers, rows);
}

export interface AccountingVatLedgerRow {
  order_code: string;
  document_no?: string | null;
  created_at: string;
  status: string;
  customer_name: string;
  company_name?: string | null;
  tax_code?: string | null;
  subtotal_vnd: number;
  vat_rate_pct: number;
  vat_amount_vnd: number;
  total_vnd: number;
  reconciled_amount_vnd?: number | null;
  bank_ref?: string | null;
  einvoice_status?: string | null;
  einvoice_series?: string | null;
  einvoice_number?: string | null;
  einvoice_issued_at?: string | null;
}

const EINVOICE_EXPORT_LABELS: Record<string, string> = {
  issued: "Đã phát hành",
  draft: "Nháp",
  cancelled: "Đã hủy",
  error: "Lỗi",
  pending: "Chờ xuất",
};

export function getAccountingLedgerFilename(fromDate: string, toDate: string): string {
  const safeFrom = fromDate.replace(/[^0-9-]/g, "").slice(0, 10) || "tu-dau";
  const safeTo = toDate.replace(/[^0-9-]/g, "").slice(0, 10) || "hien-tai";
  return `bang-ke-vat-nat-cnc-${safeFrom}_den_${safeTo}.csv`;
}

export function buildAccountingVatLedgerCsv(items: AccountingVatLedgerRow[]): string {
  const headers = [
    "STT",
    "Số chứng từ",
    "Mã đơn",
    "Ngày đơn",
    "Trạng thái đơn",
    "Khách hàng / Đơn vị",
    "MST bên mua",
    "Tiền trước thuế (VND)",
    "Thuế suất (%)",
    "Thuế GTGT (VND)",
    "Tổng thanh toán (VND)",
    "Thực nhận CK (VND)",
    "Mã GD ngân hàng",
    "Trạng thái HĐĐT",
    "Ký hiệu HĐĐT",
    "Số HĐĐT",
    "Ngày phát hành HĐĐT",
  ];

  let sumSubtotal = 0;
  let sumVat = 0;
  let sumTotal = 0;
  let sumReconciled = 0;

  const rows: unknown[][] = items.map((item, idx) => {
    const subtotal = Math.max(0, Math.round(item.subtotal_vnd));
    const vat = Math.max(0, Math.round(item.vat_amount_vnd));
    const total = Math.max(0, Math.round(item.total_vnd));
    const reconciled =
      typeof item.reconciled_amount_vnd === "number"
        ? Math.max(0, Math.round(item.reconciled_amount_vnd))
        : null;

    sumSubtotal += subtotal;
    sumVat += vat;
    sumTotal += total;
    if (reconciled !== null) sumReconciled += reconciled;

    const einvoiceLabel = item.einvoice_status
      ? EINVOICE_EXPORT_LABELS[item.einvoice_status] || item.einvoice_status
      : "Chưa xuất";

    return [
      idx + 1,
      item.document_no || "",
      item.order_code,
      formatDateVi(item.created_at, true),
      ORDER_STATUS_META[item.status as OrderStatus]?.label || item.status,
      item.company_name?.trim() || item.customer_name,
      item.tax_code || "",
      subtotal,
      item.vat_rate_pct,
      vat,
      total,
      reconciled ?? "",
      item.bank_ref || "",
      einvoiceLabel,
      item.einvoice_series || "",
      item.einvoice_number || "",
      item.einvoice_issued_at ? formatDateVi(item.einvoice_issued_at, true) : "",
    ];
  });

  if (items.length > 0) {
    rows.push([
      "",
      "",
      "",
      "",
      "",
      "TỔNG CỘNG",
      "",
      sumSubtotal,
      "",
      sumVat,
      sumTotal,
      sumReconciled > 0 ? sumReconciled : "",
      "",
      "",
      "",
      "",
      "",
    ]);
  }

  return buildExcelCsv(headers, rows);
}

