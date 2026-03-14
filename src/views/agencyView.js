/**
 * VIEW — Agency
 * Serializes Agency rows into consistent API response shapes.
 * Controllers never build response objects manually.
 */

export const agencyView = {
  /** Compact representation for lists and map pins */
  summary(row) {
    if (!row) return null;
    return {
      id:           row.id,
      name:         row.name,
      shortCode:    row.short_code,
      type:         row.type,
      latitude:     row.latitude ? Number(row.latitude) : null,
      longitude:    row.longitude ? Number(row.longitude) : null,
      phone:        row.phone,
      resourceCount: Number(row.resource_count ?? 0),
      isActive:     row.is_active,
    };
  },

  /** Full detail for single-agency view */
  detail(row) {
    if (!row) return null;
    return {
      ...agencyView.summary(row),
      address:    row.address,
      email:      row.email,
      website:    row.website,
      hifsOrgId:  row.hifis_org_id,
      metadata:   row.metadata ?? {},
      createdAt:  row.created_at,
      updatedAt:  row.updated_at,
    };
  },

  list(rows) {
    return rows.map(agencyView.summary);
  },
};
