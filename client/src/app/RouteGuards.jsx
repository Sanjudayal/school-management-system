import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { getApiErrorMessage } from '../services/apiClient.js';

export function AuthInitializationGate() {
  const { isInitializing } = useAuth();
  if (!isInitializing) return <Outlet />;
  return (
    <main className="flex min-h-screen items-center justify-center bg-app">
      <div className="flex items-center gap-3 text-sm font-semibold text-muted">
        <span className="size-5 animate-spin rounded-full border-2 border-primary border-r-transparent" />
        Restoring session...
      </div>
    </main>
  );
}

export function ProtectedRoute({ roles }) {
  const { isAuthenticated, user, isInitializing, initializationError } = useAuth();
  const location = useLocation();
  if (isInitializing) return null;
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }
  if (initializationError) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { isAuthenticated, user, isInitializing } = useAuth();
  if (isInitializing) return null;
  if (!isAuthenticated) return <Outlet />;
  return (
    <Navigate
      to={user?.mustChangePassword ? '/change-password' : user?.role === 'admin' ? '/admin' : '/teacher'}
      replace
    />
  );
}

export function MandatoryPasswordRoute() {
  const { user } = useAuth();
  if (user?.mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}
