"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ImagePlus, X } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { normalizePhone, VN_PHONE_REGEX } from "@/lib/format";
import { Button, Input, Select, Textarea } from "@/components/ui/Primitives";

type ServiceType = "sua-chua" | "bao-duong" | "gia-cong" | "linh-kien" | "khac";

const DRAFT_KEY = "nat_repair_quote_draft_v1";

interface QuoteDraft {
  customerName: string;
  phone: string;
  email: string;
  companyName: string;
  area: string;
  controller: string;
  alarmCode: string;
  message: string;
}

interface QuoteFormProps {
  defaultServiceType?: ServiceType;
  defaultMessage?: string;
}

async function compressImageToJpeg(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
        },
        "image/jpeg",
        0.78
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function QuoteForm({ defaultServiceType = "sua-chua", defaultMessage = "" }: QuoteFormProps) {
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [area, setArea] = useState<string>(SITE_CONFIG.serviceAreas[0]);
  const [serviceType, setServiceType] = useState<ServiceType>(defaultServiceType);
  const [controller, setController] = useState("");
  const [alarmCode, setAlarmCode] = useState("");
  const [message, setMessage] = useState(defaultMessage);
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot
  const [hydrated, setHydrated] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [requestCode, setRequestCode] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<QuoteDraft>;
        if (d.customerName) setCustomerName(d.customerName);
        if (d.phone) setPhone(d.phone);
        if (d.email) setEmail(d.email);
        if (d.companyName) setCompanyName(d.companyName);
        if (d.area) setArea(d.area);
        if (d.controller) setController(d.controller);
        if (d.alarmCode) setAlarmCode(d.alarmCode);
        if (!defaultMessage && d.message) setMessage(d.message);
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, [defaultMessage]);

  useEffect(() => {
    if (!hydrated || requestCode) return;
    try {
      const draft: QuoteDraft = {
        customerName,
        phone,
        email,
        companyName,
        area,
        controller,
        alarmCode,
        message,
      };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [hydrated, requestCode, customerName, phone, email, companyName, area, controller, alarmCode, message]);

  const handleImagePick = async (file: File) => {
    if (images.length >= 3) {
      setError("Tối đa 3 ảnh đính kèm.");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const compressed = await compressImageToJpeg(file);
      const fd = new FormData();
      fd.append("file", compressed);
      const res = await fetch("/api/quotes/upload", { method: "POST", body: fd });
      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        url?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.url) {
        setError(data?.error || "Chưa tải được ảnh lên. Bạn vẫn có thể gửi yêu cầu không kèm ảnh.");
        return;
      }
      setImages((prev) => [...prev, data.url!]);
    } catch {
      setError("Không thể tải ảnh lúc mạng chậm. Bạn vẫn có thể gửi yêu cầu không kèm ảnh.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (customerName.trim().length < 2) {
      setError("Vui lòng nhập họ tên hoặc tên xưởng.");
      return;
    }
    if (!VN_PHONE_REGEX.test(normalizePhone(phone))) {
      setError("Số điện thoại Việt Nam chưa hợp lệ.");
      return;
    }
    if (!area.trim()) {
      setError("Vui lòng chọn khu vực.");
      return;
    }
    if (message.trim().length < 5) {
      setError("Vui lòng mô tả ngắn tình trạng máy hoặc nhu cầu (ít nhất 5 ký tự).");
      return;
    }

    const controllerAbort = new AbortController();
    const timeoutId = setTimeout(() => controllerAbort.abort(), 15000);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controllerAbort.signal,
        body: JSON.stringify({
          customerName: customerName.trim(),
          phone: normalizePhone(phone),
          email: email.trim(),
          companyName: companyName.trim(),
          area: area.trim(),
          serviceType,
          controller: controller.trim(),
          alarmCode: alarmCode.trim(),
          machineType: controller.trim(),
          images,
          message: message.trim(),
          website,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        requestCode?: string;
      };
      if (!res.ok || !data.success || !data.requestCode) {
        setError(data.error || "Chưa gửi được yêu cầu. Thông tin đã nhập vẫn được giữ nguyên.");
        return;
      }
      setRequestCode(data.requestCode);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setError("Yêu cầu quá thời gian chờ. Dữ liệu vẫn còn nguyên, bạn có thể bấm gửi lại.");
      } else {
        setError("Mất kết nối mạng. Dữ liệu đã nhập vẫn được giữ nguyên.");
      }
    } finally {
      clearTimeout(timeoutId);
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (requestCode) {
    return (
      <div className="bg-white border border-[#86EFAC] rounded-md p-6 space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={24} className="text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-2">
            <h3 className="text-lg font-bold text-[#14181D]">Đã tiếp nhận yêu cầu</h3>
            <p className="text-sm text-[#14181D]">
              Mã yêu cầu của bạn: <strong className="text-[#0B4F8A] tabular-nums">{requestCode}</strong>
            </p>
            <p className="text-sm text-[#525C69]">
              Bước tiếp theo: kỹ thuật viên sẽ kiểm tra thông tin và liên hệ qua số điện thoại bạn cung cấp. Nếu cần gấp, vui lòng gọi{" "}
              <a href={`tel:${SITE_CONFIG.phoneRaw}`} className="font-semibold text-[#0B4F8A] hover:underline tabular-nums">
                {SITE_CONFIG.phoneDisplay}
              </a>.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={`/tra-cuu-don?code=${encodeURIComponent(requestCode)}`}
                className="min-h-[44px] inline-flex items-center px-4 bg-[#0B4F8A] text-white text-sm font-semibold rounded-md hover:bg-[#083B67]"
              >
                Theo dõi trạng thái yêu cầu
              </Link>
              <Button
                variant="secondary"
                onClick={() => {
                  setRequestCode(null);
                  setMessage("");
                  setAlarmCode("");
                  setImages([]);
                }}
              >
                Gửi yêu cầu khác
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#D9DFE6] rounded-md p-5 sm:p-6 space-y-4"
      noValidate
    >
      <div className="sr-only" aria-hidden="true">
        <label htmlFor="quote-website">Website</label>
        <input
          id="quote-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          id="quote-name"
          label="Họ và tên / Tên xưởng"
          required
          placeholder="Nguyễn Văn A"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
        />
        <Input
          id="quote-phone"
          label="Số điện thoại"
          type="tel"
          required
          placeholder="0912258461"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select
          id="quote-area"
          label="Khu vực đặt máy"
          required
          value={area}
          onChange={(e) => setArea(e.target.value)}
        >
          {SITE_CONFIG.serviceAreas.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
          <option value="Tỉnh/Thành phố khác">Tỉnh/Thành phố khác</option>
        </Select>
        <Select
          id="quote-service"
          label="Hạng mục yêu cầu"
          required
          value={serviceType}
          onChange={(e) => setServiceType(e.target.value as ServiceType)}
        >
          <option value="sua-chua">Sửa chữa máy CNC</option>
          <option value="bao-duong">Bảo dưỡng định kỳ</option>
          <option value="linh-kien">Báo giá linh kiện / máy CNC</option>
          <option value="gia-cong">Gia công cơ khí</option>
          <option value="khac">Tư vấn kỹ thuật khác</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          id="quote-controller"
          label="Hệ điều khiển (không bắt buộc)"
          placeholder="Fanuc, Siemens, Mitsubishi, Yaskawa..."
          value={controller}
          onChange={(e) => setController(e.target.value)}
        />
        <Input
          id="quote-alarm"
          label="Mã lỗi Alarm (không bắt buộc)"
          placeholder="VD: SV0401, AL-20..."
          value={alarmCode}
          onChange={(e) => setAlarmCode(e.target.value)}
        />
      </div>

      <Textarea
        id="quote-message"
        label="Mô tả hiện tượng / nhu cầu"
        required
        placeholder="Mô tả lỗi máy đang gặp, mã linh kiện cần tìm hoặc thời điểm máy bắt đầu lỗi..."
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />

      {/* Compressed fault photo attachment */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#14181D]">
            Ảnh màn hình lỗi / tem máy (không bắt buộc, tối đa 3 ảnh)
          </span>
          <label className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold bg-white border border-[#B8C2CE] rounded-md cursor-pointer hover:bg-[#F1F4F8]">
            <ImagePlus size={15} aria-hidden="true" />
            {uploading ? "Đang nén & tải..." : "Chọn ảnh"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploading || images.length >= 3}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImagePick(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {images.map((url, idx) => (
              <div key={`${url}-${idx}`} className="inline-flex items-center gap-2 text-xs bg-[#F7F8FA] border border-[#D9DFE6] rounded px-2.5 py-1.5">
                <span className="tabular-nums">Ảnh {idx + 1} đã đính kèm</span>
                <button
                  type="button"
                  aria-label={`Gỡ ảnh ${idx + 1}`}
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[#991B1B] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] text-sm px-4 py-3 rounded-md">
          {error}
        </div>
      )}

      <Button
        type="submit"
        variant="buy"
        size="lg"
        loading={isSubmitting}
        loadingText="Đang gửi yêu cầu..."
        disabled={uploading}
        className="w-full sm:w-auto"
      >
        Gửi yêu cầu
      </Button>
    </form>
  );
}
