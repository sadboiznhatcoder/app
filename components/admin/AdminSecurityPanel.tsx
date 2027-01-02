"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { History, RefreshCw, ShieldCheck } from "lucide-react";
import type { AdminRole, AdminUser } from "@/lib/types";
import { ADMIN_ROLE_LABELS, ASSIGNABLE_ROLES } from "@/lib/rbac";
import { formatDateVi } from "@/lib/format";
import { Button, DataTable } from "@/components/ui/Primitives";
import { AdminPagination } from "@/components/admin/AdminPagination";

interface MemberRow {
  user_id: string;
  email: string;
  role: AdminRole;
  is_active: boolean;
  created_at: string;
}

interface AuditLogRow {
  id: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  before_data: unknown;
  after_data: unknown;
  note: string | null;
  created_at: string;
}

interface AdminSecurityPanelProps {
  currentAdmin: AdminUser;
  canManageMembers: boolean;
  canReadAudit: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
}

function summarizeDiff(beforeData: unknown, afterData: unknown): string {
  const parts: string[] = [];
  if (beforeData !== null && beforeData !== undefined) {
    const raw = JSON.stringify(beforeData);
    parts.push(`Trước: ${raw.length > 90 ? `${raw.slice(0, 90)}…` : raw}`);
  }
  if (afterData !== null && afterData !== undefined) {
    const raw = JSON.stringify(afterData);
    parts.push(`Sau: ${raw.length > 90 ? `${raw.slice(0, 90)}…` : raw}`);
  }
  return parts.join(" → ");
}

