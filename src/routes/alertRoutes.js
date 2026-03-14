import { Router } from 'express';
import { alertController } from '../controllers/alertController.js';
import { authenticate } from '../middleware/auth.js';
import { requireMinRole } from '../middleware/rbac.js';
import { validate, schemas } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(authenticate);

router.get('/',                   asyncHandler(alertController.list));
router.post('/',                  requireMinRole('coordinator'), validate(schemas.createAlert), asyncHandler(alertController.create));
router.post('/:id/acknowledge',   asyncHandler(alertController.acknowledge));
router.delete('/:id',             requireMinRole('coordinator'), asyncHandler(alertController.expire));

export default router;
