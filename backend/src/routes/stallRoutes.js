import { Router } from 'express';
import {
  createCampusSection,
  getAdminMetrics,
  listCampusSections,
  listStalls,
  setStallApproval,
  updateCampusSection,
  updateVendorStall
} from '../controllers/stallController.js';
import { allowRoles, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);
router.get('/sections', asyncHandler(listCampusSections));
router.post('/sections', allowRoles('admin'), asyncHandler(createCampusSection));
router.patch('/sections/:id', allowRoles('admin'), asyncHandler(updateCampusSection));
router.patch('/mine', allowRoles('vendor'), asyncHandler(updateVendorStall));
router.get('/', asyncHandler(listStalls));
router.get('/metrics', allowRoles('admin'), asyncHandler(getAdminMetrics));
router.patch('/:id/approval', allowRoles('admin'), asyncHandler(setStallApproval));
export default router;
