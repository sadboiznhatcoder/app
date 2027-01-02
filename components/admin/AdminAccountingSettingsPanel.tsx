"use client";

import React, { useEffect, useRef, useState } from "react";
import type { AccountingTaxSettings, SequenceResetPeriod, VatRateOption } from "@/lib/types";
import { formatVnd } from "@/lib/format";
import { DEFAULT_ACCOUNTING_TAX_SETTINGS, validateVnTaxCode } from "@/lib/tax-documents";
import { Button, Input, Select } from "@/components/ui/Primitives";

interface AdminAccountingSettingsPanelProps {
  canEdit: boolean;
  onNotice: (type: "ok" | "err", text: string) => void;
}

const RESET_PERIOD_LABELS: Record<SequenceResetPeriod, string> = {
  monthly: "Theo tháng (YYYYMM)",
  yearly: "Theo năm (YYYY)",
  continuous: "Liên tục (không reset)",
};

export function AdminAccountingSettingsPanel({
  canEdit,
  onNotice,
}: AdminAccountingSettingsPanelProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [settings, setSettings] = useState<AccountingTaxSettings>(DEFAULT_ACCOUNTING_TAX_SETTINGS);
  const lockRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/accounting-settings")
      .then((r) => r.json())
      .then((d: { success?: boolean; settings?: AccountingTaxSettings; migrationMissing?: boolean }) => {
        if (!active || !d.success || !d.settings) return;
        setSettings(d.settings);
        setMigrationMissing(Boolean(d.migrationMissing));
      })
      .catch(() => {
        // Keep safe VN defaults
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || lockRef.current) return;

    const cleanTax = settings.sellerTaxCode.trim();
    if (!validateVnTaxCode(cleanTax)) {
      onNotice("err", "Mã số thuế công ty phải gồm 10 số hoặc 10-3 số (hoặc để trống).");
      return;
    }

    const prefixes = [
      settings.orderDocPrefix.trim().toUpperCase(),
      settings.inventoryInDocPrefix.trim().toUpperCase(),
      settings.inventoryOutDocPrefix.trim().toUpperCase(),
      settings.returnDocPrefix.trim().toUpperCase(),
      settings.quoteDocPrefix.trim().toUpperCase(),
    ];
    if (prefixes.some((p) => !/^[A-Z0-9]{2,6}$/.test(p))) {
      onNotice("err", "Tiền tố chứng từ phải gồm 2–6 ký tự chữ hoa hoặc số.");
      return;
    }
    if (new Set(prefixes).size !== prefixes.length) {
      onNotice("err", "5 tiền tố chứng từ không được trùng nhau.");
      return;
    }

    lockRef.current = true;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/accounting-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settings,
          sellerTaxCode: cleanTax,
          orderDocPrefix: prefixes[0],
          inventoryInDocPrefix: prefixes[1],
          inventoryOutDocPrefix: prefixes[2],
          returnDocPrefix: prefixes[3],
          quoteDocPrefix: prefixes[4],
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        settings?: AccountingTaxSettings;
      };
      if (!res.ok || !data.success) {
        onNotice("err", data.error || "Chưa lưu được cấu hình thuế & chứng từ.");
        return;
      }
      if (data.settings) setSettings(data.settings);
      setMigrationMissing(false);
      onNotice("ok", "Đã lưu cấu hình mã chứng từ & thuế GTGT.");
    } catch {
      onNotice("err", "Lỗi kết nối khi lưu cấu hình thuế & chứng từ.");
    } finally {
      lockRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#D9DFE6] rounded-md p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs sm:text-sm text-[#525C69]">
          MST bán hàng:{" "}
          <strong className="text-[#14181D] tabular-nums">
            {settings.sellerTaxCode || "Chưa nhập (chờ kế toán điền)"}
          </strong>
          {" · "}
          <strong className="text-[#14181D]">
            {settings.priceIncludesVat ? "Giá gồm VAT" : "Giá chưa gồm VAT"} ({settings.defaultVatRate}%)
          </strong>
          {" · "}
          Số chứng từ: <strong className="text-[#14181D]">{RESET_PERIOD_LABELS[settings.sequenceResetPeriod]}</strong>
          {" · "}
          Ngưỡng công ty: <strong className="text-[#14181D] tabular-nums">{formatVnd(settings.highValueThresholdVnd)}</strong>
          {migrationMissing && (
            <span className="ml-2 text-[#991B1B]">(Cần chạy migration 013 để kích hoạt đầy đủ)</span>
          )}
        </div>
        <Button
          variant="secondary"
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-[36px] px-3 text-xs"
        >
          {open ? "Thu gọn" : canEdit ? "Cấu hình thuế & chứng từ" : "Xem cấu hình thuế"}
        </Button>
      </div>

      {open && (
        <form onSubmit={handleSave} className="space-y-4 pt-3 border-t border-[#ECEFF3]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              label="Mã số thuế công ty (bên bán)"
              placeholder="Để trống hoặc nhập 10 / 10-3 số"
              disabled={!canEdit}
              value={settings.sellerTaxCode}
              onChange={(e) => setSettings((s) => ({ ...s, sellerTaxCode: e.target.value }))}
            />
            <Select
              label="Chế độ giá niêm yết"
              disabled={!canEdit}
              value={settings.priceIncludesVat ? "true" : "false"}
              onChange={(e) => setSettings((s) => ({ ...s, priceIncludesVat: e.target.value === "true" }))}
            >
              <option value="true">Đã bao gồm VAT</option>
              <option value="false">Chưa gồm VAT (cộng thêm khi đặt)</option>
            </Select>
            <Select
              label="Thuế suất VAT mặc định"
              disabled={!canEdit}
              value={String(settings.defaultVatRate)}
              onChange={(e) =>
                setSettings((s) => ({ ...s, defaultVatRate: Number(e.target.value) as VatRateOption }))
              }
            >
              <option value="10">10% (phổ thông)</option>
              <option value="8">8% (giảm thuế GTGT)</option>
              <option value="0">0% (miễn / xuất khẩu)</option>
            </Select>
            <Select
              label="Chu kỳ đánh số chứng từ"
              disabled={!canEdit}
              value={settings.sequenceResetPeriod}
              onChange={(e) =>
                setSettings((s) => ({ ...s, sequenceResetPeriod: e.target.value as SequenceResetPeriod }))
              }
            >
              <option value="monthly">Theo tháng (BH-YYYYMM-0001)</option>
              <option value="yearly">Theo năm (BH-YYYY-0001)</option>
              <option value="continuous">Liên tục (BH-00001)</option>
            </Select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
            <Input
              label="Tiền tố bán hàng"
              disabled={!canEdit}
              maxLength={6}
              value={settings.orderDocPrefix}
              onChange={(e) => setSettings((s) => ({ ...s, orderDocPrefix: e.target.value.toUpperCase() }))}
            />
            <Input
              label="Tiền tố nhập kho"
              disabled={!canEdit}
              maxLength={6}
              value={settings.inventoryInDocPrefix}
              onChange={(e) => setSettings((s) => ({ ...s, inventoryInDocPrefix: e.target.value.toUpperCase() }))}
            />
            <Input
              label="Tiền tố xuất kho"
              disabled={!canEdit}
              maxLength={6}
              value={settings.inventoryOutDocPrefix}
              onChange={(e) => setSettings((s) => ({ ...s, inventoryOutDocPrefix: e.target.value.toUpperCase() }))}
            />
            <Input
              label="Tiền tố hoàn trả"
              disabled={!canEdit}
              maxLength={6}
              value={settings.returnDocPrefix}
              onChange={(e) => setSettings((s) => ({ ...s, returnDocPrefix: e.target.value.toUpperCase() }))}
            />
            <Input
              label="Tiền tố báo giá"
              disabled={!canEdit}
              maxLength={6}
              value={settings.quoteDocPrefix}
              onChange={(e) => setSettings((s) => ({ ...s, quoteDocPrefix: e.target.value.toUpperCase() }))}
            />
            <Input
              label="Ngưỡng kiểm soát (VND)"
              type="number"
              min={1_000_000}
              max={500_000_000}
              disabled={!canEdit}
              value={String(settings.highValueThresholdVnd)}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  highValueThresholdVnd: Number(e.target.value) || 20_000_000,
                }))
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#14181D] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={settings.requireCompanyInfoOverThreshold}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, requireCompanyInfoOverThreshold: e.target.checked }))
                }
                className="w-4 h-4 accent-[#0B4F8A]"
              />
              Bắt buộc Tên công ty & MST khi đơn đạt ngưỡng kiểm soát (đơn hủy vẫn giữ số chứng từ)
            </label>

            {canEdit && (
              <Button type="submit" loading={saving} loadingText="Đang lưu...">
                Lưu cấu hình thuế & chứng từ
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
