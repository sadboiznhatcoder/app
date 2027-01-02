const REDACTED_KEY_RE = /(password|secret|token|api[_-]?key|authorization|cookie|hash)/i;

/**
 * Strips credential/token fields before persisting JSON snapshots to admin_audit_logs.
 */
export function sanitizeAuditSnapshot(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return null;
  if (depth > 4) return "[truncated]";
  if (typeof value === "string") {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => sanitizeAuditSnapshot(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEY_RE.test(k)) {
        out[k] = "[redacted]";
      } else {
        out[k] = sanitizeAuditSnapshot(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}
