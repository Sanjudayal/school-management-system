import { Router } from 'express';
import { createAuthenticate, authorizeRoles, enforcePasswordChange, requireSchoolContext } from '../auth/auth.middleware.js';
import { createTeacherController } from './teacher.controller.js';

export function createTeacherRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const adminOnly = [authenticate, requireSchoolContext, authorizeRoles('admin'), enforcePasswordChange];
  const controller = createTeacherController();

  router.use(...adminOnly);
  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:id', controller.get);
  router.put('/:id', controller.update);
  router.patch('/:id/status', controller.updateStatus);
  router.patch('/:id/password', controller.resetPassword);

  return router;
}
