# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)

## School Management System

**Document Version:** 1.0  
**Document Status:** Initial Requirements Baseline  
**Project Type:** UOU BCA Final-Year Project  
**Proposed Technology:** MERN Stack  
**Target Users:** Small and Medium-Sized Private Schools

---

# 1. Introduction

## 1.1 Purpose

The purpose of this project is to develop a web-based School Management System that helps schools manage essential administrative and academic information through a centralized platform.

The system will provide authorized administrators and teachers with tools to manage student records, teacher information, classes, attendance and fee records.

The initial application will focus on essential school-management operations while maintaining an extensible architecture that can support additional features in future versions.

## 1.2 Problem Statement

Many schools may manage administrative activities such as student record maintenance, teacher information, attendance tracking and fee records through manual registers, spreadsheets or separate tools.

These approaches can make information difficult to maintain, search, update and organize. They may also increase repetitive administrative work.

The proposed School Management System aims to provide a centralized web-based platform through which authorized school administrators and teachers can manage essential school information and administrative activities efficiently.

**Note:** This problem statement is based on preliminary assumptions. Actual school workflows have not yet been validated through stakeholder interviews.

## 1.3 Project Objectives

1. Develop a centralized platform for managing student records.
2. Provide tools for managing teacher information.
3. Allow administrators to create and manage classes and sections.
4. Enable teachers to record student attendance.
5. Provide basic fee-record management.
6. Implement secure authentication and role-based authorization.
7. Provide dashboards and basic administrative summaries.
8. Develop a modular and maintainable application architecture.
9. Prepare the foundation for future features such as parent access, student accounts and announcements.

## 1.4 Intended Audience

- School administrators.
- Teachers.
- School management.
- Project guide and academic evaluators.
- Future developers maintaining or extending the application.

# 2. Overall System Description

## 2.1 Product Perspective

The School Management System will be a web-based application developed using the MERN stack.

The application will initially support one school per deployment. Its data model will include school-level ownership so that future expansion into a multi-school platform is possible.

## 2.2 User Classes and Roles

### Administrator

The administrator will be responsible for:

- Managing minimal school settings (name, contact details, timezone) and academic years.
- Managing student records (creation, updates, soft deactivation/reactivation).
- Managing teacher records (creation, updates, soft deactivation/reactivation, and teacher login password resets).
- Creating classes and sections.
- Assigning or removing class teachers.
- Managing student enrollments and transfers.
- Viewing and managing attendance records across all class groups in the school.
- Recording fee payments.
- Viewing dashboard summaries and reports.

Note: Initial school, initial academic year, and initial Admin account are bootstrapped via a secure seed script. Additional Admin account management UI and public user registration are excluded from the MVP.

### Teacher

Teachers will be able to:

- Log in securely and change their password (including mandatory change of temporary passwords after Admin-triggered resets).
- View their assigned class groups.
- View basic identification and enrollment information (`studentId`, `admissionNumber`, `name`, `gender`, `class`, `section`, `enrollmentStatus`) for students in assigned groups.
- Record daily student attendance for assigned groups.
- View relevant attendance records for assigned groups.

Guardian contacts, address, date of birth, and fee information remain Admin-only.

### Students and Parents

Student and parent accounts will not be available in the initial version.

Their future inclusion will be considered in subsequent versions.

# 3. Scope of the Project

## 3.1 Features Included in the Initial MVP

1. Authentication, server-side sessions, and authorization (including password change/reset).
2. Administrator dashboard.
3. Teacher dashboard.
4. Minimal school settings and academic year management (Admin-only).
5. Student management (with soft deactivation).
6. Teacher management (with separated login/employment status and Admin password reset).
7. Class and section management.
8. Teacher-to-class assignment.
9. Student enrollment and atomic class transfer.
10. Attendance management.
11. Fee-record management.
12. Basic reports and summaries.

## 3.2 Features Excluded from the Initial MVP

