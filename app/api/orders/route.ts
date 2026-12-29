export const runtime = "nodejs";

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizePhone, VN_PHONE_REGEX } from "@/lib/format";
import { notifyNewOrder } from "@/lib/notify";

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

    const orderCode = generateUnpredictableOrderCode();

    const { data, error } = await supabaseAdmin.rpc("create_order_atomic", {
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
    });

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
    };

    if (!result.duplicate) {
      await notifyNewOrder({
        orderCode: result.order_code,
        totalAmount: Number(result.total_amount),
        itemCount: rpcItems.length,
        hasCompanyInvoice: Boolean(parsed.data.companyName),
      });
    }

    return NextResponse.json(
      {
        success: true,
        duplicate: Boolean(result.duplicate),
        orderCode: result.order_code,
        transferContent: result.transfer_content,
        totalAmount: Number(result.total_amount),
        status: result.status,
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
