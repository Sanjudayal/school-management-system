import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('Environment configuration validation', () => {
  it('allows missing MONGODB_URI when NODE_ENV is test', () => {
    const config = parseEnv({ NODE_ENV: 'test' });

    expect(config.NODE_ENV).toBe('test');
    expect(config.PORT).toBe(5000);
    expect(config.MONGODB_URI).toBeUndefined();
  });

  it('requires MONGODB_URI when NODE_ENV is development or production', () => {
    expect(() => parseEnv({ NODE_ENV: 'development' })).toThrow(/MONGODB_URI/);
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/MONGODB_URI/);
  });

  it('rejects invalid MONGODB_URI formats without leaking the input value', () => {
    const secretLikeInvalidUri = 'https://user:superSecretPassword@example.com/db';

    let caughtError;
    try {
      parseEnv({
        NODE_ENV: 'development',
        MONGODB_URI: secretLikeInvalidUri,
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect(caughtError.message).toMatch(/MONGODB_URI must begin with mongodb:\/\//);
    expect(caughtError.message).not.toContain('superSecretPassword');
    expect(caughtError.message).not.toContain(secretLikeInvalidUri);
  });

  it('rejects MONGODB_URI missing a database name in the path', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        MONGODB_URI: 'mongodb+srv://user:secret@cluster.example.net/?retryWrites=true',
      })
    ).toThrow(/target database name/);
  });

  it('accepts valid mongodb+srv URI with a database name', () => {
    const config = parseEnv({
      NODE_ENV: 'development',
      PORT: '5000',
      CLIENT_ORIGIN: 'http://localhost:5173',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/school_management_dev?retryWrites=true',
      SESSION_SECRET: 'a-development-only-session-secret-with-adequate-length',
    });

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(5000);
    expect(config.MONGODB_URI).toContain('school_management_dev');
    expect(config.SESSION_TTL_HOURS).toBe(8);
    expect(config.TRUST_PROXY_HOPS).toBe(0);
  });

  it('accepts an explicitly named production demonstration database', () => {
    const config = parseEnv({
      NODE_ENV: 'production',
      CLIENT_ORIGIN: 'https://sms-demo.example.com',
      MONGODB_URI:
        'mongodb+srv://demoUser:demoPassword@cluster.example.net/school_management_demo?retryWrites=true&w=majority',
      SESSION_SECRET: 'a-production-only-session-secret-with-adequate-length',
      TRUST_PROXY_HOPS: '1',
    });

    expect(config.NODE_ENV).toBe('production');
    expect(config.MONGODB_URI).toContain('/school_management_demo');
    expect(config.TRUST_PROXY_HOPS).toBe(1);
  });

  it('requires a strong session secret outside tests and permits isolated test configuration', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        MONGODB_URI: 'mongodb://localhost:27017/school_management_dev',
      })
    ).toThrow(/SESSION_SECRET/);

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb://localhost:27017/school_management_dev',
        SESSION_SECRET: 'short',
      })
    ).toThrow(/32 UTF-8 bytes/);

    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        MONGODB_URI: 'mongodb://localhost:27017/school_management_dev',
        SESSION_SECRET: 'a'.repeat(48),
      })
    ).toThrow(/character variety/);

    expect(parseEnv({ NODE_ENV: 'test' }).SESSION_SECRET).toBeUndefined();
  });

  it('validates session lifetime and explicit proxy hop settings', () => {
    const config = parseEnv({
      NODE_ENV: 'development',
      MONGODB_URI: 'mongodb://localhost:27017/school_management_dev',
      SESSION_SECRET: 'a-development-only-session-secret-with-adequate-length',
      SESSION_TTL_HOURS: '12',
      TRUST_PROXY_HOPS: '1',
    });

    expect(config.SESSION_TTL_HOURS).toBe(12);
    expect(config.TRUST_PROXY_HOPS).toBe(1);
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        MONGODB_URI: 'mongodb://localhost:27017/school_management_dev',
        SESSION_SECRET: 'a-development-only-session-secret-with-adequate-length',
        SESSION_TTL_HOURS: '0',
      })
    ).toThrow(/SESSION_TTL_HOURS/);
  });
});
