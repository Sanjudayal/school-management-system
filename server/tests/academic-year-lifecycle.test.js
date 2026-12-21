import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/AppError.js';
import { createAcademicsController } from '../src/modules/academics/academics.controller.js';

const schoolId = '507f1f77bcf86cd799439011';
const outgoingYearId = '507f1f77bcf86cd799439012';
const targetYearId = '507f1f77bcf86cd799439013';

function query(value) {
  const result = {
    session: vi.fn(() => result),
    select: vi.fn(() => result),
    lean: vi.fn(() => result),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
  return result;
}

function fixtures({ activeAcademicYearId = outgoingYearId, activeEnrollments = [] } = {}) {
  const session = {
    withTransaction: vi.fn(async (callback) => callback(session)),
    endSession: vi.fn(async () => {}),
  };
  const school = { _id: schoolId, activeAcademicYearId };
  const target = {
    _id: targetYearId,
    startDate: new Date('2026-04-01'),
    endDate: new Date('2027-03-31'),
    name: '2026-2027',
  };
  const SchoolModel = {
    findOneAndUpdate: vi.fn((_filter, update, options) => {
      expect(update).toEqual({ $inc: { enrollmentLifecycleVersion: 1 } });
      expect(options.session).toBe(session);
      return Promise.resolve(school);
    }),
    updateOne: vi.fn(async (_filter, update, options) => {
      expect(options.session).toBe(session);
      Object.assign(school, update.$set);
    }),
  };
  const AcademicYearModel = {
    findOne: vi.fn(() => query(target)),
    updateMany: vi.fn(async (_filter, _update, options) => expect(options.session).toBe(session)),
    updateOne: vi.fn(async (_filter, _update, options) => expect(options.session).toBe(session)),
  };
  const StudentEnrollmentModel = {
    find: vi.fn(() => query(activeEnrollments)),
  };
  const ClassGroupModel = {
    findOne: vi.fn((_filter) => query({
      academicYearId: outgoingYearId,
    })),
  };
  const controller = createAcademicsController({
    AcademicYearModel,
    ClassGroupModel,
    SchoolModel,
    StudentEnrollmentModel,
    startSession: async () => session,
  });
  const req = {
    auth: { schoolId, userId: 'admin-user', role: 'admin' },
    params: { id: targetYearId },
  };
  const res = {
    json: vi.fn(function setJson(body) { this.body = body; return this; }),
  };
  return { controller, req, res, session, school, SchoolModel, AcademicYearModel, ClassGroupModel };
}

describe('Academic-year enrollment transition guard', () => {
  it('blocks activation while outgoing-year active enrollments remain', async () => {
    const setup = fixtures({
      activeEnrollments: [{
        _id: 'enrollment-1',
        academicYearId: outgoingYearId,
        classGroupId: 'class-1',
      }],
    });

    await expect(setup.controller.activateAcademicYear(setup.req, setup.res)).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringContaining('Close them explicitly first'),
    });
    expect(setup.SchoolModel.findOneAndUpdate).toHaveBeenCalledOnce();
    expect(setup.AcademicYearModel.updateMany).not.toHaveBeenCalled();
    expect(setup.session.endSession).toHaveBeenCalledOnce();
  });

  it('uses the School lifecycle write before activation updates and allows an empty outgoing year', async () => {
    const setup = fixtures({ activeEnrollments: [] });

    await setup.controller.activateAcademicYear(setup.req, setup.res);

    expect(setup.SchoolModel.findOneAndUpdate).toHaveBeenCalledBefore(setup.AcademicYearModel.updateMany);
    expect(setup.AcademicYearModel.updateMany).toHaveBeenCalledOnce();
    expect(setup.AcademicYearModel.updateOne).toHaveBeenCalledOnce();
    expect(String(setup.school.activeAcademicYearId)).toBe(targetYearId);
    expect(setup.res.body.data.activeAcademicYearId).toBe(targetYearId);
    expect(setup.session.endSession).toHaveBeenCalledOnce();
  });

  it('keeps activation idempotent for the already-active academic year', async () => {
    const setup = fixtures({
      activeAcademicYearId: targetYearId,
      activeEnrollments: [{
        _id: 'enrollment-1',
        academicYearId: targetYearId,
        classGroupId: 'class-1',
      }],
    });
    setup.ClassGroupModel.findOne.mockImplementation(() => query({ academicYearId: targetYearId }));

    await setup.controller.activateAcademicYear(setup.req, setup.res);

    expect(setup.res.body.data.activeAcademicYearId).toBe(targetYearId);
    expect(setup.AcademicYearModel.updateMany).toHaveBeenCalledOnce();
    expect(setup.session.endSession).toHaveBeenCalledOnce();
  });
});

