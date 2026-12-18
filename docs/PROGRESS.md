# Project Progress Tracker

## Project

School Management System — MERN Stack

## Current Phase

Phase 4 — Authentication and Authorization

Milestone 4.1 — Identity Models and Initial Admin Setup: Completed.

Upcoming: Milestones 4.2 and 4.3 — Backend Authentication and Authorization.

## Overall Status

Requirements and refined system design baseline are complete (`D-01`–`D-36`, `D-43`, and `D-44` accepted; milestone-specific details `D-37`–`D-42` pending).

Milestones 3.1 (Application Foundation), 3.2 (MongoDB Database Integration), and 4.1 (Identity Models and Initial Admin Setup) are complete.

The backend previously passed 34/34 isolated automated tests, and the latest scoped bootstrap verification passed 9/9 tests. The frontend production build and live MongoDB Atlas readiness check were verified during Milestone 3.2.

The bootstrap script was successfully executed against the development database (`school_management_dev`), creating the initial school, academic year, and administrator account.

The database collection creation permission issue was resolved by correcting the database user's database-specific `readWrite` privilege.

The project is ready to proceed with backend authentication and authorization.

## Completed Work

### Phase 1 — Requirements and Planning

- [x] Project idea selected.
- [x] Project objectives defined.
- [x] Initial target users identified.
- [x] MVP scope established.
- [x] Functional requirements drafted.
- [x] Non-functional requirements drafted.
- [x] Assumptions, constraints and risks identified.
- [x] Future enhancements separated from MVP.

### Phase 2 — System Design

- [x] Modular monolithic architecture selected.
- [x] Initial architecture structure designed.
- [x] Admin and Teacher use cases identified.
- [x] Attendance use case documented.
- [x] Initial database entities and relationships designed.
- [x] REST API endpoint plan drafted.
- [x] UI screen inventory prepared.
- [x] Architecture and database decisions recorded (`D-01`–`D-22`).
- [x] Documentation audit and design refinements applied (`D-23`–`D-36` accepted; `D-37`–`D-42` recorded as pending).
- [x] Initial cross-document review of design documents completed.
- [ ] Confirm academic submission requirements with project guide.

### Repository Setup

- [x] GitHub repository created.
- [x] Documentation folder structure created.
- [x] Documentation files populated and refined.
- [x] Git repository status verified and documentation commit pushed.

### Phase 3 — Project Initialization

#### Milestone 3.1 — Application Foundation

- [x] Root `.gitignore` created (excluding `node_modules`, `.env`, build outputs, and logs while retaining `package-lock.json`).
- [x] Backend Node.js ES modules project initialized with Express 5, Helmet, restricted CORS, Zod environment validation, centralized 404/error handling, and `GET /api/health`.
- [x] Frontend React + Vite project initialized with Tailwind CSS v4, Axios client, Vite `/api` proxy, and health-check verification screen.
- [x] Automated backend tests (`Vitest` + `Supertest`) and frontend production build verified.

#### Milestone 3.2 — MongoDB Database Integration

- [x] `mongoose` installed and `server/package-lock.json` updated.
- [x] Zod environment validation extended (`MONGODB_URI` required outside `NODE_ENV=test`, secret-free validation errors, `.env` skipped in `test` mode).
- [x] `server/src/config/database.js` implemented with reusable connection pool, bounded timeouts, sanitized error handling, graceful disconnect, and bounded readiness ping.
- [x] `server/src/server.js` updated to connect before listening, exit non-zero on startup DB failure, and close HTTP + MongoDB connections gracefully.
- [x] `GET /api/ready` added via `createApp({ checkReadiness })` dependency injection (returns `200` when ready, sanitized `503` when unavailable) while preserving `GET /api/health`.
- [x] Frontend verification screen updated with independent Backend API (`GET /api/health`) and MongoDB Atlas (`GET /api/ready`) status cards (`Promise.allSettled`).
- [x] Isolated automated tests (`19/19` passing across `env`, mocked `database`, and `health`/`ready` suites) and frontend production build verified.
- [x] Live MongoDB Atlas connectivity verified via `GET /api/ready` (`200`, `database: "connected"`).

### Phase 4 — Authentication and Authorization

#### Milestone 4.1 — Identity Models and Initial Admin Setup

