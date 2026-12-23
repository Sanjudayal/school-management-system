# REST API Design

## 1. API Overview

The backend exposes REST APIs using Express.js.

- Base path: `/api`
- Data format: JSON
- Communication: HTTP/HTTPS
- Authentication: Server-side session cookies (`express-session` + `connect-mongo`) with `HttpOnly`, `Secure` (production), `SameSite`, active-account verification, and synchronizer-token CSRF protection.

## 2. API Conventions

Use:

- GET to retrieve resources.
- POST to create resources or submit operations.
- PUT to replace/update a resource.
- PATCH to update selected fields or status.
- DELETE only where permanent deletion is appropriate and safe.

Use plural resource names and meaningful endpoint paths.

List endpoints should support pagination and relevant filters.

## 3. Authentication APIs

| Method | Endpoint           | Purpose                                                              |
| ------ | ------------------ | -------------------------------------------------------------------- |
| GET    | /api/auth/csrf-token | Issue or retrieve the current session's CSRF synchronizer token      |
| POST   | /api/auth/login    | Authenticate user and establish session (no public registration)     |
| POST   | /api/auth/logout   | Destroy server-side session and clear cookie                         |
| GET    | /api/auth/me       | Get current authenticated user (includes `mustChangePassword` flag)  |
| PATCH  | /api/auth/password | Change own password (verifies current password; revokes sessions)    |

### Authentication Request and Response Contracts

Before any state-changing request, the client calls `GET /api/auth/csrf-token` with credentials enabled. The response is `200` with `data.csrfToken` (a 64-character hexadecimal token); the browser stores the accompanying `HttpOnly` session cookie. Send the token in the `X-CSRF-Token` header for every `POST`, `PUT`, `PATCH`, and `DELETE` request, including login and logout. Missing or invalid tokens return a sanitized `403` response. Authentication responses use `Cache-Control: no-store`.

`POST /api/auth/login` accepts only `{ "email": "admin@example.test", "password": "..." }`. Email is trimmed and lowercased. On success it regenerates the session ID and returns `{ success, message, data: { user, csrfToken } }`; the returned CSRF token replaces the pre-login token. The safe `user` fields are `_id`, `name`, `email`, `role`, `schoolId`, and `mustChangePassword`. Client-supplied `schoolId` or `role` is rejected. Invalid credentials and inactive users share the same `401` response. Login is limited to five attempts per 15 minutes per client IP.

`GET /api/auth/me` returns `{ success, message, data: { user } }`, with the same safe user fields; unauthenticated or stale sessions receive `401`.

`POST /api/auth/logout` accepts no body and requires `X-CSRF-Token`. On success it destroys the session, expires the cookie, and returns `{ success: true, message, data: null }`.

`PATCH /api/auth/password` accepts only `{ "currentPassword": "...", "newPassword": "..." }` and requires both an authenticated session and `X-CSRF-Token`. The new password follows the existing 12-character minimum and 72-byte UTF-8 maximum. Success clears `mustChangePassword`, invalidates every existing session, clears the current cookie, and returns `{ success: true, message, data: null }`; the user signs in again.

The server resolves exactly one configured School for login and rejects missing or ambiguous configuration. School ID and role always come from the persisted User record, never the request. Future protected module routes should compose authentication, trusted school context, role authorization, and mandatory-password-change middleware. `/api/auth/me`, CSRF issuance, logout, and password change remain available during mandatory password change.

For local setup, generate `SESSION_SECRET` on your own machine using:

    node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"

Copy the command output into the local `server/.env`; do not commit or share it. `SESSION_TTL_HOURS` defaults to eight hours (allowed range: 1–168). Configure `TRUST_PROXY_HOPS` to the exact known reverse-proxy hop count when deployed behind a proxy; do not enable unrestricted proxy trust.

## 3.1 School Settings and Academic Year APIs (Admin-Only)

| Method | Endpoint                         | Purpose                                                    |
| ------ | -------------------------------- | ---------------------------------------------------------- |
| GET    | /api/school                      | Get school profile, timezone, and active academic year     |
| PATCH  | /api/school                      | Update minimal school settings (name, contact, timezone)   |
| GET    | /api/academic-years              | List academic years for the school                         |
| POST   | /api/academic-years              | Create a new academic year                                 |
| PATCH  | /api/academic-years/:id/activate | Activate an academic year (sets `activeAcademicYearId`)    |

