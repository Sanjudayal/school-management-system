import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../src/app.js';

describe('API Foundation', () => {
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
