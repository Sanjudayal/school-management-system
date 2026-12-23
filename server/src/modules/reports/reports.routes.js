import { Router } from 'express';
import {
  authorizeRoles,
  createAuthenticate,
  enforcePasswordChange,
  requireSchoolContext,
} from '../auth/auth.middleware.js';
import { createReportsController } from './reports.controller.js';

export function createReportsRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const protectedRoute = [authenticate, requireSchoolContext, enforcePasswordChange];
  const controller = createReportsController();

  router.get('/attendance', ...protectedRoute, authorizeRoles('admin', 'teacher'), controller.attendance);
  router.get('/fees', ...protectedRoute, authorizeRoles('admin'), controller.fees);
  return router;
}