export function AdminSecurityPanel({
  currentAdmin,
  canManageMembers,
  canReadAudit,
  onNotice,
}: AdminSecurityPanelProps) {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { role: AdminRole; isActive: boolean }>>({});
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const saveLockRef = useRef(false);

  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [logsMeta, setLogsMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [entityFilter, setEntityFilter] = useState("");
  const [logSearch, setLogSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(logSearch.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [logSearch]);

  const loadMembers = useCallback(async () => {
    if (!canManageMembers) return;
    setLoadingMembers(true);
    try {
      const res = await fetch("/api/admin/members");
      const data = (await res.json()) as { success?: boolean; items?: MemberRow[]; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không tải được danh sách phân quyền.");
        return;
      }
      const list = data.items || [];
      setMembers(list);
      const nextDrafts: Record<string, { role: AdminRole; isActive: boolean }> = {};
      for (const m of list) {
        nextDrafts[m.user_id] = {
          role: m.role === "admin" ? "owner" : m.role,
          isActive: Boolean(m.is_active),
        };
      }
      setDrafts(nextDrafts);
    } catch {
      onNotice("err", "Lỗi kết nối khi tải danh sách tài khoản.");
    } finally {
      setLoadingMembers(false);
    }
  }, [canManageMembers, onNotice]);

  const loadLogs = useCallback(
    async (page = 1) => {
      if (!canReadAudit) return;
      setLoadingLogs(true);
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: "20" });
        if (entityFilter) params.set("entityType", entityFilter);
        if (debouncedSearch) params.set("q", debouncedSearch);
        const res = await fetch(`/api/admin/audit-logs?${params.toString()}`);
        const data = (await res.json()) as {
          success?: boolean;
          items?: AuditLogRow[];
          page?: number;
          total?: number;
          totalPages?: number;
          migrationMissing?: boolean;
          error?: string;
        };
        if (!res.ok || !data.success) {
          onNotice("err", data.error || "Không tải được nhật ký thao tác.");
          return;
        }
        setLogs(data.items || []);
        setMigrationMissing(Boolean(data.migrationMissing));
        setLogsMeta({
          page: data.page || page,
          total: data.total || 0,
          totalPages: data.totalPages || 1,
        });
      } catch {
        onNotice("err", "Lỗi kết nối khi tải nhật ký thao tác.");
      } finally {
        setLoadingLogs(false);
      }
    },
    [canReadAudit, entityFilter, debouncedSearch, onNotice]
  );

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    void loadLogs(1);
  }, [loadLogs]);

  const handleSaveMember = async (userId: string) => {
    const draft = drafts[userId];
    if (!draft || saveLockRef.current) return;
    saveLockRef.current = true;
    setSavingUserId(userId);
    try {
      const res = await fetch("/api/admin/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role: draft.role, isActive: draft.isActive }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không cập nhật được phân quyền.");
        return;
      }
      onNotice("ok", "Đã cập nhật vai trò tài khoản.");
      await Promise.all([loadMembers(), loadLogs(1)]);
    } catch {
      onNotice("err", "Lỗi kết nối khi lưu phân quyền.");
    } finally {
      saveLockRef.current = false;
      setSavingUserId(null);
    }
  };

  return (
    <div className="space-y-8">
      {canManageMembers && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#14181D] flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#0B4F8A]" aria-hidden="true" />
                Phân quyền nhân sự (5 vai trò)
              </h2>
              <p className="text-xs text-[#525C69]">
                Không cho phép tự khóa hoặc tự hạ quyền tài khoản đang đăng nhập.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => void loadMembers()}
              loading={loadingMembers}
              className="min-h-[38px] px-3 text-xs"
            >
              <RefreshCw size={14} aria-hidden="true" />
              Làm mới danh sách
            </Button>
          </div>

          <DataTable headers={["Tài khoản", "Vai trò", "Trạng thái", "Ngày tạo", "Thao tác"]}>
            {members.map((m) => {
              const isSelf = m.user_id === currentAdmin.userId;
              const draft = drafts[m.user_id] || {
                role: m.role === "admin" ? "owner" : m.role,
                isActive: m.is_active,
              };
              return (
                <tr key={m.user_id} className="hover:bg-[#F7F8FA]">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#14181D]">{m.email}</div>
                    <div className="text-[11px] text-[#525C69]">
                      Hiện tại: {ADMIN_ROLE_LABELS[m.role] || m.role}
                      {isSelf ? " · Đang đăng nhập" : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Vai trò của ${m.email}`}
                      disabled={isSelf || savingUserId === m.user_id}
                      value={draft.role}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [m.user_id]: { ...draft, role: e.target.value as AdminRole },
                        }))
                      }
                      className="min-h-[38px] px-2.5 text-xs bg-white border border-[#B8C2CE] rounded-md disabled:bg-[#F1F4F8]"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ADMIN_ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isSelf || savingUserId === m.user_id}
                        checked={draft.isActive}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [m.user_id]: { ...draft, isActive: e.target.checked },
                          }))
                        }
                      />
                      {draft.isActive ? "Hoạt động" : "Đã khóa"}
                    </label>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#525C69] tabular-nums">
                    {formatDateVi(m.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      variant="secondary"
                      disabled={isSelf}
                      loading={savingUserId === m.user_id}
                      onClick={() => void handleSaveMember(m.user_id)}
                      className="min-h-[36px] px-3 text-xs"
                    >
                      Lưu quyền
                    </Button>
                  </td>
                </tr>
              );
            })}
            {members.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-[#525C69]">
                  {loadingMembers ? "Đang tải..." : "Chưa có dữ liệu nhân sự."}
                </td>
              </tr>
            )}
          </DataTable>
        </section>
      )}

      {canReadAudit && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#14181D] flex items-center gap-2">
                <History size={18} className="text-[#0B4F8A]" aria-hidden="true" />
                Nhật ký thao tác bất biến ({logsMeta.total})
              </h2>
              <p className="text-xs text-[#525C69]">
                Ghi nhận thao tác quan trọng (chỉ thêm mới, không cho sửa/xóa).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="search"
                placeholder="Tìm email, hành động, mã..."
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                className="min-h-[40px] px-3 text-xs bg-white border border-[#B8C2CE] rounded-md"
              />
              <select
                aria-label="Lọc đối tượng nhật ký"
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="min-h-[40px] px-2.5 text-xs bg-white border border-[#B8C2CE] rounded-md"
              >
                <option value="">Tất cả đối tượng</option>
                <option value="order">Đơn hàng</option>
                <option value="product">Sản phẩm</option>
                <option value="category">Danh mục</option>
                <option value="post">Bài viết</option>
                <option value="quote">Báo giá</option>
                <option value="stock_return">Phiếu nhập trả</option>
                <option value="settings">Cấu hình đơn</option>
                <option value="admin_member">Phân quyền</option>
                <option value="media">Tải ảnh</option>
              </select>
            </div>
          </div>

          {migrationMissing && (
            <div className="bg-[#FFFBEB] border border-[#FCD34D] text-[#8A5A00] text-xs px-4 py-3 rounded-md">
              Bảng <code>admin_audit_logs</code> chưa có trên DB. Chạy migration{" "}
              <code>010_admin_rbac_and_audit_logs.sql</code> để kích hoạt nhật ký thao tác.
            </div>
          )}

          <DataTable headers={["Thời gian", "Nhân sự", "Hành động", "Đối tượng", "Chi tiết"]}>
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-[#F7F8FA]">
                <td className="px-4 py-2.5 text-xs text-[#525C69] tabular-nums whitespace-nowrap">
                  {formatDateVi(log.created_at, true)}
                </td>
                <td className="px-4 py-2.5 text-xs">
                  <div className="font-semibold text-[#14181D]">{log.actor_email || "—"}</div>
                  <div className="text-[11px] text-[#525C69]">
                    {log.actor_role
                      ? ADMIN_ROLE_LABELS[log.actor_role as AdminRole] || log.actor_role
                      : ""}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-xs font-semibold text-[#0B4F8A]">{log.action}</td>
                <td className="px-4 py-2.5 text-xs text-[#525C69] tabular-nums">
                  {log.entity_type} · {log.entity_id}
                </td>
                <td className="px-4 py-2.5 text-xs text-[#525C69] max-w-[340px] break-words">
                  {log.note && <div className="text-[#14181D]">{log.note}</div>}
                  <div className="text-[11px]">{summarizeDiff(log.before_data, log.after_data) || "—"}</div>
                </td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-[#525C69]">
                  {loadingLogs ? "Đang tải..." : "Chưa có nhật ký phù hợp."}
                </td>
              </tr>
            )}
          </DataTable>

          <AdminPagination
            page={logsMeta.page}
            totalPages={logsMeta.totalPages}
            total={logsMeta.total}
            loading={loadingLogs}
            onPageChange={(nextPage) => void loadLogs(nextPage)}
          />
        </section>
      )}
    </div>
  );
}
