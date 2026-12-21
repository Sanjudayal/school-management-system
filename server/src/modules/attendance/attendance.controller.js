import mongoose from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { School } from '../schools/school.model.js';
import { Teacher } from '../teachers/teacher.model.js';
import { AcademicYear } from '../academics/academicYear.model.js';
import { ClassGroup } from '../academics/classGroup.model.js';
import { Student } from '../students/student.model.js';
import { StudentEnrollment } from '../students/studentEnrollment.model.js';
import { Attendance } from './attendance.model.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID');
const statusSchema = z.enum(['present', 'absent', 'late', 'leave']);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');
const bulkSchema = z.object({
  classGroupId: objectIdSchema,
  attendanceDate: dateSchema,
  entries: z.array(z.object({
    studentEnrollmentId: objectIdSchema,
    status: statusSchema,
    expectedRevision: z.number().int().nonnegative(),
  }).strict()).min(1).max(500),
}).strict();
const correctionSchema = z.object({
  status: statusSchema,
  expectedRevision: z.number().int().nonnegative(),
}).strict();

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'Invalid request body');
  return result.data;
}

function calendarDateInTimezone(timezone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function validateCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AppError(400, 'Date must use YYYY-MM-DD format');
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new AppError(400, 'Invalid calendar date');
  }
  return value;
}

function dateOnlyToNumber(value) {
  return Number(value.replace(/-/g, ''));
}

function dateFromModel(value) {
  if (!value) return null;
  return new Date(value).toISOString().slice(0, 10);
}

