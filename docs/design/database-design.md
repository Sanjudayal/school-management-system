# Database Design

## 1. Database

MongoDB Atlas is the selected database (supporting replica-set multi-document transactions).

Mongoose will be used as the ODM for defining schemas, validating documents, managing transactions, and interacting with MongoDB.

## 2. Main Collections

The refined design contains ten main application collections, plus a `sessions` collection managed by `connect-mongo` for `express-session`.

### 2.1 Schools

Stores school profile, active academic year pointer, and local calendar timezone.

Proposed fields:

- `_id`
- `name`
- `address`
- `phone`
- `email`
- `timezone` (IANA timezone string, default `'Asia/Kolkata'`)
- `activeAcademicYearId` (ref: `AcademicYears`, nullable only during initial bootstrap transaction)
- `timestamps`

### 2.2 AcademicYears

Stores academic year definitions per school while preserving historical records.

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `name` (e.g., `'2025-2026'`, normalized)
- `startDate`
- `endDate`
- `isActive` (boolean)
- `timestamps`

### 2.3 Users

Stores login accounts and credential lifecycle flags.

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `name`
- `email` (trimmed and lowercased before storage)
- `passwordHash` (`bcrypt`; excluded from default query selection and serialized objects)
- `role`: `'admin' | 'teacher'`
- `isActive` (boolean, controls login access)
- `mustChangePassword` (boolean, default `false`; set `true` on Admin-triggered teacher password reset)
- `authVersion` (non-negative integer, default `0`; incremented on credential changes to invalidate existing sessions)
- `createdAt`
- `updatedAt`

### 2.4 Teachers

Stores teacher-specific profile and employment status (kept separate from `Users.isActive`).

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `userId` (ref: `Users`, required, 1-to-1 within school)
- `employeeId`
- `qualification`
- `phone`
- `joiningDate`
- `employmentStatus`: `'active' | 'inactive'` (no additional employment statuses in MVP)
- `timestamps`

### 2.5 Students

Stores permanent student identity and personal records.

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `admissionNumber`
- `name`
- `dateOfBirth`
- `gender`
- `phone`
- `address`
- `guardianName`
- `guardianPhone`
- `isActive` (boolean, supports soft deactivation/archiving)
- `timestamps`

A student's current class placement must not be stored as a permanent property of the student record. Historical student records must never be permanently deleted.

### 2.6 ClassGroups

Represents a class and optional section for a particular academic year.

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `academicYearId` (ref: `AcademicYears`, required)
- `gradeName` (display value)
- `gradeNameNormalized` (trimmed/canonical lowercase or uppercase key for duplicate prevention)
- `section` (optional display value, `null` when sectionless)
- `sectionNormalized` (trimmed canonical key, `null` when sectionless)
- `classTeacherId` (ref: `Teachers`, optional/nullable — zero or one designated class teacher)
- `timestamps`

Each class group may have zero or one designated class teacher. A teacher may be assigned to multiple class groups. Sectionless classes use `section: null` and `sectionNormalized: null`.

### 2.7 StudentEnrollments

Connects a permanent student record to a class group for an academic year.

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `studentId` (ref: `Students`, required)
- `classGroupId` (ref: `ClassGroups`, required)
- `academicYearId` (ref: `AcademicYears`, required)
- `enrollmentDate`
- `status`: `'active' | 'completed' | 'transferred'`
- `timestamps`

A student may have multiple historical enrollments across academic years or transfers, but at most one `active` enrollment per school at any time. Transfers must atomically mark the previous enrollment `transferred` and create a new `active` enrollment (never mutate `classGroupId` in place).

### 2.8 Attendances

Stores daily attendance against a particular student enrollment.

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `studentEnrollmentId` (ref: `StudentEnrollments`, required)
- `classGroupId` (ref: `ClassGroups`, required, derived server-side from `StudentEnrollments.classGroupId`)
- `attendanceDate` (validated canonical `'YYYY-MM-DD'` string in `Schools.timezone`)
- `status`: `'present' | 'absent' | 'late' | 'leave'`
- `markedBy` (ref: `Users`, required)
- `timestamps`

