# Architecture and Technical Decision Log

This document records important project decisions.

Status values:

- Accepted: Decision approved for the current design.
- Proposed: Requires further review or milestone finalization before implementation.

## D-01 — Teacher Assignment

**Status:** Accepted

Class groups are the basis of teacher assignment.

- Each class group has one designated class teacher.
- One teacher can manage multiple class groups.
- Subject-wise assignment is excluded from MVP.

*Refinement note:* See **D-28** (zero or one designated class teacher supported) and **D-27** (clearing active-year assignments on teacher deactivation).

## D-02 — Architecture Style

**Status:** Accepted

Use a modular monolithic architecture.

Microservices are unnecessary for the initial project.

## D-03 — ClassGroup Model

**Status:** Accepted

A ClassGroup represents a grade/class and optional section within an academic year.

It includes:

- Grade/class name.
- Optional section.
- Academic year.
- Designated class teacher.
- School reference.

Sectionless classes must be supported.

*Refinement note:* See **D-24** (`academicYearId` reference to `AcademicYears`), **D-28** (nullable `classTeacherId`), and **D-35** (canonical grade/section normalization and uniqueness).

## D-04 — Extensible User Roles

**Status:** Accepted

Initially support Admin and Teacher.

Design the role and permission structure so Parent and Student roles can be introduced later.

## D-05 — School-Level Data Isolation

**Status:** Accepted

The MVP initially supports one school.

School-owned records should include school context where appropriate. Backend queries must enforce school-level isolation.

Multi-school subscriptions and super-admin functionality are outside MVP scope.

## D-06 — Layered Architecture

**Status:** Accepted

Use:

- React frontend.
- Node.js and Express backend.
- Mongoose data-access layer.
- MongoDB database.

Keep responsibilities separate.

## D-07 — Feature-Based Backend Modules

**Status:** Accepted

Organize backend modules around features such as authentication, students, teachers, academics, attendance, fees and reports.

## D-08 — Centralized Security

**Status:** Accepted

Authentication, authorization, validation and school-context enforcement must be handled centrally and consistently.

## D-09 — Frontend/Backend Communication

**Status:** Accepted

React communicates with Express through REST APIs using JSON.

Express accesses MongoDB through Mongoose.

## D-10 — Academic Year Management

**Status:** Accepted

The MVP initially operates with one active academic year while preserving historical academic-year records.

A complicated automatic promotion engine is excluded.

*Refinement note:* See **D-24** (`Schools.activeAcademicYearId` and `AcademicYears` collection) and **D-38** (pending academic-year transition rules).

## D-11 — Student and Enrollment Separation

**Status:** Accepted

Permanent Student identity must be separate from StudentEnrollment.

A student can have historical enrollments across academic years.

## D-12 — Fee Records and Payments

**Status:** Accepted

Fee obligations and payment transactions must be stored separately.

One fee record may have multiple payment transactions.

## D-13 — Duplicate Attendance Prevention

**Status:** Accepted

A student enrollment must not have duplicate attendance records for the same date.

Use a suitable compound unique database index.

## D-14 — School Context in Queries

**Status:** Accepted

All school-owned data access must enforce the correct school context.

*Refinement note:* See **D-34** (mandatory trusted authentication context passed across service boundaries).

## D-15 — Permanent Student Identity

**Status:** Accepted

- Admission number is unique within a school.
- Leaving school must not delete the permanent student record.
- Readmission creates a new enrollment.
- Historical enrollment information must be preserved.

*Refinement note:* See **D-26** (deactivation/archiving instead of permanent deletion) and **D-29** / **D-30** (active enrollment uniqueness and atomic transfers).

## D-16 — API Format

**Status:** Accepted

Use REST APIs with JSON request and response bodies.

## D-17 — API Naming

**Status:** Accepted

Use resource-based, plural endpoint names, such as `/api/students` and `/api/teachers`.

## D-18 — Consistent API Responses

**Status:** Accepted

Use a consistent success and error response structure throughout the backend.

## D-19 — Backend Authorization

**Status:** Accepted

Frontend route protection is not sufficient.

All sensitive operations must be authorized on the backend.

## D-20 — Pagination

**Status:** Accepted

