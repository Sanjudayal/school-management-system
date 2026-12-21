import { describe, expect, it, vi } from 'vitest';
import { createAttendanceController } from '../src/modules/attendance/attendance.controller.js';

const schoolId = '507f1f77bcf86cd799439011';
const classGroupId = '507f1f77bcf86cd799439012';
const attendanceId = '507f1f77bcf86cd799439013';
const enrollmentId = '507f1f77bcf86cd799439014';

function query(value) {
  const result = {
    session: vi.fn(() => result),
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

describe('Attendance controller critical invariants', () => {
  it('rejects an attendance register before enrollment commencement', async () => {
    const SchoolModel = {
      findById: vi.fn(() => query({
        _id: schoolId,
        timezone: 'Asia/Kolkata',
        activeAcademicYearId: '507f1f77bcf86cd799439016',
      })),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => query({
        _id: classGroupId,
        schoolId,
        academicYearId: '507f1f77bcf86cd799439016',
      })),
    };
    const AcademicYearModel = {
      findOne: vi.fn(() => query({
        _id: '507f1f77bcf86cd799439016',
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T00:00:00.000Z'),
      })),
    };
    const StudentEnrollmentModel = {
      find: vi.fn(() => query([{
        _id: enrollmentId,
        studentId: '507f1f77bcf86cd799439021',
        enrollmentDate: new Date('2026-12-22T00:00:00.000Z'),
      }])),
    };
    const StudentModel = {
      find: vi.fn(() => query([{
        _id: '507f1f77bcf86cd799439021',
        admissionNumber: 'STU-1',
        name: 'Future Enrollee',
      }])),
    };
    const AttendanceModel = {
      find: vi.fn(() => query([]).sort(() => query([]))),
    };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      AcademicYearModel,
      StudentEnrollmentModel,
      StudentModel,
      AttendanceModel,
    });

    const res = response();
    await controller.listRegister({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      query: { classGroupId, attendanceDate: '2026-12-21' },
    }, res);
    expect(res.body.data.eligibleCount).toBe(0);
    expect(res.body.data.items).toHaveLength(0);
  });

  it('rejects a duplicate permanent-student daily record across enrollments', async () => {
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const school = {
      _id: schoolId,
      timezone: 'Asia/Kolkata',
      activeAcademicYearId: '507f1f77bcf86cd799439016',
    };
    const contextClass = {
      _id: classGroupId,
      schoolId,
      academicYearId: school.activeAcademicYearId,
      gradeName: '5',
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn(() => query(school)),
      findById: vi.fn(() => query(school)),
    };
    const ClassGroupModel = { findOne: vi.fn(() => query(contextClass)) };
    const AcademicYearModel = {
      findOne: vi.fn(() => query({
        _id: school.activeAcademicYearId,
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T00:00:00.000Z'),
      })),
    };
    const StudentEnrollmentModel = {
      find: vi.fn(() => query([{
        _id: enrollmentId,
        studentId: '507f1f77bcf86cd799439021',
        enrollmentDate: new Date('2026-04-01T00:00:00.000Z'),
      }]).session(() => null)),
    };
    const StudentModel = {
      findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439021', isActive: true })),
      findOneAndUpdate: vi.fn(() => query({ _id: '507f1f77bcf86cd799439021', isActive: true })),
    };
    const existingAcrossEnrollment = {
      _id: attendanceId,
      studentEnrollmentId: '507f1f77bcf86cd799439022',
    };
    const AttendanceModel = {
      findOne: vi.fn()
        .mockImplementationOnce(() => query(existingAcrossEnrollment))
        .mockImplementationOnce(() => query(existingAcrossEnrollment)),
    };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      AcademicYearModel,
      StudentEnrollmentModel,
      StudentModel,
      AttendanceModel,
      startSession: async () => session,
    });

    await expect(controller.submitBulk({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: {
        classGroupId,
        attendanceDate: '2026-12-21',
        entries: [{
          studentEnrollmentId: enrollmentId,
          status: 'present',
          expectedRevision: 0,
        }],
      },
    }, response())).rejects.toMatchObject({ statusCode: 400 });
  });

  it('aborts the whole bulk submission when a persistence entry fails', async () => {
    const session = {
      withTransaction: vi.fn(async (callback) => {
        try {
          return await callback(session);
        } catch (error) {
          throw error;
        }
      }),
      endSession: vi.fn(async () => {}),
    };
    const school = {
      _id: schoolId,
      timezone: 'Asia/Kolkata',
      activeAcademicYearId: '507f1f77bcf86cd799439016',
    };
    const contextClass = {
      _id: classGroupId,
      schoolId,
      academicYearId: school.activeAcademicYearId,
      gradeName: '5',
    };
    const duplicateError = Object.assign(new Error('duplicate'), { code: 11000 });
    const SchoolModel = {
      findOneAndUpdate: vi.fn(() => query(school)),
      findById: vi.fn(() => query(school)),
    };
    const ClassGroupModel = { findOne: vi.fn(() => query(contextClass)) };
    const AcademicYearModel = {
      findOne: vi.fn(() => query({
        _id: school.activeAcademicYearId,
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T00:00:00.000Z'),
      })),
    };
    const StudentEnrollmentModel = {
      find: vi.fn(() => query([{
        _id: enrollmentId,
        studentId: '507f1f77bcf86cd799439021',
        enrollmentDate: new Date('2026-04-01T00:00:00.000Z'),
      }]).session(() => null)),
    };
    const StudentModel = {
      findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439021', isActive: true })),
      findOneAndUpdate: vi.fn(() => query({ _id: '507f1f77bcf86cd799439021', isActive: true })),
    };
    const AttendanceModel = {
      findOne: vi.fn(() => query(null)),
      create: vi.fn(() => Promise.reject(duplicateError)),
    };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      AcademicYearModel,
      StudentEnrollmentModel,
      StudentModel,
      AttendanceModel,
      startSession: async () => session,
    });

    await expect(controller.submitBulk({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: {
        classGroupId,
        attendanceDate: '2026-12-21',
        entries: [{
          studentEnrollmentId: enrollmentId,
          status: 'present',
          expectedRevision: 0,
        }],
      },
    }, response())).rejects.toMatchObject({ code: 11000 });
    expect(AttendanceModel.create).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('preserves same-day previous-enrollment attendance while allowing other destination students', async () => {
    const oldRecord = {
      _id: attendanceId,
      schoolId,
      classGroupId: '507f1f77bcf86cd799439025',
      attendanceDate: '2026-12-21',
      studentId: '507f1f77bcf86cd799439023',
      studentEnrollmentId: '507f1f77bcf86cd799439022',
      status: 'leave',
      revision: 0,
      markedBy: '507f1f77bcf86cd799439018',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const destinationEnrollment = {
      _id: enrollmentId,
      studentId: '507f1f77bcf86cd799439023',
      enrollmentDate: new Date('2026-12-21T00:00:00.000Z'),
    };
    const writableEnrollment = {
      _id: '507f1f77bcf86cd799439024',
      studentId: '507f1f77bcf86cd799439026',
      enrollmentDate: new Date('2026-04-01T00:00:00.000Z'),
    };
    const school = {
      _id: schoolId,
      timezone: 'Asia/Kolkata',
      activeAcademicYearId: '507f1f77bcf86cd799439016',
    };
    const year = {
      _id: school.activeAcademicYearId,
      startDate: new Date('2026-04-01T00:00:00.000Z'),
      endDate: new Date('2027-03-31T00:00:00.000Z'),
      name: '2026-2027',
    };
    const destinationClass = {
      _id: classGroupId,
      schoolId,
      academicYearId: school.activeAcademicYearId,
      gradeName: '7',
      section: null,
    };
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const SchoolModel = {
      findById: vi.fn(() => query(school)),
      findOneAndUpdate: vi.fn(() => query(school)),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => query(destinationClass)),
    };
    const AcademicYearModel = {
      findOne: vi.fn(() => query(year)),
    };
    const records = [oldRecord];
    const AttendanceModel = {
      find: vi.fn((filter) => query(records.filter((record) => (
        String(record.schoolId) === String(filter.schoolId)
        && record.attendanceDate === filter.attendanceDate
        && (
          !filter.classGroupId
          || String(record.classGroupId) === String(filter.classGroupId)
        )
        && (
          !filter.studentId?.$in
          || filter.studentId.$in.some((studentId) => String(studentId) === String(record.studentId))
        )
      )))),
      findOne: vi.fn((filter) => query(records.find((record) => (
        String(record.schoolId) === String(filter.schoolId)
        && record.attendanceDate === filter.attendanceDate
        && (!filter.studentId || String(record.studentId) === String(filter.studentId))
        && (!filter.studentEnrollmentId || String(record.studentEnrollmentId) === String(filter.studentEnrollmentId))
      )) || null)),
      create: vi.fn(async ([record]) => {
        const created = { _id: '507f1f77bcf86cd799439027', ...record };
        records.push(created);
        return [created];
      }),
    };
    const StudentEnrollmentModel = {
      find: vi.fn(() => query([destinationEnrollment, writableEnrollment])),
    };
    const students = [
      { _id: destinationEnrollment.studentId, admissionNumber: 'STU-1', name: 'Transferred Student', isActive: true },
      { _id: writableEnrollment.studentId, admissionNumber: 'STU-2', name: 'Other Student', isActive: true },
    ];
    const StudentModel = {
      find: vi.fn(() => query(students)),
      findOne: vi.fn((filter) => query(students.find((student) => (
        String(student._id) === String(filter._id)
        && student.isActive === filter.isActive
      )) || null)),
      findOneAndUpdate: vi.fn((filter) => query(students.find((student) => (
        String(student._id) === String(filter._id)
        && student.isActive === filter.isActive
      )) || null)),
    };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      AcademicYearModel,
      AttendanceModel,
      StudentEnrollmentModel,
      StudentModel,
      startSession: async () => session,
    });

    const res = response();
    await controller.listRegister({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      query: { classGroupId, attendanceDate: '2026-12-21' },
    }, res);
    const transferred = res.body.data.items.find((item) => item.studentId === oldRecord.studentId);
    const other = res.body.data.items.find((item) => item.studentId === writableEnrollment.studentId);
    expect(transferred.status).toBe('leave');
    expect(transferred.readOnly).toBe(true);
    expect(transferred.alreadyRecorded).toBe(true);
    expect(transferred.existing).toBeNull();
    expect(transferred.enrollmentId).toBe(destinationEnrollment._id);
    expect(other.readOnly).toBe(false);
    expect(res.body.data.eligibleCount).toBe(1);
    expect(res.body.data.counts).toMatchObject({
      total: 2,
      writable: 1,
      readOnly: 1,
      leave: 1,
      unmarked: 1,
    });
    expect(AttendanceModel.find).toHaveBeenCalledWith({
      schoolId,
      attendanceDate: '2026-12-21',
      studentId: { $in: [destinationEnrollment.studentId, writableEnrollment.studentId] },
    });

    const submission = response();
    await controller.submitBulk({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: {
        classGroupId,
        attendanceDate: '2026-12-21',
        entries: [{
          studentEnrollmentId: other.enrollmentId,
          status: 'present',
          expectedRevision: 0,
        }],
      },
    }, submission);
    expect(submission.body.success).toBe(true);
    expect(AttendanceModel.create).toHaveBeenCalledOnce();
    expect(records).toHaveLength(2);
    expect(oldRecord.status).toBe('leave');
    expect(records.filter((record) => record.studentId === oldRecord.studentId)).toHaveLength(1);
    expect(records.find((record) => record.studentId === writableEnrollment.studentId).status).toBe('present');
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('rejects a bulk submission missing an eligible writable student', async () => {
    const school = {
      _id: schoolId,
      timezone: 'Asia/Kolkata',
      activeAcademicYearId: '507f1f77bcf86cd799439016',
    };
    const enrollments = [
      { _id: enrollmentId, studentId: '507f1f77bcf86cd799439021', enrollmentDate: new Date('2026-04-01T00:00:00.000Z') },
      { _id: '507f1f77bcf86cd799439024', studentId: '507f1f77bcf86cd799439025', enrollmentDate: new Date('2026-04-01T00:00:00.000Z') },
    ];
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const controller = createAttendanceController({
      SchoolModel: {
        findById: vi.fn(() => query(school)),
        findOneAndUpdate: vi.fn(() => query(school)),
      },
      ClassGroupModel: {
        findOne: vi.fn(() => query({
          _id: classGroupId,
          schoolId,
          academicYearId: school.activeAcademicYearId,
        })),
      },
      AcademicYearModel: {
        findOne: vi.fn(() => query({
          _id: school.activeAcademicYearId,
          startDate: new Date('2026-04-01T00:00:00.000Z'),
          endDate: new Date('2027-03-31T00:00:00.000Z'),
        })),
      },
      StudentEnrollmentModel: { find: vi.fn(() => query(enrollments)) },
      StudentModel: {
        findOne: vi.fn((filter) => query({
          _id: filter._id,
          isActive: true,
        })),
      },
      AttendanceModel: { findOne: vi.fn(() => query(null)) },
      startSession: async () => session,
    });

    await expect(controller.submitBulk({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: {
        classGroupId,
        attendanceDate: '2026-12-21',
        entries: [{
          studentEnrollmentId: enrollmentId,
          status: 'present',
          expectedRevision: 0,
        }],
      },
    }, response())).rejects.toMatchObject({
      statusCode: 400,
      message: 'Every eligible student must be explicitly marked',
    });
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('rejects an unauthorized Teacher and does not expose an unassigned class', async () => {
    const SchoolModel = {
      findById: vi.fn(() => query({
        _id: schoolId,
        timezone: 'Asia/Kolkata',
        activeAcademicYearId: '507f1f77bcf86cd799439016',
      })),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => query({
        _id: classGroupId,
        schoolId,
        academicYearId: '507f1f77bcf86cd799439016',
      })),
    };
    const TeacherModel = {
      findOne: vi.fn(() => query(null)),
    };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      TeacherModel,
    });

    await expect(controller.listRegister({
      auth: { schoolId, userId: '507f1f77bcf86cd799439018', role: 'teacher' },
      query: { classGroupId, attendanceDate: '2026-12-21' },
    }, response())).rejects.toMatchObject({ statusCode: 403 });
  });

  it('does not reconstruct current roster in a historical register', async () => {
    const record = {
      _id: attendanceId,
      studentId: '507f1f77bcf86cd799439015',
      studentEnrollmentId: enrollmentId,
      status: 'present',
      revision: 0,
      markedBy: '507f1f77bcf86cd799439018',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const SchoolModel = {
      findById: vi.fn(() => query({
        _id: schoolId,
        timezone: 'Asia/Kolkata',
        activeAcademicYearId: '507f1f77bcf86cd799439019',
      })),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => query({
        _id: classGroupId,
        schoolId,
        academicYearId: '507f1f77bcf86cd799439016',
      })),
    };
    const AcademicYearModel = {
      findOne: vi.fn(() => query({
        _id: '507f1f77bcf86cd799439016',
        startDate: new Date('2025-04-01T00:00:00.000Z'),
        endDate: new Date('2026-03-31T00:00:00.000Z'),
      })),
    };
    const AttendanceModel = {
      find: vi.fn(() => query([record]).sort(() => query([record]))),
    };
    const StudentEnrollmentModel = { find: vi.fn() };
    const StudentModel = {
      find: vi.fn(() => query([{
        _id: record.studentId,
        admissionNumber: 'STU-1',
        name: 'Historical Student',
      }])),
    };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      AcademicYearModel,
      AttendanceModel,
      StudentEnrollmentModel,
      StudentModel,
    });

    const result = await controller.listRegister({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      query: { classGroupId, attendanceDate: '2026-01-15' },
    }, response());
    expect(result).toBeUndefined();
    expect(StudentEnrollmentModel.find).not.toHaveBeenCalled();
  });

  it('rejects stale bulk roster and revision entries atomically', async () => {
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const existing = {
      _id: attendanceId,
      studentEnrollmentId: enrollmentId,
      revision: 3,
      save: vi.fn(),
    };
    const school = {
      _id: schoolId,
      timezone: 'Asia/Kolkata',
      activeAcademicYearId: '507f1f77bcf86cd799439016',
    };
    const contextClass = {
      _id: classGroupId,
      schoolId,
      academicYearId: school.activeAcademicYearId,
      gradeName: '5',
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn(() => query(school)),
      findById: vi.fn(() => query(school)),
    };
    const ClassGroupModel = { findOne: vi.fn(() => query(contextClass)) };
    const AcademicYearModel = {
      findOne: vi.fn(() => query({
        _id: school.activeAcademicYearId,
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T00:00:00.000Z'),
      })),
    };
    const StudentEnrollmentModel = {
      find: vi.fn(() => query([{
        _id: enrollmentId,
        studentId: '507f1f77bcf86cd799439021',
        enrollmentDate: new Date('2026-04-01T00:00:00.000Z'),
      }]).session(() => null)),
    };
    const StudentModel = {
      findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439021', isActive: true })),
      findOneAndUpdate: vi.fn(() => query({ _id: '507f1f77bcf86cd799439021', isActive: true })),
    };
    const AttendanceModel = {
      findOne: vi.fn(() => query(existing)),
    };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      AcademicYearModel,
      StudentEnrollmentModel,
      StudentModel,
      AttendanceModel,
      startSession: async () => session,
    });

    await expect(controller.submitBulk({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: {
        classGroupId,
        attendanceDate: '2026-12-21',
        entries: [{
          studentEnrollmentId: enrollmentId,
          status: 'present',
          expectedRevision: 2,
        }],
      },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    expect(existing.save).not.toHaveBeenCalled();
  });

  it('rejects an enrollment roster that changed after the register was loaded', async () => {
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const school = {
      _id: schoolId,
      timezone: 'Asia/Kolkata',
      activeAcademicYearId: '507f1f77bcf86cd799439016',
    };
    const contextClass = {
      _id: classGroupId,
      schoolId,
      academicYearId: school.activeAcademicYearId,
      gradeName: '5',
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn(() => query(school)),
      findById: vi.fn(() => query(school)),
    };
    const ClassGroupModel = { findOne: vi.fn(() => query(contextClass)) };
    const AcademicYearModel = {
      findOne: vi.fn(() => query({
        _id: school.activeAcademicYearId,
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T00:00:00.000Z'),
      })),
    };
    const StudentEnrollmentModel = {
      find: vi.fn(() => query([{
        _id: '507f1f77bcf86cd799439020',
        studentId: '507f1f77bcf86cd799439021',
        enrollmentDate: new Date('2026-04-01T00:00:00.000Z'),
      }]).session(() => null)),
    };
    const StudentModel = {
      findOne: vi.fn(() => query({ _id: '507f1f77bcf86cd799439021', isActive: true })),
    };
    const AttendanceModel = { findOne: vi.fn(() => query(null)) };
    const controller = createAttendanceController({
      SchoolModel,
      ClassGroupModel,
      AcademicYearModel,
      StudentEnrollmentModel,
      StudentModel,
      AttendanceModel,
      startSession: async () => session,
    });

    await expect(controller.submitBulk({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: {
        classGroupId,
        attendanceDate: '2026-12-21',
        entries: [{
          studentEnrollmentId: enrollmentId,
          status: 'present',
          expectedRevision: 0,
        }],
      },
    }, response())).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejects a future attendance date using the school timezone', async () => {
    const SchoolModel = {
      findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata', activeAcademicYearId: 'year-1' })),
    };
    const controller = createAttendanceController({ SchoolModel });

    await expect(controller.listRegister({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      query: { classGroupId, attendanceDate: '2099-12-31' },
    }, response())).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejects stale attendance corrections without overwriting the record', async () => {
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const record = {
      _id: attendanceId,
      schoolId,
      classGroupId,
      studentEnrollmentId: enrollmentId,
      studentId: '507f1f77bcf86cd799439015',
      attendanceDate: '2026-12-21',
      status: 'present',
      revision: 2,
      save: vi.fn(),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn(() => query({ _id: schoolId })),
      findById: vi.fn(() => query({
        _id: schoolId,
        timezone: 'Asia/Kolkata',
        activeAcademicYearId: '507f1f77bcf86cd799439016',
      })),
    };
    const AttendanceModel = {
      findOne: vi.fn(() => query(record)),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => query({
        _id: classGroupId,
        schoolId,
        academicYearId: '507f1f77bcf86cd799439016',
        gradeName: '5',
      })),
    };
    const AcademicYearModel = {
      findOne: vi.fn(() => query({
        _id: '507f1f77bcf86cd799439016',
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T00:00:00.000Z'),
      })),
    };
    const controller = createAttendanceController({
      AttendanceModel,
      ClassGroupModel,
      AcademicYearModel,
      SchoolModel,
      startSession: async () => session,
    });

    await expect(controller.correct({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      params: { id: attendanceId },
      body: { status: 'absent', expectedRevision: 1 },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    expect(record.save).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledOnce();
  });
});
