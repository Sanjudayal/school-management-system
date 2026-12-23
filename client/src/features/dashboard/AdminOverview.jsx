import { useEffect, useState } from 'react';
import { CalendarDays, GraduationCap, Users, WalletCards, Link as LinkIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Alert from '../../components/ui/Alert.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { getAdminDashboard } from './dashboardApi.js';

export default function AdminOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getAdminDashboard()
      .then((value) => active && setData(value))
      .catch((caught) => active && setError(getApiErrorMessage(caught)))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);
  if (loading) return <Card className="p-6"><p className="text-sm text-muted">Loading dashboard…</p></Card>;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data?.academicYear) return <EmptyState title="No active academic year" description="Create and activate an academic year in Academics to begin operational summaries." action={<Link className="text-sm font-semibold text-primary" to="/admin/academics">Open Academics</Link>} />;

  const cards = [
    { label: 'Active students', value: data.activeStudents, icon: GraduationCap },
    { label: 'Active teachers', value: data.activeTeachers, icon: Users },
    { label: 'Class groups', value: data.classGroups, icon: CalendarDays },
    { label: 'Outstanding fees', value: `₹${(data.fees.outstandingPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, icon: WalletCards },
  ];
  return (
    <div>
      <header className="mb-6">
        <p className="text-sm text-muted">Administrator overview</p>
        <h2 className="mt-1 text-xl font-bold text-ink">Daily operations</h2>
        <p className="mt-1 text-xs text-muted">Academic year: {data.academicYear.name} · Today: {data.attendance.date}</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-muted">{label}</p>
              <Icon size={18} className="text-primary" />
            </div>
            <p className="mt-4 text-2xl font-bold text-ink">{value}</p>
          </Card>
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-bold text-ink">Today’s attendance</h3>
          <p className="mt-1 text-xs text-muted">Persisted marks for {data.attendance.date}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {Object.entries(data.attendance.statusCounts).map(([status, count]) => (
              <div key={status} className="rounded-lg bg-slate-50 px-3 py-2"><p className="capitalize text-muted">{status}</p><p className="font-bold text-ink">{count}</p></div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">
            Marking progress: <strong className="text-ink">{data.attendance.markedStudents ?? 0} / {data.attendance.eligibleStudents ?? 0}</strong>
            {data.attendance.eligibleStudents > 0
              ? ` (${data.attendance.markingProgressPercent ?? 0}%)`
              : ' (N/A)'}
          </p>
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-bold text-ink">Fee overview</h3>
          <p className="mt-1 text-xs text-muted">Active academic year obligations only</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-muted">Total obligations</dt><dd className="font-bold">₹{(data.fees.totalObligationPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</dd></div>
            <div><dt className="text-muted">Effective paid</dt><dd className="font-bold">₹{(data.fees.effectivePaidPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</dd></div>
            <div><dt className="text-muted">Overdue obligations</dt><dd className="font-bold">{data.fees.overdueObligationCount}</dd></div>
            <div><dt className="text-muted">Overdue amount</dt><dd className="font-bold">₹{(data.fees.overdueAmountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</dd></div>
          </dl>
          <Link to="/admin/reports" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary"><LinkIcon size={15} /> Open reports</Link>
        </Card>
      </div>
    </div>
  );
}
