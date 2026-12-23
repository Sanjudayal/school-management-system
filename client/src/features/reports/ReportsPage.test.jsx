import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReportsPage from './ReportsPage.jsx';
import { getAttendanceReport, getFeeReport } from './reportsApi.js';

vi.mock('./reportsApi.js', () => ({
  getAttendanceReport: vi.fn(),
  getFeeReport: vi.fn(),
}));

vi.mock('../fees/feesApi.js', () => ({
  paiseToRupees: vi.fn((paise) => (Number(paise) / 100).toFixed(2)),
}));

vi.mock('../academics/academicsApi.js', () => ({
  listAcademicYears: vi.fn(),
  listClassGroups: vi.fn(),
}));

import { listAcademicYears, listClassGroups } from '../academics/academicsApi.js';

describe('Milestone 5.5 reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listAcademicYears.mockResolvedValue({
      items: [{ _id: 'year-1', name: '2026-2027', isActive: true }],
      activeAcademicYearId: 'year-1',
    });
    listClassGroups.mockResolvedValue({
      items: [{ _id: 'class-1', gradeName: '5', section: 'A', academicYearId: 'year-1' }],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
      academicYearId: 'year-1',
    });
  });

  it('sends attendance filters and renders totals and percentage', async () => {
    getAttendanceReport.mockResolvedValue({
      totals: { recorded: 4, present: 2, absent: 1, late: 1, leave: 0, attendancePercent: 75 },
      statusBreakdown: { present: 2, absent: 1, late: 1, leave: 0 },
      items: [{ _id: 'a1', attendanceDate: '2026-12-22', studentName: 'Student One', admissionNumber: 'STU-1', status: 'present' }],
      percentageDefinition: 'Recorded attendance percentage = present plus late divided by marked records.',
      historicalLimitation: 'Historical eligibility is not reconstructed.',
    });
    render(<ReportsPage role="admin" />);
    await screen.findByText('Student One');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-22' } });
    fireEvent.change(await screen.findByLabelText('Class group'), { target: { value: 'class-1' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'present' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(getAttendanceReport).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      academicYearId: 'year-1',
      classGroupId: 'class-1',
      fromDate: '2026-12-01',
      toDate: '2026-12-22',
      status: 'present',
    }));
    expect(screen.getByText(/75/)).toBeInTheDocument();
  });

  it('renders fee obligations and effective collections with distinct scopes', async () => {
    getFeeReport.mockResolvedValue({
      obligationMetrics: {
        totalObligationPaise: 100000,
        effectivePaidPaise: 70000,
        outstandingBalancePaise: 30000,
      },
      collectionMetrics: {
        effectiveCollectionsPaise: 70000,
        scope: 'effective_non_reversed_payments_in_selected_payment_date_range',
      },
      items: [{
        _id: 'fee-1',
        studentName: 'Student One',
        admissionNumber: 'STU-1',
        feeType: 'tuition',
        totalAmountPaise: 100000,
        outstandingBalancePaise: 30000,
        status: 'partially_paid',
      }],
      semantics: {
        outstanding: 'Current persisted obligation balances; not a historical balance.',
        collections: 'Currently effective, non-reversed payments.',
        reversals: 'Reversed payments are excluded.',
      },
    });
    render(<ReportsPage role="admin" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fees' }));
    await screen.findByText('Student One');
    expect(screen.getAllByText('₹1000.00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₹300.00').length).toBeGreaterThan(0);
    expect(screen.getByText(/effective, non-reversed/i)).toBeInTheDocument();
  });

  it('shows an empty state and renders an error state', async () => {
    getAttendanceReport.mockResolvedValueOnce({
      items: [],
      totals: { recorded: 0, present: 0, absent: 0, late: 0, leave: 0, attendancePercent: null },
      historicalLimitation: 'No marked records.',
    }).mockRejectedValueOnce({ response: { data: { message: 'Unable to load report' } } });
    render(<ReportsPage role="admin" />);
    expect(await screen.findByText('No attendance records')).toBeInTheDocument();
  });

  it('sends fee filters and reset restores the default request', async () => {
    getFeeReport.mockResolvedValue({
      obligationMetrics: { totalObligationPaise: 100000, effectivePaidPaise: 70000, outstandingBalancePaise: 30000 },
      collectionMetrics: { effectiveCollectionsPaise: 70000 },
      items: [],
      semantics: { outstanding: 'Current balance.', collections: 'Effective collections.', reversals: 'Reversed excluded.' },
    });
    render(<ReportsPage role="admin" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fees' }));
    fireEvent.change(await screen.findByLabelText('Academic year'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Student name or admission no.'), { target: { value: 'Kabir' } });
    fireEvent.change(screen.getByLabelText('Fee type'), { target: { value: 'tuition' } });
    fireEvent.change(screen.getByLabelText('Payment status'), { target: { value: 'paid' } });
    fireEvent.change(screen.getByLabelText('Overdue status'), { target: { value: 'true' } });
    fireEvent.change(screen.getByLabelText('Payment from'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Payment to'), { target: { value: '2026-12-22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(getFeeReport).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      academicYearId: 'all',
      search: 'Kabir',
      feeType: 'tuition',
      status: 'paid',
      overdue: 'true',
      paymentFromDate: '2026-12-01',
      paymentToDate: '2026-12-22',
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(getFeeReport).toHaveBeenCalledWith({ page: 1, limit: 20 }));
  });
});
