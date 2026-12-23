import { Router } from 'express';
import { createReadinessHandler } from '../modules/health/health.controller.js';
import healthRoutes from '../modules/health/health.routes.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createTeacherRouter } from '../modules/teachers/teacher.routes.js';
import { createAcademicsRouter } from '../modules/academics/academics.routes.js';
import { createEnrollmentsRouter, createStudentsRouter } from '../modules/students/students.routes.js';
import { createAttendanceRouter } from '../modules/attendance/attendance.routes.js';
import { createFeesRouter } from '../modules/fees/fees.routes.js';
import { createDashboardRouter } from '../modules/dashboard/dashboard.routes.js';
import { createReportsRouter } from '../modules/reports/reports.routes.js';
import { createSchoolRouter } from '../modules/schools/school.routes.js';

/**
 * Creates the root /api router, accepting optional dependencies for isolated testing.
 */
export function createApiRouter({
  checkReadiness,
  UserModel,
  SchoolModel,
} = {}) {
  const router = Router();

  router.use('/health', healthRoutes);
  router.get('/ready', createReadinessHandler(checkReadiness));
  router.use(
    '/auth',
    createAuthRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/teachers',
    createTeacherRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/',
    createAcademicsRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/students',
    createStudentsRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/enrollments',
    createEnrollmentsRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/attendance',
    createAttendanceRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/fee-records',
    createFeesRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/dashboard',
    createDashboardRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/reports',
    createReportsRouter({
      UserModel,
      SchoolModel,
    })
  );
  router.use(
    '/school',
    createSchoolRouter({
      UserModel,
      SchoolModel,
    })
  );

  return router;
}

export default createApiRouter();
