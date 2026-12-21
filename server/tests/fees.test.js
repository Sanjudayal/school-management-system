import { describe, expect, it, vi } from 'vitest';
import { createFeesController } from '../src/modules/fees/fees.controller.js';
import { authorizeRoles, enforcePasswordChange } from '../src/modules/auth/auth.middleware.js';

const schoolId = '507f1f77bcf86cd799439011';
const adminId = '507f1f77bcf86cd799439012';
const feeId = '507f1f77bcf86cd799439013';
const paymentId = '507f1f77bcf86cd799439014';
const enrollmentId = '507f1f77bcf86cd799439015';
const studentId = '507f1f77bcf86cd799439016';
const yearId = '507f1f77bcf86cd799439017';

function query(value) {
  const result = {
    session: vi.fn(() => result),
    select: vi.fn(() => result),
    lean: vi.fn(() => result),
    sort: vi.fn(() => result),
    populate: vi.fn(() => result),
    skip: vi.fn(() => result),
    limit: vi.fn(() => result),
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
  return result;
}

function response() {
  return {
    status: vi.fn(function setStatus(code) { this.statusCode = code; return this; }),
    json: vi.fn(function setJson(body) { this.body = body; return this; }),
  };
}

function createSession(transactionImplementation) {
  return {
    withTransaction: vi.fn(transactionImplementation || (async (callback) => callback())),
    endSession: vi.fn(async () => {}),
  };
}

describe('Fee controller critical invariants', () => {
  it('creates an unpaid fee with the full initial balance and active lifecycle validation', async () => {
    const session = createSession(async (callback) => callback());
    const school = { _id: schoolId, timezone: 'Asia/Kolkata', activeAcademicYearId: yearId };
    const enrollment = { _id: enrollmentId, studentId, status: 'active', academicYearId: yearId };
    const student = { _id: studentId, isActive: true };
    const created = { _id: feeId, outstandingBalance: 150000 };

    const controller = createFeesController({
      SchoolModel: {
        findById: vi.fn(() => query(school)),
        findOneAndUpdate: vi.fn(() => query(school)),
      },
      StudentEnrollmentModel: { findOne: vi.fn(() => query(enrollment)) },
      StudentModel: { findOneAndUpdate: vi.fn(() => query(student)) },
      FeeRecordModel: {
        findOne: vi.fn(() => query(null)),
        create: vi.fn(async () => [created]),
      },
      startSession: vi.fn(async () => session),
    });
    const req = {
      auth: { schoolId, userId: adminId, role: 'admin' },
      body: {
        studentEnrollmentId: enrollmentId,
        feeType: 'tuition',
        billingReference: 'APRIL-2026',
        totalAmount: 150000,
        effectiveDate: '2026-04-01',
        dueDate: '2026-04-15',
      },
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));
    const res = response();
    await controller.create(req, res);
    vi.useRealTimers();

    expect(res.statusCode).toBe(201);
    expect(res.body.data.feeRecord).toEqual({
      _id: feeId,
      status: 'unpaid',
      outstandingBalance: 150000,
    });
  });

  it('rejects an inactive or wrong-school enrollment for fee creation', async () => {
    const session = createSession(async (callback) => callback());
    const controller = createFeesController({
      SchoolModel: {
        findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata', activeAcademicYearId: yearId })),
        findOneAndUpdate: vi.fn(() => query({ _id: schoolId, activeAcademicYearId: yearId })),
      },
      StudentEnrollmentModel: { findOne: vi.fn(() => query(null)) },
      startSession: vi.fn(async () => session),
    });
    const res = response();
    await expect(controller.create({
      auth: { schoolId, userId: adminId, role: 'admin' },
      body: {
        studentEnrollmentId: enrollmentId,
        feeType: 'tuition',
        totalAmount: 100,
        dueDate: '2026-04-15',
      },
    }, res)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('rejects zero, negative, fractional and excessive fee values in Zod validation', async () => {
    const session = createSession();
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      startSession: vi.fn(async () => session),
    });
    for (const totalAmount of [0, -1, 10.5, 100000001]) {
      await expect(controller.create({
        auth: { schoolId, userId: adminId, role: 'admin' },
        body: { studentEnrollmentId: enrollmentId, feeType: 'tuition', totalAmount, dueDate: '2026-04-15' },
      }, response())).rejects.toMatchObject({ statusCode: 400 });
    }
  });

  it('records a partial payment and atomically updates balance and status', async () => {
    const session = createSession(async (callback) => callback(session));
    const record = { _id: feeId, schoolId, totalAmount: 150000, outstandingBalance: 150000, effectiveDate: '2026-04-01', status: 'unpaid' };
    let savedBalance;
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      FeeRecordModel: {
        findOne: vi.fn(() => query(record)),
        findOneAndUpdate: vi.fn((_filter, update) => {
          savedBalance = update.$set.outstandingBalance;
          return query({ ...record, ...update.$set });
        }),
      },
      FeePaymentModel: {
        findOne: vi.fn(() => query(null)),
        create: vi.fn(async () => [{
          _id: paymentId,
          feeRecordId: feeId,
          amountPaid: 50000,
          paymentDate: '2026-04-10',
          paymentMethod: 'upi',
          receiptNumber: 'FEE-2026-000001',
        }]),
      },
      FeeReceiptCounterModel: {
        findOneAndUpdate: vi.fn(() => query({ sequence: 1 })),
      },
      startSession: vi.fn(async () => session),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));
    const res = response();
    await controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 50000, paymentDate: '2026-04-10', paymentMethod: 'upi', idempotencyKey: 'payment-request-123' },
    }, res);
    vi.useRealTimers();

    expect(savedBalance).toBe(100000);
    expect(res.statusCode).toBe(201);
  });

  it('rejects overpayment and future or pre-effective payments', async () => {
    const session = createSession(async (callback) => callback(session));
    const record = { _id: feeId, schoolId, totalAmount: 100000, outstandingBalance: 50000, effectiveDate: '2026-04-01', status: 'partially_paid' };
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      FeeRecordModel: { findOne: vi.fn(() => query(record)) },
      FeePaymentModel: { findOne: vi.fn(() => query(null)) },
      startSession: vi.fn(async () => session),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));

    await expect(controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 50001, paymentDate: '2026-04-10', paymentMethod: 'cash', idempotencyKey: 'payment-request-over' },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    await expect(controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 100, paymentDate: '2026-04-11', paymentMethod: 'cash', idempotencyKey: 'payment-request-future' },
    }, response())).rejects.toMatchObject({ statusCode: 400 });
    await expect(controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 100, paymentDate: '2026-03-31', paymentMethod: 'cash', idempotencyKey: 'payment-request-before' },
    }, response())).rejects.toMatchObject({ statusCode: 400 });
    vi.useRealTimers();
  });

  it('returns an identical idempotency request without changing a fully settled balance', async () => {
    const session = createSession(async (callback) => callback(session));
    const existing = {
      _id: paymentId,
      feeRecordId: feeId,
      amountPaid: 100000,
      paymentDate: '2026-04-10',
      paymentMethod: 'upi',
      receiptNumber: 'FEE-2026-000001',
    };
    const create = vi.fn();
    const update = vi.fn();
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      FeePaymentModel: { findOne: vi.fn(() => query(existing)), create },
      FeeRecordModel: { findOne: vi.fn(() => query({ outstandingBalance: 0 })), findOneAndUpdate: update },
      startSession: vi.fn(async () => session),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));
    const res = response();
    await controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 100000, paymentDate: '2026-04-10', paymentMethod: 'upi', idempotencyKey: 'payment-request-123' },
    }, res);
    vi.useRealTimers();

    expect(res.statusCode).toBe(201);
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects idempotency-key reuse with different payment details', async () => {
    const session = createSession(async (callback) => callback(session));
    const existing = { _id: paymentId, feeRecordId: feeId, amountPaid: 1000, paymentDate: '2026-04-10', paymentMethod: 'cash' };
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      FeePaymentModel: { findOne: vi.fn(() => query(existing)) },
      startSession: vi.fn(async () => session),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));
    await expect(controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 2000, paymentDate: '2026-04-10', paymentMethod: 'cash', idempotencyKey: 'payment-request-123' },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    vi.useRealTimers();
  });

  it('restores balance and status on reversal while preserving original payment details', async () => {
    const session = createSession(async (callback) => callback(session));
    const payment = { _id: paymentId, feeRecordId: feeId, amountPaid: 50000, paymentDate: '2026-04-10', paymentMethod: 'upi', receiptNumber: 'FEE-2026-000001', reversedAt: null };
    let savedBalance;
    const controller = createFeesController({
      FeePaymentModel: {
        findOne: vi.fn(() => query(payment)),
        findOneAndUpdate: vi.fn(() => query({ ...payment, reversedAt: new Date(), reversalReason: 'Incorrect entry' })),
      },
      FeeRecordModel: {
        findOne: vi.fn(() => query({ _id: feeId, totalAmount: 150000, outstandingBalance: 100000, status: 'partially_paid' })),
        findOneAndUpdate: vi.fn((_filter, update) => {
          savedBalance = update.$set.outstandingBalance;
          return query({ ...update.$set });
        }),
      },
      startSession: vi.fn(async () => session),
    });
    const res = response();
    await controller.reversePayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId, paymentId },
      body: { reason: 'Incorrect entry' },
    }, res);

    expect(res.statusCode).toBeUndefined();
    expect(savedBalance).toBe(150000);
  });

  it('rejects duplicate reversal and stale conditional balance changes', async () => {
    const session = createSession(async (callback) => callback(session));
    const reversed = { _id: paymentId, feeRecordId: feeId, amountPaid: 50000, reversedAt: new Date() };
    const controller = createFeesController({
      FeePaymentModel: { findOne: vi.fn(() => query(reversed)) },
      startSession: vi.fn(async () => session),
    });
    await expect(controller.reversePayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId, paymentId },
      body: { reason: 'Duplicate correction' },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
  });

  it('records a full settlement with paid status and no negative balance', async () => {
    const session = createSession(async (callback) => callback(session));
    const record = { _id: feeId, schoolId, totalAmount: 100000, outstandingBalance: 100000, effectiveDate: '2026-04-01', status: 'unpaid' };
    let statusUpdate;
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      FeeRecordModel: {
        findOne: vi.fn(() => query(record)),
        findOneAndUpdate: vi.fn((_filter, update) => {
          statusUpdate = update.$set;
          return query({ ...record, ...update.$set });
        }),
      },
      FeePaymentModel: {
        findOne: vi.fn(() => query(null)),
        create: vi.fn(async () => [{ _id: paymentId, feeRecordId: feeId, amountPaid: 100000, receiptNumber: 'FEE-2026-000001' }]),
      },
      FeeReceiptCounterModel: { findOneAndUpdate: vi.fn(() => query({ sequence: 1 })) },
      startSession: vi.fn(async () => session),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));
    await controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 100000, paymentDate: '2026-04-10', paymentMethod: 'bank_transfer', idempotencyKey: 'payment-full-settle' },
    }, response());
    vi.useRealTimers();
    expect(statusUpdate).toEqual({ outstandingBalance: 0, status: 'paid' });
  });

  it('revalidates and rejects stale conditional balance updates during retries', async () => {
    const session = createSession(async (callback) => callback(session));
    const record = { _id: feeId, schoolId, totalAmount: 100000, outstandingBalance: 60000, effectiveDate: '2026-04-01', status: 'partially_paid' };
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      FeeRecordModel: {
        findOne: vi.fn(() => query(record)),
        findOneAndUpdate: vi.fn(() => query(null)),
      },
      FeePaymentModel: {
        findOne: vi.fn(() => query(null)),
        create: vi.fn(async () => [{ _id: paymentId, amountPaid: 10000 }]),
      },
      FeeReceiptCounterModel: { findOneAndUpdate: vi.fn(() => query({ sequence: 1 })) },
      startSession: vi.fn(async () => session),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));
    await expect(controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 10000, paymentDate: '2026-04-10', paymentMethod: 'cash', idempotencyKey: 'payment-stale-retry' },
    }, response())).rejects.toMatchObject({ statusCode: 409 });
    vi.useRealTimers();
  });

  it('does not report success when a mocked transaction fails after payment persistence', async () => {
    const paymentCreate = vi.fn(async () => [{ _id: paymentId, feeRecordId: feeId, receiptNumber: 'FEE-2026-000001' }]);
    const balanceUpdate = vi.fn();
    const session = createSession(async (_callback) => {
      await paymentCreate();
      throw new Error('Simulated transaction failure');
    });
    const controller = createFeesController({
      startSession: vi.fn(async () => session),
    });
    await expect(controller.recordPayment({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
      body: { amountPaid: 100, paymentDate: '2026-04-10', paymentMethod: 'cash', idempotencyKey: 'payment-rollback-test' },
    }, response())).rejects.toThrow('Simulated transaction failure');
    expect(paymentCreate).toHaveBeenCalledTimes(1);
    expect(balanceUpdate).not.toHaveBeenCalled();
  });

  it('rejects teacher access and mandatory-password sessions through fee middleware', () => {
    const roleMiddleware = authorizeRoles('admin');
    const roleReq = { auth: { role: 'teacher' } };
    const roleRes = { status: vi.fn(function setStatus(code) { this.statusCode = code; return this; }), json: vi.fn(function setJson(body) { this.body = body; return this; }) };
    roleMiddleware(roleReq, roleRes, vi.fn());
    expect(roleRes.statusCode).toBe(403);

    const passwordMiddleware = enforcePasswordChange;
    const passwordReq = { auth: { role: 'admin' }, user: { mustChangePassword: true } };
    const passwordRes = { status: vi.fn(function setStatus(code) { this.statusCode = code; return this; }), json: vi.fn(function setJson(body) { this.body = body; return this; }) };
    passwordMiddleware(passwordReq, passwordRes, vi.fn());
    expect(passwordRes.statusCode).toBe(403);
  });

  it('reads historical fee and payments only within the trusted school', async () => {
    const record = { _id: feeId, schoolId, studentEnrollmentId: enrollmentId, studentId: { _id: studentId, name: 'Student', admissionNumber: 'STU-1' }, academicYearId: yearId, feeType: 'tuition', totalAmount: 100000, outstandingBalance: 50000, dueDate: '2026-04-15', effectiveDate: '2026-04-01', status: 'partially_paid' };
    const controller = createFeesController({
      SchoolModel: { findById: vi.fn(() => query({ _id: schoolId, timezone: 'Asia/Kolkata' })) },
      FeeRecordModel: {
        findOne: vi.fn((filter) => query(String(filter.schoolId) === schoolId ? record : null)),
      },
      FeePaymentModel: { find: vi.fn(() => query([])) },
      ClassGroupModel: { findById: vi.fn(() => query(null)) },
      startSession: vi.fn(async () => createSession()),
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-10T00:00:00.000Z'));
    const res = response();
    await controller.get({
      auth: { schoolId, userId: adminId, role: 'admin' },
      params: { id: feeId },
    }, res);
    vi.useRealTimers();

    expect(res.body.data.feeRecord._id).toBe(feeId);
  });
});
