import { useEffect, useRef, useState } from 'react';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { getAttendanceReport, getFeeReport } from './reportsApi.js';
import { paiseToRupees } from '../fees/feesApi.js';
import { listAcademicYears, listClassGroups } from '../academics/academicsApi.js';

const attendanceEmpty = {
  academicYearId: '',
  classGroupId: '',
  fromDate: '',
  toDate: '',
  status: '',
  page: 1,
  limit: 20,
};

const feeEmpty = {
  academicYearId: '',
  classGroupId: '',
  search: '',
  feeType: '',
  status: '',
  overdue: '',
  paymentFromDate: '',
  paymentToDate: '',
  page: 1,
  limit: 20,
};

function classLabel(item) {
  return `${item.gradeName}${item.section ? ` - ${item.section}` : ''}`;
}

export default function ReportsPage({ role = 'admin' }) {
  const [tab, setTab] = useState('attendance');
  const [attendance, setAttendance] = useState(null);
  const [fees, setFees] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [years, setYears] = useState([]);
  const [attendanceClasses, setAttendanceClasses] = useState([]);
  const [feeClasses, setFeeClasses] = useState([]);
  const [attendanceFilters, setAttendanceFilters] = useState(attendanceEmpty);
  const [feeFilters, setFeeFilters] = useState(feeEmpty);
  const requestVersion = useRef(0);

  async function loadAttendance(params = attendanceFilters) {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const query = { page: params.page, limit: params.limit };
      if (params.academicYearId) query.academicYearId = params.academicYearId;
      if (params.classGroupId) query.classGroupId = params.classGroupId;
      if (params.fromDate) query.fromDate = params.fromDate;
      if (params.toDate) query.toDate = params.toDate;
      if (params.status) query.status = params.status;
      const result = await getAttendanceReport(query);
      if (requestVersion.current === version) setAttendance(result);
    } catch (caught) {
      if (requestVersion.current === version) setError(getApiErrorMessage(caught));
    } finally {
      if (requestVersion.current === version) setLoading(false);
    }
  }

  async function loadFees(params = feeFilters) {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const query = { page: params.page, limit: params.limit };
      if (params.academicYearId) query.academicYearId = params.academicYearId;
      if (params.classGroupId) query.classGroupId = params.classGroupId;
      if (params.search) query.search = params.search;
      if (params.feeType) query.feeType = params.feeType;
      if (params.status) query.status = params.status;
      if (params.overdue) query.overdue = params.overdue;
      if (params.paymentFromDate) query.paymentFromDate = params.paymentFromDate;
      if (params.paymentToDate) query.paymentToDate = params.paymentToDate;
      const result = await getFeeReport(query);
      if (requestVersion.current === version) setFees(result);
    } catch (caught) {
      if (requestVersion.current === version) setError(getApiErrorMessage(caught));
    } finally {
      if (requestVersion.current === version) setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        const yearResult = await listAcademicYears();
        if (!active) return;
        setYears(yearResult.items);
        const defaultYear = yearResult.activeAcademicYearId || yearResult.items[0]?._id || '';
        setAttendanceFilters((current) => ({ ...current, academicYearId: current.academicYearId || defaultYear }));
        setFeeFilters((current) => ({ ...current, academicYearId: current.academicYearId || '' }));

        const classResult = await listClassGroups({
          academicYearId: defaultYear || undefined,
          limit: 100,
        });
        if (active) setAttendanceClasses(classResult.items);

        if (role === 'admin') {
          const allClassResults = await Promise.all(
            yearResult.items.map((year) => listClassGroups({ academicYearId: year._id, limit: 100 }))
          );
          if (active) {
            const unique = new Map();
            allClassResults.forEach((result) => result.items.forEach((item) => {
              unique.set(item._id, item);
            }));
            setFeeClasses([...unique.values()]);
          }
        }
      } catch (caught) {
        if (active) setError(getApiErrorMessage(caught));
      }
    }
    loadOptions();
    return () => { active = false; };
  }, [role]);

  useEffect(() => {
    if (tab === 'attendance') loadAttendance(attendanceFilters);
    else if (role === 'admin') loadFees(feeFilters);
  }, [tab]);

  async function changeAttendanceYear(yearId) {
    setAttendanceFilters((current) => ({ ...current, academicYearId: yearId, classGroupId: '', page: 1 }));
    try {
      const result = await listClassGroups({ academicYearId: yearId || undefined, limit: 100 });
      setAttendanceClasses(result.items);
    } catch (caught) {
      setError(getApiErrorMessage(caught));
    }
  }

  async function changeFeeYear(yearId) {
    setFeeFilters((current) => ({ ...current, academicYearId: yearId, classGroupId: '', page: 1 }));
    if (yearId === 'all') {
      const allClassResults = await Promise.all(
        years.map((year) => listClassGroups({ academicYearId: year._id, limit: 100 }))
      );
      const unique = new Map();
      allClassResults.forEach((result) => result.items.forEach((item) => unique.set(item._id, item)));
      setFeeClasses([...unique.values()]);
    } else if (yearId) {
      const result = await listClassGroups({ academicYearId: yearId, limit: 100 });
      setFeeClasses(result.items);
    } else {
      setFeeClasses([]);
    }
  }

  function resetAttendance() {
    const defaultYear = years.find((year) => year.isActive)?._id || years[0]?._id || '';
    const reset = { ...attendanceEmpty, academicYearId: defaultYear };
    setAttendanceFilters(reset);
    changeAttendanceYear(defaultYear);
    loadAttendance(reset);
  }

  function resetFees() {
    setFeeFilters({ ...feeEmpty });
    setFeeClasses([]);
    loadFees({ ...feeEmpty });
  }

  function paginationControls(pagination) {
    if (!pagination || pagination.totalPages <= 1) return null;
    return (
      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs text-muted">Page {pagination.page} of {pagination.totalPages}</p>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={pagination.page <= 1} onClick={() => {
            if (tab === 'attendance') {
              const next = { ...attendanceFilters, page: pagination.page - 1 };
              setAttendanceFilters(next);
              loadAttendance(next);
            } else {
              const next = { ...feeFilters, page: pagination.page - 1 };
              setFeeFilters(next);
              loadFees(next);
            }
          }}>Previous</Button>
          <Button variant="secondary" disabled={pagination.page >= pagination.totalPages} onClick={() => {
            if (tab === 'attendance') {
              const next = { ...attendanceFilters, page: pagination.page + 1 };
              setAttendanceFilters(next);
              loadAttendance(next);
            } else {
              const next = { ...feeFilters, page: pagination.page + 1 };
              setFeeFilters(next);
              loadFees(next);
            }
          }}>Next</Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <header className="mb-6">
        <p className="text-sm text-muted">School reports</p>
        <h2 className="mt-1 text-xl font-bold text-ink">Attendance and finance</h2>
      </header>
      {role === 'admin' && (
        <div className="mb-4 flex gap-2">
          <Button variant={tab === 'attendance' ? 'primary' : 'secondary'} onClick={() => setTab('attendance')}>Attendance</Button>
          <Button variant={tab === 'fees' ? 'primary' : 'secondary'} onClick={() => setTab('fees')}>Fees</Button>
        </div>
      )}
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {loading ? <Card className="p-6"><p className="text-sm text-muted">Loading report…</p></Card> : (
        tab === 'attendance' ? (
          <>
            <Card className="mb-4 p-4">
              <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
                <label className="block text-sm font-semibold text-ink">Academic year
                  <select aria-label="Academic year" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={attendanceFilters.academicYearId} onChange={(event) => changeAttendanceYear(event.target.value)}>
                    <option value="">Select year</option>
                    {years.map((year) => <option key={year._id} value={year._id}>{year.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-ink">Class group
                  <select aria-label="Class group" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={attendanceFilters.classGroupId} onChange={(event) => setAttendanceFilters((current) => ({ ...current, classGroupId: event.target.value, page: 1 }))}>
                    <option value="">All {role === 'teacher' ? 'assigned classes' : 'classes'}</option>
                    {attendanceClasses.map((item) => <option key={item._id} value={item._id}>{classLabel(item)}</option>)}
                  </select>
                </label>
                <Input type="date" label="From" value={attendanceFilters.fromDate} onChange={(event) => setAttendanceFilters((current) => ({ ...current, fromDate: event.target.value, page: 1 }))} />
                <Input type="date" label="To" value={attendanceFilters.toDate} onChange={(event) => setAttendanceFilters((current) => ({ ...current, toDate: event.target.value, page: 1 }))} />
                <label className="block text-sm font-semibold text-ink">Status
                  <select aria-label="Status" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={attendanceFilters.status} onChange={(event) => setAttendanceFilters((current) => ({ ...current, status: event.target.value, page: 1 }))}>
                    <option value="">All statuses</option><option value="present">Present</option><option value="absent">Absent</option><option value="late">Late</option><option value="leave">Leave</option>
                  </select>
                </label>
                <div className="flex items-end gap-2">
                  <Button onClick={() => {
                    const next = { ...attendanceFilters, page: 1 };
                    setAttendanceFilters(next);
                    loadAttendance(next);
                  }}>Apply filters</Button>
                  <Button variant="secondary" onClick={resetAttendance}>Reset</Button>
                </div>
              </div>
            </Card>
            {!attendance || attendance.items.length === 0 ? <EmptyState title="No attendance records" description={attendance?.historicalLimitation || 'No persisted attendance matches these filters.'} /> : (
              <>
                <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  {['recorded', 'present', 'absent', 'late', 'leave'].map((key) => <Card key={key} className="p-4"><p className="text-xs capitalize text-muted">{key}</p><p className="mt-2 text-xl font-bold">{attendance.totals[key]}</p></Card>)}
                </div>
                <Card className="p-4">
                  <p className="mb-3 text-sm text-muted">{attendance.percentageDefinition}</p>
                  <p className="mb-4 text-sm">Attendance percentage: <strong>{attendance.totals.attendancePercent ?? 'Unavailable'}</strong>{attendance.totals.attendancePercent !== null ? '%' : ''}</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm"><thead className="border-b border-border text-xs text-muted"><tr><th className="py-2">Date</th><th>Student</th><th>Admission no.</th><th>Class</th><th>Status</th></tr></thead>
                      <tbody>{attendance.items.map((item) => <tr key={item._id} className="border-b border-border/70"><td className="py-3">{item.attendanceDate}</td><td>{item.studentName || '—'}</td><td>{item.admissionNumber || '—'}</td><td>{item.class || '—'}{item.section ? ` - ${item.section}` : ''}</td><td className="capitalize">{item.status}</td></tr>)}</tbody>
                    </table>
                  </div>
                  {paginationControls(attendance.pagination)}
                </Card>
              </>
            )}
          </>
        ) : (
          <>
            <Card className="mb-4 p-4">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                <label className="block text-sm font-semibold text-ink">Academic year
                  <select aria-label="Academic year" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={feeFilters.academicYearId} onChange={(event) => changeFeeYear(event.target.value)}>
                    <option value="">Active year</option><option value="all">All years</option>
                    {years.map((year) => <option key={year._id} value={year._id}>{year.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-ink">Original class
                  <select aria-label="Original class" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={feeFilters.classGroupId} onChange={(event) => setFeeFilters((current) => ({ ...current, classGroupId: event.target.value, page: 1 }))}>
                    <option value="">All classes</option>
                    {feeClasses.map((item) => <option key={item._id} value={item._id}>{classLabel(item)}</option>)}
                  </select>
                </label>
                <Input label="Student name or admission no." value={feeFilters.search} onChange={(event) => setFeeFilters((current) => ({ ...current, search: event.target.value, page: 1 }))} />
                <label className="block text-sm font-semibold text-ink">Fee type
                  <select aria-label="Fee type" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={feeFilters.feeType} onChange={(event) => setFeeFilters((current) => ({ ...current, feeType: event.target.value, page: 1 }))}>
                    <option value="">All types</option><option value="tuition">Tuition</option><option value="transport">Transport</option><option value="examination">Examination</option><option value="library">Library</option><option value="other">Other</option>
                  </select>
                </label>
                <label className="block text-sm font-semibold text-ink">Payment status
                  <select aria-label="Payment status" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={feeFilters.status} onChange={(event) => setFeeFilters((current) => ({ ...current, status: event.target.value, page: 1 }))}>
                    <option value="">All statuses</option><option value="unpaid">Unpaid</option><option value="partially_paid">Partially paid</option><option value="paid">Paid</option>
                  </select>
                </label>
                <label className="block text-sm font-semibold text-ink">Overdue status
                  <select aria-label="Overdue status" className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" value={feeFilters.overdue} onChange={(event) => setFeeFilters((current) => ({ ...current, overdue: event.target.value, page: 1 }))}>
                    <option value="">All</option><option value="true">Overdue</option><option value="false">Not overdue</option>
                  </select>
                </label>
                <Input type="date" label="Payment from" value={feeFilters.paymentFromDate} onChange={(event) => setFeeFilters((current) => ({ ...current, paymentFromDate: event.target.value, page: 1 }))} />
                <Input type="date" label="Payment to" value={feeFilters.paymentToDate} onChange={(event) => setFeeFilters((current) => ({ ...current, paymentToDate: event.target.value, page: 1 }))} />
                <div className="flex items-end gap-2 md:col-span-2">
                  <Button onClick={() => { const next = { ...feeFilters, page: 1 }; setFeeFilters(next); loadFees(next); }}>Apply filters</Button>
                  <Button variant="secondary" onClick={resetFees}>Reset</Button>
                </div>
              </div>
            </Card>
            {!fees || fees.items.length === 0 ? <EmptyState title="No fee records" description="No obligations or payments match these filters." /> : (
              <>
                <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card className="p-4"><p className="text-xs text-muted">Total obligations</p><p className="mt-2 text-xl font-bold">₹{paiseToRupees(fees.obligationMetrics.totalObligationPaise)}</p></Card>
                  <Card className="p-4"><p className="text-xs text-muted">Effective paid</p><p className="mt-2 text-xl font-bold">₹{paiseToRupees(fees.obligationMetrics.effectivePaidPaise)}</p></Card>
                  <Card className="p-4"><p className="text-xs text-muted">Outstanding</p><p className="mt-2 text-xl font-bold">₹{paiseToRupees(fees.obligationMetrics.outstandingBalancePaise)}</p></Card>
                  <Card className="p-4"><p className="text-xs text-muted">Effective collections</p><p className="mt-2 text-xl font-bold">₹{paiseToRupees(fees.collectionMetrics.effectiveCollectionsPaise)}</p></Card>
                </div>
                <Card className="p-4">
                  <p className="mb-3 text-xs text-muted">{fees.semantics.outstanding} {fees.semantics.collections}</p>
                  <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-border text-xs text-muted"><tr><th className="py-2">Student</th><th>Class</th><th>Type</th><th>Total</th><th>Outstanding</th><th>Status</th></tr></thead>
                    <tbody>{fees.items.map((item) => <tr key={item._id} className="border-b border-border/70"><td className="py-3">{item.studentName || '—'}<br/><span className="text-xs text-muted">{item.admissionNumber}</span></td><td>{item.class || '—'}{item.section ? ` - ${item.section}` : ''}</td><td>{item.feeType}</td><td>₹{paiseToRupees(item.totalAmountPaise)}</td><td>₹{paiseToRupees(item.outstandingBalancePaise)}</td><td className="capitalize">{item.status.replace('_', ' ')}</td></tr>)}</tbody>
                  </table></div>
                  {paginationControls(fees.pagination)}
                </Card>
              </>
            )}
          </>
        )
      )}
    </div>
  );
}
