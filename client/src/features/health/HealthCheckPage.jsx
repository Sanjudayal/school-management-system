import { useCallback, useEffect, useState } from 'react';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { fetchHealthStatus, fetchReadinessStatus } from './healthApi.js';

function StatusBadge({ label, variant }) {
  const styles = {
    loading: 'bg-amber-100 text-amber-800 border-amber-200',
    success: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    error: 'bg-rose-100 text-rose-800 border-rose-200',
    unknown: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${styles[variant]}`}
    >
      {label}
    </span>
  );
}

function getBackendBadge(backendState) {
  if (backendState === 'connected') {
    return { label: 'Connected', variant: 'success' };
  }
  if (backendState === 'disconnected') {
    return { label: 'Disconnected', variant: 'error' };
  }
  return { label: 'Checking...', variant: 'loading' };
}

function getDatabaseBadge(databaseState) {
  if (databaseState === 'ready') {
    return { label: 'Ready', variant: 'success' };
  }
  if (databaseState === 'unavailable') {
    return { label: 'Unavailable', variant: 'error' };
  }
  if (databaseState === 'unknown') {
    return { label: 'Unknown', variant: 'unknown' };
  }
  return { label: 'Checking...', variant: 'loading' };
}

export default function HealthCheckPage() {
  const [backendState, setBackendState] = useState('loading');
  const [databaseState, setDatabaseState] = useState('loading');
  const [healthResponse, setHealthResponse] = useState(null);
  const [readinessResponse, setReadinessResponse] = useState(null);
  const [backendError, setBackendError] = useState('');
  const [databaseError, setDatabaseError] = useState('');

  const checkStatuses = useCallback(async (signal) => {
    setBackendState('loading');
    setDatabaseState('loading');
    setBackendError('');
    setDatabaseError('');

    const [healthResult, readinessResult] = await Promise.allSettled([
      fetchHealthStatus({ signal }),
      fetchReadinessStatus({ signal }),
    ]);

    const wasCanceled =
      (healthResult.status === 'rejected' &&
        (healthResult.reason?.name === 'CanceledError' ||
          healthResult.reason?.code === 'ERR_CANCELED')) ||
      (readinessResult.status === 'rejected' &&
        (readinessResult.reason?.name === 'CanceledError' ||
          readinessResult.reason?.code === 'ERR_CANCELED'));

    if (wasCanceled) {
      return;
    }

    if (healthResult.status === 'rejected') {
      setHealthResponse(null);
      setReadinessResponse(null);
      setBackendState('disconnected');
      setBackendError(getApiErrorMessage(healthResult.reason));
      setDatabaseState('unknown');
      setDatabaseError('Database status cannot be determined while backend API is unreachable.');
      return;
    }

    setHealthResponse(healthResult.value);
    setBackendState('connected');

    if (readinessResult.status === 'fulfilled') {
      setReadinessResponse(readinessResult.value);
      setDatabaseState('ready');
      return;
    }

    setReadinessResponse(null);
    setDatabaseState('unavailable');
    setDatabaseError(getApiErrorMessage(readinessResult.reason));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkStatuses(controller.signal);

    return () => controller.abort();
  }, [checkStatuses]);

  const isLoading = backendState === 'loading' || databaseState === 'loading';
  const backendBadge = getBackendBadge(backendState);
  const databaseBadge = getDatabaseBadge(databaseState);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="border-b border-slate-100 pb-4">
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            Milestone 3.2 — System &amp; Database Verification
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            School Management System
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Development verification screen checking backend liveness (
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-800">
              GET /api/health
            </code>
            ) and MongoDB readiness (
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-800">
              GET /api/ready
            </code>
            ).
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Backend API</h2>
              <StatusBadge label={backendBadge.label} variant={backendBadge.variant} />
            </div>

            {backendState === 'loading' && (
              <p className="mt-3 text-sm text-slate-600">Checking backend liveness...</p>
            )}

            {backendState === 'connected' && healthResponse && (
              <dl className="mt-3 space-y-2 text-xs">
                <div>
                  <dt className="font-medium text-slate-500">Message</dt>
                  <dd className="text-sm text-slate-800">{healthResponse.message}</dd>
                </div>
                {healthResponse.data?.environment && (
                  <div>
                    <dt className="font-medium text-slate-500">Environment</dt>
                    <dd className="font-mono text-slate-800">
                      {healthResponse.data.environment}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="font-medium text-slate-500">Timestamp</dt>
                  <dd className="font-mono text-slate-700">
                    {healthResponse.data?.timestamp}
                  </dd>
                </div>
              </dl>
            )}

            {backendState === 'disconnected' && (
              <p role="alert" className="mt-3 text-sm text-rose-700">
                {backendError}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">MongoDB Atlas</h2>
              <StatusBadge label={databaseBadge.label} variant={databaseBadge.variant} />
            </div>

            {databaseState === 'loading' && (
              <p className="mt-3 text-sm text-slate-600">Checking database readiness...</p>
            )}

            {databaseState === 'ready' && readinessResponse && (
              <dl className="mt-3 space-y-2 text-xs">
                <div>
                  <dt className="font-medium text-slate-500">Message</dt>
                  <dd className="text-sm text-slate-800">{readinessResponse.message}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Database State</dt>
                  <dd className="font-mono text-slate-800">
                    {readinessResponse.data?.database}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Timestamp</dt>
                  <dd className="font-mono text-slate-700">
                    {readinessResponse.data?.timestamp}
                  </dd>
                </div>
              </dl>
            )}

            {(databaseState === 'unavailable' || databaseState === 'unknown') && (
              <p
                role="alert"
                className={`mt-3 text-sm ${
                  databaseState === 'unavailable' ? 'text-rose-700' : 'text-slate-600'
                }`}
              >
                {databaseError}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end">
          <button
            type="button"
            onClick={() => checkStatuses()}
            disabled={isLoading}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? 'Checking...' : 'Re-check Connection'}
          </button>
        </div>
      </section>
    </main>
  );
}
