import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import session from 'express-session';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

const tempDirectories = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetModules();
  await Promise.all(
    tempDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true }))
  );
});

async function createFrontendFixture() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'sms-production-'));
  tempDirectories.push(directory);
  await mkdir(path.join(directory, 'assets'));
  await writeFile(path.join(directory, 'index.html'), '<html><body>SPA fixture</body></html>');
  await writeFile(path.join(directory, 'assets', 'app.js'), 'console.log("fixture")');
  return directory;
}

describe('Production frontend serving', () => {
  it('serves static assets and SPA routes while keeping unknown APIs as JSON 404s', async () => {
    const frontendDistDir = await createFrontendFixture();
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('MONGODB_URI', 'mongodb://localhost:27017/school_management_test');
    vi.stubEnv('SESSION_SECRET', 'a-production-only-session-secret-with-adequate-length');
    vi.stubEnv('TRUST_PROXY_HOPS', '1');

    const { createApp } = await import('../src/app.js');
    const app = createApp({
      sessionStore: new session.MemoryStore(),
      frontendDistDir,
      checkReadiness: async () => ({ ready: true, database: 'connected' }),
    });

    const assetResponse = await request(app).get('/assets/app.js');
    expect(assetResponse.status).toBe(200);
    expect(assetResponse.text).toContain('fixture');

    const spaResponse = await request(app).get('/admin/students');
    expect(spaResponse.status).toBe(200);
    expect(spaResponse.text).toContain('SPA fixture');

    const apiResponse = await request(app).get('/api/unknown/deployment-route');
    expect(apiResponse.status).toBe(404);
    expect(apiResponse.headers['content-type']).toMatch(/json/);
    expect(apiResponse.body).toMatchObject({ success: false });
    expect(apiResponse.text).not.toContain('SPA fixture');

    const missingAssetResponse = await request(app).get('/assets/missing.js');
    expect(missingAssetResponse.status).toBe(404);
    expect(missingAssetResponse.headers['content-type']).toMatch(/json/);
  });
});
