import { useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  CalendarCheck,
  X,
  KeyRound,
  ClipboardCheck,
  UserCog,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext.jsx';
import { getApiErrorMessage } from '../../services/apiClient.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';

const adminNav = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard },
  { label: 'Students', to: '/admin/students', icon: GraduationCap, disabled: true },
  { label: 'Teachers', to: '/admin/teachers', icon: UserCog, disabled: true },
  { label: 'Academics', to: '/admin/academics', icon: CalendarCheck, disabled: true },
  { label: 'Attendance', to: '/admin/attendance', icon: ClipboardCheck, disabled: true },
  { label: 'Fees', to: '/admin/fees', icon: CircleDollarSign, disabled: true },
  { label: 'Reports', to: '/admin/reports', icon: BarChart3, disabled: true },
  { label: 'Settings', to: '/admin/settings', icon: Settings, disabled: true },
];

const teacherNav = [
  { label: 'Overview', to: '/teacher', icon: LayoutDashboard },
  { label: 'Assigned classes', to: '/teacher/classes', icon: Users, disabled: true },
  { label: 'Attendance', to: '/teacher/attendance', icon: ClipboardCheck, disabled: true },
];

function Navigation({ items, collapsed, onNavigate }) {
  return (
    <nav className="space-y-1" aria-label="Primary navigation">
      {items.map(({ label, to, icon: Icon, disabled }) => (
        disabled ? (
          <button
            key={label}
            type="button"
            disabled
            title={collapsed ? label : 'Available in a later milestone'}
            className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-slate-400"
          >
            <Icon size={18} aria-hidden="true" />
            {!collapsed && <span>{label}</span>}
          </button>
        ) : (
          <NavLink
            key={label}
            to={to}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-ink'}`
            }
          >
            <Icon size={18} aria-hidden="true" />
            {!collapsed && <span>{label}</span>}
          </NavLink>
        )
      ))}
    </nav>
  );
}

export default function ApplicationShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const items = user?.role === 'admin' ? adminNav : teacherNav;

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logout();
      setLogoutOpen(false);
      navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(getApiErrorMessage(error));
    } finally {
      setLoggingOut(false);
    }
  }

  const pageTitle = items.find((item) => item.to === location.pathname)?.label || 'Workspace';

  return (
    <div className="min-h-screen bg-app">
      {mobileOpen && (
        <button type="button" aria-label="Close navigation overlay" className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}
      <aside className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-white transition-transform duration-200 lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} ${collapsed ? 'lg:w-[72px]' : 'lg:w-60'} w-[272px]`}>
        <div className={`flex h-16 items-center border-b border-border ${collapsed ? 'lg:justify-center lg:px-3' : 'justify-between px-4'}`}>
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white"><ShieldCheck size={19} /></div>
            {!collapsed && <div><p className="text-sm font-bold leading-tight text-ink">SMS</p><p className="text-xs text-muted">School workspace</p></div>}
          </div>
          <button type="button" onClick={() => setMobileOpen(false)} className="rounded p-1 text-muted lg:hidden" aria-label="Close navigation"><X size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <Navigation items={items} collapsed={collapsed} onNavigate={() => setMobileOpen(false)} />
        </div>
        <div className="border-t border-border p-3">
          <button type="button" onClick={() => navigate('/change-password')} className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 ${collapsed ? 'lg:justify-center' : ''}`}>
            <KeyRound size={18} /><span className={collapsed ? 'lg:hidden' : ''}>Change password</span>
          </button>
          <button type="button" onClick={() => setLogoutOpen(true)} className={`mt-1 flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-danger ${collapsed ? 'lg:justify-center' : ''}`}>
            <LogOut size={18} /><span className={collapsed ? 'lg:hidden' : ''}>Sign out</span>
          </button>
          <button type="button" onClick={() => setCollapsed((value) => !value)} className="mt-3 hidden min-h-9 w-full items-center justify-center rounded-lg border border-border text-muted hover:bg-slate-50 lg:flex" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>
      </aside>

      <div className={`min-h-screen transition-[padding] duration-200 ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-60'}`}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-muted hover:bg-slate-100 lg:hidden" aria-label="Open navigation"><Menu size={20} /></button>
            <div>
              <p className="text-xs font-medium text-muted">{user?.role === 'admin' ? 'Administrator' : 'Teacher'}</p>
              <h1 className="text-base font-bold text-ink">{pageTitle}</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-48 truncate text-sm font-semibold text-ink">{user?.name}</p>
              <p className="max-w-48 truncate text-xs text-muted">{user?.email}</p>
            </div>
            <div className="flex size-9 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-primary" aria-label={user?.name}>
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <Modal open={logoutOpen} title="Sign out" description="End this session and return to the sign-in page?" onClose={() => !loggingOut && setLogoutOpen(false)}>
        {logoutError && <Alert variant="error" className="mb-4">{logoutError}</Alert>}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setLogoutOpen(false)} disabled={loggingOut}>Cancel</Button>
          <Button variant="danger" onClick={handleLogout} loading={loggingOut}>Sign out</Button>
        </div>
      </Modal>
    </div>
  );
}
