import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDatabaseReadiness } from './config/database.js';
import { env } from './config/env.js';
import { School } from './modules/schools/school.model.js';
import { User } from './modules/users/user.model.js';
import { createSessionMiddleware } from './config/session.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { createApiRouter } from './routes/index.js';
import { AppError } from './utils/AppError.js';

const DEFAULT_CLIENT_DIST_DIR = fileURLToPath(
  new URL('../../client/dist/', import.meta.url)
);

/**
 * Creates and configures the Express application instance without binding a network port.
 */
export function createApp({
  checkReadiness = checkDatabaseReadiness,
  sessionStore,
  UserModel = User,
  SchoolModel = School,
  frontendDistDir = DEFAULT_CLIENT_DIST_DIR,
} = {}) {
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY_HOPS > 0) {
    app.set('trust proxy', env.TRUST_PROXY_HOPS);
  }
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    })
  );
  app.use('/api/auth', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '10kb' }));
  app.use(
    createSessionMiddleware({
      store: sessionStore,
    })
  );
  app.use('/api', csrfProtection);

  app.use('/api', createApiRouter({ checkReadiness, UserModel, SchoolModel }));
  app.use('/api', notFoundHandler);

  if (env.NODE_ENV === 'production') {
    app.use(
      express.static(frontendDistDir, {
        fallthrough: true,
        index: false,
      })
    );

    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
        return;
      }

      if (
        req.path === '/api' ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/assets/') ||
        path.extname(req.path)
      ) {
        next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
        return;
      }

      res.sendFile(path.join(frontendDistDir, 'index.html'), (error) => {
        if (error) {
          next(error);
        }
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
