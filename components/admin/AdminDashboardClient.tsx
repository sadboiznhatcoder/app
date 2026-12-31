"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  FolderTree,
  FileText,
  MessageSquare,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  RefreshCw,
} from "lucide-react";
import type {
  AdminUser,
  Category,
  Order,
  OrderStatus,
  OrderStatusHistory,
  ParentGroup,
  Post,
  Product,
  ProductSpec,
  QuoteRequest,
  QuoteStatus,
} from "@/lib/types";
import {
  formatDateVi,
  formatProductPrice,
  formatVnd,
  ORDER_STATUS_META,
  QUOTE_STATUS_META,
  slugify,
} from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site-config";
import { isSafeUrl } from "@/lib/sanitize";
import { Button, DataTable, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";

type TabKey = "overview" | "orders" | "products" | "categories" | "posts" | "quotes";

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
  quantity: "1",
  images: [],
  is_published: true,
  is_featured: false,
};

interface PostFormState {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  meta_description: string;
  category: string;
  image: string;
  content: string;
  is_published: boolean;
}

const EMPTY_POST: PostFormState = {
  title: "",
  slug: "",
  excerpt: "",
  meta_description: "",
  category: "kien-thuc",
  image: "",
  content: "",
  is_published: true,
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
  const [tab, setTab] = useState<TabKey>("overview");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);

  // Order detail modal
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [activeHistory, setActiveHistory] = useState<OrderStatusHistory[]>([]);
  const [nextOrderStatus, setNextOrderStatus] = useState<OrderStatus>("pending");
  const [statusNote, setStatusNote] = useState("");

  // Product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT);
  const [specLabel, setSpecLabel] = useState("");
  const [specValue, setSpecValue] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Category modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(EMPTY_CATEGORY);

  // Post modal
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [postForm, setPostForm] = useState<PostFormState>(EMPTY_POST);

  // Quote modal
  const [activeQuote, setActiveQuote] = useState<QuoteRequest | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<QuoteStatus>("new");
  const [quoteAdminNote, setQuoteAdminNote] = useState("");

  const showNotice = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, pRes, cRes, postRes, qRes] = await Promise.all([
        fetch("/api/admin/orders"),
        fetch("/api/admin/products"),
        fetch("/api/admin/categories"),
        fetch("/api/admin/posts"),
        fetch("/api/admin/quotes"),
      ]);

      if (oRes.status === 401 || oRes.status === 403) {
        router.replace("/admin");
        return;
      }

      const [oData, pData, cData, postData, qData] = await Promise.all([
        oRes.json().catch(() => ({})),
        pRes.json().catch(() => ({})),
        cRes.json().catch(() => ({})),
        postRes.json().catch(() => ({})),
        qRes.json().catch(() => ({})),
      ]);

      if (oData.items) setOrders(oData.items);
      if (pData.items) setProducts(pData.items);
      if (cData.items) setCategories(cData.items);
      if (postData.items) setPosts(postData.items);
      if (qData.items) setQuotes(qData.items);

      const firstErr = [oData, pData, cData, postData, qData].find((d) => d && d.success === false && d.error);
      if (firstErr) showNotice("err", firstErr.error);
    } catch {
      showNotice("err", "Không thể tải dữ liệu quản trị.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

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
        error?: string;
      };
      if (!res.ok || !data.item) {
        showNotice("err", data.error || "Không tải được chi tiết đơn hàng.");
        return;
      }
      setActiveOrder(data.item);
      setActiveHistory(data.history || []);
      setNextOrderStatus(data.item.status);
      setStatusNote("");
    } catch {
      showNotice("err", "Lỗi tải chi tiết đơn hàng.");
    }
  };

  const handleUpdateOrderStatus = async () => {
    if (!activeOrder) return;
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: activeOrder.id,
          newStatus: nextOrderStatus,
          note: statusNote.trim(),
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        showNotice("err", data.error || "Không cập nhật được trạng thái.");
        return;
      }
      showNotice("ok", `Đã cập nhật đơn ${activeOrder.order_code}.`);
      await fetchAll();
      await openOrderDetail(activeOrder.id);
    } catch {
      showNotice("err", "Lỗi cập nhật trạng thái đơn hàng.");
    }
  };

  const handleUploadImage = async (file: File, target: "product" | "post") => {
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = (await res.json()) as { success?: boolean; url?: string; error?: string };
      if (!res.ok || !data.url) {
        showNotice("err", data.error || "Không tải ảnh lên được.");
        return;
      }
      if (target === "product") {
        setProductForm((prev) => ({ ...prev, images: [...prev.images, data.url!] }));
      } else {
        setPostForm((prev) => ({ ...prev, image: data.url! }));
      }
      showNotice("ok", "Đã tải ảnh lên kho lưu trữ.");
    } catch {
      showNotice("err", "Lỗi kết nối khi tải ảnh.");
    } finally {
      setUploadingImage(false);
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
      quantity: String(p.quantity ?? 0),
      images: Array.isArray(p.images) ? p.images : [],
      is_published: p.is_published !== false,
      is_featured: Boolean(p.is_featured),
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = postForm.id ? "PATCH" : "POST";
    const res = await fetch("/api/admin/posts", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(postForm.id ? { id: postForm.id } : {}),
        title: postForm.title.trim(),
        slug: postForm.slug.trim() || slugify(postForm.title),
        excerpt: postForm.excerpt.trim(),
        meta_description: postForm.meta_description.trim(),
        category: postForm.category,
        image: postForm.image.trim(),
        content: postForm.content,
        is_published: postForm.is_published,
      }),
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      showNotice("err", data.error || "Không lưu được bài viết.");
      return;
    }
    showNotice("ok", "Đã lưu bài viết.");
    setPostModalOpen(false);
    setPostForm(EMPTY_POST);
    await fetchAll();
  };

  const handleDeletePost = async (id: string) => {
    const res = await fetch(`/api/admin/posts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      showNotice("err", data.error || "Không xóa được bài viết.");
      return;
    }
    showNotice("ok", "Đã xóa bài viết.");
    await fetchAll();
  };

  const handleSaveQuote = async () => {
    if (!activeQuote) return;
    const res = await fetch("/api/admin/quotes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: activeQuote.id,
        status: quoteStatus,
        admin_note: quoteAdminNote.trim(),
      }),
    });
    const data = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !data.success) {
      showNotice("err", data.error || "Không cập nhật được yêu cầu báo giá.");
      return;
    }
    showNotice("ok", `Đã cập nhật yêu cầu ${activeQuote.request_code}.`);
    setActiveQuote(null);
    await fetchAll();
  };

  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter && o.status !== orderStatusFilter) return false;
    if (!orderSearch.trim()) return true;
    const q = orderSearch.trim().toLowerCase();
    return (
      String(o.order_code || "").toLowerCase().includes(q) ||
      String(o.customer_name || "").toLowerCase().includes(q) ||
      String(o.phone || "").includes(q)
    );
  });

  const pendingOrdersCount = orders.filter((o) => o.status === "pending").length;
  const newQuotesCount = quotes.filter((q) => q.status === "new").length;
  const totalPaidVnd = orders
    .filter((o) => o.status === "paid" || o.status === "shipped" || o.status === "completed")
    .reduce((sum, o) => sum + Number(o.total_vnd ?? o.total_amount ?? 0), 0);

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: "overview", label: "Tổng quan", icon: <LayoutDashboard size={16} /> },
    { key: "orders", label: `Đơn hàng (${orders.length})`, icon: <ShoppingBag size={16} /> },
    { key: "products", label: `Sản phẩm (${products.length})`, icon: <Package size={16} /> },
    { key: "categories", label: `Danh mục (${categories.length})`, icon: <FolderTree size={16} /> },
    { key: "posts", label: `Bài viết (${posts.length})`, icon: <FileText size={16} /> },
    { key: "quotes", label: `Báo giá (${quotes.length})`, icon: <MessageSquare size={16} /> },
  ];

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      {/* Admin top bar */}
      <header className="bg-white border-b border-[#D9DFE6] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-bold text-[#14181D] truncate">{SITE_CONFIG.brandName} · Quản trị</span>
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
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="spec-grid grid grid-cols-2 lg:grid-cols-4">
              <div className="spec-cell p-5">
                <div className="text-xs text-[#525C69]">Đơn chờ thanh toán</div>
                <div className="text-2xl font-bold text-[#8A5A00] tabular-nums mt-1">{pendingOrdersCount}</div>
              </div>
              <div className="spec-cell p-5">
                <div className="text-xs text-[#525C69]">Doanh thu đã xác nhận</div>
                <div className="text-2xl font-bold text-[#0B4F8A] tabular-nums mt-1">{formatVnd(totalPaidVnd)}</div>
              </div>
              <div className="spec-cell p-5">
                <div className="text-xs text-[#525C69]">Sản phẩm</div>
                <div className="text-2xl font-bold text-[#14181D] tabular-nums mt-1">{products.length}</div>
              </div>
              <div className="spec-cell p-5">
                <div className="text-xs text-[#525C69]">Yêu cầu báo giá mới</div>
                <div className="text-2xl font-bold text-[#0B4F8A] tabular-nums mt-1">{newQuotesCount}</div>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-lg font-bold text-[#14181D]">Đơn hàng gần đây</h2>
              <DataTable headers={["Mã đơn", "Khách hàng", "Tổng tiền", "Trạng thái", "Ngày đặt"]}>
                {orders.slice(0, 8).map((o) => {
                  const meta = ORDER_STATUS_META[o.status];
                  return (
                    <tr
                      key={o.id}
                      onClick={() => {
                        setTab("orders");
                        openOrderDetail(o.id);
                      }}
                      className="hover:bg-[#F7F8FA] cursor-pointer"
                    >
                      <td className="px-4 py-3 font-semibold text-[#0B4F8A] tabular-nums">{o.order_code}</td>
                      <td className="px-4 py-3">{o.customer_name}</td>
                      <td className="px-4 py-3 tabular-nums font-semibold">
                        {formatVnd(Number(o.total_vnd ?? o.total_amount ?? 0))}
                      </td>
                      <td className={`px-4 py-3 font-semibold ${meta?.textClass}`}>{meta?.label ?? o.status}</td>
                      <td className="px-4 py-3 text-[#525C69] tabular-nums">{formatDateVi(o.created_at, true)}</td>
                    </tr>
                  );
                })}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#525C69]">
                      Chưa có đơn hàng nào.
                    </td>
                  </tr>
                )}
              </DataTable>
            </div>
          </div>
        )}

        {/* ORDERS */}
        {tab === "orders" && (
          <div className="space-y-4">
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
              </div>
              <a
                href="/api/admin/orders/export"
                className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-sm font-semibold text-[#14181D] rounded-md shrink-0"
              >
                <Download size={16} aria-hidden="true" />
                Xuất CSV
              </a>
            </div>

            <DataTable headers={["Mã đơn", "Khách hàng", "SĐT", "Tổng tiền", "Trạng thái", "Ngày đặt", "Thao tác"]}>
              {filteredOrders.map((o) => {
                const meta = ORDER_STATUS_META[o.status];
                return (
                  <tr key={o.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-4 py-3 font-semibold text-[#0B4F8A] tabular-nums">{o.order_code}</td>
                    <td className="px-4 py-3">{o.customer_name}</td>
                    <td className="px-4 py-3 tabular-nums">{o.phone}</td>
                    <td className="px-4 py-3 tabular-nums font-semibold">
                      {formatVnd(Number(o.total_vnd ?? o.total_amount ?? 0))}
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
          </div>
        )}

        {/* PRODUCTS */}
        {tab === "products" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#14181D]">Danh sách sản phẩm</h2>
              <Button
                onClick={() => {
                  setProductForm(EMPTY_PRODUCT);
                  setProductModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                Thêm sản phẩm
              </Button>
            </div>

            <DataTable headers={["Tên sản phẩm", "SKU", "Nhóm", "Giá", "Kho", "Hiển thị", "Thao tác"]}>
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-[#F7F8FA]">
                  <td className="px-4 py-3 font-semibold max-w-[260px] truncate">{p.name}</td>
                  <td className="px-4 py-3 tabular-nums text-[#525C69]">{p.sku || "—"}</td>
                  <td className="px-4 py-3">{p.category === "mua-ban" ? "Máy CNC" : "Linh kiện"}</td>
                  <td className="px-4 py-3 tabular-nums font-semibold text-[#0B4F8A]">{formatProductPrice(p)}</td>
                  <td className="px-4 py-3 tabular-nums">{p.quantity}</td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {p.is_published !== false ? "Công khai" : "Đang ẩn"}
                  </td>
                  <td className="px-4 py-3">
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
          </div>
        )}

        {/* CATEGORIES */}
        {tab === "categories" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#14181D]">Danh mục sản phẩm</h2>
              <Button
                onClick={() => {
                  setCategoryForm(EMPTY_CATEGORY);
                  setCategoryModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                Thêm danh mục
              </Button>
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
        {tab === "posts" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#14181D]">Bài viết kiến thức & SEO</h2>
              <Button
                onClick={() => {
                  setPostForm(EMPTY_POST);
                  setPostModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                Thêm bài viết
              </Button>
            </div>

            <DataTable headers={["Tiêu đề", "Slug", "Trạng thái", "Ngày tạo", "Thao tác"]}>
              {posts.map((post) => (
                <tr key={post.id} className="hover:bg-[#F7F8FA]">
                  <td className="px-4 py-3 font-semibold max-w-[300px] truncate">{post.title}</td>
                  <td className="px-4 py-3 text-[#525C69] max-w-[200px] truncate">{post.slug || "—"}</td>
                  <td className="px-4 py-3 text-xs font-semibold">
                    {post.is_published !== false ? "Công khai" : "Nháp"}
                  </td>
                  <td className="px-4 py-3 text-[#525C69] tabular-nums">{formatDateVi(post.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5">
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setPostForm({
                            id: post.id,
                            title: post.title,
                            slug: post.slug || "",
                            excerpt: post.excerpt || "",
                            meta_description: post.meta_description || "",
                            category: post.category || "kien-thuc",
                            image: post.image || "",
                            content: post.content || "",
                            is_published: post.is_published !== false,
                          });
                          setPostModalOpen(true);
                        }}
                        className="min-h-[36px] px-2.5 text-xs"
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => handleDeletePost(post.id)}
                        className="min-h-[36px] px-2.5 text-xs text-[#991B1B]"
                        aria-label={`Xóa ${post.title}`}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {posts.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#525C69]">
                    Chưa có bài viết.
                  </td>
                </tr>
              )}
            </DataTable>
          </div>
        )}

        {/* QUOTES */}
        {tab === "quotes" && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#14181D]">Yêu cầu báo giá & sửa chữa</h2>
            <DataTable headers={["Mã YC", "Khách hàng", "SĐT", "Hạng mục", "Trạng thái", "Ngày gửi", "Thao tác"]}>
              {quotes.map((q) => {
                const meta = QUOTE_STATUS_META[q.status];
                return (
                  <tr key={q.id} className="hover:bg-[#F7F8FA]">
                    <td className="px-4 py-3 font-semibold text-[#0B4F8A] tabular-nums">{q.request_code}</td>
                    <td className="px-4 py-3">{q.customer_name}</td>
                    <td className="px-4 py-3 tabular-nums">{q.phone}</td>
                    <td className="px-4 py-3">{q.service_type}</td>
                    <td className={`px-4 py-3 font-semibold ${meta?.textClass}`}>{meta?.label ?? q.status}</td>
                    <td className="px-4 py-3 text-[#525C69] tabular-nums">{formatDateVi(q.created_at, true)}</td>
                    <td className="px-4 py-3">
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setActiveQuote(q);
                          setQuoteStatus(q.status);
                          setQuoteAdminNote(q.admin_note || "");
                        }}
                        className="min-h-[36px] px-3 text-xs"
                      >
                        Xem / Xử lý
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {quotes.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#525C69]">
                    Chưa có yêu cầu báo giá nào.
                  </td>
                </tr>
              )}
            </DataTable>
          </div>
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
              </div>
              <div className="spec-cell p-3">
                <div className="text-xs text-[#525C69]">Tổng tiền</div>
                <div className="font-bold text-[#0B4F8A] tabular-nums">
                  {formatVnd(Number(activeOrder.total_vnd ?? activeOrder.total_amount ?? 0))}
                </div>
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

            <div className="bg-[#F7F8FA] border border-[#D9DFE6] rounded p-4 space-y-3">
              <div className="font-bold">Cập nhật trạng thái</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Trạng thái mới"
                  value={nextOrderStatus}
                  onChange={(e) => setNextOrderStatus(e.target.value as OrderStatus)}
                >
                  {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </Select>
                <Input
                  label="Ghi chú thay đổi"
                  placeholder="VD: Đã nhận CK MB Bank..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
              </div>
              <Button onClick={handleUpdateOrderStatus}>Lưu trạng thái</Button>
            </div>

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <Input
              label="Giá bán (số nguyên VND)"
              type="number"
              min={0}
              disabled={productForm.is_contact_price}
              value={productForm.price_vnd}
              onChange={(e) => setProductForm((p) => ({ ...p, price_vnd: e.target.value }))}
            />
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
          <div className="space-y-2 border border-[#D9DFE6] rounded p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Ảnh sản phẩm (JPG/PNG/WebP/AVIF, ≤ 5MB)</span>
              <label className="min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold bg-white border border-[#B8C2CE] rounded cursor-pointer hover:bg-[#F1F4F8]">
                <Upload size={14} aria-hidden="true" />
                {uploadingImage ? "Đang tải..." : "Tải ảnh lên"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="sr-only"
                  disabled={uploadingImage}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadImage(file, "product");
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {productForm.images.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {productForm.images.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative border border-[#D9DFE6] rounded p-1 text-xs flex items-center gap-2 bg-[#F7F8FA]">
                    <span className="max-w-[160px] truncate">{url}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm((p) => ({ ...p, images: p.images.filter((_, i) => i !== idx) }))
                      }
                      className="text-[#991B1B] font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setProductModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit">Lưu sản phẩm</Button>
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
            <Button type="submit">Lưu danh mục</Button>
          </div>
        </form>
      </Modal>

      {/* POST MODAL */}
      <Modal
        open={postModalOpen}
        title={postForm.id ? "Sửa bài viết" : "Thêm bài viết"}
        onClose={() => setPostModalOpen(false)}
      >
        <form onSubmit={handleSavePost} className="space-y-4">
          <Input
            label="Tiêu đề"
            required
            value={postForm.title}
            onChange={(e) => setPostForm((p) => ({ ...p, title: e.target.value }))}
          />
          <Input
            label="Slug URL (tự sinh nếu bỏ trống)"
            value={postForm.slug}
            onChange={(e) => setPostForm((p) => ({ ...p, slug: e.target.value }))}
          />
          <Input
            label="Mô tả SEO (meta description, ≤ 160 ký tự)"
            maxLength={160}
            value={postForm.meta_description}
            onChange={(e) => setPostForm((p) => ({ ...p, meta_description: e.target.value }))}
          />
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="post-image-url" className="text-sm font-semibold">Ảnh đại diện</label>
              <label className="text-xs font-semibold text-[#0B4F8A] hover:underline cursor-pointer">
                {uploadingImage ? "Đang tải..." : "Tải ảnh lên"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="sr-only"
                  disabled={uploadingImage}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadImage(file, "post");
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <input
              id="post-image-url"
              type="text"
              placeholder="https://..."
              value={postForm.image}
              onChange={(e) => setPostForm((p) => ({ ...p, image: e.target.value }))}
              className="w-full min-h-[44px] px-3 text-sm border border-[#B8C2CE] rounded-md"
            />
          </div>

          <Textarea
            label="Nội dung (văn bản hoặc HTML — tự động lọc XSS khi lưu)"
            rows={8}
            required
            value={postForm.content}
            onChange={(e) => setPostForm((p) => ({ ...p, content: e.target.value }))}
          />

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={postForm.is_published}
              onChange={(e) => setPostForm((p) => ({ ...p, is_published: e.target.checked }))}
            />
            Xuất bản công khai
          </label>

          {/* Simple SEO Preview */}
          <div className="bg-[#F7F8FA] border border-[#D9DFE6] rounded p-3 space-y-1">
            <div className="text-[11px] font-semibold text-[#525C69]">Xem trước tìm kiếm Google</div>
            <div className="text-sm font-semibold text-[#0B4F8A] truncate">
              {postForm.title || "Tiêu đề bài viết"}
            </div>
            <div className="text-xs text-[#166534] truncate">
              {SITE_CONFIG.siteUrl}/kien-thuc/{postForm.slug || slugify(postForm.title || "bai-viet")}
            </div>
            <div className="text-xs text-[#525C69] line-clamp-2">
              {postForm.meta_description || postForm.excerpt || "Mô tả ngắn của bài viết sẽ hiển thị ở đây."}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPostModalOpen(false)}>
              Hủy
            </Button>
            <Button type="submit">Lưu bài viết</Button>
          </div>
        </form>
      </Modal>

      {/* QUOTE MODAL */}
      <Modal
        open={Boolean(activeQuote)}
        title={activeQuote ? `Yêu cầu báo giá ${activeQuote.request_code}` : ""}
        onClose={() => setActiveQuote(null)}
      >
        {activeQuote && (
          <div className="space-y-4 text-sm">
            <div className="spec-grid grid grid-cols-1 sm:grid-cols-2">
              <div className="spec-cell p-3">
                <div className="text-xs text-[#525C69]">Khách hàng</div>
                <div className="font-semibold">{activeQuote.customer_name}</div>
                <div className="text-xs text-[#525C69] tabular-nums">{activeQuote.phone}</div>
              </div>
              <div className="spec-cell p-3">
                <div className="text-xs text-[#525C69]">Hạng mục / Máy</div>
                <div className="font-semibold">{activeQuote.service_type}</div>
                <div className="text-xs text-[#525C69]">{activeQuote.machine_type || "—"}</div>
              </div>
              <div className="spec-cell p-3">
                <div className="text-xs text-[#525C69]">Khu vực</div>
                <div className="font-semibold">{activeQuote.area || "—"}</div>
              </div>
              <div className="spec-cell p-3">
                <div className="text-xs text-[#525C69]">Hệ điều khiển / Mã lỗi</div>
                <div className="font-semibold">
                  {activeQuote.controller || "—"}
                  {activeQuote.alarm_code ? ` · ${activeQuote.alarm_code}` : ""}
                </div>
              </div>
              <div className="spec-cell p-3 sm:col-span-2">
                <div className="text-xs text-[#525C69]">Nội dung khách gửi</div>
                <div className="whitespace-pre-line mt-1">{activeQuote.message}</div>
              </div>
              {Array.isArray(activeQuote.images) && activeQuote.images.some((u) => isSafeUrl(u)) && (
                <div className="spec-cell p-3 sm:col-span-2">
                  <div className="text-xs text-[#525C69] mb-2">Ảnh lỗi khách gửi</div>
                  <div className="flex flex-wrap gap-2">
                    {activeQuote.images.filter((u) => isSafeUrl(u)).map((imgUrl, idx) => (
                      <a
                        key={`${imgUrl}-${idx}`}
                        href={imgUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block border border-[#D9DFE6] rounded overflow-hidden hover:border-[#0B4F8A]"
                      >
                        <Image
                          src={imgUrl}
                          alt={`Ảnh lỗi ${idx + 1} - ${activeQuote.request_code}`}
                          width={80}
                          height={80}
                          unoptimized
                          className="w-20 h-20 object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <Select
              label="Trạng thái xử lý"
              value={quoteStatus}
              onChange={(e) => setQuoteStatus(e.target.value as QuoteStatus)}
            >
              {Object.entries(QUOTE_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </Select>
            <Textarea
              label="Ghi chú nội bộ"
              value={quoteAdminNote}
              onChange={(e) => setQuoteAdminNote(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setActiveQuote(null)}>
                Đóng
              </Button>
              <Button onClick={handleSaveQuote}>Cập nhật</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
