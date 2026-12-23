import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ApplicationShell from './ApplicationShell.jsx';

vi.mock('../../features/auth/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from '../../features/auth/AuthContext.jsx';

describe('Application shell role navigation', () => {
  it('shows reports and settings only for Admin', () => {
    useAuth.mockReturnValue({
      user: { name: 'Admin User', email: 'admin@example.test', role: 'admin' },
      logout: vi.fn(),
    });
    render(<MemoryRouter><ApplicationShell /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });

  it('does not show reports or settings for Teacher', () => {
    useAuth.mockReturnValue({
      user: { name: 'Teacher User', email: 'teacher@example.test', role: 'teacher' },
      logout: vi.fn(),
    });
    render(<MemoryRouter><ApplicationShell /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: 'Reports' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });
});
