import { Availability } from '../models/Availability.js';
import { Resource } from '../models/Resource.js';

/**
 * SERVICE — HIFIS Adapter
 * Pulls occupancy data from HIFIS and syncs it into HavenLink.
 *
 * HIFIS integration modes (in priority order):
 *   1. REST API — if ESDC grants API access (preferred)
 *   2. CSV export — scheduled SFTP pickup or manual upload
 *   3. Manual override — worker updates directly in HavenLink
 *
 * This service handles modes 1 and 2.
 * Mode 3 is handled by the availability controller (update_source='manual').
 */

/** Mode 1: Poll HIFIS REST API */
export async function syncFromHifsApi(hifsApiUrl, apiKey) {
  const response = await fetch(`${hifsApiUrl}/v1/organizations/beds`, {
    headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`HIFIS API returned ${response.status}: ${response.statusText}`);
  }

  const { data: hifsResources } = await response.json();
  return _processSyncData(hifsResources, 'hifis_sync');
}

/** Mode 2: Parse a HIFIS CSV export row by row */
export async function syncFromCsv(csvRows) {
  // Expected CSV columns (standard HIFIS export):
  // hifis_resource_id, total_capacity, occupied, available, status, last_updated
  const normalized = csvRows.map((row) => ({
    hifisResourceId: row.hifis_resource_id,
    totalCapacity:   parseInt(row.total_capacity, 10),
    occupied:        parseInt(row.occupied, 10),
    available:       parseInt(row.available, 10),
    status:          row.status?.toLowerCase() ?? 'unknown',
    lastUpdated:     row.last_updated,
  }));

  return _processSyncData(normalized, 'csv_import');
}

/** Internal: map HIFIS data onto HavenLink resources and bulk-update availability */
async function _processSyncData(hifsRows, source) {
  const results = { updated: 0, skipped: 0, errors: [] };

  const updates = [];

  for (const row of hifsRows) {
    // Find the matching HavenLink resource by HIFIS ID
    const [resource] = await Resource.findAll({ isActive: true })
      .then((rows) => rows.filter((r) => r.hifis_resource_id === String(row.hifisResourceId)));

    if (!resource) {
      results.skipped++;
      continue;
    }

    let status = 'unknown';
    if (row.available > 2)   status = 'available';
    else if (row.available > 0) status = 'limited';
    else if (row.available === 0) status = 'full';

    updates.push({
      resourceId:     resource.id,
      availableCount: row.available,
      occupiedCount:  row.occupied,
      status,
      updateSource:   source,
      dataConfidence: 'medium',  // HIFIS data may lag slightly
    });
  }

  if (updates.length) {
    try {
      await Availability.bulkUpdate(updates);
      results.updated = updates.length;
    } catch (err) {
      results.errors.push(err.message);
    }
  }

  console.info(`[HIFIS Sync] updated=${results.updated} skipped=${results.skipped} errors=${results.errors.length}`);
  return results;
}

/** Schedule periodic HIFIS API sync (called from app startup) */
export function scheduleHifsSync(intervalMinutes, apiUrl, apiKey) {
  if (!apiUrl || !apiKey) {
    console.warn('[HIFIS Sync] No API URL/key configured — skipping scheduled sync');
    return;
  }

  const ms = intervalMinutes * 60 * 1000;
  setInterval(async () => {
    try {
      await syncFromHifsApi(apiUrl, apiKey);
    } catch (err) {
      console.error('[HIFIS Sync] Scheduled sync failed:', err.message);
    }
  }, ms);

  console.info(`[HIFIS Sync] Scheduled every ${intervalMinutes} minutes`);
}
