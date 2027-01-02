export const runtime = "nodejs";

import { createHash, randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizePhone, VN_PHONE_REGEX } from "@/lib/format";
import { notifyNewOrder } from "@/lib/notify";
import { getAccountingTaxSettings, isMissingMigration013Error, issueSequentialDocumentNumber } from "@/lib/accounting-server";
import {
  calculateOrderVatSummary,
  checkHighValueOrderPolicy,
  validateVnTaxCode,
} from "@/lib/tax-documents";

const orderItemSchema = z.object({
  id: z.number().int().positive(),
  quantity: z.number().int().positive().max(999),
});

const createOrderSchema = z.object({
  idempotencyKey: z.string().min(8).max(120),
  customerName: z.string().trim().min(2, "Vui lòng nhập họ tên (ít nhất 2 ký tự)").max(100),
  phone: z.string().trim().transform(normalizePhone).refine((v) => VN_PHONE_REGEX.test(v), {
    message: "Số điện thoại Việt Nam không hợp lệ (VD: 0912258461)",
  }),
  email: z.string().trim().email("Email không hợp lệ").max(160).optional().or(z.literal("")),
  address: z.string().trim().min(5, "Vui lòng nhập địa chỉ nhận hàng").max(400),
  companyName: z.string().trim().max(160).optional().or(z.literal("")),
  taxCode: z.string().trim().max(40).optional().or(z.literal("")),
  note: z.string().trim().max(500).optional().or(z.literal("")),
  // Honeypot field — bots fill this, humans leave it blank
  website: z.string().optional(),
  items: z.array(orderItemSchema).min(1, "Giỏ hàng trống").max(50),
});

function generateUnpredictableOrderCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(8);
  let suffix = "";
  for (let i = 0; i < 8; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `NAT-${suffix}`;
}

