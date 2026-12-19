# School Management System — Project Context

## 1. Project Overview

The School Management System is a web-based application being developed as a BCA academic project using the MERN stack.

The main objective is to simplify common administrative and academic operations in schools by replacing manual record management with a centralized digital system.

The project also has a long-term commercial vision: it may eventually be developed into a product for small and medium-sized schools.

## 2. Project Objectives

- Digitize student and teacher records.
- Organize classes, sections and student enrollments.
- Allow teachers to record student attendance.
- Maintain fee records and payment histories.
- Provide role-specific dashboards.
- Generate basic administrative reports.
- Build a modular foundation for future features.

## 3. Target Users

### Admin

Responsible for managing school settings, academic years, students, teachers (including credentials and password resets), class groups, enrollments, attendance, fees and reports.

### Teacher

Can access assigned class groups, view basic student roster information for those groups and record attendance.

### Future Users

Parent and Student roles may be introduced in later versions.

## 4. Technology Stack

| Layer             | Technology                                                        |
| ----------------- | ----------------------------------------------------------------- |
| Frontend          | React (Vite, React Router, Axios)                                 |
| Styling           | Tailwind CSS                                                      |
| Backend           | Node.js and Express.js                                            |
| Database          | MongoDB Atlas                                                     |
| ODM               | Mongoose                                                          |
| Auth & Security   | express-session, connect-mongo, bcrypt, Zod, Helmet, rate-limit   |
| Testing           | Vitest, Supertest, Postman                                        |
| API communication | REST/JSON                                                         |
| Version control   | Git/GitHub                                                        |

## 5. MVP Scope

The first version includes:

- Admin and Teacher authentication (server-side sessions) and password management.
- Role-based access control.
- Minimal Admin-only school settings and academic year management.
- Student management (with soft deactivation).
- Teacher management (with separated login/employment status).
- Class and section management.
- Student enrollment management and atomic transfers.
- Teacher-to-class assignment.
- Attendance management.
- Fee records and payment history.
- Admin and Teacher dashboards.
- Basic reports.

## 6. Out of Scope for MVP

- Additional Admin management UI (beyond initial seeded Admin).
- Parent portal.
- Student portal.
- Notices and announcements.
- Online payment gateway.
- SMS/email notifications.
- Biometric attendance.
- Mobile application.
- Advanced timetable management.
- Multi-school subscription management.

These are possible future enhancements.

## 7. Architecture

The project follows a modular monolithic architecture.

The frontend, backend and database are logically separated. The backend is organized into feature modules.

Expected backend modules:

- Authentication
- Users
- Students
- Teachers
- Academics
- Attendance
- Fees
- Reports

The architecture should allow future modules to be added without unnecessary changes to unrelated modules.

## 8. Important Domain Decisions

- One school is supported in the initial version, stored in `Schools` with `activeAcademicYearId` and `timezone` (default `Asia/Kolkata`).
- School-owned records carry a `schoolId` reference where appropriate.
- A class group may have zero or one designated class teacher.
- A teacher can manage multiple class groups.
- Sections are optional (stored canonically as `null` when absent).
- Student identity is separate from yearly enrollment; at most one active enrollment per student per school is enforced.
- Historical enrollments, attendance, and fees are preserved; transfers atomically close the old enrollment and create a new one.
- Attendance belongs to a student enrollment, uses canonical `YYYY-MM-DD` dates in the school's local calendar, and prevents future or duplicate entries.
- Fee obligations (`totalAmount`, `outstandingBalance`) and payment transactions are separate and stored in integer `paise`.
- Important historical records are deactivated/archived rather than permanently deleted.

See `docs/decisions/DECISION_LOG.md` for the detailed decisions.

## 9. Security Principles

- Passwords must be securely hashed (`bcrypt`).
- Server-side sessions (`express-session` + `connect-mongo`) must use `HttpOnly` cookies, `Secure` in production, `SameSite`, and synchronizer-token CSRF protection.
- Authentication, active-account checks, and authorization must be enforced on the backend.
- Sessions must be revoked on logout, password change/reset, and account deactivation.
- Teachers must only access their assigned class groups and basic student roster fields.
- School context must come from trusted authenticated server context (`{ schoolId, userId, role }`).
- Backend inputs must be strictly validated (`Zod`) with field whitelisting.
- Sensitive information must not be exposed in API responses.
- Secrets must be stored in environment variables.

## 10. Development Principles

- Develop incrementally, feature by feature.
- Prefer readable code over unnecessarily complex abstractions.
- Test each major feature before moving forward.
- Keep documentation updated.
- Review Git changes before committing.
- Use dummy data during development and demonstrations.

## 11. Current Development Status

Requirements, design, the application foundation, MongoDB integration, identity models, initial administrator bootstrap, and backend authentication/authorization are implemented. Frontend authentication and the remaining MVP modules are pending.

Refer to `docs/PROGRESS.md` for the latest development status.

## 12. Instructions for AI Assistants

Act as a senior software engineer and technical mentor.

Do not assume that the developer already understands every implementation detail.

For important changes:

1. Explain the problem being solved.
2. Describe the implementation approach.
3. Explain the files and responsibilities.
4. Explain important code and data flow.
5. Provide testing instructions.
6. Update relevant documentation.

Never silently change established project decisions.

The developer wants to understand and be able to explain the entire application, not merely generate code.
