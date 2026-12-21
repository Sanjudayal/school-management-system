import mongoose from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { School } from '../schools/school.model.js';
import { Student } from '../students/student.model.js';
import { StudentEnrollment } from '../students/studentEnrollment.model.js';
import { AcademicYear } from '../academics/academicYear.model.js';
import { ClassGroup } from '../academics/classGroup.model.js';
import { FeeRecord } from './feeRecord.model.js';
import { FeePayment } from './feePayment.model.js';
import { FeeReceiptCounter } from './feeReceiptCounter.model.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID');
const feeTypeSchema = z.enum(['tuition', 'transport', 'examination', 'library', 'other']);
const paymentMethodSchema = z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']);
const paiseSchema = z.number().safe().int().min(1).max(100000000);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');

const createFeeSchema = z.object({
  studentEnrollmentId: objectIdSchema,
  feeType: feeTypeSchema,
  billingReference: z.string().trim().min(1).max(100).optional(),
  totalAmount: paiseSchema,
  effectiveDate: dateSchema.optional(),
  dueDate: dateSchema,
}).strict();

const paymentSchema = z.object({
  amountPaid: paiseSchema,
  paymentDate: dateSchema,
  paymentMethod: paymentMethodSchema,
  idempotencyKey: z.string().trim().min(8).max(100),
}).strict();

const reversalSchema = z.object({
  reason: z.string().trim().min(5).max(300),
}).strict();

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().max(100).optional(),
  academicYearId: objectIdSchema.optional(),
  classGroupId: objectIdSchema.optional(),
  feeType: feeTypeSchema.optional(),
  status: z.enum(['unpaid', 'partially_paid', 'paid']).optional(),
  overdue: z.enum(['true', 'false']).optional(),
}).strict();

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'Invalid request body or query parameters');
  return result.data;
}

function validateCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError(400, 'Date must use YYYY-MM-DD format');
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new AppError(400, 'Invalid calendar date');
  }
  return value;
}

