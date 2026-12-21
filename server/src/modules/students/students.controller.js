import mongoose from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { ClassGroup } from '../academics/classGroup.model.js';
import { AcademicYear } from '../academics/academicYear.model.js';
import { School } from '../schools/school.model.js';
import { Teacher } from '../teachers/teacher.model.js';
import { Student } from './student.model.js';
import { StudentEnrollment } from './studentEnrollment.model.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID');
const optionalText = (max) => z.string().trim().max(max).nullable().optional();

const createSchema = z.object({
  admissionNumber: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(150),
  dateOfBirth: z.coerce.date(),
  gender: z.enum(['male', 'female', 'other']),
  phone: optionalText(30),
  address: optionalText(300),
  guardianName: optionalText(150),
  guardianPhone: optionalText(30),
  classGroupId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  enrollmentDate: z.coerce.date().optional(),
}).strict();

const updateSchema = z.object({
  admissionNumber: z.string().trim().min(1).max(50).optional(),
  name: z.string().trim().min(1).max(150).optional(),
  dateOfBirth: z.coerce.date().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  phone: optionalText(30),
  address: optionalText(300),
  guardianName: optionalText(150),
  guardianPhone: optionalText(30),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');

const statusSchema = z.object({ status: z.enum(['active', 'inactive']) }).strict();
const enrollmentSchema = z.object({
  studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  classGroupId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  enrollmentDate: z.coerce.date().optional(),
}).strict();
const enrollmentStatusSchema = z.object({
  status: z.literal('completed'),
  closureReason: z.enum(['academic_completion', 'manual_closure']),
}).strict();
const transferSchema = z.object({
  studentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  expectedCurrentEnrollmentId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  destinationClassGroupId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  enrollmentDate: z.coerce.date().optional(),
}).strict();

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'Invalid request body');
  return result.data;
}

