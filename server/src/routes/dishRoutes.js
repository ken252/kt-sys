import { Router } from 'express';
import {
  createDish,
  listDishes,
  updateDishAvailability
} from '../controllers/dishController.js';
import { allowRoles, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);
router.get('/', asyncHandler(listDishes));
router.post('/', allowRoles('vendor'), asyncHandler(createDish));
router.patch('/:id/availability', allowRoles('vendor', 'admin'), asyncHandler(updateDishAvailability));
export default router;
