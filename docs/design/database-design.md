# Database Design

## 1. Database

MongoDB is the selected database.

Mongoose will be used as the ODM for defining schemas, validating documents and interacting with MongoDB.

## 2. Main Collections

The initial design contains eight main collections.

### 2.1 Users

Stores login accounts.

Proposed fields:

- \_id
- schoolId
- name
- email
- passwordHash
- role: admin | teacher
- isActive
- createdAt
- updatedAt

### 2.2 Teachers

Stores teacher-specific information.

Proposed fields:

- \_id
- schoolId
- userId
- employeeId
- qualification
- phone
- joiningDate
- timestamps

### 2.3 Students

Stores permanent student identity and personal records.

Proposed fields:

- \_id
- schoolId
- admissionNumber
- name
- dateOfBirth
- gender
- phone
- address
- guardianName
- guardianPhone
- isActive
- timestamps

A student's current class placement must not be stored as a permanent property of the student record.

### 2.4 ClassGroups

Represents a class and optional section for a particular academic year.

Proposed fields:

- \_id
- schoolId
- gradeName
- section (optional or null)
- academicYear
- classTeacherId
- timestamps

Each class group has one designated class teacher. A teacher may be assigned to multiple class groups.

### 2.5 StudentEnrollments

Connects a permanent student record to a class group for an academic year.

Proposed fields:

- \_id
- schoolId
- studentId
- classGroupId
- academicYear
- enrollmentDate
- status: active | completed | transferred
- timestamps

A student may have multiple historical enrollments across academic years.

### 2.6 Attendances

Stores attendance against a particular student enrollment.

Proposed fields:

- \_id
- schoolId
- studentEnrollmentId
- classGroupId
- attendanceDate
- status: present | absent | late | leave
- markedBy
- timestamps

A unique constraint must prevent duplicate attendance records for the same enrollment and date.

### 2.7 FeeRecords

Represents a fee obligation.

Proposed fields:

- \_id
- schoolId
- studentEnrollmentId
- feeType
- amountDue
- dueDate
- academicYear
- status
- timestamps

### 2.8 FeePayments

Stores individual payment transactions against a fee record.

Proposed fields:

- \_id
- schoolId
- feeRecordId
- amountPaid
- paymentDate
- paymentMethod
- receiptNumber
- recordedBy
- createdAt

Fee obligations and payment transactions must remain separate.

## 3. Relationships

- One User may have one Teacher profile.
- One Teacher may be assigned to multiple ClassGroups.
- One Student may have multiple StudentEnrollments.
- One ClassGroup may contain multiple StudentEnrollments.
- One StudentEnrollment may have multiple Attendance records.
- One StudentEnrollment may have multiple FeeRecords.
- One FeeRecord may have multiple FeePayments.

## 4. Important Indexes and Constraints

Initial proposed constraints:

- Unique schoolId + email for users.
- Unique schoolId + admissionNumber for students.
- Unique schoolId + employeeId for teachers.
- Unique schoolId + gradeName + section + academicYear for class groups, with an appropriate strategy for missing sections.
- Unique schoolId + studentEnrollmentId + attendanceDate for attendance.

Enrollment uniqueness rules need to be designed carefully to allow legitimate historical records while preventing conflicting active enrollments.

## 5. Data Integrity Rules

1. Do not permanently delete important historical student records.
2. Deactivating a student must not delete previous enrollments.
3. Readmission should create a new enrollment.
4. Attendance must reference a valid enrollment.
5. Fee payments must reference a valid fee record.
6. Under the initial policy, recorded payments must not exceed the outstanding balance.
7. School-owned records must be accessed within the correct school context.
8. Database constraints and backend validation should work together.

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

These schemas are the initial design proposal.

Before implementation, review field types, optional fields, validation rules, deletion behaviour, indexes and edge cases. Update this document if an approved design decision changes.
