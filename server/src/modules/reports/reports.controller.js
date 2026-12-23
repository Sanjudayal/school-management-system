import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { School } from '../schools/school.model.js';
import { AcademicYear } from '../academics/academicYear.model.js';
import { ClassGroup } from '../academics/classGroup.model.js';
import { Student } from '../students/student.model.js';
import { StudentEnrollment } from '../students/studentEnrollment.model.js';
import { Attendance } from '../attendance/attendance.model.js';
import { Teacher } from '../teachers/teacher.model.js';
import { FeeRecord } from '../fees/feeRecord.model.js';
import { FeePayment } from '../fees/feePayment.model.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID');
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');
const attendanceQuerySchema = z.object({
  academicYearId: objectIdSchema.optional(),
  fromDate: dateSchema.optional(),
  toDate: dateSchema.optional(),
  classGroupId: objectIdSchema.optional(),
  status: z.enum(['present', 'absent', 'late', 'leave']).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).strict();
const feeQuerySchema = z.object({
  academicYearId: z.union([objectIdSchema, z.literal('all')]).optional(),
  classGroupId: objectIdSchema.optional(),
  search: z.string().trim().max(100).optional(),
  feeType: z.enum(['tuition', 'transport', 'examination', 'library', 'other']).optional(),
  status: z.enum(['unpaid', 'partially_paid', 'paid']).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  paymentFromDate: dateSchema.optional(),
  paymentToDate: dateSchema.optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).strict();

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'Invalid request query parameters');
  return result.data;
}

function validateDate(value) {
  if (!value) return;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new AppError(400, 'Invalid calendar date');
  }
}

function dateOnlyToNumber(value) {
  return Number(value.replace(/-/g, ''));
}

