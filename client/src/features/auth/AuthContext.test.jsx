import { AxiosError } from 'axios';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import apiClient, { getCsrfToken, setCsrfToken } from '../../services/apiClient.js';
import { AuthProvider, useAuth } from './AuthContext.jsx';

let requests;
let adapter;

function user() {
  return {
    _id: 'admin-id',
    name: 'Administrator',
    email: 'admin@example.test',
    role: 'admin',
    schoolId: 'school-id',
    mustChangePassword: false,
  };
}

function response(config, data, status = 200) {
  return { config, data, status, statusText: 'OK', headers: {} };
}

function fail(config, status, data) {
  throw new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, null, response(config, data, status));
}

function Probe() {
  const auth = useAuth();
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      {auth.initializationError && <p role="alert">{auth.initializationError}</p>}
      <button onClick={() => auth.login('admin@example.test', 'password')}>Login</button>
      <button onClick={() => auth.logout()}>Logout</button>
      <button onClick={() => apiClient.post('/teachers', { name: 'New teacher' })}>Protected write</button>
    </div>
  );
}

function renderAuth() {
  return render(<AuthProvider><Probe /></AuthProvider>);
}

beforeEach(() => {
  requests = [];
  setCsrfToken(null);
  adapter = apiClient.defaults.adapter;
});

afterEach(() => {
  apiClient.defaults.adapter = adapter;
  setCsrfToken(null);
});

describe('AuthProvider CSRF restoration', () => {
  it('restores a session-bound token before enabling authenticated protected writes', async () => {
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      if (config.url === '/auth/me') return response(config, { data: { user: user() } });
      if (config.url === '/auth/csrf-token') {
        return response(config, { data: { csrfToken: 'restored-session-token' } });
      }
      return response(config, { data: { success: true } });
    };

    renderAuth();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    expect(requests.map((request) => request.url)).toEqual(['/auth/me', '/auth/csrf-token']);
    expect(getCsrfToken()).toBe('restored-session-token');

    fireEvent.click(screen.getByRole('button', { name: 'Protected write' }));
    await waitFor(() => expect(requests.some((request) => request.url === '/teachers')).toBe(true));
    const write = requests.find((request) => request.url === '/teachers');
    expect(write.headers.get('X-CSRF-Token')).toBe('restored-session-token');
  });

  it('keeps initialization pending until CSRF restoration completes', async () => {
    let resolveCsrf;
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      if (config.url === '/auth/me') return response(config, { data: { user: user() } });
      if (config.url === '/auth/csrf-token') {
        return new Promise((resolve) => {
          resolveCsrf = () => resolve(response(config, { data: { csrfToken: 'restored-token' } }));
        });
      }
      return response(config, { data: {} });
    };

    renderAuth();
    await waitFor(() => expect(requests.some((request) => request.url === '/auth/csrf-token')).toBe(true));
    expect(screen.getByTestId('status')).toHaveTextContent('initializing');
    resolveCsrf();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
  });

  it('preserves login token rotation and logout behavior', async () => {
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      if (config.url === '/auth/me') fail(config, 401, { message: 'Authentication required' });
      if (config.url === '/auth/csrf-token') {
        return response(config, { data: { csrfToken: 'pre-login-token' } });
      }
      if (config.url === '/auth/login') {
        return response(config, { data: { user: user(), csrfToken: 'rotated-login-token' } });
      }
      return response(config, { data: null });
    };

    renderAuth();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));

    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));
    const loginRequest = requests.find((request) => request.url === '/auth/login');
    expect(loginRequest.headers.get('X-CSRF-Token')).toBe('pre-login-token');
    expect(getCsrfToken()).toBe('rotated-login-token');

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    const logoutRequest = requests.find((request) => request.url === '/auth/logout');
    expect(logoutRequest.headers.get('X-CSRF-Token')).toBe('rotated-login-token');
    expect(getCsrfToken()).toBeNull();
  });

  it('does not expose the restored session when CSRF initialization fails', async () => {
    apiClient.defaults.adapter = async (config) => {
      requests.push(config);
      if (config.url === '/auth/me') return response(config, { data: { user: user() } });
      fail(config, 503, { message: 'Authentication service unavailable' });
    };

    renderAuth();

    expect(await screen.findByRole('alert')).toHaveTextContent('Authentication service unavailable');
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    expect(getCsrfToken()).toBeNull();
  });
});