By default, list and dashboard queries scope to the school's `activeAcademicYearId` unless an explicit `academicYearId` filter is provided for historical records. Activating a different year returns `409` while active enrollments remain in the outgoing year; administrators must explicitly close those enrollments first. Activation does not promote, migrate or close records (`D-38`).

## 4. Student APIs (Admin-Only)

| Method | Endpoint                 | Purpose                                 |
| ------ | ------------------------ | --------------------------------------- |
| GET    | /api/students            | List students                           |
| POST   | /api/students            | Create student                          |
| GET    | /api/students/:id        | Get student                             |
| PUT    | /api/students/:id        | Update student                          |
| PATCH  | /api/students/:id/status | Activate/deactivate (archive) student   |

Student management endpoints expose full student PII (guardian contacts, address, date of birth) and are restricted to Admin. Teachers view only minimal student roster fields through their assigned class-group/enrollment endpoints (`D-33`).

Student list filtering supports `search`, `status=active|inactive`, `classGroupId`, `academicYearId`, `page`, and `limit`. Student creation accepts `{ admissionNumber, name, dateOfBirth, gender, phone?, address?, guardianName?, guardianPhone?, classGroupId?, enrollmentDate? }`; supplying `classGroupId` creates the permanent Student and initial active Enrollment atomically in the active academic year. Updates whitelist the same permanent identity fields except enrollment fields. Status updates accept `{ status: 'active' | 'inactive' }`. Deactivation closes the active enrollment as `completed` with `closureReason: 'student_deactivation'`; reactivation is account-only and does not restore historical enrollment.

Student information updates use `PUT /api/students/:id` as listed in the endpoint contract; `PATCH /api/students/:id/status` is a distinct status operation. There is no general student `PATCH` endpoint.

Enrollment operations use `GET /api/enrollments`, `POST /api/enrollments`, `PATCH /api/enrollments/:id/status`, and `POST /api/enrollments/transfer`. Enrollment creation accepts `{ studentId, classGroupId, enrollmentDate? }`; the Student must be active and the class must belong to the School's current active academic year. Status updates accept `{ status: 'completed', closureReason: 'academic_completion' | 'manual_closure' }`; transfers must use the dedicated atomic endpoint. Transfer accepts `{ studentId, expectedCurrentEnrollmentId, destinationClassGroupId, enrollmentDate? }`, and closes the expected active enrollment with `closureReason: 'class_transfer'` before creating the destination active enrollment. If the expected ID no longer matches, the API returns `409` and requires refreshing student details. Student deactivation, enrollment mutations and year activation take shared transactional School/Student version writes; these counters are internal and do not replace the unique active-enrollment index.

The active-enrollment index declaration is `{ schoolId: 1, studentId: 1 }`, unique with `partialFilterExpression: { status: 'active' }`, named `unique_active_enrollment_per_student`. Server startup awaits index creation before listening. Operators can inspect it in Atlas Data Explorer under the `studentenrollments` collection's **Indexes** tab.

## 5. Teacher APIs (Admin-Only)

| Method | Endpoint                   | Purpose                                                                                |
| ------ | -------------------------- | -------------------------------------------------------------------------------------- |
| GET    | /api/teachers              | List teachers                                                                          |
| POST   | /api/teachers              | Create teacher profile and login account                                               |
| GET    | /api/teachers/:id          | Get teacher                                                                            |
| PUT    | /api/teachers/:id          | Update teacher                                                                         |
| PATCH  | /api/teachers/:id/status   | Activate/deactivate teacher (`employmentStatus`, `Users.isActive`, revoke sessions, clear active-year `classTeacherId`) |
| PATCH  | /api/teachers/:id/password | Reset teacher password (sets temporary password, `mustChangePassword = true`, revokes sessions) |

## 6. Class Group and Enrollment APIs

| Method | Endpoint                            | Purpose                                                        |
| ------ | ----------------------------------- | -------------------------------------------------------------- |
| GET    | /api/class-groups                   | List class groups (Admin: all; Teacher: assigned only)         |
| GET    | /api/class-groups/:id               | Get class group details and enrolled student roster            |
| POST   | /api/class-groups                   | Create class group (Admin-only; prevents normalized duplicates)|
| PUT    | /api/class-groups/:id               | Update class group (Admin-only)                                |
| PATCH  | /api/class-groups/:id/class-teacher | Assign, change, or remove class teacher (Admin-only, nullable) |
| POST   | /api/enrollments                    | Enroll student (Admin-only; max one `active` per student)      |
| GET    | /api/enrollments                    | List enrollments (Admin: all; Teacher: assigned groups only)   |
| POST   | /api/enrollments/transfer           | Atomically transfer student to a new class group (Admin-only)  |
| PATCH  | /api/enrollments/:id/status         | Update enrollment status (Admin-only)                          |

