export const runtime = "nodejs";

import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { getAccountingTaxSettings, isMissingMigration013Error, issueSequentialDocumentNumber } from "@/lib/accounting-server";

const returnItemSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().positive().max(999),
});

const createReturnSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(3, "Vui lòng nhập lý do nhập trả").max(400),
  note: z.string().trim().max(400).optional().default(""),
  items: z.array(returnItemSchema).min(1, "Chọn ít nhất 1 sản phẩm nhập trả").max(50),
});

function generateReturnCode(): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `RT-${suffix}`;
}

export async function GET(request: Request) {
  const { response } = await requireAdminApi("orders:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const orderId = new URL(request.url).searchParams.get("orderId");
  const runQuery = (withAdjDoc: boolean) => {
    const cols = withAdjDoc
      ? "id, return_code, adjustment_doc_no, order_id, reason, note, created_by_email, created_at, stock_return_items(id, product_id, product_name, quantity)"
      : "id, return_code, order_id, reason, note, created_by_email, created_at, stock_return_items(id, product_id, product_name, quantity)";

    let query = supabase
      .from("stock_returns")
      .select(cols)
      .order("created_at", { ascending: false })
      .limit(100);

    if (orderId) {
      query = query.eq("order_id", orderId);
    }
    return query;
  };

  if (orderId && !z.string().uuid().safeParse(orderId).success) {
    return NextResponse.json({ success: false, error: "Mã đơn không hợp lệ." }, { status: 400 });
  }

  let { data, error } = await runQuery(true);
  if (error && isMissingMigration013Error(error.message)) {
    const retry = await runQuery(false);
    data = retry.data as typeof data;
    error = retry.error;
  }
  if (error) {
    return NextResponse.json({ success: true, items: [] });
  }
  return NextResponse.json({ success: true, items: data || [] });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("stock_returns:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({ success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });
  }

  const parsed = createReturnSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu phiếu nhập trả chưa hợp lệ." },
      { status: 400 }
    );
  }

  // Merge duplicate productIds cleanly
  const merged = new Map<number, number>();
  for (const item of parsed.data.items) {
    merged.set(item.productId, (merged.get(item.productId) ?? 0) + item.quantity);
  }
  const rpcItems = Array.from(merged.entries()).map(([product_id, quantity]) => ({
    product_id,
    quantity,
  }));

  const returnCode = generateReturnCode();
  const { data, error } = await supabase.rpc("create_stock_return_atomic", {
    p_order_id: parsed.data.orderId,
    p_return_code: returnCode,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note || "",
    p_created_by: admin.userId,
    p_created_by_email: admin.email,
    p_items: rpcItems,
  });

  if (error) {
    const msg = error.message || "";
    const status = msg.includes("ORDER_NOT_FOUND") ? 404 : msg.includes("INVALID_") || msg.includes("RETURN_") || msg.includes("REASON_REQUIRED") ? 400 : 500;
    const safeError =
      status === 500
        ? "Không tạo được phiếu nhập trả."
        : msg.replace(/^.*(ORDER_NOT_FOUND|INVALID_RETURN_ORDER|INVALID_RETURN_QTY|RETURN_ITEM_NOT_IN_ORDER|RETURN_QTY_EXCEEDED|REASON_REQUIRED|EMPTY_RETURN):\s*/, "") ||
          "Không tạo được phiếu nhập trả.";
    return NextResponse.json({ success: false, error: safeError }, { status });
  }

  const { settings: taxSettings } = await getAccountingTaxSettings(supabase);
  const adjustmentDocNo = await issueSequentialDocumentNumber(supabase, "return", taxSettings);

  if (adjustmentDocNo) {
    await supabase
      .from("stock_returns")
      .update({ adjustment_doc_no: adjustmentDocNo })
      .eq("return_code", returnCode);
  }

  await recordAdminAudit({
    actor: admin,
    action: "stock_return.create",
    entityType: "stock_return",
    entityId: returnCode,
    after: { orderId: parsed.data.orderId, adjustmentDocNo, items: rpcItems },
    note: parsed.data.reason,
  });

  return NextResponse.json(
    { success: true, returnReceipt: data, adjustmentDocNo },
    { status: 201 }
  );
}
