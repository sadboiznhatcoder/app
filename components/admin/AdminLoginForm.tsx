"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Shield } from "lucide-react";
import { Button, Input } from "@/components/ui/Primitives";
import { SITE_CONFIG } from "@/lib/site-config";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);
    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        setError(data.error || "Email hoặc mật khẩu không đúng.");
        return;
      }
      router.replace("/admin/dashboard");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#D9DFE6] rounded-md p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-11 h-11 mx-auto rounded-md bg-[#F1F4F8] border border-[#D9DFE6] flex items-center justify-center text-[#0B4F8A]">
            <Shield size={22} aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[#14181D]">Đăng nhập quản trị</h1>
          <p className="text-sm text-[#525C69]">
            {SITE_CONFIG.brandName} · Xác thực qua Supabase Auth
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="admin-email"
            label="Email quản trị"
            type="email"
            required
            autoComplete="email"
            placeholder="admin@tailieucnc.xyz"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            id="admin-password"
            label="Mật khẩu"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && (
            <div
              role="alert"
              className="bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] text-sm px-3.5 py-2.5 rounded-md"
            >
              {error}
            </div>
          )}

          <Button type="submit" size="lg" loading={loading} loadingText="Đang xác thực..." className="w-full">
            Đăng nhập
          </Button>
        </form>

        <div className="pt-2 border-t border-[#ECEFF3] text-center">
          <Link href="/" className="text-xs font-semibold text-[#0B4F8A] hover:underline">
            Quay về trang cửa hàng
          </Link>
        </div>
      </div>
    </div>
  );
}
