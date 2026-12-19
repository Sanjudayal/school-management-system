import mongoose from 'mongoose';

const academicYearSchema = new mongoose.Schema(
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
      lowercase: true,
      maxlength: 50,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
      validate: {
        validator(value) {
          return !this.startDate || value > this.startDate;
        },
        message: 'endDate must be later than startDate',
      },
    },
    isActive: {
      type: Boolean,
      required: true,
      default: false,
    },
  },
  { timestamps: true }
);

academicYearSchema.index(
  { schoolId: 1, name: 1 },
  { unique: true, name: 'unique_academic_year_name_per_school' }
);
academicYearSchema.index(
  { schoolId: 1 },
  {
    unique: true,
    partialFilterExpression: { isActive: true },
    name: 'unique_active_academic_year_per_school',
  }
);

export const AcademicYear =
  mongoose.models.AcademicYear || mongoose.model('AcademicYear', academicYearSchema);
