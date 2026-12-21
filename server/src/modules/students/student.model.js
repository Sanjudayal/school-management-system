import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    admissionNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 50 },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, required: true, enum: ['male', 'female', 'other'], lowercase: true },
    phone: { type: String, required: false, trim: true, maxlength: 30, default: null },
    address: { type: String, required: false, trim: true, maxlength: 300, default: null },
    guardianName: { type: String, required: false, trim: true, maxlength: 150, default: null },
    guardianPhone: { type: String, required: false, trim: true, maxlength: 30, default: null },
    isActive: { type: Boolean, required: true, default: true },
    lifecycleVersion: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true }
);

studentSchema.index(
  { schoolId: 1, admissionNumber: 1 },
  { unique: true, name: 'unique_admission_number_per_school' }
);
studentSchema.index({ schoolId: 1, isActive: 1, name: 1 });

export const Student =
  mongoose.models.Student || mongoose.model('Student', studentSchema);
