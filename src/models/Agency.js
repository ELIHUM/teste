import { query } from '../config/database.js';

/**
 * MODEL — Agency
 * Represents one of the ~28 organizations in the GMHSC network.
 * All DB access for agencies lives here. Controllers never write SQL.
 */
export class Agency {
  // ── Reads ────────────────────────────────────────────────────────────────

  static async findAll({ includeInactive = false } = {}) {
    const sql = `
      SELECT a.*,
             COUNT(r.id) FILTER (WHERE r.is_active) AS resource_count
      FROM   agencies a
      LEFT JOIN resources r ON r.agency_id = a.id
      WHERE  ($1 OR a.is_active = TRUE)
      GROUP  BY a.id
      ORDER  BY a.name
    `;
    const { rows } = await query(sql, [includeInactive]);
    return rows;
  }

  static async findById(id) {
    const { rows } = await query(
      `SELECT * FROM agencies WHERE id = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  static async findByShortCode(shortCode) {
    const { rows } = await query(
      `SELECT * FROM agencies WHERE short_code = $1`,
      [shortCode]
    );
    return rows[0] ?? null;
  }

  // ── Writes ───────────────────────────────────────────────────────────────

  static async create({
    name,
    shortCode,
    type,
    address,
    latitude,
    longitude,
    phone,
    email,
    website,
    hifsOrgId,
    metadata = {},
  }) {
    const { rows } = await query(
      `INSERT INTO agencies
         (name, short_code, type, address, latitude, longitude,
          phone, email, website, hifis_org_id, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [name, shortCode, type, address, latitude, longitude,
       phone, email, website, hifsOrgId, JSON.stringify(metadata)]
    );
    return rows[0];
  }

  static async update(id, fields) {
    const allowed = [
      'name', 'type', 'address', 'latitude', 'longitude',
      'phone', 'email', 'website', 'hifis_org_id', 'metadata', 'is_active',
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
      `UPDATE agencies SET ${setClauses.join(', ')}
       WHERE  id = $${idx}
       RETURNING *`,
      values
    );
    return rows[0] ?? null;
  }

  static async deactivate(id) {
    return Agency.update(id, { is_active: false });
  }
}
