import Order from '../models/Order.js';
import Stall from '../models/Stall.js';
import User from '../models/User.js';

export async function listStalls(req, res) {
  const filter = req.user.role === 'customer' ? { approved: true } : {};
  const stalls = await Stall.find(filter).sort({ name: 1 });
  res.json({ stalls });
}

export async function setStallApproval(req, res) {
  const stall = await Stall.findById(req.params.id);
  if (!stall) {
    return res.status(404).json({ message: 'Stall not found.' });
  }
  if (typeof req.body.approved !== 'boolean') {
    return res.status(400).json({ message: 'Approval must be true or false.' });
  }
  stall.approved = req.body.approved;
  await stall.save();
  res.json({ stall });
}

export async function getAdminMetrics(req, res) {
  const [approvedStalls, activeUsers, sales, stalls] = await Promise.all([
    Stall.countDocuments({ approved: true }),
    User.countDocuments(),
    Order.aggregate([
      { $match: { status: 'Completed' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]),
    Stall.find().lean()
  ]);
  const stallSales = await Order.aggregate([
    { $match: { status: 'Completed' } },
    { $unwind: '$items' },
    { $group: { _id: '$items.stall', total: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } }
  ]);
  const salesByStall = new Map(stallSales.map((item) => [item._id.toString(), item.total]));
  res.json({
    approvedStalls,
    activeUsers,
    grossSales: sales[0]?.total || 0,
    stalls: stalls.map((stall) => ({ ...stall, sales: salesByStall.get(stall._id.toString()) || 0 }))
  });
}
