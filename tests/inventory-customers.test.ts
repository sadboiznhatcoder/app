import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hasPermission } from "../lib/rbac";
import {
  CUSTOMER_GROUP_LABELS,
  buildCustomerDirectory,
  canonicalizePhone,
  getPhoneLookupVariants,
} from "../lib/customer-crm";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("Customer CRM aggregation & phone canonicalization (Phần 06)", () => {
  test("canonicalizePhone & getPhoneLookupVariants normalize +84/84/punctuation", () => {
    assert.equal(canonicalizePhone("0901 234.567"), "0901234567");
    assert.equal(canonicalizePhone("+84 901-234-567"), "0901234567");
    assert.equal(canonicalizePhone("84901234567"), "0901234567");
    assert.deepEqual(getPhoneLookupVariants("+84901234567"), [
      "0901234567",
      "+84901234567",
      "84901234567",
    ]);
  });

  test("buildCustomerDirectory merges orders, quotes, and CRM rows accurately", () => {
    const dir = buildCustomerDirectory({
      orders: [
        {
          phone: "+84901234567",
          customer_name: "Anh Hùng",
          company_name: "Xưởng Cơ Khí Hùng Phát",
          total_vnd: 12_500_000,
          status: "paid",
          created_at: "2026-03-10T09:00:00Z",
        },
        {
          phone: "0901.234.567",
          customer_name: "Anh Hùng",
          total_vnd: 5_000_000,
          status: "cancelled",
          created_at: "2026-03-11T09:00:00Z",
        },
        {
          phone: "0988777666",
          customer_name: "Chị Lan",
          total_vnd: 3_000_000,
          status: "pending",
          created_at: "2026-03-12T08:00:00Z",
        },
      ],
      quotes: [
        {
          phone: "0901234567",
          customer_name: "Anh Hùng",
          area: "Bình Dương",
          created_at: "2026-03-13T10:00:00Z",
        },
      ],
      crmRows: [
        {
          phone: "0901234567",
          tax_code: "3701234567",
          customer_group: "workshop",
          internal_note: "Máy phay Fanuc 0i-MD",
          updated_at: "2026-03-14T10:00:00Z",
        },
      ],
    });

    assert.equal(dir.length, 2);
    assert.equal(dir[0].phone, "0901234567");
    assert.equal(dir[0].orders_count, 2);
    assert.equal(dir[0].quotes_count, 1);
    assert.equal(dir[0].total_spent_vnd, 12_500_000);
    assert.equal(dir[0].customer_group, "workshop");
    assert.equal(dir[0].tax_code, "3701234567");
    assert.equal(dir[1].phone, "0988777666");
    assert.equal(dir[1].total_spent_vnd, 0);

    // Filter by Vietnamese unaccented search and customer group
    const filtered = buildCustomerDirectory({
      orders: [],
      quotes: [],
      crmRows: dir.map((d) => ({
        phone: d.phone,
        customer_name: d.customer_name,
        company_name: d.company_name,
        tax_code: d.tax_code,
        customer_group: d.customer_group,
      })),
      q: "hung phat",
      group: "workshop",
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].phone, "0901234567");
    assert.ok(Object.keys(CUSTOMER_GROUP_LABELS).includes("factory"));
  });
});

describe("RBAC permissions for inventory & customers (Phần 06)", () => {
  test("enforces strict role separation across inventory and customer permissions", () => {
    assert.equal(hasPermission("owner", "inventory:write"), true);
    assert.equal(hasPermission("owner", "customers:write"), true);

    assert.equal(hasPermission("warehouse", "inventory:read"), true);
    assert.equal(hasPermission("warehouse", "inventory:write"), true);
    assert.equal(hasPermission("warehouse", "customers:write"), false);

    assert.equal(hasPermission("sales", "customers:read"), true);
    assert.equal(hasPermission("sales", "customers:write"), true);
    assert.equal(hasPermission("sales", "inventory:write"), false);

    assert.equal(hasPermission("accountant", "inventory:read"), true);
    assert.equal(hasPermission("accountant", "customers:read"), true);
    assert.equal(hasPermission("accountant", "inventory:write"), false);
    assert.equal(hasPermission("accountant", "customers:write"), false);

    assert.equal(hasPermission("technician", "customers:read"), true);
    assert.equal(hasPermission("technician", "customers:write"), false);
    assert.equal(hasPermission("technician", "inventory:write"), false);
  });
});