A compound unique constraint prevents duplicate attendance records for the same enrollment and date, and backend validation rejects future dates relative to the school's local calendar.

### 2.9 FeeRecords

Represents a fee obligation in integer minor currency units (`paise`).

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `studentEnrollmentId` (ref: `StudentEnrollments`, required)
- `academicYearId` (ref: `AcademicYears`, required)
- `feeType`
- `totalAmount` (integer `paise`, > 0)
- `outstandingBalance` (integer `paise`, >= 0)
- `dueDate`
- `status` (exact enum values and adjustment/waiver rules pending `D-40`)
- `timestamps`

### 2.10 FeePayments

Stores individual payment transactions against a fee record in integer `paise`.

Proposed fields:

- `_id`
- `schoolId` (ref: `Schools`, required)
- `feeRecordId` (ref: `FeeRecords`, required)
- `amountPaid` (integer `paise`, > 0)
- `paymentDate`
- `paymentMethod`
- `receiptNumber`
- `recordedBy` (ref: `Users`, required)
- `createdAt` (append-only; payment reversal/void policy pending `D-40`)

Fee obligations and payment transactions must remain separate.

## 3. Explicit Relationships and Reference Targets

- `Schools.activeAcademicYearId` -> `AcademicYears._id`
- `AcademicYears.schoolId` -> `Schools._id`
- `Users.schoolId` -> `Schools._id`
- `Teachers.userId` -> `Users._id` (one-to-one within school)
- `ClassGroups.academicYearId` -> `AcademicYears._id`
- `ClassGroups.classTeacherId` -> `Teachers._id` (nullable; zero or one teacher per group)
- `StudentEnrollments.studentId` -> `Students._id`
- `StudentEnrollments.classGroupId` -> `ClassGroups._id`
- `StudentEnrollments.academicYearId` -> `AcademicYears._id`
- `Attendances.studentEnrollmentId` -> `StudentEnrollments._id`
- `Attendances.classGroupId` -> `ClassGroups._id`
- `Attendances.markedBy` -> `Users._id`
- `FeeRecords.studentEnrollmentId` -> `StudentEnrollments._id`
- `FeeRecords.academicYearId` -> `AcademicYears._id`
- `FeePayments.feeRecordId` -> `FeeRecords._id`
- `FeePayments.recordedBy` -> `Users._id`

## 4. Important Indexes, Constraints, and Transactions

### Unique Indexes

- `AcademicYears`: `{ schoolId: 1, name: 1 }` (unique)
- `AcademicYears`: `{ schoolId: 1 }` (unique partial index where `isActive: true`, enforcing at most one active year per school)
- `Users`: `{ schoolId: 1, email: 1 }` (unique)
- `Teachers`: `{ schoolId: 1, userId: 1 }` (unique) and `{ schoolId: 1, employeeId: 1 }` (unique)
- `Students`: `{ schoolId: 1, admissionNumber: 1 }` (unique)
- `ClassGroups`: `{ schoolId: 1, academicYearId: 1, gradeNameNormalized: 1, sectionNormalized: 1 }` (standard non-sparse unique index so `sectionNormalized: null` prevents duplicate sectionless classes)
- `StudentEnrollments`: `{ schoolId: 1, studentId: 1 }` with `partialFilterExpression: { status: 'active' }` (enforces at most one active enrollment per student per school while permitting historical `completed` and `transferred` enrollments)
- `Attendances`: `{ schoolId: 1, studentEnrollmentId: 1, attendanceDate: 1 }` (unique)
- `FeePayments`: `{ schoolId: 1, receiptNumber: 1 }` (unique)

### Recommended Query Indexes

- `Students`: `{ schoolId: 1, isActive: 1, name: 1 }`
- `Teachers`: `{ schoolId: 1, employmentStatus: 1 }`
- `ClassGroups`: `{ schoolId: 1, academicYearId: 1, classTeacherId: 1 }`
- `StudentEnrollments`: `{ schoolId: 1, classGroupId: 1, status: 1 }` and `{ schoolId: 1, studentId: 1, academicYearId: 1 }`
- `Attendances`: `{ schoolId: 1, classGroupId: 1, attendanceDate: 1 }`
- `FeeRecords`: `{ schoolId: 1, studentEnrollmentId: 1, status: 1 }` and `{ schoolId: 1, academicYearId: 1, status: 1, dueDate: 1 }`
- `FeePayments`: `{ schoolId: 1, feeRecordId: 1, paymentDate: -1 }`

