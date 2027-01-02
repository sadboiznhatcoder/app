import "server-only";
import { getSupabaseAdminClient } from "./supabase/server";
import type { AdminUser } from "./types";
import { sanitizeAuditSnapshot } from "./audit-sanitize";

export { sanitizeAuditSnapshot };

export interface AuditLogInput {
  actor: AdminUser;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  note?: string;
}

/**
 * Best-effort append-only audit log writer. Never throws to avoid blocking primary mutations.
 */
export async function recordAdminAudit(input: AuditLogInput): Promise<void> {
  try {
    const supabase = getSupabaseAdminClient();
    if (!supabase) return;

    await supabase.from("admin_audit_logs").insert({
      actor_id: input.actor.userId,
      actor_email: input.actor.email,
      actor_role: input.actor.role,
      action: input.action.slice(0, 80),
      entity_type: input.entityType.slice(0, 60),
      entity_id: String(input.entityId).slice(0, 120),
      before_data: input.before === undefined ? null : sanitizeAuditSnapshot(input.before),
      after_data: input.after === undefined ? null : sanitizeAuditSnapshot(input.after),
      note: (input.note ?? "").slice(0, 400),
    });
  } catch {
    // Do not leak errors or block business transaction if migration 010 isn't applied yet
  }
}
