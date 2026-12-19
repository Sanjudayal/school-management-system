import express from 'express';
import bcrypt from 'bcrypt';
import session from 'express-session';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  authorizeRoles,
  enforcePasswordChange,
  requireSchoolContext,
} from '../src/modules/auth/auth.middleware.js';

const SCHOOL_ID = 'school-1';
const ADMIN_ID = 'user-admin';
const TEACHER_ID = 'user-teacher';
const INITIAL_PASSWORD = 'Correct-Horse-Battery-1';
const CHANGED_PASSWORD = 'Another-Correct-Battery-2';
let passwordHash;

class FakeQuery {
  constructor(resolve) {
    this.resolve = resolve;
  }

  select() {
    return this;
  }

  limit() {
    return this;
  }

  lean() {
    return this;
  }

  exec() {
    return Promise.resolve().then(this.resolve);
  }

  then(resolve, reject) {
    return this.exec().then(resolve, reject);
  }
}

function createModels({ schoolIds = [SCHOOL_ID], forcePasswordChange = false } = {}) {
  const schools = schoolIds.map((_id) => ({ _id }));
  const users = [
    {
      _id: ADMIN_ID,
      schoolId: SCHOOL_ID,
      name: 'Test Administrator',
      email: 'admin@example.test',
      passwordHash,
      role: 'admin',
      isActive: true,
      mustChangePassword: forcePasswordChange,
      authVersion: 0,
    },
    {
      _id: TEACHER_ID,
      schoolId: SCHOOL_ID,
      name: 'Test Teacher',
      email: 'teacher@example.test',
      passwordHash,
      role: 'teacher',
      isActive: true,
      mustChangePassword: false,
      authVersion: 0,
    },
  ];

  const UserModel = {
    findOne(filter) {
      return new FakeQuery(() =>
        users.find(
          (user) =>
            user.schoolId === String(filter.schoolId) &&
            user.email === filter.email
        ) || null
      );
    },
    findById(id) {
      return new FakeQuery(() => users.find((user) => user._id === String(id)) || null);
    },
    async updateOne(filter, update) {
      const user = users.find((candidate) => candidate._id === filter._id);
      if (!user) {
        return { matchedCount: 0 };
      }

      const versionMatches = filter.$or
        ? filter.$or.some((condition) =>
            condition.authVersion?.$exists === false
              ? user.authVersion === undefined
              : user.authVersion === condition.authVersion
          )
        : user.authVersion === filter.authVersion;
      if (!versionMatches) {
        return { matchedCount: 0 };
      }

      Object.assign(user, update.$set);
      return { matchedCount: 1 };
    },
  };

  const SchoolModel = {
    find() {
      return new FakeQuery(() => schools.slice(0, 2));
    },
  };

  return { UserModel, SchoolModel, users };
}

function createTestApp(options) {
  const models = createModels(options);
  return {
    ...models,
    app: createApp({
      UserModel: models.UserModel,
      SchoolModel: models.SchoolModel,
      sessionStore: new session.MemoryStore(),
    }),
  };
}

async function getCsrfToken(agent) {
  const response = await agent.get('/api/auth/csrf-token');
  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toBe('no-store');
  return response.body.data.csrfToken;
}

async function login(agent, { email = 'admin@example.test', password = INITIAL_PASSWORD } = {}) {
  const csrfToken = await getCsrfToken(agent);
  return agent
    .post('/api/auth/login')
    .set('X-CSRF-Token', csrfToken)
    .send({ email, password });
}

function cookieValue(response) {
  const cookie = response.headers['set-cookie']?.find((value) =>
    value.startsWith('school.sid=')
  );
  return cookie?.split(';', 1)[0];
}

beforeAll(async () => {
  passwordHash = await bcrypt.hash(INITIAL_PASSWORD, 4);
});

