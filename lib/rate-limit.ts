import "server-only";
import { createHash } from "crypto";
import { getSupabaseAdminClient } from "./supabase/server";

const memoryBuckets = new Map<string, { count: number; expiresAt: number }>();

function hashIdentifier(raw: string): string {
  return createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const ip = forwarded?.split(",")[0]?.trim() || realIp?.trim() || "unknown";
  return ip;
}

function checkMemoryRateLimit(key: string, max: number, windowSeconds: number): boolean {
  const now = Date.now();
  const current = memoryBuckets.get(key);
  if (!current || current.expiresAt <= now) {
    memoryBuckets.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return true;
  }
  if (current.count >= max) {
    return false;
  }
  current.count += 1;
  memoryBuckets.set(key, current);
  return true;
}

/**
 * Persistent rate limiter backed by PostgreSQL RPC `public.check_rate_limit`.
 * Falls back to a bounded in-memory bucket only if Supabase service role is unavailable.
 * Stores hashed identifiers (never raw IP or PII).
 */
export async function checkRateLimit(
  scope: "login" | "order" | "lookup" | "quote" | "chat" | "tax-preview",
  identifier: string,
  max: number,
  windowSeconds: number
): Promise<boolean> {
  const key = `${scope}:${hashIdentifier(identifier)}`;
  const adminClient = getSupabaseAdminClient();

  if (adminClient) {
    try {
      const { data, error } = await adminClient.rpc("check_rate_limit", {
        p_key: key,
        p_max: max,
        p_window_seconds: windowSeconds,
      });
      if (!error && typeof data === "boolean") {
        return data;
      }
    } catch {
      // Fall through to memory limiter so transient RPC errors don't break checkout
    }
  }

  return checkMemoryRateLimit(key, max, windowSeconds);
}
