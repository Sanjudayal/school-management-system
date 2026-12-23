import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import AdminOverview from './AdminOverview.jsx';
import TeacherOverview from './TeacherOverview.jsx';

vi.mock('./dashboardApi.js', () => ({
  getAdminDashboard: vi.fn(),
  getTeacherDashboard: vi.fn(),
}));

import { getAdminDashboard, getTeacherDashboard } from './dashboardApi.js';

describe('Milestone 5.5 dashboards', () => {
  it('renders real admin dashboard response values', async () => {
    getAdminDashboard.mockResolvedValue({
      academicYear: { name: '2026-2027' },
      attendance: { date: '2026-12-22', statusCounts: { present: 2, absent: 1, late: 0, leave: 0 }, markedStudents: 3, eligibleStudents: 4, markingProgressPercent: 75 },
      activeStudents: 4,
      activeTeachers: 2,
      classGroups: 3,
      fees: { outstandingPaise: 12500, totalObligationPaise: 50000, effectivePaidPaise: 37500, overdueObligationCount: 1, overdueAmountPaise: 5000 },
    });
    render(<MemoryRouter><AdminOverview /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('4')).toBeInTheDocument());
    expect(screen.getByText(/Marking progress:/)).toBeInTheDocument();
  });

  it('renders the teacher no-assignment empty state', async () => {
    getTeacherDashboard.mockResolvedValue({
      academicYear: { name: '2026-2027' },
      attendance: { date: '2026-12-22', markedRecords: 0, eligibleStudents: 0, markingProgressPercent: null },
      assignedClasses: [],
    });
    render(<MemoryRouter><TeacherOverview /></MemoryRouter>);
    expect(await screen.findByText('No classes assigned')).toBeInTheDocument();
  });
});
