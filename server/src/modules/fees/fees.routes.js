import { Router } from 'express';
import {
  authorizeRoles,
  createAuthenticate,
  enforcePasswordChange,
  requireSchoolContext,
} from '../auth/auth.middleware.js';
import { createFeesController } from './fees.controller.js';

export function createFeesRouter({ UserModel, SchoolModel } = {}) {
  const router = Router();
  const authenticate = createAuthenticate({ UserModel, SchoolModel });
  const adminOnly = [
    authenticate,
    requireSchoolContext,
    enforcePasswordChange,
    authorizeRoles('admin'),
  ];
  const controller = createFeesController();

  router.get('/', ...adminOnly, controller.list);
  router.post('/', ...adminOnly, controller.create);
  router.get('/eligible-enrollments', ...adminOnly, controller.eligibleEnrollments);
  router.get('/:id', ...adminOnly, controller.get);
  router.get('/:id/payments', ...adminOnly, controller.listPayments);
  router.post('/:id/payments', ...adminOnly, controller.recordPayment);
  router.post('/:id/payments/:paymentId/reverse', ...adminOnly, controller.reversePayment);

  return router;
}