- Public self-registration and additional Admin management UI.
- Parent login and parent portal.
- Student login and student dashboard.
- Notices and announcements.
- Online payment gateway.
- SMS and email notification integrations.
- Biometric attendance.
- Mobile application.
- Advanced timetable management.
- Subject-wise teacher assignment.
- Subscription and billing management.
- Multi-school super-admin dashboard.

These features may be considered for future releases.

# 4. Functional Requirements

Functional requirements describe the operations the system must perform.

## 4.1 Authentication and Authorization

**FR-01:** The system shall allow registered active users to log in using valid credentials via server-side sessions (bootstrapped initially via a secure seed script; no public registration).

**FR-02:** The system shall support role-based access for Administrator and Teacher users.

**FR-03:** The system shall allow authenticated users to log out securely, revoking their server-side session.

**FR-04:** The system shall restrict access to protected operations according to user permissions, active account status, and CSRF protection.

**FR-04a:** Authenticated users shall be able to change their own password after verifying their current password, which shall revoke existing sessions; teachers with Admin-reset temporary passwords shall be required to change their password.

## 4.2 School Settings and Academic Year Management

**FR-04b:** The administrator shall be able to view and update basic school settings (including school timezone, defaulting to `Asia/Kolkata`).

**FR-04c:** The administrator shall be able to list, create, and activate academic years while preserving historical academic-year records.

## 4.3 Student Management

**FR-05:** The administrator shall be able to add new student records.

**FR-06:** The administrator shall be able to view, update, and deactivate/reactivate (archive without permanent deletion) student records.

**FR-07:** The administrator shall be able to search and filter student records.

**FR-08:** The administrator shall be able to enroll students in class groups (at most one active enrollment per student per school) and atomically transfer students between class groups while preserving historical attendance and fee records.

## 4.4 Teacher Management

**FR-09:** The administrator shall be able to add, view, update, and deactivate/reactivate teacher records without permanently deleting historical records; deactivating a teacher shall set employment status to `inactive`, disable their user login, revoke active sessions, and clear class-teacher assignments only in the active academic year.

**FR-10:** The administrator shall be able to provision teacher login credentials and trigger teacher password resets (setting a temporary password, requiring password change on next use, and revoking existing sessions).

## 4.5 Class and Section Management

**FR-11:** The administrator shall be able to create and manage class groups within an academic year, preventing duplicate class groups for normalized grade and optional section values.

**FR-12:** The system shall allow a class group to have an optional section name (`null` when absent).

**FR-13:** The system shall support classes without sections.

**FR-14:** The administrator shall be able to assign zero or one designated class teacher to each class group.

**FR-15:** A teacher shall be allowed to manage multiple assigned class groups.

**FR-16:** The administrator shall be able to change or remove class-teacher assignments.

## 4.6 Attendance Management

**FR-17:** Teachers shall be able to view basic identification and enrollment information (`studentId`, `admissionNumber`, `name`, `gender`, `class`, `section`, `enrollmentStatus`) for students belonging to their assigned class groups; guardian contacts, address, date of birth, and fee data remain Admin-only.

