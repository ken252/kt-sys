import Order from '../models/Order.js';
import Stall from '../models/Stall.js';
import User from '../models/User.js';
import CampusSection from '../models/CampusSection.js';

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

export async function updateVendorStall(req, res) {
  if (!req.user.stall) return res.status(404).json({ message: 'No stall is assigned to this vendor.' });
  const { name, building, room } = req.body;
  if (!name?.trim() || !building?.trim() || !room?.trim()) {
    return res.status(400).json({ message: 'Stall name, building, and room are required.' });
  }
  const stall = await Stall.findById(req.user.stall._id);
  if (!stall) return res.status(404).json({ message: 'Stall not found.' });
  stall.name = name.trim();
  stall.owner = req.user.name;
  stall.building = building.trim();
  stall.room = room.trim();
  try {
    await stall.save();
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That stall name is already in use.' });
    throw error;
  }
  res.json({ stall });
}

export async function getAdminMetrics(req, res) {
  const [approvedStalls, activeUsers, sales, stalls, accountCounts] = await Promise.all([
    Stall.countDocuments({ approved: true }),
    User.countDocuments(),
    Order.aggregate([
      { $match: { status: 'Completed' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]),
    Stall.find().lean(),
    User.aggregate([
      { $group: { _id: { role: '$role', approvalStatus: '$approvalStatus' }, count: { $sum: 1 } } }
    ])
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
    stalls: stalls.map((stall) => ({ ...stall, sales: salesByStall.get(stall._id.toString()) || 0 })),
    accountCounts: accountCounts.map((item) => ({
      role: item._id.role,
      approvalStatus: item._id.approvalStatus || 'approved',
      count: item.count
    }))
  });
}

export async function listCampusSections(req, res) {
  const filter = req.user.role === 'admin' ? {} : { active: true };
  const sections = await CampusSection.find(filter).sort({ building: 1, room: 1 });
  res.json({ sections });
}

export async function createCampusSection(req, res) {
  const { building, room } = req.body;
  if (!building?.trim() || !room?.trim()) {
    return res.status(400).json({ message: 'Building and room are required.' });
  }
  try {
    const section = await CampusSection.create({ building: building.trim(), room: room.trim() });
    return res.status(201).json({ section });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That building and room are already listed.' });
    throw error;
  }
}

export async function updateCampusSection(req, res) {
  const { active } = req.body;
  if (typeof active !== 'boolean') return res.status(400).json({ message: 'Active must be true or false.' });
  const section = await CampusSection.findByIdAndUpdate(req.params.id, { active }, { new: true });
  if (!section) return res.status(404).json({ message: 'Building and room section not found.' });
  res.json({ section });
}
