export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import {
  buildPaginatedResult,
  escapeLikePattern,
  normalizePagination,
  sanitizeSearchQuery,
} from "@/lib/catalog-query";

const updateStatusSchema = z.object({
  action: z.enum(["transition", "resolveAttention", "reconcile"]).optional().default("transition"),
  orderId: z.string().uuid(),
  newStatus: z.enum(["pending", "paid", "shipped", "completed", "cancelled"]).optional(),
  note: z.string().trim().max(400).optional().default(""),
  refundReason: z.string().trim().max(400).optional().default(""),
  latePayment: z.boolean().optional().default(false),
  bankRef: z.string().trim().max(80).optional(),
  reconciledAmountVnd: z.number().int().positive().max(100_000_000_000).optional(),
});

function mapTransitionError(message: string): { status: number; error: string } {
  if (message.includes("ORDER_NOT_FOUND")) {
    return { status: 404, error: "Không tìm thấy đơn hàng." };
  }
  if (message.includes("REFUND_REASON_REQUIRED")) {
    return { status: 400, error: "Hủy đơn đã thanh toán bắt buộc nhập lý do hoàn tiền." };
  }
  if (message.includes("RETURN_RECEIPT_REQUIRED")) {
    return { status: 409, error: "Hàng đã gửi quay về phải lập phiếu nhập trả riêng." };
  }
  if (message.includes("INVALID_TRANSITION") || message.includes("INVALID_STATUS")) {
    return { status: 409, error: message.replace(/^.*(INVALID_TRANSITION|INVALID_STATUS):\s*/, "") };
  }
  return { status: 500, error: "Không cập nhật được trạng thái đơn." };
}

