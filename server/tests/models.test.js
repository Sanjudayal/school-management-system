import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { AcademicYear } from '../src/modules/academics/academicYear.model.js';
import { School } from '../src/modules/schools/school.model.js';
import { User } from '../src/modules/users/user.model.js';
import { Teacher } from '../src/modules/teachers/teacher.model.js';
import { ClassGroup } from '../src/modules/academics/classGroup.model.js';

describe('School, AcademicYear, and User models', () => {
  it('applies school defaults and validates the IANA timezone', async () => {
    const school = new School({ name: '  Example School  ' });

    expect(school.name).toBe('Example School');
    expect(school.timezone).toBe('Asia/Kolkata');
    await expect(school.validate()).resolves.toBeUndefined();

    school.timezone = 'Not/A_Timezone';
    await expect(school.validate()).rejects.toHaveProperty('errors.timezone');
  });

  it('normalizes academic year names and requires the end date to follow the start date', async () => {
    const academicYear = new AcademicYear({
      schoolId: new mongoose.Types.ObjectId(),
      name: '  2025-2026  ',
      startDate: new Date('2025-04-01T00:00:00.000Z'),
      endDate: new Date('2025-03-31T00:00:00.000Z'),
      isActive: true,
    });

    expect(academicYear.name).toBe('2025-2026');
    await expect(academicYear.validate()).rejects.toHaveProperty('errors.endDate');
  });

  it('normalizes user email, enforces roles, and omits the password hash from objects', async () => {
    const user = new User({
      schoolId: new mongoose.Types.ObjectId(),
      name: 'Administrator',
      email: ' Admin@Example.COM ',
      passwordHash: '$2b$12$placeholder',
      role: 'admin',
    });

    expect(user.email).toBe('admin@example.com');
    expect(user.isActive).toBe(true);
    expect(user.mustChangePassword).toBe(false);
    expect(user.authVersion).toBe(0);
    await expect(user.validate()).resolves.toBeUndefined();
    expect(user.toJSON()).not.toHaveProperty('passwordHash');
    expect(user.toObject()).not.toHaveProperty('passwordHash');
    expect(User.schema.path('passwordHash').options.select).toBe(false);

    user.role = 'owner';
    await expect(user.validate()).rejects.toHaveProperty('errors.role');
  });

  it('declares school-scoped unique indexes, including one active year per school', () => {
    const academicYearIndexes = AcademicYear.schema.indexes();
    const userIndexes = User.schema.indexes();

    expect(academicYearIndexes).toContainEqual([
      { schoolId: 1, name: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(academicYearIndexes).toContainEqual([
      { schoolId: 1 },
      expect.objectContaining({
        unique: true,
        partialFilterExpression: { isActive: true },
      }),
    ]);
    expect(userIndexes).toContainEqual([
      { schoolId: 1, email: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });

  it('validates teacher employment profiles and school-scoped unique indexes', async () => {
    const teacher = new Teacher({
      schoolId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      employeeId: ' emp-101 ',
      qualification: 'M.Sc.',
      phone: '9876543210',
      joiningDate: new Date('2025-04-01T00:00:00.000Z'),
    });

    expect(teacher.employeeId).toBe('EMP-101');
    expect(teacher.employmentStatus).toBe('active');
    await expect(teacher.validate()).resolves.toBeUndefined();
    expect(Teacher.schema.indexes()).toContainEqual([
      { schoolId: 1, employeeId: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });

  it('normalizes class grades and optional sections with a compound uniqueness index', async () => {
    const sectioned = new ClassGroup({
      schoolId: new mongoose.Types.ObjectId(),
      academicYearId: new mongoose.Types.ObjectId(),
      gradeName: '  Class   6  ',
      gradeNameNormalized: 'class   6',
      section: '  a ',
      sectionNormalized: 'a',
    });

    expect(sectioned.gradeName).toBe('Class   6');
    expect(sectioned.section).toBe('A');
    await expect(sectioned.validate()).resolves.toBeUndefined();
    expect(ClassGroup.schema.indexes()).toContainEqual([
      { schoolId: 1, academicYearId: 1, gradeNameNormalized: 1, sectionNormalized: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });
});
