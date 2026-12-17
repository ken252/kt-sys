import './env.js';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from './config/db.js';
import Dish from './models/Dish.js';
import Order from './models/Order.js';
import Stall from './models/Stall.js';
import User from './models/User.js';

const stallsData = [
  { name: 'Harbor Grill', owner: 'Marco Cruz', approved: true },
  { name: 'Brew & Bean', owner: 'Hannah Lim', approved: true },
  { name: 'Snack Corner', owner: 'Devon Tan', approved: true },
  { name: 'Buko Hub', owner: 'Rhea Santos', approved: false }
];
const dishesData = [
  ['Harbor Grill', 'Crispy Chicken Sisig Rice', 'Chopped crispy chicken with calamansi, chili, and steamed rice.', 65, '🍛'],
  ['Harbor Grill', 'Gravy Burger Steak', 'Savory beef patties with mushroom gravy and garlic rice.', 60, '🍔'],
  ['Brew & Bean', 'Brown Sugar Milk Tea', 'Creamy milk tea with chewy pearls and roasted sugar.', 55, '🧋'],
  ['Brew & Bean', 'Iced Spanish Latte', 'Rich espresso with sweet condensed milk over ice.', 65, '☕'],
  ['Snack Corner', 'Loaded Cheese Fries', 'Golden fries dusted with cheddar cheese seasoning.', 50, '🍟'],
  ['Buko Hub', 'Fresh Buko Pandan Cup', 'Chilled young coconut strips, jelly, and sweet cream.', 45, '🥥']
];

try {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo users and data in production.');
  }
  await connectDatabase();
  const stalls = new Map();
  for (const data of stallsData) {
    const stall = await Stall.findOneAndUpdate({ name: data.name }, data, { upsert: true, new: true });
    stalls.set(stall.name, stall);
  }
  for (const [stallName, name, description, price, icon] of dishesData) {
    await Dish.findOneAndUpdate(
      { name, stall: stalls.get(stallName)._id },
      { name, description, price, icon, stall: stalls.get(stallName)._id, available: true },
      { upsert: true, new: true }
    );
  }

  const passwordHash = await bcrypt.hash('QuickKanteen123!', 12);
  const users = [
    { name: 'Knox', email: 'knox.student@campus.edu.ph', role: 'customer', stall: null },
    { name: 'Marco Cruz', email: 'harborgrill.vendor@campus.edu.ph', role: 'vendor', stall: stalls.get('Harbor Grill')._id },
    { name: 'Campus Admin', email: 'admin.canteen@campus.edu.ph', role: 'admin', stall: null }
  ];
  for (const user of users) {
    await User.findOneAndUpdate(
      { email: user.email },
      { ...user, passwordHash },
      { upsert: true, new: true, runValidators: true }
    );
  }

  if (await Order.countDocuments() === 0) {
    const customer = await User.findOne({ email: users[0].email });
    const sisig = await Dish.findOne({ name: 'Crispy Chicken Sisig Rice' });
    const tea = await Dish.findOne({ name: 'Brown Sugar Milk Tea' });
    const burger = await Dish.findOne({ name: 'Gravy Burger Steak' });
    const fries = await Dish.findOne({ name: 'Loaded Cheese Fries' });
    const examples = [
      { code: 'QK-2045', customer, dishes: [[sisig, 1], [tea, 1]], status: 'Pending', fulfillment: 'pickup', location: '', deliveryFee: 0 },
      { code: 'QK-2041', customer, dishes: [[burger, 1]], status: 'Preparing', fulfillment: 'pickup', location: '', deliveryFee: 0 },
      { code: 'QK-2038', customer, dishes: [[fries, 1]], status: 'Ready', fulfillment: 'delivery', location: 'Bldg B 204', deliveryFee: 10 }
    ];
    for (const example of examples) {
      const items = example.dishes.map(([dish, quantity]) => ({
        dish: dish._id, stall: dish.stall, name: dish.name, price: dish.price, quantity
      }));
      const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      await Order.create({
        code: example.code,
        customer: customer._id,
        customerName: customer.name,
        items,
        fulfillment: example.fulfillment,
        location: example.location,
        paymentMethod: 'Cash on Handover',
        subtotal,
        deliveryFee: example.deliveryFee,
        total: subtotal + example.deliveryFee,
        status: example.status
      });
    }
  }
  console.log('Seed complete. Demo password: QuickKanteen123!');
} finally {
  await mongoose.disconnect();
}
