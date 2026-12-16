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

## 3. Authentication Screens

- Login page.

## 4. Admin Screens

### Dashboard

- Summary of students.
- Summary of teachers.
- Class group overview.
- Attendance summary.
- Fee summary.

### Student Management

- Student list.
- Add student.
- Student details.
- Edit student.
- Search and filter students.

### Teacher Management

- Teacher list.
- Add teacher.
- Teacher details.
- Edit teacher.
- Change teacher account status.

### Academic Management

- Class group list.
- Create class group.
- Edit class group.
- Assign class teacher.
- Manage student enrollments.
- View students in a class group.

### Attendance Management

- Select class group.
- Select attendance date.
- View enrolled students.
- Mark attendance.
- View attendance history.

### Fee Management

- Fee record list.
- Create fee record.
- Record payment.
- View payment history.
- View outstanding balances.

### Reports

- Attendance reports.
- Fee reports.

## 5. Teacher Screens

### Dashboard

- Assigned class groups.
- Student overview.
- Attendance-related summary.

### Assigned Classes

- List assigned class groups.
- View students in a class group.

### Attendance

- Select assigned class group.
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

Organize the React frontend by feature.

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
        students/
        teachers/
        academics/
        attendance/
        fees/
      services/

Future features such as parents, students and announcements can be added as separate modules.

## 10. MVP Exclusions

Do not build these screens in the initial version:

- Parent portal.
- Student portal.
- Announcements.
- Homework.
- Online payments.
- Advanced timetable.

## 11. Design Implementation Note

The screen inventory is a functional baseline, not a finalized visual design.

Create wireframes or screen layouts before implementing complex screens. Keep shared UI components reusable and avoid duplicating the same layout across modules.
