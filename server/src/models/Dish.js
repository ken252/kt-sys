import mongoose from 'mongoose';

const dishSchema = new mongoose.Schema(
  {
    stall: { type: mongoose.Schema.Types.ObjectId, ref: 'Stall', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    price: { type: Number, required: true, min: 1 },
    icon: { type: String, default: '🍱', maxlength: 8 },
    available: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export default mongoose.model('Dish', dishSchema);
