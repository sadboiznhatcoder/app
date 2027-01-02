export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  buildPaginatedResult,
  escapeLikePattern,
  normalizePagination,
  sanitizeSearchQuery,
} from "@/lib/catalog-query";

export async function GET(request: Request) {
  const { response } = await requireAdminApi("audit:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const { page, pageSize, from, to } = normalizePagination(
    Number(searchParams.get("page") || 1),
    Number(searchParams.get("pageSize") || 25),
    25,
    100
  );
  const entityType = searchParams.get("entityType")?.trim() || "";
  const safeQ = escapeLikePattern(sanitizeSearchQuery(searchParams.get("q") || undefined));

  let query = supabase
    .from("admin_audit_logs")
    .select(
      "id, actor_email, actor_role, action, entity_type, entity_id, before_data, after_data, note, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (entityType && /^[a-z_]{2,40}$/.test(entityType)) {
    query = query.eq("entity_type", entityType);
  }
  if (safeQ) {
    query = query.or(
      `actor_email.ilike.%${safeQ}%,action.ilike.%${safeQ}%,entity_id.ilike.%${safeQ}%,note.ilike.%${safeQ}%`
    );
  }

  const { data, error, count } = await query;

  if (error) {
    // Graceful response when migration 010 has not been applied yet
    if (error.message?.includes("admin_audit_logs") || error.message?.includes("does not exist")) {
      return NextResponse.json({
        success: true,
        ...buildPaginatedResult([], 0, page, pageSize),
        migrationMissing: true,
      });
    }
    return NextResponse.json(
      { success: false, error: "Không tải được nhật ký thao tác." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    ...buildPaginatedResult(data || [], count, page, pageSize),
  });
}