**FR-18:** Teachers shall be able to record daily attendance (canonical `YYYY-MM-DD` date in the school's local calendar, rejecting future dates) for students in their assigned groups, while administrators can view and manage attendance across all class groups within the school.

**FR-19:** The system shall allow authorized users to view attendance records by student, class group and date, preventing duplicate daily records for the same enrollment and date.

**FR-20:** The system shall prevent unauthorized teachers from accessing or modifying attendance records for unassigned groups.

## 4.7 Fee Management

**FR-21:** The administrator shall be able to record fee obligations and fee payments (stored in integer minor currency units / `paise`) against student enrollments, maintaining separate total amounts and outstanding balances via database transactions and unique receipt numbers.

**FR-22:** The system shall maintain student fee-payment history.

**FR-23:** The system shall display recorded payments and outstanding fee balances based on the configured fee information.

## 4.8 Dashboard and Reports

**FR-24:** The system shall display relevant information on the administrator dashboard.

**FR-25:** The teacher dashboard shall display assigned class groups and relevant attendance information.

**FR-26:** The administrator shall be able to view basic student, attendance and fee summaries.

# 5. Non-Functional Requirements

## 5.1 Security

**NFR-01:** Passwords shall be stored using `bcrypt` password hashing.

**NFR-02:** Protected backend operations shall enforce server-side session authentication (`express-session` + `connect-mongo`), active-account verification, CSRF synchronizer-token protection, and role-based authorization.

**NFR-03:** Teachers shall only access records and minimum student fields permitted by their assignments.

**NFR-04:** School-owned data shall be isolated by trusted server-side school context, with strict input validation (`Zod`), field whitelisting, rate limiting, `Helmet` security headers, and strict CORS.

## 5.2 Usability

**NFR-05:** The user interface shall be simple and understandable for non-technical school staff.

**NFR-06:** Common operations shall require clear and consistent user interactions.

## 5.3 Performance

**NFR-07:** Common operations shall complete without unnecessary delays under the expected workload of a small or medium-sized school.

## 5.4 Reliability and Data Integrity

**NFR-08:** The system shall handle invalid inputs and application errors gracefully.

**NFR-09:** The system shall maintain valid relationships between students, teachers, class groups and attendance records.

**NFR-10:** The system shall prevent duplicate or inconsistent records where applicable.

## 5.5 Maintainability

**NFR-11:** The application shall use a modular architecture with clearly separated responsibilities.

**NFR-12:** Business logic shall be separated from route handling, data access and presentation.

**NFR-13:** The application shall use reusable components and consistent API conventions.

## 5.6 Extensibility

**NFR-14:** The architecture shall support introducing additional user roles without requiring a complete rewrite of the authentication system.

**NFR-15:** New application modules shall be addable without unnecessarily changing unrelated existing modules.

**NFR-16:** The data model shall support future parent accounts, student accounts and communication features.

## 5.7 Compatibility

**NFR-17:** The application shall support modern desktop and mobile web browsers.

**NFR-18:** The user interface shall be responsive across desktop, tablet and mobile screen sizes.

# 6. Assumptions

The following assumptions are used to establish the initial requirements baseline:

1. The initial system will be used by one school.
2. The school will have at least one administrator.
3. Teachers will need access to student information for their assigned classes.
4. Each class group may have zero or one designated class teacher.
5. A teacher may be responsible for multiple class groups.
6. Some schools may divide classes into sections, while others may not.
7. Attendance will generally be recorded daily using the school's local calendar (`Asia/Kolkata` default).
8. Fee payments will initially be entered manually in integer `paise`.
9. Schools will have access to an internet-connected device.
10. The system will initially use dummy data for academic development and demonstration.

These assumptions require validation with actual school stakeholders when access becomes available.

# 7. Constraints

1. Limited development time.
2. Limited access to school administrators and teachers for requirements gathering.
3. Limited project budget.
4. The system must follow applicable UOU academic project requirements.
5. The initial implementation must remain achievable with the available development skills and resources.
6. Real student information must not be used without appropriate authorization and safeguards.

# 8. Risks and Mitigation

| Risk | Mitigation |
|---|---|
| Requirements do not match actual school workflows | Validate with school staff when possible |
| Scope expansion | Maintain a defined MVP |
| Security vulnerabilities | Apply backend authorization, validation and security testing |
| Data loss | Maintain database backups |
| Development delays | Implement modules incrementally |
| Future feature integration becomes difficult | Follow modular architecture and document design decisions |

# 9. Proposed Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js (Vite, React Router) |
| Styling | Tailwind CSS |
| Backend | Node.js |
| Backend framework | Express.js |
| Database | MongoDB Atlas |
| ODM | Mongoose |
| API communication | REST APIs |
| HTTP client | Axios |
| Validation & Security | Zod, bcrypt, Helmet, express-rate-limit |
| Authentication | express-session + connect-mongo (HttpOnly cookies + CSRF synchronizer token) |
| Testing | Vitest, Supertest, Postman |
| Version control | Git and GitHub |
| Development environment | Visual Studio Code |

All major supporting technology choices above are approved for design; fine-grained implementation details (such as exact CSRF endpoints and test/backup procedures) are tracked as pending decisions in `docs/decisions/DECISION_LOG.md`.

# 10. Architectural Design Decisions

## D-01: Teacher Assignment Model

Use class/section-based assignment.

Each class group may have zero or one designated class teacher (refined from initial single-teacher phrasing by D-28). A teacher may be assigned to multiple groups.

Subject-wise assignments are excluded from the MVP.

## D-02: Application Architecture

Use a modular monolithic architecture.

The application will be deployed as a single system initially, while its internal modules remain logically independent.

Microservices are not required for the MVP.

## D-03: Class and Section Model

Use a ClassGroup entity with:

- Grade/class name (canonically normalized).
- Optional section name (`null` when absent).
- Academic year reference (`academicYearId` -> `AcademicYears`, per D-24).
- Optional designated class teacher (`classTeacherId` -> `Teachers`, per D-28).
- School reference (`schoolId` -> `Schools`).

A sectionless class shall be represented using a `null` section value and protected against duplicate creation.

## D-04: Extensible User and Permission Model

Begin with Administrator and Teacher roles.

The authentication and authorization foundation shall support future roles such as Parent and Student.

Permission checks shall be enforced centrally on the backend.

## D-05: School-Level Data Isolation

The initial deployment shall serve one school.

School-owned records shall include a school reference where appropriate, and backend queries shall enforce school-level data separation.

Multi-school administration and subscription management are outside the MVP scope.

# 11. Future Enhancements

The following features may be added after the initial version:

1. Parent portal and parent accounts.
2. Student portal and student accounts.
3. Notices and announcements.
4. Homework and assignment management.
5. Timetable management.
6. Subject-wise teacher assignment.
7. Online fee payments.
8. SMS and email notifications.
9. Multi-school SaaS functionality.

These features will be introduced according to validated requirements and available resources.

# 12. MVP Acceptance Criteria

The initial system will be considered functionally acceptable when:

1. An administrator can log in successfully (and authenticated users can change passwords / log out with session revocation).
2. An administrator can view/update school settings (including timezone) and manage academic years.
3. An administrator can create, view, update, and deactivate/reactivate student records without deleting history.
4. An administrator can create, update, deactivate teachers (disabling login, revoking sessions, clearing active-year assignments), and trigger teacher password resets.
5. An administrator can create a class group without a section or with a section, and duplicate normalized class groups are prevented.
6. An administrator can assign or remove a class teacher on a group.
7. An administrator can enroll students (at most one active enrollment per student per school) and atomically transfer students between class groups.
8. A teacher can log in, view assigned class groups, and view only allowed basic student roster fields.
9. A teacher cannot access an unassigned class or Admin-only student PII through direct API requests.
10. A teacher can record and retrieve attendance (`YYYY-MM-DD`, no future dates, no duplicates) for an assigned group, and an administrator can manage attendance across all class groups in the school.
11. An administrator can record fee obligations and payments (in `paise` with transactional balance updates and unique receipt numbers) and view payment history.
12. The dashboards and reports display relevant information (aggregating yearly reports across relevant enrollments).
13. The application works on desktop and mobile screen sizes.
14. Core workflows have been tested and documented.

# 13. Requirements Validation Status

This SRS represents the initial project requirements baseline.

The requirements have been developed using:

- Project objectives.
- Preliminary assumptions about small and medium-sized private schools.
- Proposed academic project scope.
- Future maintainability and extensibility considerations.

Formal stakeholder validation has not yet been completed.

The requirements should be reviewed and updated when school administrators or teachers become available for consultation.

# 14. Conclusion

The proposed School Management System will provide a centralized platform for essential school administration activities.

The initial version will focus on student management, teacher management, class management, attendance and fee records.

The system will use a modular architecture and flexible data relationships to support future enhancements without unnecessarily rewriting existing modules.

The project will demonstrate the complete software development process, including requirements analysis, system design, implementation, testing, deployment and documentation.