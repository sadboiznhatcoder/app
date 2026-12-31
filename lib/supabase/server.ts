import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getEnv, isSupabaseAdminConfigured, isSupabasePublicConfigured } from "../env";

/**
 * Server-side Supabase client tied to the current request cookies.
 * Respects Row Level Security as the authenticated user (or anon).
 */
export async function getSupabaseServerClient(): Promise<SupabaseClient | null> {
  if (!isSupabasePublicConfigured()) return null;

  const url = getEnv("NEXT_PUBLIC_SUPABASE_URL")!;
  const anonKey = getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY")!;
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component — cookie writes are ignored safely
        }
      },
    },
  });
}

/**
 * Public read-only Supabase client (no cookie access) for ISR/cached Server Components.
 * Uses only the anon key so RLS strictly enforces published-only reads.
 */
export function getSupabasePublicClient(): SupabaseClient | null {
  if (!isSupabasePublicConfigured()) return null;
  const url = getEnv("NEXT_PUBLIC_SUPABASE_URL")!;
  const anonKey = getEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY")!;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Privileged server-only client using SUPABASE_SERVICE_ROLE_KEY.
 * NEVER falls back to anon key. NEVER import in client code.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseAdminConfigured()) return null;
  const url = getEnv("NEXT_PUBLIC_SUPABASE_URL")!;
  const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY")!;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
