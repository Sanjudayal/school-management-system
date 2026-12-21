import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AttendancePage from './AttendancePage.jsx';
import { listClassGroups } from '../academics/academicsApi.js';
import { getAttendanceRegister, submitAttendanceRegister } from './attendanceApi.js';
import { createAttendanceController } from '../../../../server/src/modules/attendance/attendance.controller.js';

vi.mock('../academics/academicsApi.js', () => ({
  listClassGroups: vi.fn(),
}));

vi.mock('./attendanceApi.js', () => ({
  getAttendanceRegister: vi.fn(),
  submitAttendanceRegister: vi.fn(),
}));

const register = {
  classGroup: { _id: 'class-1', gradeName: '5', section: null, academicYearId: 'year-1' },
  academicYear: { _id: 'year-1', name: '2026-2027', startDate: '2026-04-01', endDate: '2027-03-31' },
  attendanceDate: '2026-12-21',
  readOnly: false,
  eligibleCount: 2,
  counts: { total: 2, present: 0, absent: 0, late: 0, leave: 0, unmarked: 2 },
  items: [
    { studentId: 'student-1', enrollmentId: 'enrollment-1', admissionNumber: 'STU-1', name: 'Student One', status: null, existing: null, readOnly: false },
    { studentId: 'student-2', enrollmentId: 'enrollment-2', admissionNumber: 'STU-2', name: 'Student Two', status: null, existing: null, readOnly: false },
  ],
};