- [x] Added validated School, AcademicYear, and User Mongoose models with references, timestamps, normalized emails, account flags, and school-scoped unique indexes.
- [x] Enforced at most one active academic year per school with a partial unique index.
- [x] Added asynchronous bcrypt password hashing/verification (work factor 12) with a 12-character minimum and strict 72-byte UTF-8 maximum.
- [x] Excluded `passwordHash` from default queries and serialized model objects.
- [x] Added a manually executed, development-only bootstrap script with hidden password prompts, explicit database confirmation, duplicate/concurrency protection, and a MongoDB transaction.
- [x] Added safe operation-scoped bootstrap diagnostics for validation, index initialization, database permissions, duplicate guards, and transaction failures.
- [x] Added isolated tests for model validation/indexes, password behavior, bootstrap guards, sanitized diagnostics, and transaction rollback.
- [x] Verified 34/34 isolated backend tests before the final bootstrap diagnostic refinement.
- [x] Verified 9/9 scoped bootstrap tests after the final diagnostic refinement.
- [x] Diagnosed MongoDB Atlas network connectivity and collection creation permission issues.
- [x] Resolved Atlas error 8000 (`createCollection` permission denied) by correcting the database-specific `readWrite` privilege.
- [x] Successfully executed the bootstrap script against `school_management_dev`.
- [x] Successfully created the initial school, academic year, and administrator through the bootstrap transaction.
- [ ] Independently inspect the initialized records and their relationships in MongoDB Atlas Data Explorer.
- [ ] Run the complete backend test suite after the final diagnostic changes.

#### Milestones 4.2 and 4.3 — Backend Authentication and Authorization

- [ ] Finalize CSRF synchronizer-token implementation details (`D-37`).
- [ ] Configure server-side session management using express-session and connect-mongo.
- [ ] Implement login, logout, and current-user endpoints.
- [ ] Implement secure session cookies and session lifecycle management.
- [ ] Implement CSRF protection.
- [ ] Implement authentication middleware.
- [ ] Implement role-based authorization middleware.
- [ ] Implement trusted school context and school-level data isolation.
- [ ] Implement active-account and mandatory password-change enforcement.
- [ ] Implement authenticated password change and session revocation.
- [ ] Implement login rate limiting.
- [ ] Verify authentication and authorization through automated and manual tests.

#### Milestone 4.4 — Frontend Authentication and Integration

- [ ] Implement login screen.
- [ ] Configure React Router.
- [ ] Implement authentication context and session restoration.
- [ ] Implement protected routes and role-based navigation.
- [ ] Implement password-change screen.
- [ ] Verify frontend and backend authentication integration.

## Current Technical Implementation

| Component          | Status                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React frontend     | Foundation initialized (Vite, Tailwind CSS v4, Axios health/ready page)                                                                                    |
| Express backend    | Foundation + readiness endpoint (`ESM, Helmet, CORS, /health, /ready`)                                                                                     |
| MongoDB connection | Mongoose connection module & Atlas readiness verified (`GET /api/ready`)                                                                                   |
| Identity           | School, AcademicYear, and User models implemented; password utilities and transactional bootstrap verified against live Atlas                              |
| Authentication     | Pending (Milestones 4.2 and 4.3 are next: sessions, login, CSRF, and authorization)                                                                        |
| Student module     | Not started                                                                                                                                                |
| Teacher module     | Not started                                                                                                                                                |
| Academics module   | Not started                                                                                                                                                |
| Attendance module  | Not started                                                                                                                                                |
| Fees module        | Not started                                                                                                                                                |
| Dashboards         | Not started                                                                                                                                                |
| Reports            | Not started                                                                                                                                                |
| Testing            | Previously 34/34 isolated backend tests passed; latest scoped bootstrap tests 9/9 passed; live bootstrap successful; final full-suite verification pending |
| Deployment         | Not started                                                                                                                                                |

## Next Tasks

## Next Tasks

1. Verify the initialized school, academic year, and administrator records in MongoDB Atlas Data Explorer.
2. Run the complete backend test suite and commit Milestone 4.1.
3. Finalize `D-37` (CSRF synchronizer-token details).
4. Implement Milestones 4.2 and 4.3 together: Backend Authentication and Authorization.
5. Implement Milestone 4.4: Frontend Authentication and Integration.
6. Finalize milestone-specific pending decisions (`D-38`–`D-42`) before their respective implementation milestones.
7. Develop the core school management modules incrementally.

## Development Notes

- Follow the approved MVP scope.
- Do not begin future features before the MVP foundation is stable.
- Update this file after every meaningful development milestone.
- Record architecture changes in `DECISION_LOG.md`.
- Keep completed tasks accurate; do not mark work complete before testing.
- GitHub Copilot is currently used as the coding agent after Gemini reached its weekly usage limit.
- Prioritize a functional, secure, and maintainable MVP due to the academic submission deadline.
- Combine closely related implementation milestones where practical to reduce development overhead.
- Keep isolated automated tests independent of the live Atlas development database.
- Use fictional development data only.
- Maintain database-specific least-privilege access and avoid permanent unrestricted IP access.
- Distinguish isolated automated test results from live database verification.
