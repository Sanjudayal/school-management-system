import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/AppError.js';
import { createStudentsController } from '../src/modules/students/students.controller.js';

const studentId = '507f1f77bcf86cd799439011';
const classGroupId = '507f1f77bcf86cd799439012';
const schoolId = '507f1f77bcf86cd799439013';
const yearId = '507f1f77bcf86cd799439014';

function query(value) {
  const result = {
    session: vi.fn(() => result),
    select: vi.fn(() => result),
    populate: vi.fn(() => result),
    sort: vi.fn(() => result),
    lean: vi.fn(() => result),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
  return result;
}

function transactionSession(state = {}) {
  const session = {
    withTransaction: vi.fn(async (callback) => {
      const previousWriteCount = state.writeCount || 0;
      try {
        return await callback(session);
      } catch (error) {
        state.writeCount = previousWriteCount;
        state.aborted = true;
        throw error;
      }
    }),
    endSession: vi.fn(async () => {}),
  };
  return session;
}

function response() {
  return {
    status: vi.fn(function setStatus(code) { this.statusCode = code; return this; }),
    json: vi.fn(function setJson(body) { this.body = body; return this; }),
  };
}

describe('Student admission and enrollment invariants', () => {
  it('rejects enrollment when the conditional Student lifecycle write finds an inactive record', async () => {
    const session = transactionSession();
    const StudentModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query(null);
      }),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query({ activeAcademicYearId: yearId });
      }),
    };
    const StudentEnrollmentModel = { findOne: vi.fn(), create: vi.fn() };
    const controller = createStudentsController({
      StudentModel,
      StudentEnrollmentModel,
      SchoolModel,
      startSession: async () => session,
    });

    await expect(controller.createEnrollment({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: { studentId, classGroupId },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    expect(StudentModel.findOneAndUpdate.mock.calls[0][0]).toMatchObject({
      _id: studentId,
      schoolId,
      isActive: true,
    });
    expect(StudentEnrollmentModel.create).not.toHaveBeenCalled();
  });

  it('re-reads Student active state when a transaction callback retries', async () => {
    let studentWrite = 0;
    let classRead = 0;
    const transientError = new Error('transaction write conflict');
    transientError.errorLabels = ['TransientTransactionError'];
    const session = {
      withTransaction: vi.fn(async (callback) => {
        try {
          return await callback(session);
        } catch (error) {
          if (error.errorLabels?.includes('TransientTransactionError')) {
            return callback(session);
          }
          throw error;
        }
      }),
      endSession: vi.fn(async () => {}),
    };
    const StudentModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        studentWrite += 1;
        return query(studentWrite === 1 ? { _id: studentId, isActive: true } : null);
      }),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query({ activeAcademicYearId: yearId });
      }),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => {
        classRead += 1;
        if (classRead === 1) throw transientError;
        return query({ _id: classGroupId, academicYearId: yearId });
      }),
    };
    const StudentEnrollmentModel = { findOne: vi.fn(), create: vi.fn() };
    const controller = createStudentsController({
      StudentModel,
      StudentEnrollmentModel,
      ClassGroupModel,
      SchoolModel,
      startSession: async () => session,
    });

    await expect(controller.createEnrollment({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: { studentId, classGroupId },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(SchoolModel.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(StudentModel.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(StudentEnrollmentModel.create).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('rejects a second active enrollment before attempting an insert', async () => {
    const session = transactionSession();
    const StudentModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query({ _id: studentId, isActive: true });
      }),
    };
    const StudentEnrollmentModel = {
      findOne: vi.fn(() => query({ _id: 'existing-active-enrollment' })),
      create: vi.fn(),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => query({ _id: classGroupId, academicYearId: yearId })),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query({ activeAcademicYearId: yearId });
      }),
    };
    const AcademicYearModel = { findOne: vi.fn(() => query({ _id: yearId })) };
    const controller = createStudentsController({
      StudentModel,
      StudentEnrollmentModel,
      ClassGroupModel,
      AcademicYearModel,
      SchoolModel,
      startSession: async () => session,
    });
    const req = {
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: { studentId, classGroupId },
    };

    await expect(controller.createEnrollment(req, response())).rejects.toMatchObject({ statusCode: 409 });
    expect(StudentEnrollmentModel.create).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('runs initial admission and enrollment in one transaction and aborts on invalid class', async () => {
    const state = { writeCount: 0 };
    const session = transactionSession(state);
    const student = {
      _id: studentId,
      schoolId,
      admissionNumber: 'STU-1',
      name: 'Student One',
      dateOfBirth: new Date('2015-01-01'),
      gender: 'female',
      isActive: true,
      lifecycleVersion: 0,
      save: vi.fn(async (options) => {
        expect(options.session).toBe(session);
        state.writeCount += 1;
      }),
    };
    const StudentModel = {
      findOne: vi.fn(() => query(null)),
      create: vi.fn(async ([value], options) => {
        expect(options.session).toBe(session);
        state.writeCount += 1;
        return [{ ...student, ...value }];
      }),
    };
    const StudentEnrollmentModel = { create: vi.fn() };
    const ClassGroupModel = { findOne: vi.fn(() => query(null)) };
    const SchoolModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        state.writeCount += 1;
        return query({ activeAcademicYearId: yearId });
      }),
    };
    const controller = createStudentsController({
      StudentModel,
      StudentEnrollmentModel,
      ClassGroupModel,
      SchoolModel,
      startSession: async () => session,
    });
    const req = {
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: {
        admissionNumber: 'STU-1',
        name: 'Student One',
        dateOfBirth: '2015-01-01',
        gender: 'female',
        classGroupId,
      },
    };

    await expect(controller.create(req, response())).rejects.toBeInstanceOf(AppError);
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(state.aborted).toBe(true);
    expect(state.writeCount).toBe(0);
    expect(StudentEnrollmentModel.create).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('deactivates the student and closes the active enrollment in the same transaction', async () => {
    const session = transactionSession();
    const enrollment = {
      status: 'active',
      save: vi.fn(async (options) => expect(options.session).toBe(session)),
    };
    const student = {
      _id: studentId,
      schoolId,
      isActive: true,
      lifecycleVersion: 0,
    };
    const StudentModel = {
      findOneAndUpdate: vi.fn((_filter, update, options) => {
        expect(options.session).toBe(session);
        Object.assign(student, update.$set);
        student.lifecycleVersion += update.$inc.lifecycleVersion;
        return query(student);
      }),
    };
    const StudentEnrollmentModel = { findOne: vi.fn(() => query(enrollment)) };
    const SchoolModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query({ activeAcademicYearId: yearId });
      }),
    };
    const controller = createStudentsController({
      StudentModel,
      StudentEnrollmentModel,
      SchoolModel,
      startSession: async () => session,
    });
    const res = response();

    await controller.updateStatus({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      params: { id: studentId },
      body: { status: 'inactive' },
    }, res);

    expect(student.isActive).toBe(false);
    expect(enrollment.status).toBe('completed');
    expect(enrollment.closureReason).toBe('student_deactivation');
    expect(StudentModel.findOneAndUpdate).toHaveBeenCalledOnce();
    expect(enrollment.save).toHaveBeenCalledOnce();
    expect(res.body.success).toBe(true);
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('rejects enrollment into a class outside the active academic year', async () => {
    const session = transactionSession();
    const StudentModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query({ _id: studentId, isActive: true });
      }),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        return query({ activeAcademicYearId: yearId });
      }),
    };
    const ClassGroupModel = {
      findOne: vi.fn(() => query({ _id: classGroupId, academicYearId: '507f1f77bcf86cd799439099' })),
    };
    const StudentEnrollmentModel = { create: vi.fn() };
    const controller = createStudentsController({
      StudentModel,
      StudentEnrollmentModel,
      ClassGroupModel,
      SchoolModel,
      startSession: async () => session,
    });

    await expect(controller.createEnrollment({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      body: { studentId, classGroupId },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    expect(SchoolModel.findOneAndUpdate).toHaveBeenCalledOnce();
    expect(StudentEnrollmentModel.create).not.toHaveBeenCalled();
  });

  it('persists an explicit validated enrollment closure reason transactionally', async () => {
    const session = transactionSession();
    const order = [];
    const enrollment = {
      _id: '507f1f77bcf86cd799439015',
      studentId,
      status: 'active',
      save: vi.fn(async (options) => {
        expect(options.session).toBe(session);
        order.push('enrollment');
      }),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        order.push('school');
        return query({ activeAcademicYearId: yearId });
      }),
    };
    const StudentModel = {
      findOneAndUpdate: vi.fn((_filter, _update, options) => {
        expect(options.session).toBe(session);
        order.push('student');
        return query({ _id: studentId });
      }),
    };
    const StudentEnrollmentModel = {
      findOne: vi.fn(() => query(enrollment)),
    };
    const controller = createStudentsController({
      SchoolModel,
      StudentModel,
      StudentEnrollmentModel,
      startSession: async () => session,
    });
    const res = response();

    await controller.updateEnrollmentStatus({
      auth: { schoolId, userId: 'admin', role: 'admin' },
      params: { id: enrollment._id },
      body: { status: 'completed', closureReason: 'academic_completion' },
    }, res);

    expect(order).toEqual(['school', 'student', 'enrollment']);
    expect(enrollment.status).toBe('completed');
    expect(enrollment.closureReason).toBe('academic_completion');
    expect(res.body.data.enrollment.closureReason).toBe('academic_completion');
    expect(session.endSession).toHaveBeenCalledOnce();
  });
});