describe("Migration 011, API routes & UI wiring (Phần 06)", () => {
  test("migration 011 is additive/idempotent, locks product rows FOR UPDATE, and sets search_path", () => {
    const sql = readProjectFile("supabase/migrations/011_inventory_ledger_and_customers.sql");
    const nonCommentLines = sql
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");

    assert.ok(!/\bDROP\s+TABLE\b/i.test(nonCommentLines));
    assert.ok(!/\bTRUNCATE\b/i.test(nonCommentLines));
    assert.ok(!/\bDELETE\s+FROM\b/i.test(nonCommentLines));
    assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS public.stock_movements"));
    assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS public.customers"));
    assert.ok(sql.includes("adjust_product_stock_atomic"));
    assert.ok(sql.includes("FOR UPDATE"));
    assert.ok(sql.includes("INSUFFICIENT_STOCK"));
    assert.ok(sql.includes("SET search_path = ''"));
    assert.ok(sql.includes("ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY"));
    assert.ok(sql.includes("ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY"));
    assert.ok(sql.includes("CÁCH HOÀN TÁC"));
  });

  test("inventory & customers APIs enforce RBAC, same-origin, atomic RPC, and audit logs", () => {
    const inv = readProjectFile("app/api/admin/inventory/route.ts");
    assert.ok(inv.includes('requireAdminApi("inventory:read")'));
    assert.ok(inv.includes('requireAdminApi("inventory:write")'));
    assert.ok(inv.includes("adjust_product_stock_atomic"));
    assert.ok(inv.includes("invalidateCacheTags"));
    assert.ok(inv.includes("recordAdminAudit"));
    assert.ok(inv.includes("migrationMissing"));

    const cust = readProjectFile("app/api/admin/customers/route.ts");
    assert.ok(cust.includes('requireAdminApi("customers:read")'));
    assert.ok(cust.includes('requireAdminApi("customers:write")'));
    assert.ok(cust.includes("isSameOriginRequest"));
    assert.ok(cust.includes("recordAdminAudit"));
    assert.ok(cust.includes("migrationMissing"));
    assert.ok(cust.includes("dataTruncated"));
  });

  test("inventory and customer UI panels enforce double-submit locks and dashboard RBAC integration", () => {
    const stockModal = readProjectFile("components/admin/StockAdjustModal.tsx");
    assert.ok(stockModal.includes("lockRef"));
    assert.ok(stockModal.includes("/api/admin/inventory"));

    const invPanel = readProjectFile("components/admin/AdminInventoryPanel.tsx");
    assert.ok(invPanel.includes("canWriteInventory"));
    assert.ok(invPanel.includes("AdminPagination"));

    const custModal = readProjectFile("components/admin/CustomerDetailModal.tsx");
    assert.ok(custModal.includes("lockRef"));
    assert.ok(custModal.includes("canWriteCustomers"));

    const custPanel = readProjectFile("components/admin/AdminCustomersPanel.tsx");
    assert.ok(custPanel.includes("/api/admin/customers"));
    assert.ok(custPanel.includes("AdminPagination"));

    const dashboard = readProjectFile("components/admin/AdminDashboardClient.tsx");
    assert.ok(dashboard.includes("AdminInventoryPanel"));
    assert.ok(dashboard.includes("AdminCustomersPanel"));
    assert.ok(dashboard.includes("canReadInventory"));
    assert.ok(dashboard.includes("canReadCustomers"));
  });
});
