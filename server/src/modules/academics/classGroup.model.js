import mongoose from 'mongoose';

const classGroupSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      required: true,
    },
    gradeName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    gradeNameNormalized: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    section: {
      type: String,
      default: null,
      trim: true,
      maxlength: 20,
      set(value) {
        if (typeof value !== 'string' || value.trim() === '') return null;
        return value.trim().toUpperCase();
      },
    },
    sectionNormalized: {
      type: String,
      default: null,
      trim: true,
      uppercase: true,
      maxlength: 20,
    },
    academicYearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: true,
    },
    classTeacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teacher',
      default: null,
    },
  },
  { timestamps: true }
);

classGroupSchema.index(
  { schoolId: 1, academicYearId: 1, gradeNameNormalized: 1, sectionNormalized: 1 },
  { unique: true, name: 'unique_class_group_per_academic_year' }
);
classGroupSchema.index(
  { schoolId: 1, academicYearId: 1, classTeacherId: 1 },
  { name: 'class_group_teacher_lookup' }
);

export const ClassGroup =
  mongoose.models.ClassGroup || mongoose.model('ClassGroup', classGroupSchema);
