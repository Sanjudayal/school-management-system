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
