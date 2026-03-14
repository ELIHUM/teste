/**
 * VIEW — Alert
 */

export const alertView = {
  detail(row) {
    if (!row) return null;
    return {
      id:            row.id,
      type:          row.type,
      severity:      row.severity,
      title:         row.title,
      message:       row.message,
      isNetworkWide: row.is_network_wide,
      targetRoles:   row.target_roles ?? null,
      agency:        row.agency_id
        ? { id: row.agency_id, name: row.agency_name }
        : null,
      resourceId:    row.resource_id ?? null,
      expiresAt:     row.expires_at ?? null,
      createdBy:     row.created_by_name ?? null,
      createdAt:     row.created_at,
    };
  },

  list(rows) {
    return rows.map(alertView.detail);
  },
};
