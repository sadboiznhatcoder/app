"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  FolderTree,
  FileText,
  MessageSquare,
  ShieldCheck,
  Warehouse,
  Users,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Download,
  Printer,
  RefreshCw,
} from "lucide-react";
import type {
  AdminUser,
  Category,
  EinvoiceRecord,
  Order,
  OrderStatus,
  OrderStatusHistory,
  ParentGroup,
  Product,
  ProductSpec,
  StockReturn,
  VatRateOption,
} from "@/lib/types";
import {
  formatDateVi,
  formatProductPrice,
  formatVnd,
  ORDER_STATUS_META,
  slugify,
} from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site-config";
import { ADMIN_ROLE_LABELS, hasPermission } from "@/lib/rbac";
import { Button, DataTable, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";
import { OrderSettingsPanel } from "@/components/admin/OrderSettingsPanel";
import { OrderLifecycleControls } from "@/components/admin/OrderLifecycleControls";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminImageUploader } from "@/components/admin/AdminImageUploader";
import { AdminOverviewPanel } from "@/components/admin/AdminOverviewPanel";
import { AdminReconcileForm } from "@/components/admin/AdminReconcileForm";
import { AdminSecurityPanel } from "@/components/admin/AdminSecurityPanel";
import { AdminInventoryPanel } from "@/components/admin/AdminInventoryPanel";
import { AdminCustomersPanel } from "@/components/admin/AdminCustomersPanel";
import { AdminQuotesPanel } from "@/components/admin/AdminQuotesPanel";
import { AdminPostsPanel } from "@/components/admin/AdminPostsPanel";
import { AdminAccountingSettingsPanel } from "@/components/admin/AdminAccountingSettingsPanel";
import { AdminEinvoiceSection } from "@/components/admin/AdminEinvoiceSection";
import {
  PrintableVoucherModal,
  type PrintableVoucherData,
} from "@/components/admin/PrintableVoucherModal";

type TabKey =
  | "overview"
  | "orders"
  | "products"
  | "inventory"
  | "categories"
  | "customers"
  | "posts"
  | "quotes"
  | "security";
type PageMeta = { page: number; total: number; totalPages: number };
const ADMIN_PAGE_SIZE = 25;
const INITIAL_PAGE_META: PageMeta = { page: 1, total: 0, totalPages: 1 };

interface ProductFormState {
  id?: number;
  name: string;
  slug: string;
  sku: string;
  category: string;
  category_id: string;
  description: string;
  specs: ProductSpec[];
  price_vnd: string;
  is_contact_price: boolean;
  vat_rate_pct: string;
  quantity: string;
  images: string[];
  is_published: boolean;
  is_featured: boolean;
}

const EMPTY_PRODUCT: ProductFormState = {
  name: "",
  slug: "",
  sku: "",
  category: "mua-ban",
  category_id: "",
  description: "",
  specs: [],
  price_vnd: "",
  is_contact_price: false,
  vat_rate_pct: "",
  quantity: "1",
  images: [],
  is_published: true,
  is_featured: false,
};

interface CategoryFormState {
  id?: string;
  name: string;
  slug: string;
  parent_group: ParentGroup;
  description: string;
  sort_order: string;
  is_active: boolean;
}

const EMPTY_CATEGORY: CategoryFormState = {
  name: "",
  slug: "",
  parent_group: "linh-kien",
  description: "",
  sort_order: "0",
  is_active: true,
};