export async function GET(request: Request) {
  const { response } = await requireAdminApi("orders:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const needsAttention = searchParams.get("needsAttention") === "1";
  const q = searchParams.get("q")?.trim().toLowerCase() || "";
  const detailId = searchParams.get("id");

  if (detailId) {
    if (!z.string().uuid().safeParse(detailId).success) {
      return NextResponse.json({ success: false, error: "Mã đơn không hợp lệ." }, { status: 400 });
    }
    const [{ data: order, error }, { data: history }, returnsResInitial, einvoicesRes] = await Promise.all([
      supabase.from("orders").select("*").eq("id", detailId).maybeSingle(),
      supabase
        .from("order_status_history")
        .select("*")
        .eq("order_id", detailId)
        .order("created_at", { ascending: true }),
      supabase
        .from("stock_returns")
        .select("id, return_code, adjustment_doc_no, order_id, reason, note, created_by_email, created_at, stock_return_items(id, product_id, product_name, quantity)")
        .eq("order_id", detailId)
        .order("created_at", { ascending: false }),
      supabase
        .from("einvoice_records")
        .select("*")
        .eq("order_id", detailId)
        .order("created_at", { ascending: false }),
    ]);

    let stockReturnsData = returnsResInitial.error ? [] : returnsResInitial.data || [];
    if (returnsResInitial.error?.message?.includes("adjustment_doc_no")) {
      const retryReturns = await supabase
        .from("stock_returns")
        .select("id, return_code, order_id, reason, note, created_by_email, created_at, stock_return_items(id, product_id, product_name, quantity)")
        .eq("order_id", detailId)
        .order("created_at", { ascending: false });
      stockReturnsData = retryReturns.error ? [] : (retryReturns.data as typeof stockReturnsData) || [];
    }

    if (error || !order) {
      return NextResponse.json({ success: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      item: order,
      history: history || [],
      stockReturns: stockReturnsData,
      einvoices: einvoicesRes.error ? [] : einvoicesRes.data || [],
    });
  }

  const { page, pageSize, from, to } = normalizePagination(
    Number(searchParams.get("page") || 1),
    Number(searchParams.get("pageSize") || 25),
    25,
    100
  );
  const safeSearch = escapeLikePattern(sanitizeSearchQuery(q));

  const m014Columns =
    "id, order_code, document_no, customer_name, phone, email, total_amount, total_vnd, subtotal_vnd, vat_amount_vnd, vat_rate_pct, price_includes_vat, einvoice_status, einvoice_series, einvoice_number, einvoice_issued_at, status, company_name, created_at, updated_at, payment_confirmed_at, expires_at, cancelled_at, restocked_at, refund_reason, needs_attention, attention_reason, reconciled_at, reconciled_by_email, bank_ref, reconciled_amount_vnd";
  const m013Columns =
    "id, order_code, document_no, customer_name, phone, email, total_amount, total_vnd, subtotal_vnd, vat_amount_vnd, vat_rate_pct, price_includes_vat, status, company_name, created_at, updated_at, payment_confirmed_at, expires_at, cancelled_at, restocked_at, refund_reason, needs_attention, attention_reason, reconciled_at, reconciled_by_email, bank_ref, reconciled_amount_vnd";
  const m010Columns =
    "id, order_code, customer_name, phone, email, total_amount, total_vnd, status, company_name, created_at, updated_at, payment_confirmed_at, expires_at, cancelled_at, restocked_at, refund_reason, needs_attention, attention_reason, reconciled_at, reconciled_by_email, bank_ref, reconciled_amount_vnd";
  const baseColumns =
    "id, order_code, customer_name, phone, email, total_amount, total_vnd, status, company_name, created_at, updated_at, payment_confirmed_at";

  const runOrdersQuery = async (columns: string, allowNeedsAttention: boolean, allowDocSearch: boolean) => {
    let query = supabase
      .from("orders")
      .select(columns, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (status && ["pending", "paid", "shipped", "completed", "cancelled"].includes(status)) {
      query = query.eq("status", status);
    }
    if (allowNeedsAttention && needsAttention) {
      query = query.eq("needs_attention", true);
    }
    if (safeSearch) {
      query = query.or(
        allowDocSearch
          ? `order_code.ilike.%${safeSearch}%,document_no.ilike.%${safeSearch}%,customer_name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%`
          : `order_code.ilike.%${safeSearch}%,customer_name.ilike.%${safeSearch}%,phone.ilike.%${safeSearch}%`
      );
    }
    return query;
  };

  let { data, error, count } = await runOrdersQuery(m014Columns, true, true);
  if (error?.message?.includes("column")) {
    const retry013 = await runOrdersQuery(m013Columns, true, true);
    data = retry013.data as typeof data;
    error = retry013.error;
    count = retry013.count;

    if (error?.message?.includes("column")) {
      const retry010 = await runOrdersQuery(m010Columns, true, false);
      data = retry010.data as typeof data;
      error = retry010.error;
      count = retry010.count;

      if (error?.message?.includes("column")) {
        const retryBase = await runOrdersQuery(baseColumns, false, false);
        data = retryBase.data as typeof data;
        error = retryBase.error;
        count = retryBase.count;
      }
    }
  }

  if (error) {
    return NextResponse.json({ success: false, error: "Không tải được danh sách đơn hàng." }, { status: 500 });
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
  const { admin, response } = await requireAdminApi();
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = updateStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu cập nhật chưa hợp lệ." },
      { status: 400 }
    );
  }

  if (parsed.data.action === "reconcile") {
    if (!hasPermission(admin.role, "orders:reconcile")) {
      return NextResponse.json(
        { success: false, error: "Vai trò của bạn không có quyền đối soát chuyển khoản." },
        { status: 403 }
      );
    }

    const bankRef = (parsed.data.bankRef ?? "").trim();
    const reconciledAmountVnd = parsed.data.reconciledAmountVnd;
    if (bankRef.length < 3 || !reconciledAmountVnd) {
      return NextResponse.json(
        { success: false, error: "Nhập mã giao dịch ngân hàng (≥ 3 ký tự) và số tiền nguyên VND." },
        { status: 400 }
      );
    }

    const { data: ord } = await supabase
      .from("orders")
      .select("id, order_code, status, total_vnd, total_amount, bank_ref, reconciled_amount_vnd, reconciled_at")
      .eq("id", parsed.data.orderId)
      .maybeSingle();

    if (!ord) {
      return NextResponse.json({ success: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
    }
    if (ord.status === "cancelled") {
      return NextResponse.json(
        { success: false, error: "Đơn đã hủy không thể ghi nhận đối soát thu tiền." },
        { status: 409 }
      );
    }

    const expectedAmount = Math.round(Number(ord.total_vnd ?? ord.total_amount ?? 0));
    const matched = reconciledAmountVnd === expectedAmount;
    const nowIso = new Date().toISOString();

    const { error: recErr } = await supabase
      .from("orders")
      .update({
        reconciled_at: nowIso,
        reconciled_by: admin.userId,
        reconciled_by_email: admin.email,
        bank_ref: bankRef,
        reconciled_amount_vnd: reconciledAmountVnd,
      })
      .eq("id", ord.id);

    if (recErr) {
      return NextResponse.json(
        {
          success: false,
          error: "Không lưu được đối soát chuyển khoản (kiểm tra migration 010 đã chạy chưa).",
        },
        { status: 500 }
      );
    }

    const diffLabel = matched
      ? "khớp đúng giá trị đơn"
      : `chênh lệch ${reconciledAmountVnd - expectedAmount > 0 ? "+" : ""}${reconciledAmountVnd - expectedAmount} đ so với đơn`;
    await supabase.from("order_status_history").insert({
      order_id: ord.id,
      old_status: ord.status,
      new_status: ord.status,
      changed_by: admin.userId,
      changed_by_email: admin.email,
      note: `Đối soát CK [${bankRef}] ${reconciledAmountVnd.toLocaleString("vi-VN")} đ (${diffLabel})${parsed.data.note ? ` — ${parsed.data.note}` : ""}`,
    });

    await recordAdminAudit({
      actor: admin,
      action: "order.reconcile",
      entityType: "order",
      entityId: ord.id,
      before: {
        bank_ref: ord.bank_ref,
        reconciled_amount_vnd: ord.reconciled_amount_vnd,
        reconciled_at: ord.reconciled_at,
      },
      after: {
        bank_ref: bankRef,
        reconciled_amount_vnd: reconciledAmountVnd,
        expected_amount_vnd: expectedAmount,
        matched,
        reconciled_at: nowIso,
      },
      note: parsed.data.note,
    });

    return NextResponse.json({
      success: true,
      matched,
      reconciledAt: nowIso,
      bankRef,
      reconciledAmountVnd,
    });
  }

  if (!hasPermission(admin.role, "orders:write")) {
    return NextResponse.json(
      { success: false, error: "Vai trò của bạn không có quyền cập nhật trạng thái đơn." },
      { status: 403 }
    );
  }

  if (parsed.data.action === "resolveAttention") {
    const { data: ord } = await supabase
      .from("orders")
      .select("id, status")
      .eq("id", parsed.data.orderId)
      .maybeSingle();
    if (!ord) {
      return NextResponse.json({ success: false, error: "Không tìm thấy đơn hàng." }, { status: 404 });
    }
    const { error: resErr } = await supabase
      .from("orders")
      .update({ needs_attention: false, attention_reason: null })
      .eq("id", ord.id);
    if (resErr) {
      return NextResponse.json({ success: false, error: "Không cập nhật được cờ xử lý." }, { status: 500 });
    }
    await supabase.from("order_status_history").insert({
      order_id: ord.id,
      old_status: ord.status,
      new_status: ord.status,
      changed_by: admin.userId,
      changed_by_email: admin.email,
      note: `Đã xử lý cảnh báo tiền về muộn${parsed.data.note ? `: ${parsed.data.note}` : ""}`,
    });
    await recordAdminAudit({
      actor: admin,
      action: "order.resolve_attention",
      entityType: "order",
      entityId: ord.id,
      after: { needs_attention: false },
      note: parsed.data.note,
    });
    return NextResponse.json({ success: true });
  }

  if (!parsed.data.newStatus) {
    return NextResponse.json({ success: false, error: "Thiếu trạng thái mới." }, { status: 400 });
  }

  const { data: rpcResult, error: rpcError } = await supabase.rpc("transition_order_status_atomic", {
    p_order_id: parsed.data.orderId,
    p_new_status: parsed.data.newStatus,
    p_changed_by: admin.userId,
    p_changed_by_email: admin.email,
    p_note: parsed.data.note || "",
    p_refund_reason: parsed.data.refundReason || null,
    p_late_payment: parsed.data.latePayment,
  });

  if (rpcError) {
    const mapped = mapTransitionError(rpcError.message || "");
    return NextResponse.json({ success: false, error: mapped.error }, { status: mapped.status });
  }

  await recordAdminAudit({
    actor: admin,
    action: "order.transition",
    entityType: "order",
    entityId: parsed.data.orderId,
    after: { newStatus: parsed.data.newStatus, latePayment: parsed.data.latePayment },
    note: parsed.data.refundReason || parsed.data.note,
  });

  return NextResponse.json({ success: true, result: rpcResult });
}
