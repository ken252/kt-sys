import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ['customer', 'vendor', 'admin'], required: true },
    accountType: { type: String, enum: ['student', 'staff'], default: 'student' },
    idNumber: { type: String, trim: true, maxlength: 40, select: false },
    course: { type: String, trim: true, maxlength: 100, default: '' },
    staffRole: { type: String, trim: true, maxlength: 100, default: '' },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'approved'
    },
    bootstrapAdmin: { type: Boolean, default: false },
    stall: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Stall',
      default: null
    }
  },
  { timestamps: true }
);

userSchema.index(
  { bootstrapAdmin: 1 },
  { unique: true, partialFilterExpression: { bootstrapAdmin: true } }
);
userSchema.index(
  { idNumber: 1 },
  { unique: true, partialFilterExpression: { idNumber: { $type: 'string' } } }
);

export default mongoose.model('User', userSchema);
