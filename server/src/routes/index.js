import { Router } from 'express';
import { createReadinessHandler } from '../modules/health/health.controller.js';
import healthRoutes from '../modules/health/health.routes.js';

/**
 * Creates the root /api router, accepting optional dependencies for isolated testing.
 */
export function createApiRouter({ checkReadiness } = {}) {
  const router = Router();

  router.use('/health', healthRoutes);
  router.get('/ready', createReadinessHandler(checkReadiness));

  return router;
}

export default createApiRouter();