export function AdminDashboardClient({ admin }: { admin: AdminUser }) {
  const router = useRouter();
  const canReadOverview = hasPermission(admin.role, "overview:read");
  const canReadOrders = hasPermission(admin.role, "orders:read");
  const canWriteOrders = hasPermission(admin.role, "orders:write");
  const canReconcileOrders = hasPermission(admin.role, "orders:reconcile");
  const canWriteStockReturns = hasPermission(admin.role, "stock_returns:write");
  const canReadProducts = hasPermission(admin.role, "products:read");
  const canWriteProducts = hasPermission(admin.role, "products:write");
  const canReadCategories = hasPermission(admin.role, "categories:read");
  const canWriteCategories = hasPermission(admin.role, "categories:write");
  const canReadPosts = hasPermission(admin.role, "posts:read");
  const canWritePosts = hasPermission(admin.role, "posts:write");
  const canReadQuotes = hasPermission(admin.role, "quotes:read");
  const canWriteQuotes = hasPermission(admin.role, "quotes:write");
  const canWriteSettings = hasPermission(admin.role, "settings:write");
  const canReadInventory = hasPermission(admin.role, "inventory:read");
  const canWriteInventory = hasPermission(admin.role, "inventory:write");
  const canReadCustomers = hasPermission(admin.role, "customers:read");
  const canWriteCustomers = hasPermission(admin.role, "customers:write");
  const canReadAudit = hasPermission(admin.role, "audit:read");
  const canManageMembers = hasPermission(admin.role, "members:manage");
  const canSeeSecurity = canReadAudit || canManageMembers;

  const initialTab: TabKey = canReadOverview
    ? "overview"
    : canReadOrders
      ? "orders"
      : canReadProducts
        ? "products"
        : canReadInventory
          ? "inventory"
          : canReadCustomers
            ? "customers"
            : canReadQuotes
              ? "quotes"
              : canReadPosts
                ? "posts"
                : canSeeSecurity
                  ? "security"
                  : "overview";

  const [tab, setTab] = useState<TabKey>(initialTab);
  const [loading, setLoading] = useState(false);
  const [savingForm, setSavingForm] = useState<"product" | "category" | null>(null);
  const savingFormRef = useRef(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [ordersMeta, setOrdersMeta] = useState<PageMeta>(INITIAL_PAGE_META);
  const [productsMeta, setProductsMeta] = useState<PageMeta>(INITIAL_PAGE_META);
  const [postsTotal, setPostsTotal] = useState<number | null>(null);
  const [quotesTotal, setQuotesTotal] = useState<number | null>(null);
  const [productSearch, setProductSearch] = useState("");

  // Order detail modal
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
  const [orderSearch, setOrderSearch] = useState("");
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [activeHistory, setActiveHistory] = useState<OrderStatusHistory[]>([]);
  const [activeReturns, setActiveReturns] = useState<StockReturn[]>([]);
  const [activeEinvoices, setActiveEinvoices] = useState<EinvoiceRecord[]>([]);
  const [printVoucher, setPrintVoucher] = useState<PrintableVoucherData | null>(null);

  // Product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT);
  const [specLabel, setSpecLabel] = useState("");
  const [specValue, setSpecValue] = useState("");

  // Category modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(EMPTY_CATEGORY);

  const showNotice = useCallback((type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const buildListUrl = (base: string, page: number, q: string, extra?: Record<string, string>) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(ADMIN_PAGE_SIZE) });
    if (q.trim()) params.set("q", q.trim());
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v) params.set(k, v);
      }
    }
    return `${base}?${params.toString()}`;
  };

  const fetchOrders = useCallback(
    async (page = ordersMeta.page) => {
      if (!canReadOrders) return;
      setLoading(true);
      try {
        const res = await fetch(
          buildListUrl("/api/admin/orders", page, orderSearch, {
            status: orderStatusFilter,
            needsAttention: needsAttentionOnly ? "1" : "",
          })
        );
        if (res.status === 401) {
          router.replace("/admin");
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (data.items) setOrders(data.items);
        if (typeof data.total === "number") {
          setOrdersMeta({
            page: data.page || page,
            total: data.total,
            totalPages: data.totalPages || 1,
          });
        }
        if (data.success === false && data.error) showNotice("err", data.error);
      } catch {
        showNotice("err", "Không thể tải danh sách đơn hàng.");
      } finally {
        setLoading(false);
      }
    },
    [canReadOrders, ordersMeta.page, orderSearch, orderStatusFilter, needsAttentionOnly, router, showNotice]
  );

  const fetchProducts = useCallback(
    async (page = productsMeta.page) => {
      if (!canReadProducts) return;
      setLoading(true);
      try {
        const res = await fetch(buildListUrl("/api/admin/products", page, productSearch));
        if (res.status === 401) {
          router.replace("/admin");
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (data.items) setProducts(data.items);
        if (typeof data.total === "number") {
          setProductsMeta({
            page: data.page || page,
            total: data.total,
            totalPages: data.totalPages || 1,
          });
        }
        if (data.success === false && data.error) showNotice("err", data.error);
      } catch {
        showNotice("err", "Không thể tải danh sách sản phẩm.");
      } finally {
        setLoading(false);
      }
    },
    [canReadProducts, productsMeta.page, productSearch, router, showNotice]
  );

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const fetchJsonSafe = async (enabled: boolean, url: string) => {
        if (!enabled) return { skipped: true as const, status: 200, data: {} as Record<string, unknown> };
        const res = await fetch(url);
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        return { skipped: false as const, status: res.status, data };
      };

      const [oRes, pRes, cRes] = await Promise.all([
        fetchJsonSafe(
          canReadOrders,
          buildListUrl("/api/admin/orders", 1, orderSearch, {
            status: orderStatusFilter,
            needsAttention: needsAttentionOnly ? "1" : "",
          })
        ),
        fetchJsonSafe(canReadProducts, buildListUrl("/api/admin/products", 1, productSearch)),
        fetchJsonSafe(canReadCategories, "/api/admin/categories"),
      ]);

      if ([oRes, pRes, cRes].some((r) => !r.skipped && r.status === 401)) {
        router.replace("/admin");
        return;
      }

      const oData = oRes.data as { items?: Order[]; page?: number; total?: number; totalPages?: number; success?: boolean; error?: string };
      const pData = pRes.data as { items?: Product[]; page?: number; total?: number; totalPages?: number; success?: boolean; error?: string };
      const cData = cRes.data as { items?: Category[]; success?: boolean; error?: string };

      if (oData.items) setOrders(oData.items);
      if (typeof oData.total === "number") {
        setOrdersMeta({ page: oData.page || 1, total: oData.total, totalPages: oData.totalPages || 1 });
      }
      if (pData.items) setProducts(pData.items);
      if (typeof pData.total === "number") {
        setProductsMeta({ page: pData.page || 1, total: pData.total, totalPages: pData.totalPages || 1 });
      }
      if (cData.items) setCategories(cData.items);

      const firstErr = [oData, pData, cData].find((d) => d && d.success === false && d.error);
      if (firstErr?.error) showNotice("err", firstErr.error);
    } catch {
      showNotice("err", "Không thể tải dữ liệu quản trị.");
    } finally {
      setLoading(false);
    }
  }, [
    canReadOrders,
    canReadProducts,
    canReadCategories,
    router,
    orderSearch,
    orderStatusFilter,
    needsAttentionOnly,
    productSearch,
    showNotice,
  ]);

  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      const params = new URLSearchParams(window.location.search);
      const reqTab = params.get("tab") as TabKey | null;
      if (reqTab === "orders" && canReadOrders) setTab("orders");
      else if (reqTab === "products" && canReadProducts) setTab("products");
      else if (reqTab === "inventory" && canReadInventory) setTab("inventory");
      else if (reqTab === "categories" && canReadCategories) setTab("categories");
      else if (reqTab === "customers" && canReadCustomers) setTab("customers");
      else if (reqTab === "posts" && canReadPosts) setTab("posts");
      else if (reqTab === "quotes" && canReadQuotes) setTab("quotes");
      else if (reqTab === "security" && canSeeSecurity) setTab("security");
      if (params.get("denied") === "1") {
        showNotice("err", "Tài khoản của bạn không có quyền mở mục vừa yêu cầu.");
      }
      void fetchAll();
    }
  }, [fetchAll, canReadOrders, canReadProducts, canReadInventory, canReadCategories, canReadCustomers, canReadPosts, canReadQuotes, canSeeSecurity, showNotice]);

  useEffect(() => {
    if (!mountedRef.current || !canReadOrders) return;
    const timer = setTimeout(() => {
      void fetchOrders(1);
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderSearch, orderStatusFilter, needsAttentionOnly]);

  useEffect(() => {
    if (!mountedRef.current || !canReadProducts) return;
    const timer = setTimeout(() => {
      void fetchProducts(1);
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productSearch]);

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin");
    router.refresh();
  };

  const openOrderDetail = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/orders?id=${encodeURIComponent(id)}`);
      const data = (await res.json()) as {
        success?: boolean;
        item?: Order;
        history?: OrderStatusHistory[];
        stockReturns?: StockReturn[];
        einvoices?: EinvoiceRecord[];
        error?: string;
      };
      if (!res.ok || !data.item) {
        showNotice("err", data.error || "Không tải được chi tiết đơn hàng.");
        return;
      }
      setActiveOrder(data.item);
      setActiveHistory(data.history || []);
      setActiveReturns(data.stockReturns || []);
      setActiveEinvoices(data.einvoices || []);
    } catch {
      showNotice("err", "Lỗi tải chi tiết đơn hàng.");
    }
  };

  const openEditProduct = (p: Product) => {
    setProductForm({
      id: p.id,
      name: p.name,
      slug: p.slug || "",
      sku: p.sku || "",
      category: p.category || "mua-ban",
      category_id: p.category_id || "",
      description: p.description || "",
      specs: Array.isArray(p.specs) ? p.specs : [],
      price_vnd: p.price_vnd ? String(p.price_vnd) : "",
      is_contact_price: Boolean(p.is_contact_price),
      vat_rate_pct: typeof p.vat_rate_pct === "number" ? String(p.vat_rate_pct) : "",
      quantity: String(p.quantity ?? 0),
      images: Array.isArray(p.images) ? p.images : [],
      is_published: p.is_published !== false,
      is_featured: Boolean(p.is_featured),
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingFormRef.current) return;
    savingFormRef.current = true;
    setSavingForm("product");
    try {
      const method = productForm.id ? "PATCH" : "POST";
      const payload = {
        ...(productForm.id ? { id: productForm.id } : {}),
        name: productForm.name.trim(),
        slug: productForm.slug.trim() || slugify(productForm.name),
        sku: productForm.sku.trim() || null,
        category: productForm.category,
        category_id: productForm.category_id || null,
        description: productForm.description,
        specs: productForm.specs,
        price_vnd: productForm.is_contact_price ? null : Number.parseInt(productForm.price_vnd, 10) || null,
        is_contact_price: productForm.is_contact_price,
        vat_rate_pct:
          productForm.vat_rate_pct === ""
            ? null
            : (Number(productForm.vat_rate_pct) as VatRateOption),
        quantity: Math.max(0, Number.parseInt(productForm.quantity, 10) || 0),
        images: productForm.images,
        is_published: productForm.is_published,
        is_featured: productForm.is_featured,
      };

      const res = await fetch("/api/admin/products", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.error || "Không lưu được sản phẩm.");
        return;
      }
      showNotice("ok", productForm.id ? "Đã cập nhật sản phẩm." : "Đã thêm sản phẩm mới.");
      setProductModalOpen(false);
      setProductForm(EMPTY_PRODUCT);
      await fetchAll();
    } catch {
      showNotice("err", "Lỗi kết nối khi lưu sản phẩm. Dữ liệu vẫn được giữ nguyên.");
    } finally {
      savingFormRef.current = false;
      setSavingForm(null);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    const res = await fetch(`/api/admin/products?id=${id}`, { method: "DELETE" });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      showNotice("err", data.error || "Không xóa được sản phẩm.");
      return;
    }
    showNotice("ok", "Đã xóa sản phẩm.");
    await fetchAll();
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingFormRef.current) return;
    savingFormRef.current = true;
    setSavingForm("category");
    try {
      const method = categoryForm.id ? "PATCH" : "POST";
      const res = await fetch("/api/admin/categories", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(categoryForm.id ? { id: categoryForm.id } : {}),
          name: categoryForm.name.trim(),
          slug: categoryForm.slug.trim() || slugify(categoryForm.name),
          parent_group: categoryForm.parent_group,
          description: categoryForm.description.trim(),
          sort_order: Number.parseInt(categoryForm.sort_order, 10) || 0,
          is_active: categoryForm.is_active,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.error || "Không lưu được danh mục.");
        return;
      }
      showNotice("ok", "Đã lưu danh mục.");
      setCategoryModalOpen(false);
      setCategoryForm(EMPTY_CATEGORY);
      await fetchAll();
    } catch {
      showNotice("err", "Lỗi kết nối khi lưu danh mục. Dữ liệu vẫn được giữ nguyên.");
    } finally {
      savingFormRef.current = false;
      setSavingForm(null);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await fetch(`/api/admin/categories?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      showNotice("err", data.error || "Không xóa được danh mục.");
      return;
    }
    showNotice("ok", "Đã xóa danh mục.");
    await fetchAll();
  };

  const filteredOrders = orders;
  const needsAttentionCount = orders.filter((o) => o.needs_attention).length;

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    ...(canReadOverview
      ? [{ key: "overview" as const, label: "Tổng quan", icon: <LayoutDashboard size={16} /> }]
      : []),
    ...(canReadOrders
      ? [{ key: "orders" as const, label: `Đơn hàng (${ordersMeta.total})`, icon: <ShoppingBag size={16} /> }]
      : []),
    ...(canReadProducts
      ? [{ key: "products" as const, label: `Sản phẩm (${productsMeta.total})`, icon: <Package size={16} /> }]
      : []),
    ...(canReadInventory
      ? [{ key: "inventory" as const, label: "Kho hàng", icon: <Warehouse size={16} /> }]
      : []),
    ...(canReadCategories
      ? [{ key: "categories" as const, label: `Danh mục (${categories.length})`, icon: <FolderTree size={16} /> }]
      : []),
    ...(canReadCustomers
      ? [{ key: "customers" as const, label: "Khách hàng", icon: <Users size={16} /> }]
      : []),
    ...(canReadPosts
      ? [{ key: "posts" as const, label: postsTotal !== null ? `Bài viết (${postsTotal})` : "Bài viết", icon: <FileText size={16} /> }]
      : []),
    ...(canReadQuotes
      ? [{ key: "quotes" as const, label: quotesTotal !== null ? `Báo giá (${quotesTotal})` : "Báo giá", icon: <MessageSquare size={16} /> }]
      : []),
    ...(canSeeSecurity
      ? [{ key: "security" as const, label: "Phân quyền & Nhật ký", icon: <ShieldCheck size={16} /> }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      {/* Admin top bar */}
      <header className="bg-white border-b border-[#D9DFE6] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-bold text-[#14181D] truncate">{SITE_CONFIG.brandName} · Quản trị</span>
            <span className="hidden md:inline-block px-2 py-0.5 text-[11px] font-semibold bg-[#EFF6FF] text-[#0B4F8A] border border-[#BFDBFE] rounded whitespace-nowrap">
              {ADMIN_ROLE_LABELS[admin.role]}
            </span>
            <span className="hidden sm:inline text-xs text-[#525C69] truncate">{admin.email}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="min-h-[40px] px-3 inline-flex items-center text-xs font-semibold text-[#0B4F8A] hover:underline whitespace-nowrap"
            >
              Xem web
            </Link>
            <Button variant="secondary" onClick={fetchAll} disabled={loading} className="min-h-[40px] px-3 text-xs">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
              <span className="hidden sm:inline">Tải lại</span>
            </Button>
            <Button variant="ghost" onClick={handleLogout} className="min-h-[40px] px-3 text-xs text-[#991B1B]">
              <LogOut size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </Button>
          </div>
        </div>

        {/* Scrollable mobile-friendly tab strip */}
        <nav
          aria-label="Mục quản trị"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-1 overflow-x-auto border-t border-[#ECEFF3]"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`min-h-[44px] px-3.5 inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                tab === t.key
                  ? "border-[#0B4F8A] text-[#0B4F8A]"
                  : "border-transparent text-[#525C69] hover:text-[#14181D]"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {notice && (
          <div
            role={notice.type === "err" ? "alert" : "status"}
            className={`px-4 py-3 rounded-md text-sm border ${
              notice.type === "ok"
                ? "bg-[#F0FDF4] border-[#86EFAC] text-[#166534]"
                : "bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]"
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === "overview" && canReadOverview && (
          <AdminOverviewPanel
            onJumpTab={(nextTab) => setTab(nextTab)}
            onSelectOrder={(orderId) => {
              if (canReadOrders) {
                setTab("orders");
                void openOrderDetail(orderId);
              }
            }}
          />
        )}

        {/* ORDERS */}
        {tab === "orders" && canReadOrders && (
          <div className="space-y-4">
            {canWriteSettings && <OrderSettingsPanel onNotice={showNotice} />}
            <AdminAccountingSettingsPanel
              canEdit={canWriteSettings || canReconcileOrders}
              onNotice={showNotice}
            />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2 flex-1">
                <input
                  type="search"
                  placeholder="Tìm mã đơn, tên, SĐT..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md flex-1 min-w-[200px]"
                />
                <select
                  aria-label="Lọc trạng thái đơn"
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md"
                >
                  <option value="">Tất cả trạng thái</option>
                  {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setNeedsAttentionOnly((v) => !v)}
                  className={`min-h-[44px] px-3 text-xs font-semibold border rounded-md cursor-pointer ${
                    needsAttentionOnly
                      ? "bg-[#FEF2F2] border-[#991B1B] text-[#991B1B]"
                      : "bg-white border-[#B8C2CE] text-[#14181D] hover:bg-[#F1F4F8]"
                  }`}
                >
                  Cần xử lý ({needsAttentionCount})
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(canWriteSettings || canReconcileOrders) && (
                  <a
                    href="/api/admin/accounting-export"
                    className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-sm font-semibold text-[#14181D] rounded-md shrink-0"
                  >
                    <Download size={16} aria-hidden="true" />
                    Bảng kê GTGT (CSV)
                  </a>
                )}
                <a
                  href={`/api/admin/orders/export${orderStatusFilter ? `?status=${encodeURIComponent(orderStatusFilter)}` : ""}`}
                  className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-sm font-semibold text-[#14181D] rounded-md shrink-0"
                >
                  <Download size={16} aria-hidden="true" />
                  Xuất Excel (CSV)
                </a>
              </div>
            </div>

            <DataTable headers={["Mã đơn", "Khách hàng", "SĐT", "Tổng tiền", "Trạng thái", "Ngày đặt", "Thao tác"]}>
              {filteredOrders.map((o) => {
                const meta = ORDER_STATUS_META[o.status];
                return (
                  <tr key={o.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-4 py-3 font-semibold text-[#0B4F8A] tabular-nums">
                      <div>
                        {o.order_code}
                        {o.needs_attention && (
                          <span className="ml-1.5 text-[11px] font-bold text-[#991B1B]">• Cần xử lý</span>
                        )}
                      </div>
                      {o.document_no && (
                        <div className="text-[11px] font-medium text-[#525C69]">{o.document_no}</div>
                      )}
                      {o.einvoice_status === "issued" && o.einvoice_number && (
                        <div className="text-[11px] font-medium text-[#166534]">
                          HĐĐT: {o.einvoice_series ? `${o.einvoice_series}-` : ""}
                          {o.einvoice_number}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">{o.customer_name}</td>
                    <td className="px-4 py-3 tabular-nums">{o.phone}</td>
                    <td className="px-4 py-3 tabular-nums font-semibold">
                      <div>{formatVnd(Number(o.total_vnd ?? o.total_amount ?? 0))}</div>
                      {typeof o.vat_amount_vnd === "number" && (
                        <div className="text-[11px] font-normal text-[#525C69]">
                          VAT ({o.vat_rate_pct ?? 10}%): {formatVnd(o.vat_amount_vnd)}
                        </div>
                      )}
                    </td>
                    <td className={`px-4 py-3 font-semibold ${meta?.textClass}`}>{meta?.label ?? o.status}</td>
                    <td className="px-4 py-3 text-[#525C69] tabular-nums whitespace-nowrap">
                      {formatDateVi(o.created_at, true)}
                    </td>
                    <td className="px-4 py-3">
                      <Button variant="secondary" onClick={() => openOrderDetail(o.id)} className="min-h-[36px] px-3 text-xs">
                        Chi tiết
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#525C69]">
                    Không có đơn hàng phù hợp.
                  </td>
                </tr>
              )}
            </DataTable>
            <AdminPagination
              page={ordersMeta.page}
              totalPages={ordersMeta.totalPages}
              total={ordersMeta.total}
              loading={loading}
              onPageChange={(nextPage) => fetchOrders(nextPage)}
            />
          </div>
        )}

        {/* PRODUCTS */}
        {tab === "products" && canReadProducts && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <h2 className="text-lg font-bold text-[#14181D]">Danh sách sản phẩm</h2>
                <input
                  type="search"
                  placeholder="Tìm tên hoặc SKU sản phẩm..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md flex-1 min-w-[200px] max-w-sm"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/api/admin/export?type=products${productSearch.trim() ? `&q=${encodeURIComponent(productSearch.trim())}` : ""}`}
                  className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-sm font-semibold text-[#14181D] rounded-md"
                >
                  <Download size={16} aria-hidden="true" />
                  Xuất Excel (CSV)
                </a>
                {canWriteProducts && (
                  <Button
                    onClick={() => {
                      setProductForm(EMPTY_PRODUCT);
                      setProductModalOpen(true);
                    }}
                  >
                    <Plus size={16} aria-hidden="true" />
                    Thêm sản phẩm
                  </Button>
                )}
              </div>
            </div>

            <DataTable headers={["Tên sản phẩm", "SKU", "Nhóm", "Giá", "Kho", "Hiển thị", "Thao tác"]}>
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-[#F7F8FA]">
                  <td className="px-4 py-3 font-semibold max-w-[260px] truncate">{p.name}</td>
                  <td className="px-4 py-3 tabular-nums text-[#525C69]">{p.sku || "—"}</td>
                  <td className="px-4 py-3">{p.category === "mua-ban" ? "Máy CNC" : "Linh kiện"}</td>
                  <td className="px-4 py-3 tabular-nums font-semibold text-[#0B4F8A]">
                    <div>{formatProductPrice(p)}</div>
                    {typeof p.vat_rate_pct === "number" && (
                      <div className="text-[11px] font-normal text-[#525C69]">VAT {p.vat_rate_pct}%</div>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{p.quantity}</td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {p.is_published !== false ? "Công khai" : "Đang ẩn"}
                  </td>
                  <td className="px-4 py-3">
                    {canWriteProducts ? (
                      <div className="flex gap-1.5">
                        <Button variant="secondary" onClick={() => openEditProduct(p)} className="min-h-[36px] px-2.5 text-xs">
                          <Pencil size={14} aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="min-h-[36px] px-2.5 text-xs text-[#991B1B]"
                          aria-label={`Xóa ${p.name}`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-[#525C69]">Chỉ xem</span>
                    )}
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#525C69]">
                    Chưa có sản phẩm nào.
                  </td>
                </tr>
              )}
            </DataTable>
            <AdminPagination
              page={productsMeta.page}
              totalPages={productsMeta.totalPages}
              total={productsMeta.total}
              loading={loading}
              onPageChange={(nextPage) => fetchProducts(nextPage)}
            />
          </div>
        )}

        {/* CATEGORIES */}
        {tab === "categories" && canReadCategories && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#14181D]">Danh mục sản phẩm</h2>
              {canWriteCategories && (
                <Button
                  onClick={() => {
                    setCategoryForm(EMPTY_CATEGORY);
                    setCategoryModalOpen(true);
                  }}
                >
                  <Plus size={16} aria-hidden="true" />
                  Thêm danh mục
                </Button>
              )}
            </div>

            <DataTable headers={["Tên danh mục", "Slug", "Nhóm cha", "Thứ tự", "Trạng thái", "Thao tác"]}>
              {categories.map((c) => (
                <tr key={c.id} className="hover:bg-[#F7F8FA]">
                  <td className="px-4 py-3 font-semibold">{c.name}</td>
                  <td className="px-4 py-3 text-[#525C69]">{c.slug}</td>
                  <td className="px-4 py-3">{c.parent_group}</td>
                  <td className="px-4 py-3 tabular-nums">{c.sort_order}</td>
                  <td className="px-4 py-3">{c.is_active ? "Hoạt động" : "Ẩn"}</td>
                  <td className="px-4 py-3">
                    {canWriteCategories ? (
                      <div className="flex gap-1.5">
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setCategoryForm({
                              id: c.id,
                              name: c.name,
                              slug: c.slug,
                              parent_group: c.parent_group,
                              description: c.description || "",
                              sort_order: String(c.sort_order ?? 0),
                              is_active: c.is_active,
                            });
                            setCategoryModalOpen(true);
                          }}
                          className="min-h-[36px] px-2.5 text-xs"
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => handleDeleteCategory(c.id)}
                          className="min-h-[36px] px-2.5 text-xs text-[#991B1B]"
                          aria-label={`Xóa ${c.name}`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-[#525C69]">Chỉ xem</span>
                    )}
                  </td>
                </tr>
              ))}
              {categories.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#525C69]">
                    Chưa có danh mục.
                  </td>
                </tr>
              )}
            </DataTable>
          </div>
        )}

        {/* POSTS */}
        {tab === "posts" && canReadPosts && (
          <AdminPostsPanel
            canWritePosts={canWritePosts}
            onNotice={showNotice}
            onTotalChange={setPostsTotal}
          />
        )}

        {/* QUOTES */}
        {tab === "quotes" && canReadQuotes && (
          <AdminQuotesPanel
            canWriteQuotes={canWriteQuotes}
            onNotice={showNotice}
            onTotalChange={setQuotesTotal}
          />
        )}

        {/* INVENTORY */}
        {tab === "inventory" && canReadInventory && (
          <AdminInventoryPanel canWriteInventory={canWriteInventory} onNotice={showNotice} />
        )}

        {/* CUSTOMERS */}
        {tab === "customers" && canReadCustomers && (
          <AdminCustomersPanel canWriteCustomers={canWriteCustomers} onNotice={showNotice} />
        )}

        {/* SECURITY & AUDIT */}
        {tab === "security" && canSeeSecurity && (
          <AdminSecurityPanel
            currentAdmin={admin}
            canManageMembers={canManageMembers}
            canReadAudit={canReadAudit}
            onNotice={showNotice}
          />
        )}
      </main>

      {/* ORDER DETAIL MODAL */}
      <Modal
        open={Boolean(activeOrder)}
        title={activeOrder ? `Đơn hàng ${activeOrder.order_code}` : ""}
        onClose={() => setActiveOrder(null)}
      >
        {activeOrder && (
          <div className="space-y-5 text-sm">
            <div className="spec-grid grid grid-cols-1 sm:grid-cols-2">
              <div className="spec-cell p-3">
                <div className="text-xs text-[#525C69]">Khách hàng</div>
                <div className="font-semibold">{activeOrder.customer_name}</div>
                <div className="text-xs text-[#525C69] tabular-nums">{activeOrder.phone}</div>
                {activeOrder.document_no && (
                  <div className="text-xs font-semibold text-[#0B4F8A] tabular-nums mt-1">
                    Số chứng từ: {activeOrder.document_no}
                  </div>
                )}
              </div>
              <div className="spec-cell p-3">
                <div className="text-xs text-[#525C69]">Tổng tiền</div>
                <div className="font-bold text-[#0B4F8A] tabular-nums">
                  {formatVnd(Number(activeOrder.total_vnd ?? activeOrder.total_amount ?? 0))}
                </div>
                {typeof activeOrder.subtotal_vnd === "number" &&
                  typeof activeOrder.vat_amount_vnd === "number" && (
                    <div className="text-xs text-[#525C69] tabular-nums">
                      Trước thuế: {formatVnd(activeOrder.subtotal_vnd)} · VAT ({activeOrder.vat_rate_pct ?? 10}%):{" "}
                      {formatVnd(activeOrder.vat_amount_vnd)}
                    </div>
                  )}
                <div className="text-xs text-[#525C69]">CK: {activeOrder.transfer_content}</div>
              </div>
              <div className="spec-cell p-3 sm:col-span-2">
                <div className="text-xs text-[#525C69]">Địa chỉ nhận</div>
                <div>{activeOrder.address}</div>
                {activeOrder.company_name && (
                  <div className="text-xs text-[#525C69] mt-1">
                    Hóa đơn: {activeOrder.company_name} · MST: {activeOrder.tax_code || "—"}
                  </div>
                )}
              </div>
            </div>

            {Array.isArray(activeOrder.items) && activeOrder.items.length > 0 && (
              <div className="space-y-2">
                <div className="font-bold">Sản phẩm</div>
                <ul className="divide-y divide-[#ECEFF3] border border-[#D9DFE6] rounded">
                  {activeOrder.items.map((item, idx) => (
                    <li key={`${item.id}-${idx}`} className="px-3 py-2 flex justify-between gap-2">
                      <span>{item.name} × {item.quantity}</span>
                      <span className="font-semibold tabular-nums">
                        {formatVnd(item.line_total ?? item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPrintVoucher({ kind: "order", data: activeOrder })}
                className="min-h-[38px] px-3 text-xs"
              >
                <Printer size={15} aria-hidden="true" />
                In phiếu
              </Button>
            </div>

            <OrderLifecycleControls
              order={activeOrder}
              stockReturns={activeReturns}
              canWriteOrders={canWriteOrders}
              canWriteStockReturns={canWriteStockReturns}
              onNotice={showNotice}
              onRefresh={async () => {
                await fetchAll();
                await openOrderDetail(activeOrder.id);
              }}
            />

            {canReconcileOrders && (
              <AdminReconcileForm
                order={activeOrder}
                onNotice={showNotice}
                onRefresh={async () => {
                  await fetchAll();
                  await openOrderDetail(activeOrder.id);
                }}
              />
            )}

            <AdminEinvoiceSection
              order={activeOrder}
              records={activeEinvoices}
              canManage={canWriteSettings || canReconcileOrders}
              onNotice={showNotice}
              onRefresh={async () => {
                await fetchAll();
                await openOrderDetail(activeOrder.id);
              }}
            />

            {activeHistory.length > 0 && (
              <div className="space-y-2">
                <div className="font-bold">Lịch sử thay đổi</div>
                <ul className="space-y-1.5 text-xs text-[#525C69]">
                  {activeHistory.map((h) => (
                    <li key={h.id}>
                      <span className="tabular-nums">{formatDateVi(h.created_at, true)}</span> ·{" "}
                      <strong className="text-[#14181D]">{ORDER_STATUS_META[h.new_status as OrderStatus]?.label ?? h.new_status}</strong>
                      {h.changed_by_email ? ` (${h.changed_by_email})` : ""} — {h.note}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* PRODUCT MODAL */}
      <Modal
        open={productModalOpen}
        title={productForm.id ? "Sửa sản phẩm" : "Thêm sản phẩm mới"}
        onClose={() => setProductModalOpen(false)}
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Tên sản phẩm"
              required
              value={productForm.name}
              onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))}
            />
            <Input
              label="Mã SKU"
              value={productForm.sku}
              onChange={(e) => setProductForm((p) => ({ ...p, sku: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Slug URL (tự sinh nếu bỏ trống)"
              value={productForm.slug}
              onChange={(e) => setProductForm((p) => ({ ...p, slug: e.target.value }))}
            />
            <Select
              label="Nhóm hiển thị"
              value={productForm.category}
              onChange={(e) => setProductForm((p) => ({ ...p, category: e.target.value }))}
            >
              <option value="mua-ban">Máy CNC (/mua-ban)</option>
              <option value="linh-kien">Linh kiện (/linh-kien)</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <Input
              label="Giá bán (số nguyên VND)"
              type="number"
              min={0}
              disabled={productForm.is_contact_price}
              value={productForm.price_vnd}
              onChange={(e) => setProductForm((p) => ({ ...p, price_vnd: e.target.value }))}
            />
            <Select
              label="Thuế suất GTGT (VAT)"
              value={productForm.vat_rate_pct}
              onChange={(e) => setProductForm((p) => ({ ...p, vat_rate_pct: e.target.value }))}
            >
              <option value="">Theo mặc định hệ thống</option>
              <option value="10">10%</option>
              <option value="8">8%</option>
              <option value="0">0%</option>
            </Select>
            <Input
              label="Tồn kho"
              type="number"
              min={0}
              value={productForm.quantity}
              onChange={(e) => setProductForm((p) => ({ ...p, quantity: e.target.value }))}
            />
          </div>

          <div className="flex flex-wrap gap-5 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={productForm.is_contact_price}
                onChange={(e) => setProductForm((p) => ({ ...p, is_contact_price: e.target.checked }))}
              />
              Giá liên hệ (không đặt online)
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={productForm.is_published}
                onChange={(e) => setProductForm((p) => ({ ...p, is_published: e.target.checked }))}
              />
              Hiển thị công khai
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={productForm.is_featured}
                onChange={(e) => setProductForm((p) => ({ ...p, is_featured: e.target.checked }))}
              />
              Sản phẩm nổi bật
            </label>
          </div>

          <Textarea
            label="Mô tả chi tiết"
            value={productForm.description}
            onChange={(e) => setProductForm((p) => ({ ...p, description: e.target.value }))}
          />

          {/* Specs editor */}
          <div className="space-y-2 border border-[#D9DFE6] rounded p-3">
            <div className="text-sm font-semibold">Thông số kỹ thuật</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Tên thông số (VD: Công suất)"
                value={specLabel}
                onChange={(e) => setSpecLabel(e.target.value)}
                className="min-h-[40px] px-3 text-sm border border-[#B8C2CE] rounded"
              />
              <input
                type="text"
                placeholder="Giá trị (VD: 1.5 kW)"
                value={specValue}
                onChange={(e) => setSpecValue(e.target.value)}
                className="min-h-[40px] px-3 text-sm border border-[#B8C2CE] rounded"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (!specLabel.trim() || !specValue.trim()) return;
                  setProductForm((p) => ({
                    ...p,
                    specs: [...p.specs, { label: specLabel.trim(), value: specValue.trim() }],
                  }));
                  setSpecLabel("");
                  setSpecValue("");
                }}
                className="min-h-[40px]"
              >
                Thêm dòng
              </Button>
            </div>
            {productForm.specs.length > 0 && (
              <ul className="space-y-1 text-xs pt-1">
                {productForm.specs.map((s, idx) => (
                  <li key={`${s.label}-${idx}`} className="flex items-center justify-between bg-[#F7F8FA] px-2.5 py-1.5 rounded">
                    <span><strong>{s.label}:</strong> {s.value}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm((p) => ({ ...p, specs: p.specs.filter((_, i) => i !== idx) }))
                      }
                      className="text-[#991B1B] cursor-pointer"
                    >
                      Xóa
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Image upload */}
          <AdminImageUploader
            label="Ảnh sản phẩm (tự xoay, xóa EXIF, xuất WebP)"
            maxFiles={12}
            values={productForm.images}
            onUploaded={(url) =>
              setProductForm((prev) =>
                prev.images.includes(url) ? prev : { ...prev, images: [...prev.images, url].slice(0, 12) }
              )
            }
            onRemove={(idx) =>
              setProductForm((p) => ({ ...p, images: p.images.filter((_, i) => i !== idx) }))
            }
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setProductModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={savingForm === "product"} loadingText="Đang lưu...">
              Lưu sản phẩm
            </Button>
          </div>
        </form>
      </Modal>

      {/* CATEGORY MODAL */}
      <Modal
        open={categoryModalOpen}
        title={categoryForm.id ? "Sửa danh mục" : "Thêm danh mục"}
        onClose={() => setCategoryModalOpen(false)}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <Input
            label="Tên danh mục"
            required
            value={categoryForm.name}
            onChange={(e) => setCategoryForm((c) => ({ ...c, name: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Slug"
              value={categoryForm.slug}
              onChange={(e) => setCategoryForm((c) => ({ ...c, slug: e.target.value }))}
            />
            <Select
              label="Nhóm cha"
              value={categoryForm.parent_group}
              onChange={(e) => setCategoryForm((c) => ({ ...c, parent_group: e.target.value as ParentGroup }))}
            >
              <option value="mua-ban">mua-ban</option>
              <option value="linh-kien">linh-kien</option>
              <option value="dich-vu">dich-vu</option>
            </Select>
          </div>
          <Input
            label="Thứ tự sắp xếp"
            type="number"
            value={categoryForm.sort_order}
            onChange={(e) => setCategoryForm((c) => ({ ...c, sort_order: e.target.value }))}
          />
          <Textarea
            label="Mô tả ngắn"
            value={categoryForm.description}
            onChange={(e) => setCategoryForm((c) => ({ ...c, description: e.target.value }))}
          />
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={categoryForm.is_active}
              onChange={(e) => setCategoryForm((c) => ({ ...c, is_active: e.target.checked }))}
            />
            Đang hoạt động
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCategoryModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" loading={savingForm === "category"} loadingText="Đang lưu...">
              Lưu danh mục
            </Button>
          </div>
        </form>
      </Modal>

      <PrintableVoucherModal
        voucher={printVoucher}
        onClose={() => setPrintVoucher(null)}
      />

    </div>
  );
}
