export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { getAccountingTaxSettings } from "@/lib/accounting-server";
import { normalizeAccountingTaxSettings, validateVnTaxCode } from "@/lib/tax-documents";

const prefixSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{2,6}$/, "Tiền tố chứng từ gồm 2–6 ký tự chữ in hoa hoặc số.");

const accountingSettingsSchema = z.object({
  sellerTaxCode: z
    .string()
    .trim()
    .max(20)
    .refine((v) => validateVnTaxCode(v), {
      message: "Mã số thuế Việt Nam phải gồm 10 số hoặc 10-3 số (VD: 0312345678 hoặc 0312345678-001).",
    }),
  priceIncludesVat: z.boolean(),
  defaultVatRate: z.union([z.literal(0), z.literal(8), z.literal(10)]),
  highValueThresholdVnd: z.number().int().min(1_000_000).max(500_000_000),
  requireCompanyInfoOverThreshold: z.boolean(),
  sequenceResetPeriod: z.enum(["monthly", "yearly", "continuous"]),
  orderDocPrefix: prefixSchema,
  inventoryInDocPrefix: prefixSchema,
  inventoryOutDocPrefix: prefixSchema,
  returnDocPrefix: prefixSchema,
  quoteDocPrefix: prefixSchema,
});

export async function GET() {
  const { admin, response } = await requireAdminApi("orders:read");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const { settings, migrationMissing } = await getAccountingTaxSettings(supabase);
  return NextResponse.json({
    success: true,
    settings,
    migrationMissing,
  });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  const { admin, response } = await requireAdminApi();
  if (response || !admin) return response;
  if (!hasPermission(admin.role, "settings:write") && !hasPermission(admin.role, "orders:reconcile")) {
    return NextResponse.json(
      { success: false, error: "Chỉ Chủ hệ thống hoặc Kế toán được phép chỉnh cấu hình thuế & chứng từ." },
      { status: 403 }
    );
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const parsed = accountingSettingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Cấu hình thuế & chứng từ chưa hợp lệ." },
      { status: 400 }
    );
  }

  const prefixes = [
    parsed.data.orderDocPrefix,
    parsed.data.inventoryInDocPrefix,
    parsed.data.inventoryOutDocPrefix,
    parsed.data.returnDocPrefix,
    parsed.data.quoteDocPrefix,
  ];
  if (new Set(prefixes).size !== prefixes.length) {
    return NextResponse.json(
      { success: false, error: "5 tiền tố chứng từ (bán hàng, nhập kho, xuất kho, hoàn trả, báo giá) không được trùng nhau." },
      { status: 400 }
    );
  }

  const { settings: beforeSettings } = await getAccountingTaxSettings(supabase);
  const nextSettings = normalizeAccountingTaxSettings(parsed.data);

  const { error } = await supabase.from("app_settings").upsert(
    {
      key: "accounting_tax_settings",
      value_json: nextSettings,
      description: "Cấu hình mã chứng từ kế toán, thuế GTGT mặc định và ngưỡng kiểm soát đơn >= 20 triệu.",
      updated_by: admin.userId,
    },
    { onConflict: "key" }
  );

  if (error) {
    return NextResponse.json(
      { success: false, error: "Chưa lưu được cấu hình thuế (kiểm tra migration 004/013 đã chạy chưa)." },
      { status: 500 }
    );
  }

  await recordAdminAudit({
    actor: admin,
    action: "accounting_settings.update",
    entityType: "app_settings",
    entityId: "accounting_tax_settings",
    before: beforeSettings,
    after: nextSettings,
  });

  return NextResponse.json({ success: true, settings: nextSettings });
}
