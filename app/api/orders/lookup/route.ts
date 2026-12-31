export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizePhone, VN_PHONE_REGEX } from "@/lib/format";

const lookupSchema = z.object({
  orderCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(NAT|SC|BG)-[A-Z0-9]{4,12}$/, "Mã không đúng định dạng (VD: NAT-AB12CD34 hoặc SC-AB12CD)"),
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

    // Branch 1: Repair / Quote request lookup (SC- / BG-)
    if (code.startsWith("SC-") || code.startsWith("BG-")) {
      let quote: {
        request_code: string;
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
        .select("request_code, phone, service_type, area, controller, alarm_code, machine_type, status, created_at, updated_at")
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

    // Branch 2: Order lookup (NAT-)
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select("id, order_code, phone, status, total_vnd, total_amount, transfer_content, items, created_at, updated_at")
      .eq("order_code", code)
      .maybeSingle();

    if (error || !order || normalizePhone(String(order.phone || "")) !== parsed.data.phone) {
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
        status: order.status,
        totalAmount,
        transferContent: order.transfer_content,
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
