# Architecture and Technical Decision Log

This document records important project decisions.

Status values:

- Accepted: Decision approved for the current design.
- Proposed: Requires further review before implementation.

## D-01 — Teacher Assignment

**Status:** Accepted

Class groups are the basis of teacher assignment.

- Each class group has one designated class teacher.
- One teacher can manage multiple class groups.
- Subject-wise assignment is excluded from MVP.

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

## D-15 — Permanent Student Identity

**Status:** Accepted

- Admission number is unique within a school.
- Leaving school must not delete the permanent student record.
- Readmission creates a new enrollment.
- Historical enrollment information must be preserved.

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

---

## Decision Management Rules

1. Do not change an accepted decision without discussing it first.
2. When a decision changes, record the reason.
3. Update affected design documents when necessary.
4. Keep the history of important decisions.
5. Add new decisions using the next available ID.
6. Distinguish between accepted decisions and proposals.
