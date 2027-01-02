"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Post } from "@/lib/types";
import { slugify } from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site-config";
import { Button, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";
import { AdminImageUploader } from "@/components/admin/AdminImageUploader";

export const POST_CATEGORY_LABELS: Record<string, string> = {
  "kien-thuc": "Kiến thức kỹ thuật",
  "huong-dan": "Hướng dẫn vận hành / sửa lỗi",
  "tin-tuc": "Tin xưởng & Dự án",
};

interface PostEditorModalProps {
  open: boolean;
  initialPost: Post | null;
  onClose: () => void;
  onNotice: (type: "ok" | "err", text: string) => void;
  onSaved: () => Promise<void>;
}

export function PostEditorModal({
  open,
  initialPost,
  onClose,
  onNotice,
  onSaved,
}: PostEditorModalProps) {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [category, setCategory] = useState("kien-thuc");
  const [image, setImage] = useState("");
  const [content, setContent] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [saving, setSaving] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    if (initialPost) {
      setTitle(initialPost.title || "");
      setSlug(initialPost.slug || "");
      setExcerpt(initialPost.excerpt || "");
      setMetaDescription(initialPost.meta_description || "");
      setCategory(initialPost.category || "kien-thuc");
      setImage(initialPost.image || "");
      setContent(initialPost.content || "");
      setIsPublished(initialPost.is_published !== false);
    } else {
      setTitle("");
      setSlug("");
      setExcerpt("");
      setMetaDescription("");
      setCategory("kien-thuc");
      setImage("");
      setContent("");
      setIsPublished(true);
    }
  }, [open, initialPost]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockRef.current) return;
    lockRef.current = true;
    setSaving(true);
    try {
      const method = initialPost ? "PATCH" : "POST";
      const res = await fetch("/api/admin/posts", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(initialPost ? { id: initialPost.id } : {}),
          title: title.trim(),
          slug: slug.trim() || slugify(title),
          excerpt: excerpt.trim(),
          meta_description: metaDescription.trim(),
          category,
          image: image.trim(),
          content,
          is_published: isPublished,
        }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Không lưu được bài viết.");
        return;
      }
      onNotice("ok", initialPost ? "Đã cập nhật bài viết." : "Đã tạo bài viết mới.");
      onClose();
      await onSaved();
    } catch {
      onNotice("err", "Lỗi kết nối khi lưu bài viết. Dữ liệu vẫn được giữ nguyên.");
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  };

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <Modal
      open={open}
      title={initialPost ? "Sửa bài viết" : "Thêm bài viết"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Tiêu đề"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Slug URL (tự sinh nếu bỏ trống)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <Select
            label="Chuyên mục"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {Object.entries(POST_CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        <Input
          label="Tóm tắt ngắn (hiện trên thẻ bài viết, ≤ 320 ký tự)"
          maxLength={320}
          value={excerpt}
          onChange={(e) => setExcerpt(e.target.value)}
        />

        <div className="space-y-1">
          <Input
            label={`Mô tả SEO (meta description, ${metaDescription.length}/160 ký tự)`}
            maxLength={160}
            value={metaDescription}
            onChange={(e) => setMetaDescription(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <AdminImageUploader
            label="Ảnh đại diện bài viết"
            maxFiles={1}
            values={image ? [image] : []}
            onUploaded={(url) => setImage(url)}
            onRemove={() => setImage("")}
          />
          <input
            id="post-image-url"
            type="text"
            aria-label="Hoặc dán URL ảnh đại diện"
            placeholder="Hoặc dán URL ảnh https://..."
            value={image}
            onChange={(e) => setImage(e.target.value)}
            className="w-full min-h-[44px] px-3 text-sm border border-[#B8C2CE] rounded-md"
          />
        </div>

        <div>
          <Textarea
            label={`Nội dung (văn bản hoặc HTML — tự động lọc XSS, ~${wordCount} từ)`}
            rows={8}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>

        <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
          />
          Xuất bản công khai
        </label>

        <div className="bg-[#F7F8FA] border border-[#D9DFE6] rounded p-3 space-y-1">
          <div className="text-[11px] font-semibold text-[#525C69]">Xem trước tìm kiếm Google</div>
          <div className="text-sm font-semibold text-[#0B4F8A] truncate">
            {title || "Tiêu đề bài viết"}
          </div>
          <div className="text-xs text-[#166534] truncate">
            {SITE_CONFIG.siteUrl}/kien-thuc/{slug || slugify(title || "bai-viet")}
          </div>
          <div className="text-xs text-[#525C69] line-clamp-2">
            {metaDescription || excerpt || "Mô tả ngắn của bài viết sẽ hiển thị ở đây."}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" loading={saving} loadingText="Đang lưu...">
            Lưu bài viết
          </Button>
        </div>
      </form>
    </Modal>
  );
}
