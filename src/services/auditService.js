import { query } from '../config/database.js';

/**
 * SERVICE — Audit
 * Appends an immutable record for every state-changing action.
 * Called by controllers; never exposed via an HTTP route directly.
 */
export async function auditLog({
  userId,
  agencyId,
  action,
  entityType,
  entityId,
  beforeState = null,
  afterState  = null,
  req,
}) {
  try {
    await query(
      `INSERT INTO audit_log
         (user_id, agency_id, action, entity_type, entity_id,
          before_state, after_state, ip_address, user_agent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        userId,
        agencyId,
        action,
        entityType,
        entityId ?? null,
        beforeState ? JSON.stringify(beforeState) : null,
        afterState  ? JSON.stringify(afterState)  : null,
        req?.ip ?? null,
        req?.headers?.['user-agent'] ?? null,
      ]
    );
  } catch (err) {
    // Audit failures must never break the primary request
    console.error('[Audit] Failed to write audit log:', err.message);
  }
}
