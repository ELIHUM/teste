import { Router } from 'express';
import { agencyController } from '../controllers/agencyController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

// All agency routes require authentication
router.use(authenticate);

router.get('/',     asyncHandler(agencyController.list));
router.get('/:id',  asyncHandler(agencyController.get));

// Admin only — create / modify / deactivate agencies
router.post('/',      requireRole('admin'), asyncHandler(agencyController.create));
router.patch('/:id',  requireRole('admin'), asyncHandler(agencyController.update));
router.delete('/:id', requireRole('admin'), asyncHandler(agencyController.deactivate));

export default router;
