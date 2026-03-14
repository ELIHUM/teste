import { Router } from 'express';
import { referralController } from '../controllers/referralController.js';
import { authenticate } from '../middleware/auth.js';
import { validate, schemas } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(authenticate);

router.get('/',         asyncHandler(referralController.list));
router.get('/:id',      asyncHandler(referralController.get));
router.post('/',        validate(schemas.createReferral),       asyncHandler(referralController.create));
router.patch('/:id/status', validate(schemas.updateReferralStatus), asyncHandler(referralController.updateStatus));

export default router;
