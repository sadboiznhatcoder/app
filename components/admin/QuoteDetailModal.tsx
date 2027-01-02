"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Printer } from "lucide-react";
import type { QuoteRequest, QuoteStaffAssignee, QuoteStatus, QuoteStatusHistory } from "@/lib/types";
import { ADMIN_ROLE_LABELS } from "@/lib/rbac";
import { SERVICE_TYPE_LABELS } from "@/lib/csv-export";
import { formatDateVi, formatVnd, QUOTE_STATUS_META } from "@/lib/format";
import { isSafeUrl } from "@/lib/sanitize";
import { Button, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";
import { PrintableVoucherModal } from "@/components/admin/PrintableVoucherModal";

interface QuoteDetailModalProps {
  quoteId: string | null;
  canWriteQuotes: boolean;
  onClose: () => void;
  onNotice: (type: "ok" | "err", text: string) => void;
  onSaved: () => Promise<void>;
}

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function QuoteDetailModal({
  quoteId,
  canWriteQuotes,
  onClose,
  onNotice,
  onSaved,
}: QuoteDetailModalProps) {
  const [loading, setLoading] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [quote, setQuote] = useState<QuoteRequest | null>(null);
  const [history, setHistory] = useState<QuoteStatusHistory[]>([]);
  const [staff, setStaff] = useState<QuoteStaffAssignee[]>([]);

  const [status, setStatus] = useState<QuoteStatus>("new");
  const [assignedTo, setAssignedTo] = useState("");
  const [quotedAmount, setQuotedAmount] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    if (!quoteId) {
      setQuote(null);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(`/api/admin/quotes?id=${encodeURIComponent(quoteId)}`)
      .then((res) => res.json())
      .then(
        (data: {
          success?: boolean;
          migrationMissing?: boolean;
          item?: QuoteRequest;
          history?: QuoteStatusHistory[];
          staff?: QuoteStaffAssignee[];
          error?: string;
        }) => {
          if (!active) return;
          if (!data.success || !data.item) {
            onNotice("err", data.error || "Không tải được chi tiết yêu cầu báo giá.");
            onClose();
            return;
          }
          const q = data.item;
          setQuote(q);
          setMigrationMissing(Boolean(data.migrationMissing));
          setHistory(data.history || []);
          setStaff(data.staff || []);
          setStatus(q.status);
          setAssignedTo(q.assigned_to || "");
          setQuotedAmount(typeof q.quoted_amount_vnd === "number" ? String(q.quoted_amount_vnd) : "");
          setScheduledAt(toLocalDateTimeInput(q.scheduled_at));
          setDiagnosis(q.diagnosis_summary || "");
          setAdminNote(q.admin_note || "");
        }
      )
      .catch(() => {
        if (active) {
          onNotice("err", "Lỗi kết nối khi tải chi tiết yêu cầu.");
          onClose();
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [quoteId, onClose, onNotice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote || !canWriteQuotes || lockRef.current) return;

    const cleanAmount = quotedAmount.trim() ? Number.parseInt(quotedAmount.trim(), 10) : null;
    if (cleanAmount !== null && (!Number.isInteger(cleanAmount) || cleanAmount < 0)) {
      onNotice("err", "Số tiền báo giá phải là số nguyên không âm (VND).");
      return;
    }

    lockRef.current = true;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/quotes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: quote.id,
          status,
          admin_note: adminNote.trim(),
          assigned_to: assignedTo || null,
          quoted_amount_vnd: cleanAmount,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
          diagnosis_summary: diagnosis.trim(),
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không cập nhật được yêu cầu báo giá.");
        return;
      }
      onNotice("ok", `Đã cập nhật phiếu ${quote.request_code}.`);
      onClose();
      await onSaved();
    } catch {
      onNotice("err", "Lỗi kết nối khi lưu yêu cầu báo giá. Dữ liệu vẫn được giữ.");
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <>
    <Modal
      open={Boolean(quoteId)}
      title={
        quote
          ? `Phiếu ${quote.request_code}${quote.document_no ? ` (${quote.document_no})` : ""}`
          : "Đang tải phiếu yêu cầu..."
      }
      onClose={onClose}
    >
      {loading ? (
        <div className="py-8 text-center text-sm text-[#525C69]">Đang tải chi tiết phiếu...</div>
      ) : quote ? (
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {migrationMissing && (
            <div className="px-3 py-2 rounded border border-[#E3C16F] bg-[#FFFBEB] text-xs text-[#8A5A00]">
              Chưa chạy migration 012: phân công kỹ thuật, báo giá VND và lịch sử xử lý sẽ đầy đủ sau khi áp dụng SQL mới.
            </div>
          )}

          <div className="spec-grid grid grid-cols-1 sm:grid-cols-2">
            <div className="spec-cell p-3">
              <div className="text-xs text-[#525C69]">Khách hàng</div>
              <div className="font-semibold text-[#14181D]">{quote.customer_name}</div>
              <div className="text-xs text-[#525C69] tabular-nums">
                {quote.phone}
                {quote.company_name ? ` · ${quote.company_name}` : ""}
              </div>
            </div>
            <div className="spec-cell p-3">
              <div className="text-xs text-[#525C69]">Hạng mục / Máy</div>
              <div className="font-semibold text-[#14181D]">
                {SERVICE_TYPE_LABELS[quote.service_type] || quote.service_type}
              </div>
              <div className="text-xs text-[#525C69]">{quote.machine_type || "—"}</div>
            </div>
            <div className="spec-cell p-3">
              <div className="text-xs text-[#525C69]">Khu vực</div>
              <div className="font-semibold">{quote.area || "—"}</div>
            </div>
            <div className="spec-cell p-3">
              <div className="text-xs text-[#525C69]">Hệ điều khiển / Mã lỗi</div>
              <div className="font-semibold">
                {quote.controller || "—"}
                {quote.alarm_code ? ` · ${quote.alarm_code}` : ""}
              </div>
            </div>
            <div className="spec-cell p-3 sm:col-span-2">
              <div className="text-xs text-[#525C69]">Nội dung khách gửi</div>
              <div className="whitespace-pre-line mt-1">{quote.message}</div>
            </div>
            {Array.isArray(quote.images) && quote.images.some((u) => isSafeUrl(u)) && (
              <div className="spec-cell p-3 sm:col-span-2">
                <div className="text-xs text-[#525C69] mb-2">Ảnh lỗi khách gửi</div>
                <div className="flex flex-wrap gap-2">
                  {quote.images.filter((u) => isSafeUrl(u)).map((imgUrl, idx) => (
                    <a
                      key={`${imgUrl}-${idx}`}
                      href={imgUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block w-20 aspect-square border border-[#D9DFE6] rounded overflow-hidden hover:border-[#0B4F8A]"
                    >
                      <Image
                        src={imgUrl}
                        alt={`Ảnh lỗi ${idx + 1} - ${quote.request_code}`}
                        width={80}
                        height={80}
                        sizes="80px"
                        unoptimized
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Trạng thái xử lý"
              disabled={!canWriteQuotes}
              value={status}
              onChange={(e) => setStatus(e.target.value as QuoteStatus)}
            >
              {Object.entries(QUOTE_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>

            <Select
              label="Phụ trách kỹ thuật / Sales"
              disabled={!canWriteQuotes}
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
            >
              <option value="">Chưa phân công</option>
              {staff.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.email} ({ADMIN_ROLE_LABELS[m.role] || m.role})
                </option>
              ))}
            </Select>

            <Input
              label="Báo giá dự kiến (VND)"
              type="number"
              min={0}
              disabled={!canWriteQuotes}
              placeholder="VD: 3500000"
              value={quotedAmount}
              onChange={(e) => setQuotedAmount(e.target.value)}
            />

            <Input
              label="Lịch hẹn kiểm tra máy"
              type="datetime-local"
              disabled={!canWriteQuotes}
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </div>

          <Textarea
            label="Chẩn đoán kỹ thuật / phương án sửa chữa"
            rows={2}
            disabled={!canWriteQuotes}
            placeholder="Lỗi nguồn driver, thay tụ DC link, kiểm tra servo trục Z..."
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
          />

          <Textarea
            label="Ghi chú nội bộ"
            rows={2}
            disabled={!canWriteQuotes}
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
          />

          {history.length > 0 && (
            <div className="space-y-1.5 border-t border-[#ECEFF3] pt-3">
              <div className="font-semibold text-[#14181D]">Lịch sử xử lý phiếu</div>
              <ul className="space-y-1 text-xs text-[#525C69] max-h-40 overflow-y-auto">
                {history.map((h) => (
                  <li key={h.id}>
                    <span className="tabular-nums">{formatDateVi(h.created_at, true)}</span> ·{" "}
                    <strong className="text-[#14181D]">
                      {QUOTE_STATUS_META[h.new_status as QuoteStatus]?.label ?? h.new_status}
                    </strong>
                    {h.changed_by_email ? ` (${h.changed_by_email})` : ""}
                    {h.note ? ` — ${h.note}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {typeof quote.quoted_amount_vnd === "number" && (
            <div className="text-xs text-[#175A4E] font-semibold tabular-nums">
              Giá đã ghi nhận: {formatVnd(quote.quoted_amount_vnd)}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPrintOpen(true)}
            >
              <Printer size={15} aria-hidden="true" />
              In phiếu
            </Button>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Đóng
              </Button>
              {canWriteQuotes && (
                <Button type="submit" loading={saving} loadingText="Đang cập nhật...">
                  Lưu cập nhật
                </Button>
              )}
            </div>
          </div>
        </form>
      ) : null}
    </Modal>

    <PrintableVoucherModal
      voucher={printOpen && quote ? { kind: "quote", data: quote } : null}
      onClose={() => setPrintOpen(false)}
    />
    </>
  );
}
