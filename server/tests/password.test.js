import { describe, expect, it } from 'vitest';
import {
  BCRYPT_WORK_FACTOR,
  MAX_PASSWORD_BYTES,
  hashPassword,
  verifyPassword,
} from '../src/utils/password.js';

describe('Password utilities', () => {
  it('hashes asynchronously and verifies the original password', async () => {
    const password = 'correct horse battery';
    const passwordHash = await hashPassword(password);

    expect(passwordHash).not.toBe(password);
    expect(passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(BCRYPT_WORK_FACTOR).toBe(12);
    await expect(verifyPassword(password, passwordHash)).resolves.toBe(true);
    await expect(verifyPassword('different password', passwordHash)).resolves.toBe(false);
  });

  it("rejects short passwords and UTF-8 input beyond bcrypt's byte limit", async () => {
    await expect(hashPassword('short-pass')).rejects.toThrow(/at least 12 characters/);
    await expect(hashPassword('a'.repeat(MAX_PASSWORD_BYTES + 1))).rejects.toThrow(
      /72 UTF-8 bytes/
    );
    await expect(verifyPassword('é'.repeat(37), '$2b$12$placeholder')).rejects.toThrow(
      /72 UTF-8 bytes/
    );
    await expect(hashPassword('é'.repeat(36))).resolves.toMatch(/^\$2[aby]\$12\$/);
  });
});
