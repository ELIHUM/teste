/**
 * VIEW — User
 * Never exposes password_hash or internal tokens to API consumers.
 */

export const userView = {
  profile(row) {
    if (!row) return null;
    return {
      id:          row.id,
      agencyId:    row.agency_id,
      email:       row.email,
      name:        row.name,
      phone:       row.phone ?? null,
      role:        row.role,
      isActive:    row.is_active,
      lastLoginAt: row.last_login_at ?? null,
      preferences: row.preferences ?? {},
      permissions: {
        canUpdateAvailability: row.can_update_availability ?? false,
        canViewAllAgencies:    row.can_view_all_agencies   ?? false,
        canManageUsers:        row.can_manage_users        ?? false,
        canViewAuditLogs:      row.can_view_audit_logs     ?? false,
        canCreateReferrals:    row.can_create_referrals    ?? false,
        agencyScope:           row.agency_scope            ?? null,
      },
    };
  },

  /** Minimal shape for lists (no permissions block) */
  listItem(row) {
    if (!row) return null;
    return {
      id:       row.id,
      name:     row.name,
      email:    row.email,
      role:     row.role,
      isActive: row.is_active,
    };
  },

  list(rows) {
    return rows.map(userView.listItem);
  },
};
