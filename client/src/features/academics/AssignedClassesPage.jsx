import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { listClassGroups } from './academicsApi.js';

export default function AssignedClassesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
