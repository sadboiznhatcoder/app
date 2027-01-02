import type { AdminRole } from "./types";

export type AdminPermission =
  | "overview:read"
  | "orders:read"
  | "orders:write"
  | "orders:reconcile"
  | "products:read"
  | "products:write"
  | "categories:read"
  | "categories:write"
  | "stock_returns:write"
  | "quotes:read"
  | "quotes:write"
  | "posts:read"
  | "posts:write"
  | "settings:write"
  | "audit:read"
  | "members:manage"
  | "inventory:read"
  | "inventory:write"
  | "customers:read"
  | "customers:write";

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  owner: "Chủ hệ thống",
  admin: "Quản trị (cũ)",
  sales: "Bán hàng",
  warehouse: "Kho vận",
  accountant: "Kế toán",
  technician: "Kỹ thuật viên",
};

export const ASSIGNABLE_ROLES: AdminRole[] = [
  "owner",
  "sales",
  "warehouse",
  "accountant",
  "technician",
];

const ALL_PERMISSIONS: AdminPermission[] = [
  "overview:read",
  "orders:read",
  "orders:write",
  "orders:reconcile",
  "products:read",
  "products:write",
  "categories:read",
  "categories:write",
  "stock_returns:write",
  "quotes:read",
  "quotes:write",
  "posts:read",
  "posts:write",
  "settings:write",
  "audit:read",
  "members:manage",
  "inventory:read",
  "inventory:write",
  "customers:read",
  "customers:write",
];

export const ROLE_PERMISSIONS: Record<AdminRole, ReadonlySet<AdminPermission>> = {
  owner: new Set<AdminPermission>(ALL_PERMISSIONS),
  // Giữ tương thích ngược cho tài khoản role='admin' đã có trước Phần 5/10
  admin: new Set<AdminPermission>(ALL_PERMISSIONS),
  sales: new Set<AdminPermission>([
    "overview:read",
    "orders:read",
    "orders:write",
    "products:read",
    "categories:read",
    "quotes:read",
    "quotes:write",
    "customers:read",
    "customers:write",
  ]),
  warehouse: new Set<AdminPermission>([
    "overview:read",
    "orders:read",
    "orders:write",
    "products:read",
    "products:write",
    "categories:read",
    "categories:write",
    "stock_returns:write",
    "inventory:read",
    "inventory:write",
  ]),
  accountant: new Set<AdminPermission>([
    "overview:read",
    "orders:read",
    "orders:reconcile",
    "products:read",
    "inventory:read",
    "customers:read",
    "audit:read",
  ]),
  technician: new Set<AdminPermission>([
    "overview:read",
    "products:read",
    "quotes:read",
    "quotes:write",
    "posts:read",
    "posts:write",
    "customers:read",
  ]),
};

export function normalizeAdminRole(raw: unknown): AdminRole | null {
  if (
    raw === "owner" ||
    raw === "admin" ||
    raw === "sales" ||
    raw === "warehouse" ||
    raw === "accountant" ||
    raw === "technician"
  ) {
    return raw;
  }
  return null;
}

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function getDefaultAdminRoute(role: AdminRole): string {
  if (hasPermission(role, "overview:read")) return "/admin/dashboard";
  if (hasPermission(role, "orders:read")) return "/admin/dashboard?tab=orders";
  return "/admin/dashboard";
}
