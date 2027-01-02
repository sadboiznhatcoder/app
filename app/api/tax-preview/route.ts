export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getAccountingTaxSettings, isMissingMigration013Error } from "@/lib/accounting-server";
import {
  calculateOrderVatSummary,
  DEFAULT_ACCOUNTING_TAX_SETTINGS,
} from "@/lib/tax-documents";

const previewSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.number().int().positive(),
        quantity: z.number().int().positive().max(999),
      })
    )
    .max(50),
});

function toPublicRules(settings: typeof DEFAULT_ACCOUNTING_TAX_SETTINGS) {
  return {
    priceIncludesVat: settings.priceIncludesVat,
    defaultVatRate: settings.defaultVatRate,
    highValueThresholdVnd: settings.highValueThresholdVnd,
    requireCompanyInfoOverThreshold: settings.requireCompanyInfoOverThreshold,
  };
}

export async function GET() {
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({
      success: true,
      rules: toPublicRules(DEFAULT_ACCOUNTING_TAX_SETTINGS),
    });
  }

  const { settings } = await getAccountingTaxSettings(supabase);
  return NextResponse.json({
    success: true,
    rules: toPublicRules(settings),
  });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const allowed = await checkRateLimit("tax-preview", ip, 30, 60);
  if (!allowed) {
    return NextResponse.json(
      { success: false, error: "Quá nhiều lượt tính thuế. Vui lòng thử lại sau ít giây." },
      { status: 429 }
    );
  }

  const parsed = previewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Danh sách sản phẩm tạm tính chưa hợp lệ." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({
      success: true,
      rules: toPublicRules(DEFAULT_ACCOUNTING_TAX_SETTINGS),
      summary: null,
      requiresCompanyInvoice: false,
    });
  }

  const { settings } = await getAccountingTaxSettings(supabase);
  const merged = new Map<number, number>();
  for (const item of parsed.data.items) {
    merged.set(item.id, (merged.get(item.id) ?? 0) + item.quantity);
  }

  if (merged.size === 0) {
    const emptySummary = calculateOrderVatSummary([], settings);
    return NextResponse.json({
      success: true,
      rules: toPublicRules(settings),
      summary: emptySummary,
      requiresCompanyInvoice: false,
    });
  }

  const productIds = Array.from(merged.keys());
  let prodRows: Array<{
    id: number;
    price_vnd: number | null;
    is_contact_price: boolean | null;
    vat_rate_pct: number | null;
  }> = [];

  const prodRes = await supabase
    .from("products")
    .select("id, price_vnd, is_contact_price, vat_rate_pct")
    .in("id", productIds);

  if (prodRes.error && isMissingMigration013Error(prodRes.error.message)) {
    const retry = await supabase
      .from("products")
      .select("id, price_vnd, is_contact_price")
      .in("id", productIds);
    prodRows = (retry.data || []).map((r) => ({ ...r, vat_rate_pct: null }));
  } else {
    prodRows = (prodRes.data || []) as typeof prodRows;
  }

  const prodMap = new Map<number, { price_vnd: number; is_contact_price: boolean; vat_rate_pct: number | null }>();
  for (const row of prodRows) {
    prodMap.set(row.id, {
      price_vnd: Number(row.price_vnd ?? 0),
      is_contact_price: Boolean(row.is_contact_price),
      vat_rate_pct: row.vat_rate_pct === null || row.vat_rate_pct === undefined ? null : Number(row.vat_rate_pct),
    });
  }

  const lines: Array<{ baseTotalVnd: number; productVatRatePct?: number | null }> = [];
  for (const [id, qty] of merged.entries()) {
    const p = prodMap.get(id);
    if (p && !p.is_contact_price && p.price_vnd > 0) {
      lines.push({
        baseTotalVnd: p.price_vnd * qty,
        productVatRatePct: p.vat_rate_pct,
      });
    }
  }

  const summary = calculateOrderVatSummary(lines, settings);
  const requiresCompanyInvoice =
    settings.requireCompanyInfoOverThreshold &&
    summary.totalVnd >= settings.highValueThresholdVnd;

  return NextResponse.json({
    success: true,
    rules: toPublicRules(settings),
    summary,
    requiresCompanyInvoice,
  });
}
