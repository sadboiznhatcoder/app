import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ADMIN_ROLE_LABELS,
  ASSIGNABLE_ROLES,
  getDefaultAdminRoute,
  hasPermission,
  normalizeAdminRole,
} from "../lib/rbac";
import { sanitizeAuditSnapshot } from "../lib/audit-sanitize";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(join(ROOT, relPath), "utf8");
}

describe("RBAC matrix & role helpers (Phần 05)", () => {
  test("ASSIGNABLE_ROLES covers 5 distinct staff roles and labels exist", () => {
    assert.deepEqual(ASSIGNABLE_ROLES, [
      "owner",
      "sales",
      "warehouse",
      "accountant",
      "technician",
    ]);
    for (const role of [...ASSIGNABLE_ROLES, "admin" as const]) {
      assert.ok(ADMIN_ROLE_LABELS[role].length > 0);
    }
  });

  test("normalizeAdminRole fails closed on unknown values", () => {
    assert.equal(normalizeAdminRole("owner"), "owner");
    assert.equal(normalizeAdminRole("admin"), "admin");
    assert.equal(normalizeAdminRole("accountant"), "accountant");
    assert.equal(normalizeAdminRole("superadmin"), null);
    assert.equal(normalizeAdminRole(""), null);
    assert.equal(normalizeAdminRole(null), null);
    assert.equal(normalizeAdminRole(123), null);
  });

  test("enforces strict role separation across permissions", () => {
    assert.equal(hasPermission("owner", "members:manage"), true);
    assert.equal(hasPermission("admin", "members:manage"), true);

    // Accountant reconciles transfers and views audit logs, cannot mutate orders or inventory
    assert.equal(hasPermission("accountant", "orders:read"), true);
    assert.equal(hasPermission("accountant", "orders:reconcile"), true);
    assert.equal(hasPermission("accountant", "audit:read"), true);
    assert.equal(hasPermission("accountant", "orders:write"), false);
    assert.equal(hasPermission("accountant", "products:write"), false);
    assert.equal(hasPermission("accountant", "members:manage"), false);

    // Sales manages quotes & order status, cannot reconcile bank transfers or edit products
    assert.equal(hasPermission("sales", "orders:write"), true);
    assert.equal(hasPermission("sales", "quotes:write"), true);
    assert.equal(hasPermission("sales", "orders:reconcile"), false);
    assert.equal(hasPermission("sales", "products:write"), false);

    // Warehouse manages products, categories & stock returns, cannot manage members or reconcile
    assert.equal(hasPermission("warehouse", "products:write"), true);
    assert.equal(hasPermission("warehouse", "categories:write"), true);
    assert.equal(hasPermission("warehouse", "stock_returns:write"), true);
    assert.equal(hasPermission("warehouse", "orders:reconcile"), false);
    assert.equal(hasPermission("warehouse", "members:manage"), false);

    // Technician handles repair quotes & knowledge posts, no access to customer orders
    assert.equal(hasPermission("technician", "quotes:write"), true);
    assert.equal(hasPermission("technician", "posts:write"), true);
    assert.equal(hasPermission("technician", "orders:read"), false);
    assert.equal(hasPermission("technician", "orders:write"), false);
    assert.equal(hasPermission("technician", "orders:reconcile"), false);
  });

  test("getDefaultAdminRoute always resolves to valid /admin/dashboard paths", () => {
    for (const role of [...ASSIGNABLE_ROLES, "admin" as const]) {
      const route = getDefaultAdminRoute(role);
      assert.ok(route.startsWith("/admin/dashboard"), `Unexpected route ${route}`);
      assert.ok(!route.includes("/admin/tong-quan"));
      assert.ok(!route.includes("/admin/don-hang"));
    }
  });
});

describe("Audit snapshot sanitization (Phần 05)", () => {
  test("redacts credential and token keys recursively and bounds depth/length", () => {
    const cleaned = sanitizeAuditSnapshot({
      name: "Biến tần Delta",
      password: "secret-password",
      nested: {
        api_key: "key-123",
        apiKey: "key-456",
        authorization: "Bearer xyz",
        cookie: "sid=abc",
        ip_hash: "deadbeef",
        secretToken: "tok",
        safeNote: "x".repeat(600),
      },
      deep: { a: { b: { c: { d: { tooDeep: "hidden" } } } } },
    }) as Record<string, unknown>;

    assert.equal(cleaned.name, "Biến tần Delta");
    assert.equal(cleaned.password, "[redacted]");
    const nested = cleaned.nested as Record<string, unknown>;
    assert.equal(nested.api_key, "[redacted]");
    assert.equal(nested.apiKey, "[redacted]");
    assert.equal(nested.authorization, "[redacted]");
    assert.equal(nested.cookie, "[redacted]");
    assert.equal(nested.ip_hash, "[redacted]");
    assert.equal(nested.secretToken, "[redacted]");
    assert.equal((nested.safeNote as string).length, 501);
    assert.equal(
      ((((cleaned.deep as Record<string, unknown>).a as Record<string, unknown>).b as Record<string, unknown>).c as Record<string, unknown>).d,
      "[truncated]"
    );
  });
});

