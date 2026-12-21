import { Router } from 'express';
import {
  createAuthenticate,
  authorizeRoles,
  enforcePasswordChange,
  requireSchoolContext,
} from '../auth/auth.middleware.js';
import { createStudentsController } from './students.controller.js';

export function createStudentsRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const protectedRoute = [authenticate, requireSchoolContext, enforcePasswordChange];
  const adminOnly = [...protectedRoute, authorizeRoles('admin')];
  const controller = createStudentsController();

  router.get('/', ...adminOnly, controller.list);
  router.post('/', ...adminOnly, controller.create);
  router.get('/:id', ...adminOnly, controller.get);
  router.put('/:id', ...adminOnly, controller.update);
  router.patch('/:id/status', ...adminOnly, controller.updateStatus);

  return router;
}

export function createEnrollmentsRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const protectedRoute = [authenticate, requireSchoolContext, enforcePasswordChange];
  const adminOnly = [...protectedRoute, authorizeRoles('admin')];
  const controller = createStudentsController();

  router.get('/', ...protectedRoute, controller.listEnrollments);
  router.post('/', ...adminOnly, controller.createEnrollment);
  router.patch('/:id/status', ...adminOnly, controller.updateEnrollmentStatus);
  router.post('/transfer', ...adminOnly, controller.transfer);

  return router;
}

