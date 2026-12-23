import { Router } from 'express';
import {
  authorizeRoles,
  createAuthenticate,
  enforcePasswordChange,
  requireSchoolContext,
} from '../auth/auth.middleware.js';
import { createSchoolController } from './school.controller.js';

export function createSchoolRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const protectedRoute = [authenticate, requireSchoolContext, enforcePasswordChange];
  const adminOnly = [...protectedRoute, authorizeRoles('admin')];
  const controller = createSchoolController();

  router.get('/', ...adminOnly, controller.get);
  router.patch('/', ...adminOnly, controller.update);
  return router;
}
