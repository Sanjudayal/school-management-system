import { env } from '../config/env.js';

function safeDiagnostic(error) {
  const diagnostic = {};
  if (typeof error?.name === 'string') diagnostic.name = error.name;
  if (typeof error?.code === 'number' || /^[A-Za-z0-9_.-]{1,80}$/.test(error?.code || '')) {
    diagnostic.code = error.code;
  }
  if (typeof error?.codeName === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(error.codeName)) {
    diagnostic.codeName = error.codeName;
  }
  if (Array.isArray(error?.errorLabels)) {
    diagnostic.errorLabels = error.errorLabels.filter(
      (label) => typeof label === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(label)
    );
  }
  return diagnostic;
}

/**
 * Centralized Express error-handling middleware returning a consistent JSON structure.
 */
export function errorHandler(err, _req, res, _next) {
  if (err?.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A record with the same unique value already exists',
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid resource ID',
    });
  }

  if (err?.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: 'Request validation failed',
    });
  }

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
    console.error('API request failed', safeDiagnostic(err));
  }

  const message = err.isOperational
    ? err.message
    : isServerError
      ? 'A server error occurred. Please try again.'
      : err.message || 'Request failed';

  return res.status(statusCode).json({
    success: false,
    message,
  });
}
