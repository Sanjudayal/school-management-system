import { useEffect, useState } from 'react';
import { CreditCard, Eye, Plus, RotateCcw } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Input from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import {
  createFeeRecord,
  getFeeRecord,
  listEligibleFeeEnrollments,
  listFeeRecords,
  paiseToRupees,
  recordFeePayment,
  reverseFeePayment,
  rupeesToPaise,
} from './feesApi.js';

const statusLabel = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially paid',
  paid: 'Paid',
};

function createIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `fee-payment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function statusBadge(item) {
  const classes = {
    unpaid: 'border-amber-200 bg-amber-50 text-amber-800',
    partially_paid: 'border-sky-200 bg-sky-50 text-sky-800',
    paid: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  };
  return (
    <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${classes[item.status]}`}>
      {statusLabel[item.status]}
      {item.overdue ? ' · Overdue' : ''}
    </span>
  );
}

export default function FeesPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [feeType, setFeeType] = useState('');
  const [overdue, setOverdue] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [eligible, setEligible] = useState([]);
  const [createForm, setCreateForm] = useState({
    studentEnrollmentId: '',
    feeType: 'tuition',
    billingReference: '',
    amountRupees: '',
    effectiveDate: '',
    dueDate: '',
  });
  const [creating, setCreating] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amountRupees: '',
    paymentDate: '',
    paymentMethod: 'cash',
  });
  const [paymentKey, setPaymentKey] = useState('');
  const [paymentFee, setPaymentFee] = useState(null);
  const [paying, setPaying] = useState(false);

  const [reverseOpen, setReverseOpen] = useState(false);
  const [reversePayment, setReversePayment] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);

  async function load(nextPage = pagination.page) {
    setLoading(true);
    setError('');
    try {
      const result = await listFeeRecords({
        page: nextPage,
        limit: 20,
        ...(search ? { search } : {}),
        ...(status ? { status } : {}),
        ...(feeType ? { feeType } : {}),
        ...(overdue ? { overdue } : {}),
      });
      setItems(result.items);
      setPagination(result.pagination);
    } catch (requestError) {
      setItems([]);
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(1);
  }, []);

  async function openCreate() {
    setCreateOpen(true);
    setError('');
    try {
      const result = await listEligibleFeeEnrollments();
      setEligible(result.items);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    }
  }

  async function submitCreate(event) {
    event.preventDefault();
    setCreating(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        studentEnrollmentId: createForm.studentEnrollmentId,
        feeType: createForm.feeType,
        ...(createForm.billingReference ? { billingReference: createForm.billingReference } : {}),
        totalAmount: rupeesToPaise(createForm.amountRupees),
        ...(createForm.effectiveDate ? { effectiveDate: createForm.effectiveDate } : {}),
        dueDate: createForm.dueDate,
      };
      await createFeeRecord(payload);
      setSuccess('Fee obligation created.');
      setCreateOpen(false);
      setCreateForm({
        studentEnrollmentId: '',
        feeType: 'tuition',
        billingReference: '',
        amountRupees: '',
        effectiveDate: '',
        dueDate: '',
      });
      await load(1);
    } catch (requestError) {
      setError(requestError.message || getApiErrorMessage(requestError));
    } finally {
      setCreating(false);
    }
  }

  async function openDetail(id) {
    setDetailOpen(true);
    setDetailLoading(true);
    setError('');
    try {
      const result = await getFeeRecord(id);
      setDetail(result.feeRecord);
    } catch (requestError) {
      setDetail(null);
      setError(getApiErrorMessage(requestError));
    } finally {
      setDetailLoading(false);
    }
  }

  async function refreshDetail(id) {
    const result = await getFeeRecord(id);
    setDetail(result.feeRecord);
  }

  function openPayment(item) {
    setPaymentFee(item);
    setPaymentForm({ amountRupees: '', paymentDate: new Date().toISOString().slice(0, 10), paymentMethod: 'cash' });
    setPaymentKey(createIdempotencyKey());
    setPaymentOpen(true);
  }

  async function submitPayment(event) {
    event.preventDefault();
    setPaying(true);
    setError('');
    setSuccess('');
    try {
      const amountPaid = rupeesToPaise(paymentForm.amountRupees);
      if (amountPaid > paymentFee.outstandingBalance) {
        throw new Error('Payment amount cannot exceed the outstanding balance.');
      }
      await recordFeePayment(paymentFee._id, {
        amountPaid,
        paymentDate: paymentForm.paymentDate,
        paymentMethod: paymentForm.paymentMethod,
        idempotencyKey: paymentKey,
      });
      setSuccess('Payment recorded.');
      setPaymentOpen(false);
      await load(pagination.page);
      if (detailOpen) await refreshDetail(paymentFee._id);
    } catch (requestError) {
      setError(requestError.message || getApiErrorMessage(requestError));
    } finally {
      setPaying(false);
    }
  }

  function openReverse(payment) {
    setReversePayment(payment);
    setReverseReason('');
    setReverseOpen(true);
  }

  async function submitReverse(event) {
    event.preventDefault();
    setReversing(true);
    setError('');
    setSuccess('');
    try {
      await reverseFeePayment(detail._id, reversePayment._id, { reason: reverseReason });
      setSuccess('Payment reversed. The outstanding balance was restored.');
      setReverseOpen(false);
      await refreshDetail(detail._id);
      await load(pagination.page);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setReversing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Fees</h2>
          <p className="mt-1 text-sm text-muted">Manage student fee obligations and payments.</p>
        </div>
        <Button onClick={openCreate}><Plus size={16} />Create fee</Button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <Input label="Search" value={search} placeholder="Name or admission no." onChange={(event) => setSearch(event.target.value)} />
        <label className="text-sm font-semibold text-ink">
          Status
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border bg-white px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partially paid</option>
            <option value="paid">Paid</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-ink">
          Fee type
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border bg-white px-3 text-sm" value={feeType} onChange={(event) => setFeeType(event.target.value)}>
            <option value="">All types</option>
            <option value="tuition">Tuition</option>
            <option value="transport">Transport</option>
            <option value="examination">Examination</option>
            <option value="library">Library</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-ink">
          Overdue
          <select className="mt-2 min-h-11 w-full rounded-lg border border-border bg-white px-3 text-sm" value={overdue} onChange={(event) => setOverdue(event.target.value)}>
            <option value="">Any</option>
            <option value="true">Overdue only</option>
            <option value="false">Not overdue</option>
          </select>
        </label>
        <div className="flex items-end">
          <Button variant="secondary" onClick={() => load(1)} disabled={loading} className="w-full">Apply filters</Button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-white p-8 text-sm text-muted">Loading fees...</div>
      ) : items.length === 0 ? (
        <EmptyState title="No fee records" description="Create a fee obligation for an eligible active student enrollment." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-slate-50 text-xs uppercase text-muted">
              <tr>
                <th className="px-3 py-3">Student</th>
                <th className="px-3 py-3">Class</th>
                <th className="px-3 py-3">Fee</th>
                <th className="px-3 py-3">Total</th>
                <th className="px-3 py-3">Paid</th>
                <th className="px-3 py-3">Outstanding</th>
                <th className="px-3 py-3">Due</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => (
                <tr key={item._id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-3"><p className="font-semibold text-ink">{item.studentName}</p><p className="text-xs text-muted">{item.admissionNumber}</p></td>
                  <td className="px-3 py-3 text-muted">{item.class || '—'}{item.section ? `-${item.section}` : ''}</td>
                  <td className="px-3 py-3"><p className="font-medium capitalize">{item.feeType}</p><p className="text-xs text-muted">{item.billingReference || 'No period'}</p></td>
                  <td className="px-3 py-3">₹{paiseToRupees(item.totalAmount)}</td>
                  <td className="px-3 py-3">₹{paiseToRupees(item.effectivePaidAmount)}</td>
                  <td className="px-3 py-3 font-semibold text-ink">₹{paiseToRupees(item.outstandingBalance)}</td>
                  <td className="px-3 py-3 text-muted">{item.dueDate}</td>
                  <td className="px-3 py-3">{statusBadge(item)}</td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" className="px-3" onClick={() => openDetail(item._id)}><Eye size={15} />View</Button>
                      {item.outstandingBalance > 0 && <Button className="px-3" onClick={() => openPayment(item)}><CreditCard size={15} />Pay</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted">
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={pagination.page <= 1} onClick={() => load(pagination.page - 1)}>Previous</Button>
            <Button variant="secondary" disabled={pagination.page >= pagination.totalPages} onClick={() => load(pagination.page + 1)}>Next</Button>
          </div>
        </div>
      )}

      <Modal open={createOpen} title="Create fee obligation" description="Fees can only be created for an active enrollment in the active academic year." onClose={() => !creating && setCreateOpen(false)}>
        <form onSubmit={submitCreate} className="space-y-4">
          <label className="block text-sm font-semibold text-ink">
            Student and enrollment
            <select required className="mt-2 min-h-11 w-full rounded-lg border border-border bg-white px-3 text-sm" value={createForm.studentEnrollmentId} onChange={(event) => setCreateForm((form) => ({ ...form, studentEnrollmentId: event.target.value }))}>
              <option value="">Select eligible student</option>
              {eligible.map((item) => <option key={item._id} value={item._id}>{item.name} ({item.admissionNumber}) · {item.class || 'Class'}{item.section ? `-${item.section}` : ''}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-ink">
            Fee type
            <select className="mt-2 min-h-11 w-full rounded-lg border border-border bg-white px-3 text-sm" value={createForm.feeType} onChange={(event) => setCreateForm((form) => ({ ...form, feeType: event.target.value }))}>
              <option value="tuition">Tuition</option><option value="transport">Transport</option><option value="examination">Examination</option><option value="library">Library</option><option value="other">Other</option>
            </select>
          </label>
          <Input label="Billing reference (optional)" value={createForm.billingReference} placeholder="April 2026 / Term 1" onChange={(event) => setCreateForm((form) => ({ ...form, billingReference: event.target.value }))} />
          <Input label="Fee amount (INR)" required inputMode="decimal" value={createForm.amountRupees} placeholder="1500.00" onChange={(event) => setCreateForm((form) => ({ ...form, amountRupees: event.target.value }))} />
          <Input label="Effective date" type="date" value={createForm.effectiveDate} onChange={(event) => setCreateForm((form) => ({ ...form, effectiveDate: event.target.value }))} />
          <Input label="Due date" type="date" required value={createForm.dueDate} onChange={(event) => setCreateForm((form) => ({ ...form, dueDate: event.target.value }))} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)} disabled={creating}>Cancel</Button>
            <Button type="submit" loading={creating}>Create fee</Button>
          </div>
        </form>
      </Modal>

      <Modal open={detailOpen} title="Fee details" description="Outstanding balance and permanent payment history." onClose={() => setDetailOpen(false)}>
        {detailLoading ? (
          <p className="text-sm text-muted">Loading fee details...</p>
        ) : detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-muted">Student</p><p className="mt-1 font-semibold text-ink">{detail.studentName}</p><p className="text-xs text-muted">{detail.admissionNumber}</p></div>
              <div><p className="text-muted">Fee</p><p className="mt-1 font-semibold capitalize text-ink">{detail.feeType}</p><p className="text-xs text-muted">{detail.billingReference || 'No period'}</p></div>
              <div><p className="text-muted">Total</p><p className="mt-1 font-semibold text-ink">₹{paiseToRupees(detail.totalAmount)}</p></div>
              <div><p className="text-muted">Outstanding</p><p className="mt-1 font-semibold text-ink">₹{paiseToRupees(detail.outstandingBalance)}</p></div>
              <div><p className="text-muted">Effective paid</p><p className="mt-1 font-semibold text-ink">₹{paiseToRupees(detail.effectivePaidAmount)}</p></div>
              <div><p className="text-muted">Due date</p><p className="mt-1 font-semibold text-ink">{detail.dueDate}</p></div>
            </div>
            <div>{statusBadge(detail)}</div>
            <div className="space-y-2">
              <p className="text-sm font-semibold text-ink">Payment history</p>
              {detail.paymentHistory.length === 0 ? (
                <p className="text-sm text-muted">No payments recorded.</p>
              ) : detail.paymentHistory.map((payment) => (
                <div key={payment._id} className={`rounded-lg border p-3 ${payment.reversed ? 'border-slate-200 bg-slate-50' : 'border-border bg-white'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">₹{paiseToRupees(payment.amountPaid)} · {payment.paymentMethod.replace('_', ' ')}</p>
                      <p className="mt-1 text-xs text-muted">{payment.paymentDate} · {payment.receiptNumber}</p>
                      {payment.reversed && <p className="mt-1 text-xs font-semibold text-slate-600">Reversed: {payment.reversalReason}</p>}
                    </div>
                    {!payment.reversed && <Button type="button" variant="secondary" className="px-3" onClick={() => openReverse(payment)}><RotateCcw size={14} />Reverse</Button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState title="Fee unavailable" description="This fee record could not be loaded." />
        )}
      </Modal>

      <Modal open={paymentOpen} title="Record payment" description={paymentFee ? `Outstanding balance: ₹${paiseToRupees(paymentFee.outstandingBalance)}` : undefined} onClose={() => !paying && setPaymentOpen(false)}>
        <form onSubmit={submitPayment} className="space-y-4">
          <Input label="Payment amount (INR)" required inputMode="decimal" value={paymentForm.amountRupees} onChange={(event) => setPaymentForm((form) => ({ ...form, amountRupees: event.target.value }))} />
          <Input label="Payment date" type="date" required value={paymentForm.paymentDate} onChange={(event) => setPaymentForm((form) => ({ ...form, paymentDate: event.target.value }))} />
          <label className="block text-sm font-semibold text-ink">
            Payment method
            <select className="mt-2 min-h-11 w-full rounded-lg border border-border bg-white px-3 text-sm" value={paymentForm.paymentMethod} onChange={(event) => setPaymentForm((form) => ({ ...form, paymentMethod: event.target.value }))}>
              <option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="upi">UPI</option><option value="cheque">Cheque</option><option value="other">Other</option>
            </select>
          </label>
          <p className="text-xs text-muted">This records an accounting payment. It does not initiate or verify an online refund.</p>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setPaymentOpen(false)} disabled={paying}>Cancel</Button>
            <Button type="submit" loading={paying}>Record payment</Button>
          </div>
        </form>
      </Modal>

      <Modal open={reverseOpen} title="Reverse payment" description="Reversal restores the outstanding balance. It does not automatically refund money." onClose={() => !reversing && setReverseOpen(false)}>
        <form onSubmit={submitReverse} className="space-y-4">
          <Input label="Reversal reason" required value={reverseReason} maxLength={300} placeholder="Explain why this payment is incorrect" onChange={(event) => setReverseReason(event.target.value)} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setReverseOpen(false)} disabled={reversing}>Cancel</Button>
            <Button type="submit" variant="danger" loading={reversing}>Reverse payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