export function createAttendanceController({
  AttendanceModel = Attendance,
  StudentEnrollmentModel = StudentEnrollment,
  StudentModel = Student,
  ClassGroupModel = ClassGroup,
  AcademicYearModel = AcademicYear,
  SchoolModel = School,
  TeacherModel = Teacher,
  startSession = () => mongoose.startSession(),
} = {}) {
  async function teacherAssignedToClass(req, classGroupId, session = null) {
    if (req.auth.role !== 'teacher') return true;
    const teacherQuery = TeacherModel.findOne({
      schoolId: req.auth.schoolId,
      userId: req.auth.userId,
      employmentStatus: 'active',
    });
    if (session) teacherQuery.session(session);
    const teacher = await teacherQuery;
    if (!teacher) return false;
    const classQuery = ClassGroupModel.findOne({
      _id: classGroupId,
      schoolId: req.auth.schoolId,
      classTeacherId: teacher._id,
    });
    if (session) classQuery.session(session);
    return Boolean(await classQuery.select('_id'));
  }

  async function validateRegisterContext(req, classGroupId, attendanceDate, session = null) {
    validateCalendarDate(attendanceDate);
    const schoolQuery = SchoolModel.findById(req.auth.schoolId);
    if (session) schoolQuery.session(session);
    const school = await schoolQuery.select('timezone activeAcademicYearId');
    if (!school) throw new AppError(404, 'School not found');
    if (dateOnlyToNumber(attendanceDate) > dateOnlyToNumber(calendarDateInTimezone(school.timezone))) {
      throw new AppError(400, 'Attendance cannot be recorded for a future date');
    }

    const classQuery = ClassGroupModel.findOne({ _id: classGroupId, schoolId: req.auth.schoolId });
    if (session) classQuery.session(session);
    const classGroup = await classQuery;
    if (!classGroup) throw new AppError(404, 'Class group not found');
    if (!(await teacherAssignedToClass(req, classGroupId, session))) {
      throw new AppError(403, 'Insufficient permissions');
    }

    const yearQuery = AcademicYearModel.findOne({
      _id: classGroup.academicYearId,
      schoolId: req.auth.schoolId,
    });
    if (session) yearQuery.session(session);
    const year = await yearQuery;
    if (!year) throw new AppError(404, 'Academic year not found');
    const yearStart = dateFromModel(year.startDate);
    const yearEnd = dateFromModel(year.endDate);
    if (
      dateOnlyToNumber(attendanceDate) < dateOnlyToNumber(yearStart) ||
      dateOnlyToNumber(attendanceDate) > dateOnlyToNumber(yearEnd)
    ) {
      throw new AppError(400, 'Attendance date must fall within the class academic year');
    }
    const readOnly = String(classGroup.academicYearId) !== String(school.activeAcademicYearId);
    return { school, classGroup, year, readOnly };
  }

  async function loadRegister(req, classGroupId, attendanceDate) {
    const context = await validateRegisterContext(req, classGroupId, attendanceDate);
    const classRecords = await AttendanceModel.find({
      schoolId: req.auth.schoolId,
      classGroupId,
      attendanceDate,
    }).sort({ createdAt: 1 }).lean();

    if (context.readOnly) {
      const recordByStudent = new Map(classRecords.map((record) => [String(record.studentId), record]));
      const studentIds = [...recordByStudent.keys()];
      const students = studentIds.length > 0
        ? await StudentModel.find({
            schoolId: req.auth.schoolId,
            _id: { $in: studentIds },
          }).lean()
        : [];
      const studentById = new Map(students.map((student) => [String(student._id), student]));
      const items = studentIds.map((studentId) => {
        const student = studentById.get(studentId);
        const record = recordByStudent.get(studentId);
        return {
          studentId,
          enrollmentId: String(record.studentEnrollmentId),
          admissionNumber: student?.admissionNumber || '',
          name: student?.name || 'Unknown student',
          gender: student?.gender || null,
          status: record.status,
          existing: {
            _id: String(record._id),
            status: record.status,
            revision: record.revision,
            markedBy: String(record.markedBy),
            modifiedBy: record.modifiedBy ? String(record.modifiedBy) : null,
            modifiedAt: record.modifiedAt,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          },
          alreadyRecorded: true,
          readOnly: true,
        };
      }).sort((a, b) => a.admissionNumber.localeCompare(b.admissionNumber) || a.name.localeCompare(b.name));
      return { context, items, eligibleCount: 0 };
    }

    const activeEnrollments = await StudentEnrollmentModel.find({
      schoolId: req.auth.schoolId,
      classGroupId,
      status: 'active',
      academicYearId: context.classGroup.academicYearId,
    }).lean();
    const eligibleIds = activeEnrollments
      .filter((enrollment) => {
        const start = dateFromModel(enrollment.enrollmentDate);
        return start && dateOnlyToNumber(start) <= dateOnlyToNumber(attendanceDate);
      })
      .map((enrollment) => enrollment._id);
    const students = await StudentModel.find({
      schoolId: req.auth.schoolId,
      _id: { $in: activeEnrollments.map((enrollment) => enrollment.studentId) },
      isActive: true,
    }).lean();
    const studentById = new Map(students.map((student) => [String(student._id), student]));

    const eligibleEnrollments = activeEnrollments.filter(
      (enrollment) => eligibleIds.some((id) => String(id) === String(enrollment._id))
        && studentById.has(String(enrollment.studentId))
    );
    const attendanceForEligibleStudents = eligibleEnrollments.length > 0
      ? await AttendanceModel.find({
          schoolId: req.auth.schoolId,
          attendanceDate,
          studentId: { $in: eligibleEnrollments.map((enrollment) => enrollment.studentId) },
        }).lean()
      : [];
    const recordsById = new Map(
      [...classRecords, ...attendanceForEligibleStudents].map((record) => [String(record._id), record])
    );
    const records = [...recordsById.values()];
    const recordByStudent = new Map(records.map((record) => [String(record.studentId), record]));
    const enrollmentByStudent = new Map(
      eligibleEnrollments.map((enrollment) => [String(enrollment.studentId), enrollment])
    );
    const studentIds = new Set([
      ...eligibleEnrollments.map((enrollment) => String(enrollment.studentId)),
      ...records.map((record) => String(record.studentId)),
    ]);
    const historicalStudentIds = [...studentIds].filter((id) => !studentById.has(id));
    let historicalStudents = [];
    if (historicalStudentIds.length > 0) {
      historicalStudents = await StudentModel.find({
        schoolId: req.auth.schoolId,
        _id: { $in: historicalStudentIds },
      }).lean();
    }
    for (const student of historicalStudents) studentById.set(String(student._id), student);

    const items = [...studentIds].map((studentId) => {
      const student = studentById.get(studentId);
      const enrollment = enrollmentByStudent.get(studentId);
      const record = recordByStudent.get(studentId);
      const previousEnrollmentRecord = record
        && enrollment
        && String(record.studentEnrollmentId) !== String(enrollment._id);
      return {
        studentId,
        enrollmentId: enrollment ? String(enrollment._id) : (record ? String(record.studentEnrollmentId) : null),
        admissionNumber: student?.admissionNumber || '',
        name: student?.name || 'Unknown student',
        gender: student?.gender || null,
        status: record?.status || null,
        existing: record && !previousEnrollmentRecord ? {
          _id: String(record._id),
          status: record.status,
          revision: record.revision,
          markedBy: String(record.markedBy),
          modifiedBy: record.modifiedBy ? String(record.modifiedBy) : null,
          modifiedAt: record.modifiedAt,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        } : null,
        alreadyRecorded: Boolean(record),
        readOnly: context.readOnly
          || !enrollment
          || Boolean(previousEnrollmentRecord),
      };
    }).sort((a, b) => a.admissionNumber.localeCompare(b.admissionNumber) || a.name.localeCompare(b.name));

    const writeableEligibleCount = eligibleEnrollments.filter((enrollment) => {
      const record = recordByStudent.get(String(enrollment.studentId));
      return !context.readOnly && (!record || String(record.studentEnrollmentId) === String(enrollment._id));
    }).length;
    return {
      context,
      items,
      eligibleCount: writeableEligibleCount,
    };
  }

  return {
    async listRegister(req, res) {
      const classGroupId = req.query.classGroupId;
      let attendanceDate = req.query.attendanceDate;
      if (!objectIdSchema.safeParse(classGroupId).success) throw new AppError(400, 'Invalid class group ID');
      if (attendanceDate && !dateSchema.safeParse(attendanceDate).success) {
        throw new AppError(400, 'Date must use YYYY-MM-DD format');
      }
      if (!attendanceDate) {
        const school = await SchoolModel.findById(req.auth.schoolId).select('timezone').lean();
        attendanceDate = calendarDateInTimezone(school?.timezone || 'Asia/Kolkata');
      }
      const result = await loadRegister(req, classGroupId, attendanceDate);
      const counts = { present: 0, absent: 0, late: 0, leave: 0, unmarked: 0 };
      for (const item of result.items) {
        if (item.status && counts[item.status] !== undefined) counts[item.status] += 1;
        else counts.unmarked += 1;
      }
      res.json({
        success: true,
        message: 'Attendance register retrieved',
        data: {
          classGroup: {
            _id: String(result.context.classGroup._id),
            gradeName: result.context.classGroup.gradeName,
            section: result.context.classGroup.section,
            academicYearId: String(result.context.classGroup.academicYearId),
          },
          academicYear: {
            _id: String(result.context.year._id),
            name: result.context.year.name,
            startDate: result.context.year.startDate,
            endDate: result.context.year.endDate,
          },
          attendanceDate,
          readOnly: result.context.readOnly,
          eligibleCount: result.eligibleCount,
          counts: {
            total: result.items.length,
            writable: result.eligibleCount,
            readOnly: result.items.length - result.eligibleCount,
            ...counts,
          },
          items: result.items,
        },
      });
    },

    async submitBulk(req, res) {
      const value = parse(bulkSchema, req.body);
      const session = await startSession();
      try {
        let saved = [];
        await session.withTransaction(async () => {
          const school = await SchoolModel.findOneAndUpdate(
            { _id: req.auth.schoolId },
            { $inc: { enrollmentLifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!school) throw new AppError(404, 'School not found');
          const context = await validateRegisterContext(req, value.classGroupId, value.attendanceDate, session);
          if (context.readOnly) throw new AppError(409, 'Historical attendance registers are read-only');

          const enrollments = await StudentEnrollmentModel.find({
            schoolId: req.auth.schoolId,
            classGroupId: value.classGroupId,
            academicYearId: school.activeAcademicYearId,
            status: 'active',
          }).session(session);
          const eligible = [];
          for (const enrollment of enrollments) {
            const student = await StudentModel.findOne({
              _id: enrollment.studentId,
              schoolId: req.auth.schoolId,
              isActive: true,
            }).session(session);
            if (student) {
              const start = dateFromModel(enrollment.enrollmentDate);
              if (start && dateOnlyToNumber(start) <= dateOnlyToNumber(value.attendanceDate)) {
                const existingForStudent = await AttendanceModel.findOne({
                  schoolId: req.auth.schoolId,
                  studentId: student._id,
                  attendanceDate: value.attendanceDate,
                }).session(session);
                if (
                  !existingForStudent ||
                  String(existingForStudent.studentEnrollmentId) === String(enrollment._id)
                ) {
                  eligible.push(enrollment);
                }
              }
            }
          }
          if (value.entries.length !== eligible.length) {
            throw new AppError(400, 'Every eligible student must be explicitly marked');
          }
          const enrollmentIds = new Set(eligible.map((enrollment) => String(enrollment._id)));
          const studentIds = new Set(eligible.map((enrollment) => String(enrollment.studentId)));
          if (new Set(value.entries.map((entry) => entry.studentEnrollmentId)).size !== value.entries.length) {
            throw new AppError(400, 'Duplicate enrollment IDs are not allowed');
          }
          for (const entry of value.entries) {
            if (!enrollmentIds.has(entry.studentEnrollmentId)) {
              throw new AppError(400, 'Enrollment ID is not eligible for this class register');
            }
            const enrollment = eligible.find((item) => String(item._id) === entry.studentEnrollmentId);
            if (!studentIds.has(String(enrollment.studentId))) throw new AppError(409, 'Enrollment mismatch');

            const lifecycleStudent = await StudentModel.findOneAndUpdate(
              { _id: enrollment.studentId, schoolId: req.auth.schoolId, isActive: true },
              { $inc: { lifecycleVersion: 1 } },
              { new: true, session }
            ).lean();
            if (!lifecycleStudent) {
              throw new AppError(409, 'A student lifecycle changed during submission');
            }

            const existing = await AttendanceModel.findOne({
              schoolId: req.auth.schoolId,
              studentEnrollmentId: enrollment._id,
              attendanceDate: value.attendanceDate,
            }).session(session);
            if (existing) {
              if (existing.revision !== entry.expectedRevision) {
                throw new AppError(409, 'The attendance register changed. Refresh and retry.');
              }
              existing.status = entry.status;
              existing.modifiedBy = req.auth.userId;
              existing.modifiedAt = new Date();
              existing.revision += 1;
              await existing.save({ session });
              saved.push(existing);
            } else {
              const duplicateStudent = await AttendanceModel.findOne({
                schoolId: req.auth.schoolId,
                studentId: enrollment.studentId,
                attendanceDate: value.attendanceDate,
              }).session(session);
              if (duplicateStudent) {
                throw new AppError(409, 'The student already has attendance for this date');
              }
              if (entry.expectedRevision !== 0) {
                throw new AppError(409, 'The attendance register changed. Refresh and retry.');
              }
              const [created] = await AttendanceModel.create([{
                schoolId: req.auth.schoolId,
                studentId: enrollment.studentId,
                studentEnrollmentId: enrollment._id,
                classGroupId: value.classGroupId,
                academicYearId: context.classGroup.academicYearId,
                attendanceDate: value.attendanceDate,
                status: entry.status,
                markedBy: req.auth.userId,
                modifiedBy: null,
                modifiedAt: null,
                revision: 0,
              }], { session });
              saved.push(created);
            }
          }
        });
        res.json({
          success: true,
          message: 'Attendance register submitted',
          data: { items: saved.map((item) => ({ _id: String(item._id), status: item.status, revision: item.revision })) },
        });
      } finally {
        await session.endSession();
      }
    },

    async correct(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid attendance ID');
      const value = parse(correctionSchema, req.body);
      const session = await startSession();
      try {
        let corrected;
        await session.withTransaction(async () => {
          const school = await SchoolModel.findOneAndUpdate(
            { _id: req.auth.schoolId },
            { $inc: { enrollmentLifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!school) throw new AppError(404, 'School not found');
          const record = await AttendanceModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!record) throw new AppError(404, 'Attendance record not found');
          if (!(await teacherAssignedToClass(req, record.classGroupId, session))) {
            throw new AppError(403, 'Insufficient permissions');
          }
          const context = await validateRegisterContext(req, record.classGroupId, record.attendanceDate, session);
          if (context.readOnly) throw new AppError(409, 'Historical attendance records are read-only');
          if (record.revision !== value.expectedRevision) {
            throw new AppError(409, 'This attendance record changed. Refresh and retry.');
          }
          const enrollment = await StudentEnrollmentModel.findOne({
            _id: record.studentEnrollmentId,
            schoolId: req.auth.schoolId,
            status: 'active',
            classGroupId: record.classGroupId,
            academicYearId: context.year._id,
          }).session(session);
          if (!enrollment) throw new AppError(409, 'Attendance can only be corrected for an active eligible enrollment');
          const lifecycleStudent = await StudentModel.findOneAndUpdate(
            { _id: record.studentId, schoolId: req.auth.schoolId, isActive: true },
            { $inc: { lifecycleVersion: 1 } },
            { new: true, session }
          ).lean();
          if (!lifecycleStudent) {
            throw new AppError(409, 'Student lifecycle changed during correction');
          }
          record.status = value.status;
          record.modifiedBy = req.auth.userId;
          record.modifiedAt = new Date();
          record.revision += 1;
          await record.save({ session });
          corrected = record;
        });
        res.json({
          success: true,
          message: 'Attendance corrected',
          data: { attendance: { _id: String(corrected._id), status: corrected.status, revision: corrected.revision } },
        });
      } finally {
        await session.endSession();
      }
    },

    async history(req, res) {
      if (!objectIdSchema.safeParse(req.query.classGroupId).success) throw new AppError(400, 'Invalid class group ID');
      if (req.query.attendanceDate && !dateSchema.safeParse(req.query.attendanceDate).success) {
        throw new AppError(400, 'Date must use YYYY-MM-DD format');
      }
      const filter = { schoolId: req.auth.schoolId, classGroupId: req.query.classGroupId };
      if (req.query.attendanceDate) {
        validateCalendarDate(req.query.attendanceDate);
        filter.attendanceDate = req.query.attendanceDate;
      }
      if (req.query.studentEnrollmentId) {
        if (!objectIdSchema.safeParse(req.query.studentEnrollmentId).success) throw new AppError(400, 'Invalid enrollment ID');
        filter.studentEnrollmentId = req.query.studentEnrollmentId;
      }
      if (!(await teacherAssignedToClass(req, req.query.classGroupId))) throw new AppError(403, 'Insufficient permissions');
      const items = await AttendanceModel.find(filter).sort({ attendanceDate: -1, createdAt: -1 }).limit(500).lean();
      res.json({
        success: true,
        message: 'Attendance history retrieved',
        data: {
          items: items.map((item) => ({
            _id: String(item._id),
            studentId: String(item.studentId),
            studentEnrollmentId: String(item.studentEnrollmentId),
            attendanceDate: item.attendanceDate,
            status: item.status,
            revision: item.revision,
            markedBy: String(item.markedBy),
            modifiedBy: item.modifiedBy ? String(item.modifiedBy) : null,
            modifiedAt: item.modifiedAt,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          })),
        },
      });
    },
  };
}
