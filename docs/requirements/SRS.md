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

- Managing student records.
- Managing teacher records.
- Creating classes and sections.
- Assigning class teachers.
- Managing student class assignments.
- Viewing and managing attendance records.
- Recording fee payments.
- Viewing dashboard summaries and reports.
- Managing authorized user accounts.

### Teacher

Teachers will be able to:

- Log in securely.
- View their assigned class groups.
- View students belonging to assigned groups.
- Record daily student attendance.
- View relevant attendance records.

### Students and Parents

Student and parent accounts will not be available in the initial version.

Their future inclusion will be considered in subsequent versions.

# 3. Scope of the Project

## 3.1 Features Included in the Initial MVP

1. Authentication and authorization.
2. Administrator dashboard.
3. Teacher dashboard.
4. Student management.
5. Teacher management.
6. Class and section management.
7. Teacher-to-class assignment.
8. Student class assignment and transfer.
9. Attendance management.
10. Fee-record management.
11. Basic reports and summaries.

## 3.2 Features Excluded from the Initial MVP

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

**FR-01:** The system shall allow registered users to log in using valid credentials.

**FR-02:** The system shall support role-based access for Administrator and Teacher users.

**FR-03:** The system shall allow authenticated users to log out securely.

**FR-04:** The system shall restrict access to protected operations according to user permissions.

## 4.2 Student Management

**FR-05:** The administrator shall be able to add new student records.

**FR-06:** The administrator shall be able to view, update and remove student records.

**FR-07:** The administrator shall be able to search and filter student records.

**FR-08:** The administrator shall be able to assign students to class groups and transfer students between groups.

## 4.3 Teacher Management

**FR-09:** The administrator shall be able to add, view, update and remove teacher records.

**FR-10:** The administrator shall be able to manage teacher login accounts.

## 4.4 Class and Section Management

**FR-11:** The administrator shall be able to create and manage class groups.

**FR-12:** The system shall allow a class group to have an optional section name.

**FR-13:** The system shall support classes without sections.

**FR-14:** The administrator shall be able to assign one designated class teacher to each class group.

**FR-15:** A teacher shall be allowed to manage multiple assigned class groups.

**FR-16:** The administrator shall be able to change or remove class-teacher assignments.

## 4.5 Attendance Management

**FR-17:** Teachers shall be able to view students belonging to their assigned class groups.

**FR-18:** Teachers shall be able to record daily attendance for students in their assigned groups.

**FR-19:** The system shall allow authorized users to view attendance records by student, class group and date.

**FR-20:** The system shall prevent unauthorized teachers from accessing or modifying attendance records for unassigned groups.

## 4.6 Fee Management

**FR-21:** The administrator shall be able to record fee payments against student records.

**FR-22:** The system shall maintain student fee-payment history.

**FR-23:** The system shall display recorded payments and outstanding fee balances based on the configured fee information.

## 4.7 Dashboard and Reports

**FR-24:** The system shall display relevant information on the administrator dashboard.

**FR-25:** The teacher dashboard shall display assigned class groups and relevant attendance information.

**FR-26:** The administrator shall be able to view basic student, attendance and fee summaries.

# 5. Non-Functional Requirements

## 5.1 Security

**NFR-01:** Passwords shall be stored using secure password hashing.

**NFR-02:** Protected backend operations shall enforce authentication and authorization.

**NFR-03:** Teachers shall only access records permitted by their assignments.

**NFR-04:** School-owned data shall be isolated by school context.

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
4. Each class group will have one designated class teacher.
5. A teacher may be responsible for multiple class groups.
6. Some schools may divide classes into sections, while others may not.
7. Attendance will generally be recorded daily.
8. Fee payments will initially be entered manually.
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
| Frontend | React.js |
| Styling | Tailwind CSS |
| Backend | Node.js |
| Backend framework | Express.js |
| Database | MongoDB |
| ODM | Mongoose |
| API communication | REST APIs |
| HTTP client | Axios |
| Authentication | Secure token/session-based approach |
| Version control | Git and GitHub |
| API testing | Postman |
| Development environment | Visual Studio Code |

Final technology and authentication choices will be confirmed during system design.

# 10. Architectural Design Decisions

## D-01: Teacher Assignment Model

Use class/section-based assignment.

Each class group shall have one designated class teacher. A teacher may be assigned to multiple groups.

Subject-wise assignments are excluded from the MVP.

## D-02: Application Architecture

Use a modular monolithic architecture.

The application will be deployed as a single system initially, while its internal modules remain logically independent.

Microservices are not required for the MVP.

## D-03: Class and Section Model

Use a ClassGroup entity with:

- Grade/class name.
- Optional section name.
- Academic year.
- Designated class teacher.
- School reference.

A sectionless class shall be represented using a null or absent section value.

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

1. An administrator can log in successfully.
2. An administrator can create, view, update and remove student records.
3. An administrator can create and manage teacher records.
4. An administrator can create a class group without a section.
5. An administrator can create a class group with a section.
6. An administrator can assign a class teacher to a group.
7. A teacher can log in and view assigned class groups.
8. A teacher cannot access an unassigned class through direct API requests.
9. A teacher can record and retrieve attendance for an assigned group.
10. An administrator can record fee payments and view payment history.
11. The dashboards display relevant information.
12. The application works on desktop and mobile screen sizes.
13. Core workflows have been tested and documented.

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