import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'School', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    studentEnrollmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentEnrollment', required: true },
    classGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassGroup', required: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
    attendanceDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: { type: String, required: true, enum: ['present', 'absent', 'late', 'leave'] },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    modifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    modifiedAt: { type: Date, default: null },
    revision: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true }
);

attendanceSchema.index(
  { schoolId: 1, studentEnrollmentId: 1, attendanceDate: 1 },
  { unique: true, name: 'unique_attendance_per_enrollment_date' }
);
attendanceSchema.index(
  { schoolId: 1, studentId: 1, attendanceDate: 1 },
  { unique: true, name: 'unique_attendance_per_student_date' }
);
attendanceSchema.index(
  { schoolId: 1, classGroupId: 1, attendanceDate: 1 },
  { name: 'attendance_class_date_lookup' }
);
attendanceSchema.index(
  { schoolId: 1, studentEnrollmentId: 1, attendanceDate: -1 },
  { name: 'attendance_history_lookup' }
);

export const Attendance =
  mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);
