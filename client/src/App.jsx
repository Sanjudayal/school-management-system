import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ApplicationShell from './components/layout/ApplicationShell.jsx';
import { AuthInitializationGate, MandatoryPasswordRoute, ProtectedRoute, PublicOnlyRoute } from './app/RouteGuards.jsx';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import PasswordChangePage from './features/auth/PasswordChangePage.jsx';
import AdminOverview from './features/dashboard/AdminOverview.jsx';
import TeacherOverview from './features/dashboard/TeacherOverview.jsx';
import StatusPage from './features/status/StatusPage.jsx';
import TeachersPage from './features/teachers/TeachersPage.jsx';
import AcademicsPage from './features/academics/AcademicsPage.jsx';
import AssignedClassesPage from './features/academics/AssignedClassesPage.jsx';
import StudentsPage from './features/students/StudentsPage.jsx';
import AttendancePage from './features/attendance/AttendancePage.jsx';
import FeesPage from './features/fees/FeesPage.jsx';
import ReportsPage from './features/reports/ReportsPage.jsx';
import SchoolSettingsPage from './features/settings/SchoolSettingsPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<AuthInitializationGate />}>
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route element={<PasswordChangePage />} path="/change-password" />
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route element={<MandatoryPasswordRoute />}>
                <Route element={<ApplicationShell />}>
                <Route element={<ProtectedRoute roles={['admin']} />}>
                  <Route path="/admin" element={<AdminOverview />} />
                  <Route path="/admin/teachers" element={<TeachersPage />} />
                  <Route path="/admin/academics" element={<AcademicsPage />} />
                  <Route path="/admin/students" element={<StudentsPage />} />
                  <Route path="/admin/attendance" element={<AttendancePage />} />
                  <Route path="/admin/fees" element={<FeesPage />} />
                  <Route path="/admin/reports" element={<ReportsPage role="admin" />} />
                  <Route path="/admin/settings" element={<SchoolSettingsPage />} />
                  <Route path="/admin/:module" element={<StatusPage type="not-found" />} />
                </Route>
                <Route element={<ProtectedRoute roles={['teacher']} />}>
                  <Route path="/teacher" element={<TeacherOverview />} />
                  <Route path="/teacher/classes" element={<AssignedClassesPage />} />
                  <Route path="/teacher/attendance" element={<AttendancePage />} />
                  <Route path="/teacher/:module" element={<StatusPage type="not-found" />} />
                </Route>
                </Route>
              </Route>
            </Route>

            <Route path="/unauthorized" element={<StatusPage type="unauthorized" />} />
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<StatusPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
