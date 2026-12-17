import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { checkDatabaseReadiness } from './config/database.js';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { createApiRouter } from './routes/index.js';

/**
 * Creates and configures the Express application instance without binding a network port.
 */
export function createApp({ checkReadiness = checkDatabaseReadiness } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10kb' }));

  app.use('/api', createApiRouter({ checkReadiness }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
