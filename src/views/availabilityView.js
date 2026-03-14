/**
 * VIEW — Availability
 * Shapes availability snapshots and audit log entries for API responses.
 */

export const availabilityView = {
  current(row) {
    if (!row) return null;
    return {
      resourceId:      row.resource_id,
      status:          row.status,
      statusDetail:    row.status_detail ?? null,
      availableCount:  row.available_count != null ? Number(row.available_count) : null,
      occupiedCount:   row.occupied_count  != null ? Number(row.occupied_count)  : null,
      reservedCount:   row.reserved_count  != null ? Number(row.reserved_count)  : null,
      offlineCount:    row.offline_count   != null ? Number(row.offline_count)   : null,
      notes:           row.notes ?? null,
      nextOpening:     row.next_opening ?? null,
      lastUpdatedAt:   row.last_updated_at,
      updateSource:    row.update_source,
      dataConfidence:  row.is_stale ? 'stale' : row.data_confidence,
      isStale:         row.is_stale ?? false,
    };
  },

  logEntry(row) {
    return {
      id:                row.id,
      resourceId:        row.resource_id,
      previousStatus:    row.previous_status,
      newStatus:         row.new_status,
      previousAvailable: row.previous_available,
      newAvailable:      row.new_available,
      notes:             row.notes,
      updatedBy:         row.updated_by_name ?? null,
      updatedByAgencyId: row.updated_by_agency_id ?? null,
      updateSource:      row.update_source,
      createdAt:         row.created_at,
    };
  },

  log(rows) {
    return rows.map(availabilityView.logEntry);
  },

  /** Summary card for network dashboard */
  networkSummaryRow(row) {
    return {
      type:               row.type,
      totalResources:     Number(row.total_resources),
      totalAvailable:     Number(row.total_available ?? 0),
      totalOccupied:      Number(row.total_occupied  ?? 0),
      totalCapacity:      Number(row.total_capacity  ?? 0),
      resourcesAvailable: Number(row.resources_available),
      resourcesFull:      Number(row.resources_full),
      resourcesClosed:    Number(row.resources_closed),
      staleCount:         Number(row.stale_count),
      availabilityPct:
        row.total_capacity > 0
          ? Math.round((row.total_available / row.total_capacity) * 100)
          : null,
    };
  },

  networkSummary(rows) {
    return rows.map(availabilityView.networkSummaryRow);
  },
};
