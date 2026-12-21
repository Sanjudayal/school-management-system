import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Button from '../../components/ui/Button.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { listClassGroups } from './academicsApi.js';
import { getClassRoster } from '../students/studentsApi.js';

export default function AssignedClassesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rosterOpen, setRosterOpen] = useState(false);
  const [roster, setRoster] = useState(null);
  const [rosterLoading, setRosterLoading] = useState(false);

  async function openRoster(item) {
    setRosterOpen(true);
    setRoster(null);
    setRosterLoading(true);
    setError('');
    try {
      setRoster(await getClassRoster(item._id));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setRosterLoading(false);
    }
  }

  useEffect(() => {
    listClassGroups({ limit: 100 })
      .then((result) => setItems(result.items))
      .catch((requestError) => setError(getApiErrorMessage(requestError)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div><h2 className="text-xl font-bold text-ink">Assigned classes</h2><p className="mt-1 text-sm text-muted">Classes assigned to your teacher profile.</p></div>
      {error && <Alert variant="error">{error}</Alert>}
      {loading ? <div className="rounded-xl border border-border bg-white p-8 text-sm text-muted">Loading assigned classes...</div> : items.length === 0 ? (
        <EmptyState icon={Users} title="No assigned classes" description="There are no class groups assigned to you in the active academic year." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article key={item._id} className="rounded-xl border border-border bg-white p-4">
              <p className="text-lg font-bold text-ink">Class {item.gradeName}{item.section ? `-${item.section}` : ''}</p>
              <p className="mt-1 text-sm text-muted">{item.academicYearId?.name || 'Active academic year'}</p>
              <Button variant="secondary" className="mt-4" onClick={() => openRoster(item)}>View roster</Button>
            </article>
          ))}
        </div>
      )}
      <Modal open={rosterOpen} title="Class roster" onClose={() => setRosterOpen(false)}>
        {rosterLoading ? <div className="text-sm text-muted">Loading roster...</div> : !roster ? (
          <div className="text-sm text-muted">Roster unavailable.</div>
        ) : roster.items.length === 0 ? (
          <EmptyState title="No active students" description="No active enrollment is assigned to this class." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-slate-50 text-xs uppercase text-muted"><tr><th className="px-3 py-2">Admission no.</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Gender</th></tr></thead>
              <tbody className="divide-y divide-border">{roster.items.map((item) => (
                <tr key={item.studentId}><td className="px-3 py-2">{item.admissionNumber}</td><td className="px-3 py-2 font-medium text-ink">{item.name}</td><td className="px-3 py-2 capitalize">{item.gender}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
