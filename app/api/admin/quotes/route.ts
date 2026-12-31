export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

const updateQuoteSchema = z.object({
  id: z.string().uuid(),
  status: z.enum([
    "new",
    "contacted",
    "scheduled",
    "repairing",
    "testing",
    "quoted",
    "completed",
    "closed",
    "cancelled",
  ]),
  admin_note: z.string().trim().max(1000).optional().default(""),
});

export async function GET() {
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("quote_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được yêu cầu báo giá." }, { status: 500 });
  }

  return NextResponse.json({ success: true, items: data || [] });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { response } = await requireAdminApi();
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = updateQuoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Dữ liệu cập nhật chưa hợp lệ." }, { status: 400 });
  }

  const { error } = await supabase
    .from("quote_requests")
    .update({ status: parsed.data.status, admin_note: parsed.data.admin_note })
    .eq("id", parsed.data.id);

  if (error) {
    return NextResponse.json({ success: false, error: "Không cập nhật được yêu cầu báo giá." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
