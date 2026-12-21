import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FeesPage from './FeesPage.jsx';
import {
  createFeeRecord,
  getFeeRecord,
  listEligibleFeeEnrollments,
  listFeeRecords,
  recordFeePayment,
  reverseFeePayment,
} from './feesApi.js';

vi.mock('./feesApi.js', () => ({
  createFeeRecord: vi.fn(),
  getFeeRecord: vi.fn(),
  listEligibleFeeEnrollments: vi.fn(),
  listFeeRecords: vi.fn(),
  paiseToRupees: vi.fn((paise) => (paise / 100).toFixed(2)),
  recordFeePayment: vi.fn(),
  reverseFeePayment: vi.fn(),
  rupeesToPaise: vi.fn((value) => {
    const [rupees, fraction = ''] = String(value).split('.');
    const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(paise) || paise <= 0) throw new Error('Invalid amount');
    return paise;
  }),
}));

const pagination = { page: 1, limit: 20, total: 1, totalPages: 1 };
const fee = {
  _id: 'fee-1',
  studentName: 'Student One',
  admissionNumber: 'STU-1',
  class: '5',
  section: null,
  feeType: 'tuition',
  billingReference: 'APRIL-2026',
  totalAmount: 100000,
  effectivePaidAmount: 25000,
  outstandingBalance: 75000,
  dueDate: '2026-04-15',
  status: 'partially_paid',
  overdue: false,
  paymentHistory: [],
};

describe('FeesPage critical workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listFeeRecords.mockResolvedValue({ items: [fee], pagination });
  });

  it('creates a fee obligation with the backend paise contract', async () => {
    listEligibleFeeEnrollments.mockResolvedValue({
      items: [{ _id: 'enrollment-1', studentId: 'student-1', admissionNumber: 'STU-1', name: 'Student One', class: '5', section: null }],
    });
    createFeeRecord.mockResolvedValue({ feeRecord: { _id: 'fee-1', status: 'unpaid', outstandingBalance: 100000 } });
    render(<FeesPage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: /create fee/i }));
    await screen.findByRole('option', { name: /Student One \(STU-1\)/ });
    fireEvent.change(screen.getByLabelText('Student and enrollment'), { target: { value: 'enrollment-1' } });
    fireEvent.change(screen.getByLabelText('Billing reference (optional)'), { target: { value: 'APRIL-2026' } });
    fireEvent.change(screen.getByLabelText('Fee amount (INR)'), { target: { value: '1000.00' } });
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-04-15' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Create fee' }).at(-1));

    await waitFor(() => expect(createFeeRecord).toHaveBeenCalledWith({
      studentEnrollmentId: 'enrollment-1',
      feeType: 'tuition',
      billingReference: 'APRIL-2026',
      totalAmount: 100000,
      dueDate: '2026-04-15',
    }));
  });

  it('renders detail and payment history and records a partial payment', async () => {
    getFeeRecord
      .mockResolvedValueOnce({
        feeRecord: {
          ...fee,
          paymentHistory: [{
            _id: 'payment-1',
            amountPaid: 25000,
            paymentDate: '2026-04-10',
            paymentMethod: 'upi',
            receiptNumber: 'FEE-2026-000001',
            reversed: false,
            reversedAt: null,
          }],
        },
      })
      .mockResolvedValueOnce({
        feeRecord: {
          ...fee,
          effectivePaidAmount: 50000,
          outstandingBalance: 50000,
          paymentHistory: [
            { _id: 'payment-2', amountPaid: 25000, paymentDate: '2026-04-11', paymentMethod: 'upi', receiptNumber: 'FEE-2026-000002', reversed: false },
            { _id: 'payment-1', amountPaid: 25000, paymentDate: '2026-04-10', paymentMethod: 'upi', receiptNumber: 'FEE-2026-000001', reversed: false },
          ],
        },
      });
    recordFeePayment.mockResolvedValue({ payment: { _id: 'payment-2', receiptNumber: 'FEE-2026-000002' } });
    render(<FeesPage />);

    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(await screen.findByText(/FEE-2026-000001/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pay' }));
    fireEvent.change(screen.getByLabelText('Payment amount (INR)'), { target: { value: '250.00' } });
    fireEvent.change(screen.getByLabelText('Payment date'), { target: { value: '2026-04-11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));

    await waitFor(() => expect(recordFeePayment).toHaveBeenCalledWith('fee-1', expect.objectContaining({
      amountPaid: 25000,
      paymentDate: '2026-04-11',
      paymentMethod: 'cash',
      idempotencyKey: expect.any(String),
    })));
  });

  it('prevents overpayment and displays the server conflict feedback', async () => {
    recordFeePayment.mockRejectedValue({
      response: { status: 409, data: { message: 'Payment exceeds the outstanding balance' } },
    });
    render(<FeesPage />);
    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: 'Pay' }));
    fireEvent.change(screen.getByLabelText('Payment amount (INR)'), { target: { value: '750.01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));

    expect(await screen.findByText(/cannot exceed the outstanding balance/i)).toBeInTheDocument();
    expect(recordFeePayment).not.toHaveBeenCalled();
  });

  it('retries an ambiguous payment failure with the same idempotency key and prevents duplicate submission', async () => {
    recordFeePayment
      .mockRejectedValueOnce({ request: {} })
      .mockResolvedValueOnce({ payment: { _id: 'payment-2', receiptNumber: 'FEE-2026-000002' } });
    render(<FeesPage />);
    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: 'Pay' }));
    fireEvent.change(screen.getByLabelText('Payment amount (INR)'), { target: { value: '250.00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    await screen.findByText(/unable to reach the backend/i);

    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    await waitFor(() => expect(recordFeePayment).toHaveBeenCalledTimes(2));
    const firstKey = recordFeePayment.mock.calls[0][1].idempotencyKey;
    const secondKey = recordFeePayment.mock.calls[1][1].idempotencyKey;
    expect(secondKey).toBe(firstKey);
  });

  it('requires reversal confirmation and refreshes the fee after reversal', async () => {
    getFeeRecord
      .mockResolvedValueOnce({
        feeRecord: {
          ...fee,
          paymentHistory: [{ _id: 'payment-1', amountPaid: 25000, paymentDate: '2026-04-10', paymentMethod: 'upi', receiptNumber: 'FEE-2026-000001', reversed: false }],
        },
      })
      .mockResolvedValueOnce({
        feeRecord: {
          ...fee,
          effectivePaidAmount: 0,
          outstandingBalance: 100000,
          status: 'unpaid',
          paymentHistory: [{ _id: 'payment-1', amountPaid: 25000, paymentDate: '2026-04-10', paymentMethod: 'upi', receiptNumber: 'FEE-2026-000001', reversed: true, reversalReason: 'Incorrect entry' }],
        },
      });
    reverseFeePayment.mockResolvedValue({ reversed: true });
    render(<FeesPage />);
    await screen.findByText('Student One');
    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse' }));
    fireEvent.change(screen.getByLabelText('Reversal reason'), { target: { value: 'Incorrect entry' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reverse payment' }));

    await waitFor(() => expect(reverseFeePayment).toHaveBeenCalledWith('fee-1', 'payment-1', { reason: 'Incorrect entry' }));
    expect(await screen.findByText(/incorrect entry/i)).toBeInTheDocument();
  });
});
