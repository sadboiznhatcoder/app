export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { getAccountingTaxSettings } from "@/lib/accounting-server";
import {
  buildOrderEinvoiceSnapshot,
  isValidInvoiceNumber,
  isValidInvoiceSeries,
  normalizeInvoiceNumber,
  normalizeInvoiceSeries,
  sanitizeEinvoiceLookupUrl,
} from "@/lib/einvoice";
import {
  dispatchEinvoiceToProvider,
  getOptionalIntegrationsStatus,
  isMissingMigration014Error,
} from "@/lib/einvoice-server";
import type { Order } from "@/lib/types";

const createEinvoiceSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("manual"),
    orderId: z.string().uuid(),
    provider: z.enum(["manual", "misa", "viettel", "vnpt", "bkav", "softdreams"]).default("manual"),
    invoiceSeries: z.string().trim().min(3, "Ký hiệu hóa đơn tối thiểu 3 ký tự").max(20),
    invoiceNumber: z.string().trim().min(1, "Vui lòng nhập số hóa đơn").max(24),
    lookupCode: z.string().trim().max(80).optional().default(""),
    lookupUrl: z.string().trim().max(400).optional().default(""),
    issuedAt: z.string().trim().max(40).optional(),
  }),
  z.object({
    mode: z.literal("provider"),
    orderId: z.string().uuid(),
    provider: z.enum(["misa", "viettel", "vnpt", "bkav", "softdreams"]),
  }),
]);

const cancelEinvoiceSchema = z.object({
  id: z.string().uuid(),
  cancelReason: z.string().trim().min(3, "Vui lòng nhập lý do hủy hóa đơn").max(300),
});

