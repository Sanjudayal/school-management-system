import mongoose from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { hashPassword } from '../../utils/password.js';
import { User } from '../users/user.model.js';
import { ClassGroup } from '../academics/classGroup.model.js';
import { Teacher } from './teacher.model.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID');
const statusSchema = z.enum(['active', 'inactive']);

const createSchema = z.object({
  name: z.string().trim().min(1).max(150),
  email: z.string().trim().toLowerCase().email().max(254),
  employeeId: z.string().trim().min(1).max(50),
  qualification: z.string().trim().min(1).max(150),
  phone: z.string().trim().min(1).max(30),
  joiningDate: z.coerce.date(),
  temporaryPassword: z.string().min(1),
  confirmTemporaryPassword: z.string().min(1),
}).strict().superRefine((value, ctx) => {
  if (value.temporaryPassword !== value.confirmTemporaryPassword) {
    ctx.addIssue({ code: 'custom', path: ['confirmTemporaryPassword'], message: 'Passwords do not match' });
  }
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  employeeId: z.string().trim().min(1).max(50).optional(),
  qualification: z.string().trim().min(1).max(150).optional(),
  phone: z.string().trim().min(1).max(30).optional(),
  joiningDate: z.coerce.date().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');

const statusUpdateSchema = z.object({ status: statusSchema }).strict();
const passwordResetSchema = z.object({
  temporaryPassword: z.string().min(1),
  confirmTemporaryPassword: z.string().min(1),
}).strict().superRefine((value, ctx) => {
  if (value.temporaryPassword !== value.confirmTemporaryPassword) {
    ctx.addIssue({ code: 'custom', path: ['confirmTemporaryPassword'], message: 'Passwords do not match' });
  }
});

function parsed(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'Invalid request body');
  return result.data;
}

function safeTeacher(teacher, user = null) {
  return {
    _id: String(teacher._id),
    schoolId: String(teacher.schoolId),
    userId: user ? {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
    } : String(teacher.userId),
    employeeId: teacher.employeeId,
    qualification: teacher.qualification,
    phone: teacher.phone,
    joiningDate: teacher.joiningDate,
    employmentStatus: teacher.employmentStatus,
    createdAt: teacher.createdAt,
    updatedAt: teacher.updatedAt,
  };
}

export function createTeacherController({
  TeacherModel = Teacher,
  UserModel = User,
  ClassGroupModel = ClassGroup,
  SchoolModel = null,
  startSession = () => mongoose.startSession(),
  hash = hashPassword,
} = {}) {
  return {
    async list(req, res) {
      const page = Math.min(Math.max(Number.parseInt(req.query.page || '1', 10) || 1, 1), 100000);
      const limit = Math.min(Math.max(Number.parseInt(req.query.limit || '20', 10) || 20, 1), 100);
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const status = req.query.status;
      if (status && !['active', 'inactive'].includes(status)) throw new AppError(400, 'Invalid employment status');

      const filter = { schoolId: req.auth.schoolId };
      if (status) filter.employmentStatus = status;
      let teacherIds = null;
      if (search) {
        const matchingUsers = await UserModel.find({
          schoolId: req.auth.schoolId,
          $or: [
            { name: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
            { email: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
          ],
        }).select('_id').lean();
        filter.$or = [
          { employeeId: { $regex: search, $options: 'i' } },
          { qualification: { $regex: search, $options: 'i' } },
          { phone: { $regex: search, $options: 'i' } },
          { userId: { $in: matchingUsers.map((user) => user._id) } },
        ];
      }

      const [teachers, total] = await Promise.all([
        TeacherModel.find(filter)
          .populate('userId', 'name email isActive mustChangePassword')
          .sort({ employmentStatus: 1, createdAt: -1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        TeacherModel.countDocuments(filter),
      ]);
      res.json({
        success: true,
        message: 'Teachers retrieved',
        data: {
          items: teachers.map((teacher) => safeTeacher(teacher, teacher.userId)),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
      });
    },

    async create(req, res) {
      const value = parsed(createSchema, req.body);
      let passwordHash;
      try {
        passwordHash = await hash(value.temporaryPassword);
      } catch (error) {
        if (error instanceof RangeError || error instanceof TypeError) {
          throw new AppError(400, 'Temporary password does not meet the password policy');
        }
        throw error;
      }

      const session = await startSession();
      try {
        let created;
        await session.withTransaction(async () => {
          const existingEmail = await UserModel.findOne({
            schoolId: req.auth.schoolId,
            email: value.email,
          }).session(session);
          if (existingEmail) throw new AppError(409, 'Email already exists');

          const existingEmployee = await TeacherModel.findOne({
            schoolId: req.auth.schoolId,
            employeeId: value.employeeId.trim().toUpperCase(),
          }).session(session);
          if (existingEmployee) throw new AppError(409, 'Employee ID already exists');

          const [user] = await UserModel.create([{
            schoolId: req.auth.schoolId,
            name: value.name,
            email: value.email,
            passwordHash,
            role: 'teacher',
            isActive: true,
            mustChangePassword: true,
            authVersion: 0,
          }], { session });
          const [teacher] = await TeacherModel.create([{
            schoolId: req.auth.schoolId,
            userId: user._id,
            employeeId: value.employeeId.trim().toUpperCase(),
            qualification: value.qualification,
            phone: value.phone,
            joiningDate: value.joiningDate,
            employmentStatus: 'active',
          }], { session });
          created = { teacher, user };
        });
        res.status(201).json({
          success: true,
          message: 'Teacher created successfully',
          data: { teacher: safeTeacher(created.teacher, created.user) },
        });
      } finally {
        await session.endSession();
      }
    },

    async get(req, res) {
      const { id } = req.params;
      if (!objectIdSchema.safeParse(id).success) throw new AppError(400, 'Invalid teacher ID');
      const teacher = await TeacherModel.findOne({ _id: id, schoolId: req.auth.schoolId })
        .populate('userId', 'name email isActive mustChangePassword')
        .lean();
      if (!teacher) throw new AppError(404, 'Teacher not found');
      const assignments = await ClassGroupModel.find({
        schoolId: req.auth.schoolId,
        classTeacherId: teacher._id,
      }).populate('academicYearId', 'name isActive').sort({ academicYearId: -1, gradeNameNormalized: 1 }).lean();
      res.json({
        success: true,
        message: 'Teacher retrieved',
        data: {
          teacher: safeTeacher(teacher, teacher.userId),
          classAssignments: assignments.map((item) => ({
            _id: String(item._id),
            gradeName: item.gradeName,
            section: item.section,
            academicYear: item.academicYearId,
          })),
        },
      });
    },

    async update(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid teacher ID');
      const value = parsed(updateSchema, req.body);
      const session = await startSession();
      try {
        let updated;
        await session.withTransaction(async () => {
          const teacher = await TeacherModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!teacher) throw new AppError(404, 'Teacher not found');
          const user = await UserModel.findOne({ _id: teacher.userId, schoolId: req.auth.schoolId }).session(session);
          if (!user) throw new AppError(404, 'Linked user account not found');

          if (value.email && value.email !== user.email) {
            const duplicate = await UserModel.findOne({
              schoolId: req.auth.schoolId,
              email: value.email,
              _id: { $ne: user._id },
            }).session(session);
            if (duplicate) throw new AppError(409, 'Email already exists');
            user.email = value.email;
          }
          if (value.name) user.name = value.name;
          await user.save({ session });

          if (value.employeeId) {
            const normalized = value.employeeId.toUpperCase();
            const duplicate = await TeacherModel.findOne({
              schoolId: req.auth.schoolId,
              employeeId: normalized,
              _id: { $ne: teacher._id },
            }).session(session);
            if (duplicate) throw new AppError(409, 'Employee ID already exists');
            teacher.employeeId = normalized;
          }
          if (value.qualification) teacher.qualification = value.qualification;
          if (value.phone) teacher.phone = value.phone;
          if (value.joiningDate) teacher.joiningDate = value.joiningDate;
          await teacher.save({ session });
          updated = { teacher, user };
        });
        res.json({
          success: true,
          message: 'Teacher updated successfully',
          data: { teacher: safeTeacher(updated.teacher, updated.user) },
        });
      } finally {
        await session.endSession();
      }
    },

    async updateStatus(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid teacher ID');
      const { status } = parsed(statusUpdateSchema, req.body);
      const session = await startSession();
      try {
        let updated;
        await session.withTransaction(async () => {
          const School = mongoose.model('School');
          const school = await School.findOneAndUpdate(
            { _id: req.auth.schoolId },
            { $inc: { enrollmentLifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!school) throw new AppError(404, 'School not found');

          const teacher = await TeacherModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!teacher) throw new AppError(404, 'Teacher not found');
          const user = await UserModel.findOne({ _id: teacher.userId, schoolId: req.auth.schoolId }).session(session);
          if (!user) throw new AppError(404, 'Linked user account not found');

          teacher.employmentStatus = status;
          if (status === 'inactive') {
            user.isActive = false;
            user.authVersion = Number(user.authVersion ?? 0) + 1;
            const School = mongoose.model('School');
            const school = await School.findById(req.auth.schoolId).select('activeAcademicYearId').session(session);
            if (school?.activeAcademicYearId) {
              await ClassGroupModel.updateMany(
                { schoolId: req.auth.schoolId, academicYearId: school.activeAcademicYearId, classTeacherId: teacher._id },
                { $set: { classTeacherId: null } },
                { session }
              );
            }
          } else {
            user.isActive = true;
          }
          await teacher.save({ session });
          await user.save({ session });
          updated = { teacher, user };
        });
        res.json({
          success: true,
          message: status === 'inactive' ? 'Teacher deactivated' : 'Teacher reactivated',
          data: { teacher: safeTeacher(updated.teacher, updated.user) },
        });
      } finally {
        await session.endSession();
      }
    },

    async resetPassword(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid teacher ID');
      const value = parsed(passwordResetSchema, req.body);
      let passwordHash;
      try {
        passwordHash = await hash(value.temporaryPassword);
      } catch (error) {
        if (error instanceof RangeError || error instanceof TypeError) {
          throw new AppError(400, 'Temporary password does not meet the password policy');
        }
        throw error;
      }
      const session = await startSession();
      try {
        await session.withTransaction(async () => {
          const teacher = await TeacherModel.findOne({ _id: req.params.id, schoolId: req.auth.schoolId }).session(session);
          if (!teacher) throw new AppError(404, 'Teacher not found');
          const user = await UserModel.findOne({ _id: teacher.userId, schoolId: req.auth.schoolId }).session(session);
          if (!user) throw new AppError(404, 'Linked user account not found');
          user.passwordHash = passwordHash;
          user.mustChangePassword = true;
          user.authVersion = Number(user.authVersion ?? 0) + 1;
          await user.save({ session });
        });
        res.json({ success: true, message: 'Temporary password reset successfully', data: null });
      } finally {
        await session.endSession();
      }
    },
  };
}
