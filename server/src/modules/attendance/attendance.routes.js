import { Router } from 'express';
import {
  authorizeRoles,
  createAuthenticate,
  enforcePasswordChange,
  requireSchoolContext,
} from '../auth/auth.middleware.js';
import { createAttendanceController } from './attendance.controller.js';

export function createAttendanceRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const protectedRoute = [authenticate, requireSchoolContext, enforcePasswordChange];
  const allowedRoles = [...protectedRoute, authorizeRoles('admin', 'teacher')];
  const controller = createAttendanceController();

  router.get('/', ...allowedRoles, controller.listRegister);
  router.get('/history', ...allowedRoles, controller.history);
  router.post('/bulk', ...allowedRoles, controller.submitBulk);
  router.put('/:id', ...allowedRoles, controller.correct);

  return router;
}
