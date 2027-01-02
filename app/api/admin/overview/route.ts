export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getOptionalIntegrationsStatus } from "@/lib/einvoice-server";

export async function GET() {
  const { admin, response } = await requireAdminApi("overview:read");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const canOrders = hasPermission(admin.role, "orders:read");
  const canProducts = hasPermission(admin.role, "products:read");
  const canQuotes = hasPermission(admin.role, "quotes:read");

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  const monthIso = startOfMonth.toISOString();

  const [
    pendingRes,
    paidRes,
    attentionRes,
    monthRevenueRes,
    recentOrdersRes,
    lowStockRes,
    newQuotesRes,
    recentQuotesRes,
  ] = await Promise.all([
    canOrders
      ? supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: null, error: null }),
    canOrders
      ? supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "paid")
      : Promise.resolve({ count: null, error: null }),
    canOrders
      ? supabase.from("orders").select("id", { count: "exact", head: true }).eq("needs_attention", true)
      : Promise.resolve({ count: null, error: null }),
    canOrders
      ? supabase
          .from("orders")
          .select("total_vnd, total_amount", { count: "exact" })
          .in("status", ["paid", "shipped", "completed"])
          .gte("created_at", monthIso)
          .range(0, 999)
      : Promise.resolve({ data: null, count: null, error: null }),
    canOrders
      ? supabase
          .from("orders")
          .select("id, order_code, customer_name, total_vnd, total_amount, status, created_at")
          .in("status", ["pending", "paid"])
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: null, error: null }),
    canProducts
      ? supabase
          .from("products")
          .select("id, name, sku, quantity", { count: "exact" })
          .eq("is_published", true)
          .lte("quantity", 3)
          .order("quantity", { ascending: true })
          .limit(5)
      : Promise.resolve({ data: null, count: null, error: null }),
    canQuotes
      ? supabase.from("quote_requests").select("id", { count: "exact", head: true }).eq("status", "new")
      : Promise.resolve({ count: null, error: null }),
    canQuotes
      ? supabase
          .from("quote_requests")
          .select("id, request_code, customer_name, service_type, created_at")
          .eq("status", "new")
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: null, error: null }),
  ]);

  let paidRevenueVnd: number | null = null;
  let revenueTruncated = false;
  if (canOrders && !monthRevenueRes.error && Array.isArray(monthRevenueRes.data)) {
    paidRevenueVnd = monthRevenueRes.data.reduce((sum, row) => {
      const amount = Number(row.total_vnd ?? row.total_amount ?? 0);
      return Number.isFinite(amount) && amount > 0 ? sum + Math.round(amount) : sum;
    }, 0);
    revenueTruncated = (monthRevenueRes.count ?? 0) > 1000;
  }

  return NextResponse.json({
    success: true,
    role: admin.role,
    monthLabel: `${startOfMonth.getMonth() + 1}/${startOfMonth.getFullYear()}`,
    integrations: getOptionalIntegrationsStatus(),
    metrics: {
      pendingOrders: canOrders ? pendingRes.count ?? 0 : null,
      paidOrders: canOrders ? paidRes.count ?? 0 : null,
      needsAttentionOrders: canOrders && !attentionRes.error ? attentionRes.count ?? 0 : canOrders ? 0 : null,
      paidRevenueVnd,
      revenueTruncated,
      lowStockCount: canProducts ? lowStockRes.count ?? 0 : null,
      newQuotes: canQuotes ? newQuotesRes.count ?? 0 : null,
    },
    actionQueue: {
      orders: canOrders && !recentOrdersRes.error ? recentOrdersRes.data || [] : [],
      lowStock: canProducts && !lowStockRes.error ? lowStockRes.data || [] : [],
      quotes: canQuotes && !recentQuotesRes.error ? recentQuotesRes.data || [] : [],
    },
  });
}
