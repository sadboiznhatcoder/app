export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSameOriginRequest } from "@/lib/auth";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  const supabase = await getSupabaseServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }

  const response = NextResponse.json({ success: true });
  // Also clear any legacy cookies from the previous auth implementation
  response.cookies.set("admin_session", "", { httpOnly: true, path: "/", maxAge: 0 });
  response.cookies.set("isLoggedIn", "", { path: "/", maxAge: 0 });
  return response;
}