function safeStudent(student) {
  return {
    _id: String(student._id),
    schoolId: String(student.schoolId),
    admissionNumber: student.admissionNumber,
    name: student.name,
    dateOfBirth: student.dateOfBirth,
    gender: student.gender,
    phone: student.phone,
    address: student.address,
    guardianName: student.guardianName,
    guardianPhone: student.guardianPhone,
    isActive: student.isActive,
    createdAt: student.createdAt,
    updatedAt: student.updatedAt,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createStudentsController({
  StudentModel = Student,
  StudentEnrollmentModel = StudentEnrollment,
  ClassGroupModel = ClassGroup,
  AcademicYearModel = AcademicYear,
  SchoolModel = School,
  TeacherModel = Teacher,
  startSession = () => mongoose.startSession(),
} = {}) {
  async function lockSchoolLifecycle(schoolId, session) {
    const school = await SchoolModel.findOneAndUpdate(
      { _id: schoolId },
      { $inc: { enrollmentLifecycleVersion: 1 } },
      { new: true, session }
    );
    if (!school) throw new AppError(404, 'School not found');
    return school;
  }

  async function lockStudentLifecycle(studentId, schoolId, session, { activeOnly = false } = {}) {
    const student = await StudentModel.findOneAndUpdate(
      {
        _id: studentId,
        schoolId,
        ...(activeOnly ? { isActive: true } : {}),
      },
      { $inc: { lifecycleVersion: 1 } },
      { new: true, session }
    );
    if (!student) {
      throw new AppError(activeOnly ? 409 : 404, activeOnly ? 'Student is inactive or unavailable' : 'Student not found');
    }
    return student;
  }

  async function teacherAssignedToClass(req, classGroupId) {
    if (req.auth.role !== 'teacher') return true;
    const teacher = await TeacherModel.findOne({
      schoolId: req.auth.schoolId,
      userId: req.auth.userId,
      employmentStatus: 'active',
    }).lean();
    if (!teacher) return false;
    const assigned = await ClassGroupModel.findOne({
      _id: classGroupId,
      schoolId: req.auth.schoolId,
      classTeacherId: teacher._id,
    }).lean();
    return Boolean(assigned);
  }

  return {
    async list(req, res) {
      const page = Math.min(Math.max(Number.parseInt(req.query.page || '1', 10) || 1, 1), 100000);
      const limit = Math.min(Math.max(Number.parseInt(req.query.limit || '20', 10) || 20, 1), 100);
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const status = req.query.status;
      if (status && !['active', 'inactive'].includes(status)) throw new AppError(400, 'Invalid student status');

      const filter = { schoolId: req.auth.schoolId };
      if (status) filter.isActive = status === 'active';
      if (search) {
        filter.$or = [
          { admissionNumber: { $regex: escapeRegex(search), $options: 'i' } },
          { name: { $regex: escapeRegex(search), $options: 'i' } },
        ];
      }
      if (req.query.classGroupId || req.query.academicYearId) {
        if (req.query.classGroupId && !objectIdSchema.safeParse(req.query.classGroupId).success) {
          throw new AppError(400, 'Invalid class group ID');
        }
        if (req.query.academicYearId && !objectIdSchema.safeParse(req.query.academicYearId).success) {
          throw new AppError(400, 'Invalid academic year ID');
        }
        const enrollmentFilter = { schoolId: req.auth.schoolId };
        if (req.query.classGroupId) enrollmentFilter.classGroupId = req.query.classGroupId;
        if (req.query.academicYearId) enrollmentFilter.academicYearId = req.query.academicYearId;
        const enrollmentStudentIds = await StudentEnrollmentModel.find(enrollmentFilter).select('studentId').lean();
        filter._id = { $in: enrollmentStudentIds.map((item) => item.studentId) };
      }

      const [items, total] = await Promise.all([
        StudentModel.find(filter).sort({ name: 1, admissionNumber: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
        StudentModel.countDocuments(filter),
      ]);
      res.json({
        success: true,
        message: 'Students retrieved',
        data: {
          items: items.map(safeStudent),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
      });
    },

    async create(req, res) {
      const value = parse(createSchema, req.body);
      if (value.dateOfBirth > new Date()) throw new AppError(400, 'Date of birth cannot be in the future');
      const admissionNumber = value.admissionNumber.trim().toUpperCase();
      const session = await startSession();
      try {
        let created;
        await session.withTransaction(async () => {
          const school = value.classGroupId
            ? await lockSchoolLifecycle(req.auth.schoolId, session)
            : null;
          const duplicate = await StudentModel.findOne({
            schoolId: req.auth.schoolId,
            admissionNumber,
          }).session(session);
          if (duplicate) throw new AppError(409, 'Admission number already exists');

          const [student] = await StudentModel.create([{
            schoolId: req.auth.schoolId,
            admissionNumber,
            name: value.name,
            dateOfBirth: value.dateOfBirth,
            gender: value.gender,
            phone: value.phone ?? null,
            address: value.address ?? null,
            guardianName: value.guardianName ?? null,
            guardianPhone: value.guardianPhone ?? null,
            isActive: true,
          }], { session });

          let enrollment = null;
          if (value.classGroupId) {
            student.lifecycleVersion = (student.lifecycleVersion || 0) + 1;
            await student.save({ session });
            const classGroup = await ClassGroupModel.findOne({
              _id: value.classGroupId,
              schoolId: req.auth.schoolId,
            }).session(session);
            if (!classGroup) throw new AppError(404, 'Class group not found');
            if (String(classGroup.academicYearId) !== String(school.activeAcademicYearId)) {
              throw new AppError(409, 'Initial enrollment must use a class in the active academic year');
            }
            const year = await AcademicYearModel.findOne({
              _id: classGroup.academicYearId,
              schoolId: req.auth.schoolId,
            }).session(session);
            if (!year) throw new AppError(404, 'Academic year not found');
            [enrollment] = await StudentEnrollmentModel.create([{
              schoolId: req.auth.schoolId,
              studentId: student._id,
              classGroupId: classGroup._id,
              academicYearId: classGroup.academicYearId,
              enrollmentDate: value.enrollmentDate || new Date(),
              status: 'active',
              closureReason: null,
            }], { session });
          }
          created = { student, enrollment };
        });
        res.status(201).json({
          success: true,
          message: 'Student registered successfully',
          data: {
            student: safeStudent(created.student),
            enrollment: created.enrollment ? {
              _id: String(created.enrollment._id),
              status: created.enrollment.status,
              academicYearId: String(created.enrollment.academicYearId),
              classGroupId: String(created.enrollment.classGroupId),
            } : null,
          },
        });
      } finally {
        await session.endSession();
      }
    },

    async get(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid student ID');
      const student = await StudentModel.findOne({ _id: req.params.id, schoolId: req.auth.schoolId }).lean();
      if (!student) throw new AppError(404, 'Student not found');
      const enrollments = await StudentEnrollmentModel.find({
        schoolId: req.auth.schoolId,
        studentId: student._id,
      }).populate('classGroupId', 'gradeName section').populate('academicYearId', 'name').sort({ enrollmentDate: -1, _id: -1 }).lean();
      res.json({
        success: true,
        message: 'Student retrieved',
        data: {
          student: safeStudent(student),
          enrollments: enrollments.map((item) => ({
            _id: String(item._id),
            enrollmentDate: item.enrollmentDate,
            status: item.status,
            closureReason: item.closureReason || null,
            classGroup: item.classGroupId ? {
              _id: String(item.classGroupId._id),
              gradeName: item.classGroupId.gradeName,
              section: item.classGroupId.section,
            } : null,
            academicYear: item.academicYearId ? {
              _id: String(item.academicYearId._id),
              name: item.academicYearId.name,
            } : null,
          })),
        },
      });
    },

    async update(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid student ID');
      const value = parse(updateSchema, req.body);
      if (value.dateOfBirth && value.dateOfBirth > new Date()) throw new AppError(400, 'Date of birth cannot be in the future');
      if (value.admissionNumber) value.admissionNumber = value.admissionNumber.trim().toUpperCase();
      const student = await StudentModel.findOne({ _id: req.params.id, schoolId: req.auth.schoolId });
      if (!student) throw new AppError(404, 'Student not found');
      Object.assign(student, value);
      await student.save();
      res.json({ success: true, message: 'Student updated successfully', data: { student: safeStudent(student) } });
    },

    async updateStatus(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid student ID');
      const value = parse(statusSchema, req.body);
      const session = await startSession();
      try {
        let student;
        await session.withTransaction(async () => {
          await lockSchoolLifecycle(req.auth.schoolId, session);
          student = await StudentModel.findOneAndUpdate(
            { _id: req.params.id, schoolId: req.auth.schoolId },
            {
              $set: { isActive: value.status === 'active' },
              $inc: { lifecycleVersion: 1 },
            },
            { new: true, session }
          );
          if (!student) throw new AppError(404, 'Student not found');
          const activeEnrollment = await StudentEnrollmentModel.findOne({
            schoolId: req.auth.schoolId,
            studentId: student._id,
            status: 'active',
          }).session(session);

          if (value.status === 'inactive') {
            if (activeEnrollment) {
              activeEnrollment.status = 'completed';
              activeEnrollment.closureReason = 'student_deactivation';
              await activeEnrollment.save({ session });
            }
          }
        });
        res.json({
          success: true,
          message: value.status === 'inactive' ? 'Student deactivated and active enrollment closed' : 'Student reactivated',
          data: { student: safeStudent(student) },
        });
      } finally {
        await session.endSession();
      }
    },

    async listEnrollments(req, res) {
      const page = Math.min(Math.max(Number.parseInt(req.query.page || '1', 10) || 1, 1), 100000);
      const limit = Math.min(Math.max(Number.parseInt(req.query.limit || '20', 10) || 20, 1), 100);
      const filter = { schoolId: req.auth.schoolId };
      if (req.query.status) {
        if (!['active', 'completed', 'transferred'].includes(req.query.status)) throw new AppError(400, 'Invalid enrollment status');
        filter.status = req.query.status;
      }
      if (req.query.studentId) {
        if (!objectIdSchema.safeParse(req.query.studentId).success) throw new AppError(400, 'Invalid student ID');
        filter.studentId = req.query.studentId;
      }
      if (req.query.classGroupId) {
        if (!objectIdSchema.safeParse(req.query.classGroupId).success) throw new AppError(400, 'Invalid class group ID');
        filter.classGroupId = req.query.classGroupId;
      }
      if (req.query.academicYearId) {
        if (!objectIdSchema.safeParse(req.query.academicYearId).success) throw new AppError(400, 'Invalid academic year ID');
        filter.academicYearId = req.query.academicYearId;
      } else {
        const school = await SchoolModel.findById(req.auth.schoolId).select('activeAcademicYearId').lean();
        if (school?.activeAcademicYearId) filter.academicYearId = school.activeAcademicYearId;
      }

      if (req.auth.role === 'teacher') {
        const teacher = await TeacherModel.findOne({
          schoolId: req.auth.schoolId,
          userId: req.auth.userId,
          employmentStatus: 'active',
        }).lean();
        if (!teacher) {
          res.json({ success: true, message: 'Enrollments retrieved', data: { items: [], pagination: { page, limit, total: 0, totalPages: 0 } } });
          return;
        }
        const assignedClasses = await ClassGroupModel.find({
          schoolId: req.auth.schoolId,
          classTeacherId: teacher._id,
          ...(req.query.academicYearId ? { academicYearId: req.query.academicYearId } : {}),
        }).select('_id').lean();
        filter.classGroupId = { $in: assignedClasses.map((item) => item._id) };
      }

      const [items, total] = await Promise.all([
        StudentEnrollmentModel.find(filter)
          .populate('studentId', req.auth.role === 'teacher' ? 'admissionNumber name gender isActive' : 'admissionNumber name gender isActive phone address guardianName guardianPhone dateOfBirth')
          .populate('classGroupId', 'gradeName section')
          .populate('academicYearId', 'name')
          .sort({ enrollmentDate: -1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        StudentEnrollmentModel.countDocuments(filter),
      ]);
      res.json({
        success: true,
        message: 'Enrollments retrieved',
        data: {
          items: items.map((item) => {
            const common = {
              _id: String(item._id),
              studentId: item.studentId ? String(item.studentId._id) : null,
              admissionNumber: item.studentId?.admissionNumber,
              name: item.studentId?.name,
              gender: item.studentId?.gender,
              class: item.classGroupId?.gradeName,
              section: item.classGroupId?.section || null,
              enrollmentStatus: item.status,
              enrollmentDate: item.enrollmentDate,
              academicYearId: item.academicYearId ? String(item.academicYearId._id) : null,
              classGroupId: item.classGroupId ? String(item.classGroupId._id) : null,
            };
            return req.auth.role === 'teacher' ? common : {
              ...common,
              status: item.status,
              student: item.studentId,
              classGroup: item.classGroupId,
              academicYear: item.academicYearId,
            };
          }),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
      });
    },

    async createEnrollment(req, res) {
      const value = parse(enrollmentSchema, req.body);
      const session = await startSession();
      try {
        let enrollment;
        await session.withTransaction(async () => {
          const school = await lockSchoolLifecycle(req.auth.schoolId, session);
          if (!school.activeAcademicYearId) throw new AppError(409, 'No active academic year is configured');
          const student = await lockStudentLifecycle(
            value.studentId,
            req.auth.schoolId,
            session,
            { activeOnly: true }
          );
          const classGroup = await ClassGroupModel.findOne({
            _id: value.classGroupId,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!classGroup) throw new AppError(404, 'Class group not found');
          if (String(classGroup.academicYearId) !== String(school.activeAcademicYearId)) {
            throw new AppError(409, 'Enrollment class must belong to the active academic year');
          }
          const academicYear = await AcademicYearModel.findOne({
            _id: classGroup.academicYearId,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!academicYear) throw new AppError(404, 'Academic year not found');
          const existing = await StudentEnrollmentModel.findOne({
            schoolId: req.auth.schoolId,
            studentId: student._id,
            status: 'active',
          }).session(session);
          if (existing) throw new AppError(409, 'Student already has an active enrollment');
          [enrollment] = await StudentEnrollmentModel.create([{
            schoolId: req.auth.schoolId,
            studentId: student._id,
            classGroupId: classGroup._id,
            academicYearId: classGroup.academicYearId,
            enrollmentDate: value.enrollmentDate || new Date(),
            status: 'active',
            closureReason: null,
          }], { session });
        });
        res.status(201).json({
          success: true,
          message: 'Student enrolled successfully',
          data: { enrollment: {
            _id: String(enrollment._id),
            studentId: String(enrollment.studentId),
            classGroupId: String(enrollment.classGroupId),
            academicYearId: String(enrollment.academicYearId),
            status: enrollment.status,
            enrollmentDate: enrollment.enrollmentDate,
          } },
        });
      } finally {
        await session.endSession();
      }
    },

    async updateEnrollmentStatus(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid enrollment ID');
      const value = parse(enrollmentStatusSchema, req.body);
      const session = await startSession();
      try {
        let enrollment;
        await session.withTransaction(async () => {
          await lockSchoolLifecycle(req.auth.schoolId, session);
          enrollment = await StudentEnrollmentModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!enrollment) throw new AppError(404, 'Enrollment not found');
          if (enrollment.status !== 'active') throw new AppError(409, 'Only an active enrollment can be closed');
          await lockStudentLifecycle(enrollment.studentId, req.auth.schoolId, session);
          enrollment.status = value.status;
          enrollment.closureReason = value.closureReason;
          await enrollment.save({ session });
        });
        res.json({ success: true, message: 'Enrollment closed', data: { enrollment } });
      } finally {
        await session.endSession();
      }
    },

    async transfer(req, res) {
      const value = parse(transferSchema, req.body);
      const session = await startSession();
      try {
        let newEnrollment;
        await session.withTransaction(async () => {
          const school = await lockSchoolLifecycle(req.auth.schoolId, session);
          if (!school.activeAcademicYearId) throw new AppError(409, 'No active academic year is configured');
          const student = await lockStudentLifecycle(
            value.studentId,
            req.auth.schoolId,
            session,
            { activeOnly: true }
          );
          const current = await StudentEnrollmentModel.findOne({
            schoolId: req.auth.schoolId,
            studentId: student._id,
            status: 'active',
          }).session(session);
          if (!current) throw new AppError(409, 'The active enrollment changed. Refresh the student details and try again.');
          if (String(current._id) !== String(value.expectedCurrentEnrollmentId)) {
            throw new AppError(409, 'The active enrollment changed. Refresh the student details and try again.');
          }
          if (String(current.academicYearId) !== String(school.activeAcademicYearId)) {
            throw new AppError(409, 'The active enrollment is not in the active academic year');
          }
          const destination = await ClassGroupModel.findOne({
            _id: value.destinationClassGroupId,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!destination) throw new AppError(404, 'Destination class group not found');
          if (String(destination.academicYearId) !== String(school.activeAcademicYearId)) {
            throw new AppError(409, 'Destination class must belong to the active academic year');
          }
          if (String(destination._id) === String(current.classGroupId)) {
            throw new AppError(409, 'Student is already enrolled in this class');
          }
          if (String(destination.academicYearId) !== String(current.academicYearId)) {
            throw new AppError(400, 'Cross-academic-year transfers are not allowed');
          }
          current.status = 'transferred';
          current.closureReason = 'class_transfer';
          await current.save({ session });
          [newEnrollment] = await StudentEnrollmentModel.create([{
            schoolId: req.auth.schoolId,
            studentId: student._id,
            classGroupId: destination._id,
            academicYearId: destination.academicYearId,
            enrollmentDate: value.enrollmentDate || new Date(),
            status: 'active',
            closureReason: null,
          }], { session });
        });
        res.json({
          success: true,
          message: 'Student transferred successfully',
          data: { enrollment: {
            _id: String(newEnrollment._id),
            studentId: String(newEnrollment.studentId),
            classGroupId: String(newEnrollment.classGroupId),
            academicYearId: String(newEnrollment.academicYearId),
            status: newEnrollment.status,
            enrollmentDate: newEnrollment.enrollmentDate,
          } },
        });
      } finally {
        await session.endSession();
      }
    },

    async getRoster(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid class group ID');
      const allowed = await teacherAssignedToClass(req, req.params.id);
      if (!allowed) throw new AppError(403, 'Insufficient permissions');
      const classGroup = await ClassGroupModel.findOne({
        _id: req.params.id,
        schoolId: req.auth.schoolId,
      }).populate('academicYearId', 'name').lean();
      if (!classGroup) throw new AppError(404, 'Class group not found');
      const enrollments = await StudentEnrollmentModel.find({
        schoolId: req.auth.schoolId,
        classGroupId: classGroup._id,
        status: 'active',
      }).populate('studentId', 'admissionNumber name gender').sort({ enrollmentDate: 1, _id: 1 }).lean();
      res.json({
        success: true,
        message: 'Class roster retrieved',
        data: {
          classGroup: {
            _id: String(classGroup._id),
            gradeName: classGroup.gradeName,
            section: classGroup.section,
            academicYear: classGroup.academicYearId,
          },
          items: enrollments.map((item) => ({
            studentId: String(item.studentId._id),
            admissionNumber: item.studentId.admissionNumber,
            name: item.studentId.name,
            gender: item.studentId.gender,
            class: classGroup.gradeName,
            section: classGroup.section,
            enrollmentStatus: item.status,
          })),
        },
      });
    },
  };
}
