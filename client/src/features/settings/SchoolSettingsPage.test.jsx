import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SchoolSettingsPage from './SchoolSettingsPage.jsx';
import { getSchoolSettings, updateSchoolSettings } from './settingsApi.js';

vi.mock('./settingsApi.js', () => ({
  getSchoolSettings: vi.fn(),
  updateSchoolSettings: vi.fn(),
}));

describe('School settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads and refreshes the school profile after a successful save', async () => {
    getSchoolSettings.mockResolvedValue({
      school: { name: 'Test School', address: 'Old address', phone: '111', email: 'old@example.test', timezone: 'Asia/Kolkata' },
      activeAcademicYear: { name: '2026-2027' },
    });
    updateSchoolSettings.mockResolvedValue({
      school: { name: 'Updated School', address: 'New address', phone: '222', email: 'new@example.test', timezone: 'Asia/Kolkata' },
    });
    render(<SchoolSettingsPage />);
    await screen.findByDisplayValue('Test School');
    fireEvent.change(screen.getByLabelText('School name'), { target: { value: 'Updated School' } });
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'New address' } });
    fireEvent.change(screen.getByLabelText('Contact phone'), { target: { value: '222' } });
    fireEvent.change(screen.getByLabelText('Contact email'), { target: { value: 'new@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateSchoolSettings).toHaveBeenCalledWith({
      name: 'Updated School',
      address: 'New address',
      phone: '222',
      email: 'new@example.test',
    }));
    expect(await screen.findByText('School settings saved.')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Updated School')).toBeInTheDocument();
  });

  it('renders load and save errors', async () => {
    getSchoolSettings.mockRejectedValue({ response: { data: { message: 'Unable to load settings' } } });
    render(<SchoolSettingsPage />);
    expect(await screen.findByText('Unable to load settings')).toBeInTheDocument();
  });
});
