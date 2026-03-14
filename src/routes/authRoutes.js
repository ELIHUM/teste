import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate, schemas } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.post('/login',   validate(schemas.login),   asyncHandler(authController.login));
router.post('/refresh', validate(schemas.refresh),  asyncHandler(authController.refresh));
router.post('/logout',  authenticate,               asyncHandler(authController.logout));
router.get('/me',       authenticate,               asyncHandler(authController.me));

export default router;