List endpoints should support pagination to handle larger datasets efficiently.

## D-21 — Backend Validation

**Status:** Accepted

Validate incoming data on the backend even when frontend validation is present.

## D-22 — Trusted School Context

**Status:** Accepted

The backend must derive school identity from trusted authenticated server context.

Never blindly trust schoolId supplied by the frontend.

*Refinement note:* See **D-34** (trusted auth context across module services).

## D-23 — Session-Based Authentication and CSRF Protection

**Status:** Accepted

Use `express-session` with `connect-mongo` for server-side authentication sessions.

- Store session identifiers in `HttpOnly` cookies, with `Secure` enabled in production and an appropriate `SameSite` configuration.
- Use a synchronizer token approach for CSRF protection with server-side sessions (exact implementation details finalized during the authentication milestone; see **D-37**).
- Support server-side session revocation (on logout, password change/reset, and account deactivation).
- Verify active account status (`Users.isActive`) on authenticated requests.

## D-24 — Schools and AcademicYears Collections

**Status:** Accepted

Introduce explicit `Schools` and `AcademicYears` collections.

- Store `activeAcademicYearId` and `timezone` (defaulting to `Asia/Kolkata`) on the `Schools` record.
- Replace ambiguous academic-year strings with `academicYearId` references to `AcademicYears` on `ClassGroups`, `StudentEnrollments`, and `FeeRecords`.
- Include minimal Admin-only school settings and academic-year management while preserving historical academic-year records.

## D-25 — Bootstrap Seeding and Password Lifecycle

**Status:** Accepted

Bootstrap the initial school, initial academic year, and initial Admin account through a secure seed script.

- No public registration is permitted.
- Support Admin-managed teacher credentials and Admin-triggered teacher password resets (`PATCH /api/teachers/:id/password`).
- Support authenticated user self-service password changes (`PATCH /api/auth/password`), requiring current password verification.
- Require teachers to change temporary passwords after Admin-triggered resets (`Users.mustChangePassword`).
- Revoke existing sessions following any password change or reset.
- Do not introduce additional Admin management UI in the MVP.

## D-26 — Soft Deactivation Over Permanent Deletion

**Status:** Accepted

Clarify that removing student or teacher records in MVP requirements means deactivation or archiving (`isActive` / `employmentStatus`), never permanent deletion of historical records.

## D-27 — Separation of User Login Status and Teacher Employment Status

**Status:** Accepted

Separate `Users.isActive` (login access) from `Teachers.employmentStatus` (enum: `active`, `inactive`; no additional employment statuses in the MVP).

Deactivating a teacher must atomically:

- Set `Teachers.employmentStatus` to `inactive` and `Users.isActive` to `false`.
- Revoke all active login sessions for that user.
- Clear `ClassGroups.classTeacherId` **only within the school's active academic year** (`Schools.activeAcademicYearId`), preserving historical academic-year assignments.

## D-28 — Optional Designated Class Teacher

**Status:** Accepted

Refines **D-01** and **D-03**: a `ClassGroup` may have zero or one designated class teacher (`classTeacherId` nullable), allowing class groups to exist unassigned or have their teacher removed. One teacher may still manage multiple class groups.

## D-29 — Active Enrollment Uniqueness

**Status:** Accepted

Enforce at most one `active` enrollment per student per school using a partial unique database index on `StudentEnrollments` (`{ schoolId: 1, studentId: 1 }` with `partialFilterExpression: { status: 'active' }`), while allowing historical `completed` and `transferred` enrollments.

## D-30 — Atomic Student Transfers and Yearly Aggregation

**Status:** Accepted

Student transfers must atomically (via database transaction) mark the previous enrollment as `transferred` and create a new `active` enrollment in the target class group.

- Preserve all historical attendance records and fee obligations against their respective enrollments.
- Aggregate yearly student reports across all relevant enrollments for the academic year.

## D-31 — Canonical Attendance Dates

**Status:** Accepted

Store `Attendances.attendanceDate` as validated canonical `YYYY-MM-DD` strings interpreted in the school's local calendar (`Schools.timezone`, default `Asia/Kolkata`).

