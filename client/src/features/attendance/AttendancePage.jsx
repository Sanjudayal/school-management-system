import { useEffect, useState } from 'react';
import { CheckCheck, Save } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Input from '../../components/ui/Input.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { listClassGroups } from '../academics/academicsApi.js';
import { getAttendanceRegister, submitAttendanceRegister } from './attendanceApi.js';

const statusOptions = [
  { value: '', label: 'Unmarked' },
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'leave', label: 'Leave' },
];

function classLabel(item) {
  return `Class ${item.gradeName}${item.section ? `-${item.section}` : ''}`;
}

function statusLabel(status) {
  return statusOptions.find((option) => option.value === status)?.label || 'Unmarked';
}

export default function AttendancePage() {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState('');
  const [register, setRegister] = useState(null);
  const [draft, setDraft] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [baseline, setBaseline] = useState('');

  async function loadRegister(nextClassId = classId, nextDate = date) {
    if (!nextClassId) return;
    setLoading(true);
    setError('');
    try {
      const result = await getAttendanceRegister({
        classGroupId: nextClassId,
        ...(nextDate ? { attendanceDate: nextDate } : {}),
      });
      setRegister(result);
      setDate(result.attendanceDate);
      const nextDraft = Object.fromEntries(
        result.items
          .filter((item) => !item.readOnly)
          .map((item) => [item.studentId, item.status || ''])
      );
      setDraft(nextDraft);
      setBaseline(JSON.stringify(nextDraft));
    } catch (requestError) {
      setRegister(null);
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    listClassGroups({ limit: 100 })
      .then(async (result) => {
        setClasses(result.items);
        if (result.items.length > 0) {
          setClassId(result.items[0]._id);
          await loadRegister(result.items[0]._id, '');
        } else {
          setLoading(false);
        }
      })
      .catch((requestError) => {
        setError(getApiErrorMessage(requestError));
        setLoading(false);
      });
  }, []);

  function chooseClass(nextClassId) {
    if (JSON.stringify(draft) !== baseline && !window.confirm('Discard unsaved attendance changes?')) return;
    setClassId(nextClassId);
    setDraft({});
    setBaseline('');
    loadRegister(nextClassId, date);
  }

  function chooseDate(nextDate) {
    if (JSON.stringify(draft) !== baseline && !window.confirm('Discard unsaved attendance changes?')) return;
    setDate(nextDate);
    loadRegister(classId, nextDate);
  }

  function markAllPresent() {
    if (register && !register.readOnly) {
      setDraft(Object.fromEntries(
        register.items
          .filter((item) => !item.readOnly)
          .map((item) => [item.studentId, 'present'])
      ));
    }
  }

  const counts = (() => {
    const result = {
      total: register?.items.length || 0,
      writable: register?.eligibleCount || 0,
      readOnly: register?.items.filter((item) => item.readOnly).length || 0,
      present: 0,
      absent: 0,
      late: 0,
      leave: 0,
      unmarked: 0,
    };
    register?.items.forEach((item) => {
      const status = item.readOnly ? item.status || '' : draft[item.studentId] || '';
      if (status) result[status] += 1;
      else result.unmarked += 1;
    });
    return result;
  })();
  const writableItems = register && !register.readOnly
    ? register.items.filter((item) => !item.readOnly)
    : [];

  async function submit(event) {
    event.preventDefault();
    if (!register || writableItems.length === 0) return;
    if (writableItems.some((item) => !draft[item.studentId])) {
      setError('Every eligible student must be marked before submitting.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const entries = register.items
        .filter((item) => !item.readOnly)
        .map((item) => ({
          studentEnrollmentId: item.enrollmentId,
          status: draft[item.studentId],
          expectedRevision: item.existing?.revision ?? 0,
        }));
      await submitAttendanceRegister({
        classGroupId: classId,
        attendanceDate: date,
        entries,
      });
      setSuccess('Attendance register saved.');
      setBaseline(JSON.stringify(draft));
      await loadRegister(classId, date);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-ink">Attendance</h2>
        <p className="mt-1 text-sm text-muted">Record the daily attendance register for your class.</p>
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium text-ink">
          Class
          <select className="mt-1 min-h-10 w-full rounded-lg border border-border bg-white px-3 text-sm" value={classId} onChange={(event) => chooseClass(event.target.value)}>
            <option value="">Select class</option>
            {classes.map((item) => <option key={item._id} value={item._id}>{classLabel(item)}</option>)}
          </select>
        </label>
        <Input label="Date" type="date" value={date} max={today} onChange={(event) => chooseDate(event.target.value)} />
        {register?.academicYear && (
          <div className="text-sm">
            <p className="font-medium text-ink">Academic year</p>
            <p className="mt-2 text-muted">{register.academicYear.name}</p>
          </div>
        )}
        {register?.readOnly && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Historical read-only register</div>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-border bg-white p-8 text-sm text-muted">Loading attendance register...</div>
      ) : !register ? (
        <EmptyState title="No register selected" description="Choose an authorized class and date." />
      ) : register.items.length === 0 ? (
        <EmptyState title="No eligible students" description="There are no active eligible students for this class and date." />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-xs font-medium text-muted">
              <span>Total {counts.total}</span><span>Editable {counts.writable}</span><span>Read-only {counts.readOnly}</span>
              <span>Present {counts.present}</span><span>Absent {counts.absent}</span>
              <span>Late {counts.late}</span><span>Leave {counts.leave}</span><span>Unmarked {counts.unmarked}</span>
            </div>
            {writableItems.length > 0 && (
              <Button type="button" variant="secondary" onClick={markAllPresent}><CheckCheck size={16} />Mark all present</Button>
            )}
          </div>
          {!register.readOnly && writableItems.length === 0 && (
            <div className="rounded-lg border border-border bg-slate-50 px-3 py-2 text-sm text-muted">
              No writable students. Attendance shown here has already been recorded.
            </div>
          )}
          <div className="overflow-x-auto rounded-xl border border-border bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-slate-50 text-xs uppercase text-muted">
                <tr><th className="px-3 py-3">Admission no.</th><th className="px-3 py-3">Student</th><th className="px-3 py-3">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {register.items.map((item) => (
                  <tr key={item.studentId}>
                    <td className="px-3 py-3">{item.admissionNumber}</td>
                    <td className="px-3 py-3 font-medium text-ink">{item.name}</td>
                    <td className="px-3 py-3">
                      {register.readOnly || item.readOnly ? (
                        <div className="text-muted">
                          <span>{statusLabel(item.status)}</span>
                          {(item.alreadyRecorded || item.existing) && (
                            <span className="ml-2 text-xs">Already recorded</span>
                          )}
                        </div>
                      ) : (
                        <select
                          aria-label={`Attendance status for ${item.name}`}
                          className="min-h-9 rounded-lg border border-border bg-white px-2"
                          value={draft[item.studentId] || ''}
                          onChange={(event) => setDraft((current) => ({ ...current, [item.studentId]: event.target.value }))}
                        >
                          {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {writableItems.length > 0 && <div className="flex justify-end"><Button type="submit" loading={saving}><Save size={16} />Save register</Button></div>}
        </form>
      )}
    </div>
  );
}
