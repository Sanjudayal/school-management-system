import mongoose from 'mongoose';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: emailPattern,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      required: true,
      enum: ['admin', 'teacher'],
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    mustChangePassword: {
      type: Boolean,
      required: true,
      default: false,
    },
    authVersion: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isInteger,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, result) {
        delete result.passwordHash;
        return result;
      },
    },
    toObject: {
      transform(_document, result) {
        delete result.passwordHash;
        return result;
      },
    },
  }
);

userSchema.index(
  { schoolId: 1, email: 1 },
  { unique: true, name: 'unique_user_email_per_school' }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
