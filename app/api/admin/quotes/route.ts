export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import {
  buildPaginatedResult,
  escapeLikePattern,
  normalizePagination,
  sanitizeSearchQuery,
} from "@/lib/catalog-query";

const QUOTE_STATUSES = [
  "new",
  "contacted",
  "scheduled",
  "repairing",
  "testing",
  "quoted",
  "completed",
  "closed",
  "cancelled",
] as const;

const SERVICE_TYPES = ["sua-chua", "bao-duong", "gia-cong", "linh-kien", "khac"] as const;

const updateQuoteSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(QUOTE_STATUSES),
  admin_note: z.string().trim().max(1000).optional().default(""),
  assigned_to: z.string().uuid().nullable().optional(),
  quoted_amount_vnd: z.number().int().min(0).max(100_000_000_000).nullable().optional(),
  scheduled_at: z.string().trim().max(40).nullable().optional(),
  diagnosis_summary: z.string().trim().max(1500).optional().default(""),
});

function isMissingMigration012Error(message: string | undefined): boolean {
  if (!message) return false;
  return (
    message.includes("quote_status_history") ||
    message.includes("assigned_to") ||
    message.includes("quoted_amount_vnd") ||
    message.includes("diagnosis_summary") ||
    message.includes("scheduled_at") ||
    message.includes("does not exist")
  );
}

function normalizeScheduledAt(raw: string | null | undefined): { valid: boolean; iso: string | null } {
  if (!raw) return { valid: true, iso: null };
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, iso: null };
  }
  return { valid: true, iso: parsed.toISOString() };
}

