import { describe, expect, it, vi } from 'vitest';
import {
  assertBootstrapTarget,
  createInitialRecords,
  formatBootstrapDiagnostic,
  getDatabaseName,
} from '../scripts/bootstrap.js';

function createBootstrapFixtures({ existingSchool = false, failUserCreation = false } = {}) {
  const state = {
    school: existingSchool ? { _id: 'existing-school' } : null,
    academicYear: null,
    user: null,
    marker: null,
  };

  const session = {
    withTransaction: vi.fn(async (callback) => {
      const snapshot = { ...state };
      try {
        return await callback(session);
      } catch (error) {
        Object.assign(state, snapshot);
        throw error;
      }
    }),
    endSession: vi.fn(),
  };

  const database = {
    listCollections: vi.fn(() => ({ hasNext: async () => false })),
    createCollection: vi.fn(),
    collection: vi.fn(() => ({
      insertOne: vi.fn(async (document) => {
        if (state.marker) {
          const error = new Error('duplicate key');
          error.code = 11000;
          throw error;
        }
        state.marker = document;
      }),
    })),
  };

  const connection = {
    db: database,
    startSession: vi.fn(async () => session),
  };

  const createModel = (key, id) => ({
    init: vi.fn(),
    exists: vi.fn(() => ({ session: async () => state[key] })),
    create: vi.fn(async ([document]) => {
      if (key === 'user' && failUserCreation) {
        throw new Error('insert failed');
      }
      state[key] = { ...document, _id: id };
      return [state[key]];
    }),
  });

  const School = createModel('school', 'school-id');
  School.updateOne = vi.fn(async () => {
    state.school.activeAcademicYearId = state.academicYear._id;
    return { matchedCount: 1 };
  });
  const AcademicYear = createModel('academicYear', 'academic-year-id');
  const User = createModel('user', 'user-id');

  return {
    connection,
    models: { School, AcademicYear, User },
    session,
    state,
  };
}

const initialInput = {
  school: { name: 'Example School' },
  academicYear: { name: '2025-2026' },
  administrator: {
    name: 'Administrator',
    email: 'admin@example.com',
    password: 'a secure password',
  },
};

