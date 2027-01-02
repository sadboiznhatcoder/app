"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { Post } from "@/lib/types";
import { formatDateVi } from "@/lib/format";
import { Button, DataTable } from "@/components/ui/Primitives";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { POST_CATEGORY_LABELS, PostEditorModal } from "@/components/admin/PostEditorModal";

interface AdminPostsPanelProps {
  canWritePosts: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
  onTotalChange?: (total: number) => void;
}

export function AdminPostsPanel({ canWritePosts, onNotice, onTotalChange }: AdminPostsPanelProps) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadPosts = useCallback(
    async (page = 1) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "25",
        });
        if (debouncedQ) params.set("q", debouncedQ);
        if (statusFilter) params.set("status", statusFilter);
        if (categoryFilter) params.set("category", categoryFilter);

        const res = await fetch(`/api/admin/posts?${params.toString()}`);
        const data = (await res.json()) as {
          success?: boolean;
          items?: Post[];
          page?: number;
          total?: number;
          totalPages?: number;
          error?: string;
        };
        if (!res.ok || !data.success) {
          onNotice("err", data.error || "Không tải được danh sách bài viết.");
          return;
        }
        setPosts(data.items || []);
        const total = data.total || 0;
        setMeta({
          page: data.page || page,
          total,
          totalPages: data.totalPages || 1,
        });
        onTotalChange?.(total);
      } catch {
        onNotice("err", "Lỗi kết nối khi tải danh sách bài viết.");
      } finally {
        setLoading(false);
      }
    },
    [debouncedQ, statusFilter, categoryFilter, onNotice, onTotalChange]
  );

  useEffect(() => {
    void loadPosts(1);
  }, [loadPosts]);

  const handleTogglePublish = async (post: Post) => {
    if (!canWritePosts || busyId) return;
    setBusyId(post.id);
    try {
      const nextPublished = post.is_published === false;
      const res = await fetch("/api/admin/posts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_publish",
          id: post.id,
          is_published: nextPublished,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không đổi được trạng thái bài viết.");
        return;
      }
      onNotice("ok", nextPublished ? "Đã xuất bản bài viết." : "Đã chuyển bài viết về nháp.");
      await loadPosts(meta.page);
    } catch {
      onNotice("err", "Lỗi kết nối khi cập nhật trạng thái bài viết.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!canWritePosts || busyId) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/posts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không xóa được bài viết.");
        return;
      }
      setConfirmDeleteId(null);
      onNotice("ok", "Đã xóa bài viết.");
      await loadPosts(meta.page);
    } catch {
      onNotice("err", "Lỗi kết nối khi xóa bài viết.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 flex-1">
          <input
            type="search"
            placeholder="Tìm tiêu đề hoặc slug..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md flex-1 min-w-[200px]"
          />
          <select
            aria-label="Lọc trạng thái bài viết"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="published">Đang công khai</option>
            <option value="draft">Bản nháp</option>
          </select>
          <select
            aria-label="Lọc chuyên mục bài viết"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="min-h-[44px] px-3 text-sm bg-white border border-[#B8C2CE] rounded-md"
          >
            <option value="">Tất cả chuyên mục</option>
            {Object.entries(POST_CATEGORY_LABELS).map(([k, label]) => (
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
            onClick={() => void loadPosts(meta.page)}
            disabled={loading}
            className="min-h-[44px] px-3 text-xs"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            Tải lại
          </Button>
          {canWritePosts && (
            <Button
              onClick={() => {
                setEditingPost(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Thêm bài viết
            </Button>
          )}
        </div>
      </div>

      <DataTable headers={["Tiêu đề", "Chuyên mục / Slug", "Trạng thái", "Ngày tạo", "Thao tác"]}>
        {posts.map((post) => {
          const isPublished = post.is_published !== false;
          return (
            <tr key={post.id} className="hover:bg-[#F7F8FA]">
              <td className="px-4 py-3 font-semibold max-w-[280px]">
                <div className="truncate text-[#14181D]">{post.title}</div>
                {isPublished && post.slug && (
                  <Link
                    href={`/kien-thuc/${post.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[11px] font-normal text-[#0B4F8A] hover:underline"
                  >
                    Xem bài <ExternalLink size={11} aria-hidden="true" />
                  </Link>
                )}
              </td>
              <td className="px-4 py-3 text-xs text-[#525C69] max-w-[220px]">
                <div className="font-semibold text-[#14181D]">
                  {POST_CATEGORY_LABELS[post.category] || post.category}
                </div>
                <div className="truncate">{post.slug || "—"}</div>
              </td>
              <td className="px-4 py-3 text-xs">
                {canWritePosts ? (
                  <button
                    type="button"
                    disabled={busyId === post.id}
                    onClick={() => void handleTogglePublish(post)}
                    className={`min-h-[32px] px-2.5 rounded border font-semibold cursor-pointer ${
                      isPublished
                        ? "bg-[#F0FDF4] border-[#86EFAC] text-[#166534] hover:bg-[#DCFCE7]"
                        : "bg-[#FFFBEB] border-[#FCD34D] text-[#8A5A00] hover:bg-[#FEF3C7]"
                    }`}
                  >
                    {isPublished ? "Công khai" : "Bản nháp"}
                  </button>
                ) : (
                  <span className="font-semibold text-[#525C69]">
                    {isPublished ? "Công khai" : "Nháp"}
                  </span>
                )}
              </td>
              <td className="px-4 py-3 text-xs text-[#525C69] tabular-nums whitespace-nowrap">
                {formatDateVi(post.created_at)}
              </td>
              <td className="px-4 py-3">
                {canWritePosts ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEditingPost(post);
                        setModalOpen(true);
                      }}
                      className="min-h-[36px] px-2.5 text-xs"
                      aria-label={`Sửa ${post.title}`}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </Button>
                    {confirmDeleteId === post.id ? (
                      <Button
                        variant="danger"
                        disabled={busyId === post.id}
                        onClick={() => void handleDelete(post.id)}
                        className="min-h-[36px] px-2.5 text-xs"
                      >
                        Xác nhận xóa
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        onClick={() => setConfirmDeleteId(post.id)}
                        className="min-h-[36px] px-2.5 text-xs text-[#991B1B]"
                        aria-label={`Xóa ${post.title}`}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-[#525C69]">Chỉ xem</span>
                )}
              </td>
            </tr>
          );
        })}
        {posts.length === 0 && (
          <tr>
            <td colSpan={5} className="px-4 py-8 text-center text-[#525C69]">
              Chưa có bài viết phù hợp.
            </td>
          </tr>
        )}
      </DataTable>

      <AdminPagination
        page={meta.page}
        totalPages={meta.totalPages}
        total={meta.total}
        loading={loading}
        onPageChange={(nextPage) => loadPosts(nextPage)}
      />

      <PostEditorModal
        open={modalOpen}
        initialPost={editingPost}
        onClose={() => setModalOpen(false)}
        onNotice={onNotice}
        onSaved={() => loadPosts(meta.page)}
      />
    </div>
  );
}
