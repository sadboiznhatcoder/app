export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isSameOriginRequest } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().trim().email("Vui lòng nhập email hợp lệ"),
  password: z.string().min(6, "Mật khẩu phải có ít nhất 6 ký tự"),
});

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
    }

    const ip = getClientIp(request);
    const allowed = await checkRateLimit("login", ip, 8, 300);
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: "Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 5 phút." },
        { status: 429 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Dữ liệu đăng nhập không hợp lệ." }, { status: 400 });
    }

    const parsed = loginSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Thông tin đăng nhập chưa đúng." },
        { status: 400 }
      );
    }

    const supabase = await getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Chưa cấu hình kết nối Supabase Auth." },
        { status: 503 }
      );
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { success: false, error: "Email hoặc mật khẩu không đúng." },
        { status: 401 }
      );
    }

    // Verify user is listed as active admin in public.admins
    const adminClient = getSupabaseAdminClient() ?? supabase;
    const { data: adminRow } = await adminClient
      .from("admins")
      .select("user_id, email, role, is_active")
      .eq("user_id", data.user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (!adminRow) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { success: false, error: "Tài khoản này chưa được cấp quyền quản trị." },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      user: { email: adminRow.email, role: adminRow.role },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Không thể đăng nhập lúc này. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
