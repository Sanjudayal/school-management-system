# System Architecture

## 1. Architecture Style

The School Management System follows a Modular Monolithic Architecture.

The application is developed as one system, but its code is separated into independent feature modules.

This approach is suitable for the initial project because it is easier to develop, test, deploy and maintain than a microservices architecture.

## 2. Main Architecture Layers

### Frontend — React (Vite)

Responsibilities:

- Display application screens and client-side routes (`React Router`).
- Handle user interactions.
- Manage UI state.
- Validate basic form input for user experience.
- Communicate with backend APIs (`Axios`, including session cookies and CSRF tokens).
- Display loading, success and error states.

Built with `Vite` and styled with `Tailwind CSS`. The frontend must not be responsible for enforcing security permissions.

### Backend — Node.js and Express

Responsibilities:

- Expose REST API endpoints.
- Manage server-side authentication sessions (`express-session` + `connect-mongo`) and active-account verification.
- Enforce role-based authorization, resource-level checks, and CSRF synchronizer-token protection.
- Validate incoming data strictly (`Zod`) with field whitelisting.
- Execute business logic and coordinate cross-module shared services.
- Enforce trusted school-level data isolation (`{ schoolId, userId, role }`).
- Communicate with MongoDB Atlas via Mongoose (including transactions for multi-document operations).
- Return consistent API responses through centralized error handling.

### Database — MongoDB Atlas

Responsibilities:

- Store school settings, academic years, and server-side sessions (`connect-mongo`).
- Store users, role information, and teacher profiles.
- Store students, class groups, and enrollments.
- Store daily attendance records.
- Store fee obligations and payment transactions.

Mongoose will be used for database models, schema indexes, validation, transactions, and database operations.

## 3. High-Level Architecture

```text
                         USERS
                           |
           React Frontend (Vite + React Router)
                           |
            REST / JSON (Axios + Session Cookie + CSRF)
                           |
                    Express Backend
                           |
       -----------------------------------------
       |                   |                   |
   Middleware           Modules            Validation
 (Session, RBAC,           |                 (Zod)
  CSRF, Helmet,     -------------------------------------------
  Rate Limit,       |    |     |      |       |     |    |    |
  Error Handler)  Auth Users Students Teachers Acad. Att. Fees Reports
                           |
                 Shared Services & Mongoose
                           |
                     MongoDB Atlas
```

## 4. Backend Module Organization

The backend will be organized by business features.

Expected modules:

- `auth`: Login, logout, session management, CSRF protection, password changes, and active-account checks.
- `users`: User accounts, credential status (`isActive`, `mustChangePassword`), and session revocation helpers.
- `schools` / `academics`: School settings (`Schools`), academic years (`AcademicYears`), class groups, optional sections, class-teacher assignments, enrollments, and atomic transfers. (School settings and academic year services may live in `academics` or a dedicated `schools` submodule within the monolith.)
- `students`: Permanent student records and soft deactivation/reactivation.
- `teachers`: Teacher profiles, separated `employmentStatus`, and Admin-triggered teacher password resets.
- `attendance`: Canonical daily attendance recording, retrieval, and role-based access enforcement.
- `fees`: Fee obligations (`totalAmount`, `outstandingBalance`), transactional payment recording (`paise`), and payment history.
- `reports`: Dashboards and yearly/module summaries aggregated across relevant enrollments.

Each module must maintain clear boundaries: cross-module interactions (e.g., `attendance` or `fees` verifying enrollments/assignments, or `teachers` deactivating a `User` and clearing active-year `ClassGroup` assignments) must invoke exported shared service functions with a mandatory trusted authentication context (`{ schoolId, userId, role }`) rather than reaching directly across module internals.

## 5. Request Processing Flow

Example: A teacher records attendance.

1. Teacher opens the attendance screen in React.
2. React sends an authenticated request (`Axios` with session cookie and CSRF token) to the Express API.
3. Session and authentication middleware (`express-session` + `connect-mongo`) resolves the user, verifies `Users.isActive`, checks `mustChangePassword` restrictions, and attaches trusted `{ schoolId, userId, role }` context.
4. Security middleware verifies the CSRF token and centralized RBAC authorization.
5. `Zod` validation middleware validates the request body/params and whitelists allowed fields.
6. The `attendance` module validates the `YYYY-MM-DD` date against the school's local calendar (`Schools.timezone`, rejecting future dates) and calls shared `academics`/`teachers` service functions to verify the teacher is assigned to the requested class group (Admin bypasses teacher-assignment restriction within the school).
7. Mongoose performs the database operation scoped by `schoolId`.
8. MongoDB Atlas stores the attendance records while enforcing unique daily constraints.
9. Express returns a structured JSON response (or centralized error handler formats errors safely).
10. React displays the result.

## 6. Security Architecture

Security checks must be performed on the backend.

Important controls:

- Secure password hashing (`bcrypt`).
- Server-side session authentication (`express-session` + `connect-mongo`) with `HttpOnly`, `Secure` (production), and `SameSite` cookies.
- Synchronizer-token CSRF protection for state-changing requests (exact details finalized during auth milestone).
- Active-account verification (`Users.isActive`) and session revocation on logout, password change/reset, and deactivation.
- Centralized role-based authorization, teacher-to-class assignment checks, and minimum-field student projections for teachers.
- Mandatory trusted school-context enforcement (`{ schoolId, userId, role }`) in all school-owned queries and shared services.
- Strict backend input validation (`Zod`) and explicit field whitelisting to prevent NoSQL operator injection and mass assignment.
- Security headers (`Helmet`), login/API rate limiting (`express-rate-limit`), and strict CORS configuration.
- Centralized error handling without leaking stack traces or database internals.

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
