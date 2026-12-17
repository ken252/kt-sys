import Dish from '../models/Dish.js';
import Stall from '../models/Stall.js';

export async function listDishes(req, res) {
  const filter = {};
  if (req.user.role === 'customer') {
    const approvedStalls = await Stall.find({ approved: true }).distinct('_id');
    filter.stall = { $in: approvedStalls };
  } else if (req.user.role === 'vendor') {
    filter.stall = req.user.stall?._id || null;
  }
  const dishes = await Dish.find(filter).populate('stall', 'name approved building room').sort({ createdAt: -1 });
  res.json({ dishes });
}

export async function createDish(req, res) {
  if (!req.user.stall) {
    return res.status(403).json({ message: 'A vendor account must be assigned to a stall.' });
  }
  const { name, description, price, icon } = req.body;
  if (!name?.trim() || !description?.trim() || !Number.isFinite(Number(price))) {
    return res.status(400).json({ message: 'Name, description, and a valid price are required.' });
  }
  const dish = await Dish.create({
    name,
    description,
    price: Number(price),
    icon: icon || '🍱',
    stall: req.user.stall._id
  });
  await dish.populate('stall', 'name approved building room');
  res.status(201).json({ dish });
}

export async function updateDishAvailability(req, res) {
  const dish = await Dish.findById(req.params.id).populate('stall', 'name approved building room');
  if (!dish) {
    return res.status(404).json({ message: 'Menu item not found.' });
  }
  if (req.user.role === 'vendor' && dish.stall._id.toString() !== req.user.stall?._id.toString()) {
    return res.status(403).json({ message: 'You can only update items for your stall.' });
  }
  if (typeof req.body.available !== 'boolean') {
    return res.status(400).json({ message: 'Availability must be true or false.' });
  }
  dish.available = req.body.available;
  await dish.save();
  res.json({ dish });
}
