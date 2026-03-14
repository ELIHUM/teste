/**
 * VIEW — Resource
 * Normalizes resource + embedded availability data for API consumers.
 * Computes human-readable status label and data freshness indicator.
 */

function availabilityBlock(row) {
  const stale = row.is_stale === true;
  return {
    status:          row.status ?? 'unknown',
    statusDetail:    row.status_detail ?? null,
    availableCount:  row.available_count != null ? Number(row.available_count) : null,
    occupiedCount:   row.occupied_count  != null ? Number(row.occupied_count)  : null,
    reservedCount:   row.reserved_count  != null ? Number(row.reserved_count)  : null,
    offlineCount:    row.offline_count   != null ? Number(row.offline_count)   : null,
    notes:           row.availability_notes ?? null,
    nextOpening:     row.next_opening ?? null,
    lastUpdatedAt:   row.last_updated_at ?? null,
    updateSource:    row.update_source ?? null,
    dataConfidence:  stale ? 'stale' : (row.data_confidence ?? 'unknown'),
    isStale:         stale,
  };
}

export const resourceView = {
  /** Map-pin / card summary */
  summary(row) {
    if (!row) return null;
    return {
      id:           row.id,
      name:         row.name,
      type:         row.type,
      agencyId:     row.agency_id,
      agencyName:   row.agency_name,
      agencyCode:   row.agency_short_code,
      latitude:     row.latitude  ? Number(row.latitude)  : null,
      longitude:    row.longitude ? Number(row.longitude) : null,
      acceptsPets:  row.accepts_pets,
      requiresId:   row.requires_id,
      genderServed: row.gender_served ?? [],
      availability: availabilityBlock(row),
    };
  },

  /** Full resource detail */
  detail(row) {
    if (!row) return null;
    return {
      ...resourceView.summary(row),
      slug:              row.slug,
      description:       row.description,
      address:           row.address,
      totalCapacity:     row.total_capacity != null ? Number(row.total_capacity) : null,
      ageMin:            row.age_min,
      ageMax:            row.age_max,
      acceptsCouples:    row.accepts_couples,
      sobrietyRequired:  row.sobriety_required,
      languages:         row.languages ?? [],
      hifsResourceId:    row.hifis_resource_id,
      metadata:          row.metadata ?? {},
      isActive:          row.is_active,
      isVisible:         row.is_visible,
      createdAt:         row.created_at,
      updatedAt:         row.updated_at,
    };
  },

  list(rows) {
    return rows.map(resourceView.summary);
  },
};
