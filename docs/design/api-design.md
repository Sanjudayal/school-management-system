# REST API Design

## 1. API Overview

The backend exposes REST APIs using Express.js.

- Base path: `/api`
- Data format: JSON
- Communication: HTTP/HTTPS
- Authentication: Authenticated requests for protected resources.

## 2. API Conventions

Use:

- GET to retrieve resources.
- POST to create resources or submit operations.
- PUT to replace/update a resource.
- PATCH to update selected fields or status.
- DELETE only where permanent deletion is appropriate and safe.

Use plural resource names and meaningful endpoint paths.

List endpoints should support pagination and relevant filters.

## 3. Authentication APIs

| Method | Endpoint         | Purpose           |
| ------ | ---------------- | ----------------- |
| POST   | /api/auth/login  | Authenticate user |
| POST   | /api/auth/logout | Log out           |
| GET    | /api/auth/me     | Get current user  |

## 4. Student APIs

| Method | Endpoint                 | Purpose               |
| ------ | ------------------------ | --------------------- |
| GET    | /api/students            | List students         |
| POST   | /api/students            | Create student        |
| GET    | /api/students/:id        | Get student           |
| PUT    | /api/students/:id        | Update student        |
| PATCH  | /api/students/:id/status | Change student status |

## 5. Teacher APIs

| Method | Endpoint                 | Purpose               |
| ------ | ------------------------ | --------------------- |
| GET    | /api/teachers            | List teachers         |
| POST   | /api/teachers            | Create teacher        |
| GET    | /api/teachers/:id        | Get teacher           |
| PUT    | /api/teachers/:id        | Update teacher        |
| PATCH  | /api/teachers/:id/status | Change teacher status |

## 6. Class Group and Enrollment APIs

| Method | Endpoint                            | Purpose                     |
| ------ | ----------------------------------- | --------------------------- |
| GET    | /api/class-groups                   | List class groups           |
| POST   | /api/class-groups                   | Create class group          |
| PUT    | /api/class-groups/:id               | Update class group          |
| PATCH  | /api/class-groups/:id/class-teacher | Assign/change class teacher |
| POST   | /api/enrollments                    | Enroll student              |
| GET    | /api/enrollments                    | List enrollments            |
| PATCH  | /api/enrollments/:id/status         | Update enrollment status    |

## 7. Attendance APIs

| Method | Endpoint            | Purpose                      |
| ------ | ------------------- | ---------------------------- |
| GET    | /api/attendance     | Retrieve attendance          |
| POST   | /api/attendance     | Record attendance            |
| PUT    | /api/attendance/:id | Correct an attendance record |

Attendance submission should support recording attendance for an entire class group.

The backend must verify the teacher's assignment before allowing attendance operations.

Duplicate attendance for the same enrollment and date must be prevented.

## 8. Fee APIs

| Method | Endpoint                      | Purpose             |
| ------ | ----------------------------- | ------------------- |
| GET    | /api/fee-records              | List fee records    |
| POST   | /api/fee-records              | Create fee record   |
| GET    | /api/fee-records/:id          | Get fee record      |
| POST   | /api/fee-records/:id/payments | Record payment      |
| GET    | /api/fee-records/:id/payments | Get payment history |

## 9. Dashboard and Report APIs

| Method | Endpoint                | Purpose                |
| ------ | ----------------------- | ---------------------- |
| GET    | /api/dashboard/admin    | Admin dashboard data   |
| GET    | /api/dashboard/teacher  | Teacher dashboard data |
| GET    | /api/reports/attendance | Attendance report      |
| GET    | /api/reports/fees       | Fee report             |

## 10. Response Structure

Successful response example:

    {
      "success": true,
      "message": "Student registered successfully",
      "data": {}
    }

Error response example:

    {
      "success": false,
      "message": "Admission number already exists"
    }

Use consistent response structures across modules.

## 11. HTTP Status Codes

- 200: Successful request.
- 201: Resource created.
- 400: Invalid request.
- 401: Authentication required or invalid.
- 403: Access forbidden.
- 404: Resource not found.
- 409: Conflict, such as duplicate data.
- 500: Unexpected server error.

Do not expose stack traces or sensitive internal information in production responses.

## 12. Security and Validation

- Authenticate protected requests.
- Enforce role permissions on the backend.
- Verify teacher-to-class assignments.
- Validate request bodies, query parameters and route parameters.
- Enforce school context in database queries.
- Do not trust schoolId or role values supplied by the client.
- Avoid exposing password hashes or sensitive data.

## 13. Pagination

List endpoints should support pagination using a consistent convention, such as:

- page
- limit

Responses should provide the requested records and useful pagination metadata.

## 14. Implementation Note

This is the initial API contract. Request fields, response schemas, query filters and validation rules should be specified and reviewed as each feature is implemented.