- Prevent recording attendance for future dates relative to the school's local date.
- Enforce duplicate prevention via a compound unique index on `(schoolId, studentEnrollmentId, attendanceDate)`.

## D-32 — Financial Precision, Balances, and Transactions

**Status:** Accepted

Store all monetary amounts (`FeeRecords` and `FeePayments`) in integer minor currency units (`paise`).

- Separate `totalAmount` from `outstandingBalance` on `FeeRecords`.
- Use MongoDB transactions when recording payments to keep `FeePayments` creation and `FeeRecords` balance/status updates consistent and prevent overpayment.
- Enforce unique receipt numbers per school (`{ schoolId: 1, receiptNumber: 1 }`).

## D-33 — Role-Scoped Student and Attendance Access

**Status:** Accepted

- Teachers can access only their assigned class groups and only the minimum student information required for their responsibilities: `studentId`, `admissionNumber`, `name`, `gender`, class (`gradeName`), `section`, and `enrollmentStatus`.
- Guardian contacts, address, date of birth, and financial information remain strictly Admin-only.
- Admin can view and manage attendance across all class groups within the school; teachers can manage attendance only for their assigned class groups.

## D-34 — Module Boundaries and Trusted Service Context

**Status:** Accepted

Enforce clear modular monolith boundaries: cross-module interactions must go through shared service functions rather than bypassing module logic or duplicating authorization checks. All school-owned service operations must require a mandatory trusted authentication context (`{ schoolId, userId, role }`) derived from the authenticated session.

## D-35 — Explicit References, Normalization, Indexes, and Transactions

**Status:** Accepted

- Define explicit Mongoose reference targets (`ClassGroups.classTeacherId` -> `Teachers._id`, `Attendances.markedBy` and `FeePayments.recordedBy` -> `Users._id`, `academicYearId` -> `AcademicYears._id`).
- Normalize class (`gradeName`) and optional section (`section`) values canonically (using `null` for sectionless classes and non-sparse compound unique indexes to prevent duplicate class groups).
- Define required unique and compound query indexes across collections.
- Require MongoDB transactions (supported by MongoDB Atlas) for multi-document operations: teacher + user creation, teacher deactivation, atomic student transfers, and fee payment recording.

## D-36 — Supporting Technology Choices

**Status:** Accepted

Adopt the following supporting libraries and tools within the established MERN stack:

- **Frontend:** `Vite`, `React Router`, `Tailwind CSS`, `Axios`
- **Backend & Security:** `Express`, `Mongoose`, `MongoDB Atlas`, `Zod`, `bcrypt`, `express-session`, `connect-mongo`, `Helmet`, `express-rate-limit`
- **Testing:** `Vitest`, `Supertest`, `Postman`

---

## D-37 — CSRF Synchronizer Token Contract

**Status:** Accepted

Use the synchronizer-token pattern for all state-changing API requests:

- `GET /api/auth/csrf-token` creates or returns a 32-byte cryptographically random token encoded as 64 lowercase hexadecimal characters and stores it in the server-side session.
- Clients send the token in the `X-CSRF-Token` request header for `POST`, `PUT`, `PATCH`, and `DELETE`, including login and logout.
- Compare token bytes using `timingSafeEqual` after validating both values and their lengths. Return a sanitized `403` response for missing or invalid values.
- Regenerate the token with the session ID after successful login. Return the replacement in the login response; clients may also retrieve it from the CSRF endpoint.
- Send `Cache-Control: no-store` on authentication responses. The health and readiness endpoints remain unaffected.
- Apply rate limits to login and CSRF-token issuance.

## D-38 — Academic Year Transition and Enrollment Rollover Rules
**Status:** Accepted

- Activation is an explicit Admin operation.
- A school may have one active academic year; activation updates both `AcademicYears.isActive` and `Schools.activeAcademicYearId` atomically.
- Historical academic years and their associated records remain preserved.
- Activation performs no student promotion, enrollment rollover, attendance migration or fee migration.
- Activation of a different year is blocked with `409 Conflict` while active enrollments remain in the outgoing year. Administrators must explicitly close those enrollments first; no bulk closure or rollover is performed.
- Activation and enrollment lifecycle transactions coordinate by incrementing `Schools.enrollmentLifecycleVersion` first. Retried operations revalidate the active-year pointer.
- The target year must belong to the trusted school and have a valid start/end date. Student and enrollment transition safety remains a prerequisite for future enrollment workflows and is not bypassed by this milestone.
  - There is no automatic transition data to migrate in this milestone. Activating the already-active year remains idempotent.

