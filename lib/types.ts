export interface ProductSpec {
  label: string;
  value: string;
}

export type OrderStatus = "pending" | "paid" | "shipped" | "completed" | "cancelled";
export type QuoteStatus =
  | "new"
  | "contacted"
  | "scheduled"
  | "repairing"
  | "testing"
  | "quoted"
  | "completed"
  | "closed"
  | "cancelled";
export type ParentGroup = "mua-ban" | "linh-kien" | "dich-vu";

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent_group: ParentGroup;
  description: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  sku: string | null;
  category: string;
  category_id: string | null;
  description: string;
  specs: ProductSpec[];
  price_vnd: number | null;
  is_contact_price: boolean;
  price?: string; // legacy column compatibility
  quantity: number;
  images: string[];
  vat_rate_pct?: VatRateOption | null;
  is_published: boolean;
  is_featured: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Post {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  meta_description: string;
  category: string;
  image: string;
  author_name: string;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface PostSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  meta_description: string;
  category: string;
  image: string;
  created_at: string;
}

export interface OrderItemSnapshot {
  id: number;
  product_id?: number;
  name: string;
  sku?: string;
  price: number;
  quantity: number;
  line_total?: number;
  image: string;
}

export interface Order {
  id: string;
  order_code: string;
  idempotency_key: string | null;
  customer_name: string;
  phone: string;
  email: string;
  address: string;
  company_name: string | null;
  tax_code: string | null;
  note: string | null;
  total_amount: number;
  total_vnd: number | null;
  transfer_content: string;
  status: OrderStatus;
  items: OrderItemSnapshot[];
  payment_confirmed_at: string | null;
  payment_confirmed_by: string | null;
  expires_at?: string | null;
  cancelled_at?: string | null;
  restocked_at?: string | null;
  refund_reason?: string | null;
  needs_attention?: boolean;
  attention_reason?: string | null;
  reconciled_at?: string | null;
  reconciled_by?: string | null;
  reconciled_by_email?: string | null;
  bank_ref?: string | null;
  reconciled_amount_vnd?: number | null;
  document_no?: string | null;
  subtotal_vnd?: number | null;
  vat_amount_vnd?: number | null;
  vat_rate_pct?: VatRateOption | null;
  price_includes_vat?: boolean | null;
  einvoice_status?: "pending" | EinvoiceStatus | null;
  einvoice_series?: string | null;
  einvoice_number?: string | null;
  einvoice_lookup_code?: string | null;
  einvoice_lookup_url?: string | null;
  einvoice_issued_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderSettings {
  pendingOrderTtlMinutes: number;
  maxPendingOrdersPerPhone: number;
  maxPendingOrdersPerIp: number;
}

export interface StockReturnItem {
  id: string;
  stock_return_id: string;
  product_id: number;
  product_name: string;
  quantity: number;
  created_at: string;
}

export interface StockReturn {
  id: string;
  return_code: string;
  adjustment_doc_no?: string | null;
  order_id: string;
  reason: string;
  note: string;
  created_by_email: string | null;
  created_at: string;
  stock_return_items?: StockReturnItem[];
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  old_status: string | null;
  new_status: string;
  changed_by: string | null;
  changed_by_email: string | null;
  note: string;
  created_at: string;
}

export interface QuoteRequest {
  id: string;
  request_code: string;
  customer_name: string;
  phone: string;
  email: string | null;
  company_name: string | null;
  service_type: string;
  machine_type: string | null;
  area?: string | null;
  controller?: string | null;
  alarm_code?: string | null;
  images?: string[];
  message: string;
  status: QuoteStatus;
  admin_note: string;
  assigned_to?: string | null;
  assigned_to_email?: string | null;
  quoted_amount_vnd?: number | null;
  scheduled_at?: string | null;
  diagnosis_summary?: string | null;
  document_no?: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuoteStatusHistory {
  id: string;
  quote_id: string;
  old_status: string | null;
  new_status: string;
  changed_by: string | null;
  changed_by_email: string;
  note: string;
  created_at: string;
}

export interface QuoteStaffAssignee {
  user_id: string;
  email: string;
  role: AdminRole;
}

export type AdminRole =
  | "owner"
  | "admin"
  | "sales"
  | "warehouse"
  | "accountant"
  | "technician";

export interface AdminUser {
  userId: string;
  email: string;
  role: AdminRole;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type StockMovementType = "in_purchase" | "in_adjust" | "out_adjust" | "in_return";

export interface StockMovement {
  id: string;
  product_id: number;
  product_name: string;
  sku: string | null;
  movement_type: StockMovementType;
  quantity_delta: number;
  quantity_before: number;
  quantity_after: number;
  unit_cost_vnd: number | null;
  reference_code: string;
  document_no?: string | null;
  reason: string;
  note: string;
  created_by_email: string;
  created_at: string;
}

export type CustomerGroup = "retail" | "workshop" | "factory" | "dealer";

export interface CustomerSummary {
  phone: string;
  customer_name: string;
  email: string;
  address: string;
  company_name: string;
  tax_code: string;
  customer_group: CustomerGroup;
  internal_note: string;
  orders_count: number;
  quotes_count: number;
  total_spent_vnd: number;
  last_activity_at: string;
}

export type ExportDatasetType = "orders" | "quotes" | "products" | "inventory" | "customers";

export type VatRateOption = 0 | 8 | 10;
export type SequenceResetPeriod = "monthly" | "yearly" | "continuous";
export type DocumentTypeKey = "order" | "inventory_in" | "inventory_out" | "return" | "quote";

export interface AccountingTaxSettings {
  sellerTaxCode: string;
  priceIncludesVat: boolean;
  defaultVatRate: VatRateOption;
  highValueThresholdVnd: number;
  requireCompanyInfoOverThreshold: boolean;
  sequenceResetPeriod: SequenceResetPeriod;
  orderDocPrefix: string;
  inventoryInDocPrefix: string;
  inventoryOutDocPrefix: string;
  returnDocPrefix: string;
  quoteDocPrefix: string;
}

export type EinvoiceProvider = "manual" | "misa" | "viettel" | "vnpt" | "bkav" | "softdreams";
export type EinvoiceStatus = "draft" | "issued" | "cancelled" | "error";

export interface EinvoiceRecord {
  id: string;
  order_id: string;
  order_code: string;
  document_no: string | null;
  provider: EinvoiceProvider;
  status: EinvoiceStatus;
  invoice_series: string;
  invoice_number: string;
  lookup_code: string;
  lookup_url: string;
  external_id: string;
  buyer_company_name: string;
  buyer_tax_code: string;
  buyer_address: string;
  buyer_email: string;
  subtotal_vnd: number;
  vat_rate_pct: VatRateOption | null;
  vat_amount_vnd: number;
  total_vnd: number;
  issued_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string;
  error_message: string;
  created_by_email: string;
  created_at: string;
  updated_at: string;
}


