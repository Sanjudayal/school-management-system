import MongoStore from 'connect-mongo';
import session from 'express-session';
import mongoose from 'mongoose';
import { env } from './env.js';

export const SESSION_COOKIE_NAME = 'school.sid';

export function createSessionMiddleware({ store, secret = env.SESSION_SECRET } = {}) {
  const resolvedSecret =
    secret || (env.NODE_ENV === 'test' ? 'isolated-test-session-secret-only' : undefined);

  if (!resolvedSecret) {
    throw new Error('SESSION_SECRET is required to configure server-side sessions');
  }
  if (!store && env.NODE_ENV !== 'test') {
    throw new Error('A MongoDB session store is required outside isolated tests');
  }

  return session({
    name: SESSION_COOKIE_NAME,
    secret: resolvedSecret,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: env.SESSION_TTL_HOURS * 60 * 60 * 1000,
      path: '/',
    },
  });
}

export function createMongoSessionStore(ttlHours = env.SESSION_TTL_HOURS) {
  if (mongoose.connection.readyState !== 1) {
    throw new Error('MongoDB must be connected before creating the session store');
  }

  return MongoStore.create({
    client: mongoose.connection.getClient(),
    dbName: mongoose.connection.name,
    collectionName: 'sessions',
    ttl: ttlHours * 60 * 60,
    autoRemove: 'native',
  });
}
