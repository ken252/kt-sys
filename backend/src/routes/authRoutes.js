import { Router } from 'express';
import { getCurrentUser, login } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.post('/login', asyncHandler(login));
router.get('/me', requireAuth, asyncHandler(getCurrentUser));
export default router;