describe('Historical class-group identity', () => {
  it('refuses to rename a class group after enrollments reference it', async () => {
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const item = {
      _id: '507f1f77bcf86cd799439098',
      schoolId,
      academicYearId: outgoingYearId,
      gradeName: 'Class 5',
      gradeNameNormalized: 'class 5',
      section: 'A',
      sectionNormalized: 'a',
      save: vi.fn(),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn(() => Promise.resolve({ activeAcademicYearId: outgoingYearId })),
    };
    const ClassGroupModel = { findOne: vi.fn(() => query(item)) };
    const StudentEnrollmentModel = {
      findOne: vi.fn(() => query({ _id: 'existing-enrollment' })),
    };
    const controller = createAcademicsController({
      SchoolModel,
      ClassGroupModel,
      StudentEnrollmentModel,
      startSession: async () => session,
    });

    await expect(controller.updateClassGroup({
      auth: { schoolId, userId: 'admin-user', role: 'admin' },
      params: { id: item._id },
      body: { gradeName: 'Class 6' },
    }, { json: vi.fn() })).rejects.toMatchObject({ statusCode: 409 });
    expect(item.save).not.toHaveBeenCalled();
    expect(SchoolModel.findOneAndUpdate).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it('does not accept an academicYearId change through the class-group update API', async () => {
    const startSession = vi.fn();
    const controller = createAcademicsController({ startSession });

    await expect(controller.updateClassGroup({
      auth: { schoolId, userId: 'admin-user', role: 'admin' },
      params: { id: '507f1f77bcf86cd799439099' },
      body: { academicYearId: targetYearId },
    }, { json: vi.fn() })).rejects.toMatchObject({ statusCode: 400 });
    expect(startSession).not.toHaveBeenCalled();
  });

  it('updates an unreferenced class group using the shared transaction session', async () => {
    const session = {
      withTransaction: vi.fn(async (callback) => callback(session)),
      endSession: vi.fn(async () => {}),
    };
    const item = {
      _id: '507f1f77bcf86cd799439098',
      schoolId,
      academicYearId: outgoingYearId,
      gradeName: 'Class 5',
      gradeNameNormalized: 'class 5',
      section: 'A',
      sectionNormalized: 'a',
      save: vi.fn(async () => {}),
    };
    const conflictQuery = query([]);
    const ClassGroupModel = {
      findOne: vi.fn(() => query(item)),
      find: vi.fn(() => conflictQuery),
    };
    const SchoolModel = {
      findOneAndUpdate: vi.fn(() => Promise.resolve({ activeAcademicYearId: outgoingYearId })),
    };
    const StudentEnrollmentModel = { findOne: vi.fn(() => query(null)) };
    const response = { json: vi.fn() };
    const controller = createAcademicsController({
      SchoolModel,
      ClassGroupModel,
      StudentEnrollmentModel,
      startSession: async () => session,
    });

    await controller.updateClassGroup({
      auth: { schoolId, userId: 'admin-user', role: 'admin' },
      params: { id: item._id },
      body: { gradeName: 'Class 6' },
    }, response);

    expect(conflictQuery.session).toHaveBeenCalledWith(session);
    expect(item.save).toHaveBeenCalledWith({ session });
    expect(item.gradeName).toBe('Class 6');
    expect(session.endSession).toHaveBeenCalledOnce();
  });
});
