import { query } from "@/lib/db";

export async function audit(userId: string | null, action: string, entity: string, entityId?: string, details?: unknown) {
  try {
    await query("INSERT INTO audit_log (user_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5::jsonb)",
      [userId, action, entity, entityId ?? null, details === undefined ? null : JSON.stringify(details)]);
  } catch (e) {
    console.error("[audit]", e instanceof Error ? e.message : e);
  }
}
