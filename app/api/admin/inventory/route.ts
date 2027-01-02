export const runtime = "nodejs";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { getProductMutationTags, invalidateCacheTags } from "@/lib/cache-tags";
import {
  buildPaginatedResult,
  escapeLikePattern,
  normalizePagination,
  sanitizeSearchQuery,
  tokenizeUnaccentSearch,
} from "@/lib/catalog-query";
import { getAccountingTaxSettings, isMissingMigration013Error, issueSequentialDocumentNumber } from "@/lib/accounting-server";

const adjustStockSchema = z.object({
  productId: z.number().int().positive(),
  movementType: z.enum(["in_purchase", "in_adjust", "out_adjust"]),
  quantity: z.number().int().positive().max(100_000),
  unitCostVnd: z.number().int().min(0).max(100_000_000_000).nullable().optional(),
  referenceCode: z.string().trim().max(60).optional().default(""),
  reason: z.string().trim().min(2, "Vui lòng nhập lý do nhập/điều chỉnh kho.").max(200),
  note: z.string().trim().max(400).optional().default(""),
});

const thresholdSchema = z.object({
  productId: z.number().int().positive(),
  lowStockThreshold: z.number().int().min(0).max(10_000),
});

function isMissingMigration011Error(message: string | undefined): boolean {
  if (!message) return false;
  return (
    message.includes("stock_movements") ||
    message.includes("low_stock_threshold") ||
    message.includes("adjust_product_stock_atomic") ||
    message.includes("does not exist")
  );
}

