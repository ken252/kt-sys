import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    dish: { type: mongoose.Schema.Types.ObjectId, ref: 'Dish', required: true },
    stall: { type: mongoose.Schema.Types.ObjectId, ref: 'Stall', required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1, max: 50 }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    customerName: { type: String, required: true },
    items: { type: [orderItemSchema], validate: [(items) => items.length > 0, 'Order must contain items'] },
    fulfillment: { type: String, enum: ['pickup', 'delivery'], required: true },
    location: { type: String, trim: true, maxlength: 160, default: '' },
    campusSection: { type: mongoose.Schema.Types.ObjectId, ref: 'CampusSection', default: null },
    paymentMethod: { type: String, enum: ['Cash on Handover', 'Campus E-Wallet / GCash'], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['Pending', 'Preparing', 'Ready', 'Completed', 'Rejected'],
      default: 'Pending'
    }
  },
  { timestamps: true }
);

orderSchema.index({ customer: 1, createdAt: -1 });
export default mongoose.model('Order', orderSchema);