## D-39 — Detailed API Payloads, Filters, and Pagination Contracts
**Status:** Accepted

- Milestone 5.1 list endpoints use `page` and `limit`, defaulting to page `1` and limit `20`, with a maximum limit of `100`.
- Paginated responses include `items`, `pagination.page`, `pagination.limit`, `pagination.total`, and `pagination.totalPages`.
- Teacher filtering accepts `search` and `employmentStatus` (`status` query parameter) and uses stable employee/status ordering.
- Class-group filtering accepts `academicYearId` and `search`; when omitted, operational views default to the school's active academic year.
- Admin and Teacher list responses are scoped by role and school context; Teacher class-group data is limited to authorized assigned groups.

## Pending Decisions (Proposed)

The following items are intentionally deferred until their respective implementation milestones and must be finalized before implementing the affected features.

## D-40 — Fee Record Adjustment and Payment Reversal Policies

**Status:** Accepted — Milestone 5.4

- Store all `FeeRecord` and `FeePayment` monetary values as non-negative safe-integer paise. The configured upper bound is 100,000,000 paise (INR 10,00,000) per value.
- `FeeRecord` represents an obligation. `FeePayment` represents one append-only payment transaction.
- Allowed payment statuses are `unpaid`, `partially_paid`, and `paid`. Status is derived from authoritative `totalAmount` and `outstandingBalance`; it is not client-supplied.
- Overdue is derived separately from the school-local current date, `dueDate`, and a positive outstanding balance.
- Full and partial payments are supported. Zero, negative, and excessive payments are rejected.
- A fee identity is `(schoolId, studentEnrollmentId, feeType, billingReference)` when a billing reference is supplied. The database applies a partial unique index for referenced fees, so recurring obligations remain possible when each period has a distinct reference. Fees without a billing reference use a separate partial unique index on `(schoolId, studentEnrollmentId, feeType)` and the create API also rejects duplicates before insertion. This permits repeated fees only when they have distinct non-null billing references.
- Fee creation requires an active student, active enrollment, and active academic year; historical obligations remain associated with the original enrollment and remain collectible after transfer, closure, deactivation, or year transition.
- Payment history is permanent. Incorrect payments are corrected by explicit reversal rather than deletion or overwriting.
- A reversal requires a reason, actor, and timestamp. Reversal restores the outstanding balance, recalculates status, and does not initiate or imply an automated bank refund.
- Already reversed payments cannot be reversed again. Reversal and payment operations are coordinated by MongoDB transactions and conditional updates.
- Payment requests support a stable per-school `idempotencyKey`; reuse with identical fee and payment details returns the existing payment, while reuse with different details returns `409`.
- Receipt numbers use an atomic school/year counter and the format `FEE-YYYY-NNNNNN`; the database additionally enforces uniqueness by `(schoolId, receiptNumber)`.

## D-41 — Attendance Correction Rules and Bulk Submission Semantics

**Status:** Accepted

- Attendance stores one status per eligible student and date (`present`, `absent`, `late`, `leave`); no record means unmarked.
- `StudentEnrollment` is the attendance identity reference. A server-derived `studentId` duplicate guard prevents two daily records for the same permanent student across transfers.
- Bulk class attendance submission is atomic and requires an explicit status for every eligible active-enrollment student; unmarked is not converted to absent.
- Existing records may be corrected by Admin or the currently assigned Teacher within the active academic year and only for active eligible enrollments.
- Historical class/academic-year registers remain readable and are read-only in the MVP.
- Attendance creation preserves `markedBy` and timestamps. Corrections preserve creation metadata and update `modifiedBy`, `modifiedAt`, and a lightweight integer `revision`.
- Corrections require `expectedRevision`; stale writes return `409` and require an explicit refresh.
- Attendance records are never permanently deleted. Same-day transfers preserve the prior enrollment record and block a second permanent-student record for the same date.

