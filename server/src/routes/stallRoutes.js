import { Router } from 'express';
import {
  getAdminMetrics,
  listStalls,
  setStallApproval
} from '../controllers/stallController.js';
import { allowRoles, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);
router.get('/', asyncHandler(listStalls));
router.get('/metrics', allowRoles('admin'), asyncHandler(getAdminMetrics));
router.patch('/:id/approval', allowRoles('admin'), asyncHandler(setStallApproval));
export default router;
