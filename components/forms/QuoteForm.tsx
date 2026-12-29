"use client";

import React, { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { normalizePhone, VN_PHONE_REGEX } from "@/lib/format";
import { Button, Input, Select, Textarea } from "@/components/ui/Primitives";

type ServiceType = "sua-chua" | "bao-duong" | "gia-cong" | "linh-kien" | "khac";

interface QuoteFormProps {
  defaultServiceType?: ServiceType;
  defaultMessage?: string;
}

export function QuoteForm({ defaultServiceType = "sua-chua", defaultMessage = "" }: QuoteFormProps) {
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [serviceType, setServiceType] = useState<ServiceType>(defaultServiceType);
  const [machineType, setMachineType] = useState("");
  const [message, setMessage] = useState(defaultMessage);
  const [website, setWebsite] = useState(""); // honeypot

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestCode, setRequestCode] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (customerName.trim().length < 2) {
      setError("Vui lòng nhập họ tên hoặc tên xưởng.");
      return;
    }
    if (!VN_PHONE_REGEX.test(normalizePhone(phone))) {
      setError("Số điện thoại Việt Nam chưa hợp lệ.");
      return;
    }
    if (message.trim().length < 10) {
      setError("Vui lòng mô tả nhu cầu ít nhất 10 ký tự.");
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          customerName: customerName.trim(),
          phone: normalizePhone(phone),
          email: email.trim(),
          companyName: companyName.trim(),
          serviceType,
          machineType: machineType.trim(),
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
        setError(data.error || "Chưa gửi được yêu cầu. Vui lòng thử lại.");
        return;
      }
      setRequestCode(data.requestCode);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setError("Yêu cầu quá thời gian chờ. Vui lòng thử lại.");
      } else {
        setError("Mất kết nối mạng. Vui lòng thử lại sau.");
      }
    } finally {
      clearTimeout(timeoutId);
      setIsSubmitting(false);
    }
  };

  if (requestCode) {
    return (
      <div className="bg-white border border-[#86EFAC] rounded-md p-6 space-y-3">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={24} className="text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-[#14181D]">Đã tiếp nhận yêu cầu báo giá</h3>
            <p className="text-sm text-[#525C69]">
              Mã yêu cầu của bạn: <strong className="text-[#0B4F8A] tabular-nums">{requestCode}</strong>. Đội ngũ kỹ thuật sẽ liên hệ qua số điện thoại bạn cung cấp.
            </p>
            <div className="pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setRequestCode(null);
                  setMessage("");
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
          label="Họ và tên / Người liên hệ"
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
        <Input
          id="quote-email"
          label="Email (không bắt buộc)"
          type="email"
          placeholder="you@congty.vn"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          id="quote-company"
          label="Công ty / Xưởng sản xuất"
          placeholder="Tên đơn vị"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
        <Input
          id="quote-machine"
          label="Loại máy / Hệ điều khiển"
          placeholder="VD: Phay Fanuc 0i-MF, Siemens..."
          value={machineType}
          onChange={(e) => setMachineType(e.target.value)}
        />
      </div>

      <Textarea
        id="quote-message"
        label="Nội dung chi tiết / Mã lỗi"
        required
        placeholder="Mô tả tình trạng máy, mã lỗi (alarm), mã linh kiện hoặc yêu cầu kỹ thuật..."
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />

      {error && (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] text-sm px-4 py-3 rounded-md">
          {error}
        </div>
      )}

      <Button type="submit" size="lg" disabled={isSubmitting} className="w-full sm:w-auto">
        {isSubmitting ? "Đang gửi yêu cầu..." : "Gửi yêu cầu báo giá"}
      </Button>
    </form>
  );
}
