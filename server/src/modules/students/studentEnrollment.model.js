import mongoose from 'mongoose';

const studentEnrollmentSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    classGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassGroup', required: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
    enrollmentDate: { type: Date, required: true, default: Date.now },
    status: { type: String, required: true, enum: ['active', 'completed', 'transferred'], default: 'active' },
    closureReason: {
      type: String,
      enum: ['class_transfer', 'student_deactivation', 'academic_completion', 'manual_closure', null],
      default: null,
      validate: {
        validator(value) {
          return this.status !== 'active' || value == null;
        },
        message: 'Active enrollments cannot have a closure reason',
      },
    },
  },
  { timestamps: true }
);

studentEnrollmentSchema.index(
  { schoolId: 1, studentId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'active' },
    name: 'unique_active_enrollment_per_student',
  }
);
studentEnrollmentSchema.index({ schoolId: 1, classGroupId: 1, status: 1 });
studentEnrollmentSchema.index({ schoolId: 1, studentId: 1, academicYearId: 1 });

export const StudentEnrollment =
  mongoose.models.StudentEnrollment ||
  mongoose.model('StudentEnrollment', studentEnrollmentSchema);
