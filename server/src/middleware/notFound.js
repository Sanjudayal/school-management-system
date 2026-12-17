import { AppError } from '../utils/AppError.js';

/**
 * Forwards unmatched routes to the centralized error handler as a 404 error.
 */
export function notFoundHandler(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}
