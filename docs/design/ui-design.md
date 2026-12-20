# UI Design

## 1. UI Objectives

The interface should be:

- Simple and easy to understand.
- Responsive on desktop, tablet and mobile.
- Consistent across all modules.
- Suitable for school administrators and teachers.
- Designed around clear navigation and common tasks.

## 2. User Roles

The MVP supports two user roles:

1. Admin
2. Teacher

Each role should see only the navigation and screens relevant to its permissions.

## 3. Authentication & Account Screens

- Login page.
- Change password flow (including mandatory temporary-password change after Admin-triggered reset).

## 4. Admin Screens

### Dashboard

- Summary of students.
- Summary of teachers.
- Class group overview (active academic year).
- Attendance summary.
- Fee summary.

### School & Academic Year Settings

- View and update school settings (name, contact details, timezone).
- List academic years.
- Create academic year.
- Activate academic year.

### Student Management

- Student list.
- Add student.
- Student details.
- Edit student.
- Deactivate / reactivate student.
- Search and filter students.

### Teacher Management

- Teacher list.
- Add teacher (with login credentials).
- Teacher details.
- Edit teacher.
- Activate / deactivate teacher account and employment status.
- Reset teacher password (issues temporary password).

### Academic Management

- Class group list (scoped to active academic year by default, with historical filter).
- Create class group (with optional section).
- Class group details and enrolled student roster.
- Edit class group.
- Assign, change, or remove class teacher.
- Enroll student and manage student enrollments.
- Transfer student between class groups.

### Attendance Management

- Select class group (all school class groups available to Admin).
- Select attendance date (`YYYY-MM-DD`, non-future).
- View enrolled students.
- Mark attendance.
- View attendance history.

### Fee Management

- Fee record list.
- Create fee record (currency formatted from integer `paise`).
- Record payment.
- View payment history.
- View outstanding balances.

### Reports

- Attendance reports (aggregated across yearly enrollments).
- Fee reports (aggregated across yearly enrollments).

## 5. Teacher Screens

### Dashboard

- Assigned class groups.
- Student overview.
- Attendance-related summary.

### Assigned Classes

- List assigned class groups.
- View students in an assigned class group (basic identification and enrollment fields only: student ID, admission number, name, gender, class, section, enrollment status).

### Attendance

- Select assigned class group.
- Select attendance date (`YYYY-MM-DD`, non-future).
- View students.
- Mark attendance.
- View attendance history.

## 6. Shared UI Components

Expected reusable components:

- Application layout.
- Sidebar/navigation.
- Header.
- Page title.
- Buttons.
- Form fields.
- Select fields.
- Tables.
- Search and filter controls.
- Confirmation dialogs.
- Loading indicators.
- Empty states.
- Error messages.
- Success notifications.

## 7. UI Behaviour

Every data-driven screen should handle:

- Loading state.
- Success state.
- Error state.
- Empty state.
- Form validation.
- Confirmation for important actions.

## 8. Responsive Design

The interface should work on:

- Desktop.
- Tablet.
- Mobile browsers.

Tables and navigation should adapt appropriately to smaller screens.

## 9. Frontend Organization

Organize the React (`Vite` + `React Router` + `Tailwind CSS` + `Axios`) frontend by feature.

Suggested structure:

    client/src/
      app/
        routes/
        providers/
      components/
        common/
        layout/
      features/
        auth/
        dashboard/
        settings/
        students/
        teachers/
        academics/
        attendance/
        fees/
        reports/
      services/

Future features such as parents, students and announcements can be added as separate modules.

## 10. MVP Exclusions

Do not build these screens in the initial version:

- Additional Admin user management UI.
- Public registration / self-signup screens.
- Parent portal.
- Student portal.
- Announcements.
- Homework.
- Online payments.
- Advanced timetable.

## 11. Design Implementation Note

The screen inventory is a functional baseline, not a finalized visual design.

Create wireframes or screen layouts before implementing complex screens. Keep shared UI components reusable and avoid duplicating the same layout across modules.

## 12. Frontend Implementation Standards

- Use the centralized Tailwind theme in `client/src/index.css`: neutral application background, white surfaces, forest-green primary accent, slate text, restrained semantic colors, and `Inter` or the system sans-serif fallback.
- Reuse the shared components in `client/src/components/ui/` (`Button`, `Input`, `Alert`, `Card`, `EmptyState`, `Modal`) instead of duplicating primitive styles.
- Use Lucide icons consistently. Do not use emojis or decorative illustrations as interface icons.
- Keep application screens structured and information-dense, using tables or cards only where they communicate real data.
- Use 150–250ms transitions for navigation and interaction states and support `prefers-reduced-motion`.
- Provide loading, error, empty, disabled and confirmation states for every interactive screen.
- Dashboard statistics must come from backend APIs. Do not fabricate counts, charts or activity feeds before those APIs exist.
- Preserve separate Admin and Teacher navigation groups and do not expose unsupported MVP modules.

## 13. Milestone 5.1 Implemented Screens

- Admin Teachers: searchable paginated teacher table, add/edit/detail dialogs, activate/deactivate confirmation and temporary-password reset.
- Admin Academics: academic-year creation and explicit activation, active-year indicator, class-group filtering, add/edit forms and teacher assignment/removal.
- Teacher Assigned Classes: read-only server-scoped list of the authenticated teacher's assigned class groups.
- Temporary passwords are never persisted in browser storage or shown in list/table output.
