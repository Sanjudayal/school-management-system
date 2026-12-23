import { useEffect, useState } from 'react';
import Card from '../../components/ui/Card.jsx';
import Input from '../../components/ui/Input.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import { getSchoolSettings, updateSchoolSettings } from './settingsApi.js';

export default function SchoolSettingsPage() {
  const [form, setForm] = useState({ name: '', address: '', phone: '', email: '' });
  const [timezone, setTimezone] = useState('');
  const [academicYear, setAcademicYear] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    getSchoolSettings()
      .then((value) => {
        if (!active) return;
        setForm({ name: value.school.name, address: value.school.address || '', phone: value.school.phone || '', email: value.school.email || '' });
        setTimezone(value.school.timezone);
        setAcademicYear(value.activeAcademicYear);
      })
      .catch((caught) => active && setError(getApiErrorMessage(caught)))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const value = await updateSchoolSettings(form);
      setForm({ name: value.school.name, address: value.school.address || '', phone: value.school.phone || '', email: value.school.email || '' });
      setTimezone(value.school.timezone);
      setSuccess('School settings saved.');
    } catch (caught) {
      setError(getApiErrorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Card className="p-6"><p className="text-sm text-muted">Loading settings…</p></Card>;
  return (
    <div>
      <header className="mb-6"><p className="text-sm text-muted">Administration</p><h2 className="mt-1 text-xl font-bold">School settings</h2></header>
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {success && <Alert variant="success" className="mb-4">{success}</Alert>}
      <Card className="max-w-3xl p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="School name" value={form.name} required maxLength={150} onChange={(event) => setForm((v) => ({ ...v, name: event.target.value }))} />
          <Input label="Address" value={form.address} maxLength={500} onChange={(event) => setForm((v) => ({ ...v, address: event.target.value }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Contact phone" value={form.phone} maxLength={30} onChange={(event) => setForm((v) => ({ ...v, phone: event.target.value }))} />
            <Input type="email" label="Contact email" value={form.email} maxLength={254} onChange={(event) => setForm((v) => ({ ...v, email: event.target.value }))} />
          </div>
          <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <Input label="Timezone (read-only)" value={timezone} disabled />
            <Input label="Active academic year (read-only)" value={academicYear?.name || 'None'} disabled />
          </div>
          <div className="flex justify-end"><Button type="submit" loading={saving}>Save changes</Button></div>
        </form>
      </Card>
    </div>
  );
}