export async function GET(request: Request) {
  const { response } = await requireAdminApi("quotes:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const detailId = searchParams.get("id")?.trim() || "";

  if (detailId) {
    if (!z.string().uuid().safeParse(detailId).success) {
      return NextResponse.json({ success: false, error: "Mã yêu cầu không hợp lệ." }, { status: 400 });
    }

    const [quoteRes, historyRes, staffRes] = await Promise.all([
      supabase.from("quote_requests").select("*").eq("id", detailId).maybeSingle(),
      supabase
        .from("quote_status_history")
        .select("id, quote_id, old_status, new_status, changed_by, changed_by_email, note, created_at")
        .eq("quote_id", detailId)
        .order("created_at", { ascending: true }),
      supabase
        .from("admins")
        .select("user_id, email, role")
        .eq("is_active", true)
        .in("role", ["owner", "admin", "sales", "technician"])
        .order("email", { ascending: true }),
    ]);

    if (quoteRes.error || !quoteRes.data) {
      return NextResponse.json({ success: false, error: "Không tìm thấy yêu cầu báo giá." }, { status: 404 });
    }

    const migrationMissing = Boolean(
      historyRes.error && isMissingMigration012Error(historyRes.error.message)
    );

    return NextResponse.json({
      success: true,
      migrationMissing,
      item: quoteRes.data,
      history: historyRes.error ? [] : historyRes.data || [],
      staff: staffRes.error ? [] : staffRes.data || [],
    });
  }

  const { page, pageSize, from, to } = normalizePagination(
    Number(searchParams.get("page") || 1),
    Number(searchParams.get("pageSize") || 25),
    25,
    100
  );
  const status = searchParams.get("status")?.trim() || "";
  const serviceType = searchParams.get("serviceType")?.trim() || "";
  const safeSearch = escapeLikePattern(sanitizeSearchQuery(searchParams.get("q") || undefined));

  const runQuotesList = async (allowDocSearch: boolean) => {
    let query = supabase
      .from("quote_requests")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (QUOTE_STATUSES.includes(status as (typeof QUOTE_STATUSES)[number])) {
      query = query.eq("status", status);
    }
    if (SERVICE_TYPES.includes(serviceType as (typeof SERVICE_TYPES)[number])) {
      query = query.eq("service_type", serviceType);
    }
    if (safeSearch) {
      query = query.or(
        allowDocSearch
          ? `request_code.ilike.%${safeSearch}%,document_no.ilike.%${safeSearch}%,customer_name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%,controller.ilike.%${safeSearch}%,alarm_code.ilike.%${safeSearch}%`
          : `request_code.ilike.%${safeSearch}%,customer_name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%,controller.ilike.%${safeSearch}%,alarm_code.ilike.%${safeSearch}%`
      );
    }
    return query;
  };

  let { data, error, count } = await runQuotesList(true);
  if (error?.message?.includes("document_no")) {
    const retry = await runQuotesList(false);
    data = retry.data;
    error = retry.error;
    count = retry.count;
  }

  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được yêu cầu báo giá." }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    ...buildPaginatedResult(data || [], count, page, pageSize),
  });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("quotes:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = updateQuoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật chưa hợp lệ." },
      { status: 400 }
    );
  }

  const v = parsed.data;
  const scheduleCheck = normalizeScheduledAt(v.scheduled_at);
  if (!scheduleCheck.valid) {
    return NextResponse.json({ success: false, error: "Thời gian lịch hẹn chưa hợp lệ." }, { status: 400 });
  }

  const { data: prev, error: prevErr } = await supabase
    .from("quote_requests")
    .select("*")
    .eq("id", v.id)
    .maybeSingle();

  if (prevErr || !prev) {
    return NextResponse.json({ success: false, error: "Không tìm thấy yêu cầu báo giá." }, { status: 404 });
  }

  let assignedToEmail = "";
  if (v.assigned_to) {
    const { data: staff } = await supabase
      .from("admins")
      .select("user_id, email, is_active")
      .eq("user_id", v.assigned_to)
      .maybeSingle();
    if (!staff || !staff.is_active) {
      return NextResponse.json(
        { success: false, error: "Nhân sự được phân công không hợp lệ hoặc đã ngừng hoạt động." },
        { status: 400 }
      );
    }
    assignedToEmail = staff.email;
  }

  const hasRepairDetails =
    v.assigned_to !== undefined ||
    v.quoted_amount_vnd !== undefined ||
    scheduleCheck.iso !== null ||
    Boolean(v.diagnosis_summary);

  const fullPatch = {
    status: v.status,
    admin_note: v.admin_note,
    assigned_to: v.assigned_to ?? null,
    assigned_to_email: assignedToEmail,
    quoted_amount_vnd: v.quoted_amount_vnd ?? null,
    scheduled_at: scheduleCheck.iso,
    diagnosis_summary: v.diagnosis_summary,
  };

  let migrationMissing = false;
  let { data: updated, error } = await supabase
    .from("quote_requests")
    .update(fullPatch)
    .eq("id", v.id)
    .select()
    .single();

  if (error && isMissingMigration012Error(error.message)) {
    if (hasRepairDetails && (v.assigned_to || v.quoted_amount_vnd !== null || scheduleCheck.iso || v.diagnosis_summary)) {
      return NextResponse.json(
        {
          success: false,
          error: "Chưa áp dụng migration 012_quotes_repair_workflow.sql để lưu phân công/báo giá/chẩn đoán.",
        },
        { status: 503 }
      );
    }
    migrationMissing = true;
    const retry = await supabase
      .from("quote_requests")
      .update({ status: v.status, admin_note: v.admin_note })
      .eq("id", v.id)
      .select()
      .single();
    updated = retry.data;
    error = retry.error;
  }

  if (error) {
    return NextResponse.json({ success: false, error: "Không cập nhật được yêu cầu báo giá." }, { status: 500 });
  }

  const historyParts: string[] = [];
  if (assignedToEmail && assignedToEmail !== (prev.assigned_to_email || "")) {
    historyParts.push(`Phân công: ${assignedToEmail}`);
  }
  if (typeof v.quoted_amount_vnd === "number" && v.quoted_amount_vnd !== prev.quoted_amount_vnd) {
    historyParts.push(`Báo giá: ${v.quoted_amount_vnd} VND`);
  }
  if (v.diagnosis_summary && v.diagnosis_summary !== (prev.diagnosis_summary || "")) {
    historyParts.push(`Chẩn đoán: ${v.diagnosis_summary}`);
  }
  if (v.admin_note) {
    historyParts.push(v.admin_note);
  }

  const { error: historyErr } = await supabase.from("quote_status_history").insert({
    quote_id: v.id,
    old_status: prev.status,
    new_status: v.status,
    changed_by: admin.userId,
    changed_by_email: admin.email,
    note: historyParts.join(" · "),
  });
  if (historyErr && isMissingMigration012Error(historyErr.message)) {
    migrationMissing = true;
  }

  await recordAdminAudit({
    actor: admin,
    action: "quote.update",
    entityType: "quote_request",
    entityId: v.id,
    before: {
      status: prev.status,
      assigned_to_email: prev.assigned_to_email ?? null,
      quoted_amount_vnd: prev.quoted_amount_vnd ?? null,
    },
    after: {
      status: v.status,
      assigned_to_email: assignedToEmail || null,
      quoted_amount_vnd: v.quoted_amount_vnd ?? null,
    },
    note: v.admin_note || v.diagnosis_summary,
  });

  return NextResponse.json({ success: true, migrationMissing, item: updated });
}
