# AI Development Instructions

## Project Overview

We are building a School Management System using the MERN stack.

The system is initially designed for a single school, with Admin and Teacher roles. The long-term vision is to make the system maintainable and extensible so that additional modules and user roles can be introduced without rewriting the existing application.

Read `docs/PROJECT_CONTEXT.md` before making significant changes.

## Technology Stack

- Frontend: React
- Styling: Tailwind CSS
- Backend: Node.js and Express.js
- Database: MongoDB
- ODM: Mongoose
- API: REST with JSON
- Version Control: Git and GitHub

Do not introduce additional major technologies without discussing the reason first.

## Architecture Rules

1. Use a modular monolithic architecture.
2. Keep frontend and backend responsibilities separate.
3. Organize backend code by feature/module.
4. Keep business logic separate from route definitions.
5. Use reusable frontend components.
6. Keep database models and validation organized.
7. Centralize authentication, authorization and error handling.
8. Enforce school-level data isolation on the backend.

## Coding Standards

- Write clean, readable and maintainable code.
- Use meaningful variable, function and file names.
- Avoid unnecessary code duplication.
- Prefer small, focused functions.
- Use async/await for asynchronous operations.
- Handle errors properly.
- Validate incoming data on the backend.
- Never trust frontend-only authorization.
- Avoid hardcoding secrets or credentials.
- Use environment variables for sensitive configuration.
- Do not add unnecessary dependencies.

## Development Workflow

Before implementing a feature:

1. Inspect the existing project structure.
2. Read relevant documentation.
3. Understand existing implementation.
4. Propose an implementation plan.
5. Explain which files will be created or modified.
6. Wait for approval before substantial changes.

After implementation:

1. Explain the important code and data flow.
2. Identify any security or data-integrity considerations.
3. Run relevant tests or explain how to test manually.
4. Summarize modified files.
5. Update `docs/PROGRESS.md` and relevant decision/design documents.
6. Do not overwrite existing work unnecessarily.

## Important Restrictions

- Do not generate the entire application in one operation.
- Do not silently change established architecture or database decisions.
- Do not delete or overwrite files without approval.
- Do not introduce features outside the agreed MVP without discussion.
- Use dummy school and student data during development.
- Never commit `.env` files, credentials or private keys.
- Ask before running destructive terminal commands.

## Documentation Priority

Treat these files as the project source of truth:

- `docs/PROJECT_CONTEXT.md`
- `docs/requirements/SRS.md`
- `docs/design/architecture.md`
- `docs/design/database-design.md`
- `docs/design/api-design.md`
- `docs/design/ui-design.md`
- `docs/decisions/DECISION_LOG.md`
- `docs/PROGRESS.md`

If documentation conflicts, stop and ask for clarification instead of guessing.