export async function GET(request: Request) {
  const { response } = await requireAdminApi("orders:read");
  if (response) return response;

  const integrations = getOptionalIntegrationsStatus();
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      {
        success: false,
        error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY.",
        integrations,
      },
      { status: 503 }
    );
  }

  const orderId = new URL(request.url).searchParams.get("orderId")?.trim() || "";
  if (orderId && !z.string().uuid().safeParse(orderId).success) {
    return NextResponse.json({ success: false, error: "Mã đơn hàng không hợp lệ." }, { status: 400 });
  }

  let query = supabase
    .from("einvoice_records")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (orderId) {
    query = query.eq("order_id", orderId);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingMigration014Error(error.message)) {
      return NextResponse.json({
        success: true,
        items: [],
        migrationMissing: true,
        integrations,
      });
    }
    return NextResponse.json(
      { success: false, error: "Không tải được danh sách hóa đơn điện tử.", integrations },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    items: data || [],
    migrationMissing: false,
    integrations,
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  const { admin, response } = await requireAdminApi();
  if (response || !admin) return response;

  if (!hasPermission(admin.role, "orders:reconcile") && !hasPermission(admin.role, "settings:write")) {
    return NextResponse.json(
      { success: false, error: "Chỉ Chủ hệ thống hoặc Kế toán được phép ghi nhận/phát hành HĐĐT." },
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

  const parsed = createEinvoiceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Thông tin hóa đơn chưa hợp lệ." },
      { status: 400 }
    );
  }

  const integrations = getOptionalIntegrationsStatus();
  if (parsed.data.mode === "provider" && !integrations.einvoiceProviderConfigured) {
    return NextResponse.json(
      {
        success: false,
        providerConfigured: false,
        error: "Cổng hóa đơn điện tử chưa cấu hình (EINVOICE_PROVIDER_WEBHOOK_URL). Tính năng phát hành tự động đang tắt.",
      },
      { status: 503 }
    );
  }

  const { data: orderData, error: orderError } = await supabase
    .from("orders")
    .select("*")
    .eq("id", parsed.data.orderId)
    .maybeSingle();

  if (orderError || !orderData) {
    return NextResponse.json({ success: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
  }

  const order = orderData as Order;
  if (order.status === "cancelled") {
    return NextResponse.json(
      { success: false, error: "Không phát hành hóa đơn cho đơn hàng đã hủy." },
      { status: 409 }
    );
  }

  const snapshot = buildOrderEinvoiceSnapshot(order);

  let invoiceSeries = "";
  let invoiceNumber = "";
  let lookupCode = "";
  let lookupUrl = "";
  let externalId = "";
  let issuedAtIso = new Date().toISOString();

  if (parsed.data.mode === "manual") {
    invoiceSeries = normalizeInvoiceSeries(parsed.data.invoiceSeries);
    invoiceNumber = normalizeInvoiceNumber(parsed.data.invoiceNumber);
    if (!isValidInvoiceSeries(invoiceSeries) || !isValidInvoiceNumber(invoiceNumber)) {
      return NextResponse.json(
        { success: false, error: "Ký hiệu hoặc số hóa đơn không hợp lệ." },
        { status: 400 }
      );
    }
    lookupCode = parsed.data.lookupCode.trim().slice(0, 80);
    if (parsed.data.lookupUrl.trim()) {
      const cleanUrl = sanitizeEinvoiceLookupUrl(parsed.data.lookupUrl);
      if (!cleanUrl) {
        return NextResponse.json(
          { success: false, error: "Liên kết tra cứu hóa đơn phải bắt đầu bằng https:// hoặc http://." },
          { status: 400 }
        );
      }
      lookupUrl = cleanUrl;
    }
    if (parsed.data.issuedAt) {
      const parsedDate = new Date(parsed.data.issuedAt);
      if (!Number.isNaN(parsedDate.getTime())) {
        issuedAtIso = parsedDate.toISOString();
      }
    }
  } else {
    const { settings: taxSettings } = await getAccountingTaxSettings(supabase);
    const dispatchRes = await dispatchEinvoiceToProvider({
      provider: parsed.data.provider,
      order,
      sellerTaxCode: taxSettings.sellerTaxCode,
    });
    if (!dispatchRes.ok) {
      return NextResponse.json(
        { success: false, providerConfigured: dispatchRes.configured, error: dispatchRes.error || "Không phát hành được HĐĐT." },
        { status: dispatchRes.configured ? 502 : 503 }
      );
    }
    invoiceSeries = dispatchRes.invoiceSeries;
    invoiceNumber = dispatchRes.invoiceNumber;
    lookupCode = dispatchRes.lookupCode;
    lookupUrl = dispatchRes.lookupUrl;
    externalId = dispatchRes.externalId;
    issuedAtIso = dispatchRes.issuedAt || issuedAtIso;
  }

  const { data: inserted, error: insertError } = await supabase
    .from("einvoice_records")
    .insert({
      order_id: order.id,
      order_code: order.order_code,
      document_no: order.document_no ?? null,
      provider: parsed.data.provider,
      status: "issued",
      invoice_series: invoiceSeries,
      invoice_number: invoiceNumber,
      lookup_code: lookupCode,
      lookup_url: lookupUrl,
      external_id: externalId,
      buyer_company_name: snapshot.buyerCompanyName,
      buyer_tax_code: snapshot.buyerTaxCode,
      buyer_address: snapshot.buyerAddress,
      buyer_email: snapshot.buyerEmail,
      subtotal_vnd: snapshot.subtotalVnd,
      vat_rate_pct: snapshot.vatRatePct,
      vat_amount_vnd: snapshot.vatAmountVnd,
      total_vnd: snapshot.totalVnd,
      issued_at: issuedAtIso,
      created_by: admin.userId,
      created_by_email: admin.email,
    })
    .select("*")
    .single();

  if (insertError) {
    if (isMissingMigration014Error(insertError.message)) {
      return NextResponse.json(
        { success: false, migrationMissing: true, error: "Chưa áp dụng migration 014 để lưu hóa đơn điện tử." },
        { status: 503 }
      );
    }
    if (insertError.message.includes("idx_einvoice_records_active_serial_unique")) {
      return NextResponse.json(
        { success: false, error: `Số hóa đơn ${invoiceSeries}-${invoiceNumber} đã tồn tại.` },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, error: "Không lưu được hồ sơ hóa đơn điện tử." },
      { status: 500 }
    );
  }

  await supabase
    .from("orders")
    .update({
      einvoice_status: "issued",
      einvoice_series: invoiceSeries,
      einvoice_number: invoiceNumber,
      einvoice_lookup_code: lookupCode || null,
      einvoice_lookup_url: lookupUrl || null,
      einvoice_issued_at: issuedAtIso,
    })
    .eq("id", order.id);

  await recordAdminAudit({
    actor: admin,
    action: "einvoice.issue",
    entityType: "einvoice_record",
    entityId: inserted.id,
    after: {
      orderCode: order.order_code,
      provider: parsed.data.provider,
      invoiceSeries,
      invoiceNumber,
      totalVnd: snapshot.totalVnd,
    },
    note: `Ghi nhận HĐĐT ${invoiceSeries} ${invoiceNumber} cho đơn ${order.order_code}`,
  });

  return NextResponse.json({ success: true, item: inserted }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  const { admin, response } = await requireAdminApi();
  if (response || !admin) return response;

  if (!hasPermission(admin.role, "orders:reconcile") && !hasPermission(admin.role, "settings:write")) {
    return NextResponse.json(
      { success: false, error: "Chỉ Chủ hệ thống hoặc Kế toán được phép hủy hồ sơ HĐĐT." },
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

  const parsed = cancelEinvoiceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu hủy hóa đơn chưa hợp lệ." },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await supabase
    .from("einvoice_records")
    .select("*")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (fetchError) {
    if (isMissingMigration014Error(fetchError.message)) {
      return NextResponse.json(
        { success: false, migrationMissing: true, error: "Chưa áp dụng migration 014." },
        { status: 503 }
      );
    }
    return NextResponse.json({ success: false, error: "Không đọc được hồ sơ hóa đơn." }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ success: false, error: "Không tìm thấy hồ sơ hóa đơn." }, { status: 404 });
  }
  if (existing.status === "cancelled") {
    return NextResponse.json({ success: false, error: "Hóa đơn này đã ở trạng thái hủy." }, { status: 409 });
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updateError } = await supabase
    .from("einvoice_records")
    .update({
      status: "cancelled",
      cancelled_at: nowIso,
      cancel_reason: parsed.data.cancelReason,
    })
    .eq("id", existing.id)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json({ success: false, error: "Không cập nhật được trạng thái hủy hóa đơn." }, { status: 500 });
  }

  await supabase
    .from("orders")
    .update({ einvoice_status: "cancelled" })
    .eq("id", existing.order_id);

  await recordAdminAudit({
    actor: admin,
    action: "einvoice.cancel",
    entityType: "einvoice_record",
    entityId: existing.id,
    before: { status: existing.status, invoiceSeries: existing.invoice_series, invoiceNumber: existing.invoice_number },
    after: { status: "cancelled", cancelReason: parsed.data.cancelReason },
    note: parsed.data.cancelReason,
  });

  return NextResponse.json({ success: true, item: updated });
}
