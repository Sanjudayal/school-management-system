import { useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, UserCog } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Input from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import {
  createTeacher,
  getTeacher,
  listTeachers,
  resetTeacherPassword,
  updateTeacher,
  updateTeacherStatus,
} from './teacherApi.js';

const emptyForm = {
  name: '', email: '', employeeId: '', qualification: '', phone: '',
  joiningDate: '', temporaryPassword: '', confirmTemporaryPassword: '',
};

export default function TeachersPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  async function load(nextPage = pagination.page) {
    setLoading(true);
    setError('');
    try {
      const result = await listTeachers({ page: nextPage, limit: 20, search, status });
      setItems(result.items);
      setPagination(result.pagination);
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

  async function openDetails(item) {
    setDetailOpen(true);
    setDetail(null);
    setError('');
    try {
      const result = await getTeacher(item._id);
      setSelected(item);
      setDetail(result);
      setForm({
        name: result.teacher.userId?.name || '',
        email: result.teacher.userId?.email || '',
        employeeId: result.teacher.employeeId,
        qualification: result.teacher.qualification,
        phone: result.teacher.phone,
        joiningDate: result.teacher.joiningDate?.slice(0, 10) || '',
      });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    }
  }

  async function saveTeacher(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (selected) {
        await updateTeacher(selected._id, form);
        setSuccess('Teacher updated successfully.');
      } else {
        if (form.temporaryPassword.length < 12) throw new Error('Temporary password must contain at least 12 characters.');
        if (form.temporaryPassword !== form.confirmTemporaryPassword) throw new Error('Temporary passwords do not match.');
        await createTeacher(form);
        setSuccess('Teacher created. The temporary password must be changed on first login.');
      }
      setFormOpen(false);
      setDetailOpen(false);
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
      const nextStatus = selected.employmentStatus === 'active' ? 'inactive' : 'active';
      await updateTeacherStatus(selected._id, nextStatus);
      setSuccess(nextStatus === 'inactive' ? 'Teacher deactivated and login revoked.' : 'Teacher reactivated.');
      setStatusOpen(false);
      await load(pagination.page);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await resetTeacherPassword(selected._id, form);
      setSuccess('Temporary password reset. The teacher must change it on next login.');
      setPasswordOpen(false);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  function setField(name, value) { setForm((current) => ({ ...current, [name]: value })); }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Teachers</h2>
          <p className="mt-1 text-sm text-muted">Manage teacher profiles and login credentials.</p>
        </div>
        <Button onClick={openAdd}><Plus size={16} />Add teacher</Button>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="flex flex-wrap gap-3 rounded-xl border border-border bg-white p-4">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={17} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && load(1)} placeholder="Search name, email or employee ID" className="min-h-11 w-full rounded-lg border border-border pl-10 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
        </div>
        <select value={status} onChange={(event) => { setStatus(event.target.value); }} className="min-h-11 rounded-lg border border-border px-3 text-sm">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <Button variant="secondary" onClick={() => load(1)}><RefreshCw size={16} />Apply</Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        {loading ? (
          <div className="p-8 text-sm text-muted">Loading teachers...</div>
        ) : items.length === 0 ? (
          <EmptyState icon={UserCog} title="No teachers found" description="Add a teacher or adjust the filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-slate-50 text-xs uppercase text-muted">
                <tr><th className="px-4 py-3">Teacher</th><th className="px-4 py-3">Employee ID</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3"><p className="font-semibold text-ink">{item.userId?.name}</p><p className="text-xs text-muted">{item.userId?.email}</p></td>
                    <td className="px-4 py-3">{item.employeeId}</td><td className="px-4 py-3">{item.phone}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${item.employmentStatus === 'active' ? 'bg-emerald-50 text-primary' : 'bg-slate-100 text-slate-600'}`}>{item.employmentStatus}</span></td>
                    <td className="px-4 py-3 text-right"><Button variant="secondary" onClick={() => openDetails(item)}>View</Button></td>
                  </tr>
                ))}
              </tbody>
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

      <Modal open={formOpen} title={selected ? 'Edit teacher' : 'Add teacher'} description={selected ? 'Update profile and account fields.' : 'Create a teacher profile and secure login account.'} onClose={() => !saving && setFormOpen(false)}>
        <form onSubmit={saveTeacher} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" value={form.name} onChange={(event) => setField('name', event.target.value)} required />
            <Input label="Email" type="email" value={form.email} onChange={(event) => setField('email', event.target.value)} required />
            <Input label="Employee ID" value={form.employeeId} onChange={(event) => setField('employeeId', event.target.value)} required />
            <Input label="Qualification" value={form.qualification} onChange={(event) => setField('qualification', event.target.value)} required />
            <Input label="Phone" value={form.phone} onChange={(event) => setField('phone', event.target.value)} required />
            <Input label="Joining date" type="date" value={form.joiningDate} onChange={(event) => setField('joiningDate', event.target.value)} required />
            {!selected && <>
              <Input label="Temporary password" type="password" value={form.temporaryPassword} onChange={(event) => setField('temporaryPassword', event.target.value)} required />
              <Input label="Confirm temporary password" type="password" value={form.confirmTemporaryPassword} onChange={(event) => setField('confirmTemporaryPassword', event.target.value)} required />
            </>}
          </div>
          {!selected && <Alert variant="info">The temporary password must be changed on first login.</Alert>}
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button><Button type="submit" loading={saving}>{selected ? 'Save changes' : 'Create teacher'}</Button></div>
        </form>
      </Modal>

      <Modal open={detailOpen} title="Teacher details" description="Profile, account and class assignments." onClose={() => setDetailOpen(false)}>
        {!detail ? <div className="text-sm text-muted">Loading teacher...</div> : (
          <div className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div><span className="text-muted">Name</span><p className="font-semibold">{detail.teacher.userId?.name}</p></div>
              <div><span className="text-muted">Email</span><p className="font-semibold">{detail.teacher.userId?.email}</p></div>
              <div><span className="text-muted">Employee ID</span><p className="font-semibold">{detail.teacher.employeeId}</p></div>
              <div><span className="text-muted">Status</span><p className="font-semibold">{detail.teacher.employmentStatus}</p></div>
            </div>
            <div><p className="mb-2 text-sm font-semibold text-ink">Class assignments</p>{detail.classAssignments.length ? <ul className="space-y-1 text-sm">{detail.classAssignments.map((item) => <li key={item._id} className="rounded-lg border border-border px-3 py-2">Class {item.gradeName}{item.section ? `-${item.section}` : ''}</li>)}</ul> : <p className="text-sm text-muted">No class assignments.</p>}</div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => { setPasswordOpen(true); setForm({ temporaryPassword: '', confirmTemporaryPassword: '' }); }}>Reset password</Button>
              <Button variant="secondary" onClick={() => { setStatusOpen(true); }}>Activate / deactivate</Button>
              <Button onClick={() => { setDetailOpen(false); setFormOpen(true); }}>Edit</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={passwordOpen} title="Reset temporary password" description="The existing sessions will be revoked." onClose={() => !saving && setPasswordOpen(false)}>
        <form onSubmit={resetPassword} className="space-y-4">
          <Input label="New temporary password" type="password" value={form.temporaryPassword || ''} onChange={(event) => setField('temporaryPassword', event.target.value)} required />
          <Input label="Confirm temporary password" type="password" value={form.confirmTemporaryPassword || ''} onChange={(event) => setField('confirmTemporaryPassword', event.target.value)} required />
          <Alert variant="info">The teacher must change this password on next login.</Alert>
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setPasswordOpen(false)}>Cancel</Button><Button type="submit" loading={saving}>Reset password</Button></div>
        </form>
      </Modal>

      <Modal open={statusOpen} title={selected?.employmentStatus === 'active' ? 'Deactivate teacher?' : 'Reactivate teacher?'} description={selected?.employmentStatus === 'active' ? 'This revokes login access and clears active-year class assignments.' : 'This restores login access without restoring previous class assignments.'} onClose={() => !saving && setStatusOpen(false)}>
        <div className="flex justify-end gap-3"><Button variant="secondary" onClick={() => setStatusOpen(false)}>Cancel</Button><Button variant={selected?.employmentStatus === 'active' ? 'danger' : 'primary'} onClick={changeStatus} loading={saving}>{selected?.employmentStatus === 'active' ? 'Deactivate' : 'Reactivate'}</Button></div>
      </Modal>
    </div>
  );
}
