import { env } from '../config/env.js';

/**
 * Centralized Express error-handling middleware returning a consistent JSON structure.
 */
export function errorHandler(err, _req, res, _next) {
  // Handle malformed JSON request bodies produced by express.json()
  if (err instanceof SyntaxError && (err.status === 400 || err.type === 'entity.parse.failed')) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload',
    });
  }

  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({
      success: false,
      message: 'Request payload is too large',
    });
  }

  const statusCode = err.isOperational && err.statusCode ? err.statusCode : 500;
  const isServerError = statusCode >= 500;

  if (isServerError && env.NODE_ENV !== 'test') {
    console.error(err);
  }

  const message =
    isServerError && env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message || 'Internal server error';

  return res.status(statusCode).json({
    success: false,
    message,
  });
}
