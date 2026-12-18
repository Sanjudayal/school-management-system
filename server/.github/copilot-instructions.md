# School Management System — Engineering Instructions

## Project Context

This is a BCA final-year School Management System built using the MERN stack, intended for small and medium-sized private schools.

Read and follow the existing engineering instructions in GEMINI.md. Those instructions apply regardless of which coding assistant is being used.

## Sources of Truth

Refer to the following documents when relevant to the current task:

- docs/PROJECT_CONTEXT.md
- docs/PROGRESS.md
- docs/requirements/SRS.md
- docs/design/architecture.md
- docs/design/database-design.md
- docs/design/api-design.md
- docs/design/ui-design.md
- docs/decisions/DECISION_LOG.md

Respect accepted architectural decisions. Do not redesign existing functionality without a justified reason and user approval.

## Development Principles

- Follow the existing modular monolithic architecture.
- Reuse existing code, utilities, middleware and conventions.
- Maintain clear separation of concerns.
- Write simple, readable and maintainable code.
- Avoid unnecessary abstractions, dependencies and overengineering.
- Implement only the approved MVP scope.
- Enforce backend validation, authorization and school-level data isolation.
- Preserve database integrity and historical records.

## Security

- Never expose passwords, database credentials, session secrets or connection strings.
- Do not inspect or print actual .env file contents.
- Allow application processes to load environment variables internally.
- Never commit secrets.
- Do not weaken security settings to resolve errors.
- Do not perform destructive database or filesystem operations without explicit approval.

## Development Workflow

- Inspect existing code before modifying it.
- Provide a concise implementation plan before substantial changes.
- Wait for approval before implementing a new milestone.
- Work in logical, testable increments.
- Run relevant automated tests and build checks.
- Clearly distinguish verified results from assumptions.
- Update PROGRESS.md after milestone verification.
- Never commit, merge or push without user approval.

## Deadline and Learning Priorities

The project has an urgent academic submission deadline.

Prioritize a functional, secure and maintainable MVP over advanced features or visual polish.

Avoid repeated documentation audits, unnecessarily long explanations and excessive planning.

The developer is learning full-stack development. Explain important technical decisions and unfamiliar concepts concisely when requested.