describe("Server API RBAC, audit logging & migration 010 safety (Phần 05)", () => {
  test("all admin API routes enforce specific RBAC permissions and record audit trails", () => {
    const routeChecks: Array<{ file: string; snippets: string[] }> = [
      {
        file: "app/api/admin/products/route.ts",
        snippets: ['requireAdminApi("products:read")', 'requireAdminApi("products:write")', "recordAdminAudit"],
      },
      {
        file: "app/api/admin/categories/route.ts",
        snippets: ['requireAdminApi("categories:read")', 'requireAdminApi("categories:write")', "recordAdminAudit"],
      },
      {
        file: "app/api/admin/posts/route.ts",
        snippets: ['requireAdminApi("posts:read")', 'requireAdminApi("posts:write")', "recordAdminAudit"],
      },
      {
        file: "app/api/admin/quotes/route.ts",
        snippets: ['requireAdminApi("quotes:read")', 'requireAdminApi("quotes:write")', "recordAdminAudit"],
      },
      {
        file: "app/api/admin/settings/route.ts",
        snippets: ['requireAdminApi("settings:write")', "recordAdminAudit"],
      },
      {
        file: "app/api/admin/stock-returns/route.ts",
        snippets: ['requireAdminApi("orders:read")', 'requireAdminApi("stock_returns:write")', "recordAdminAudit"],
      },
      {
        file: "app/api/admin/orders/route.ts",
        snippets: [
          'requireAdminApi("orders:read")',
          'hasPermission(admin.role, "orders:reconcile")',
          'hasPermission(admin.role, "orders:write")',
          "order.reconcile",
          "recordAdminAudit",
        ],
      },
      {
        file: "app/api/admin/orders/export/route.ts",
        snippets: ['requireAdminApi("orders:read")'],
      },
      {
        file: "app/api/admin/upload/route.ts",
        snippets: ['hasPermission(admin.role, "products:write")', 'hasPermission(admin.role, "posts:write")', "recordAdminAudit"],
      },
      {
        file: "app/api/admin/audit-logs/route.ts",
        snippets: ['requireAdminApi("audit:read")', "escapeLikePattern", "migrationMissing"],
      },
      {
        file: "app/api/admin/members/route.ts",
        snippets: ['requireAdminApi("members:manage")', "userId === admin.userId", "recordAdminAudit"],
      },
      {
        file: "app/api/admin/overview/route.ts",
        snippets: ['requireAdminApi("overview:read")', "revenueTruncated"],
      },
    ];

    for (const check of routeChecks) {
      const src = readProjectFile(check.file);
      for (const s of check.snippets) {
        assert.ok(src.includes(s), `${check.file} missing expected check: ${s}`);
      }
    }
  });

  test("migration 010 is additive/idempotent, sets search_path, enables RLS, and avoids destructive DDL", () => {
    const sql = readProjectFile("supabase/migrations/010_admin_rbac_and_audit_logs.sql");
    const nonCommentLines = sql
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");

    assert.ok(!/\bDROP\s+TABLE\b/i.test(nonCommentLines));
    assert.ok(!/\bTRUNCATE\b/i.test(nonCommentLines));
    assert.ok(!/\bDELETE\s+FROM\b/i.test(nonCommentLines));
    assert.ok(sql.includes("SET search_path = ''"));
    assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS public.admin_audit_logs"));
    assert.ok(sql.includes("ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY"));
    assert.ok(sql.includes("CÁCH HOÀN TÁC"));
  });

  test("admin UI components enforce RBAC visibility, safe fetching, and double-submit protection", () => {
    const dashboard = readProjectFile("components/admin/AdminDashboardClient.tsx");
    assert.ok(dashboard.includes("AdminOverviewPanel"));
    assert.ok(dashboard.includes("AdminReconcileForm"));
    assert.ok(dashboard.includes("AdminSecurityPanel"));
    assert.ok(dashboard.includes("canReadOrders"));
    assert.ok(dashboard.includes("canReconcileOrders"));
    assert.ok(dashboard.includes("res.status === 401"));

    const reconcile = readProjectFile("components/admin/AdminReconcileForm.tsx");
    assert.ok(reconcile.includes("submitLockRef"));
    assert.ok(reconcile.includes('action: "reconcile"'));

    const security = readProjectFile("components/admin/AdminSecurityPanel.tsx");
    assert.ok(security.includes("saveLockRef"));
    assert.ok(security.includes("m.user_id === currentAdmin.userId"));
    assert.ok(security.includes("/api/admin/audit-logs"));

    const lifecycle = readProjectFile("components/admin/OrderLifecycleControls.tsx");
    assert.ok(lifecycle.includes("canWriteOrders"));
    assert.ok(lifecycle.includes("canWriteStockReturns"));
  });
});