describe('AttendancePage critical workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T00:00:00.000Z'));
    listClassGroups.mockResolvedValue({ items: [{ _id: 'class-1', gradeName: '5', section: null }] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads a register and supports Mark All Present without marking absent', async () => {
    getAttendanceRegister.mockResolvedValue(register);
    render(<AttendancePage />);

    expect(await screen.findByText('Student One')).toBeInTheDocument();
    expect(screen.getByText(/Unmarked 2/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /mark all present/i }));
    expect(screen.getByText(/Present 2/i)).toBeInTheDocument();
  });

  it('rejects an incomplete register and submits a complete register', async () => {
    getAttendanceRegister.mockResolvedValue(register);
    submitAttendanceRegister.mockResolvedValue({});
    render(<AttendancePage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: /save register/i }));
    expect(await screen.findByText(/every eligible student must be marked/i)).toBeInTheDocument();
    expect(submitAttendanceRegister).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /mark all present/i }));
    fireEvent.click(screen.getByRole('button', { name: /save register/i }));
    await waitFor(() => expect(submitAttendanceRegister).toHaveBeenCalledWith({
      classGroupId: 'class-1',
      attendanceDate: '2026-12-21',
      entries: [
        { studentEnrollmentId: 'enrollment-1', status: 'present', expectedRevision: 0 },
        { studentEnrollmentId: 'enrollment-2', status: 'present', expectedRevision: 0 },
      ],
    }));
  });

  it('shows stale conflict feedback and does not blindly retry', async () => {
    getAttendanceRegister.mockResolvedValue({
      ...register,
      items: [{ ...register.items[0], status: 'present', existing: { revision: 1 } }, register.items[1]],
    });
    submitAttendanceRegister.mockRejectedValue({
      response: { status: 409, data: { message: 'The attendance register changed. Refresh and retry.' } },
    });
    render(<AttendancePage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: /mark all present/i }));
    fireEvent.click(screen.getByRole('button', { name: /save register/i }));
    expect(await screen.findByText(/attendance register changed/i)).toBeInTheDocument();
    expect(submitAttendanceRegister).toHaveBeenCalledTimes(1);
  });

  it('renders actual same-day transfer retrieval as read-only and submits only the writable roster', async () => {
    const schoolId = '507f1f77bcf86cd799439011';
    const classGroupId = '507f1f77bcf86cd799439012';
    const academicYearId = '507f1f77bcf86cd799439016';
    const transferStudentId = '507f1f77bcf86cd799439023';
    const writableStudentId = '507f1f77bcf86cd799439026';
    const destinationEnrollmentId = '507f1f77bcf86cd799439014';
    const writableEnrollmentId = '507f1f77bcf86cd799439024';
    const attendanceDate = '2026-12-21';
    const school = { _id: schoolId, timezone: 'Asia/Kolkata', activeAcademicYearId: academicYearId };
    const year = {
      _id: academicYearId,
      name: '2026-2027',
      startDate: new Date('2026-04-01T00:00:00.000Z'),
      endDate: new Date('2027-03-31T00:00:00.000Z'),
    };
    const destinationClass = {
      _id: classGroupId,
      schoolId,
      academicYearId,
      gradeName: '7',
      section: 'A',
    };
    const oldRecord = {
      _id: '507f1f77bcf86cd799439013',
      schoolId,
      classGroupId: '507f1f77bcf86cd799439025',
      attendanceDate,
      studentId: transferStudentId,
      studentEnrollmentId: '507f1f77bcf86cd799439022',
      status: 'leave',
      revision: 0,
      markedBy: '507f1f77bcf86cd799439018',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const enrollments = [
      {
        _id: destinationEnrollmentId,
        studentId: transferStudentId,
        enrollmentDate: new Date('2026-12-21T00:00:00.000Z'),
      },
      {
        _id: writableEnrollmentId,
        studentId: writableStudentId,
        enrollmentDate: new Date('2026-04-01T00:00:00.000Z'),
      },
    ];
    const students = [
      { _id: transferStudentId, admissionNumber: 'STU-1', name: 'Transferred Student', isActive: true },
      { _id: writableStudentId, admissionNumber: 'STU-2', name: 'Other Student', isActive: true },
    ];
    listClassGroups.mockResolvedValue({
      items: [{ _id: classGroupId, gradeName: '7', section: 'A' }],
    });
    const modelQuery = (value) => {
      const result = {
        select: vi.fn(() => result),
        sort: vi.fn(() => result),
        lean: vi.fn(() => result),
        session: vi.fn(() => result),
        then(resolve, reject) {
          return Promise.resolve(value).then(resolve, reject);
        },
      };
      return result;
    };
    const controller = createAttendanceController({
      SchoolModel: { findById: vi.fn(() => modelQuery(school)) },
      ClassGroupModel: { findOne: vi.fn(() => modelQuery(destinationClass)) },
      AcademicYearModel: { findOne: vi.fn(() => modelQuery(year)) },
      StudentEnrollmentModel: { find: vi.fn(() => modelQuery(enrollments)) },
      StudentModel: {
        find: vi.fn((filter) => modelQuery(students.filter((student) => filter._id.$in.includes(student._id)))),
      },
      AttendanceModel: {
        find: vi.fn((filter) => modelQuery([oldRecord].filter((record) => (
          String(record.schoolId) === String(filter.schoolId)
          && record.attendanceDate === filter.attendanceDate
          && (
            !filter.classGroupId
            || String(record.classGroupId) === String(filter.classGroupId)
          )
          && (
            !filter.studentId?.$in
            || filter.studentId.$in.includes(record.studentId)
          )
        )))),
      },
    });
    getAttendanceRegister.mockImplementation(async (params) => {
      const res = { json(body) { this.body = body; } };
      await controller.listRegister({
        auth: { schoolId, userId: 'admin', role: 'admin' },
        query: params,
      }, res);
      return res.body.data;
    });
    submitAttendanceRegister.mockResolvedValue({});
    render(<AttendancePage />);

    expect(await screen.findByText('Transferred Student')).toBeInTheDocument();
    expect(screen.getByText('Leave', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Already recorded')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Attendance status for Transferred Student' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Attendance status for Other Student' })).toBeInTheDocument();
    expect(screen.getByText(/Total 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Editable 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Read-only 1/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /mark all present/i }));
    expect(screen.getByText(/Present 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Leave 1/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save register/i }));
    await waitFor(() => expect(submitAttendanceRegister).toHaveBeenCalledWith(expect.objectContaining({
      entries: [
        { studentEnrollmentId: writableEnrollmentId, status: 'present', expectedRevision: 0 },
      ],
    })));
    expect(getAttendanceRegister).toHaveBeenCalledWith({
      classGroupId,
      attendanceDate,
    });
  });

  it('shows a register with no writable students as read-only', async () => {
    getAttendanceRegister.mockResolvedValue({
      ...register,
      eligibleCount: 0,
      items: [{
        ...register.items[0],
        status: 'leave',
        alreadyRecorded: true,
        readOnly: true,
      }],
    });
    render(<AttendancePage />);

    await screen.findByText('Student One');
    expect(screen.getByText('No writable students. Attendance shown here has already been recorded.')).toBeInTheDocument();
    expect(screen.getByText('Already recorded')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mark all present/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save register/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Attendance status for Student One' })).not.toBeInTheDocument();
  });
});