describe('Authentication endpoints and session lifecycle', () => {
  it('authenticates with normalized email, regenerates the session, rotates CSRF, and excludes hashes', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    const originalToken = await getCsrfToken(agent);
    const originalCookie = cookieValue(
      await agent.get('/api/auth/csrf-token')
    );

    const response = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', originalToken)
      .send({ email: '  ADMIN@Example.Test ', password: INITIAL_PASSWORD });

    expect(response.status).toBe(200);
    expect(cookieValue(response)).not.toBe(originalCookie);
    expect(response.body.data).toMatchObject({
      user: {
        _id: ADMIN_ID,
        email: 'admin@example.test',
        role: 'admin',
        schoolId: SCHOOL_ID,
        mustChangePassword: false,
      },
    });
    expect(response.body.data.csrfToken).not.toBe(originalToken);
    expect(JSON.stringify(response.body)).not.toContain(passwordHash);
    expect(response.headers['cache-control']).toBe('no-store');

    const currentUser = await agent.get('/api/auth/me');
    expect(currentUser.status).toBe(200);
    expect(currentUser.body.data.user).not.toHaveProperty('passwordHash');
    expect(currentUser.body.data.user).not.toHaveProperty('authVersion');
  });

  it('returns the same generic response for unknown users and incorrect passwords', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    const wrongPassword = await login(agent, { password: 'Not-The-Password-1' });
    const unknownUser = await login(agent, { email: 'missing@example.test' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.body.message).toBe('Invalid email or password');
    expect(unknownUser.body.message).toBe(wrongPassword.body.message);
  });

  it('rejects missing and invalid CSRF tokens, and accepts a valid token', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);

    const missing = await agent
      .post('/api/auth/login')
      .send({ email: 'admin@example.test', password: INITIAL_PASSWORD });
    expect(missing.status).toBe(403);
    expect(missing.headers['cache-control']).toBe('no-store');

    const token = await getCsrfToken(agent);
    const invalid = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', `${token}invalid`)
      .send({ email: 'admin@example.test', password: INITIAL_PASSWORD });
    expect(invalid.status).toBe(403);
    expect(invalid.body).toEqual({ success: false, message: 'Invalid CSRF token' });

    const valid = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', token)
      .send({ email: 'admin@example.test', password: INITIAL_PASSWORD });
    expect(valid.status).toBe(200);
  });

  it('rejects extra login fields and does not trust client-supplied identity context', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    const token = await getCsrfToken(agent);

    const response = await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', token)
      .send({
        email: 'admin@example.test',
        password: INITIAL_PASSWORD,
        schoolId: 'attacker-school',
        role: 'admin',
      });

    expect(response.status).toBe(400);
    expect(await agent.get('/api/auth/me').then((result) => result.status)).toBe(401);
  });

  it('rejects ambiguous school configuration instead of choosing one', async () => {
    const { app } = createTestApp({ schoolIds: [SCHOOL_ID, 'school-2'] });
    const response = await login(request.agent(app));

    expect(response.status).toBe(503);
    expect(response.body.message).toContain('exactly one school');
  });

  it('rejects inactive accounts with the generic login response', async () => {
    const { app, users } = createTestApp();
    users[0].isActive = false;

    const response = await login(request.agent(app));

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid email or password');
  });

  it('rejects a session when its account is deactivated after login', async () => {
    const { app, users } = createTestApp();
    const agent = request.agent(app);
    await login(agent);

    users[0].isActive = false;
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('returns 401 when unauthenticated and destroys the session on logout', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    expect((await agent.get('/api/auth/me')).status).toBe(401);

    const signedIn = await login(agent);
    const logout = await agent
      .post('/api/auth/logout')
      .set('X-CSRF-Token', signedIn.body.data.csrfToken);

    expect(logout.status).toBe(200);
    expect(logout.headers['set-cookie'][0]).toContain('school.sid=;');
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('limits repeated login attempts', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    const token = await getCsrfToken(agent);
    const statuses = [];

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await agent
        .post('/api/auth/login')
        .set('X-CSRF-Token', token)
        .send({ email: 'admin@example.test', password: 'incorrect-password' });
      statuses.push(response.status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it('changes the password, clears forced-change status, and rejects all stale sessions', async () => {
    const { app, users } = createTestApp({ forcePasswordChange: true });
    const firstAgent = request.agent(app);
    const secondAgent = request.agent(app);
    const firstLogin = await login(firstAgent);
    await login(secondAgent);

    expect((await firstAgent.get('/api/auth/me')).body.data.user.mustChangePassword).toBe(true);

    const response = await firstAgent
      .patch('/api/auth/password')
      .set('X-CSRF-Token', firstLogin.body.data.csrfToken)
      .send({
        currentPassword: INITIAL_PASSWORD,
        newPassword: CHANGED_PASSWORD,
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toBeNull();
    expect(users[0].mustChangePassword).toBe(false);
    expect(users[0].authVersion).toBe(1);
    expect((await firstAgent.get('/api/auth/me')).status).toBe(401);
    expect((await secondAgent.get('/api/auth/me')).status).toBe(401);

    const newSession = request.agent(app);
    const newLogin = await login(newSession, { password: CHANGED_PASSWORD });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.data.user.mustChangePassword).toBe(false);
  });

  it('updates legacy users without a persisted authentication version', async () => {
    const { app, users } = createTestApp();
    delete users[0].authVersion;
    const agent = request.agent(app);
    const signedIn = await login(agent);

    const response = await agent
      .patch('/api/auth/password')
      .set('X-CSRF-Token', signedIn.body.data.csrfToken)
      .send({
        currentPassword: INITIAL_PASSWORD,
        newPassword: CHANGED_PASSWORD,
      });

    expect(response.status).toBe(200);
    expect(users[0].authVersion).toBe(1);
  });
});

describe('Authorization middleware', () => {
  function middlewareApp(auth, user, middleware) {
    const app = express();
    app.get('/protected', (req, _res, next) => {
      req.auth = auth;
      req.user = user;
      next();
    }, middleware, (_req, res) => res.sendStatus(204));
    return app;
  }

  it('distinguishes unauthenticated requests from insufficient role permissions', async () => {
    const app = express();
    app.get('/admin', authorizeRoles('admin'), (_req, res) => res.sendStatus(204));

    expect((await request(app).get('/admin')).status).toBe(401);

    const teacherApp = middlewareApp(
      { userId: TEACHER_ID, schoolId: SCHOOL_ID, role: 'teacher' },
      { mustChangePassword: false },
      authorizeRoles('admin')
    );
    expect((await request(teacherApp).get('/protected')).status).toBe(403);

    const adminApp = middlewareApp(
      { userId: ADMIN_ID, schoolId: SCHOOL_ID, role: 'admin' },
      { mustChangePassword: false },
      authorizeRoles('admin')
    );
    expect((await request(adminApp).get('/protected')).status).toBe(204);
  });

  it('requires trusted school context and blocks ordinary resources until password change', async () => {
    const noContextApp = express();
    noContextApp.get('/protected', requireSchoolContext, (_req, res) => res.sendStatus(204));
    expect((await request(noContextApp).get('/protected')).status).toBe(401);

    const forcedChangeApp = middlewareApp(
      { userId: TEACHER_ID, schoolId: SCHOOL_ID, role: 'teacher' },
      { mustChangePassword: true },
      enforcePasswordChange
    );
    const blocked = await request(forcedChangeApp).get('/protected');
    expect(blocked.status).toBe(403);
    expect(blocked.body.message).toBe('Password change required');
  });

  it('rejects a wrong current password and password-policy violations', async () => {
    const { app } = createTestApp();
    const agent = request.agent(app);
    const signedIn = await login(agent);

    const wrongCurrent = await agent
      .patch('/api/auth/password')
      .set('X-CSRF-Token', signedIn.body.data.csrfToken)
      .send({ currentPassword: 'wrong-current-password', newPassword: CHANGED_PASSWORD });
    expect(wrongCurrent.status).toBe(400);

    const shortPassword = await agent
      .patch('/api/auth/password')
      .set('X-CSRF-Token', signedIn.body.data.csrfToken)
      .send({ currentPassword: INITIAL_PASSWORD, newPassword: 'short' });
    expect(shortPassword.status).toBe(400);
  });
});

describe('CSRF middleware', () => {
  it('uses the configured same-site session cookie and explicitly trusted proxy hops in production', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('MONGODB_URI', 'mongodb://localhost:27017/school_management_test');
    vi.stubEnv('SESSION_SECRET', 'a-production-only-session-secret-with-adequate-length');
    vi.stubEnv('TRUST_PROXY_HOPS', '1');

    try {
      const { createApp: createProductionApp } = await import('../src/app.js');
      const productionApp = createProductionApp({ sessionStore: new session.MemoryStore() });
      expect(productionApp.get('trust proxy')).toBe(1);

      const response = await request(productionApp)
        .get('/api/auth/csrf-token')
        .set('X-Forwarded-Proto', 'https');
      expect(response.status).toBe(200);
      expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
      expect(response.headers['set-cookie'][0]).toContain('Secure');
      expect(response.headers['set-cookie'][0]).toContain('SameSite=Lax');
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
