export const runtime = "nodejs";

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const MAX_BYTES = 2 * 1024 * 1024; // 2MB compressed fault photo limit
const ALLOWED_MIME = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

function matchesMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "image/webp") {
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  }
  return false;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const allowed = await checkRateLimit("quote", `upload:${ip}`, 8, 600);
  if (!allowed) {
    return NextResponse.json(
      { success: false, error: "Bạn tải ảnh quá nhanh. Vui lòng thử lại sau ít phút." },
      { status: 429 }
    );
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chức năng đính kèm ảnh đang bảo trì." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "Không tìm thấy tệp ảnh." }, { status: 400 });
    }

    const ext = ALLOWED_MIME.get(file.type);
    if (!ext) {
      return NextResponse.json(
        { success: false, error: "Chỉ nhận ảnh JPG, PNG hoặc WebP." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { success: false, error: "Ảnh sau khi nén không được vượt quá 2MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesMagicBytes(buffer, file.type)) {
      return NextResponse.json(
        { success: false, error: "Tệp không phải ảnh hợp lệ." },
        { status: 400 }
      );
    }

    const fileName = `quotes/${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
    const { error } = await supabase.storage.from("images").upload(fileName, buffer, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });

    if (error) {
      return NextResponse.json({ success: false, error: "Chưa tải ảnh lên được." }, { status: 500 });
    }

    const { data: urlData } = supabase.storage.from("images").getPublicUrl(fileName);
    return NextResponse.json({ success: true, url: urlData.publicUrl }, { status: 201 });
  } catch {
    return NextResponse.json({ success: false, error: "Lỗi xử lý ảnh tải lên." }, { status: 500 });
  }
}
