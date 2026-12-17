# school-management-system

A MERN-stack School Management System designed to simplify student, teacher, attendance and fee management.

## Local Development Setup

### Prerequisites
- Node.js `v20.19+` (tested with `v24.22.0`)
- MongoDB Atlas connection string (`MONGODB_URI`)

> **Windows PowerShell note:** If `npm` is blocked by execution policy, use `npm.cmd` instead of `npm`.

### 1. Backend (`server/`)
1. Copy `server/.env.example` to `server/.env`:
   - `NODE_ENV=development`
   - `PORT=5000`
   - `CLIENT_ORIGIN=http://localhost:5173`
   - `MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/school_management_dev?retryWrites=true&w=majority`
   - If your database password contains special characters (such as `@`, `:`, `/`, `?`, `#`, `[`, `]`), URL-encode them (for example, `@` becomes `%40`).
2. Install dependencies and run tests or start the server:
   ```powershell
   cd server
   npm.cmd install
   npm.cmd test
   npm.cmd run dev
   ```
3. Verification endpoints:
   - `GET http://localhost:5000/api/health` — backend liveness check
   - `GET http://localhost:5000/api/ready` — MongoDB readiness ping (`200` when connected, `503` when unavailable)

### 2. Frontend (`client/`)
1. Optionally copy `client/.env.example` to `client/.env` (defaults work for local development).
2. Install dependencies and start the Vite dev server:
   ```powershell
   cd client
   npm.cmd install
   npm.cmd run dev
   ```
3. Open `http://localhost:5173` to view the verification screen displaying Backend API and MongoDB Atlas readiness statuses.
