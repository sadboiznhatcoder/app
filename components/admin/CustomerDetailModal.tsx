"use client";

import React, { useEffect, useRef, useState } from "react";
import type { CustomerGroup, CustomerSummary, OrderStatus, QuoteStatus } from "@/lib/types";
import { CUSTOMER_GROUP_LABELS } from "@/lib/customer-crm";
import { formatDateVi, formatVnd, ORDER_STATUS_META, QUOTE_STATUS_META } from "@/lib/format";
import { Button, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";

export interface CustomerOrderItem {
  id: string;
  order_code: string;
  total_vnd: number | null;
  total_amount: number;
  status: OrderStatus;
  created_at: string;
}

export interface CustomerQuoteItem {
  id: string;
  request_code: string;
  service_type: string;
  machine_type: string | null;
  status: QuoteStatus;
  created_at: string;
}

interface CustomerDetailModalProps {
  customer: CustomerSummary | null;
  orders: CustomerOrderItem[];
  quotes: CustomerQuoteItem[];
  canWriteCustomers: boolean;
  onClose: () => void;
  onNotice: (type: "ok" | "err", text: string) => void;
  onSaved: () => Promise<void>;
}

export function CustomerDetailModal({
  customer,
  orders,
  quotes,
  canWriteCustomers,
  onClose,
  onNotice,
  onSaved,
}: CustomerDetailModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [taxCode, setTaxCode] = useState("");
  const [group, setGroup] = useState<CustomerGroup>("retail");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    if (!customer) return;
    setName(customer.customer_name || "");
    setEmail(customer.email || "");
    setAddress(customer.address || "");
    setCompanyName(customer.company_name || "");
    setTaxCode(customer.tax_code || "");
    setGroup(customer.customer_group || "retail");
    setNote(customer.internal_note || "");
  }, [customer]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer || !canWriteCustomers || lockRef.current) return;
    lockRef.current = true;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: customer.phone,
          customer_name: name.trim(),
          email: email.trim(),
          address: address.trim(),
          company_name: companyName.trim(),
          tax_code: taxCode.trim(),
          customer_group: group,
          internal_note: note.trim(),
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không lưu được hồ sơ khách hàng.");
        return;
      }
      onNotice("ok", `Đã lưu hồ sơ khách hàng ${customer.phone}.`);
      onClose();
      await onSaved();
    } catch {
      onNotice("err", "Lỗi kết nối khi lưu hồ sơ khách hàng.");
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal open={Boolean(customer)} title={customer ? `Khách hàng · ${customer.phone}` : ""} onClose={onClose}>
      {customer && (
        <div className="space-y-5 text-sm">
          <div className="spec-grid grid grid-cols-3 text-center">
            <div className="spec-cell p-3">
              <div className="text-xs text-[#525C69]">Đơn hàng</div>
              <div className="text-base font-bold tabular-nums">{customer.orders_count}</div>
            </div>
            <div className="spec-cell p-3">
              <div className="text-xs text-[#525C69]">Yêu cầu KT</div>
              <div className="text-base font-bold tabular-nums">{customer.quotes_count}</div>
            </div>
            <div className="spec-cell p-3">
              <div className="text-xs text-[#525C69]">Đã thanh toán</div>
              <div className="text-base font-bold text-[#166534] tabular-nums">
                {formatVnd(customer.total_spent_vnd)}
              </div>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-3 bg-[#F7F8FA] border border-[#D9DFE6] rounded p-4">
            <div className="font-bold text-[#14181D]">Thông tin hồ sơ & ghi chú nội bộ</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Tên khách hàng / Người liên hệ"
                required
                disabled={!canWriteCustomers}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Select
                label="Nhóm khách hàng"
                disabled={!canWriteCustomers}
                value={group}
                onChange={(e) => setGroup(e.target.value as CustomerGroup)}
              >
                {Object.entries(CUSTOMER_GROUP_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
              <Input
                label="Email"
                type="email"
                disabled={!canWriteCustomers}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="Mã số thuế"
                disabled={!canWriteCustomers}
                value={taxCode}
                onChange={(e) => setTaxCode(e.target.value)}
              />
            </div>
            <Input
              label="Công ty / Xưởng"
              disabled={!canWriteCustomers}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
            <Input
              label="Địa chỉ"
              disabled={!canWriteCustomers}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Textarea
              label="Ghi chú nội bộ (máy đang chạy, lưu ý giao hàng...)"
              rows={2}
              disabled={!canWriteCustomers}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            {canWriteCustomers && (
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Đóng
                </Button>
                <Button type="submit" loading={saving} loadingText="Đang lưu...">
                  Lưu hồ sơ CRM
                </Button>
              </div>
            )}
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-bold text-[#14181D]">Lịch sử đơn hàng ({orders.length})</div>
              {orders.length === 0 ? (
                <p className="text-[#525C69]">Chưa có đơn hàng.</p>
              ) : (
                <ul className="divide-y divide-[#ECEFF3] border border-[#D9DFE6] rounded max-h-48 overflow-y-auto">
                  {orders.map((o) => (
                    <li key={o.id} className="px-3 py-2 flex justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[#0B4F8A] tabular-nums">{o.order_code}</div>
                        <div className="text-[#525C69]">
                          {ORDER_STATUS_META[o.status]?.label ?? o.status} · {formatDateVi(o.created_at)}
                        </div>
                      </div>
                      <span className="font-semibold tabular-nums shrink-0">
                        {formatVnd(o.total_vnd ?? o.total_amount ?? 0)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-[#14181D]">Yêu cầu sửa chữa / báo giá ({quotes.length})</div>
              {quotes.length === 0 ? (
                <p className="text-[#525C69]">Chưa có yêu cầu kỹ thuật.</p>
              ) : (
                <ul className="divide-y divide-[#ECEFF3] border border-[#D9DFE6] rounded max-h-48 overflow-y-auto">
                  {quotes.map((q) => (
                    <li key={q.id} className="px-3 py-2">
                      <div className="font-semibold tabular-nums">{q.request_code}</div>
                      <div className="text-[#525C69]">
                        {q.service_type}
                        {q.machine_type ? ` (${q.machine_type})` : ""} ·{" "}
                        {QUOTE_STATUS_META[q.status]?.label ?? q.status}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
