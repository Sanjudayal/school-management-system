import { Router } from 'express';
import { createAuthenticate, authorizeRoles, enforcePasswordChange, requireSchoolContext } from '../auth/auth.middleware.js';
import { createAcademicsController } from './academics.controller.js';
import { createStudentsController } from '../students/students.controller.js';

export function createAcademicsRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const protectedRoute = [authenticate, requireSchoolContext, enforcePasswordChange];
  const adminOnly = [...protectedRoute, authorizeRoles('admin')];
  const controller = createAcademicsController();
  const studentsController = createStudentsController();

  router.get('/academic-years', ...adminOnly, controller.listAcademicYears);
  router.post('/academic-years', ...adminOnly, controller.createAcademicYear);
  router.patch('/academic-years/:id/activate', ...adminOnly, controller.activateAcademicYear);

  router.get('/class-groups', ...protectedRoute, controller.listClassGroups);
  router.post('/class-groups', ...adminOnly, controller.createClassGroup);
  router.get('/class-groups/:id', ...protectedRoute, controller.getClassGroup);
  router.get('/class-groups/:id/roster', ...protectedRoute, studentsController.getRoster);
  router.put('/class-groups/:id', ...adminOnly, controller.updateClassGroup);
  router.patch('/class-groups/:id/class-teacher', ...adminOnly, controller.updateClassTeacher);

  return router;
}
