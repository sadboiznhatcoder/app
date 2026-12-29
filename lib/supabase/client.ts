"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function isBrowserSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && key && /^https?:\/\//.test(url));
}

/**
 * Browser client used strictly for Supabase Auth sign-in/sign-out and
 * authenticated admin image uploads when configured. Never bypasses RLS.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (!url || !key || !/^https?:\/\//.test(url)) {
    throw new Error("Hệ thống chưa cấu hình biến môi trường Supabase.");
  }

  browserClient = createBrowserClient(url, key);
  return browserClient;
}