### Multi-Document MongoDB Transaction Requirements

The following operations must run inside MongoDB sessions/transactions (supported by MongoDB Atlas):

0. **Initial bootstrap:** Atomically create the initial `School`, active `AcademicYear`, school active-year pointer, and Admin `User`; refuse if initialization data already exists.
1. **Teacher creation:** Atomically create the `Users` credential record and `Teachers` profile record.
2. **Teacher deactivation:** Atomically set `Teachers.employmentStatus = 'inactive'`, set `Users.isActive = false`, and clear `ClassGroups.classTeacherId` **only** on class groups matching the school's `activeAcademicYearId` (plus revoke active sessions in the session store).
3. **Student transfer:** Atomically set the prior `StudentEnrollments` record to `status: 'transferred'` and insert the new `active` `StudentEnrollments` record.
4. **Fee payment recording:** Atomically verify `amountPaid <= outstandingBalance`, insert `FeePayments`, and decrement `FeeRecords.outstandingBalance` (updating `FeeRecords.status` accordingly).
5. **Teacher editing:** Atomically update the linked `Users` and `Teachers` documents when both account and profile fields change.
6. **Teacher password reset:** Atomically update the password hash, temporary-password flag and `authVersion` on the linked user.
7. **Academic-year activation:** Atomically clear the prior active year, activate the target year, and update `Schools.activeAcademicYearId`.

## 5. Data Integrity Rules

1. Do not permanently delete important historical student, teacher, enrollment, attendance, or financial records; use deactivation/archiving (`isActive` / `employmentStatus`) instead.
2. Deactivating a student must not delete previous enrollments; deactivating a teacher must preserve historical class-teacher assignments in past academic years.
3. Readmission creates a new enrollment; transfers atomically close the old enrollment and create a new one.
4. Attendance must reference a valid enrollment, use canonical `YYYY-MM-DD` strings in `Schools.timezone`, and never allow future dates.
5. Fee amounts must be stored in integer `paise`, and payments must reference a valid fee record.
6. Under the initial policy, recorded payments must not exceed `outstandingBalance`, enforced atomically within a MongoDB transaction.
7. School-owned records must be accessed within the trusted server-side `schoolId` context.
8. Database constraints, transactions, and backend `Zod` validation must work together.

## 6. School Data Isolation

School-owned documents should contain a school reference where appropriate.

The backend must enforce school context in database queries.

The server must derive school identity from trusted authenticated context, not blindly accept schoolId from client input.

## 7. Design Principles

- Separate permanent identity from academic-year enrollment.
- Preserve historical information.
- Keep financial transactions traceable.
- Avoid unnecessary duplication.
- Use references where relationships require them.
- Add indexes for important lookups and uniqueness constraints.

## 8. Implementation Note

These schemas represent the refined baseline design.

Exact `FeeRecords.status` transitions, fee adjustment/payment reversal rules (`D-40`), and academic-year enrollment transition rules (`D-38`) remain marked as `Proposed` in `docs/decisions/DECISION_LOG.md` and will be finalized before their respective implementation milestones. Update this document if an approved design decision changes.

The initial bootstrap uses an internal `bootstrapstates` collection with one fixed marker inserted in the same transaction as the initial records. Its unique `_id` prevents concurrent or repeated initialization; the collection itself is created before the transaction. This operational marker is not a school-domain record.

Passwords are hashed asynchronously with bcrypt work factor 12. New passwords require at least 12 characters and are rejected above 72 UTF-8 bytes; inputs are never truncated. The hash is excluded from default Mongoose selection and object serialization.

The `sessions` collection is managed by `connect-mongo` using the existing Mongoose MongoDB client. Sessions contain only the user ID, authentication version, and synchronizer CSRF token. `authVersion` defaults to `0`, so the administrator created before this field existed remains compatible; password changes update missing/zero versions atomically and all stale sessions are rejected on the next authenticated request.