For `GET /api/class-groups/:id` and `GET /api/enrollments`, Teacher responses must project only minimal student fields (`studentId`, `admissionNumber`, `name`, `gender`, `class`, `section`, `enrollmentStatus`).

`PUT /api/class-groups/:id` cannot change `academicYearId`; it returns `409` if any enrollment references that class group, preserving historical grade/section identity. Identity updates coordinate transactionally with enrollment creation.

## 7. Attendance APIs

| Method | Endpoint            | Purpose                      |
| ------ | ------------------- | ---------------------------- |
| GET    | /api/attendance     | Retrieve a class/date register |
| GET    | /api/attendance/history | Retrieve filtered attendance history |
| POST   | /api/attendance/bulk | Atomically submit a complete register |
| PUT    | /api/attendance/:id | Correct an attendance record |

- **Role scoping:** Admin can view and manage attendance across all class groups within the school; Teachers can view and manage attendance only for their assigned class groups (`D-33`).
- **Date validation:** `attendanceDate` must be a valid `YYYY-MM-DD` string and must not be in the future relative to `Schools.timezone` (`D-31`).
- **Duplicate prevention:** Duplicate daily attendance for the same enrollment and date is prevented.
- **D-41 contract:** `GET /api/attendance?classGroupId=<id>&attendanceDate=YYYY-MM-DD` returns the class roster, existing records, unmarked state, counts and revisions. A record already stored for the same school, permanent student and date but attached to a previous enrollment is shown in the destination roster with its status as read-only; only records for students in the authorized destination roster are considered. `attendanceDate` may be omitted to use the school's local current date.
- Register `counts.total` and status counts describe all visible rows; `counts.writable` and `counts.readOnly` distinguish rows that can be submitted from historical or already-recorded rows. Bulk submission includes only writable entries. The backend independently derives that complete writable roster, excluding a student whose date record belongs to a previous enrollment.
- **Bulk submission:** `POST /api/attendance/bulk` accepts `{ classGroupId, attendanceDate, entries }`; every entry requires `studentEnrollmentId`, `status`, and `expectedRevision`. Every eligible writable student must be included. The operation is atomic.
- **Corrections:** `PUT /api/attendance/:id` accepts `{ status, expectedRevision }` and rejects stale revisions with `409`.
- **History:** `GET /api/attendance/history?classGroupId=<id>&attendanceDate=<optional>&studentEnrollmentId=<optional>` returns preserved historical records. Future aggregate reports must count stored attendance records once, not count read-only register projections as additional attendance.

## 8. Fee APIs (Admin-Only)

| Method | Endpoint                      | Purpose                                                     |
| ------ | ----------------------------- | ----------------------------------------------------------- |
| GET    | /api/fee-records              | List fee records                                            |
| POST   | /api/fee-records              | Create fee record (amounts in integer `paise`)              |
| GET    | /api/fee-records/:id          | Get fee record                                              |
| POST   | /api/fee-records/:id/payments | Record payment transaction (updates `outstandingBalance`)   |
| GET    | /api/fee-records/:id/payments | Get payment history                                         |
| POST   | /api/fee-records/:id/payments/:paymentId/reverse | Reverse a recorded payment |

Payment recording runs inside a MongoDB transaction to update `FeeRecords.outstandingBalance` atomically and enforce unique `{ schoolId, receiptNumber }`. Fee adjustment/waiver and payment reversal/voiding policies remain pending (`D-40`).

## 9. Dashboard and Report APIs

| Method | Endpoint                | Purpose                                                    |
| ------ | ----------------------- | ---------------------------------------------------------- |
| GET    | /api/dashboard/admin    | Admin dashboard data                                       |
| GET    | /api/dashboard/teacher  | Teacher dashboard data                                     |
| GET    | /api/reports/attendance | Attendance report (yearly reports aggregate across enrollments) |
| GET    | /api/reports/fees       | Fee report (Admin-only; yearly reports aggregate across enrollments) |

### Milestone 5.5 contracts

