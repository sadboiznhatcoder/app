import "server-only";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { getSupabaseAdminClient, getSupabaseServerClient } from "./supabase/server";
import type { AdminUser } from "./types";

/**
 * Verifies the current request has a valid Supabase Auth user AND an active row
 * in `public.admins`. Returns null when unauthenticated, not admin, or unconfigured.
 */
export async function getAuthenticatedAdmin(): Promise<AdminUser | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  // Query admins table via service role when available, else via the authenticated user's RLS self-select
  const client = getSupabaseAdminClient() ?? supabase;
  const { data: adminRow, error: adminError } = await client
    .from("admins")
    .select("user_id, email, role, is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (adminError || !adminRow) return null;

  return {
    userId: adminRow.user_id,
    email: adminRow.email,
    role: adminRow.role === "owner" ? "owner" : "admin",
  };
}

/**
 * Server Component guard: redirects unauthenticated or non-admin users to /admin.
 */
export async function requireAdminPage(): Promise<AdminUser> {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin");
  }
  return admin;
}

/**
 * Route Handler guard: returns { admin } or a 401/403 JSON NextResponse.
 */
export async function requireAdminApi(): Promise<
  { admin: AdminUser; response: null } | { admin: null; response: NextResponse }
> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return {
      admin: null,
      response: NextResponse.json(
        { success: false, error: "Hệ thống chưa sẵn sàng. Vui lòng thử lại sau." },
        { status: 503 }
      ),
    };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      admin: null,
      response: NextResponse.json(
        { success: false, error: "Vui lòng đăng nhập quản trị." },
        { status: 401 }
      ),
    };
  }

  const client = getSupabaseAdminClient() ?? supabase;
  const { data: adminRow } = await client
    .from("admins")
    .select("user_id, email, role, is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!adminRow) {
    return {
      admin: null,
      response: NextResponse.json(
        { success: false, error: "Tài khoản không có quyền quản trị." },
        { status: 403 }
      ),
    };
  }

  return {
    admin: {
      userId: adminRow.user_id,
      email: adminRow.email,
      role: adminRow.role === "owner" ? "owner" : "admin",
    },
    response: null,
  };
}

/**
 * Verify request Origin matches Host on state-changing routes when Origin header is present.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}
