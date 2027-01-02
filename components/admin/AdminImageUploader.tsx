"use client";

import React, { useEffect, useRef, useState } from "react";
import { Upload, RotateCcw, X, CheckCircle2, AlertCircle } from "lucide-react";
import { resizeImageForUpload } from "@/lib/image-resize";

interface UploadItem {
  id: string;
  file: File;
  previewUrl: string;
  name: string;
  progress: number;
  status: "resizing" | "uploading" | "done" | "error";
  error?: string;
  url?: string;
}

interface AdminImageUploaderProps {
  label: string;
  maxFiles?: number;
  values: string[];
  onUploaded: (url: string, meta?: { blurDataURL?: string }) => void;
  onRemove: (index: number) => void;
}

const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const MAX_CLIENT_BYTES = 20 * 1024 * 1024; // Allow larger originals before resizing down to <=1600px

export function AdminImageUploader({
  label,
  maxFiles = 12,
  values,
  onUploaded,
  onRemove,
}: AdminImageUploaderProps) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<UploadItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const updateItem = (id: string, patch: Partial<UploadItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const uploadSingle = async (itemId: string, originalFile: File) => {
    if (!ACCEPTED_TYPES.has(originalFile.type)) {
      updateItem(itemId, { status: "error", error: "Định dạng không hỗ trợ (chỉ JPG/PNG/WebP/AVIF)." });
      return;
    }
    if (originalFile.size > MAX_CLIENT_BYTES) {
      updateItem(itemId, { status: "error", error: "Ảnh gốc quá lớn (tối đa 20MB trước khi nén)." });
      return;
    }

    updateItem(itemId, { status: "resizing", progress: 5, error: undefined });
    const resized = await resizeImageForUpload(originalFile, 1600, 0.85);
    if (resized.size > 5 * 1024 * 1024) {
      updateItem(itemId, { status: "error", error: "Ảnh sau khi nén vẫn vượt 5MB." });
      return;
    }

    updateItem(itemId, { status: "uploading", progress: 15 });

    await new Promise<void>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/upload");

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(95, Math.round(15 + (evt.loaded / evt.total) * 80));
          updateItem(itemId, { progress: pct });
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText) as {
            success?: boolean;
            url?: string;
            blurDataURL?: string;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && data.url) {
            updateItem(itemId, { status: "done", progress: 100, url: data.url });
            onUploaded(data.url, { blurDataURL: data.blurDataURL });
          } else {
            updateItem(itemId, {
              status: "error",
              error: data.error || "Không tải ảnh lên được.",
            });
          }
        } catch {
          updateItem(itemId, { status: "error", error: "Phản hồi máy chủ không hợp lệ." });
        }
        resolve();
      };

      xhr.onerror = () => {
        updateItem(itemId, { status: "error", error: "Mất kết nối khi tải ảnh." });
        resolve();
      };

      const fd = new FormData();
      fd.append("file", resized);
      xhr.send(fd);
    });
  };

  const enqueueFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    const remaining = Math.max(0, maxFiles - values.length);
    const slice = remaining > 0 ? incoming.slice(0, maxFiles === 1 ? 1 : remaining) : incoming.slice(0, 1);

    const newItems: UploadItem[] = slice.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      progress: 0,
      status: "resizing",
    }));

    setItems((prev) => [...newItems, ...prev].slice(0, 16));
    for (const item of newItems) {
      void uploadSingle(item.id, item.file);
    }
  };

  const dismissQueueItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  return (
    <div className="space-y-3 border border-[#D9DFE6] rounded-md p-3 bg-white">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[#14181D]">{label}</span>
        <span className="text-xs text-[#525C69] tabular-nums">
          {values.length}/{maxFiles} ảnh
        </span>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          enqueueFiles(e.dataTransfer.files);
        }}
        className={`border-2 border-dashed rounded-md p-4 text-center transition-colors ${
          isDragging
            ? "border-[#0B4F8A] bg-[#F0F7FF]"
            : "border-[#B8C2CE] bg-[#F7F8FA] hover:border-[#0B4F8A]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple={maxFiles > 1}
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) enqueueFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#0B4F8A] cursor-pointer"
        >
          <Upload size={16} aria-hidden="true" />
          Chọn hoặc kéo thả ảnh (tự thu nhỏ ≤ 1600px, xuất WebP)
        </button>
      </div>

      {/* Per-file upload queue */}
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 p-2 border border-[#E5EAF0] rounded bg-[#F7F8FA] text-xs"
            >
              {/* Local blob preview for admin upload queue */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.previewUrl}
                alt={item.name}
                className="w-10 h-10 object-cover rounded shrink-0 bg-[#E5EAF0]"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[#14181D]">{item.name}</span>
                  <span className="tabular-nums text-[#525C69] shrink-0">
                    {item.status === "resizing" && "Đang nén..."}
                    {item.status === "uploading" && `${item.progress}%`}
                    {item.status === "done" && (
                      <span className="inline-flex items-center gap-1 text-[#166534]">
                        <CheckCircle2 size={13} aria-hidden="true" /> Xong
                      </span>
                    )}
                    {item.status === "error" && (
                      <span className="inline-flex items-center gap-1 text-[#991B1B]">
                        <AlertCircle size={13} aria-hidden="true" /> Lỗi
                      </span>
                    )}
                  </span>
                </div>
                {(item.status === "resizing" || item.status === "uploading") && (
                  <div className="h-1.5 w-full bg-[#D9DFE6] rounded overflow-hidden">
                    <div
                      className="h-full bg-[#0B4F8A] transition-[width] duration-150"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
                {item.status === "error" && item.error && (
                  <p className="text-[#991B1B]">{item.error}</p>
                )}
              </div>
              {item.status === "error" && (
                <button
                  type="button"
                  onClick={() => void uploadSingle(item.id, item.file)}
                  className="min-h-[36px] px-2.5 inline-flex items-center gap-1 font-semibold text-[#0B4F8A] bg-white border border-[#B8C2CE] rounded hover:bg-[#F1F4F8] shrink-0 cursor-pointer"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  Thử lại
                </button>
              )}
              <button
                type="button"
                aria-label={`Ẩn ${item.name}`}
                onClick={() => dismissQueueItem(item.id)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[#525C69] hover:text-[#14181D] shrink-0 cursor-pointer"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Uploaded image list */}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {values.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="border border-[#D9DFE6] rounded p-1.5 text-xs flex items-center gap-2 bg-[#F7F8FA]"
            >
              <span className="max-w-[180px] truncate text-[#14181D]">{url}</span>
              <button
                type="button"
                aria-label={`Gỡ ảnh ${idx + 1}`}
                onClick={() => onRemove(idx)}
                className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center text-[#991B1B] font-bold hover:bg-[#FEF2F2] rounded cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