function localToday(timezone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function dateOnlyToNumber(value) {
  return Number(value.replace(/-/g, ''));
}

function deriveStatus(totalAmount, outstandingBalance) {
  if (outstandingBalance === 0) return 'paid';
  if (outstandingBalance < totalAmount) return 'partially_paid';
  return 'unpaid';
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function effectivePaid(totalAmount, outstandingBalance) {
  return totalAmount - outstandingBalance;
}

export function createFeesController({
  FeeRecordModel = FeeRecord,
  FeePaymentModel = FeePayment,
  FeeReceiptCounterModel = FeeReceiptCounter,
  StudentModel = Student,
  StudentEnrollmentModel = StudentEnrollment,
  AcademicYearModel = AcademicYear,
  ClassGroupModel = ClassGroup,
  SchoolModel = School,
  startSession = () => mongoose.startSession(),
} = {}) {
  async function loadSchool(schoolId, session = null) {
    const query = SchoolModel.findById(schoolId);
    if (session) query.session(session);
    const school = await query;
    if (!school) throw new AppError(404, 'School not found');
    return school;
  }

  async function generateReceiptNumber(schoolId, timezone, session) {
    const year = Number(localToday(timezone).slice(0, 4));
    const counter = await FeeReceiptCounterModel.findOneAndUpdate(
      { _id: `${schoolId}:${year}`, year },
      { $set: { year }, $inc: { sequence: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true, session }
    );
    const sequence = Number(counter.sequence);
    return `FEE-${year}-${String(sequence).padStart(6, '0')}`;
  }

  function safeFeeDetail(record, payments, schoolTimezone) {
    const total = record.totalAmount;
    const outstanding = record.outstandingBalance;
    const status = deriveStatus(total, outstanding);
    const overdue = outstanding > 0 && dateOnlyToNumber(record.dueDate) < dateOnlyToNumber(localToday(schoolTimezone));
    return {
      _id: String(record._id),
      schoolId: String(record.schoolId),
      studentEnrollmentId: String(record.studentEnrollmentId),
      studentId: record.studentId ? String(record.studentId._id || record.studentId) : null,
      admissionNumber: record.studentId?.admissionNumber || record.admissionNumber || null,
      studentName: record.studentId?.name || record.studentName || null,
      academicYearId: String(record.academicYearId),
      feeType: record.feeType,
      billingReference: record.billingReference,
      totalAmount: total,
      effectivePaidAmount: effectivePaid(total, outstanding),
      outstandingBalance: outstanding,
      effectiveDate: record.effectiveDate,
      dueDate: record.dueDate,
      status,
      overdue,
      class: record.classGroupId?.gradeName || record.class || null,
      section: record.classGroupId?.section || record.section || null,
      paymentHistory: payments.map((payment) => ({
        _id: String(payment._id),
        amountPaid: payment.amountPaid,
        paymentDate: payment.paymentDate,
        paymentMethod: payment.paymentMethod,
        receiptNumber: payment.receiptNumber,
        recordedBy: String(payment.recordedBy),
        createdAt: payment.createdAt,
        reversed: Boolean(payment.reversedAt),
        reversedAt: payment.reversedAt,
        reversedBy: payment.reversedBy ? String(payment.reversedBy) : null,
        reversalReason: payment.reversalReason,
      })),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  async function getPopulatedFee(id, schoolId) {
    const record = await FeeRecordModel.findOne({ _id: id, schoolId })
      .populate('studentId', 'admissionNumber name')
      .populate('studentEnrollmentId', 'studentId classGroupId academicYearId enrollmentDate status')
      .populate('academicYearId', 'name')
      .lean();
    if (!record) throw new AppError(404, 'Fee record not found');

    let classGroupId = record.studentEnrollmentId?.classGroupId;
    if (classGroupId) {
      const classGroup = await ClassGroupModel.findById(classGroupId).select('gradeName section').lean();
      if (classGroup) record.classGroupId = classGroup;
    }

    const payments = await FeePaymentModel.find({
      schoolId,
      feeRecordId: record._id,
    }).sort({ paymentDate: -1, createdAt: -1 }).lean();
    return { record, payments };
  }

  return {
    async eligibleEnrollments(req, res) {
      const school = await loadSchool(req.auth.schoolId);
      if (!school.activeAcademicYearId) {
        res.json({ success: true, message: 'Eligible enrollments retrieved', data: { items: [] } });
        return;
      }
      const enrollments = await StudentEnrollmentModel.find({
        schoolId: req.auth.schoolId,
        academicYearId: school.activeAcademicYearId,
        status: 'active',
      })
        .populate('studentId', 'admissionNumber name isActive')
        .populate('classGroupId', 'gradeName section')
        .sort({ enrollmentDate: -1, _id: 1 })
        .lean();
      const items = enrollments
        .filter((item) => item.studentId?.isActive)
        .map((item) => ({
          _id: String(item._id),
          studentId: String(item.studentId._id),
          admissionNumber: item.studentId.admissionNumber,
          name: item.studentId.name,
          class: item.classGroupId?.gradeName || null,
          section: item.classGroupId?.section || null,
          academicYearId: String(school.activeAcademicYearId),
        }));
      res.json({ success: true, message: 'Eligible enrollments retrieved', data: { items } });
    },

    async create(req, res) {
      const value = parse(createFeeSchema, req.body);
      validateCalendarDate(value.dueDate);
      const schoolBeforeTransaction = await loadSchool(req.auth.schoolId);
      const effectiveDate = validateCalendarDate(value.effectiveDate || localToday(schoolBeforeTransaction.timezone));
      if (
        dateOnlyToNumber(effectiveDate)
        > dateOnlyToNumber(localToday(schoolBeforeTransaction.timezone))
      ) {
        throw new AppError(400, 'Effective date cannot be in the future');
      }
      const session = await startSession();
      try {
        let created;
        await session.withTransaction(async () => {
          const school = await SchoolModel.findOneAndUpdate(
            { _id: req.auth.schoolId },
            { $inc: { enrollmentLifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!school) throw new AppError(404, 'School not found');
          if (!school.activeAcademicYearId) throw new AppError(409, 'No active academic year is configured');

          const enrollment = await StudentEnrollmentModel.findOne({
            _id: value.studentEnrollmentId,
            schoolId: req.auth.schoolId,
            status: 'active',
            academicYearId: school.activeAcademicYearId,
          }).session(session);
          if (!enrollment) throw new AppError(409, 'Fee creation requires an active enrollment in the active academic year');

          const student = await StudentModel.findOneAndUpdate(
            { _id: enrollment.studentId, schoolId: req.auth.schoolId, isActive: true },
            { $inc: { lifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!student) throw new AppError(409, 'Fee creation requires an active student');

          const duplicateFilter = {
            schoolId: req.auth.schoolId,
            studentEnrollmentId: enrollment._id,
            feeType: value.feeType,
          };
          if (value.billingReference) duplicateFilter.billingReference = value.billingReference;
          const duplicate = await FeeRecordModel.findOne({
            ...duplicateFilter,
            ...(value.billingReference ? {} : { billingReference: null }),
          }).session(session);
          if (duplicate) throw new AppError(409, 'A fee obligation with this fee type and billing reference already exists');

          const [record] = await FeeRecordModel.create([{
            schoolId: req.auth.schoolId,
            studentEnrollmentId: enrollment._id,
            studentId: student._id,
            academicYearId: school.activeAcademicYearId,
            feeType: value.feeType,
            billingReference: value.billingReference || null,
            totalAmount: value.totalAmount,
            outstandingBalance: value.totalAmount,
            effectiveDate,
            dueDate: value.dueDate,
            status: 'unpaid',
            createdBy: req.auth.userId,
          }], { session });
          created = record;
        });
        res.status(201).json({
          success: true,
          message: 'Fee obligation created',
          data: { feeRecord: { _id: String(created._id), status: 'unpaid', outstandingBalance: created.outstandingBalance } },
        });
      } finally {
        await session.endSession();
      }
    },

    async list(req, res) {
      const query = parse(listQuerySchema, req.query);
      const page = query.page || 1;
      const limit = query.limit || 20;
      const filter = { schoolId: req.auth.schoolId };
      if (query.academicYearId) filter.academicYearId = query.academicYearId;
      if (query.feeType) filter.feeType = query.feeType;
      if (query.status) filter.status = query.status;

      if (query.classGroupId) {
        const enrollments = await StudentEnrollmentModel.find({
          schoolId: req.auth.schoolId,
          classGroupId: query.classGroupId,
        }).select('_id').lean();
        filter.studentEnrollmentId = { $in: enrollments.map((item) => item._id) };
      }

      if (query.search) {
        const students = await StudentModel.find({
          schoolId: req.auth.schoolId,
          $or: [
            { admissionNumber: { $regex: escapeRegex(query.search), $options: 'i' } },
            { name: { $regex: escapeRegex(query.search), $options: 'i' } },
          ],
        }).select('_id').lean();
        filter.studentId = { $in: students.map((item) => item._id) };
      }

      const school = await loadSchool(req.auth.schoolId);
      const today = localToday(school.timezone);
      if (query.overdue === 'true') {
        filter.outstandingBalance = { $gt: 0 };
        filter.dueDate = { $lt: today };
      } else if (query.overdue === 'false') {
        filter.$or = [
          { outstandingBalance: 0 },
          { dueDate: { $gte: today } },
        ];
      }

      const [items, total] = await Promise.all([
        FeeRecordModel.find(filter)
          .populate('studentId', 'admissionNumber name')
          .populate('studentEnrollmentId', 'classGroupId')
          .populate('academicYearId', 'name')
          .sort({ dueDate: 1, createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        FeeRecordModel.countDocuments(filter),
      ]);

      const classIds = [...new Set(items.map((item) => String(item.studentEnrollmentId?.classGroupId)).filter((id) => id && id !== 'undefined'))];
      const classes = classIds.length
        ? await ClassGroupModel.find({ _id: { $in: classIds }, schoolId: req.auth.schoolId }).select('gradeName section').lean()
        : [];
      const classById = new Map(classes.map((item) => [String(item._id), item]));

      const feeIds = items.map((item) => item._id);
      const payments = feeIds.length
        ? await FeePaymentModel.find({ schoolId: req.auth.schoolId, feeRecordId: { $in: feeIds } }).lean()
        : [];
      const paymentsByFee = new Map();
      payments.forEach((payment) => {
        const key = String(payment.feeRecordId);
        if (!paymentsByFee.has(key)) paymentsByFee.set(key, []);
        paymentsByFee.get(key).push(payment);
      });

      const responseItems = items.map((item) => {
        const classGroup = classById.get(String(item.studentEnrollmentId?.classGroupId));
        return safeFeeDetail({
          ...item,
          classGroupId: classGroup || null,
          academicYearId: item.academicYearId?._id || item.academicYearId,
        }, paymentsByFee.get(String(item._id)) || [], school.timezone);
      });

      res.json({
        success: true,
        message: 'Fee records retrieved',
        data: {
          items: responseItems,
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
      });
    },

    async get(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid fee record ID');
      const school = await loadSchool(req.auth.schoolId);
      const { record, payments } = await getPopulatedFee(req.params.id, req.auth.schoolId);
      res.json({
        success: true,
        message: 'Fee record retrieved',
        data: { feeRecord: safeFeeDetail(record, payments, school.timezone) },
      });
    },

    async listPayments(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid fee record ID');
      const record = await FeeRecordModel.findOne({ _id: req.params.id, schoolId: req.auth.schoolId }).lean();
      if (!record) throw new AppError(404, 'Fee record not found');
      const payments = await FeePaymentModel.find({
        schoolId: req.auth.schoolId,
        feeRecordId: record._id,
      }).sort({ paymentDate: -1, createdAt: -1 }).lean();
      res.json({
        success: true,
        message: 'Payment history retrieved',
        data: { items: payments.map((payment) => ({
          _id: String(payment._id),
          amountPaid: payment.amountPaid,
          paymentDate: payment.paymentDate,
          paymentMethod: payment.paymentMethod,
          receiptNumber: payment.receiptNumber,
          recordedBy: String(payment.recordedBy),
          createdAt: payment.createdAt,
          reversed: Boolean(payment.reversedAt),
          reversedAt: payment.reversedAt,
          reversedBy: payment.reversedBy ? String(payment.reversedBy) : null,
          reversalReason: payment.reversalReason,
        })) },
      });
    },

    async recordPayment(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid fee record ID');
      const value = parse(paymentSchema, req.body);
      validateCalendarDate(value.paymentDate);
      const session = await startSession();
      try {
        let payment;
        await session.withTransaction(async () => {
          const school = await loadSchool(req.auth.schoolId, session);
          if (dateOnlyToNumber(value.paymentDate) > dateOnlyToNumber(localToday(school.timezone))) {
            throw new AppError(400, 'Payment date cannot be in the future');
          }

          const existing = await FeePaymentModel.findOne({
            schoolId: req.auth.schoolId,
            idempotencyKey: value.idempotencyKey,
          }).session(session);
          if (existing) {
            if (
              String(existing.feeRecordId) !== String(req.params.id)
              || existing.amountPaid !== value.amountPaid
              || existing.paymentDate !== value.paymentDate
              || existing.paymentMethod !== value.paymentMethod
            ) {
              throw new AppError(409, 'This idempotency key was already used with different payment details');
            }
            payment = existing;
            return;
          }

          const record = await FeeRecordModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!record) throw new AppError(404, 'Fee record not found');
          if (dateOnlyToNumber(value.paymentDate) < dateOnlyToNumber(record.effectiveDate)) {
            throw new AppError(400, 'Payment date cannot precede the fee effective date');
          }
          if (value.amountPaid <= 0) throw new AppError(400, 'Payment amount must be positive');
          if (value.amountPaid > record.outstandingBalance) {
            throw new AppError(409, 'Payment exceeds the outstanding balance');
          }

          const receiptNumber = await generateReceiptNumber(req.auth.schoolId, school.timezone, session);
          const [created] = await FeePaymentModel.create([{
            schoolId: req.auth.schoolId,
            feeRecordId: record._id,
            amountPaid: value.amountPaid,
            paymentDate: value.paymentDate,
            paymentMethod: value.paymentMethod,
            receiptNumber,
            idempotencyKey: value.idempotencyKey,
            recordedBy: req.auth.userId,
          }], { session });

          const newBalance = record.outstandingBalance - value.amountPaid;
          const updated = await FeeRecordModel.findOneAndUpdate(
            {
              _id: record._id,
              schoolId: req.auth.schoolId,
              outstandingBalance: record.outstandingBalance,
              status: record.status,
            },
            {
              $set: {
                outstandingBalance: newBalance,
                status: deriveStatus(record.totalAmount, newBalance),
              },
            },
            { new: true, session }
          );
          if (!updated) throw new AppError(409, 'The fee balance changed. Refresh and retry.');
          payment = created;
        });
        res.status(201).json({
          success: true,
          message: 'Payment recorded',
          data: {
            payment: {
              _id: String(payment._id),
              receiptNumber: payment.receiptNumber,
              amountPaid: payment.amountPaid,
              paymentDate: payment.paymentDate,
              paymentMethod: payment.paymentMethod,
              reversed: Boolean(payment.reversedAt),
            },
          },
        });
      } finally {
        await session.endSession();
      }
    },

    async reversePayment(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid fee record ID');
      if (!objectIdSchema.safeParse(req.params.paymentId).success) throw new AppError(400, 'Invalid payment ID');
      const value = parse(reversalSchema, req.body);
      const session = await startSession();
      try {
        await session.withTransaction(async () => {
          const payment = await FeePaymentModel.findOne({
            _id: req.params.paymentId,
            feeRecordId: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!payment) throw new AppError(404, 'Payment not found');
          if (payment.reversedAt) throw new AppError(409, 'This payment has already been reversed');

          const record = await FeeRecordModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!record) throw new AppError(404, 'Fee record not found');

          const reversedAt = new Date();
          const reversed = await FeePaymentModel.findOneAndUpdate(
            { _id: payment._id, schoolId: req.auth.schoolId, reversedAt: null },
            { $set: { reversedAt, reversedBy: req.auth.userId, reversalReason: value.reason } },
            { new: true, session }
          );
          if (!reversed) throw new AppError(409, 'This payment has already been reversed');

          const newBalance = record.outstandingBalance + payment.amountPaid;
          if (!Number.isSafeInteger(newBalance) || newBalance > record.totalAmount) {
            throw new AppError(409, 'Reversal would make the outstanding balance invalid');
          }
          const updated = await FeeRecordModel.findOneAndUpdate(
            {
              _id: record._id,
              schoolId: req.auth.schoolId,
              outstandingBalance: record.outstandingBalance,
              status: record.status,
            },
            {
              $set: {
                outstandingBalance: newBalance,
                status: deriveStatus(record.totalAmount, newBalance),
              },
            },
            { new: true, session }
          );
          if (!updated) throw new AppError(409, 'The fee balance changed. Refresh and retry.');
        });
        res.json({
          success: true,
          message: 'Payment reversed',
          data: { reversed: true },
        });
      } finally {
        await session.endSession();
      }
    },
  };
}