export async function GET(request: Request) {
  const { response } = await requireAdminApi("inventory:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const view = searchParams.get("view") === "movements" ? "movements" : "stock";
  const { page, pageSize, from, to } = normalizePagination(
    Number(searchParams.get("page") || 1),
    Number(searchParams.get("pageSize") || 25),
    25,
    100
  );
  const rawQ = searchParams.get("q") || "";
  const safeQ = escapeLikePattern(sanitizeSearchQuery(rawQ));

  if (view === "movements") {
    const productIdParam = Number(searchParams.get("productId") || 0);
    const runMovementsQuery = (withDocNo: boolean) => {
      const cols = withDocNo
        ? "id, product_id, product_name, sku, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost_vnd, reference_code, document_no, reason, note, created_by_email, created_at"
        : "id, product_id, product_name, sku, movement_type, quantity_delta, quantity_before, quantity_after, unit_cost_vnd, reference_code, reason, note, created_by_email, created_at";

      let query = supabase
        .from("stock_movements")
        .select(cols, { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to);

      if (Number.isInteger(productIdParam) && productIdParam > 0) {
        query = query.eq("product_id", productIdParam);
      }
      if (safeQ) {
        query = query.or(
          withDocNo
            ? `product_name.ilike.%${safeQ}%,sku.ilike.%${safeQ}%,reference_code.ilike.%${safeQ}%,document_no.ilike.%${safeQ}%,reason.ilike.%${safeQ}%`
            : `product_name.ilike.%${safeQ}%,sku.ilike.%${safeQ}%,reference_code.ilike.%${safeQ}%,reason.ilike.%${safeQ}%`
        );
      }
      return query;
    };

    let { data, error, count } = await runMovementsQuery(true);
    if (error && isMissingMigration013Error(error.message) && error.message.includes("document_no")) {
      const retry = await runMovementsQuery(false);
      data = retry.data as typeof data;
      error = retry.error;
      count = retry.count;
    }

    if (error) {
      if (isMissingMigration011Error(error.message)) {
        return NextResponse.json({
          success: true,
          ...buildPaginatedResult([], 0, page, pageSize),
          migrationMissing: true,
        });
      }
      return NextResponse.json(
        { success: false, error: "Không tải được sổ xuất nhập kho." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      ...buildPaginatedResult(data || [], count, page, pageSize),
    });
  }

  const lowOnly = searchParams.get("lowOnly") === "1";
  const tokens = tokenizeUnaccentSearch(rawQ);

  const runStockQuery = async (withThreshold: boolean, useSearchText: boolean) => {
    const cols = withThreshold
      ? "id, name, slug, sku, category, quantity, low_stock_threshold, price_vnd, is_contact_price, is_published, updated_at"
      : "id, name, slug, sku, category, quantity, price_vnd, is_contact_price, is_published, updated_at";

    let query = supabase
      .from("products")
      .select(cols, { count: "exact" })
      .order("quantity", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (lowOnly) {
      query = query.lte("quantity", 3);
    }

    if (tokens.length > 0 && useSearchText) {
      for (const token of tokens) {
        query = query.ilike("search_text", `%${token}%`);
      }
    } else if (safeQ) {
      query = query.or(`name.ilike.%${safeQ}%,sku.ilike.%${safeQ}%`);
    }
    return query;
  };

  let thresholdAvailable = true;
  let { data, error, count } = await runStockQuery(true, true);
  if (error?.message?.includes("low_stock_threshold") || error?.message?.includes("search_text")) {
    thresholdAvailable = !error.message.includes("low_stock_threshold");
    const retry = await runStockQuery(thresholdAvailable, false);
    data = retry.data as typeof data;
    error = retry.error;
    count = retry.count;
  }

  if (error) {
    return NextResponse.json(
      { success: false, error: "Không tải được danh sách tồn kho." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    migrationMissing: !thresholdAvailable,
    ...buildPaginatedResult(data || [], count, page, pageSize),
  });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("inventory:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const parsed = adjustStockSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu phiếu kho chưa hợp lệ." },
      { status: 400 }
    );
  }

  const { productId, movementType, quantity, unitCostVnd, referenceCode, reason, note } = parsed.data;
  const delta = movementType === "out_adjust" ? -quantity : quantity;

  const { data: rpcData, error } = await supabase.rpc("adjust_product_stock_atomic", {
    p_product_id: productId,
    p_movement_type: movementType,
    p_quantity_delta: delta,
    p_unit_cost_vnd: unitCostVnd ?? null,
    p_reference_code: referenceCode,
    p_reason: reason,
    p_note: note,
    p_created_by: admin.userId,
    p_created_by_email: admin.email,
  });

  if (error) {
    const msg = error.message || "";
    if (isMissingMigration011Error(msg)) {
      return NextResponse.json(
        { success: false, error: "Chưa áp dụng migration 011_inventory_ledger_and_customers.sql." },
        { status: 503 }
      );
    }
    const status = msg.includes("PRODUCT_NOT_FOUND")
      ? 404
      : msg.includes("INSUFFICIENT_STOCK")
        ? 409
        : msg.includes("INVALID_") || msg.includes("DIRECTION_") || msg.includes("REASON_REQUIRED")
          ? 400
          : 500;
    const safeError =
      status === 500
        ? "Không cập nhật được tồn kho."
        : msg.replace(/^.*(PRODUCT_NOT_FOUND|INSUFFICIENT_STOCK|INVALID_MOVEMENT_TYPE|INVALID_QUANTITY|DIRECTION_MISMATCH|REASON_REQUIRED):\s*/, "") ||
          "Không cập nhật được tồn kho.";
    return NextResponse.json({ success: false, error: safeError }, { status });
  }

  const { settings: taxSettings } = await getAccountingTaxSettings(supabase);
  const docType = movementType === "out_adjust" ? "inventory_out" : "inventory_in";
  const documentNo = await issueSequentialDocumentNumber(supabase, docType, taxSettings);

  if (documentNo && rpcData?.movement_id) {
    await supabase
      .from("stock_movements")
      .update({ document_no: documentNo })
      .eq("id", rpcData.movement_id);
  }

  const { data: prod } = await supabase
    .from("products")
    .select("slug, category")
    .eq("id", productId)
    .maybeSingle();

  revalidatePath("/");
  revalidatePath("/mua-ban");
  revalidatePath("/linh-kien");
  if (prod?.slug) revalidatePath(`/san-pham/${prod.slug}`);
  invalidateCacheTags(getProductMutationTags(prod?.slug, prod?.category));

  await recordAdminAudit({
    actor: admin,
    action: "inventory.adjust",
    entityType: "product",
    entityId: String(productId),
    before: { quantity: rpcData?.quantity_before },
    after: {
      quantity: rpcData?.quantity_after,
      movementType,
      delta,
      unitCostVnd: unitCostVnd ?? null,
      referenceCode,
      documentNo,
    },
    note: reason,
  });

  return NextResponse.json(
    { success: true, result: { ...(rpcData || {}), document_no: documentNo } },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("inventory:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const parsed = thresholdSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Ngưỡng cảnh báo tồn kho phải là số nguyên 0–10.000." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("products")
    .update({ low_stock_threshold: parsed.data.lowStockThreshold })
    .eq("id", parsed.data.productId)
    .select("id, low_stock_threshold")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      {
        success: false,
        error: isMissingMigration011Error(error.message)
          ? "Chưa áp dụng migration 011_inventory_ledger_and_customers.sql."
          : "Không cập nhật được ngưỡng cảnh báo.",
      },
      { status: isMissingMigration011Error(error.message) ? 503 : 500 }
    );
  }
  if (!data) {
    return NextResponse.json({ success: false, error: "Không tìm thấy sản phẩm." }, { status: 404 });
  }

  await recordAdminAudit({
    actor: admin,
    action: "inventory.threshold",
    entityType: "product",
    entityId: String(parsed.data.productId),
    after: { low_stock_threshold: data.low_stock_threshold },
  });

  return NextResponse.json({ success: true, item: data });
}
