"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import type { QuoteRequest } from "@/lib/types";
import { SERVICE_TYPE_LABELS } from "@/lib/csv-export";
import { formatDateVi, formatVnd, QUOTE_STATUS_META } from "@/lib/format";
import { Button, DataTable } from "@/components/ui/Primitives";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { QuoteDetailModal } from "@/components/admin/QuoteDetailModal";

interface AdminQuotesPanelProps {
  canWriteQuotes: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
  onTotalChange?: (total: number) => void;
}

export function AdminQuotesPanel({ canWriteQuotes, onNotice, onTotalChange }: AdminQuotesPanelProps) {
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadQuotes = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "25",
        });
        if (debouncedQ) params.set("q", debouncedQ);
        if (statusFilter) params.set("status", statusFilter);
        if (serviceFilter) params.set("serviceType", serviceFilter);

        const res = await fetch(`/api/admin/quotes?${params.toString()}`);
        const data = (await res.json()) as {
          success?: boolean;
          items?: QuoteRequest[];
          page?: number;
          total?: number;
          totalPages?: number;
          error?: string;
        };
        if (!res.ok || !data.success) {
          onNotice("err", data.error || "Không tải được danh sách báo giá.");
          return;
        }
        setQuotes(data.items || []);
        const total = data.total || 0;
        setMeta({
          page: data.page || page,
          total,
          totalPages: data.totalPages || 1,
        });
        onTotalChange?.(total);
      } catch {
        onNotice("err", "Lỗi kết nối khi tải danh sách báo giá.");
      } finally {
        setLoading(false);
      }
    },
    [debouncedQ, statusFilter, serviceFilter, onNotice, onTotalChange]
  );

  useEffect(() => {
    void loadQuotes(1);
  }, [loadQuotes]);

  const exportParams = new URLSearchParams({ type: "quotes" });
  if (statusFilter) exportParams.set("status", statusFilter);
  if (serviceFilter) exportParams.set("serviceType", serviceFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 flex-1">
          <input
            type="search"
            placeholder="Tìm mã YC, tên, SĐT, hệ ĐK, mã lỗi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md flex-1 min-w-[200px]"
          />
          <select
            aria-label="Lọc trạng thái báo giá"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md"
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(QUOTE_STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc hạng mục dịch vụ"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md"
          >
            <option value="">Tất cả hạng mục</option>
            {Object.entries(SERVICE_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadQuotes(meta.page)}
            disabled={loading}
            className="min-h-[44px] px-3 text-xs"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            Làm mới
          </Button>
          <a
            href={`/api/admin/export?${exportParams.toString()}`}
            className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 bg-white border border-[#B8C2CE] hover:bg-[#F1F4F8] text-sm font-semibold text-[#14181D] rounded-md"
          >
            <Download size={16} aria-hidden="true" />
            Xuất Excel (CSV)
          </a>
        </div>
      </div>

      <DataTable headers={["Mã YC", "Khách hàng", "Hạng mục / Máy", "Phụ trách / Báo giá", "Trạng thái", "Ngày gửi", "Thao tác"]}>
        {quotes.map((q) => {
          const statusMeta = QUOTE_STATUS_META[q.status];
          return (
            <tr key={q.id} className="hover:bg-[#F7F8FA]">
              <td className="px-4 py-3 font-semibold text-[#0B4F8A] tabular-nums whitespace-nowrap">
                <div>{q.request_code}</div>
                {q.document_no && (
                  <div className="text-[11px] font-normal text-[#525C69]">{q.document_no}</div>
                )}
              </td>
              <td className="px-4 py-3">
                <div className="font-semibold text-[#14181D]">{q.customer_name}</div>
                <div className="text-xs text-[#525C69] tabular-nums">{q.phone}</div>
              </td>
              <td className="px-4 py-3 text-xs">
                <div className="font-semibold text-[#14181D]">
                  {SERVICE_TYPE_LABELS[q.service_type] || q.service_type}
                </div>
                {(q.controller || q.alarm_code) && (
                  <div className="text-[#525C69]">
                    {q.controller || "—"}
                    {q.alarm_code ? ` · ${q.alarm_code}` : ""}
                  </div>
                )}
              </td>
              <td className="px-4 py-3 text-xs">
                <div className="text-[#14181D] truncate max-w-[170px]">
                  {q.assigned_to_email || "Chưa phân công"}
                </div>
                {typeof q.quoted_amount_vnd === "number" && (
                  <div className="font-semibold text-[#175A4E] tabular-nums">
                    {formatVnd(q.quoted_amount_vnd)}
                  </div>
                )}
              </td>
              <td className={`px-4 py-3 text-xs font-semibold ${statusMeta?.textClass}`}>
                {statusMeta?.label ?? q.status}
              </td>
              <td className="px-4 py-3 text-xs text-[#525C69] tabular-nums whitespace-nowrap">
                {formatDateVi(q.created_at, true)}
              </td>
              <td className="px-4 py-3">
                <Button
                  variant="secondary"
                  onClick={() => setActiveQuoteId(q.id)}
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
              Chưa có yêu cầu báo giá / sửa chữa nào phù hợp.
            </td>
          </tr>
        )}
      </DataTable>

      <AdminPagination
        page={meta.page}
        totalPages={meta.totalPages}
        total={meta.total}
        loading={loading}
        onPageChange={(nextPage) => loadQuotes(nextPage)}
      />

      <QuoteDetailModal
        quoteId={activeQuoteId}
        canWriteQuotes={canWriteQuotes}
        onClose={() => setActiveQuoteId(null)}
        onNotice={onNotice}
        onSaved={() => loadQuotes(meta.page)}
      />
    </div>
  );
}
