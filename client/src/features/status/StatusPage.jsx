import { ArrowLeft, ShieldX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';

export default function StatusPage({ type = 'not-found' }) {
  const navigate = useNavigate();
  const unauthorized = type === 'unauthorized';
  return (
    <main className="flex min-h-screen items-center justify-center bg-app px-4">
      <section className="w-full max-w-md rounded-xl border border-border bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex size-12 items-center justify-center rounded-lg bg-slate-100 text-primary">
          <ShieldX size={22} />
        </div>
        <h1 className="mt-5 text-xl font-bold text-ink">{unauthorized ? 'Access not authorized' : 'Page not found'}</h1>
        <p className="mt-2 text-sm text-muted">
          {unauthorized ? 'You do not have permission to view this page.' : 'The requested page does not exist.'}
        </p>
        <Button type="button" variant="secondary" className="mt-6" onClick={() => navigate(-1)}>
          <ArrowLeft size={16} /> Go back
        </Button>
      </section>
    </main>
  );
}
