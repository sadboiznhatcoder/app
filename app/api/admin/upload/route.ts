export const runtime = "nodejs";

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";

const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_DIMENSION = 1600;
const MAX_INPUT_PIXELS = 40_000_000; // Guard against decompression bombs
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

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
  const { admin, response } = await requireAdminApi();
  if (response || !admin) return response;
  if (!hasPermission(admin.role, "products:write") && !hasPermission(admin.role, "posts:write")) {
    return NextResponse.json(
      { success: false, error: "Vai trò của bạn không có quyền tải ảnh lên." },
      { status: 403 }
    );
  }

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

    if (!ALLOWED_MIME.has(file.type)) {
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

    const inputBuffer = Buffer.from(await file.arrayBuffer());
    if (!matchesMagicBytes(inputBuffer, file.type)) {
      return NextResponse.json(
        { success: false, error: "Nội dung tệp không khớp định dạng ảnh hợp lệ." },
        { status: 400 }
      );
    }

    // Auto-orient via EXIF, cap at 1600px, re-encode to WebP (strips EXIF/GPS metadata by default)
    let webpBuffer: Buffer;
    let info: { width: number; height: number; size: number };
    let blurDataURL: string;

    try {
      const processed = await sharp(inputBuffer, {
        limitInputPixels: MAX_INPUT_PIXELS,
        failOn: "error",
      })
        .rotate()
        .resize({
          width: MAX_DIMENSION,
          height: MAX_DIMENSION,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });

      webpBuffer = processed.data;
      info = {
        width: processed.info.width,
        height: processed.info.height,
        size: processed.info.size,
      };

      const blurBuf = await sharp(webpBuffer)
        .resize({ width: 16, height: 16, fit: "inside" })
        .webp({ quality: 40 })
        .toBuffer();
      blurDataURL = `data:image/webp;base64,${blurBuf.toString("base64")}`;
    } catch {
      return NextResponse.json(
        { success: false, error: "Tệp ảnh bị lỗi hoặc vượt kích thước pixel cho phép." },
        { status: 400 }
      );
    }

    const fileName = `${Date.now()}-${randomBytes(8).toString("hex")}.webp`;
    const { error } = await supabase.storage.from("images").upload(fileName, webpBuffer, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });

    if (error) {
      return NextResponse.json({ success: false, error: "Không tải ảnh lên được." }, { status: 500 });
    }

    const { data: urlData } = supabase.storage.from("images").getPublicUrl(fileName);
    await recordAdminAudit({
      actor: admin,
      action: "media.upload",
      entityType: "media",
      entityId: fileName,
      after: { width: info.width, height: info.height, sizeBytes: info.size },
    });

    return NextResponse.json(
      {
        success: true,
        url: urlData.publicUrl,
        width: info.width,
        height: info.height,
        sizeBytes: info.size,
        blurDataURL,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ success: false, error: "Lỗi xử lý tệp tải lên." }, { status: 500 });
  }
}
