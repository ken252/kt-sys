import { randomUUID } from 'node:crypto';
import Dish from '../models/Dish.js';
import Order from '../models/Order.js';

const transitions = {
  Pending: ['Preparing', 'Rejected'],
  Preparing: ['Ready'],
  Ready: ['Completed'],
  Completed: [],
  Rejected: []
};

function serializeOrder(order) {
  return {
    ...order.toObject(),
    fulfillmentLabel:
      order.fulfillment === 'delivery'
        ? `Room Delivery (${order.location})`
        : 'Canteen Pickup'
  };
}

export async function listOrders(req, res) {
  const filter = {};
  if (req.user.role === 'customer') {
    filter.customer = req.user._id;
  } else if (req.user.role === 'vendor') {
    if (!req.user.stall) {
      return res.json({ orders: [] });
    }
    filter['items.stall'] = req.user.stall._id;
  }
  const orders = await Order.find(filter).sort({ createdAt: -1 });
  res.json({ orders: orders.map(serializeOrder) });
}

export async function createOrder(req, res) {
  const { items, fulfillment, location, paymentMethod } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Add at least one menu item to your order.' });
  }
  if (!['pickup', 'delivery'].includes(fulfillment)) {
    return res.status(400).json({ message: 'Choose a valid fulfillment method.' });
  }
  if (fulfillment === 'delivery' && !location?.trim()) {
    return res.status(400).json({ message: 'Building and room are required for delivery.' });
  }
  if (!['Cash on Handover', 'Campus E-Wallet / GCash'].includes(paymentMethod)) {
    return res.status(400).json({ message: 'Choose a valid payment method.' });
  }

  const normalized = new Map();
  for (const item of items) {
    const quantity = Number(item.quantity);
    if (!item.dishId || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return res.status(400).json({ message: 'Each item needs a valid dish and quantity (1–50).' });
    }
    normalized.set(item.dishId, (normalized.get(item.dishId) || 0) + quantity);
  }
  const dishes = await Dish.find({ _id: { $in: [...normalized.keys()] }, available: true })
    .populate({ path: 'stall', match: { approved: true } });
  if (dishes.length !== normalized.size || dishes.some((dish) => !dish.stall)) {
    return res.status(400).json({ message: 'One or more selected items are unavailable.' });
  }

  const orderItems = dishes.map((dish) => ({
    dish: dish._id,
    stall: dish.stall._id,
    name: dish.name,
    price: dish.price,
    quantity: normalized.get(dish._id.toString())
  }));
  const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = fulfillment === 'delivery' ? 10 : 0;
  const order = await Order.create({
    code: `QK-${randomUUID().slice(0, 8).toUpperCase()}`,
    customer: req.user._id,
    customerName: req.user.name,
    items: orderItems,
    fulfillment,
    location: fulfillment === 'delivery' ? location.trim() : '',
    paymentMethod,
    subtotal,
    deliveryFee,
    total: subtotal + deliveryFee
  });
  res.status(201).json({ order: serializeOrder(order) });
}

export async function updateOrderStatus(req, res) {
  const { status } = req.body;
  if (!['Preparing', 'Ready', 'Completed', 'Rejected'].includes(status)) {
    return res.status(400).json({ message: 'Choose a valid next status.' });
  }
  const order = await Order.findById(req.params.id);
  if (!order) {
    return res.status(404).json({ message: 'Order not found.' });
  }
  if (req.user.role === 'vendor') {
    const hasVendorItem = order.items.some(
      (item) => item.stall.toString() === req.user.stall?._id.toString()
    );
    if (!hasVendorItem) {
      return res.status(403).json({ message: 'This order does not include your stall.' });
    }
  }
  if (!transitions[order.status].includes(status)) {
    return res.status(400).json({ message: `Cannot change an order from ${order.status} to ${status}.` });
  }
  order.status = status;
  await order.save();
  res.json({ order: serializeOrder(order) });
}
