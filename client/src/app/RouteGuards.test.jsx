import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ProtectedRoute, PublicOnlyRoute } from './RouteGuards.jsx';

let authState;

vi.mock('../features/auth/AuthContext.jsx', () => ({
  useAuth: () => authState,
}));

describe('route guards', () => {
  it('redirects unauthenticated users to login', () => {
    authState = {
      isInitializing: false,
      isAuthenticated: false,
      user: null,
      initializationError: '',
    };
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/admin" element={<div>Admin area</div>} />
          </Route>
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Login page')).toBeInTheDocument();
  });

  it('redirects authenticated users away from login', () => {
    authState = {
      isInitializing: false,
      isAuthenticated: true,
      user: { role: 'teacher', mustChangePassword: false },
      initializationError: '',
    };
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<div>Login page</div>} />
          </Route>
          <Route path="/teacher" element={<div>Teacher area</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Teacher area')).toBeInTheDocument();
  });

  it('rejects an authenticated user with the wrong role', () => {
    authState = {
      isInitializing: false,
      isAuthenticated: true,
      user: { role: 'teacher', mustChangePassword: false },
      initializationError: '',
    };
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="/admin" element={<div>Admin area</div>} />
          </Route>
          <Route path="/unauthorized" element={<div>Unauthorized</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Unauthorized')).toBeInTheDocument();
  });
});
