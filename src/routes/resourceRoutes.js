import { Router } from 'express';
import { resourceController } from '../controllers/resourceController.js';
import { availabilityController } from '../controllers/availabilityController.js';
import { authenticate } from '../middleware/auth.js';
import { requireMinRole } from '../middleware/rbac.js';
import { validate, schemas } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(authenticate);

// Resource CRUD
router.get('/search',   asyncHandler(resourceController.search));
router.get('/',         asyncHandler(resourceController.list));
router.get('/:id',      asyncHandler(resourceController.get));
router.post('/',        requireMinRole('manager'), asyncHandler(resourceController.create));
router.patch('/:id',    requireMinRole('manager'), asyncHandler(resourceController.update));

// Availability sub-resource
router.get('/:id/availability',      asyncHandler(availabilityController.get));
router.get('/:id/availability/log',  asyncHandler(availabilityController.getLog));
router.put('/:id/availability',
  validate(schemas.availabilityUpdate),
  asyncHandler(availabilityController.update)
);

export default router;
