import { Availability } from '../models/Availability.js';
import { Resource } from '../models/Resource.js';
import { availabilityView } from '../views/availabilityView.js';
import { AppError } from '../middleware/errorHandler.js';
import { publish } from '../config/redis.js';
import { auditLog } from '../services/auditService.js';

/**
 * CONTROLLER — Availability
 * The most critical controller: handles real-time bed/service status updates.
 * Every update is published to Redis → Socket.io → all dashboards.
 */
export const availabilityController = {
  /** GET /resources/:id/availability */
  async get(req, res) {
    const snapshot = await Availability.findByResource(req.params.id);
    if (!snapshot) throw new AppError('No availability record for this resource', 404);
    res.json({ data: availabilityView.current(snapshot) });
  },

  /** GET /resources/:id/availability/log */
  async getLog(req, res) {
    const { limit = 50, offset = 0 } = req.query;
    const entries = await Availability.getLog(req.params.id, {
      limit:  Math.min(Number(limit), 200),
      offset: Number(offset),
    });
    res.json({ data: availabilityView.log(entries) });
  },

  /** GET /availability/network  — dashboard summary */
  async networkSummary(req, res) {
    const summary = await Availability.networkSummary();
    res.json({ data: availabilityView.networkSummary(summary) });
  },

  /** GET /availability/stale  — coordinator view of stale data */
  async stale(req, res) {
    const staleResources = await Availability.findStale();
    res.json({ data: staleResources });
  },

  /**
   * PUT /resources/:id/availability
   * The core update action. Validates ownership, persists, then broadcasts.
   */
  async update(req, res) {
    const resource = await Resource.findById(req.params.id);
    if (!resource) throw new AppError('Resource not found', 404);

    // Ownership check: only own-agency workers (or admin) may update
    if (req.user.role !== 'admin' && resource.agency_id !== req.user.agencyId) {
      throw new AppError('You can only update availability for your own agency resources', 403);
    }

    // Capacity sanity check
    const { availableCount, occupiedCount, reservedCount = 0, offlineCount = 0 } = req.body;
    if (resource.total_capacity !== null) {
      const total = (availableCount ?? 0) + (occupiedCount ?? 0) + reservedCount + offlineCount;
      if (total > resource.total_capacity) {
        throw new AppError(
          `Sum of counts (${total}) exceeds total capacity (${resource.total_capacity})`,
          422
        );
      }
    }

    // Derive status if not explicitly provided
    let { status } = req.body;
    if (!status && availableCount !== undefined) {
      if (availableCount === 0)  status = 'full';
      else if (availableCount <= 2) status = 'limited';
      else status = 'available';
    }

    const snapshot = await Availability.update({
      resourceId:     req.params.id,
      availableCount,
      occupiedCount,
      reservedCount,
      offlineCount,
      status,
      statusDetail:   req.body.statusDetail,
      notes:          req.body.notes,
      nextOpening:    req.body.nextOpening,
      updatedBy:      req.user.id,
      updateSource:   'manual',
      dataConfidence: 'high',
    });

    // Broadcast real-time event to all connected clients
    await publish('availability:updated', {
      resourceId:  req.params.id,
      agencyId:    resource.agency_id,
      resourceType: resource.type,
      snapshot:    availabilityView.current({ ...snapshot, is_stale: false }),
      updatedBy:   req.user.name,
      updatedAt:   new Date().toISOString(),
    });

    // Trigger critical capacity alert if beds drop to 0
    if (availableCount === 0 && resource.type === 'emergency_bed') {
      await publish('alert:capacity_critical', {
        resourceId:   req.params.id,
        resourceName: resource.name,
        agencyId:     resource.agency_id,
        agencyName:   resource.agency_name,
      });
    }

    await auditLog({
      userId:     req.user.id,
      agencyId:   req.user.agencyId,
      action:     'resource.availability.update',
      entityType: 'resource',
      entityId:   req.params.id,
      afterState: snapshot,
      req,
    });

    res.json({ data: availabilityView.current({ ...snapshot, is_stale: false }) });
  },
};
