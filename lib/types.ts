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
  created_at: string;
  updated_at: string;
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
  created_at: string;
  updated_at: string;
}

export interface AdminUser {
  userId: string;
  email: string;
  role: "admin" | "owner";
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
