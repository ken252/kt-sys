import mongoose from 'mongoose';

const stallSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    owner: { type: String, required: true, trim: true, maxlength: 100 },
    approved: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.model('Stall', stallSchema);
