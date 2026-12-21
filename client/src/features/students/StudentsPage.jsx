import { useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, UserRound } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Input from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { listAcademicYears, listClassGroups } from '../academics/academicsApi.js';
import {
  createEnrollment,
  createStudent,
  getStudent,
  listStudents,
  transferEnrollment,
  updateEnrollmentStatus,
  updateStudent,
  updateStudentStatus,
} from './studentsApi.js';

const emptyForm = {
  admissionNumber: '', name: '', dateOfBirth: '', gender: 'male', phone: '',
  address: '', guardianName: '', guardianPhone: '', classGroupId: '', enrollmentDate: '',
};

function classLabel(item) {
  return `Class ${item.gradeName}${item.section ? `-${item.section}` : ''}`;
}

export default function StudentsPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [closureOpen, setClosureOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [selectedEnrollment, setSelectedEnrollment] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [destinationClassId, setDestinationClassId] = useState('');
  const [closureReason, setClosureReason] = useState('academic_completion');
  const [transferError, setTransferError] = useState('');
  const [transferConflict, setTransferConflict] = useState(false);
  const [saving, setSaving] = useState(false);

  async function load(nextPage = pagination.page) {
    setLoading(true);
    setError('');
    try {
      const [studentResult, yearResult, classResult] = await Promise.all([
        listStudents({ page: nextPage, limit: 20, search, status }),
        listAcademicYears(),
        listClassGroups({ limit: 100 }),
      ]);
      setItems(studentResult.items);
      setPagination(studentResult.pagination);
      setClasses(classResult.items);
      if (!yearResult.activeAcademicYearId) setError('');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1); }, []);

  function openAdd() {
    setSelected(null);
    setForm(emptyForm);
    setError('');
    setFormOpen(true);
  }

  function openEdit(item) {
    setSelected(item);
    setForm({
      admissionNumber: item.admissionNumber,
      name: item.name,
      dateOfBirth: item.dateOfBirth?.slice(0, 10) || '',
      gender: item.gender,
      phone: item.phone || '',
      address: item.address || '',
      guardianName: item.guardianName || '',
      guardianPhone: item.guardianPhone || '',
      classGroupId: '',
      enrollmentDate: '',
    });
    setError('');
    setFormOpen(true);
  }

  async function openDetails(item) {
    setSelected(item);
    setDetail(null);
    setDetailOpen(true);
    setError('');
    try {
      setDetail(await getStudent(item._id));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    }
  }

  async function saveStudent(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (selected) {
        const payload = { ...form };
        delete payload.classGroupId;
        delete payload.enrollmentDate;
        await updateStudent(selected._id, payload);
        setSuccess('Student information updated.');
      } else {
        await createStudent({
          ...form,
          phone: form.phone || null,
          address: form.address || null,
          guardianName: form.guardianName || null,
          guardianPhone: form.guardianPhone || null,
          classGroupId: form.classGroupId || undefined,
          enrollmentDate: form.enrollmentDate || undefined,
        });
        setSuccess('Student registered successfully.');
      }
      setFormOpen(false);
      await load(1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus() {
    setSaving(true);
    setError('');
    try {
      const nextStatus = selected.isActive ? 'inactive' : 'active';
      await updateStudentStatus(selected._id, nextStatus);
      setSuccess(nextStatus === 'inactive' ? 'Student deactivated and active enrollment closed.' : 'Student reactivated.');
      setStatusOpen(false);
      await load(pagination.page);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function enrollStudent(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await createEnrollment({ studentId: selected._id, classGroupId: form.classGroupId, enrollmentDate: form.enrollmentDate || undefined });
      setSuccess('Student enrolled successfully.');
      setEnrollOpen(false);
      await load(pagination.page);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function transferStudent(event) {
    event.preventDefault();
    setSaving(true);
    setTransferError('');
    setTransferConflict(false);
    try {
      const currentEnrollment = detail?.enrollments.find((item) => item.status === 'active');
      if (!currentEnrollment) throw new Error('No active enrollment remains. Refresh student details.');
      await transferEnrollment({
        studentId: selected._id,
        expectedCurrentEnrollmentId: currentEnrollment._id,
        destinationClassGroupId: destinationClassId,
      });
      setSuccess('Student transferred successfully.');
      setTransferOpen(false);
      setDetail(await getStudent(selected._id));
      await load(pagination.page);
    } catch (requestError) {
      setTransferError(getApiErrorMessage(requestError));
      if (requestError.response?.status === 409) setTransferConflict(true);
    } finally {
      setSaving(false);
    }
  }

  async function closeEnrollment() {
    setSaving(true);
    setError('');
    try {
      await updateEnrollmentStatus(selectedEnrollment._id, closureReason);
      setSuccess(
        closureReason === 'academic_completion'
          ? 'Enrollment marked as academically completed.'
          : 'Enrollment closed manually.'
      );
      setClosureOpen(false);
      setSelectedEnrollment(null);
      setDetail(await getStudent(selected._id));
      await load(pagination.page);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function refreshStudentDetails() {
    setSaving(true);
    setTransferError('');
    setTransferConflict(false);
    try {
      setDetail(await getStudent(selected._id));
    } catch (requestError) {
      setTransferError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-bold text-ink">Students</h2><p className="mt-1 text-sm text-muted">Permanent records, registrations and enrollments.</p></div>
        <Button onClick={openAdd}><Plus size={16} />Add student</Button>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="flex flex-wrap gap-3 rounded-xl border border-border bg-white p-4">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={17} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && load(1)} placeholder="Search name or admission number" className="min-h-11 w-full rounded-lg border border-border pl-10 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
        </div>
        <select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-11 rounded-lg border border-border px-3 text-sm">
          <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
        </select>
        <Button variant="secondary" onClick={() => load(1)}><RefreshCw size={16} />Apply</Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        {loading ? <div className="p-8 text-sm text-muted">Loading students...</div> : items.length === 0 ? (
          <EmptyState icon={UserRound} title="No students found" description="Register a student or adjust the filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-slate-50 text-xs uppercase text-muted"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Admission no.</th><th className="px-4 py-3">Gender</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr></thead>
              <tbody className="divide-y divide-border">{items.map((item) => (
                <tr key={item._id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-semibold text-ink">{item.name}</td><td className="px-4 py-3">{item.admissionNumber}</td><td className="px-4 py-3 capitalize">{item.gender}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs ${item.isActive ? 'bg-emerald-50 text-primary' : 'bg-slate-100 text-muted'}`}>{item.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td className="px-4 py-3 text-right"><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => openDetails(item)}>Details</Button><Button variant="secondary" onClick={() => openEdit(item)}>Edit</Button></div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">Page {pagination.page} of {pagination.totalPages}</span>
          <div className="flex gap-2"><Button variant="secondary" disabled={pagination.page <= 1} onClick={() => load(pagination.page - 1)}>Previous</Button><Button variant="secondary" disabled={pagination.page >= pagination.totalPages} onClick={() => load(pagination.page + 1)}>Next</Button></div>
        </div>
      )}

      <Modal open={formOpen} title={selected ? 'Edit student' : 'Register student'} onClose={() => !saving && setFormOpen(false)}>
        <form onSubmit={saveStudent} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Admission number" value={form.admissionNumber} onChange={(event) => setForm({ ...form, admissionNumber: event.target.value })} required />
            <Input label="Full name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            <Input label="Date of birth" type="date" value={form.dateOfBirth} onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })} required />
            <label className="text-sm font-semibold text-ink">Gender<select value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3"><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label>
            <Input label="Student phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            <Input label="Guardian name" value={form.guardianName} onChange={(event) => setForm({ ...form, guardianName: event.target.value })} />
            <Input label="Guardian phone" value={form.guardianPhone} onChange={(event) => setForm({ ...form, guardianPhone: event.target.value })} />
            <Input label="Address" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
          </div>
          {!selected && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-ink">Initial class (optional)<select value={form.classGroupId} onChange={(event) => setForm({ ...form, classGroupId: event.target.value })} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3"><option value="">No initial enrollment</option>{classes.map((item) => <option key={item._id} value={item._id}>{classLabel(item)}</option>)}</select></label>
              <Input label="Enrollment date (optional)" type="date" value={form.enrollmentDate} onChange={(event) => setForm({ ...form, enrollmentDate: event.target.value })} />
            </div>
          )}
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" loading={saving}>{selected ? 'Save changes' : 'Register student'}</Button></div>
        </form>
      </Modal>

      <Modal open={detailOpen} title="Student details" onClose={() => setDetailOpen(false)}>
        {!detail ? <div className="text-sm text-muted">Loading student...</div> : (
          <div className="space-y-5">
            <div className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2 text-sm">
              <p><span className="text-muted">Admission:</span> <strong>{detail.student.admissionNumber}</strong></p>
              <p><span className="text-muted">Name:</span> <strong>{detail.student.name}</strong></p>
              <p><span className="text-muted">Gender:</span> <strong className="capitalize">{detail.student.gender}</strong></p>
              <p><span className="text-muted">Guardian:</span> <strong>{detail.student.guardianName || '-'}</strong></p>
            </div>
            <div>
              <h3 className="mb-2 font-bold text-ink">Enrollment history</h3>
              {detail.enrollments.length === 0 ? <EmptyState title="No enrollments" description="This student has no enrollment history." /> : (
                <div className="divide-y divide-border rounded-lg border border-border">{detail.enrollments.map((item) => (
                  <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span>{item.classGroup ? `Class ${item.classGroup.gradeName}${item.classGroup.section ? `-${item.classGroup.section}` : ''}` : 'Unknown class'} ({item.academicYear?.name || '-'})</span>
                    <span className="capitalize text-muted">{item.status}{item.closureReason ? ` · ${item.closureReason.replaceAll('_', ' ')}` : ''}</span>
                    {item.status === 'active' && <Button variant="secondary" onClick={() => { setSelectedEnrollment(item); setClosureReason('academic_completion'); setClosureOpen(true); }}>Close enrollment</Button>}
                  </div>
                ))}</div>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {detail.student.isActive && !detail.enrollments.some((item) => item.status === 'active') && <Button variant="secondary" onClick={() => { setForm({ ...emptyForm }); setEnrollOpen(true); }}>Enroll</Button>}
              {detail.student.isActive && detail.enrollments.some((item) => item.status === 'active') && <Button variant="secondary" onClick={() => { setDestinationClassId(''); setTransferError(''); setTransferConflict(false); setTransferOpen(true); }}>Transfer</Button>}
              <Button variant={detail.student.isActive ? 'danger' : 'secondary'} onClick={() => setStatusOpen(true)}>{detail.student.isActive ? 'Deactivate' : 'Reactivate'}</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={statusOpen} title={selected?.isActive ? 'Deactivate student?' : 'Reactivate student?'} description={selected?.isActive ? 'The active enrollment will be closed. Historical enrollment records remain preserved.' : 'The student will become active. A previous enrollment is not restored automatically.'} onClose={() => !saving && setStatusOpen(false)}>
        <div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setStatusOpen(false)}>Cancel</Button><Button variant={selected?.isActive ? 'danger' : 'primary'} onClick={changeStatus} loading={saving}>{selected?.isActive ? 'Deactivate' : 'Reactivate'}</Button></div>
      </Modal>

      <Modal open={enrollOpen} title="Enroll student" onClose={() => !saving && setEnrollOpen(false)}>
        <form onSubmit={enrollStudent} className="space-y-4">
          <label className="text-sm font-semibold text-ink">Class<select value={form.classGroupId} onChange={(event) => setForm({ ...form, classGroupId: event.target.value })} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" required><option value="">Select class</option>{classes.map((item) => <option key={item._id} value={item._id}>{classLabel(item)}</option>)}</select></label>
          <Input label="Enrollment date (optional)" type="date" value={form.enrollmentDate} onChange={(event) => setForm({ ...form, enrollmentDate: event.target.value })} />
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setEnrollOpen(false)}>Cancel</Button><Button type="submit" loading={saving}>Enroll</Button></div>
        </form>
      </Modal>

      <Modal open={transferOpen} title="Transfer student" description="Transfers are limited to the current active enrollment year." onClose={() => !saving && setTransferOpen(false)}>
        <form onSubmit={transferStudent} className="space-y-4">
          {transferError && <Alert variant="error">{transferError}</Alert>}
          {transferConflict && <Button type="button" variant="secondary" disabled={saving} onClick={refreshStudentDetails}>Refresh student details</Button>}
          <label className="text-sm font-semibold text-ink">Destination class<select value={destinationClassId} onChange={(event) => setDestinationClassId(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" required><option value="">Select class</option>{classes.map((item) => <option key={item._id} value={item._id}>{classLabel(item)}</option>)}</select></label>
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setTransferOpen(false)}>Cancel</Button><Button type="submit" loading={saving}>Transfer</Button></div>
        </form>
      </Modal>

      <Modal open={closureOpen} title="Close enrollment" description="Closure preserves the enrollment and its class history. Select the accurate reason." onClose={() => !saving && setClosureOpen(false)}>
        <div className="space-y-4">
          <label className="text-sm font-semibold text-ink">Closure reason
            <select value={closureReason} onChange={(event) => setClosureReason(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-border px-3">
              <option value="academic_completion">Academic completion</option>
              <option value="manual_closure">Manual closure</option>
            </select>
          </label>
          <div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setClosureOpen(false)}>Cancel</Button><Button onClick={closeEnrollment} loading={saving}>Close enrollment</Button></div>
        </div>
      </Modal>
    </div>
  );
}
