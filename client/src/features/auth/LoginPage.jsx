import { useEffect, useState } from 'react';
import { Eye, EyeOff, LockKeyhole, School } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { useAuth } from './AuthContext.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';
import { Input } from '../../components/ui/Input.jsx';

export default function LoginPage() {
  const { isAuthenticated, isInitializing, user, login, initializationError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setSubmitError('');
  }, [email, password]);

  if (!isInitializing && isAuthenticated) {
    const destination = user?.mustChangePassword
      ? '/change-password'
      : user?.role === 'admin'
        ? '/admin'
        : '/teacher';
    return <Navigate to={destination} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) nextErrors.email = 'Enter a valid email address.';
    if (!password) nextErrors.password = 'Enter your password.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    setSubmitError('');
    try {
      const authenticatedUser = await login(email, password);
      if (authenticatedUser.mustChangePassword) navigate('/change-password', { replace: true });
      else navigate(authenticatedUser.role === 'admin' ? '/admin' : '/teacher', {
        replace: true,
        state: { from: location.state?.from },
      });
    } catch (error) {
      const status = error.response?.status;
      if (status === 401) setSubmitError('Invalid email or password.');
      else if (status === 429) setSubmitError('Too many login attempts. Please try again later.');
      else setSubmitError(getApiErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-app lg:grid-cols-[minmax(320px,42%)_1fr]">
      <section className="flex min-h-screen flex-col justify-center px-6 py-10 sm:px-10 lg:px-[12%]">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-9 flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-lg bg-primary text-white">
              <School size={23} aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold text-ink">School Management</p>
              <p className="text-xs text-muted">Administration workspace</p>
            </div>
          </div>

          <header className="mb-7">
            <h1 className="text-2xl font-bold tracking-tight text-ink">Sign in</h1>
            <p className="mt-2 text-sm text-muted">Enter your account credentials to continue.</p>
          </header>

          {submitError && (
            <Alert variant="error" className="mb-5" role="alert">
              {submitError}
            </Alert>
          )}
          {!submitError && initializationError && (
            <Alert variant="warning" className="mb-5" role="status">
              {initializationError}
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="space-y-5">
              <Input
                label="Email address"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                error={errors.email}
              />
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                error={errors.password}
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="rounded p-1 text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                }
              />
            </div>

            <Button type="submit" className="mt-7 w-full" loading={isSubmitting}>
              <LockKeyhole size={17} aria-hidden="true" />
              Sign in
            </Button>
          </form>
        </div>
      </section>

      <aside className="hidden min-h-screen bg-primary lg:flex lg:flex-col lg:justify-between lg:p-12">
        <p className="text-sm font-semibold text-white/70">School operations</p>
        <div className="max-w-md">
          <p className="text-3xl font-semibold leading-tight text-white">
            One clear workspace for students, staff and daily school operations.
          </p>
          <div className="mt-8 h-px w-16 bg-white/40" />
        </div>
        <p className="text-xs text-white/60">Secure role-based access</p>
      </aside>
    </main>
  );
}
