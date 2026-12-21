import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudentsPage from './StudentsPage.jsx';
import {
  createEnrollment,
  createStudent,
  getStudent,
  listStudents,
  transferEnrollment,
  updateEnrollmentStatus,
} from './studentsApi.js';
import { listAcademicYears, listClassGroups } from '../academics/academicsApi.js';

vi.mock('./studentsApi.js', () => ({
  createEnrollment: vi.fn(),
  createStudent: vi.fn(),
  getStudent: vi.fn(),
  listStudents: vi.fn(),
  transferEnrollment: vi.fn(),
  updateEnrollmentStatus: vi.fn(),
  updateStudent: vi.fn(),
  updateStudentStatus: vi.fn(),
}));

vi.mock('../academics/academicsApi.js', () => ({
  listAcademicYears: vi.fn(),
  listClassGroups: vi.fn(),
}));

const student = {
  _id: 'student-1',
  admissionNumber: 'STU-1',
  name: 'Student One',
  dateOfBirth: '2015-01-01T00:00:00.000Z',
  gender: 'female',
  isActive: true,
  phone: null,
  address: null,
  guardianName: null,
  guardianPhone: null,
};
const classGroup = { _id: 'class-1', gradeName: 'Class 5', section: null };
const pagination = { page: 1, limit: 20, total: 1, totalPages: 1 };

function setupList() {
  listStudents.mockResolvedValue({ items: [student], pagination });
  listAcademicYears.mockResolvedValue({ items: [], activeAcademicYearId: 'year-1' });
  listClassGroups.mockResolvedValue({ items: [classGroup], pagination });
}

describe('StudentsPage critical workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupList();
  });

  it('submits new student registration with the selected initial class', async () => {
    createStudent.mockResolvedValue({});
    render(<StudentsPage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: /add student/i }));
    fireEvent.change(screen.getByLabelText('Admission number'), { target: { value: 'STU-2' } });
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Student Two' } });
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '2015-02-02' } });
    fireEvent.change(screen.getByLabelText('Initial class (optional)'), { target: { value: classGroup._id } });
    fireEvent.click(screen.getByRole('button', { name: 'Register student' }));

    await waitFor(() => expect(createStudent).toHaveBeenCalledWith(expect.objectContaining({
      admissionNumber: 'STU-2',
      name: 'Student Two',
      classGroupId: classGroup._id,
    })));
    expect(listStudents).toHaveBeenCalledTimes(2);
  });

  it('submits a student transfer to the selected destination class', async () => {
    getStudent.mockResolvedValue({
      student,
      enrollments: [{ _id: 'enrollment-1', status: 'active', classGroup, academicYear: { name: '2025-2026' } }],
    });
    transferEnrollment.mockResolvedValue({});
    render(<StudentsPage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Transfer' }));
    fireEvent.change(screen.getByLabelText('Destination class'), { target: { value: classGroup._id } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Transfer', exact: true }).at(-1));

    await waitFor(() => expect(transferEnrollment).toHaveBeenCalledWith({
      studentId: student._id,
      expectedCurrentEnrollmentId: 'enrollment-1',
      destinationClassGroupId: classGroup._id,
    }));
    expect(listStudents).toHaveBeenCalledTimes(2);
  });

  it('shows stale-transfer conflict feedback and refreshes the enrollment identifier', async () => {
    getStudent
      .mockResolvedValueOnce({
        student,
        enrollments: [{ _id: 'enrollment-old', status: 'active', classGroup, academicYear: { name: '2025-2026' } }],
      })
      .mockResolvedValueOnce({
        student,
        enrollments: [{ _id: 'enrollment-current', status: 'active', classGroup, academicYear: { name: '2025-2026' } }],
      });
    transferEnrollment.mockRejectedValue({
      response: { status: 409, data: { message: 'The active enrollment changed. Refresh the student details and try again.' } },
    });
    render(<StudentsPage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Transfer' }));
    fireEvent.change(screen.getByLabelText('Destination class'), { target: { value: classGroup._id } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Transfer', exact: true }).at(-1));

    expect(await screen.findByText(/active enrollment changed/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh student details' }));
    await waitFor(() => expect(getStudent).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: 'Refresh student details' })).not.toBeInTheDocument();
  });

  it('exposes an explicit enrollment closure action with a validated reason', async () => {
    getStudent.mockResolvedValue({
      student,
      enrollments: [{ _id: 'enrollment-1', status: 'active', classGroup, academicYear: { name: '2025-2026' } }],
    });
    updateEnrollmentStatus.mockResolvedValue({});
    render(<StudentsPage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Close enrollment' }));
    fireEvent.change(screen.getByLabelText('Closure reason'), { target: { value: 'manual_closure' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Close enrollment', exact: true }).at(-1));

    await waitFor(() => expect(updateEnrollmentStatus).toHaveBeenCalledWith('enrollment-1', 'manual_closure'));
  });
});