function localToday(timezone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function safeAdd(total, value) {
  const next = total + value;
  if (!Number.isSafeInteger(next)) throw new AppError(500, 'Financial aggregate exceeds safe integer range');
  return next;
}

export function createReportsController({
  SchoolModel = School,
  AcademicYearModel = AcademicYear,
  ClassGroupModel = ClassGroup,
  StudentModel = Student,
  StudentEnrollmentModel = StudentEnrollment,
  AttendanceModel = Attendance,
  TeacherModel = Teacher,
  FeeRecordModel = FeeRecord,
  FeePaymentModel = FeePayment,
} = {}) {
  async function yearContext(req, academicYearId) {
    const school = await SchoolModel.findById(req.auth.schoolId).select('timezone activeAcademicYearId');
    if (!school) throw new AppError(404, 'School not found');
    if (academicYearId === 'all') return { school, academicYear: null, allYears: true };
    const id = academicYearId || school.activeAcademicYearId;
    if (!id) return { school, academicYear: null };
    const year = await AcademicYearModel.findOne({ _id: id, schoolId: req.auth.schoolId });
    if (!year) throw new AppError(404, 'Academic year not found');
    return { school, academicYear: year };
  }

  async function authorizedClass(req, classGroupId) {
    if (!classGroupId) return null;
    const group = await ClassGroupModel.findOne({ _id: classGroupId, schoolId: req.auth.schoolId });
    if (!group) throw new AppError(404, 'Class group not found');
    if (req.auth.role === 'teacher') {
      const teacher = await TeacherModel.findOne({
        schoolId: req.auth.schoolId,
        userId: req.auth.userId,
        employmentStatus: 'active',
      }).select('_id');
      if (!teacher || String(group.classTeacherId) !== String(teacher._id)) {
        throw new AppError(403, 'Insufficient permissions');
      }
    }
    return group;
  }

  return {
    async attendance(req, res) {
      const value = parse(attendanceQuerySchema, req.query);
      validateDate(value.fromDate);
      validateDate(value.toDate);
      if (value.fromDate && value.toDate && dateOnlyToNumber(value.fromDate) > dateOnlyToNumber(value.toDate)) {
        throw new AppError(400, 'fromDate cannot be later than toDate');
      }
      if (value.fromDate && value.toDate) {
        const from = new Date(`${value.fromDate}T00:00:00Z`);
        const to = new Date(`${value.toDate}T00:00:00Z`);
        const days = (to.getTime() - from.getTime()) / 86400000;
        if (days > 366) throw new AppError(400, 'Date range is too large');
      }
      const { school, academicYear } = await yearContext(req, value.academicYearId);
      if (!academicYear) {
        res.json({
          success: true,
          message: 'Attendance report retrieved',
          data: {
            academicYear: null,
            totals: { recorded: 0, present: 0, absent: 0, late: 0, leave: 0, attendancePercent: null },
            statusBreakdown: { present: 0, absent: 0, late: 0, leave: 0 },
            dateSummary: [],
            classSummary: [],
            items: [],
            pagination: { page: 1, limit: value.limit || 20, total: 0, totalPages: 0 },
            percentageDefinition: 'Recorded attendance percentage is present plus late divided by all marked records. A percentage is unavailable when no marked records exist.',
          },
        });
        return;
      }

      if (
        value.fromDate &&
        (dateOnlyToNumber(value.fromDate) < dateOnlyToNumber(new Date(academicYear.startDate).toISOString().slice(0, 10))
        || dateOnlyToNumber(value.fromDate) > dateOnlyToNumber(new Date(academicYear.endDate).toISOString().slice(0, 10)))
      ) throw new AppError(400, 'Date range must fall within the academic year');
      if (
        value.toDate &&
        (dateOnlyToNumber(value.toDate) < dateOnlyToNumber(new Date(academicYear.startDate).toISOString().slice(0, 10))
        || dateOnlyToNumber(value.toDate) > dateOnlyToNumber(new Date(academicYear.endDate).toISOString().slice(0, 10)))
      ) throw new AppError(400, 'Date range must fall within the academic year');

      const group = await authorizedClass(req, value.classGroupId);
      if (group && String(group.academicYearId) !== String(academicYear._id)) {
        throw new AppError(400, 'Class group does not belong to the selected academic year');
      }

      const match = {
        schoolId: req.auth.schoolId,
        academicYearId: academicYear._id,
      };
      if (req.auth.role === 'teacher' && !value.classGroupId) {
        const teacher = await TeacherModel.findOne({
          schoolId: req.auth.schoolId,
          userId: req.auth.userId,
          employmentStatus: 'active',
        }).select('_id');
        if (!teacher) throw new AppError(403, 'Insufficient permissions');
        const assignedGroups = await ClassGroupModel.find({
          schoolId: req.auth.schoolId,
          academicYearId: academicYear._id,
          classTeacherId: teacher._id,
        }).select('_id').lean();
        match.classGroupId = { $in: assignedGroups.map((item) => item._id) };
      }
      if (value.classGroupId) match.classGroupId = value.classGroupId;
      if (value.status) match.status = value.status;
      if (value.fromDate || value.toDate) {
        match.attendanceDate = {};
        if (value.fromDate) match.attendanceDate.$gte = value.fromDate;
        if (value.toDate) match.attendanceDate.$lte = value.toDate;
      }

      const records = await AttendanceModel.find(match).sort({ attendanceDate: -1, createdAt: -1 }).lean();
      const statusBreakdown = { present: 0, absent: 0, late: 0, leave: 0 };
      for (const record of records) statusBreakdown[record.status] = (statusBreakdown[record.status] || 0) + 1;
      const recorded = records.length;
      const attendancePercent = recorded > 0
        ? Math.round(((statusBreakdown.present + statusBreakdown.late) / recorded) * 100)
        : null;

      const dateSummaryMap = new Map();
      const classSummaryMap = new Map();
      for (const record of records) {
        const dateItem = dateSummaryMap.get(record.attendanceDate) || { attendanceDate: record.attendanceDate, recorded: 0, present: 0, absent: 0, late: 0, leave: 0 };
        dateItem.recorded += 1;
        dateItem[record.status] += 1;
        dateSummaryMap.set(record.attendanceDate, dateItem);
        const classId = String(record.classGroupId);
        const classItem = classSummaryMap.get(classId) || { classGroupId: classId, recorded: 0, present: 0, absent: 0, late: 0, leave: 0 };
        classItem.recorded += 1;
        classItem[record.status] += 1;
        classSummaryMap.set(classId, classItem);
      }

      const classIds = [...classSummaryMap.keys()];
      const classes = classIds.length > 0
        ? await ClassGroupModel.find({ _id: { $in: classIds }, schoolId: req.auth.schoolId }).select('gradeName section').lean()
        : [];
      const classById = new Map(classes.map((item) => [String(item._id), item]));
      const classSummary = [...classSummaryMap.entries()].map(([id, item]) => {
        const groupItem = classById.get(id);
        return { ...item, class: groupItem?.gradeName || null, section: groupItem?.section || null };
      });

      const studentIds = [...new Set(records.map((record) => String(record.studentId)))];
      const students = studentIds.length > 0
        ? await StudentModel.find({ _id: { $in: studentIds }, schoolId: req.auth.schoolId }).select('name admissionNumber').lean()
        : [];
      const studentById = new Map(students.map((item) => [String(item._id), item]));
      const page = value.page || 1;
      const limit = value.limit || 20;
      const start = (page - 1) * limit;
      const paged = records.slice(start, start + limit);
      const items = paged.map((record) => {
        const student = studentById.get(String(record.studentId));
        const group = classById.get(String(record.classGroupId));
        return {
          _id: String(record._id),
          attendanceDate: record.attendanceDate,
          status: record.status,
          studentId: String(record.studentId),
          admissionNumber: student?.admissionNumber || null,
          studentName: student?.name || null,
          studentEnrollmentId: String(record.studentEnrollmentId),
          classGroupId: String(record.classGroupId),
          class: group?.gradeName || null,
          section: group?.section || null,
          academicYearId: String(record.academicYearId),
        };
      });

      res.json({
        success: true,
        message: 'Attendance report retrieved',
        data: {
          academicYear: { _id: String(academicYear._id), name: academicYear.name },
          totals: { recorded, present: statusBreakdown.present, absent: statusBreakdown.absent, late: statusBreakdown.late, leave: statusBreakdown.leave, attendancePercent },
          statusBreakdown,
          dateSummary: [...dateSummaryMap.values()].sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate)),
          classSummary,
          items,
          pagination: { page, limit, total: recorded, totalPages: Math.ceil(recorded / limit) },
          percentageDefinition: 'Recorded attendance percentage = (present + late) / all marked records. Leave and absence are not attendance. No percentage is shown when there are no marked records.',
          historicalLimitation: 'Historical eligibility is not reconstructed; totals describe persisted attendance records only.',
        },
      });
    },

    async fees(req, res) {
      if (req.auth.role !== 'admin') throw new AppError(403, 'Insufficient permissions');
      const value = parse(feeQuerySchema, req.query);
      validateDate(value.paymentFromDate);
      validateDate(value.paymentToDate);
      if (value.paymentFromDate && value.paymentToDate && dateOnlyToNumber(value.paymentFromDate) > dateOnlyToNumber(value.paymentToDate)) {
        throw new AppError(400, 'paymentFromDate cannot be later than paymentToDate');
      }
      const { school, academicYear } = await yearContext(req, value.academicYearId);
      const today = localToday(school.timezone || 'Asia/Kolkata');
      const match = { schoolId: req.auth.schoolId };
      if (academicYear) match.academicYearId = academicYear._id;
      if (value.feeType) match.feeType = value.feeType;
      if (value.status) match.status = value.status;

      const records = await FeeRecordModel.find(match).sort({ dueDate: 1, createdAt: -1 }).lean();
      let filtered = records;
      if (value.classGroupId) {
        const group = await ClassGroupModel.findOne({ _id: value.classGroupId, schoolId: req.auth.schoolId });
        if (!group) throw new AppError(404, 'Class group not found');
        if (academicYear && String(group.academicYearId) !== String(academicYear._id)) {
          throw new AppError(400, 'Class group does not belong to the selected academic year');
        }
        const enrollmentIds = (await StudentEnrollmentModel.find({
          schoolId: req.auth.schoolId,
          classGroupId: value.classGroupId,
        }).select('_id').lean()).map((item) => String(item._id));
        const idSet = new Set(enrollmentIds);
        filtered = filtered.filter((record) => idSet.has(String(record.studentEnrollmentId)));
      }

      if (value.search) {
        const needle = value.search.toLowerCase();
        const studentIds = [...new Set(filtered.map((record) => String(record.studentId)))];
        const students = studentIds.length > 0
          ? await StudentModel.find({ _id: { $in: studentIds }, schoolId: req.auth.schoolId }).select('name admissionNumber').lean()
          : [];
        const studentById = new Map(students.map((item) => [String(item._id), item]));
        filtered = filtered.filter((record) => {
          const student = studentById.get(String(record.studentId));
          return `${student?.name || ''} ${student?.admissionNumber || ''}`.toLowerCase().includes(needle);
        });
      }

      if (value.overdue) {
        filtered = filtered.filter((record) => {
          const overdue = Number(record.outstandingBalance) > 0 &&
            typeof record.dueDate === 'string' &&
            dateOnlyToNumber(record.dueDate) < dateOnlyToNumber(today);
          return value.overdue === 'true' ? overdue : !overdue;
        });
      }

      let totalObligation = 0;
      let outstanding = 0;
      let overdueCount = 0;
      let overdueAmount = 0;
      const statusBreakdown = { unpaid: 0, partially_paid: 0, paid: 0 };
      for (const record of filtered) {
        const feeTotal = Number(record.totalAmount) || 0;
        const balance = Number(record.outstandingBalance) || 0;
        if (!Number.isSafeInteger(feeTotal) || !Number.isSafeInteger(balance)) {
          throw new AppError(500, 'Financial aggregate exceeds safe integer range');
        }
        totalObligation = safeAdd(totalObligation, feeTotal);
        outstanding = safeAdd(outstanding, balance);
        if (statusBreakdown[record.status] !== undefined) statusBreakdown[record.status] += 1;
        if (
          balance > 0 &&
          typeof record.dueDate === 'string' &&
          dateOnlyToNumber(record.dueDate) < dateOnlyToNumber(today)
        ) {
          overdueCount += 1;
          overdueAmount = safeAdd(overdueAmount, balance);
        }
      }

      const effectivePaid = totalObligation - outstanding;
      if (!Number.isSafeInteger(effectivePaid)) throw new AppError(500, 'Financial aggregate exceeds safe integer range');
      const feeRecordIds = filtered.map((record) => record._id);
      const paymentMatch = {
        schoolId: req.auth.schoolId,
        feeRecordId: { $in: feeRecordIds },
        reversedAt: null,
      };
      if (value.paymentFromDate || value.paymentToDate) {
        paymentMatch.paymentDate = {};
        if (value.paymentFromDate) paymentMatch.paymentDate.$gte = value.paymentFromDate;
        if (value.paymentToDate) paymentMatch.paymentDate.$lte = value.paymentToDate;
      }
      const payments = feeRecordIds.length > 0
        ? await FeePaymentModel.find(paymentMatch).select('feeRecordId amountPaid paymentDate reversedAt').lean()
        : [];
      let effectiveCollections = 0;
      for (const payment of payments) {
        const amount = Number(payment.amountPaid) || 0;
        if (!Number.isSafeInteger(amount)) throw new AppError(500, 'Financial aggregate exceeds safe integer range');
        effectiveCollections = safeAdd(effectiveCollections, amount);
      }

      const studentIds = [...new Set(filtered.map((record) => String(record.studentId)))];
      const students = studentIds.length > 0
        ? await StudentModel.find({ _id: { $in: studentIds }, schoolId: req.auth.schoolId }).select('name admissionNumber').lean()
        : [];
      const studentById = new Map(students.map((item) => [String(item._id), item]));
      const enrollmentIds = [...new Set(filtered.map((record) => String(record.studentEnrollmentId)))];
      const enrollments = enrollmentIds.length > 0
        ? await StudentEnrollmentModel.find({ _id: { $in: enrollmentIds }, schoolId: req.auth.schoolId }).select('classGroupId academicYearId').lean()
        : [];
      const enrollmentById = new Map(enrollments.map((item) => [String(item._id), item]));
      const classIds = [...new Set(enrollments.map((item) => String(item.classGroupId)))];
      const classes = classIds.length > 0
        ? await ClassGroupModel.find({ _id: { $in: classIds }, schoolId: req.auth.schoolId }).select('gradeName section').lean()
        : [];
      const classById = new Map(classes.map((item) => [String(item._id), item]));

      const page = value.page || 1;
      const limit = value.limit || 20;
      const start = (page - 1) * limit;
      const paged = filtered.slice(start, start + limit);
      const items = paged.map((record) => {
        const student = studentById.get(String(record.studentId));
        const enrollment = enrollmentById.get(String(record.studentEnrollmentId));
        const group = enrollment ? classById.get(String(enrollment.classGroupId)) : null;
        const balance = Number(record.outstandingBalance) || 0;
        const total = Number(record.totalAmount) || 0;
        return {
          _id: String(record._id),
          studentId: String(record.studentId),
          studentEnrollmentId: String(record.studentEnrollmentId),
          admissionNumber: student?.admissionNumber || null,
          studentName: student?.name || null,
          academicYearId: String(record.academicYearId),
          classGroupId: enrollment ? String(enrollment.classGroupId) : null,
          class: group?.gradeName || null,
          section: group?.section || null,
          feeType: record.feeType,
          billingReference: record.billingReference,
          totalAmountPaise: total,
          effectivePaidAmountPaise: total - balance,
          outstandingBalancePaise: balance,
          dueDate: record.dueDate,
          effectiveDate: record.effectiveDate,
          status: record.status,
          overdue: balance > 0 && typeof record.dueDate === 'string' && dateOnlyToNumber(record.dueDate) < dateOnlyToNumber(today),
        };
      });

      res.json({
        success: true,
        message: 'Fee report retrieved',
        data: {
          academicYear: academicYear ? { _id: String(academicYear._id), name: academicYear.name } : null,
          scope: academicYear ? 'selected_academic_year' : 'all_academic_years',
          obligationMetrics: {
            totalObligationPaise: totalObligation,
            effectivePaidPaise: effectivePaid,
            outstandingBalancePaise: outstanding,
            overdueObligationCount: overdueCount,
            overdueAmountPaise: overdueAmount,
          },
          statusBreakdown,
          collectionMetrics: {
            effectiveCollectionsPaise: effectiveCollections,
            scope: value.paymentFromDate || value.paymentToDate
              ? 'effective_non_reversed_payments_in_selected_payment_date_range'
              : 'effective_non_reversed_payments_for_matching_obligations',
            paymentFromDate: value.paymentFromDate || null,
            paymentToDate: value.paymentToDate || null,
          },
          items,
          pagination: { page, limit, total: filtered.length, totalPages: Math.ceil(filtered.length / limit) },
          semantics: {
            outstanding: 'Current persisted obligation balances; not a historical balance as of a selected date.',
            collections: 'Currently effective, non-reversed payments attributed to their original payment dates.',
            reversals: 'Reversed payments are excluded from effective collections.',
          },
        },
      });
    },
  };
}
