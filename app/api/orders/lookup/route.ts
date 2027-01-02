export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizePhone, VN_PHONE_REGEX } from "@/lib/format";
import { sanitizeEinvoiceLookupUrl } from "@/lib/einvoice";

const lookupSchema = z.object({
  orderCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^(?:NAT-[A-Z0-9]{4,12}|(?:SC|BG)-[A-Z0-9]{4,12}|[A-Z0-9]{2,6}-(?:\d{4,6}-)?\d{4,5})$/,
      "Mã không đúng định dạng (VD: NAT-AB12CD34, BH-202612-0001 hoặc SC-AB12CD)"
    ),
  phone: z.string().trim().transform(normalizePhone).refine((v) => VN_PHONE_REGEX.test(v), {
    message: "Số điện thoại không hợp lệ",
  }),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit("lookup", ip, 12, 60);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: "Bạn tra cứu quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại." },
        { status: 429 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Dữ liệu tra cứu không hợp lệ." }, { status: 400 });
    }

    const parsed = lookupSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Thông tin tra cứu chưa đúng." },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { success: false, error: "Hệ thống tra cứu đang bảo trì. Vui lòng liên hệ trực tiếp." },
        { status: 503 }
      );
    }

    const code = parsed.data.orderCode;
    const isSequentialDocNo = /^[A-Z0-9]{2,6}-(?:\d{4,6}-)?\d{4,5}$/.test(code);

    // Branch 1: Repair / Quote request lookup (SC- / BG- request_code)
    if ((code.startsWith("SC-") || code.startsWith("BG-")) && !isSequentialDocNo) {
      let quote: {
        request_code: string;
        document_no?: string | null;
        phone: string | null;
        service_type: string;
        area?: string | null;
        controller?: string | null;
        alarm_code?: string | null;
        machine_type: string | null;
        status: string;
        created_at: string;
        updated_at: string;
      } | null = null;
      let quoteError: { message?: string } | null = null;

      const fullRes = await supabaseAdmin
        .from("quote_requests")
        .select(
          "request_code, document_no, phone, service_type, area, controller, alarm_code, machine_type, status, created_at, updated_at"
        )
        .eq("request_code", code)
        .maybeSingle();

      quote = fullRes.data;
      quoteError = fullRes.error;

      if (quoteError?.message?.includes("column")) {
        const fallbackRes = await supabaseAdmin
          .from("quote_requests")
          .select("request_code, phone, service_type, machine_type, status, created_at, updated_at")
          .eq("request_code", code)
          .maybeSingle();
        quote = fallbackRes.data;
        quoteError = fallbackRes.error;
      }

      if (quoteError || !quote || normalizePhone(String(quote.phone || "")) !== parsed.data.phone) {
        return NextResponse.json(
          { success: false, error: "Không tìm thấy yêu cầu khớp với mã và số điện thoại." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        kind: "quote",
        quote: {
          requestCode: quote.request_code,
          documentNo: quote.document_no ?? null,
          serviceType: quote.service_type,
          area: quote.area || "",
          controller: quote.controller || quote.machine_type || "",
          alarmCode: quote.alarm_code || "",
          status: quote.status,
          createdAt: quote.created_at,
          updatedAt: quote.updated_at,
        },
      });
    }

    // Branch 2: Order lookup (NAT- order_code or sequential document_no e.g. BH-202612-0001)
    interface LookupOrderRow {
      id: string;
      order_code: string;
      document_no?: string | null;
      phone: string | null;
      status: string;
      total_vnd: number | null;
      total_amount: number | string;
      subtotal_vnd?: number | null;
      vat_amount_vnd?: number | null;
      vat_rate_pct?: number | null;
      price_includes_vat?: boolean | null;
      einvoice_status?: string | null;
      einvoice_series?: string | null;
      einvoice_number?: string | null;
      einvoice_lookup_code?: string | null;
      einvoice_lookup_url?: string | null;
      einvoice_issued_at?: string | null;
      transfer_content: string;
      items: unknown;
      expires_at?: string | null;
      cancelled_at?: string | null;
      created_at: string;
      updated_at: string;
    }
    let order: LookupOrderRow | null = null;
    let orderError: { message?: string } | null = null;

    const m014Cols: string =
      "id, order_code, document_no, phone, status, total_vnd, total_amount, subtotal_vnd, vat_amount_vnd, vat_rate_pct, price_includes_vat, einvoice_status, einvoice_series, einvoice_number, einvoice_lookup_code, einvoice_lookup_url, einvoice_issued_at, transfer_content, items, expires_at, cancelled_at, created_at, updated_at";
    const m013Cols: string =
      "id, order_code, document_no, phone, status, total_vnd, total_amount, subtotal_vnd, vat_amount_vnd, vat_rate_pct, price_includes_vat, transfer_content, items, expires_at, cancelled_at, created_at, updated_at";
    const matchColumn = isSequentialDocNo ? "document_no" : "order_code";

    const fullOrderRes = await supabaseAdmin
      .from("orders")
      .select(m014Cols)
      .eq(matchColumn, code)
      .maybeSingle();

    order = (fullOrderRes.data as LookupOrderRow | null) ?? null;
    orderError = fullOrderRes.error;

    if (orderError?.message?.includes("column")) {
      const m013Res = await supabaseAdmin
        .from("orders")
        .select(m013Cols)
        .eq(matchColumn, code)
        .maybeSingle();
      order = (m013Res.data as LookupOrderRow | null) ?? null;
      orderError = m013Res.error;

      if (orderError?.message?.includes("column")) {
        const retryRes = await supabaseAdmin
          .from("orders")
          .select("id, order_code, phone, status, total_vnd, total_amount, transfer_content, items, created_at, updated_at")
          .eq("order_code", code)
          .maybeSingle();
        order = (retryRes.data as LookupOrderRow | null) ?? null;
        orderError = retryRes.error;
      }
    }

    if (orderError || !order || normalizePhone(String(order.phone || "")) !== parsed.data.phone) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại." },
        { status: 404 }
      );
    }

    const { data: history } = await supabaseAdmin
      .from("order_status_history")
      .select("old_status, new_status, note, created_at")
      .eq("order_id", order.id)
      .order("created_at", { ascending: true });

    const totalAmount =
      typeof order.total_vnd === "number" ? order.total_vnd : Math.round(Number(order.total_amount));

    return NextResponse.json({
      success: true,
      kind: "order",
      order: {
        orderCode: order.order_code,
        documentNo: order.document_no ?? null,
        status: order.status,
        totalAmount,
        subtotalVnd: typeof order.subtotal_vnd === "number" ? order.subtotal_vnd : null,
        vatAmountVnd: typeof order.vat_amount_vnd === "number" ? order.vat_amount_vnd : null,
        vatRatePct: typeof order.vat_rate_pct === "number" ? order.vat_rate_pct : null,
        priceIncludesVat: typeof order.price_includes_vat === "boolean" ? order.price_includes_vat : null,
        einvoice:
          order.einvoice_status === "issued" && order.einvoice_number
            ? {
                status: order.einvoice_status,
                series: order.einvoice_series || "",
                number: order.einvoice_number || "",
                lookupCode: order.einvoice_lookup_code || "",
                lookupUrl: sanitizeEinvoiceLookupUrl(order.einvoice_lookup_url),
                issuedAt: order.einvoice_issued_at || null,
              }
            : null,
        transferContent: order.transfer_content,
        expiresAt: order.expires_at ?? null,
        cancelledAt: order.cancelled_at ?? null,
        createdAt: order.created_at,
        updatedAt: order.updated_at,
        items: Array.isArray(order.items) ? order.items : [],
        history: (history || []).map((h) => ({
          status: h.new_status,
          note: h.note || "",
          createdAt: h.created_at,
        })),
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Không thể tra cứu lúc này. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
