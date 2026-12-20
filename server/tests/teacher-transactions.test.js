import { describe, expect, it, vi } from 'vitest';
import { createTeacherController } from '../src/modules/teachers/teacher.controller.js';

function createTransactionFixtures({ failTeacherCreate = false } = {}) {
  const state = { activeReads: 0, maximumActiveReads: 0, aborted: false };
  const session = {
    withTransaction: vi.fn(async (callback) => {
      try {
        return await callback(session);
      } catch (error) {
        state.aborted = true;
        throw error;
      }
    }),
    endSession: vi.fn(async () => {}),
  };

  function readQuery(value) {
    let attachedSession;
    return {
      session(valueSession) {
        attachedSession = valueSession;
        return this;
      },
      then(resolve, reject) {
        const operation = (async () => {
          if (attachedSession !== session) throw new Error('Read did not use transaction session');
          state.activeReads += 1;
          state.maximumActiveReads = Math.max(state.maximumActiveReads, state.activeReads);
          try {
            if (state.activeReads > 1) {
              throw new Error('Concurrent operation used the same transaction session');
            }
            await new Promise((resolveDelay) => setTimeout(resolveDelay, 5));
            return value;
          } finally {
            state.activeReads -= 1;
          }
        })();
        return operation.then(resolve, reject);
      },
    };
  }

  let userCounter = 0;
  let teacherCounter = 0;
  const UserModel = {
    findOne: vi.fn(() => readQuery(null)),
    create: vi.fn(async ([value], options) => {
      expect(options.session).toBe(session);
      userCounter += 1;
      return [{ ...value, _id: `user-${userCounter}` }];
    }),
  };
  const TeacherModel = {
    findOne: vi.fn(() => readQuery(null)),
    create: vi.fn(async ([value], options) => {
      expect(options.session).toBe(session);
      if (failTeacherCreate) throw new Error('teacher insert failed');
      teacherCounter += 1;
      return [{ ...value, _id: `teacher-${teacherCounter}` }];
    }),
  };
  const response = {
    status: vi.fn(function setStatus(code) {
      this.statusCode = code;
      return this;
    }),
    json: vi.fn(function setJson(body) {
      this.body = body;
      return this;
    }),
  };
  const controller = createTeacherController({
    UserModel,
    TeacherModel,
    startSession: async () => session,
    hash: async () => 'bcrypt-hash',
  });
  const req = {
    auth: { schoolId: 'trusted-school', userId: 'admin-user', role: 'admin' },
    body: {
      name: 'Test Teacher',
      email: 'teacher@example.test',
      employeeId: 'EMP-01',
      qualification: 'B.Ed.',
      phone: '9876543210',
      joiningDate: '2025-04-01',
      temporaryPassword: 'temporary-password',
      confirmTemporaryPassword: 'temporary-password',
    },
  };

  return { controller, req, response, session, state, UserModel, TeacherModel };
}

describe('Teacher creation transaction lifecycle', () => {
  it('runs uniqueness reads sequentially on its transaction session', async () => {
    const fixtures = createTransactionFixtures();

    await fixtures.controller.create(fixtures.req, fixtures.response);

    expect(fixtures.state.maximumActiveReads).toBe(1);
    expect(fixtures.UserModel.findOne).toHaveBeenCalledOnce();
    expect(fixtures.TeacherModel.findOne).toHaveBeenCalledOnce();
    expect(fixtures.response.status).toHaveBeenCalledWith(201);
    expect(fixtures.response.body.data.teacher.userId.name).toBe('Test Teacher');
    expect(fixtures.session.withTransaction).toHaveBeenCalledOnce();
    expect(fixtures.session.endSession).toHaveBeenCalledOnce();
  });

  it('propagates a profile insert failure and always ends the session for transaction rollback', async () => {
    const fixtures = createTransactionFixtures({ failTeacherCreate: true });

    await expect(fixtures.controller.create(fixtures.req, fixtures.response)).rejects.toThrow(
      'teacher insert failed'
    );

    expect(fixtures.state.aborted).toBe(true);
    expect(fixtures.response.status).not.toHaveBeenCalled();
    expect(fixtures.session.endSession).toHaveBeenCalledOnce();
  });
});
