"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Users } from "lucide-react";
import type { CustomerSummary } from "@/lib/types";
import { CUSTOMER_GROUP_LABELS } from "@/lib/customer-crm";
import { formatDateVi, formatVnd } from "@/lib/format";
import { Button, DataTable } from "@/components/ui/Primitives";
import { AdminPagination } from "@/components/admin/AdminPagination";
import {
  CustomerDetailModal,
  type CustomerOrderItem,
  type CustomerQuoteItem,
} from "@/components/admin/CustomerDetailModal";

interface AdminCustomersPanelProps {
  canWriteCustomers: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
}

export function AdminCustomersPanel({ canWriteCustomers, onNotice }: AdminCustomersPanelProps) {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [dataTruncated, setDataTruncated] = useState(false);

  const [activeCustomer, setActiveCustomer] = useState<CustomerSummary | null>(null);
  const [activeOrders, setActiveOrders] = useState<CustomerOrderItem[]>([]);
  const [activeQuotes, setActiveQuotes] = useState<CustomerQuoteItem[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadCustomers = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: "25" });
        if (debouncedQ) params.set("q", debouncedQ);
        if (groupFilter) params.set("group", groupFilter);
        const res = await fetch(`/api/admin/customers?${params.toString()}`);
        const data = (await res.json()) as {
          success?: boolean;
          items?: CustomerSummary[];
          page?: number;
          total?: number;
          totalPages?: number;
          migrationMissing?: boolean;
          dataTruncated?: boolean;
          error?: string;
        };
        if (!res.ok || !data.success) {
          onNotice("err", data.error || "Không tải được danh bạ khách hàng.");
          return;
        }
        setCustomers(data.items || []);
        setMigrationMissing(Boolean(data.migrationMissing));
        setDataTruncated(Boolean(data.dataTruncated));
        setMeta({
          page: data.page || page,
          total: data.total || 0,
          totalPages: data.totalPages || 1,
        });
      } catch {
        onNotice("err", "Lỗi kết nối khi tải danh bạ khách hàng.");
      } finally {
        setLoading(false);
      }
    },
    [debouncedQ, groupFilter, onNotice]
  );

  useEffect(() => {
    void loadCustomers(1);
  }, [loadCustomers]);

  const openDetail = async (phone: string) => {
    try {
      const res = await fetch(`/api/admin/customers?phone=${encodeURIComponent(phone)}`);
      const data = (await res.json()) as {
        success?: boolean;
        customer?: CustomerSummary;
        orders?: CustomerOrderItem[];
        quotes?: CustomerQuoteItem[];
        error?: string;
      };
      if (!res.ok || !data.customer) {
        onNotice("err", data.error || "Không tải được hồ sơ khách hàng.");
        return;
      }
      setActiveCustomer(data.customer);
      setActiveOrders(data.orders || []);
      setActiveQuotes(data.quotes || []);
    } catch {
      onNotice("err", "Lỗi kết nối khi mở hồ sơ khách hàng.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#14181D] flex items-center gap-2">
            <Users size={18} className="text-[#0B4F8A]" aria-hidden="true" />
            Danh bạ khách hàng ({meta.total})
          </h2>
          <p className="text-xs text-[#525C69]">
            Tổng hợp tự động theo SĐT chuẩn hóa từ đơn hàng, báo giá sửa chữa và ghi chú CRM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            placeholder="Tìm SĐT, tên, công ty, MST..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[40px] px-3 text-xs bg-white border border-[#B8C2CE] rounded-md min-w-[200px]"
          />
          <select
            aria-label="Lọc nhóm khách hàng"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="min-h-[40px] px-2.5 text-xs bg-white border border-[#B8C2CE] rounded-md"
          >
            <option value="">Tất cả nhóm khách</option>
            {Object.entries(CUSTOMER_GROUP_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <Button
            variant="secondary"
            onClick={() => void loadCustomers(meta.page)}
            loading={loading}
            className="min-h-[40px] px-3 text-xs"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Tải lại
          </Button>
          <a
            href={`/api/admin/export?type=customers${groupFilter ? `&group=${encodeURIComponent(groupFilter)}` : ""}${debouncedQ ? `&q=${encodeURIComponent(debouncedQ)}` : ""}`}
            className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-xs font-semibold text-[#14181D] rounded-md"
          >
            <Download size={14} aria-hidden="true" />
            Xuất Excel (CSV)
          </a>
        </div>
      </div>

      {migrationMissing && (
        <div className="bg-[#FFFBEB] border border-[#FCD34D] text-[#8A5A00] text-xs px-4 py-3 rounded-md">
          Bảng <code>customers</code> chưa có trên DB (đang gộp tạm từ đơn hàng & báo giá). Chạy{" "}
          <code>011_inventory_ledger_and_customers.sql</code> để lưu phân nhóm & ghi chú CRM.
        </div>
      )}

      {dataTruncated && (
        <div className="bg-[#F7F8FA] border border-[#D9DFE6] text-[#525C69] text-xs px-4 py-2.5 rounded-md">
          Đang tổng hợp từ tối đa 2.000 đơn hàng và 2.000 yêu cầu báo giá gần nhất.
        </div>
      )}

      <DataTable headers={["Khách hàng", "SĐT", "Nhóm / Công ty", "Đơn", "Báo giá", "Đã thanh toán", "Thao tác"]}>
        {customers.map((c) => (
          <tr key={c.phone} className="hover:bg-[#F7F8FA]">
            <td className="px-4 py-3">
              <div className="font-semibold text-[#14181D]">{c.customer_name || "Chưa đặt tên"}</div>
              {c.last_activity_at && (
                <div className="text-[11px] text-[#525C69] tabular-nums">
                  Gần nhất: {formatDateVi(c.last_activity_at)}
                </div>
              )}
            </td>
            <td className="px-4 py-3 tabular-nums font-medium">{c.phone}</td>
            <td className="px-4 py-3 text-xs">
              <span className="inline-block px-2 py-0.5 rounded bg-[#F1F4F8] text-[#14181D] font-semibold">
                {CUSTOMER_GROUP_LABELS[c.customer_group] || c.customer_group}
              </span>
              {c.company_name && <div className="text-[#525C69] mt-0.5 truncate max-w-[200px]">{c.company_name}</div>}
            </td>
            <td className="px-4 py-3 tabular-nums">{c.orders_count}</td>
            <td className="px-4 py-3 tabular-nums">{c.quotes_count}</td>
            <td className="px-4 py-3 tabular-nums font-semibold text-[#166534]">
              {formatVnd(c.total_spent_vnd)}
            </td>
            <td className="px-4 py-3">
              <Button variant="secondary" onClick={() => void openDetail(c.phone)} className="min-h-[36px] px-3 text-xs">
                Hồ sơ
              </Button>
            </td>
          </tr>
        ))}
        {customers.length === 0 && (
          <tr>
            <td colSpan={7} className="px-4 py-6 text-center text-[#525C69]">
              {loading ? "Đang tải..." : "Chưa có dữ liệu khách hàng phù hợp."}
            </td>
          </tr>
        )}
      </DataTable>

      <AdminPagination
        page={meta.page}
        totalPages={meta.totalPages}
        total={meta.total}
        loading={loading}
        onPageChange={(nextPage) => void loadCustomers(nextPage)}
      />

      <CustomerDetailModal
        customer={activeCustomer}
        orders={activeOrders}
        quotes={activeQuotes}
        canWriteCustomers={canWriteCustomers}
        onClose={() => setActiveCustomer(null)}
        onNotice={onNotice}
        onSaved={() => loadCustomers(meta.page)}
      />
    </div>
  );
}
