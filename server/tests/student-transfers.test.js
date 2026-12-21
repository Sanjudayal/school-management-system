import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/utils/AppError.js';
import { createStudentsController } from '../src/modules/students/students.controller.js';

function readQuery(value, session) {
  return {
    session(valueSession) {
      if (valueSession !== session) throw new Error('Read did not use transaction session');
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

function createFixtures({ failInsert = false, sameClass = false, retryOnSave = false } = {}) {
  const state = { aborted: false };
  const session = {
    withTransaction: vi.fn(async (callback) => {
      try {
        return await callback(session);
      } catch (error) {
        if (retryOnSave && error.errorLabels?.includes('TransientTransactionError')) {
          return callback(session);
        }
        state.aborted = true;
        throw error;
      }
    }),
    endSession: vi.fn(async () => {}),
  };
  const student = { _id: '507f1f77bcf86cd799439011', isActive: true, schoolId: 'trusted-school' };
  const current = {
    _id: '507f1f77bcf86cd799439012',
    classGroupId: '507f1f77bcf86cd799439013',
    academicYearId: '507f1f77bcf86cd799439014',
    status: 'active',
    save: vi.fn(async () => {
      if (retryOnSave && current.save.mock.calls.length === 1) {
        const error = new Error('transaction write conflict');
        error.errorLabels = ['TransientTransactionError'];
        throw error;
      }
    }),
  };
  const retriedCurrent = {
    ...current,
    _id: '507f1f77bcf86cd799439099',
    classGroupId: '507f1f77bcf86cd799439098',
    status: 'active',
    save: vi.fn(async () => {}),
  };
  let enrollmentReads = 0;
  const destination = {
    _id: sameClass ? current.classGroupId : '507f1f77bcf86cd799439015',
    academicYearId: current.academicYearId,
  };
  const school = { activeAcademicYearId: current.academicYearId };
  const StudentModel = {
    findOneAndUpdate: vi.fn((_filter, _update, options) => {
      expect(options.session).toBe(session);
      return readQuery(student, session);
    }),
  };
  const StudentEnrollmentModel = {
    findOne: vi.fn(() => {
      enrollmentReads += 1;
      return readQuery(retryOnSave && enrollmentReads > 1 ? retriedCurrent : current, session);
    }),
    create: vi.fn(async ([value], options) => {
      expect(options.session).toBe(session);
      if (failInsert) throw new Error('insert failed');
      return [{ ...value, _id: '507f1f77bcf86cd799439016' }];
    }),
  };
  const ClassGroupModel = {
    findOne: vi.fn(() => readQuery(destination, session)),
  };
  const SchoolModel = {
    findOneAndUpdate: vi.fn((_filter, _update, options) => {
      expect(options.session).toBe(session);
      return readQuery(school, session);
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
    auth: { schoolId: 'trusted-school', userId: 'admin-user', role: 'admin' },
    body: {
      studentId: student._id,
      expectedCurrentEnrollmentId: current._id,
      destinationClassGroupId: destination._id,
    },
  };
  const res = {
    json: vi.fn(function setJson(body) { this.body = body; return this; }),
  };
  return { controller, req, res, session, state, current, retriedCurrent, StudentEnrollmentModel };
}

describe('Student transfer transaction lifecycle', () => {
  it('closes the previous enrollment and creates the destination enrollment', async () => {
    const fixtures = createFixtures();
    const previousClassGroupId = fixtures.current.classGroupId;
    await fixtures.controller.transfer(fixtures.req, fixtures.res);
    expect(fixtures.current.status).toBe('transferred');
    expect(fixtures.current.closureReason).toBe('class_transfer');
    expect(fixtures.current.classGroupId).toBe(previousClassGroupId);
    expect(fixtures.current.save).toHaveBeenCalledOnce();
    expect(fixtures.res.body.success).toBe(true);
    expect(fixtures.session.endSession).toHaveBeenCalledOnce();
  });

  it('rolls back the transfer when the new enrollment insert fails', async () => {
    const fixtures = createFixtures({ failInsert: true });
    await expect(fixtures.controller.transfer(fixtures.req, fixtures.res)).rejects.toThrow('insert failed');
    expect(fixtures.state.aborted).toBe(true);
    expect(fixtures.session.endSession).toHaveBeenCalledOnce();
  });

  it('rejects a transfer to the same class without writing', async () => {
    const fixtures = createFixtures({ sameClass: true });
    await expect(fixtures.controller.transfer(fixtures.req, fixtures.res)).rejects.toBeInstanceOf(AppError);
    expect(fixtures.current.save).not.toHaveBeenCalled();
  });

  it('rejects a stale expected enrollment without closing the current one', async () => {
    const fixtures = createFixtures();
    fixtures.req.body.expectedCurrentEnrollmentId = '507f1f77bcf86cd799439099';
    await expect(fixtures.controller.transfer(fixtures.req, fixtures.res)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(fixtures.current.save).not.toHaveBeenCalled();
    expect(fixtures.StudentEnrollmentModel.create).not.toHaveBeenCalled();
  });

  it('keeps the submitted expected enrollment fixed when a transaction callback retries', async () => {
    const fixtures = createFixtures({ retryOnSave: true });

    await expect(fixtures.controller.transfer(fixtures.req, fixtures.res)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(fixtures.session.withTransaction).toHaveBeenCalledOnce();
    expect(fixtures.StudentEnrollmentModel.findOne).toHaveBeenCalledTimes(2);
    expect(fixtures.retriedCurrent.save).not.toHaveBeenCalled();
    expect(fixtures.StudentEnrollmentModel.create).not.toHaveBeenCalled();
    expect(fixtures.session.endSession).toHaveBeenCalledOnce();
  });
});
