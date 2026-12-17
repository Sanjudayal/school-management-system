import { useCallback, useEffect, useState } from 'react';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { fetchHealthStatus } from './healthApi.js';

function StatusBadge({ status }) {
  const styles = {
    loading: 'bg-amber-100 text-amber-800 border-amber-200',
    connected: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    error: 'bg-rose-100 text-rose-800 border-rose-200',
  };

  const labels = {
    loading: 'Checking API...',
    connected: 'Backend Connected',
    error: 'Connection Failed',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export default function HealthCheckPage() {
  const [status, setStatus] = useState('loading');
  const [healthResponse, setHealthResponse] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const checkHealth = useCallback(async (signal) => {
    setStatus('loading');
    setErrorMessage('');

    try {
      const payload = await fetchHealthStatus({ signal });
      setHealthResponse(payload);
      setStatus('connected');
    } catch (error) {
      if (error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
        return;
      }
      setHealthResponse(null);
      setErrorMessage(getApiErrorMessage(error));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal);

    return () => controller.abort();
  }, [checkHealth]);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
              Milestone 3.1 — Foundation
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              School Management System
            </h1>
          </div>
          <StatusBadge status={status} />
        </div>

        <p className="mt-4 text-sm text-slate-600">
          Development verification screen checking connectivity between the React
          (Vite) client and the Express REST API at{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-800">
            GET /api/health
          </code>
          .
        </p>

        {status === 'loading' && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Contacting backend API...
          </div>
        )}

        {status === 'connected' && healthResponse && (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <p className="text-sm font-medium text-emerald-900">
              {healthResponse.message}
            </p>
            <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">Status</dt>
                <dd className="font-mono text-slate-800">
                  {healthResponse.data?.status}
                </dd>
              </div>
              {healthResponse.data?.environment && (
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Environment
                  </dt>
                  <dd className="font-mono text-slate-800">
                    {healthResponse.data.environment}
                  </dd>
                </div>
              )}
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">
                  Server Timestamp
                </dt>
                <dd className="font-mono text-xs text-slate-800">
                  {healthResponse.data?.timestamp}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {status === 'error' && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {errorMessage}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end">
          <button
            type="button"
            onClick={() => checkHealth()}
            disabled={status === 'loading'}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === 'loading' ? 'Checking...' : 'Re-check Connection'}
          </button>
        </div>
      </section>
    </main>
  );
}