describe('Teacher roster access and data projection', () => {
  it('rejects an unassigned teacher before querying the roster', async () => {
    const TeacherModel = { findOne: vi.fn(() => query({ _id: 'teacher-id' })) };
    const ClassGroupModel = { findOne: vi.fn(() => query(null)) };
    const StudentEnrollmentModel = { find: vi.fn() };
    const controller = createStudentsController({ TeacherModel, ClassGroupModel, StudentEnrollmentModel });

    await expect(controller.getRoster({
      auth: { schoolId, userId: 'teacher-user', role: 'teacher' },
      params: { id: classGroupId },
    }, response())).rejects.toMatchObject({ statusCode: 403 });
    expect(StudentEnrollmentModel.find).not.toHaveBeenCalled();
  });

  it('returns only approved roster fields even when a populated record has extra data', async () => {
    const enrollment = {
      studentId: {
        _id: studentId,
        admissionNumber: 'STU-1',
        name: 'Student One',
        gender: 'female',
        guardianPhone: '555-0101',
        address: 'Private address',
        dateOfBirth: new Date('2015-01-01'),
      },
      status: 'active',
    };
    const TeacherModel = { findOne: vi.fn(() => query({ _id: 'teacher-id' })) };
    const ClassGroupModel = {
      findOne: vi.fn(() => query({
        _id: classGroupId,
        schoolId,
        gradeName: 'Class 5',
        section: null,
        academicYearId: { name: '2025-2026' },
      })),
    };
    const rosterQuery = query([enrollment]);
    const StudentEnrollmentModel = { find: vi.fn(() => rosterQuery) };
    const controller = createStudentsController({ TeacherModel, ClassGroupModel, StudentEnrollmentModel });
    const res = response();

    await controller.getRoster({
      auth: { schoolId, userId: 'teacher-user', role: 'teacher' },
      params: { id: classGroupId },
    }, res);

    expect(rosterQuery.populate).toHaveBeenCalledWith('studentId', 'admissionNumber name gender');
    expect(res.body.data.items[0]).toEqual({
      studentId,
      admissionNumber: 'STU-1',
      name: 'Student One',
      gender: 'female',
      class: 'Class 5',
      section: null,
      enrollmentStatus: 'active',
    });
    expect(res.body.data.items[0]).not.toHaveProperty('guardianPhone');
    expect(res.body.data.items[0]).not.toHaveProperty('address');
    expect(res.body.data.items[0]).not.toHaveProperty('dateOfBirth');
  });
});
