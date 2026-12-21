import mongoose from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { School } from '../schools/school.model.js';
import { Teacher } from '../teachers/teacher.model.js';
import { AcademicYear } from './academicYear.model.js';
import { ClassGroup } from './classGroup.model.js';
import { StudentEnrollment } from '../students/studentEnrollment.model.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID');

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'Invalid request body');
  return result.data;
}

function normalizeText(value) {
  return value.trim().replace(/\s+/g, ' ');
}

function normalizeGrade(value) {
  return normalizeText(value).toLowerCase();
}

const academicYearSchema = z.object({
  name: z.string().trim().min(1).max(50),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
}).strict().refine((value) => value.endDate > value.startDate, 'endDate must be later than startDate');

const classCreateSchema = z.object({
  academicYearId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  gradeName: z.string().trim().min(1).max(50),
  section: z.string().trim().max(20).nullable().optional(),
  classTeacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable().optional(),
}).strict();

const classUpdateSchema = z.object({
  gradeName: z.string().trim().min(1).max(50).optional(),
  section: z.string().trim().max(20).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');

const classTeacherSchema = z.object({
  classTeacherId: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable(),
}).strict();

export function createAcademicsController({
  AcademicYearModel = AcademicYear,
  ClassGroupModel = ClassGroup,
  TeacherModel = Teacher,
  SchoolModel = School,
  StudentEnrollmentModel = StudentEnrollment,
  startSession = () => mongoose.startSession(),
} = {}) {
  async function validateConflict(
    schoolId,
    academicYearId,
    gradeNameNormalized,
    sectionNormalized,
    excludeId = null,
    session = null
  ) {
    const filter = {
      schoolId,
      academicYearId,
      gradeNameNormalized,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    };
    const conflictQuery = ClassGroupModel.find(filter).select('sectionNormalized');
    if (session) conflictQuery.session(session);
    const existing = await conflictQuery.lean();
    if (sectionNormalized === null && existing.some((item) => item.sectionNormalized !== null)) {
      throw new AppError(409, 'A sectionless class conflicts with existing sectioned classes for this grade');
    }
    if (sectionNormalized !== null && existing.some((item) => item.sectionNormalized === null)) {
      throw new AppError(409, 'A sectioned class conflicts with an existing sectionless class for this grade');
    }
  }

  return {
    async listAcademicYears(req, res) {
      const school = await SchoolModel.findById(req.auth.schoolId).select('activeAcademicYearId').lean();
      const years = await AcademicYearModel.find({ schoolId: req.auth.schoolId })
        .sort({ startDate: -1, name: 1 })
        .lean();
      res.json({
        success: true,
        message: 'Academic years retrieved',
        data: {
          items: years.map((year) => ({
            _id: String(year._id),
            name: year.name,
            startDate: year.startDate,
            endDate: year.endDate,
            isActive: String(year._id) === String(school?.activeAcademicYearId),
            createdAt: year.createdAt,
            updatedAt: year.updatedAt,
          })),
          activeAcademicYearId: school?.activeAcademicYearId ? String(school.activeAcademicYearId) : null,
        },
      });
    },

    async createAcademicYear(req, res) {
      const value = parse(academicYearSchema, req.body);
      const name = normalizeText(value.name);
      const normalizedName = name.toLowerCase();
      const duplicate = await AcademicYearModel.findOne({
        schoolId: req.auth.schoolId,
        name: normalizedName,
      }).lean();
      if (duplicate) throw new AppError(409, 'Academic year name already exists');

      const session = await startSession();
      try {
        let created;
        await session.withTransaction(async () => {
          const [year] = await AcademicYearModel.create([{
            schoolId: req.auth.schoolId,
            name: normalizedName,
            startDate: value.startDate,
            endDate: value.endDate,
            isActive: false,
          }], { session });
          created = year;
        });
        res.status(201).json({
          success: true,
          message: 'Academic year created',
          data: {
            academicYear: {
              _id: String(created._id),
              name: created.name,
              startDate: created.startDate,
              endDate: created.endDate,
              isActive: false,
            },
          },
        });
      } finally {
        await session.endSession();
      }
    },

    async activateAcademicYear(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid academic year ID');
      const session = await startSession();
      try {
        let activated;
        await session.withTransaction(async () => {
          const school = await SchoolModel.findOneAndUpdate(
            { _id: req.auth.schoolId },
            { $inc: { enrollmentLifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!school) throw new AppError(404, 'School not found');

          const target = await AcademicYearModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!target) throw new AppError(404, 'Academic year not found');
          if (!(target.endDate > target.startDate)) {
            throw new AppError(400, 'Cannot activate an academic year with invalid dates');
          }

          const activeEnrollments = await StudentEnrollmentModel.find({
            schoolId: req.auth.schoolId,
            status: 'active',
          }).select('classGroupId academicYearId').session(session);
          for (const enrollment of activeEnrollments) {
            const classGroup = await ClassGroupModel.findOne({
              _id: enrollment.classGroupId,
              schoolId: req.auth.schoolId,
            }).select('academicYearId').session(session);
            if (
              !classGroup ||
              String(classGroup.academicYearId) !== String(enrollment.academicYearId)
            ) {
              throw new AppError(409, 'Cannot activate academic year while active enrollments are inconsistent');
            }
          }

          if (
            school.activeAcademicYearId &&
            String(school.activeAcademicYearId) !== String(target._id)
          ) {
            const outgoingEnrollments = activeEnrollments.filter(
              (enrollment) =>
                String(enrollment.academicYearId) === String(school.activeAcademicYearId)
            );
            if (outgoingEnrollments.length > 0) {
              throw new AppError(
                409,
                `Cannot activate this academic year while ${outgoingEnrollments.length} active enrollment(s) remain in the current year. Close them explicitly first.`
              );
            }

            const unexpectedEnrollments = activeEnrollments.filter(
              (enrollment) =>
                String(enrollment.academicYearId) !== String(school.activeAcademicYearId)
            );
            if (unexpectedEnrollments.length > 0) {
              throw new AppError(409, 'Cannot activate this academic year while active enrollments exist outside the current year');
            }
          } else if (!school.activeAcademicYearId && activeEnrollments.length > 0) {
            throw new AppError(409, 'Cannot activate an academic year while active enrollments exist without a current year');
          }

          await AcademicYearModel.updateMany(
            { schoolId: req.auth.schoolId, isActive: true, _id: { $ne: target._id } },
            { $set: { isActive: false } },
            { session }
          );
          await AcademicYearModel.updateOne(
            { _id: target._id, schoolId: req.auth.schoolId },
            { $set: { isActive: true } },
            { session }
          );
          await SchoolModel.updateOne(
            { _id: req.auth.schoolId },
            { $set: { activeAcademicYearId: target._id } },
            { session }
          );
          activated = target;
        });
        res.json({
          success: true,
          message: 'Academic year activated',
          data: {
            activeAcademicYearId: String(activated._id),
            academicYear: {
              _id: String(activated._id),
              name: activated.name,
              startDate: activated.startDate,
              endDate: activated.endDate,
              isActive: true,
            },
          },
        });
      } finally {
        await session.endSession();
      }
    },

    async listClassGroups(req, res) {
      const page = Math.min(Math.max(Number.parseInt(req.query.page || '1', 10) || 1, 1), 100000);
      const limit = Math.min(Math.max(Number.parseInt(req.query.limit || '20', 10) || 20, 1), 100);
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const filter = { schoolId: req.auth.schoolId };
      let academicYearId = req.query.academicYearId;

      if (academicYearId) {
        if (!objectIdSchema.safeParse(academicYearId).success) throw new AppError(400, 'Invalid academic year ID');
        const year = await AcademicYearModel.findOne({ _id: academicYearId, schoolId: req.auth.schoolId }).lean();
        if (!year) throw new AppError(404, 'Academic year not found');
        filter.academicYearId = academicYearId;
      } else {
        const school = await SchoolModel.findById(req.auth.schoolId).select('activeAcademicYearId').lean();
        if (school?.activeAcademicYearId) filter.academicYearId = school.activeAcademicYearId;
        academicYearId = school?.activeAcademicYearId ? String(school.activeAcademicYearId) : null;
      }

      if (req.auth.role === 'teacher') {
        const teacher = await TeacherModel.findOne({
          schoolId: req.auth.schoolId,
          userId: req.auth.userId,
          employmentStatus: 'active',
        }).lean();
        if (!teacher) {
          res.json({
            success: true,
            message: 'Assigned classes retrieved',
            data: { items: [], pagination: { page, limit, total: 0, totalPages: 0 }, academicYearId },
          });
          return;
        }
        filter.classTeacherId = teacher._id;
      }

      if (search) filter.$or = [
        { gradeName: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
        { section: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
      ];

      const [items, total] = await Promise.all([
        ClassGroupModel.find(filter)
          .populate('academicYearId', 'name isActive')
          .populate('classTeacherId')
          .sort({ academicYearId: -1, gradeNameNormalized: 1, sectionNormalized: 1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        ClassGroupModel.countDocuments(filter),
      ]);
      res.json({
        success: true,
        message: 'Class groups retrieved',
        data: {
          items: items.map((item) => ({
            _id: String(item._id),
            gradeName: item.gradeName,
            section: item.section,
            academicYearId: item.academicYearId,
            classTeacherId: item.classTeacherId ? String(item.classTeacherId._id) : null,
            classTeacher: item.classTeacherId ? {
              _id: String(item.classTeacherId._id),
              employeeId: item.classTeacherId.employeeId,
            } : null,
          })),
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
          academicYearId,
        },
      });
    },

    async createClassGroup(req, res) {
      const value = parse(classCreateSchema, req.body);
      const year = await AcademicYearModel.findOne({ _id: value.academicYearId, schoolId: req.auth.schoolId }).lean();
      if (!year) throw new AppError(404, 'Academic year not found');

      const gradeName = normalizeText(value.gradeName);
      const gradeNameNormalized = normalizeGrade(gradeName);
      const section = value.section?.trim() ? normalizeText(value.section).toUpperCase() : null;
      const sectionNormalized = section ? section.toLowerCase() : null;
      await validateConflict(req.auth.schoolId, value.academicYearId, gradeNameNormalized, sectionNormalized);

      if (value.classTeacherId) {
        const teacher = await TeacherModel.findOne({
          _id: value.classTeacherId,
          schoolId: req.auth.schoolId,
          employmentStatus: 'active',
        }).lean();
        if (!teacher) throw new AppError(400, 'Class teacher must be an active teacher from this school');
      }

      const [created] = await ClassGroupModel.create([{
        schoolId: req.auth.schoolId,
        academicYearId: value.academicYearId,
        gradeName,
        gradeNameNormalized,
        section,
        sectionNormalized,
        classTeacherId: value.classTeacherId || null,
      }]);
      res.status(201).json({
        success: true,
        message: 'Class group created',
        data: { classGroup: { _id: String(created._id), gradeName: created.gradeName, section: created.section } },
      });
    },

    async getClassGroup(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid class group ID');
      const item = await ClassGroupModel.findOne({ _id: req.params.id, schoolId: req.auth.schoolId })
        .populate('academicYearId', 'name isActive')
        .populate('classTeacherId')
        .lean();
      if (!item) throw new AppError(404, 'Class group not found');
      if (req.auth.role === 'teacher') {
        const teacher = await TeacherModel.findOne({
          schoolId: req.auth.schoolId,
          userId: req.auth.userId,
          employmentStatus: 'active',
        }).lean();
        if (!teacher || String(item.classTeacherId?._id) !== String(teacher._id)) {
          throw new AppError(403, 'Insufficient permissions');
        }
      }
      res.json({
        success: true,
        message: 'Class group retrieved',
        data: {
          classGroup: {
            _id: String(item._id),
            gradeName: item.gradeName,
            section: item.section,
            academicYearId: item.academicYearId,
            classTeacherId: item.classTeacherId ? String(item.classTeacherId._id) : null,
          },
        },
      });
    },

    async updateClassGroup(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid class group ID');
      const value = parse(classUpdateSchema, req.body);
      const session = await startSession();
      try {
        let item;
        await session.withTransaction(async () => {
          const school = await SchoolModel.findOneAndUpdate(
            { _id: req.auth.schoolId },
            { $inc: { enrollmentLifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!school) throw new AppError(404, 'School not found');

          item = await ClassGroupModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!item) throw new AppError(404, 'Class group not found');

          const existingEnrollment = await StudentEnrollmentModel.findOne({
            schoolId: req.auth.schoolId,
            classGroupId: item._id,
          }).select('_id').session(session);
          if (existingEnrollment) {
            throw new AppError(
              409,
              'This class group has enrollment history and its grade or section cannot be changed'
            );
          }

          const gradeName = value.gradeName ? normalizeText(value.gradeName) : item.gradeName;
          const gradeNameNormalized = normalizeGrade(gradeName);
          const section = Object.prototype.hasOwnProperty.call(value, 'section')
            ? (value.section?.trim() ? normalizeText(value.section).toUpperCase() : null)
            : item.section;
          const sectionNormalized = section ? section.toLowerCase() : null;
          await validateConflict(
            req.auth.schoolId,
            item.academicYearId,
            gradeNameNormalized,
            sectionNormalized,
            item._id,
            session
          );
          item.gradeName = gradeName;
          item.gradeNameNormalized = gradeNameNormalized;
          item.section = section;
          item.sectionNormalized = sectionNormalized;
          await item.save({ session });
        });
        res.json({ success: true, message: 'Class group updated', data: { classGroup: item } });
      } finally {
        await session.endSession();
      }
    },

    async updateClassTeacher(req, res) {
      if (!objectIdSchema.safeParse(req.params.id).success) throw new AppError(400, 'Invalid class group ID');
      const value = parse(classTeacherSchema, req.body);
      const session = await startSession();
      try {
        let item;
        await session.withTransaction(async () => {
          const school = await SchoolModel.findOneAndUpdate(
            { _id: req.auth.schoolId },
            { $inc: { enrollmentLifecycleVersion: 1 } },
            { new: true, session }
          );
          if (!school) throw new AppError(404, 'School not found');

          item = await ClassGroupModel.findOne({
            _id: req.params.id,
            schoolId: req.auth.schoolId,
          }).session(session);
          if (!item) throw new AppError(404, 'Class group not found');
          if (value.classTeacherId) {
            const teacher = await TeacherModel.findOne({
              _id: value.classTeacherId,
              schoolId: req.auth.schoolId,
              employmentStatus: 'active',
            }).session(session);
            if (!teacher) throw new AppError(400, 'Class teacher must be an active teacher from this school');
          }
          item.classTeacherId = value.classTeacherId;
          await item.save({ session });
        });
        res.json({ success: true, message: value.classTeacherId ? 'Class teacher assigned' : 'Class teacher removed', data: { classGroup: item } });
      } finally {
        await session.endSession();
      }
    },
  };
}
