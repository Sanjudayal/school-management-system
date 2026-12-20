import { useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Input from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { listTeachers } from '../teachers/teacherApi.js';
import {
  activateAcademicYear,
  createAcademicYear,
  createClassGroup,
  listAcademicYears,
  listClassGroups,
  updateClassGroup,
  updateClassTeacher,
} from './academicsApi.js';

const yearEmpty = { name: '', startDate: '', endDate: '' };
const classEmpty = { academicYearId: '', gradeName: '', section: '', classTeacherId: '' };

export default function AcademicsPage() {
  const [years, setYears] = useState([]);
  const [activeYearId, setActiveYearId] = useState(null);
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [filterYear, setFilterYear] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [yearOpen, setYearOpen] = useState(false);
  const [classOpen, setClassOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [activateOpen, setActivateOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [yearForm, setYearForm] = useState(yearEmpty);
  const [classForm, setClassForm] = useState(classEmpty);
  const [teacherId, setTeacherId] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadClasses(yearId = filterYear) {
    setLoading(true);
    try {
      const result = await listClassGroups({ academicYearId: yearId || undefined, search, limit: 100 });
      setClasses(result.items);
      setActiveYearId((current) => yearId || result.academicYearId || current);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [yearResult, teacherResult] = await Promise.all([
        listAcademicYears(),
        listTeachers({ status: 'active', limit: 100 }),
      ]);
      setYears(yearResult.items);
      setActiveYearId(yearResult.activeAcademicYearId);
      setTeachers(teacherResult.items);
      await loadClasses(filterYear || yearResult.activeAcademicYearId);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function saveYear(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await createAcademicYear(yearForm);
      setSuccess('Academic year created.');
      setYearOpen(false);
      setYearForm(yearEmpty);
      await load();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function confirmActivate() {
    setSaving(true);
    setError('');
    try {
      await activateAcademicYear(selected._id);
      setSuccess('Academic year activated. No historical records or enrollments were migrated.');
      setActivateOpen(false);
      await load();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  function openClass(item = null) {
    setSelected(item);
    setClassForm(item ? {
      academicYearId: item.academicYearId?._id || filterYear || activeYearId || '',
      gradeName: item.gradeName,
      section: item.section || '',
      classTeacherId: item.classTeacherId || '',
    } : {
      ...classEmpty,
      academicYearId: filterYear || activeYearId || '',
    });
    setClassOpen(true);
  }

  async function submitClass(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (selected) {
        await updateClassGroup(selected._id, { gradeName: classForm.gradeName, section: classForm.section || null });
        setSuccess('Class group updated.');
      } else {
        await createClassGroup({
          academicYearId: classForm.academicYearId,
          gradeName: classForm.gradeName,
          section: classForm.section || null,
          classTeacherId: classForm.classTeacherId || null,
        });
        setSuccess('Class group created.');
      }
      setClassOpen(false);
      await loadClasses(filterYear);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function assignTeacher(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateClassTeacher(selected._id, teacherId || null);
      setSuccess(teacherId ? 'Class teacher assigned.' : 'Class teacher removed.');
      setAssignOpen(false);
      await loadClasses(filterYear);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  function classLabel(item) {
    return `Class ${item.gradeName}${item.section ? `-${item.section}` : ''}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-bold text-ink">Academics</h2><p className="mt-1 text-sm text-muted">Academic years and class-group assignments.</p></div>
        <div className="flex gap-2"><Button variant="secondary" onClick={() => setYearOpen(true)}>New academic year</Button><Button onClick={() => openClass()}><Plus size={16} />Add class</Button></div>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <section className="rounded-xl border border-border bg-white">
        <div className="flex items-center justify-between border-b border-border px-4 py-3"><h3 className="font-bold text-ink">Academic years</h3></div>
        {years.length === 0 ? <EmptyState title="No academic years" description="Create the first academic year." /> : (
          <div className="divide-y divide-border">
            {years.map((year) => (
              <div key={year._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div><p className="font-semibold text-ink">{year.name}{year.isActive && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-1 text-xs text-primary">Active</span>}</p><p className="text-xs text-muted">{new Date(year.startDate).toLocaleDateString()} to {new Date(year.endDate).toLocaleDateString()}</p></div>
                {!year.isActive && <Button variant="secondary" onClick={() => { setSelected(year); setActivateOpen(true); }}>Activate</Button>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <h3 className="mr-auto font-bold text-ink">Class groups</h3>
          <select value={filterYear} onChange={(event) => { setFilterYear(event.target.value); loadClasses(event.target.value); }} className="min-h-11 rounded-lg border border-border px-3 text-sm">
            <option value="">Active academic year</option>
            {years.map((year) => <option key={year._id} value={year._id}>{year.name}{year.isActive ? ' (active)' : ''}</option>)}
          </select>
          <input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && loadClasses(filterYear)} placeholder="Search classes" className="min-h-11 rounded-lg border border-border px-3 text-sm" />
          <Button variant="secondary" onClick={() => loadClasses(filterYear)}><RefreshCw size={16} />Apply</Button>
        </div>
        {loading ? <div className="p-8 text-sm text-muted">Loading class groups...</div> : classes.length === 0 ? <EmptyState title="No class groups" description="Create a class for the selected academic year." /> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-slate-50 text-xs uppercase text-muted"><tr><th className="px-4 py-3">Class</th><th className="px-4 py-3">Academic year</th><th className="px-4 py-3">Class teacher</th><th className="px-4 py-3"></th></tr></thead>
            <tbody className="divide-y divide-border">{classes.map((item) => (
              <tr key={item._id} className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-semibold text-ink">{classLabel(item)}</td>
                <td className="px-4 py-3 text-muted">{item.academicYearId?.name || 'Academic year'}</td>
                <td className="px-4 py-3">{item.classTeacher ? item.classTeacher.employeeId : <span className="text-muted">Unassigned</span>}</td>
                <td className="px-4 py-3 text-right"><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => openClass(item)}>Edit</Button><Button variant="secondary" onClick={() => { setSelected(item); setTeacherId(item.classTeacherId || ''); setAssignOpen(true); }}>Assign</Button></div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <Modal open={yearOpen} title="Create academic year" onClose={() => !saving && setYearOpen(false)}>
        <form onSubmit={saveYear} className="space-y-4">
          <Input label="Year name" placeholder="2026-2027" value={yearForm.name} onChange={(event) => setYearForm({ ...yearForm, name: event.target.value })} required />
          <div className="grid gap-4 sm:grid-cols-2"><Input label="Start date" type="date" value={yearForm.startDate} onChange={(event) => setYearForm({ ...yearForm, startDate: event.target.value })} required /><Input label="End date" type="date" value={yearForm.endDate} onChange={(event) => setYearForm({ ...yearForm, endDate: event.target.value })} required /></div>
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setYearOpen(false)}>Cancel</Button><Button type="submit" loading={saving}>Create year</Button></div>
        </form>
      </Modal>

      <Modal open={activateOpen} title="Activate academic year?" description="This switches the single active year. Existing records and enrollments are not automatically promoted or migrated." onClose={() => !saving && setActivateOpen(false)}>
        {error && <Alert variant="error" className="mb-4">{error}</Alert>}
        <div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setActivateOpen(false)}>Cancel</Button><Button onClick={confirmActivate} loading={saving}>Activate year</Button></div>
      </Modal>

      <Modal open={classOpen} title={selected ? 'Edit class group' : 'Add class group'} onClose={() => !saving && setClassOpen(false)}>
        <form onSubmit={submitClass} className="space-y-4">
          {!selected && <label className="block text-sm font-semibold text-ink">Academic year<select value={classForm.academicYearId} onChange={(event) => setClassForm({ ...classForm, academicYearId: event.target.value })} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" required><option value="">Select year</option>{years.map((year) => <option key={year._id} value={year._id}>{year.name}</option>)}</select></label>}
          <div className="grid gap-4 sm:grid-cols-2"><Input label="Grade / class" placeholder="6" value={classForm.gradeName} onChange={(event) => setClassForm({ ...classForm, gradeName: event.target.value })} required /><Input label="Section (optional)" placeholder="A" value={classForm.section} onChange={(event) => setClassForm({ ...classForm, section: event.target.value })} /></div>
          {!selected && <label className="block text-sm font-semibold text-ink">Class teacher (optional)<select value={classForm.classTeacherId} onChange={(event) => setClassForm({ ...classForm, classTeacherId: event.target.value })} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3"><option value="">Unassigned</option>{teachers.map((teacher) => <option key={teacher._id} value={teacher._id}>{teacher.userId?.name} ({teacher.employeeId})</option>)}</select></label>}
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setClassOpen(false)}>Cancel</Button><Button type="submit" loading={saving}>{selected ? 'Save changes' : 'Create class'}</Button></div>
        </form>
      </Modal>

      <Modal open={assignOpen} title="Designated class teacher" description="Only active teachers in this school can receive an assignment." onClose={() => !saving && setAssignOpen(false)}>
        <form onSubmit={assignTeacher} className="space-y-4">
          <label className="block text-sm font-semibold text-ink">Teacher<select value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3"><option value="">Unassigned</option>{teachers.map((teacher) => <option key={teacher._id} value={teacher._id}>{teacher.userId?.name} ({teacher.employeeId})</option>)}</select></label>
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setAssignOpen(false)}>Cancel</Button><Button type="submit" loading={saving}>Save assignment</Button></div>
        </form>
      </Modal>
    </div>
  );
}
