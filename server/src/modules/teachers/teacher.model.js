import mongoose from 'mongoose';

const teacherSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    employeeId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 50,
    },
    qualification: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    joiningDate: {
      type: Date,
      required: true,
    },
    employmentStatus: {
      type: String,
      required: true,
      enum: ['active', 'inactive'],
      default: 'active',
    },
  },
  { timestamps: true }
);

teacherSchema.index(
  { schoolId: 1, userId: 1 },
  { unique: true, name: 'unique_teacher_user_per_school' }
);
teacherSchema.index(
  { schoolId: 1, employeeId: 1 },
  { unique: true, name: 'unique_employee_id_per_school' }
);
teacherSchema.index(
  { schoolId: 1, employmentStatus: 1, employeeId: 1 },
  { name: 'teacher_status_lookup' }
);

export const Teacher =
  mongoose.models.Teacher || mongoose.model('Teacher', teacherSchema);
