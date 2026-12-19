import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { School } from '../schools/school.model.js';
import { User } from '../users/user.model.js';
import {
  createAuthenticate,
  requireSchoolContext,
} from './auth.middleware.js';
import { createAuthController } from './auth.controller.js';

export function createAuthRouter({ UserModel = User, SchoolModel = School } = {}) {
  const router = Router();
  const controller = createAuthController({ UserModel, SchoolModel });
  const authenticate = createAuthenticate({ UserModel, SchoolModel });

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const csrfTokenLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many token requests; try again later' },
  });
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many login attempts; try again later' },
  });

  router.get('/csrf-token', csrfTokenLimiter, controller.issueCsrfToken);
  router.post('/login', loginLimiter, controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', authenticate, requireSchoolContext, controller.currentUser);
  router.patch(
    '/password',
    authenticate,
    requireSchoolContext,
    controller.changePassword
  );

  return router;
}
