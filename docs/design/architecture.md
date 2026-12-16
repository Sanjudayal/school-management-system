# System Architecture

## 1. Architecture Style

The School Management System follows a Modular Monolithic Architecture.

The application is developed as one system, but its code is separated into independent feature modules.

This approach is suitable for the initial project because it is easier to develop, test, deploy and maintain than a microservices architecture.

## 2. Main Architecture Layers

### Frontend — React

Responsibilities:

- Display application screens.
- Handle user interactions.
- Manage UI state.
- Validate basic form input for user experience.
- Communicate with backend APIs.
- Display loading, success and error states.

The frontend must not be responsible for enforcing security permissions.

### Backend — Node.js and Express

Responsibilities:

- Expose REST API endpoints.
- Authenticate users.
- Authorize requests.
- Validate incoming data.
- Execute business logic.
- Enforce school-level data isolation.
- Communicate with MongoDB.
- Return consistent API responses.

### Database — MongoDB

Responsibilities:

- Store users and role information.
- Store student and teacher records.
- Store classes and enrollments.
- Store attendance records.
- Store fee obligations and payment transactions.

Mongoose will be used for database models, validation and database operations.

## 3. High-Level Architecture

```text
                 USERS
                   |
          React Frontend
                   |
             REST / JSON
                   |
          Express Backend
                   |
       -----------------------
       |          |          |
   Middleware  Modules   Validation
       |          |
       |    ----------------------
       |    |    |    |    |     |
      Auth Students Teachers Attendance Fees
                   |
              Mongoose
                   |
                MongoDB
```

## 4. Backend Module Organization

The backend will be organized by business features.

Expected modules:

- auth: Login, logout and authentication.
- users: User accounts and role information.
- students: Student records.
- teachers: Teacher records.
- academics: Classes, sections and enrollments.
- attendance: Attendance operations.
- fees: Fee records and payments.
- reports: Administrative reports.

Each module should have clearly defined responsibilities.

## 5. Request Processing Flow

Example: A teacher records attendance.

1. Teacher opens the attendance screen in React.
2. React sends an authenticated request to the Express API.
3. Authentication middleware identifies the user.
4. Authorization logic verifies the teacher's permissions.
5. The attendance module validates the submitted data.
6. The backend verifies that the teacher is assigned to the requested class group.
7. Mongoose performs the database operation.
8. MongoDB stores the attendance records.
9. Express returns a structured JSON response.
10. React displays the result.

## 6. Security Architecture

Security checks must be performed on the backend.

Important controls:

- Secure password hashing.
- Authentication middleware.
- Centralized role-based authorization.
- Teacher-to-class assignment checks.
- School-context enforcement.
- Backend validation.
- Consistent error handling.

The client must never be trusted to provide its own permissions or authoritative school identity.

## 7. Extensibility

The architecture should support future modules such as:

- Parent portal.
- Student portal.
- Announcements.
- Homework.
- Timetable.
- Notifications.

Future features should integrate through clear module boundaries and shared services rather than requiring a rewrite of existing modules.

## 8. Architectural Constraints

- Use a modular monolith for the initial version.
- Avoid microservices.
- Avoid unnecessary abstractions.
- Keep business logic out of route handlers.
- Do not duplicate authentication or authorization logic across modules.
- Preserve existing data and established decisions when adding features.