## D-42 — Automated Testing and Database Backup Procedures

**Status:** Proposed

Finalize unit/integration test setup (`Vitest`, `Supertest`, test database isolation), `Postman` collection workflow, and MongoDB Atlas backup/recovery procedures before testing and deployment milestones.

## Accepted Implementation Decisions

## D-43 — Password Hashing and Input Limits

**Status:** Accepted

Use asynchronous bcrypt hashing with work factor 12. New passwords must contain at least 12 characters and must not exceed bcrypt's 72-byte UTF-8 input limit. Reject oversized passwords rather than truncating them. The `passwordHash` field is excluded from default query selection and serialized Mongoose objects.

## D-44 — Safe Initial Bootstrap

**Status:** Accepted

Run initial school/year/Admin setup manually in development only. Require an interactive terminal, exact target database-name confirmation, and masked Admin password entry. Refuse databases containing initialization data. Create the school, active academic year, pointer, Admin, and a singleton operational marker in one MongoDB transaction. The marker's unique `_id` prevents concurrent/repeated initialization; bootstrap never overwrites existing credentials or records.

## D-45 — Authentication Versioning for Session Revocation

**Status:** Accepted

Add a non-negative integer `Users.authVersion`, defaulting to `0`, and store the version in each authenticated session. Middleware compares the session version to the current User record on every authenticated request. Password changes and future password resets increment the version, making all existing sessions stale; each stale session is rejected even if its session-store record has not expired. Password change also destroys the current session. Existing users without the field are treated as version `0`, preserving the initial administrator created before this refinement.

`Users.isActive` is independently checked on every authenticated request, so deactivated users are rejected even without relying on session deletion.

---

## D-46 — Frontend Authentication and Reusable UI Foundation

**Status:** Accepted

Use React Context for the authentication state and React Router for application routing. Restore identity with `GET /api/auth/me`; keep the CSRF synchronizer token only in application memory and obtain it before login and protected state-changing requests. Never use browser storage for passwords, session identifiers or authentication tokens.

## D-47 — Student and Enrollment Lifecycle

**Status:** Accepted

- Student identity is permanent and soft-archived with `isActive`; admission number is normalized and unique per school.
- Student and School documents use defaulted non-negative lifecycle version counters. Enrollment mutations use transactional increments in the common write order School → Student → Enrollment; this serializes deactivation with enrollment creation and year activation with enrollment operations. Missing counters on older records are created on the first update.
- Student enrollment status is one of `active`, `completed`, or `transferred`.
- Deactivating a student atomically closes the active enrollment as `completed` with closure reason `student_deactivation`; reactivation does not restore an old enrollment automatically.
- Enrollment transfers atomically close the expected current enrollment as `transferred` with closure reason `class_transfer` and create a new active enrollment in the same active academic year. A stale expected enrollment ID receives `409` rather than transferring a newly-current enrollment after a transaction retry.
- Optional `closureReason` values are `class_transfer`, `student_deactivation`, `academic_completion`, and `manual_closure`. Existing records without a reason remain valid; no historical reasons are fabricated. Generic `completed` status alone does not assert academic completion.
- Cross-academic-year transfer is rejected. Readmission or a later-year enrollment is an explicit new enrollment workflow.
- Enrollment creation and transfer require class groups in the current active academic year. Academic-year activation performs no promotion or enrollment rollover and preserves historical records.
- A class group's grade/section identity cannot be changed after enrollment history references it. Updates coordinate with enrollment mutations through the shared School write and return `409` when history exists.
- The server creates the declared partial unique active-enrollment index before opening its HTTP listener; a failure blocks startup rather than allowing unsafe writes.

Use a shared responsive application shell for Admin and Teacher workspaces, role-specific navigation groups, reusable UI primitives, and honest placeholder states for modules without backend APIs. Frontend route guards improve navigation and UX but remain advisory; all authorization and school data isolation remain enforced by the backend.

## Decision Management Rules

1. Do not change an accepted decision without discussing it first.
2. When a decision changes, record the reason.
3. Update affected design documents when necessary.
4. Keep the history of important decisions.
5. Add new decisions using the next available ID.
6. Distinguish between accepted decisions and proposals.
