export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest, requireAdminApi } from "@/lib/auth";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { recordAdminAudit } from "@/lib/audit-log";
import { buildPaginatedResult, normalizePagination } from "@/lib/catalog-query";
import {
  buildCustomerDirectory,
  canonicalizePhone,
  getPhoneLookupVariants,
} from "@/lib/customer-crm";

const updateCustomerSchema = z.object({
  phone: z.string().trim().min(8).max(20),
  customer_name: z.string().trim().min(1, "Vui lòng nhập tên khách hàng.").max(120),
  email: z.union([z.literal(""), z.string().trim().email("Email không hợp lệ.").max(120)]).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  company_name: z.string().trim().max(160).optional().default(""),
  tax_code: z.string().trim().max(30).optional().default(""),
  customer_group: z.enum(["retail", "workshop", "factory", "dealer"]).default("retail"),
  internal_note: z.string().trim().max(1000).optional().default(""),
});

function isMissingCustomersTable(message: string | undefined): boolean {
  if (!message) return false;
  return message.includes("customers") || message.includes("does not exist");
}

export async function GET(request: Request) {
  const { response } = await requireAdminApi("customers:read");
  if (response) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawPhone = searchParams.get("phone")?.trim() || "";

  if (rawPhone) {
    const cleanPhone = canonicalizePhone(rawPhone);
    if (!/^[0-9]{8,15}$/.test(cleanPhone)) {
      return NextResponse.json(
        { success: false, error: "Số điện thoại tra cứu chưa hợp lệ." },
        { status: 400 }
      );
    }

    const variants = getPhoneLookupVariants(cleanPhone);
    const [ordersRes, quotesRes, crmRes] = await Promise.all([
      supabase
        .from("orders")
        .select(
          "id, order_code, customer_name, phone, email, address, company_name, tax_code, total_amount, total_vnd, status, created_at"
        )
        .in("phone", variants)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("quote_requests")
        .select(
          "id, request_code, customer_name, phone, email, company_name, service_type, machine_type, area, status, created_at"
        )
        .in("phone", variants)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("customers")
        .select(
          "phone, customer_name, email, address, company_name, tax_code, customer_group, internal_note, updated_at"
        )
        .eq("phone", cleanPhone)
        .maybeSingle(),
    ]);

    const migrationMissing = Boolean(crmRes.error && isMissingCustomersTable(crmRes.error.message));
    const crmRows = !crmRes.error && crmRes.data ? [crmRes.data] : [];
    const summary =
      buildCustomerDirectory({
        orders: ordersRes.data || [],
        quotes: quotesRes.data || [],
        crmRows,
      })[0] || null;

    if (!summary) {
      return NextResponse.json({ success: false, error: "Không tìm thấy hồ sơ khách hàng." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      migrationMissing,
      customer: summary,
      orders: ordersRes.data || [],
      quotes: quotesRes.data || [],
    });
  }

  const { page, pageSize } = normalizePagination(
    Number(searchParams.get("page") || 1),
    Number(searchParams.get("pageSize") || 25),
    25,
    100
  );
  const q = searchParams.get("q") || "";
  const group = searchParams.get("group") || "";

  const [ordersRes, quotesRes, crmRes] = await Promise.all([
    supabase
      .from("orders")
      .select("phone, customer_name, email, address, company_name, tax_code, total_amount, total_vnd, status, created_at")
      .order("created_at", { ascending: false })
      .range(0, 1999),
    supabase
      .from("quote_requests")
      .select("phone, customer_name, email, company_name, area, created_at")
      .order("created_at", { ascending: false })
      .range(0, 1999),
    supabase
      .from("customers")
      .select("phone, customer_name, email, address, company_name, tax_code, customer_group, internal_note, updated_at")
      .order("updated_at", { ascending: false })
      .range(0, 1999),
  ]);

  if (ordersRes.error && quotesRes.error) {
    return NextResponse.json(
      { success: false, error: "Không tải được danh bạ khách hàng." },
      { status: 500 }
    );
  }

  const migrationMissing = Boolean(crmRes.error && isMissingCustomersTable(crmRes.error.message));
  const fullList = buildCustomerDirectory({
    orders: ordersRes.data || [],
    quotes: quotesRes.data || [],
    crmRows: crmRes.error ? [] : crmRes.data || [],
    q,
    group,
  });

  const start = (page - 1) * pageSize;
  const pageItems = fullList.slice(start, start + pageSize);
  const dataTruncated =
    (ordersRes.data?.length ?? 0) >= 2000 || (quotesRes.data?.length ?? 0) >= 2000;

  return NextResponse.json({
    success: true,
    migrationMissing,
    dataTruncated,
    ...buildPaginatedResult(pageItems, fullList.length, page, pageSize),
  });
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ success: false, error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }
  const { admin, response } = await requireAdminApi("customers:write");
  if (response || !admin) return response;

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, error: "Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 }
    );
  }

  const parsed = updateCustomerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Dữ liệu khách hàng chưa hợp lệ." },
      { status: 400 }
    );
  }

  const cleanPhone = canonicalizePhone(parsed.data.phone);
  if (!/^[0-9]{8,15}$/.test(cleanPhone)) {
    return NextResponse.json(
      { success: false, error: "Số điện thoại khách hàng phải gồm 8–15 chữ số." },
      { status: 400 }
    );
  }

  const { data: prev, error: prevErr } = await supabase
    .from("customers")
    .select("phone, customer_name, email, address, company_name, tax_code, customer_group, internal_note")
    .eq("phone", cleanPhone)
    .maybeSingle();

  if (prevErr && isMissingCustomersTable(prevErr.message)) {
    return NextResponse.json(
      { success: false, error: "Chưa áp dụng migration 011_inventory_ledger_and_customers.sql." },
      { status: 503 }
    );
  }

  const payload = {
    phone: cleanPhone,
    customer_name: parsed.data.customer_name,
    email: parsed.data.email,
    address: parsed.data.address,
    company_name: parsed.data.company_name,
    tax_code: parsed.data.tax_code,
    customer_group: parsed.data.customer_group,
    internal_note: parsed.data.internal_note,
    updated_by: admin.userId,
  };

  const { data, error } = await supabase
    .from("customers")
    .upsert(payload, { onConflict: "phone" })
    .select("phone, customer_name, email, address, company_name, tax_code, customer_group, internal_note, updated_at")
    .single();

  if (error) {
    return NextResponse.json(
      {
        success: false,
        error: isMissingCustomersTable(error.message)
          ? "Chưa áp dụng migration 011_inventory_ledger_and_customers.sql."
          : "Không lưu được hồ sơ khách hàng.",
      },
      { status: isMissingCustomersTable(error.message) ? 503 : 500 }
    );
  }

  await recordAdminAudit({
    actor: admin,
    action: "customer.upsert",
    entityType: "customer",
    entityId: cleanPhone,
    before: prev ?? null,
    after: {
      customer_name: data.customer_name,
      customer_group: data.customer_group,
      company_name: data.company_name,
      tax_code: data.tax_code,
    },
  });

  return NextResponse.json({ success: true, item: data });
}