- `GET /api/dashboard/admin` returns the active-academic-year student, teacher, class-group, same-day attendance and active-year fee scope. Historical fee dues remain available in fee reports.
- `GET /api/dashboard/teacher` returns only the authenticated active teacher's currently assigned classes and same-day attendance progress. It does not expose fee or school-wide private data.
- `GET /api/reports/attendance` supports `academicYearId`, `fromDate`, `toDate`, `classGroupId`, `status`, `page`, and `limit`. Recorded attendance percentage is `(present + late) / all marked records`; it is `null` when no marked records exist. Totals describe persisted records, not reconstructed historical rosters or read-only same-day cross-enrollment projections.
- `GET /api/reports/fees` is Admin-only and supports `academicYearId`, `classGroupId`, `search`, `feeType`, `status`, `overdue`, `paymentFromDate`, `paymentToDate`, `page`, and `limit`. Use `academicYearId=all` for all-year historical obligations. Outstanding balances are current persisted obligation balances. Effective collections are currently effective, non-reversed payments attributed to original payment dates.
- `GET /api/school` and `PATCH /api/school` manage Admin-only school profile fields. Editable fields are `name`, `address`, `phone`, and `email`; `timezone`, school identity, ownership, lifecycle fields and security configuration are protected.

## 10. Response Structure

Successful response example:

    {
      "success": true,
      "message": "Student registered successfully",
      "data": {}
    }

Error response example:

    {
      "success": false,
      "message": "Admission number already exists"
    }

Use consistent response structures across modules.

## 11. HTTP Status Codes

- 200: Successful request.
- 201: Resource created.
- 400: Invalid request.
- 401: Authentication required or invalid.
- 403: Access forbidden.
- 404: Resource not found.
- 409: Conflict, such as duplicate data.
- 500: Unexpected server error.

Do not expose stack traces or sensitive internal information in production responses.

## 12. Security and Validation

- Authenticate protected requests via server-side sessions (`express-session` + `connect-mongo`) with `HttpOnly`, `Secure` (production), and `SameSite` cookies.
- Verify `Users.isActive` and enforce `mustChangePassword` restrictions on protected routes.
- Enforce synchronizer-token CSRF protection on state-changing requests (`D-23`, `D-37`).
- Enforce role permissions and teacher-to-class assignments on the backend (`D-33`).
- Validate request bodies, query parameters, and route parameters strictly with `Zod` and explicit field whitelisting (preventing mass assignment and NoSQL operator injection).
- Enforce trusted server-side school context (`{ schoolId, userId, role }`) in all database queries and shared service calls (`D-34`).
- Apply `Helmet` security headers, `express-rate-limit` (especially on authentication endpoints), and strict CORS configuration (`credentials: true` for allowed frontend origin).
- Use centralized error-handling middleware to map validation, cast, and duplicate-key errors consistently without leaking stack traces.
- Never trust `schoolId` or `role` values supplied by the client, and never expose `passwordHash` or Admin-only student PII to unauthorized roles.

## 13. Pagination
Milestone 5.1 list endpoints use `page` and `limit`. The default limit is `20` and the maximum is `100`. Responses use:

```json
{
  "items": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

Teacher search supports name, email, employee ID, qualification and phone. The `status` filter accepts `active` or `inactive`. Class-group search supports grade and section; `academicYearId` is optional and defaults to the active academic year.

Teacher creation payload fields are `name`, `email`, `employeeId`, `qualification`, `phone`, `joiningDate`, `temporaryPassword`, and `confirmTemporaryPassword`. Teacher updates whitelist profile and account fields only. Status updates accept `{ "status": "active" | "inactive" }`. Password resets accept the temporary password and confirmation.

Academic-year creation accepts `name`, `startDate`, and `endDate`. Activation has no request body and atomically updates the year state and `Schools.activeAcademicYearId`; it does not promote or migrate students.

Class-group creation accepts `academicYearId`, `gradeName`, optional `section`, and optional `classTeacherId`. Updates accept only `gradeName` and `section`. Assignment updates accept `{ "classTeacherId": "<id>" | null }`.

## 14. Implementation Note

This is the refined baseline API contract. The following details remain pending (`Proposed` in `DECISION_LOG.md`) and will be finalized before their respective implementation milestones:

- Academic-year activation rollover/enrollment handling rules (`D-38`).
- Detailed request/response payloads, query filters, and pagination metadata (`D-39`).
- Fee adjustment/waiver and payment reversal policies (`D-40`).
- Attendance bulk-submission semantics and correction rules (`D-41`).
