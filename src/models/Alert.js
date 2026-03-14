import { query } from '../config/database.js';

/**
 * MODEL — Alert
 * Network-wide or agency-scoped operational notifications.
 * Examples: "Warming centre opens tonight", "Emergency beds critical (<10%)"
 */
export class Alert {
  static TYPES = ['capacity_critical', 'new_availability', 'closure', 'emergency', 'weather_event', 'general'];
  static SEVERITIES = ['info', 'warning', 'critical'];

  // ── Reads ────────────────────────────────────────────────────────────────

  static async findActive({ agencyId, role, limit = 20 } = {}) {
    const { rows } = await query(
      `SELECT al.*,
              a.name  AS agency_name,
              u.name  AS created_by_name
       FROM   alerts al
       LEFT JOIN agencies a ON a.id = al.agency_id
       LEFT JOIN users    u ON u.id = al.created_by
       WHERE  (al.expires_at IS NULL OR al.expires_at > NOW())
         AND  (al.is_network_wide = TRUE
               OR ($1::uuid IS NULL)
               OR al.agency_id = $1)
         AND  ($2::text IS NULL OR al.target_roles IS NULL OR $2 = ANY(al.target_roles))
       ORDER  BY
         CASE al.severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,
         al.created_at DESC
       LIMIT $3`,
      [agencyId ?? null, role ?? null, limit]
    );
    return rows;
  }

  static async findById(id) {
    const { rows } = await query(`SELECT * FROM alerts WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  // ── Writes ───────────────────────────────────────────────────────────────

  static async create({
    agencyId,
    resourceId,
    type,
    severity,
    title,
    message,
    isNetworkWide = false,
    targetRoles,
    expiresAt,
    createdBy,
  }) {
    const { rows } = await query(
      `INSERT INTO alerts
         (agency_id, resource_id, type, severity, title, message,
          is_network_wide, target_roles, expires_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [agencyId, resourceId, type, severity, title, message,
       isNetworkWide, targetRoles, expiresAt, createdBy]
    );
    return rows[0];
  }

  static async acknowledge(alertId, userId) {
    await query(
      `UPDATE alerts
       SET acknowledged_by = acknowledged_by || $1::jsonb
       WHERE id = $2
         AND NOT acknowledged_by @> $1::jsonb`,
      [JSON.stringify([{ user_id: userId, timestamp: new Date().toISOString() }]), alertId]
    );
  }

  static async expire(alertId) {
    const { rows } = await query(
      `UPDATE alerts SET expires_at = NOW() WHERE id = $1 RETURNING *`,
      [alertId]
    );
    return rows[0] ?? null;
  }
}