function mapRpcError(message: string): { status: number; userMessage: string } {
  if (message.includes("PENDING_LIMIT_PHONE")) {
    return { status: 429, userMessage: message.replace(/^.*PENDING_LIMIT_PHONE:\s*/, "") };
  }
  if (message.includes("PENDING_LIMIT_IP")) {
    return { status: 429, userMessage: message.replace(/^.*PENDING_LIMIT_IP:\s*/, "") };
  }
  if (message.includes("OUT_OF_STOCK")) {
    return { status: 409, userMessage: message.replace(/^.*OUT_OF_STOCK:\s*/, "") };
  }
  if (message.includes("CONTACT_PRICE_ONLY")) {
    return { status: 400, userMessage: message.replace(/^.*CONTACT_PRICE_ONLY:\s*/, "") };
  }
  if (message.includes("PRODUCT_NOT_FOUND")) {
    return { status: 404, userMessage: "Một hoặc nhiều sản phẩm không còn khả dụng." };
  }
  if (message.includes("INVALID_QUANTITY") || message.includes("EMPTY_CART")) {
    return { status: 400, userMessage: "Số lượng sản phẩm trong giỏ không hợp lệ." };
  }
  return { status: 500, userMessage: "Không thể tạo đơn hàng lúc này. Vui lòng thử lại hoặc liên hệ trực tiếp." };
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit("order", ip, 8, 60);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: "Bạn thao tác hơi nhanh. Vui lòng đợi 1 phút rồi thử lại." },
        { status: 429 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 }
      );
    }

    const parsed = createOrderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Thông tin đặt hàng chưa hợp lệ." },
        { status: 400 }
      );
    }

    // Silent honeypot rejection
    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      return NextResponse.json(
        { success: false, error: "Không thể xử lý yêu cầu." },
        { status: 400 }
      );
    }

    if (parsed.data.taxCode && !validateVnTaxCode(parsed.data.taxCode)) {
      return NextResponse.json(
        { success: false, error: "Mã số thuế chưa đúng định dạng Việt Nam (10 số hoặc 10-3 số)." },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { success: false, error: "Hệ thống đặt hàng đang bảo trì cấu hình. Vui lòng liên hệ qua điện thoại hoặc Zalo." },
        { status: 503 }
      );
    }

    // Deduplicate requested items by product id
    const mergedMap = new Map<number, number>();
    for (const item of parsed.data.items) {
      mergedMap.set(item.id, (mergedMap.get(item.id) ?? 0) + item.quantity);
    }
    const rpcItems = Array.from(mergedMap.entries()).map(([product_id, quantity]) => ({
      product_id,
      quantity,
    }));

    const { settings: taxSettings } = await getAccountingTaxSettings(supabaseAdmin);

    // Pre-fetch product prices & optional vat_rate_pct for VAT calculation and >= threshold check
    const productIds = rpcItems.map((i) => i.product_id);
    let prodRows: Array<{
      id: number;
      price_vnd: number | null;
      is_contact_price: boolean | null;
      vat_rate_pct: number | null;
    }> = [];

    const prodLookupRes = await supabaseAdmin
      .from("products")
      .select("id, price_vnd, is_contact_price, vat_rate_pct")
      .in("id", productIds);

    if (prodLookupRes.error && isMissingMigration013Error(prodLookupRes.error.message)) {
      const retry = await supabaseAdmin
        .from("products")
        .select("id, price_vnd, is_contact_price")
        .in("id", productIds);
      prodRows = (retry.data || []).map((row) => ({ ...row, vat_rate_pct: null }));
    } else {
      prodRows = (prodLookupRes.data || []) as typeof prodRows;
    }

    const prodMap = new Map<number, { price_vnd: number; is_contact_price: boolean; vat_rate_pct: number | null }>();
    for (const row of prodRows) {
      prodMap.set(row.id, {
        price_vnd: Number(row.price_vnd ?? 0),
        is_contact_price: Boolean(row.is_contact_price),
        vat_rate_pct: row.vat_rate_pct === null || row.vat_rate_pct === undefined ? null : Number(row.vat_rate_pct),
      });
    }

    const canEstimateTotal =
      rpcItems.length > 0 &&
      rpcItems.every((i) => {
        const p = prodMap.get(i.product_id);
        return p && !p.is_contact_price && p.price_vnd > 0;
      });

    const vatLines = canEstimateTotal
      ? rpcItems.map((i) => {
          const p = prodMap.get(i.product_id)!;
          return {
            baseTotalVnd: p.price_vnd * i.quantity,
            productVatRatePct: p.vat_rate_pct,
          };
        })
      : [];

    const preVatSummary = canEstimateTotal
      ? calculateOrderVatSummary(vatLines, taxSettings)
      : null;

    if (preVatSummary) {
      const highValueCheck = checkHighValueOrderPolicy({
        totalVnd: preVatSummary.totalVnd,
        companyName: parsed.data.companyName,
        taxCode: parsed.data.taxCode,
        settings: taxSettings,
      });
      if (highValueCheck.missingFields.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Đơn hàng từ ${taxSettings.highValueThresholdVnd.toLocaleString("vi-VN")} đ cần bổ sung ${highValueCheck.missingFields.join(" và ")} để đối soát hóa đơn.`,
          },
          { status: 400 }
        );
      }
    }

    const orderCode = generateUnpredictableOrderCode();
    const clientIpHash = ip && ip !== "unknown"
      ? createHash("sha256").update(`nat-order-ip:${ip}`).digest("hex")
      : null;

    const baseArgs = {
      p_idempotency_key: parsed.data.idempotencyKey,
      p_order_code: orderCode,
      p_customer_name: parsed.data.customerName,
      p_phone: parsed.data.phone,
      p_email: parsed.data.email || "",
      p_address: parsed.data.address,
      p_company_name: parsed.data.companyName || "",
      p_tax_code: parsed.data.taxCode || "",
      p_note: parsed.data.note || "",
      p_items: rpcItems,
    };

    let { data, error } = await supabaseAdmin.rpc("create_order_atomic_v2", {
      ...baseArgs,
      p_client_ip_hash: clientIpHash,
    });

    // Safe fallback if migration 005 has not been applied on the database yet
    if (error?.message?.includes("create_order_atomic_v2")) {
      const retry = await supabaseAdmin.rpc("create_order_atomic", baseArgs);
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      const mapped = mapRpcError(error?.message || "");
      return NextResponse.json(
        { success: false, error: mapped.userMessage },
        { status: mapped.status }
      );
    }

    const result = data as {
      duplicate: boolean;
      order_code: string;
      transfer_content: string;
      total_amount: number;
      status: string;
      expires_at?: string | null;
    };

    let documentNo: string | null = null;
    const rpcTotal = Number(result.total_amount);
    const vatSummary =
      preVatSummary ??
      calculateOrderVatSummary([{ baseTotalVnd: rpcTotal }], taxSettings);
    let finalTotalVnd = rpcTotal;
    let finalSubtotalVnd = vatSummary.subtotalVnd;
    let finalVatAmountVnd = vatSummary.vatAmountVnd;
    let finalVatRatePct = vatSummary.vatRatePct;
    let finalPriceIncludesVat = vatSummary.priceIncludesVat;

    if (!result.duplicate) {
      documentNo = await issueSequentialDocumentNumber(supabaseAdmin, "order", taxSettings);
      if (!taxSettings.priceIncludesVat && vatSummary.totalVnd > rpcTotal) {
        finalTotalVnd = vatSummary.totalVnd;
      }

      const updatePayload: Record<string, unknown> = {
        subtotal_vnd: finalSubtotalVnd,
        vat_amount_vnd: finalVatAmountVnd,
        vat_rate_pct: finalVatRatePct,
        price_includes_vat: finalPriceIncludesVat,
      };
      if (documentNo) {
        updatePayload.document_no = documentNo;
      }
      if (finalTotalVnd !== rpcTotal) {
        updatePayload.total_vnd = finalTotalVnd;
      }

      // Best-effort snapshot: gracefully skip if migration 013 hasn't been applied yet
      await supabaseAdmin
        .from("orders")
        .update(updatePayload)
        .eq("order_code", result.order_code);

      await notifyNewOrder({
        orderCode: result.order_code,
        totalAmount: finalTotalVnd,
        itemCount: rpcItems.length,
        hasCompanyInvoice: Boolean(parsed.data.companyName),
      });
    } else {
      const { data: existingOrder } = await supabaseAdmin
        .from("orders")
        .select("document_no, subtotal_vnd, vat_amount_vnd, vat_rate_pct, price_includes_vat, total_vnd")
        .eq("order_code", result.order_code)
        .maybeSingle();

      if (existingOrder) {
        documentNo = existingOrder.document_no ?? null;
        if (typeof existingOrder.total_vnd === "number") finalTotalVnd = existingOrder.total_vnd;
        if (typeof existingOrder.subtotal_vnd === "number") finalSubtotalVnd = existingOrder.subtotal_vnd;
        if (typeof existingOrder.vat_amount_vnd === "number") finalVatAmountVnd = existingOrder.vat_amount_vnd;
        if (typeof existingOrder.vat_rate_pct === "number") {
          finalVatRatePct = existingOrder.vat_rate_pct as 0 | 8 | 10;
        }
        if (typeof existingOrder.price_includes_vat === "boolean") {
          finalPriceIncludesVat = existingOrder.price_includes_vat;
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        duplicate: Boolean(result.duplicate),
        orderCode: result.order_code,
        documentNo,
        transferContent: result.transfer_content,
        totalAmount: finalTotalVnd,
        subtotalVnd: finalSubtotalVnd,
        vatAmountVnd: finalVatAmountVnd,
        vatRatePct: finalVatRatePct,
        priceIncludesVat: finalPriceIncludesVat,
        status: result.status,
        expiresAt: result.expires_at ?? null,
      },
      { status: result.duplicate ? 200 : 201 }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Có lỗi xảy ra khi xử lý đơn hàng. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
