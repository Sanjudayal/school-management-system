import { checkDatabaseReadiness } from '../../config/database.js';
import { env } from '../../config/env.js';

/**
 * Responds with minimal service health metadata without leaking internal details in production.
 */
export function getHealthStatus(_req, res) {
  const data = {
    status: 'ok',
    timestamp: new Date().toISOString(),
  };

  if (env.NODE_ENV !== 'production') {
    data.environment = env.NODE_ENV;
  }

  res.status(200).json({
    success: true,
    message: 'Server is healthy',
    data,
  });
}

/**
 * Creates a readiness handler using an injected database readiness check.
 */
export function createReadinessHandler(checkReadiness = checkDatabaseReadiness) {
  return async function getReadinessStatus(_req, res) {
    const timestamp = new Date().toISOString();

    try {
      const result = await checkReadiness();

      if (result?.ready) {
        return res.status(200).json({
          success: true,
          message: 'Server is ready',
          data: {
            status: 'ready',
            database: result.database || 'connected',
            timestamp,
          },
        });
      }
    } catch {
      // Fall through to sanitized 503 response without exposing database internals.
    }

    return res.status(503).json({
      success: false,
      message: 'Database is unavailable',
      data: {
        status: 'not_ready',
        database: 'unavailable',
        timestamp,
      },
    });
  };
}
