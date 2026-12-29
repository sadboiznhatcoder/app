export const runtime = "nodejs";

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);

function matchesMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "image/webp") {
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  }
  if (mime === "image/avif") {
    return buf.subarray(4, 8).toString("ascii") === "ftyp";
  }
  return false;
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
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
        { success: false, error: "Chỉ chấp nhận ảnh JPG, PNG, WebP hoặc AVIF." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { success: false, error: "Dung lượng ảnh phải lớn hơn 0 và không vượt quá 5MB." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!matchesMagicBytes(buffer, file.type)) {
      return NextResponse.json(
        { success: false, error: "Nội dung tệp không khớp định dạng ảnh hợp lệ." },
        { status: 400 }
      );
    }

    const fileName = `${Date.now()}-${randomBytes(8).toString("hex")}.${ext}`;
    const { error } = await supabase.storage.from("images").upload(fileName, buffer, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });

    if (error) {
      return NextResponse.json({ success: false, error: "Không tải ảnh lên được." }, { status: 500 });
    }

    const { data: urlData } = supabase.storage.from("images").getPublicUrl(fileName);
    return NextResponse.json({ success: true, url: urlData.publicUrl }, { status: 201 });
  } catch {
    return NextResponse.json({ success: false, error: "Lỗi xử lý tệp tải lên." }, { status: 500 });
  }
}
