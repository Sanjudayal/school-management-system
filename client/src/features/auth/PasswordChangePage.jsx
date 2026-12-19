import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { useAuth } from './AuthContext.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';

export default function PasswordChangePage({ required }) {
  const { changePassword, logout, user } = useAuth();
  const mandatory = Boolean(required || user?.mustChangePassword);
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!currentPassword) nextErrors.currentPassword = 'Enter your current password.';
    if (newPassword.length < 12) nextErrors.newPassword = 'Use at least 12 characters.';
    if (new TextEncoder().encode(newPassword).length > 72) nextErrors.newPassword = 'Password must not exceed 72 UTF-8 bytes.';
    if (confirmPassword !== newPassword) nextErrors.confirmPassword = 'Passwords do not match.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitError('');
    setIsSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      navigate('/login', { replace: true, state: { passwordChanged: true } });
    } catch (error) {
      const status = error.response?.status;
      if (status === 400) setSubmitError(error.response?.data?.message || 'Unable to change password.');
      else if (status === 401) {
        setSubmitError('Your session has expired. Sign in again.');
        await logout().catch(() => {});
        navigate('/login', { replace: true });
      } else setSubmitError(getApiErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-app px-4 py-10">
      <section className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex size-11 items-center justify-center rounded-lg bg-primary text-white">
          <KeyRound size={21} aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-ink">{mandatory ? 'Change required password' : 'Change password'}</h1>
        <p className="mt-2 text-sm text-muted">
          {mandatory
            ? 'Complete this secure password update before accessing the workspace.'
            : `Update the password for ${user?.email || 'your account'}.`}
        </p>
        {submitError && <Alert variant="error" className="mt-5" role="alert">{submitError}</Alert>}
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <Input label="Current password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" error={errors.currentPassword} />
          <Input label="New password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" error={errors.newPassword} hint="At least 12 characters and no more than 72 UTF-8 bytes." />
          <Input label="Confirm new password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" error={errors.confirmPassword} />
          <Button type="submit" className="w-full" loading={isSubmitting}>Change password</Button>
          {!mandatory && (
            <Button type="button" variant="secondary" className="w-full" onClick={() => navigate(-1)}>Cancel</Button>
          )}
        </form>
      </section>
    </main>
  );
}
