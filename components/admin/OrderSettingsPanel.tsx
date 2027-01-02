"use client";

import React, { useEffect, useState } from "react";
import type { OrderSettings } from "@/lib/types";
import { Button, Input } from "@/components/ui/Primitives";

interface OrderSettingsPanelProps {
  onNotice: (type: "ok" | "err", text: string) => void;
}

const DEFAULT_SETTINGS: OrderSettings = {
  pendingOrderTtlMinutes: 45,
  maxPendingOrdersPerPhone: 3,
  maxPendingOrdersPerIp: 5,
};

export function OrderSettingsPanel({ onNotice }: OrderSettingsPanelProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<OrderSettings>(DEFAULT_SETTINGS);
  const [migrationMissing, setMigrationMissing] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d: { settings?: OrderSettings; migrationMissing?: boolean }) => {
        if (!active || !d.settings) return;
        setSettings(d.settings);
        setMigrationMissing(Boolean(d.migrationMissing));
      })
      .catch(() => {
        // keep defaults
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = (await res.json()) as { success?: boolean; error?: string; settings?: OrderSettings };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Chưa lưu được cấu hình đơn hàng.");
        return;
      }
      if (data.settings) setSettings(data.settings);
      setMigrationMissing(false);
      onNotice("ok", `Đã lưu cấu hình: giữ đơn ${settings.pendingOrderTtlMinutes} phút.`);
    } catch {
      onNotice("err", "Lỗi kết nối khi lưu cấu hình.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#D9DFE6] rounded-md p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs sm:text-sm text-[#525C69]">
          Giữ kho đơn chờ: <strong className="text-[#14181D] tabular-nums">{settings.pendingOrderTtlMinutes} phút</strong>
          {" · "}Tối đa/SĐT: <strong className="text-[#14181D] tabular-nums">{settings.maxPendingOrdersPerPhone}</strong>
          {" · "}Tối đa/IP: <strong className="text-[#14181D] tabular-nums">{settings.maxPendingOrdersPerIp}</strong>
          {migrationMissing && (
            <span className="ml-2 text-[#991B1B]">(Cần chạy migration 004 để lưu)</span>
          )}
        </div>
        <Button variant="secondary" type="button" onClick={() => setOpen((v) => !v)} className="min-h-[36px] px-3 text-xs">
          {open ? "Thu gọn" : "Cấu hình giữ kho"}
        </Button>
      </div>

      {open && (
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end pt-2 border-t border-[#ECEFF3]">
          <Input
            label="Thời hạn pending (phút)"
            type="number"
            min={5}
            max={1440}
            required
            value={String(settings.pendingOrderTtlMinutes)}
            onChange={(e) =>
              setSettings((s) => ({ ...s, pendingOrderTtlMinutes: Number(e.target.value) || 45 }))
            }
          />
          <Input
            label="Đơn pending tối đa / SĐT"
            type="number"
            min={1}
            max={20}
            required
            value={String(settings.maxPendingOrdersPerPhone)}
            onChange={(e) =>
              setSettings((s) => ({ ...s, maxPendingOrdersPerPhone: Number(e.target.value) || 3 }))
            }
          />
          <Input
            label="Đơn pending tối đa / IP"
            type="number"
            min={1}
            max={50}
            required
            value={String(settings.maxPendingOrdersPerIp)}
            onChange={(e) =>
              setSettings((s) => ({ ...s, maxPendingOrdersPerIp: Number(e.target.value) || 5 }))
            }
          />
          <Button type="submit" disabled={saving}>
            {saving ? "Đang lưu..." : "Lưu cấu hình"}
          </Button>
        </form>
      )}
    </div>
  );
}
