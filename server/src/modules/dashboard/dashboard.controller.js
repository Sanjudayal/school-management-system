import { z } from 'zod';
import { AppError } from '../../utils/AppError.js';
import { School } from '../schools/school.model.js';
import { AcademicYear } from '../academics/academicYear.model.js';
import { ClassGroup } from '../academics/classGroup.model.js';
import { StudentEnrollment } from '../students/studentEnrollment.model.js';
import { Student } from '../students/student.model.js';
import { Teacher } from '../teachers/teacher.model.js';
import { Attendance } from '../attendance/attendance.model.js';
import { FeeRecord } from '../fees/feeRecord.model.js';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource ID');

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

function dateOnlyToNumber(value) {
  return Number(value.replace(/-/g, ''));
}

function safeAdd(total, value) {
  const next = total + value;
  if (!Number.isSafeInteger(next)) throw new AppError(500, 'Financial aggregate exceeds safe integer range');
  return next;
}

export function createDashboardController({
  SchoolModel = School,
  AcademicYearModel = AcademicYear,
  ClassGroupModel = ClassGroup,
  StudentEnrollmentModel = StudentEnrollment,
  StudentModel = Student,
  TeacherModel = Teacher,
  AttendanceModel = Attendance,
  FeeRecordModel = FeeRecord,
} = {}) {
  async function loadContext(req) {
    const school = await SchoolModel.findById(req.auth.schoolId).select('name timezone activeAcademicYearId');
    if (!school) throw new AppError(404, 'School not found');
    const timezone = school.timezone || 'Asia/Kolkata';
    const today = localToday(timezone);
    let academicYear = null;
    if (school.activeAcademicYearId) {
      academicYear = await AcademicYearModel.findOne({
        _id: school.activeAcademicYearId,
        schoolId: req.auth.schoolId,
      }).select('name startDate endDate');
    }
    return { school, timezone, today, academicYear };
  }

  return {
    async admin(req, res) {
      const { school, timezone, today, academicYear } = await loadContext(req);
      if (!academicYear) {
        res.json({
          success: true,
          message: 'Admin dashboard retrieved',
          data: {
            scope: 'school',
            school: { _id: String(school._id), name: school.name, timezone },
            academicYear: null,
            activeStudents: 0,
            activeTeachers: 0,
            classGroups: 0,
            attendance: {
              date: today,
              statusCounts: { present: 0, absent: 0, late: 0, leave: 0 },
              markedRecords: 0,
              eligibleStudents: 0,
              markingProgressPercent: null,
              markingProgress: { markedStudents: 0, eligibleStudents: 0, percent: null },
              percentageDefinition: 'Percentage is not available when no active academic year or no marked records exist.',
            },
            fees: {
              academicYearId: null,
              scope: 'active_academic_year',
              totalObligationPaise: 0,
              effectivePaidPaise: 0,
              outstandingPaise: 0,
              overdueObligationCount: 0,
              overdueAmountPaise: 0,
            },
          },
        });
        return;
      }

      const yearId = academicYear._id;
      const [activeEnrollments, activeTeachers, classCount, attendanceRows, feeRows] = await Promise.all([
        StudentEnrollmentModel.find({
          schoolId: req.auth.schoolId,
          academicYearId: yearId,
          status: 'active',
        }).select('_id studentId enrollmentDate').lean(),
        TeacherModel.countDocuments({
          schoolId: req.auth.schoolId,
          employmentStatus: 'active',
        }),
        ClassGroupModel.countDocuments({
          schoolId: req.auth.schoolId,
          academicYearId: yearId,
        }),
        AttendanceModel.find({
          schoolId: req.auth.schoolId,
          academicYearId: yearId,
          attendanceDate: today,
        }).select('status studentId').lean(),
        FeeRecordModel.find({
          schoolId: req.auth.schoolId,
          academicYearId: yearId,
        }).select('totalAmount outstandingBalance dueDate').lean(),
      ]);
      const commencedEnrollments = activeEnrollments.filter((enrollment) => {
        if (!enrollment.enrollmentDate) return false;
        const start = new Date(enrollment.enrollmentDate).toISOString().slice(0, 10);
        return dateOnlyToNumber(start) <= dateOnlyToNumber(today);
      });
      const commencedStudentIds = commencedEnrollments.map((enrollment) => enrollment.studentId);
      const activeStudents = commencedStudentIds.length > 0
        ? await StudentModel.find({
            _id: { $in: commencedStudentIds },
            schoolId: req.auth.schoolId,
            isActive: true,
          }).select('_id').lean()
        : [];
      const activeStudentIds = new Set(activeStudents.map((student) => String(student._id)));
      const eligibleEnrollments = commencedEnrollments.filter(
        (enrollment) => activeStudentIds.has(String(enrollment.studentId))
      );
      const eligibleStudentIdsSet = new Set(
        eligibleEnrollments.map((enrollment) => String(enrollment.studentId))
      );
      const eligibleCount = eligibleStudentIdsSet.size;
      const statusCounts = { present: 0, absent: 0, late: 0, leave: 0 };
      const markedStudentIds = new Set();
      const eligibleStudentIds = eligibleStudentIdsSet;
      for (const record of attendanceRows) {
        if (!eligibleStudentIds.has(String(record.studentId))) continue;
        if (statusCounts[record.status] !== undefined) statusCounts[record.status] += 1;
        if (record.studentId) markedStudentIds.add(String(record.studentId));
      }
      const markedCount = markedStudentIds.size;
      const progressPercent = eligibleCount > 0
        ? Math.round((Math.min(markedCount, eligibleCount) / eligibleCount) * 100)
        : null;

      let totalObligation = 0;
      let effectivePaid = 0;
      let outstanding = 0;
      let overdueCount = 0;
      let overdueAmount = 0;
      for (const fee of feeRows) {
        const feeOutstanding = Number(fee.outstandingBalance) || 0;
        const feeTotal = Number(fee.totalAmount) || 0;
        if (!Number.isSafeInteger(feeTotal) || !Number.isSafeInteger(feeOutstanding)) {
          throw new AppError(500, 'Financial aggregate exceeds safe integer range');
        }
        totalObligation = safeAdd(totalObligation, feeTotal);
        outstanding = safeAdd(outstanding, feeOutstanding);
        effectivePaid = safeAdd(effectivePaid, Math.max(0, feeTotal - feeOutstanding));
        if (
          feeOutstanding > 0 &&
          typeof fee.dueDate === 'string' &&
          dateOnlyToNumber(fee.dueDate) < dateOnlyToNumber(today)
        ) {
          overdueCount += 1;
          overdueAmount = safeAdd(overdueAmount, feeOutstanding);
        }
      }

      res.json({
        success: true,
        message: 'Admin dashboard retrieved',
        data: {
          scope: 'school',
          school: { _id: String(school._id), name: school.name, timezone },
          academicYear: {
            _id: String(yearId),
            name: academicYear.name,
            startDate: academicYear.startDate,
            endDate: academicYear.endDate,
          },
          activeStudents: eligibleCount,
          activeTeachers,
          classGroups: classCount,
          attendance: {
            date: today,
            statusCounts,
            markedRecords: markedCount,
            eligibleStudents: eligibleCount,
            markedStudents: markedCount,
            markingProgressPercent: progressPercent,
            markingProgress: { markedStudents: markedCount, eligibleStudents: eligibleCount, percent: progressPercent },
            percentageDefinition: 'Recorded attendance percentage is not displayed on this dashboard; marking progress is marked eligible students divided by the authoritative same-day eligible roster.',
          },
          fees: {
            academicYearId: String(yearId),
            scope: 'active_academic_year',
            totalObligationPaise: totalObligation,
            effectivePaidPaise: effectivePaid,
            outstandingPaise: outstanding,
            overdueObligationCount: overdueCount,
            overdueAmountPaise: overdueAmount,
          },
        },
      });
    },

    async teacher(req, res) {
      const { school, timezone, today, academicYear } = await loadContext(req);
      if (!academicYear) {
        res.json({
          success: true,
          message: 'Teacher dashboard retrieved',
          data: {
            school: { _id: String(school._id), name: school.name, timezone },
            academicYear: null,
            assignedClasses: [],
            activeStudentCount: 0,
            attendance: { date: today, statusCounts: { present: 0, absent: 0, late: 0, leave: 0 }, markedRecords: 0, eligibleStudents: 0, markingProgressPercent: null, classWise: [] },
          },
        });
        return;
      }

      const teacher = await TeacherModel.findOne({
        schoolId: req.auth.schoolId,
        userId: req.auth.userId,
        employmentStatus: 'active',
      }).select('_id');
      if (!teacher) {
        res.json({
          success: true,
          message: 'Teacher dashboard retrieved',
          data: {
            school: { _id: String(school._id), name: school.name, timezone },
            academicYear: { _id: String(academicYear._id), name: academicYear.name },
            assignedClasses: [],
            activeStudentCount: 0,
            attendance: { date: today, statusCounts: { present: 0, absent: 0, late: 0, leave: 0 }, markedRecords: 0, eligibleStudents: 0, markingProgressPercent: null, classWise: [] },
          },
        });
        return;
      }

      const classes = await ClassGroupModel.find({
        schoolId: req.auth.schoolId,
        academicYearId: academicYear._id,
        classTeacherId: teacher._id,
      }).select('gradeName section').lean();

      const classIds = classes.map((item) => item._id);
      const enrollments = classIds.length > 0
        ? await StudentEnrollmentModel.find({
            schoolId: req.auth.schoolId,
            academicYearId: academicYear._id,
            classGroupId: { $in: classIds },
            status: 'active',
          }).select('studentId classGroupId enrollmentDate').lean()
        : [];
      const commencedEnrollments = enrollments.filter((enrollment) => {
        if (!enrollment.enrollmentDate) return false;
        const start = new Date(enrollment.enrollmentDate).toISOString().slice(0, 10);
        return dateOnlyToNumber(start) <= dateOnlyToNumber(today);
      });
      const studentIds = commencedEnrollments.map((enrollment) => enrollment.studentId);
      const activeStudents = studentIds.length > 0
        ? await StudentModel.find({
            _id: { $in: studentIds },
            schoolId: req.auth.schoolId,
            isActive: true,
          }).select('_id').lean()
        : [];
      const activeStudentIds = new Set(activeStudents.map((student) => String(student._id)));
      const eligibleEnrollments = commencedEnrollments.filter(
        (enrollment) => activeStudentIds.has(String(enrollment.studentId))
      );

      const attendanceRows = eligibleEnrollments.length > 0
        ? await AttendanceModel.find({
            schoolId: req.auth.schoolId,
            academicYearId: academicYear._id,
            attendanceDate: today,
            studentId: { $in: eligibleEnrollments.map((item) => item.studentId) },
          }).select('status studentId studentEnrollmentId classGroupId').lean()
        : [];
      const statusCounts = { present: 0, absent: 0, late: 0, leave: 0 };
      const markedStudentIds = new Set();
      for (const record of attendanceRows) {
        if (markedStudentIds.has(String(record.studentId))) continue;
        markedStudentIds.add(String(record.studentId));
        if (statusCounts[record.status] !== undefined) statusCounts[record.status] += 1;
      }
      const eligibleCount = eligibleEnrollments.length;
      const markedCount = markedStudentIds.size;
      const progressPercent = eligibleCount > 0
        ? Math.round((Math.min(markedCount, eligibleCount) / eligibleCount) * 100)
        : null;

      const classWise = classes.map((item) => {
        const itemEnrollments = eligibleEnrollments.filter(
          (enrollment) => String(enrollment.classGroupId) === String(item._id)
        );
        const itemStudentIds = new Set(itemEnrollments.map((enrollment) => String(enrollment.studentId)));
        const itemAttendanceByStudent = new Map();
        for (const record of attendanceRows) {
          if (
            itemStudentIds.has(String(record.studentId))
            && !itemAttendanceByStudent.has(String(record.studentId))
          ) itemAttendanceByStudent.set(String(record.studentId), record);
        }
        const itemAttendance = [...itemAttendanceByStudent.values()];
        const itemStatuses = { present: 0, absent: 0, late: 0, leave: 0 };
        for (const record of itemAttendance) {
          if (itemStatuses[record.status] !== undefined) itemStatuses[record.status] += 1;
        }
        const percent = itemEnrollments.length > 0
          ? Math.round((Math.min(itemAttendance.length, itemEnrollments.length) / itemEnrollments.length) * 100)
          : null;
        return {
          _id: String(item._id),
          class: item.gradeName,
          section: item.section,
          activeStudentCount: itemEnrollments.length,
          markedRecords: itemAttendance.length,
          markingProgressPercent: percent,
          statusCounts: itemStatuses,
        };
      });

      res.json({
        success: true,
        message: 'Teacher dashboard retrieved',
        data: {
          school: { _id: String(school._id), name: school.name, timezone },
          academicYear: { _id: String(academicYear._id), name: academicYear.name, startDate: academicYear.startDate, endDate: academicYear.endDate },
          assignedClasses: classWise.map((item) => ({
            _id: item._id,
            gradeName: item.class,
            section: item.section,
            activeStudentCount: item.activeStudentCount,
          })),
          activeStudentCount: eligibleCount,
          attendance: {
            date: today,
            statusCounts,
            markedRecords: markedCount,
            eligibleStudents: eligibleCount,
            markingProgressPercent: progressPercent,
            markingProgress: { markedStudents: markedCount, eligibleStudents: eligibleCount, percent: progressPercent },
            classWise,
            percentageDefinition: 'Marking progress is marked eligible students divided by the authoritative same-day eligible roster for the teacher’s currently assigned classes.',
          },
        },
      });
    },
  };
}
