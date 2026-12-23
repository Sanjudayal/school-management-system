import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { School } from './school.model.js';
import { AcademicYear } from '../academics/academicYear.model.js';

const updateSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  address: z.string().trim().max(500).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
}).strict();

export function createSchoolController({
  SchoolModel = School,
  AcademicYearModel = AcademicYear,
} = {}) {
  async function loadSchool(req) {
    const school = await SchoolModel.findById(req.auth.schoolId);
    if (!school) throw new AppError(404, 'School not found');
    return school;
  }

  return {
    async get(req, res) {
      const school = await loadSchool(req);
      let activeAcademicYear = null;
      if (school.activeAcademicYearId) {
        activeAcademicYear = await AcademicYearModel.findOne({
          _id: school.activeAcademicYearId,
          schoolId: req.auth.schoolId,
        }).select('name startDate endDate');
      }
      res.json({
        success: true,
        message: 'School settings retrieved',
        data: {
          school: {
            _id: String(school._id),
            name: school.name,
            address: school.address || '',
            phone: school.phone || '',
            email: school.email || '',
            timezone: school.timezone,
          },
          activeAcademicYear: activeAcademicYear ? {
            _id: String(activeAcademicYear._id),
            name: activeAcademicYear.name,
            startDate: activeAcademicYear.startDate,
            endDate: activeAcademicYear.endDate,
          } : null,
          protectedFields: ['timezone', 'activeAcademicYearId', 'identity', 'ownership', 'securityConfiguration'],
        },
      });
    },

    async update(req, res) {
      const parsed = updateSchema.safeParse(req.body);
      if (!parsed.success) throw new AppError(400, 'Invalid request body');
      if (Object.keys(parsed.data).length === 0) throw new AppError(400, 'At least one editable field is required');

      const updates = { ...parsed.data };
      const unset = {};
      if (updates.email === '') {
        delete updates.email;
        unset.email = '';
      }
      const operation = {};
      if (Object.keys(updates).length > 0) operation.$set = updates;
      if (Object.keys(unset).length > 0) operation.$unset = unset;
      if (Object.keys(operation).length === 0) throw new AppError(400, 'At least one editable field is required');
      const school = await SchoolModel.findOneAndUpdate(
        { _id: req.auth.schoolId },
        operation,
        { new: true, runValidators: true }
      );
      if (!school) throw new AppError(404, 'School not found');
      res.json({
        success: true,
        message: 'School settings updated',
        data: {
          school: {
            _id: String(school._id),
            name: school.name,
            address: school.address || '',
            phone: school.phone || '',
            email: school.email || '',
            timezone: school.timezone,
          },
        },
      });
    },
  };
}
