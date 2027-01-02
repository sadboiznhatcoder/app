export const runtime = "nodejs";

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizePhone, VN_PHONE_REGEX } from "@/lib/format";
import { notifyNewQuote } from "@/lib/notify";
import { isSafeUrl } from "@/lib/sanitize";
import { getAccountingTaxSettings, issueSequentialDocumentNumber } from "@/lib/accounting-server";

const quoteSchema = z.object({
  customerName: z.string().trim().min(2, "Vui lòng nhập họ tên hoặc tên xưởng").max(120),
  phone: z.string().trim().transform(normalizePhone).refine((v) => VN_PHONE_REGEX.test(v), {
    message: "Số điện thoại Việt Nam không hợp lệ",
  }),
  email: z.string().trim().email("Email không hợp lệ").max(160).optional().or(z.literal("")),
  companyName: z.string().trim().max(160).optional().or(z.literal("")),
  area: z.string().trim().min(2, "Vui lòng chọn hoặc nhập khu vực").max(100).optional().or(z.literal("")),
  serviceType: z.enum(["sua-chua", "bao-duong", "gia-cong", "linh-kien", "khac"]),
  controller: z.string().trim().max(80).optional().or(z.literal("")),
  alarmCode: z.string().trim().max(80).optional().or(z.literal("")),
  machineType: z.string().trim().max(120).optional().or(z.literal("")),
  images: z
    .array(z.string().trim().refine((u) => isSafeUrl(u), "URL ảnh không hợp lệ"))
    .max(3)
    .optional()
    .default([]),
  message: z.string().trim().min(5, "Vui lòng mô tả ngắn nhu cầu (ít nhất 5 ký tự)").max(2000),
  website: z.string().optional(), // honeypot
});

function generateRequestCode(serviceType: string): string {
  const prefix = serviceType === "sua-chua" ? "SC" : "BG";
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}-${suffix}`;
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit("quote", ip, 6, 300);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: "Bạn đã gửi nhiều yêu cầu. Vui lòng thử lại sau ít phút." },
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

    const parsed = quoteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Thông tin chưa hợp lệ." },
        { status: 400 }
      );
    }

    if (parsed.data.website && parsed.data.website.trim().length > 0) {
      return NextResponse.json({ success: false, error: "Không thể xử lý yêu cầu." }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { success: false, error: "Hệ thống tiếp nhận yêu cầu đang bảo trì. Vui lòng gọi hoặc nhắn Zalo trực tiếp." },
        { status: 503 }
      );
    }

    const { settings: taxSettings } = await getAccountingTaxSettings(supabaseAdmin);
    const documentNo = await issueSequentialDocumentNumber(supabaseAdmin, "quote", taxSettings);

    const requestCode = generateRequestCode(parsed.data.serviceType);
    const basePayload = {
      request_code: requestCode,
      customer_name: parsed.data.customerName,
      phone: parsed.data.phone,
      email: parsed.data.email || null,
      company_name: parsed.data.companyName || null,
      service_type: parsed.data.serviceType,
      machine_type: parsed.data.machineType || parsed.data.controller || null,
      message: parsed.data.message,
      status: "new",
    };

    const payloadWithM012 = {
      ...basePayload,
      area: parsed.data.area || null,
      controller: parsed.data.controller || null,
      alarm_code: parsed.data.alarmCode || null,
      images: parsed.data.images,
    };
    const fullPayload = documentNo
      ? { ...payloadWithM012, document_no: documentNo }
      : payloadWithM012;

    let { error } = await supabaseAdmin.from("quote_requests").insert(fullPayload);
    if (error?.message?.includes("document_no")) {
      const retryNoDoc = await supabaseAdmin.from("quote_requests").insert(payloadWithM012);
      error = retryNoDoc.error;
    }
    // Safe fallback if optional columns haven't been migrated yet
    if (error?.message?.includes("column")) {
      const retry = await supabaseAdmin.from("quote_requests").insert(basePayload);
      error = retry.error;
    }

    if (error) {
      return NextResponse.json(
        { success: false, error: "Chưa lưu được yêu cầu. Vui lòng thử lại hoặc liên hệ qua điện thoại." },
        { status: 500 }
      );
    }

    await notifyNewQuote({ requestCode, serviceType: parsed.data.serviceType });

    return NextResponse.json({ success: true, requestCode, documentNo }, { status: 201 });
  } catch {
    return NextResponse.json(
      { success: false, error: "Có lỗi xảy ra. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
