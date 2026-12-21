import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { AcademicYear } from '../src/modules/academics/academicYear.model.js';
import { School } from '../src/modules/schools/school.model.js';
import { User } from '../src/modules/users/user.model.js';
import { Teacher } from '../src/modules/teachers/teacher.model.js';
import { ClassGroup } from '../src/modules/academics/classGroup.model.js';
import { Student } from '../src/modules/students/student.model.js';
import { StudentEnrollment } from '../src/modules/students/studentEnrollment.model.js';
import { Attendance } from '../src/modules/attendance/attendance.model.js';
import { FeeRecord } from '../src/modules/fees/feeRecord.model.js';
import { FeePayment } from '../src/modules/fees/feePayment.model.js';

describe('School, AcademicYear, and User models', () => {
  it('applies school defaults and validates the IANA timezone', async () => {
    const school = new School({ name: '  Example School  ' });

    expect(school.name).toBe('Example School');
    expect(school.timezone).toBe('Asia/Kolkata');
    await expect(school.validate()).resolves.toBeUndefined();

    school.timezone = 'Not/A_Timezone';
    await expect(school.validate()).rejects.toHaveProperty('errors.timezone');
  });

  it('normalizes academic year names and requires the end date to follow the start date', async () => {
    const academicYear = new AcademicYear({
      schoolId: new mongoose.Types.ObjectId(),
      name: '  2025-2026  ',
      startDate: new Date('2025-04-01T00:00:00.000Z'),
      endDate: new Date('2025-03-31T00:00:00.000Z'),
      isActive: true,
    });

    expect(academicYear.name).toBe('2025-2026');
    await expect(academicYear.validate()).rejects.toHaveProperty('errors.endDate');
  });

  it('normalizes user email, enforces roles, and omits the password hash from objects', async () => {
    const user = new User({
      schoolId: new mongoose.Types.ObjectId(),
      name: 'Administrator',
      email: ' Admin@Example.COM ',
      passwordHash: '$2b$12$placeholder',
      role: 'admin',
    });

    expect(user.email).toBe('admin@example.com');
    expect(user.isActive).toBe(true);
    expect(user.mustChangePassword).toBe(false);
    expect(user.authVersion).toBe(0);
    await expect(user.validate()).resolves.toBeUndefined();
    expect(user.toJSON()).not.toHaveProperty('passwordHash');
    expect(user.toObject()).not.toHaveProperty('passwordHash');
    expect(User.schema.path('passwordHash').options.select).toBe(false);

    user.role = 'owner';
    await expect(user.validate()).rejects.toHaveProperty('errors.role');
  });

  it('declares school-scoped unique indexes, including one active year per school', () => {
    const academicYearIndexes = AcademicYear.schema.indexes();
    const userIndexes = User.schema.indexes();

    expect(academicYearIndexes).toContainEqual([
      { schoolId: 1, name: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(academicYearIndexes).toContainEqual([
      { schoolId: 1 },
      expect.objectContaining({
        unique: true,
        partialFilterExpression: { isActive: true },
      }),
    ]);
    expect(userIndexes).toContainEqual([
      { schoolId: 1, email: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });

  it('validates teacher employment profiles and school-scoped unique indexes', async () => {
    const teacher = new Teacher({
      schoolId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      employeeId: ' emp-101 ',
      qualification: 'M.Sc.',
      phone: '9876543210',
      joiningDate: new Date('2025-04-01T00:00:00.000Z'),
    });

    expect(teacher.employeeId).toBe('EMP-101');
    expect(teacher.employmentStatus).toBe('active');
    await expect(teacher.validate()).resolves.toBeUndefined();
    expect(Teacher.schema.indexes()).toContainEqual([
      { schoolId: 1, employeeId: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });

  it('normalizes class grades and optional sections with a compound uniqueness index', async () => {
    const sectioned = new ClassGroup({
      schoolId: new mongoose.Types.ObjectId(),
      academicYearId: new mongoose.Types.ObjectId(),
      gradeName: '  Class   6  ',
      gradeNameNormalized: 'class   6',
      section: '  a ',
      sectionNormalized: 'a',
    });

    expect(sectioned.gradeName).toBe('Class   6');
    expect(sectioned.section).toBe('A');
    await expect(sectioned.validate()).resolves.toBeUndefined();
    expect(ClassGroup.schema.indexes()).toContainEqual([
      { schoolId: 1, academicYearId: 1, gradeNameNormalized: 1, sectionNormalized: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });

  it('validates student identities and declares school-scoped admission uniqueness', async () => {
    const student = new Student({
      schoolId: new mongoose.Types.ObjectId(),
      admissionNumber: ' adm-101 ',
      name: 'Test Student',
      dateOfBirth: new Date('2015-04-01T00:00:00.000Z'),
      gender: 'female',
    });

    expect(student.admissionNumber).toBe('ADM-101');
    expect(student.isActive).toBe(true);
    await expect(student.validate()).resolves.toBeUndefined();
    expect(Student.schema.indexes()).toContainEqual([
      { schoolId: 1, admissionNumber: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(student.lifecycleVersion).toBe(0);
  });

  it('keeps legacy enrollments valid and declares active uniqueness plus closure reasons', async () => {
    const historical = new StudentEnrollment({
      schoolId: new mongoose.Types.ObjectId(),
      studentId: new mongoose.Types.ObjectId(),
      classGroupId: new mongoose.Types.ObjectId(),
      academicYearId: new mongoose.Types.ObjectId(),
      status: 'completed',
    });
    expect(historical.closureReason).toBeNull();
    await expect(historical.validate()).resolves.toBeUndefined();

    historical.closureReason = 'student_deactivation';
    await expect(historical.validate()).resolves.toBeUndefined();
    historical.closureReason = 'unknown_reason';
    await expect(historical.validate()).rejects.toHaveProperty('errors.closureReason');

    const indexes = StudentEnrollment.schema.indexes();
    expect(indexes).toContainEqual([
      { schoolId: 1, studentId: 1 },
      expect.objectContaining({
        unique: true,
        partialFilterExpression: { status: 'active' },
        name: 'unique_active_enrollment_per_student',
      }),
    ]);
    expect(indexes).toContainEqual([
      { schoolId: 1, classGroupId: 1, status: 1 },
      expect.any(Object),
    ]);
  });

  it('defaults the school enrollment coordination version for legacy schools', async () => {
    const school = new School({ name: 'Existing School' });
    expect(school.enrollmentLifecycleVersion).toBe(0);
    await expect(school.validate()).resolves.toBeUndefined();
  });

  it('validates attendance status and declares duplicate and class-date indexes', async () => {
    const attendance = new Attendance({
      schoolId: new mongoose.Types.ObjectId(),
      studentId: new mongoose.Types.ObjectId(),
      studentEnrollmentId: new mongoose.Types.ObjectId(),
      classGroupId: new mongoose.Types.ObjectId(),
      academicYearId: new mongoose.Types.ObjectId(),
      attendanceDate: '2026-12-21',
      status: 'present',
      markedBy: new mongoose.Types.ObjectId(),
    });
    await expect(attendance.validate()).resolves.toBeUndefined();
    attendance.status = 'unknown';
    await expect(attendance.validate()).rejects.toHaveProperty('errors.status');

    expect(Attendance.schema.indexes()).toContainEqual([
      { schoolId: 1, studentEnrollmentId: 1, attendanceDate: 1 },
      expect.objectContaining({ unique: true, name: 'unique_attendance_per_enrollment_date' }),
    ]);
    expect(Attendance.schema.indexes()).toContainEqual([
      { schoolId: 1, studentId: 1, attendanceDate: 1 },
      expect.objectContaining({ unique: true, name: 'unique_attendance_per_student_date' }),
    ]);
  });

  it('validates fee and payment integer paise fields and unique financial indexes', async () => {
    const fee = new FeeRecord({
      schoolId: new mongoose.Types.ObjectId(),
      studentEnrollmentId: new mongoose.Types.ObjectId(),
      studentId: new mongoose.Types.ObjectId(),
      academicYearId: new mongoose.Types.ObjectId(),
      feeType: 'tuition',
      billingReference: 'APRIL-2026',
      totalAmount: 150000,
      outstandingBalance: 50000,
      effectiveDate: '2026-04-01',
      dueDate: '2026-04-15',
      createdBy: new mongoose.Types.ObjectId(),
    });
    await expect(fee.validate()).resolves.toBeUndefined();
    fee.outstandingBalance = 150001;
    await expect(fee.validate()).rejects.toBeDefined();

    const payment = new FeePayment({
      schoolId: new mongoose.Types.ObjectId(),
      feeRecordId: new mongoose.Types.ObjectId(),
      amountPaid: 50000,
      paymentDate: '2026-04-10',
      paymentMethod: 'upi',
      receiptNumber: 'FEE-2026-000001',
      idempotencyKey: 'payment-request-123',
      recordedBy: new mongoose.Types.ObjectId(),
    });
    await expect(payment.validate()).resolves.toBeUndefined();
    payment.amountPaid = -1;
    await expect(payment.validate()).rejects.toHaveProperty('errors.amountPaid');

    expect(FeePayment.schema.indexes()).toContainEqual([
      { schoolId: 1, receiptNumber: 1 },
      expect.objectContaining({ unique: true, name: 'unique_receipt_per_school' }),
    ]);
    expect(FeePayment.schema.indexes()).toContainEqual([
      { schoolId: 1, idempotencyKey: 1 },
      expect.objectContaining({ unique: true, name: 'unique_fee_payment_idempotency_per_school' }),
    ]);
    expect(FeeRecord.schema.indexes()).toContainEqual([
      { schoolId: 1, studentEnrollmentId: 1, feeType: 1, billingReference: 1 },
      expect.objectContaining({ unique: true, name: 'unique_fee_identity_per_billing_reference' }),
    ]);
    expect(FeeRecord.schema.indexes()).toContainEqual([
      { schoolId: 1, studentEnrollmentId: 1, feeType: 1 },
      expect.objectContaining({ unique: true, name: 'unique_blank_reference_fee_per_type' }),
    ]);
  });
});
