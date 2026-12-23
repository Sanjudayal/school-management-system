import { Router } from 'express';
import {
  authorizeRoles,
  createAuthenticate,
  enforcePasswordChange,
  requireSchoolContext,
} from '../auth/auth.middleware.js';
import { createDashboardController } from './dashboard.controller.js';

export function createDashboardRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const protectedRoute = [authenticate, requireSchoolContext, enforcePasswordChange];
  const controller = createDashboardController();

  router.get('/admin', ...protectedRoute, authorizeRoles('admin'), controller.admin);
  router.get('/teacher', ...protectedRoute, authorizeRoles('teacher'), controller.teacher);
  return router;
}
