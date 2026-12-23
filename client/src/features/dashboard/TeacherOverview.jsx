import { useEffect, useState } from 'react';
import { CalendarCheck, Users, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Alert from '../../components/ui/Alert.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { getTeacherDashboard } from './dashboardApi.js';

export default function TeacherOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getTeacherDashboard()
      .then((value) => active && setData(value))
      .catch((caught) => active && setError(getApiErrorMessage(caught)))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);
  if (loading) return <Card className="p-6"><p className="text-sm text-muted">Loading dashboard…</p></Card>;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!data?.academicYear) return <EmptyState title="No active academic year" description="No assigned-class or attendance summaries are available until an academic year is active." />;
  return (
    <div>
      <header className="mb-6">
        <p className="text-sm text-muted">Teacher overview</p>
        <h2 className="mt-1 text-xl font-bold text-ink">Your workspace</h2>
        <p className="mt-1 text-xs text-muted">{data.academicYear.name} · Today: {data.attendance.date}</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5"><div className="flex items-center justify-between"><p className="text-sm font-semibold text-muted">Assigned classes</p><Users size={18} className="text-primary" /></div><p className="mt-4 text-2xl font-bold">{data.assignedClasses.length}</p></Card>
        <Card className="p-5"><div className="flex items-center justify-between"><p className="text-sm font-semibold text-muted">Attendance progress</p><CalendarCheck size={18} className="text-primary" /></div><p className="mt-4 text-2xl font-bold">{data.attendance.markedRecords} / {data.attendance.eligibleStudents}</p><p className="text-xs text-muted">{data.attendance.markingProgressPercent ?? 'N/A'}%</p></Card>
      </div>
      {data.assignedClasses.length === 0 ? (
        <Card className="mt-6 p-6"><EmptyState title="No classes assigned" description="You do not have any assigned classes in the active academic year." /></Card>
      ) : (
        <Card className="mt-6 p-5">
          <h3 className="text-sm font-bold">Assigned classes</h3>
          <div className="mt-3 divide-y divide-border">
            {data.assignedClasses.map((item) => (
              <div key={item._id} className="flex items-center justify-between py-3">
                <div><p className="text-sm font-semibold">{item.gradeName}{item.section ? ` · ${item.section}` : ''}</p><p className="text-xs text-muted">{item.activeStudentCount} active students</p></div>
                <Link to="/teacher/attendance" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">Attendance <ArrowRight size={15} /></Link>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
