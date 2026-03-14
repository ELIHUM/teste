import { query } from '../config/database.js';
import bcrypt from 'bcryptjs';

/**
 * MODEL — User
 * Agency staff accounts with roles. Passwords hashed via bcrypt.
 */
export class User {
  // ── Reads ────────────────────────────────────────────────────────────────

  static async findById(id) {
    const { rows } = await query(
      `SELECT u.*, p.*
       FROM users u
       LEFT JOIN permissions p ON p.user_id = u.id
       WHERE u.id = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  static async findByEmail(email) {
    const { rows } = await query(
      `SELECT u.*, p.*
       FROM users u
       LEFT JOIN permissions p ON p.user_id = u.id
       WHERE u.email = $1`,
      [email.toLowerCase()]
    );
    return rows[0] ?? null;
  }

  static async findByAgency(agencyId) {
    const { rows } = await query(
      `SELECT id, agency_id, email, name, phone, role, is_active,
              last_login_at, created_at
       FROM users
       WHERE agency_id = $1
       ORDER BY name`,
      [agencyId]
    );
    return rows;
  }

  // ── Writes ───────────────────────────────────────────────────────────────

  static async create({ agencyId, email, password, name, phone, role }) {
    const passwordHash = await bcrypt.hash(password, 12);

    const { rows } = await query(
      `INSERT INTO users (agency_id, email, password_hash, name, phone, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, agency_id, email, name, phone, role, is_active, created_at`,
      [agencyId, email.toLowerCase(), passwordHash, name, phone, role]
    );

    const user = rows[0];

    // Create default permissions based on role
    await User.#createDefaultPermissions(user.id, role);

    return user;
  }

  static async verifyPassword(plaintext, hash) {
    return bcrypt.compare(plaintext, hash);
  }

  static async recordLogin(userId) {
    await query(
      `UPDATE users SET last_login_at = NOW() WHERE id = $1`,
      [userId]
    );
  }

  static async updatePreferences(userId, preferences) {
    const { rows } = await query(
      `UPDATE users SET preferences = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, preferences`,
      [JSON.stringify(preferences), userId]
    );
    return rows[0] ?? null;
  }

  static async deactivate(userId) {
    const { rows } = await query(
      `UPDATE users SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [userId]
    );
    return rows[0] ?? null;
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  static async #createDefaultPermissions(userId, role) {
    const defaults = {
      frontline:   { can_update_availability: true,  can_create_referrals: true },
      coordinator: { can_update_availability: true,  can_create_referrals: true,
                     can_view_audit_logs: false },
      manager:     { can_update_availability: true,  can_create_referrals: true,
                     can_view_audit_logs: true, can_manage_users: true },
      admin:       { can_update_availability: true,  can_create_referrals: true,
                     can_view_audit_logs: true, can_manage_users: true,
                     can_view_all_agencies: true },
    };

    const perms = defaults[role] ?? {};

    await query(
      `INSERT INTO permissions (user_id,
         can_update_availability, can_view_all_agencies,
         can_manage_users, can_view_audit_logs, can_create_referrals)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        userId,
        perms.can_update_availability  ?? false,
        perms.can_view_all_agencies    ?? false,
        perms.can_manage_users         ?? false,
        perms.can_view_audit_logs      ?? false,
        perms.can_create_referrals     ?? false,
      ]
    );
  }

  /** Strip password_hash before returning to any controller/view */
  static sanitize(user) {
    if (!user) return null;
    const { password_hash, ...safe } = user;
    return safe;
  }
}
