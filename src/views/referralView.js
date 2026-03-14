/**
 * VIEW — Referral
 * Serializes referral records. No PII fields emitted.
 */

export const referralView = {
  detail(row) {
    if (!row) return null;
    return {
      id:              row.id,
      clientInitials:  row.client_initials ?? null,  // Only if consented
      fromAgency:      { id: row.from_agency_id, name: row.from_agency_name },
      toAgency:        { id: row.to_agency_id,   name: row.to_agency_name },
      resource:        row.resource_id
        ? { id: row.resource_id, name: row.resource_name, type: row.resource_type }
        : null,
      status:          row.status,
      priority:        row.priority,
      notes:           row.notes ?? null,
      declineReason:   row.decline_reason ?? null,
      createdBy:       row.created_by_name ?? null,
      assignedTo:      row.assigned_to_name ?? null,
      createdAt:       row.created_at,
      updatedAt:       row.updated_at,
      completedAt:     row.completed_at ?? null,
    };
  },

  /** Compact list item (queue/inbox view) */
  listItem(row) {
    return {
      id:           row.id,
      fromAgency:   row.from_agency_name,
      toAgency:     row.to_agency_name,
      resourceName: row.resource_name ?? null,
      status:       row.status,
      priority:     row.priority,
      createdAt:    row.created_at,
    };
  },

  list(rows) {
    return rows.map(referralView.listItem);
  },
};
