import { query, transaction } from '../config/database.js';

/**
 * MODEL — Availability
 * Manages the live state of every resource + the full audit log.
 * Two tables: resource_availability (current) + availability_log (history).
 */
export class Availability {
  // ── Current state ────────────────────────────────────────────────────────

  static async findByResource(resourceId) {
    const { rows } = await query(
      `SELECT ra.*,
              CASE
                WHEN ra.last_updated_at < NOW() - (ra.staleness_threshold_minutes || ' minutes')::interval
                THEN true ELSE false
              END AS is_stale
       FROM resource_availability ra
       WHERE ra.resource_id = $1`,
      [resourceId]
    );
    return rows[0] ?? null;
  }

  /** Upsert live state + append to audit log atomically */
  static async update({
    resourceId,
    availableCount,
    occupiedCount,
    reservedCount = 0,
    offlineCount = 0,
    status,
    statusDetail,
    notes,
    nextOpening,
    updatedBy,
    updateSource = 'manual',
    dataConfidence = 'high',
  }, client = null) {
    const run = client ? client.query.bind(client) : query;

    // Fetch previous state for audit
    const prev = await Availability.findByResource(resourceId);

    // Upsert current state
    const { rows: [current] } = await run(
      `INSERT INTO resource_availability
         (resource_id, available_count, occupied_count, reserved_count,
          offline_count, status, status_detail, notes, next_opening,
          last_updated_by, last_updated_at, update_source, data_confidence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW(),$11,$12)
       ON CONFLICT (resource_id) DO UPDATE SET
         available_count   = EXCLUDED.available_count,
         occupied_count    = EXCLUDED.occupied_count,
         reserved_count    = EXCLUDED.reserved_count,
         offline_count     = EXCLUDED.offline_count,
         status            = EXCLUDED.status,
         status_detail     = EXCLUDED.status_detail,
         notes             = EXCLUDED.notes,
         next_opening      = EXCLUDED.next_opening,
         last_updated_by   = EXCLUDED.last_updated_by,
         last_updated_at   = NOW(),
         update_source     = EXCLUDED.update_source,
         data_confidence   = EXCLUDED.data_confidence
       RETURNING *`,
      [resourceId, availableCount, occupiedCount, reservedCount,
       offlineCount, status, statusDetail, notes, nextOpening,
       updatedBy, updateSource, dataConfidence]
    );

    // Append to audit log
    await run(
      `INSERT INTO availability_log
         (resource_id, previous_status, new_status,
          previous_available, new_available,
          notes, updated_by, update_source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [resourceId,
       prev?.status ?? null, current.status,
       prev?.available_count ?? null, current.available_count,
       notes, updatedBy, updateSource]
    );

    return current;
  }

  /** Bulk update (used by HIFIS sync adapter) */
  static async bulkUpdate(updates) {
    return transaction(async (client) => {
      const results = [];
      for (const u of updates) {
        results.push(await Availability.update(u, client));
      }
      return results;
    });
  }

  // ── History ──────────────────────────────────────────────────────────────

  static async getLog(resourceId, { limit = 50, offset = 0 } = {}) {
    const { rows } = await query(
      `SELECT al.*,
              u.name AS updated_by_name,
              u.agency_id AS updated_by_agency_id
       FROM   availability_log al
       LEFT JOIN users u ON u.id = al.updated_by
       WHERE  al.resource_id = $1
       ORDER  BY al.created_at DESC
       LIMIT  $2 OFFSET $3`,
      [resourceId, limit, offset]
    );
    return rows;
  }

  /** Resources that have not been updated past their staleness threshold */
  static async findStale() {
    const { rows } = await query(
      `SELECT r.id, r.name, r.agency_id,
              a.name AS agency_name,
              ra.last_updated_at,
              ra.staleness_threshold_minutes,
              EXTRACT(EPOCH FROM (NOW() - ra.last_updated_at)) / 60 AS minutes_since_update
       FROM   resource_availability ra
       JOIN   resources r ON r.id = ra.resource_id
       JOIN   agencies  a ON a.id = r.agency_id
       WHERE  r.is_active = TRUE
         AND  ra.last_updated_at < NOW() - (ra.staleness_threshold_minutes || ' minutes')::interval
       ORDER  BY ra.last_updated_at ASC`
    );
    return rows;
  }

  /** Network-wide summary counts */
  static async networkSummary() {
    const { rows } = await query(
      `SELECT
         r.type,
         COUNT(*)                                        AS total_resources,
         SUM(ra.available_count)                         AS total_available,
         SUM(ra.occupied_count)                          AS total_occupied,
         SUM(r.total_capacity)                           AS total_capacity,
         COUNT(*) FILTER (WHERE ra.status = 'available') AS resources_available,
         COUNT(*) FILTER (WHERE ra.status = 'full')      AS resources_full,
         COUNT(*) FILTER (WHERE ra.status = 'closed')    AS resources_closed,
         COUNT(*) FILTER (
           WHERE ra.last_updated_at < NOW() - (ra.staleness_threshold_minutes || ' minutes')::interval
         )                                               AS stale_count
       FROM   resources r
       LEFT JOIN resource_availability ra ON ra.resource_id = r.id
       WHERE  r.is_active = TRUE
       GROUP  BY r.type
       ORDER  BY r.type`
    );
    return rows;
  }
}
