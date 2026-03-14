import { Router } from 'express';
import { availabilityController } from '../controllers/availabilityController.js';
import { authenticate } from '../middleware/auth.js';
import { requireMinRole } from '../middleware/rbac.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(authenticate);

/** GET /dashboard/network  — summary stats for the full network */
router.get('/network', asyncHandler(availabilityController.networkSummary));

/** GET /dashboard/stale   — resources with stale availability data */
router.get('/stale', requireMinRole('coordinator'), asyncHandler(availabilityController.stale));

export default router;