describe('Manual initial bootstrap', () => {
  it('derives only the database name and requires development plus an exact confirmation', () => {
    expect(
      getDatabaseName('mongodb+srv://user:secret@cluster.example.net/school_dev?retryWrites=true')
    ).toBe('school_dev');
    expect(() =>
      assertBootstrapTarget({
        nodeEnv: 'production',
        databaseName: 'school_dev',
        confirmation: 'school_dev',
      })
    ).toThrow(/NODE_ENV=development/);
    expect(() =>
      assertBootstrapTarget({
        nodeEnv: 'development',
        databaseName: 'school_dev',
        confirmation: 'school_prod',
      })
    ).toThrow(/confirmation did not match/);
  });

  it('creates all three records and their active-year reference in one transaction', async () => {
    const fixtures = createBootstrapFixtures();

    await createInitialRecords({
      ...fixtures,
      ...initialInput,
      hash: async (password) => `hashed:${password}`,
    });

    expect(fixtures.session.withTransaction).toHaveBeenCalledOnce();
    expect(fixtures.session.withTransaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
      })
    );
    expect(fixtures.state.school.activeAcademicYearId).toBe('academic-year-id');
    expect(fixtures.state.academicYear.schoolId).toBe('school-id');
    expect(fixtures.state.academicYear.isActive).toBe(true);
    expect(fixtures.state.user).toMatchObject({
      schoolId: 'school-id',
      role: 'admin',
      isActive: true,
      mustChangePassword: false,
      passwordHash: 'hashed:a secure password',
    });
    expect(fixtures.state.marker).toBeTruthy();
    expect(fixtures.session.endSession).toHaveBeenCalledOnce();
  });

  it('refuses a repeated initialization using the transactional singleton marker', async () => {
    const fixtures = createBootstrapFixtures();
    const input = {
      ...fixtures,
      ...initialInput,
      hash: async () => 'hashed-password',
    };

    await createInitialRecords(input);
    let caughtError;
    try {
      await createInitialRecords(input);
    } catch (error) {
      caughtError = error;
    }

    expect(formatBootstrapDiagnostic(caughtError)).toContain(
      'bootstrap initialization marker insert [category=duplicate_initialization; type=Error; code=11000'
    );
    expect(fixtures.models.School.create).toHaveBeenCalledOnce();
    expect(fixtures.models.User.create).toHaveBeenCalledOnce();
  });

  it('refuses pre-existing data and rolls back the singleton marker', async () => {
    const fixtures = createBootstrapFixtures({ existingSchool: true });

    let caughtError;
    try {
      await createInitialRecords({
        ...fixtures,
        ...initialInput,
        hash: async () => 'hashed-password',
      });
    } catch (error) {
      caughtError = error;
    }

    expect(formatBootstrapDiagnostic(caughtError)).toContain(
      'existing-record guard [category=duplicate_initialization]'
    );
    expect(fixtures.state.marker).toBeNull();
    expect(fixtures.models.School.create).not.toHaveBeenCalled();
  });

  it('rolls back the school, academic year, and marker if administrator creation fails', async () => {
    const fixtures = createBootstrapFixtures({ failUserCreation: true });

    let caughtError;
    try {
      await createInitialRecords({
        ...fixtures,
        ...initialInput,
        hash: async () => 'hashed-password',
      });
    } catch (error) {
      caughtError = error;
    }

    expect(formatBootstrapDiagnostic(caughtError)).toContain(
      'Admin User document creation [category=database_operation; type=Error]'
    );
    expect(formatBootstrapDiagnostic(caughtError)).not.toContain('insert failed');
    expect(fixtures.state).toEqual({
      school: null,
      academicYear: null,
      user: null,
      marker: null,
    });
    expect(fixtures.session.endSession).toHaveBeenCalledOnce();
  });

  it('identifies model/index permission failures without exposing the database error text', async () => {
    const fixtures = createBootstrapFixtures();
    const failure = new Error(
      'not authorized on db to execute createCollection; ' +
        'uri=mongodb+srv://admin:secret@cluster.example.net/db; ' +
        'email=private@example.com; phone: "555-0101"; documents: [{"name":"School Name"}]'
    );
    failure.name = 'MongoServerError';
    failure.code = 13;
    failure.codeName = 'Unauthorized';
    fixtures.models.School.init.mockRejectedValue(failure);

    let caughtError;
    try {
      await createInitialRecords({
        ...fixtures,
        ...initialInput,
        hash: async () => 'hashed-password',
      });
    } catch (error) {
      caughtError = error;
    }

    const diagnostic = formatBootstrapDiagnostic(caughtError);
    expect(diagnostic).toContain(
      'School model/index initialization [category=database_permission; type=MongoServerError; code=13; codeName=Unauthorized;'
    );
    expect(diagnostic).toContain('message=not authorized on db to execute createCollection');
    expect(diagnostic).not.toContain('secret');
    expect(diagnostic).not.toContain('private@example.com');
    expect(diagnostic).not.toContain('555-0101');
    expect(diagnostic).not.toContain('School Name');
    expect(diagnostic).not.toContain('mongodb+srv');
  });

  it('reports validation field names but omits their sensitive error messages', () => {
    const failure = new Error('invalid private@example.com with secret password');
    failure.name = 'ValidationError';
    failure.errors = {
      email: { message: 'invalid private@example.com' },
      passwordHash: { message: 'hash value is secret' },
    };

    const diagnostic = formatBootstrapDiagnostic(failure, 'Admin User document creation');

    expect(diagnostic).toContain('category=validation');
    expect(diagnostic).toContain('fields=email,passwordHash');
    expect(diagnostic).not.toContain('private@example.com');
    expect(diagnostic).not.toContain('secret');
  });

  it('classifies transaction compatibility errors without printing server messages', () => {
    const failure = new Error(
      'Transaction numbers are only allowed on a replica set; private connection data'
    );
    failure.name = 'MongoServerError';
    failure.code = 20;
    failure.codeName = 'IllegalOperation';

    const diagnostic = formatBootstrapDiagnostic(failure, 'MongoDB transaction');

    expect(diagnostic).toContain(
      'category=transaction_compatibility; type=MongoServerError; code=20; codeName=IllegalOperation'
    );
    expect(diagnostic).not.toContain('private connection data');
  });

  it('distinguishes a uniqueness conflict from repeated initialization', () => {
    const failure = new Error('duplicate key; value=private@example.com');
    failure.name = 'MongoServerError';
    failure.code = 11000;
    failure.keyPattern = { schoolId: 1, email: 1 };
    failure.keyValue = { email: 'private@example.com' };

    const diagnostic = formatBootstrapDiagnostic(failure, 'Admin User document creation');

    expect(diagnostic).toContain('category=duplicate_key');
    expect(diagnostic).toContain('fields=email,schoolId');
    expect(diagnostic).not.toContain('private@example.com');
  });
});
