import { Router } from 'express';
import {
  createOrder,
  listOrders,
  updateOrderStatus
} from '../controllers/orderController.js';
import { allowRoles, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);
router.get('/', asyncHandler(listOrders));
router.post('/', allowRoles('customer'), asyncHandler(createOrder));
router.patch('/:id/status', allowRoles('vendor', 'admin'), asyncHandler(updateOrderStatus));
export default router;
