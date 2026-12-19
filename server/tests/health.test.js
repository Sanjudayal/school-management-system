import request from 'supertest';
import session from 'express-session';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';

const app = createApp({ sessionStore: new session.MemoryStore() });

describe('API Foundation & Readiness', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  describe('GET /api/health', () => {
    it('returns 200 with standard success payload and security headers', async () => {
      const response = await request(app).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(response.body).toMatchObject({
        success: true,
        message: 'Server is healthy',
        data: {
          status: 'ok',
        },
      });
      expect(typeof response.body.data.timestamp).toBe('string');
    });

    it('omits internal environment metadata when NODE_ENV is production', async () => {
      vi.resetModules();
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('MONGODB_URI', 'mongodb://localhost:27017/school_management_test');
      vi.stubEnv('SESSION_SECRET', 'a-production-only-session-secret-with-adequate-length');

      const { createApp: createProdApp } = await import('../src/app.js');
      const prodApp = createProdApp({
        checkReadiness: async () => ({ ready: true, database: 'connected' }),
        sessionStore: new session.MemoryStore(),
      });

      const response = await request(prodApp).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body.data).not.toHaveProperty('environment');
      expect(response.body.data).toMatchObject({ status: 'ok' });
      expect(typeof response.body.data.timestamp).toBe('string');
    });
  });

  describe('GET /api/ready', () => {
    it('returns 200 when database readiness check succeeds', async () => {
      const testApp = createApp({
        checkReadiness: async () => ({ ready: true, database: 'connected' }),
      });

      const response = await request(testApp).get('/api/ready');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        message: 'Server is ready',
        data: {
          status: 'ready',
          database: 'connected',
        },
      });
      expect(typeof response.body.data.timestamp).toBe('string');
    });

    it('returns 503 when database readiness check reports unavailable', async () => {
      const testApp = createApp({
        checkReadiness: async () => ({ ready: false, database: 'unavailable' }),
      });

      const response = await request(testApp).get('/api/ready');

      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({
        success: false,
        message: 'Database is unavailable',
        data: {
          status: 'not_ready',
          database: 'unavailable',
        },
      });
    });

    it('returns sanitized 503 when readiness check throws unexpectedly', async () => {
      const testApp = createApp({
        checkReadiness: async () => {
          throw new Error('mongodb+srv://secretUser:secretPass@cluster.mongodb.net/db failed');
        },
      });

      const response = await request(testApp).get('/api/ready');

      expect(response.status).toBe(503);
      expect(response.body.message).toBe('Database is unavailable');
      expect(JSON.stringify(response.body)).not.toContain('secretPass');
      expect(JSON.stringify(response.body)).not.toContain('mongodb+srv');
    });
  });

  describe('404 and malformed JSON handling', () => {
    it('returns 404 JSON for unknown routes', async () => {
      const response = await request(app).get('/api/non-existent');

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        success: false,
        message: 'Route not found: GET /api/non-existent',
      });
    });

    it('returns 400 JSON for malformed JSON payloads', async () => {
      const response = await request(app)
        .post('/api/health')
        .set('Content-Type', 'application/json')
        .send('{"invalidJson": ');

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        success: false,
        message: 'Invalid JSON payload',
      });
    });
  });
});
