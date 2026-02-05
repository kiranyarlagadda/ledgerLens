import { Pool } from "pg";

export async function recordAuditEvent(
  db: Pool,
  eventType: string,
  actorUserId: string | null,
  ip: string | null,
  metadata: Record<string, unknown> | null
) {
  await db.query(
    "INSERT INTO audit_events (event_type, actor_user_id, ip, metadata) VALUES ($1, $2, $3, $4)",
    [eventType, actorUserId, ip, metadata]
  );
}
