import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  getCurrentUser,
  googleLogin,
  listUsers,
  login,
  register,
  registrationStatus,
  updateUserApproval,
  updateUserRole
} from '../controllers/authController.js';
import { allowRoles, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please try again later.' }
});
router.get('/registration-status', asyncHandler(registrationStatus));
router.post('/login', authLimiter, asyncHandler(login));
router.post('/register', authLimiter, asyncHandler(register));
router.post('/google', authLimiter, asyncHandler(googleLogin));
router.get('/me', requireAuth, asyncHandler(getCurrentUser));
router.get('/users', requireAuth, allowRoles('admin'), asyncHandler(listUsers));
router.patch('/users/:id/approval', requireAuth, allowRoles('admin'), asyncHandler(updateUserApproval));
router.patch('/users/:id/role', requireAuth, allowRoles('admin'), asyncHandler(updateUserRole));
export default router;
