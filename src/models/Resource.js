import { query } from '../config/database.js';

/**
 * MODEL — Resource
 * A specific bed block, service, outreach team, or unit offered by an agency.
 * Joined with resource_availability for live state.
 */
export class Resource {
  // ── Reads ────────────────────────────────────────────────────────────────

  static async findAll({ agencyId, type, isActive = true } = {}) {
    const conditions = ['($1::uuid IS NULL OR r.agency_id = $1)'];
    const values = [agencyId ?? null];
    let idx = 2;

    if (type) {
      conditions.push(`r.type = $${idx++}`);
      values.push(type);
    }
    if (isActive !== null) {
      conditions.push(`r.is_active = $${idx++}`);
      values.push(isActive);
    }

    const { rows } = await query(
      `SELECT r.*,
              a.name        AS agency_name,
              a.short_code  AS agency_short_code,
              ra.status,
              ra.available_count,
              ra.occupied_count,
              ra.reserved_count,
              ra.offline_count,
              ra.status_detail,
              ra.notes       AS availability_notes,
              ra.last_updated_at,
              ra.update_source,
              ra.data_confidence,
              ra.staleness_threshold_minutes,
              CASE
                WHEN ra.last_updated_at < NOW() - (ra.staleness_threshold_minutes || ' minutes')::interval
                THEN true ELSE false
              END AS is_stale
       FROM   resources r
       JOIN   agencies  a  ON a.id = r.agency_id
       LEFT JOIN resource_availability ra ON ra.resource_id = r.id
       WHERE  ${conditions.join(' AND ')}
       ORDER  BY a.name, r.name`,
      values
    );
    return rows;
  }

  static async findById(id) {
    const { rows } = await query(
      `SELECT r.*,
              a.name       AS agency_name,
              a.short_code AS agency_short_code,
              ra.*,
              CASE
                WHEN ra.last_updated_at < NOW() - (ra.staleness_threshold_minutes || ' minutes')::interval
                THEN true ELSE false
              END AS is_stale
       FROM   resources r
       JOIN   agencies  a  ON a.id = r.agency_id
       LEFT JOIN resource_availability ra ON ra.resource_id = r.id
       WHERE  r.id = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  /** Full-text + filter search across resources */
  static async search({ term, type, genderServed, acceptsPets, requiresNoId }) {
    const conditions = ['r.is_active = TRUE', 'r.is_visible = TRUE'];
    const values = [];
    let idx = 1;

    if (term) {
      conditions.push(
        `(r.name ILIKE $${idx} OR r.description ILIKE $${idx} OR a.name ILIKE $${idx})`
      );
      values.push(`%${term}%`);
      idx++;
    }
    if (type) {
      conditions.push(`r.type = $${idx++}`);
      values.push(type);
    }
    if (genderServed) {
      conditions.push(`$${idx++} = ANY(r.gender_served)`);
      values.push(genderServed);
    }
    if (acceptsPets === true) {
      conditions.push(`r.accepts_pets = TRUE`);
    }
    if (requiresNoId === true) {
      conditions.push(`r.requires_id = FALSE`);
    }

    const { rows } = await query(
      `SELECT r.id, r.name, r.type, r.latitude, r.longitude,
              r.gender_served, r.accepts_pets, r.requires_id,
              a.name AS agency_name, a.short_code AS agency_short_code,
              ra.status, ra.available_count, ra.last_updated_at,
              CASE
                WHEN ra.last_updated_at < NOW() - (ra.staleness_threshold_minutes || ' minutes')::interval
                THEN true ELSE false
              END AS is_stale
       FROM   resources r
       JOIN   agencies  a  ON a.id = r.agency_id
       LEFT JOIN resource_availability ra ON ra.resource_id = r.id
       WHERE  ${conditions.join(' AND ')}
       ORDER  BY ra.available_count DESC NULLS LAST, r.name`,
      values
    );
    return rows;
  }

  // ── Writes ───────────────────────────────────────────────────────────────

  static async create({
    agencyId, name, slug, type, description, totalCapacity,
    address, latitude, longitude, genderServed, ageMin, ageMax,
    acceptsPets, acceptsCouples, requiresId, sobrietyRequired, languages,
    hifsResourceId, metadata = {},
  }) {
    const { rows } = await query(
      `INSERT INTO resources
         (agency_id, name, slug, type, description, total_capacity,
          address, latitude, longitude, gender_served, age_min, age_max,
          accepts_pets, accepts_couples, requires_id, sobriety_required,
          languages, hifis_resource_id, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING *`,
      [agencyId, name, slug, type, description, totalCapacity,
       address, latitude, longitude, genderServed, ageMin, ageMax,
       acceptsPets, acceptsCouples, requiresId, sobrietyRequired,
       languages, hifsResourceId, JSON.stringify(metadata)]
    );
    return rows[0];
  }

  static async update(id, fields) {
    const allowed = [
      'name', 'description', 'total_capacity', 'address', 'latitude', 'longitude',
      'gender_served', 'age_min', 'age_max', 'accepts_pets', 'accepts_couples',
      'requires_id', 'sobriety_required', 'languages', 'metadata',
      'is_active', 'is_visible',
    ];
    const setClauses = [];
    const values = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (allowed.includes(key)) {
        setClauses.push(`${key} = $${idx++}`);
        values.push(value);
      }
    }

    if (!setClauses.length) return null;
    setClauses.push(`updated_at = NOW()`);
    values.push(id);

    const { rows } = await query(
      `UPDATE resources SET ${setClauses.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );
    return rows[0] ?? null;
  }
}
