import { describe, expect, it, vi } from 'vitest';
import { createDashboardController } from '../src/modules/dashboard/dashboard.controller.js';
import { createReportsController } from '../src/modules/reports/reports.controller.js';
import { createSchoolController } from '../src/modules/schools/school.controller.js';

function query(value) {
  const result = {
    select: vi.fn(() => result),
    lean: vi.fn(() => result),
    sort: vi.fn(() => result),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
  return result;
}

function response() {
  return {
    status: vi.fn(function setStatus(code) { this.statusCode = code; return this; }),
    json: vi.fn(function setJson(body) { this.body = body; return this; }),
  };
}

describe('Milestone 5.5 controllers', () => {
  it('counts unique active commenced students and persisted today attendance', async () => {
    const yearId = '507f1f77bcf86cd799439012';
    const studentId = '507f1f77bcf86cd799439021';
    const controller = createDashboardController({
      SchoolModel: { findById: vi.fn(() => query({ _id: '507f1f77bcf86cd799439011', name: 'Test School', timezone: 'Asia/Kolkata', activeAcademicYearId: yearId })) },
      AcademicYearModel: { findOne: vi.fn(() => query({ _id: yearId, name: '2026-2027', startDate: new Date('2026-04-01Z'), endDate: new Date('2027-03-31Z') })) },
      StudentEnrollmentModel: { find: vi.fn(() => query([
        { _id: '507f1f77bcf86cd799439022', studentId, enrollmentDate: new Date('2026-12-22T00:00:00Z') },
      ])) },
      StudentModel: { find: vi.fn(() => query([{ _id: studentId }])) },
      TeacherModel: { countDocuments: vi.fn(() => Promise.resolve(2)) },
      ClassGroupModel: { countDocuments: vi.fn(() => Promise.resolve(2)) },
      AttendanceModel: { find: vi.fn(() => query([
        { studentId, status: 'present' },
      ])) },
      FeeRecordModel: { find: vi.fn(() => query([
        { totalAmount: 2110075, outstandingBalance: 1530000, dueDate: '2026-12-20' },
      ])) },
    });
    const res = response();
    await controller.admin({ auth: { schoolId: '507f1f77bcf86cd799439011', role: 'admin' } }, res);
    expect(res.body.data.activeStudents).toBe(1);
    expect(res.body.data.activeTeachers).toBe(2);
    expect(res.body.data.classGroups).toBe(2);
    expect(res.body.data.attendance.statusCounts.present).toBe(1);
    expect(res.body.data.attendance.markedStudents).toBe(1);
    expect(res.body.data.attendance.eligibleStudents).toBe(1);
    expect(res.body.data.attendance.markingProgressPercent).toBe(100);
  });
  it('returns a safe admin dashboard when no active academic year exists', async () => {
    const controller = createDashboardController({
      SchoolModel: { findById: vi.fn(() => query({ _id: '507f1f77bcf86cd799439011', name: 'Test School', timezone: 'Asia/Kolkata', activeAcademicYearId: null })) },
      AcademicYearModel: { findOne: vi.fn(() => query(null)) },
    });
    const res = response();
    await controller.admin({ auth: { schoolId: '507f1f77bcf86cd799439011', role: 'admin' } }, res);
    expect(res.body.data.academicYear).toBeNull();
    expect(res.body.data.activeStudents).toBe(0);
  });

  it('rejects an attendance report for a teacher with an unauthorized class', async () => {
    const controller = createReportsController({
      SchoolModel: { findById: vi.fn(() => query({ _id: '507f1f77bcf86cd799439011', timezone: 'Asia/Kolkata', activeAcademicYearId: '507f1f77bcf86cd799439012' })) },
      AcademicYearModel: { findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439012', name: '2026-2027', startDate: new Date('2026-04-01T00:00:00Z'), endDate: new Date('2027-03-31T00:00:00Z') })) },
      ClassGroupModel: { findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439013', academicYearId: '507f1f77bcf86cd799439012', classTeacherId: '507f1f77bcf86cd799439014' })) },
      TeacherModel: { findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439015' })) },
    });
    await expect(controller.attendance({
      auth: { schoolId: '507f1f77bcf86cd799439011', userId: '507f1f77bcf86cd799439016', role: 'teacher' },
      query: { classGroupId: '507f1f77bcf86cd799439013' },
    }, response())).rejects.toMatchObject({ statusCode: 403 });
  });

  it('strictly rejects protected school settings fields', async () => {
    const controller = createSchoolController({
      SchoolModel: { findById: vi.fn(() => query({ _id: '507f1f77bcf86cd799439011' })), findOneAndUpdate: vi.fn() },
    });
    await expect(controller.update({
      auth: { schoolId: '507f1f77bcf86cd799439011', role: 'admin' },
      body: { timezone: 'Europe/London' },
    }, response())).rejects.toMatchObject({ statusCode: 400 });
  });

  it('persists only allowed school profile fields', async () => {
    const findOneAndUpdate = vi.fn((_filter, operation) => query({
      _id: '507f1f77bcf86cd799439011',
      name: operation.$set.name,
      address: operation.$set.address,
      phone: operation.$set.phone,
      email: operation.$set.email,
      timezone: 'Asia/Kolkata',
    }));
    const controller = createSchoolController({
      SchoolModel: { findOneAndUpdate },
    });
    const res = response();
    await controller.update({
      auth: { schoolId: '507f1f77bcf86cd799439011', role: 'admin' },
      body: { name: 'Updated School', address: 'New address', phone: '222', email: 'school@example.test' },
    }, res);
    expect(res.body.data.school).toMatchObject({
      name: 'Updated School',
      address: 'New address',
      phone: '222',
      email: 'school@example.test',
      timezone: 'Asia/Kolkata',
    });
    expect(findOneAndUpdate.mock.calls[0][1].$set).not.toHaveProperty('timezone');
  });

  it('counts a same-day transfer once and preserves original attendance attribution', async () => {
    const studentId = '507f1f77bcf86cd799439021';
    const oldEnrollmentId = '507f1f77bcf86cd799439022';
    const newEnrollmentId = '507f1f77bcf86cd799439023';
    const yearId = '507f1f77bcf86cd799439012';
    const oldClassId = '507f1f77bcf86cd799439013';
    const newClassId = '507f1f77bcf86cd799439024';
    const controller = createDashboardController({
      SchoolModel: { findById: vi.fn(() => query({ _id: '507f1f77bcf86cd799439011', name: 'Test School', timezone: 'Asia/Kolkata', activeAcademicYearId: yearId })) },
      AcademicYearModel: { findOne: vi.fn(() => query({ _id: yearId, name: '2026-2027', startDate: new Date('2026-04-01Z'), endDate: new Date('2027-03-31Z') })) },
      StudentEnrollmentModel: { find: vi.fn(() => query([
        { _id: newEnrollmentId, studentId, classGroupId: newClassId, enrollmentDate: new Date('2026-12-22T00:00:00Z') },
      ])) },
      StudentModel: { find: vi.fn(() => query([{ _id: studentId }])) },
      TeacherModel: { findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439025' })) },
      ClassGroupModel: {
        find: vi.fn(() => query([{ _id: newClassId, gradeName: '5', section: 'A' }])),
        countDocuments: vi.fn(() => Promise.resolve(1)),
      },
      AttendanceModel: { find: vi.fn(() => query([
        { _id: '507f1f77bcf86cd799439026', studentId, studentEnrollmentId: oldEnrollmentId, classGroupId: oldClassId, status: 'present', attendanceDate: '2026-12-22' },
      ])) },
    });
    const res = response();
    await controller.teacher({
      auth: { schoolId: '507f1f77bcf86cd799439011', userId: '507f1f77bcf86cd799439027', role: 'teacher' },
    }, res);
    expect(res.body.data.activeStudentCount).toBe(1);
    expect(res.body.data.attendance.markedRecords).toBe(1);
    expect(res.body.data.attendance.markingProgressPercent).toBe(100);
    expect(res.body.data.assignedClasses).toEqual([
      expect.objectContaining({ _id: newClassId, activeStudentCount: 1 }),
    ]);
  });

  it('computes fee report obligation totals once and excludes reversed payments from collections', async () => {
    const feeId = '507f1f77bcf86cd799439031';
    const controller = createReportsController({
      SchoolModel: { findById: vi.fn(() => query({ _id: '507f1f77bcf86cd799439011', timezone: 'Asia/Kolkata', activeAcademicYearId: '507f1f77bcf86cd799439012' })) },
      AcademicYearModel: { findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439012', name: '2026-2027', startDate: new Date('2026-04-01Z'), endDate: new Date('2027-03-31Z') })) },
      FeeRecordModel: { find: vi.fn(() => query([
        { _id: feeId, studentId: '507f1f77bcf86cd799439032', studentEnrollmentId: '507f1f77bcf86cd799439033', academicYearId: '507f1f77bcf86cd799439012', feeType: 'tuition', totalAmount: 100000, outstandingBalance: 30000, dueDate: '2026-12-31', status: 'partially_paid', effectiveDate: '2026-12-01' },
      ])) },
      FeePaymentModel: {
        find: vi.fn((filter) => {
          expect(filter.reversedAt).toBeNull();
          return query([
            { feeRecordId: feeId, amountPaid: 40000, paymentDate: '2026-12-10', reversedAt: null },
            { feeRecordId: feeId, amountPaid: 30000, paymentDate: '2026-12-15', reversedAt: null },
            { feeRecordId: feeId, amountPaid: 25000, paymentDate: '2026-12-12', reversedAt: new Date('2026-12-20Z') },
          ].filter((payment) => payment.reversedAt === null));
        }),
      },
      StudentModel: { find: vi.fn(() => query([
        { _id: '507f1f77bcf86cd799439032', name: 'Student One', admissionNumber: 'STU-1' },
      ])) },
      StudentEnrollmentModel: { find: vi.fn(() => query([
        { _id: '507f1f77bcf86cd799439033', classGroupId: '507f1f77bcf86cd799439034', academicYearId: '507f1f77bcf86cd799439012' },
      ])) },
      ClassGroupModel: { find: vi.fn(() => query([
        { _id: '507f1f77bcf86cd799439034', gradeName: '5', section: 'A' },
      ])) },
    });
    const res = response();
    await controller.fees({
      auth: { schoolId: '507f1f77bcf86cd799439011', role: 'admin' },
      query: { paymentFromDate: '2026-12-01', paymentToDate: '2026-12-31' },
    }, res);
    expect(res.body.data.obligationMetrics.totalObligationPaise).toBe(100000);
    expect(res.body.data.obligationMetrics.effectivePaidPaise).toBe(70000);
    expect(res.body.data.obligationMetrics.outstandingBalancePaise).toBe(30000);
    expect(res.body.data.collectionMetrics.effectiveCollectionsPaise).toBe(70000);
    expect(res.body.data.semantics.reversals).toMatch(/excluded/);
  });
});
