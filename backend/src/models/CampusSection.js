import mongoose from 'mongoose';

const campusSectionSchema = new mongoose.Schema(
  {
    building: { type: String, required: true, trim: true, maxlength: 100 },
    room: { type: String, required: true, trim: true, maxlength: 40 },
    active: { type: Boolean, default: true }
  },
  { timestamps: true }
);

campusSectionSchema.index({ building: 1, room: 1 }, { unique: true });

export default mongoose.model('CampusSection', campusSectionSchema);
