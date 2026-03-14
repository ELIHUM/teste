import { query } from '../config/database.js';

/**
 * MODEL — Referral
 * Cross-agency warm handoffs. NO client PII stored here.
 * Only operational context (opaque token, initials optional, notes).
 */
export class Referral {
  static STATUSES = ['pending', 'accepted', 'declined', 'completed', 'cancelled'];
  static PRIORITIES = ['routine', 'urgent', 'emergency'];

  // ── Reads ────────────────────────────────────────────────────────────────

  static async findById(id) {
    const { rows } = await query(
      `SELECT rf.*,
              fa.name  AS from_agency_name,
              ta.name  AS to_agency_name,
              r.name   AS resource_name,
              r.type   AS resource_type,
              cu.name  AS created_by_name,
              au.name  AS assigned_to_name
       FROM   referrals rf
       JOIN   agencies fa ON fa.id = rf.from_agency_id
       JOIN   agencies ta ON ta.id = rf.to_agency_id
       LEFT JOIN resources r ON r.id = rf.resource_id
       LEFT JOIN users cu ON cu.id = rf.created_by
       LEFT JOIN users au ON au.id = rf.assigned_to
       WHERE  rf.id = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  static async findByAgency(agencyId, { direction = 'both', status, limit = 50, offset = 0 } = {}) {
    const conditions = [];
    const values = [agencyId];
    let idx = 2;

    if (direction === 'outbound') conditions.push(`rf.from_agency_id = $1`);
    else if (direction === 'inbound') conditions.push(`rf.to_agency_id = $1`);
    else conditions.push(`(rf.from_agency_id = $1 OR rf.to_agency_id = $1)`);

    if (status) {
      conditions.push(`rf.status = $${idx++}`);
      values.push(status);
    }

    values.push(limit, offset);

    const { rows } = await query(
      `SELECT rf.*,
              fa.name AS from_agency_name,
              ta.name AS to_agency_name,
              r.name  AS resource_name
       FROM   referrals rf
       JOIN   agencies fa ON fa.id = rf.from_agency_id
       JOIN   agencies ta ON ta.id = rf.to_agency_id
       LEFT JOIN resources r ON r.id = rf.resource_id
       WHERE  ${conditions.join(' AND ')}
       ORDER  BY
         CASE rf.priority WHEN 'emergency' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END,
         rf.created_at DESC
       LIMIT $${idx++} OFFSET $${idx}`,
      values
    );
    return rows;
  }

  // ── Writes ───────────────────────────────────────────────────────────────

  static async create({
    clientToken,
    clientInitials,
    fromAgencyId,
    toAgencyId,
    resourceId,
    priority = 'routine',
    notes,
    createdBy,
  }) {
    const { rows } = await query(
      `INSERT INTO referrals
         (client_token, client_initials, from_agency_id, to_agency_id,
          resource_id, status, priority, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8)
       RETURNING *`,
      [clientToken, clientInitials, fromAgencyId, toAgencyId,
       resourceId, priority, notes, createdBy]
    );
    return rows[0];
  }

  static async updateStatus(id, { status, declineReason, assignedTo }) {
    const { rows } = await query(
      `UPDATE referrals
       SET    status         = $1,
              decline_reason = $2,
              assigned_to    = COALESCE($3, assigned_to),
              completed_at   = CASE WHEN $1 IN ('completed','cancelled') THEN NOW() END,
              updated_at     = NOW()
       WHERE  id = $4
       RETURNING *`,
      [status, declineReason ?? null, assignedTo ?? null, id]
    );
    return rows[0] ?? null;
  }
}
