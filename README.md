# OpsBoard — Deployment & Incident Tracker

**OpsBoard** is a full-stack MERN application that helps small software engineering teams track deployments, log incidents, measure resolution times, and review reliability metrics — enhanced with three guarded Google Gemini AI helpers.

## Problem Statement

Small development teams often lose track of:
- What service version was deployed, to which environment, and whether it succeeded or rolled back.
- What broke in production or staging and which service it affected.
- How long incidents took to resolve and how reliable releases have been over time.

OpsBoard solves this with a single focused workspace combining deployment logs, incident tracking with automatic time-to-resolve calculation, filtering/search, a metrics dashboard, and optional AI assistance that never saves data or runs raw database queries on its own.

---

## Features

### Core Application
- **Authentication & Data Isolation:** Register/login with `bcrypt` password hashing and JWT tokens. Passwords are hidden at the schema level (`select: false`). Every deployment and incident is scoped to the authenticated user (`owner`).
- **Deployments (CRUD):** Track `serviceName`, `version`, `environment` (`dev` / `staging` / `production`), `status` (`success` / `failed` / `rolled-back`), `deployedBy`, `deployedAt`, and `notes`.
- **Incidents (CRUD):** Track `title`, `description`, `severity` (`low` / `medium` / `high` / `critical`), `status` (`open` / `investigating` / `resolved`), `relatedService`, `createdAt`, and `resolvedAt`. Automatically calculates `timeToResolveMs` when resolved, preserves it on unrelated edits, validates `resolvedAt >= createdAt`, and clears it if reopened.
- **Filtering & Search:** Filter deployments by `environment`, `status`, and partial `service` name; filter incidents by `status`, `severity`, and partial `service` name (regex metacharacters escaped safely).
- **Dashboard Metrics:** Displays total deployments, deployment success rate %, open incidents count (`open` + `investigating`), incidents broken down by severity, and average time to resolve.
- **Validation & Error Handling:** Both client-side form validation and backend `express-validator` validation, centralized error-handling middleware, consistent JSON response shape, loading/error/empty states, and automatic logout on `401` responses from protected endpoints.

### AI Features (Backend-Only via Google Gemini)
All AI outputs are clearly labeled **"AI suggestion"** in the UI. Every `/api/ai/*` route requires a valid JWT, enforces per-user rate limiting (`15` requests/minute), separates `systemInstruction` from serialized user data, requests JSON-only output, parses JSON inside `try/catch`, enforces a `15s` timeout, and strictly validates/whitelists the response before returning it.

1. **Incident Triage (`POST /api/ai/triage`):**
   - Clicking **"Suggest with AI"** on the Incident form sends the typed description (API cap: 2000 chars; form cap: 1000 chars) and populates `severity` and `title`.
   - The user always reviews and edits before saving — AI never persists anything.
2. **Natural-Language Search (`POST /api/ai/search`):**
   - Converts a plain-English query (cap: 300 chars) into **only** whitelisted filter fields: `environment`, `status`, `severity`, `service`, and `dateRange` (`from` / `to` as `YYYY-MM-DD`).
   - Disallowed keys (such as raw MongoDB operators), invalid enums, invalid calendar dates, and reversed ranges are rejected with `502`.
   - Validated filters are translated into standard owner-scoped Mongoose queries and displayed as **chips** above matching results.
3. **Dashboard Insights (`POST /api/ai/insights`):**
   - Clicking **"Generate insights"** computes aggregated numeric metrics on the server (no titles, descriptions, notes, service names, or user details are sent to Gemini) and returns a 3–4 sentence reliability summary.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18 (Vite), React Router v6, Axios, plain responsive CSS |
| Backend | Node.js, Express 4, Mongoose 8, `bcrypt`, `jsonwebtoken`, `express-validator`, `express-rate-limit`, `cors`, `dotenv` |
| Database | MongoDB |
| AI SDK | `@google/genai` (official Google Gen AI Node SDK, default model `gemini-2.5-flash`) |
| Testing | Jest, Supertest, `mongodb-memory-server` (backend); Vitest, React Testing Library, `jest-dom`, `user-event` (frontend) |

---

## Architecture

```mermaid
flowchart LR
  UI["React Frontend (client/)"] -->|"Axios + Bearer JWT"| API["Express API (server/)"]
  API -->|"Auth + Validation + Error Middleware"| CTRL["Controllers"]
  CTRL -->|"Owner-Scoped Queries"| DB[("MongoDB via Mongoose")]
  CTRL -->|"aiRateLimit + Whitelist Validation"| AISVC["server/services/aiService.js"]
  AISVC -->|"GEMINI_API_KEY (JSON Mode, 15s Timeout)"| GEM["Google Gemini API"]
```

### Folder Structure

```text
OpsBoard/
├── .gitignore
├── README.md
├── server/
│   ├── app.js                 # Express app setup (exported for Supertest)
│   ├── server.js              # Loads .env, connects DB, starts HTTP server
│   ├── .env.example           # Environment variable template
│   ├── config/db.js           # Mongoose connection helper
│   ├── models/                # User, Deployment, Incident schemas + enums
│   ├── controllers/           # auth, deployment, incident, dashboard, ai
│   ├── routes/                # Express routers + express-validator rules
│   ├── middleware/            # authMiddleware, validateRequest, errorMiddleware, aiRateLimit
│   ├── services/aiService.js  # Sole module calling the Gemini SDK
│   ├── utils/                 # AppError, asyncHandler, generateToken, incidentHelpers, regexHelpers
│   └── tests/                 # setup, auth, deployments, incidents, ai (mocked aiService)
└── client/
    ├── vite.config.js         # /api dev proxy to :5000 + Vitest jsdom config
    ├── .env.example           # Optional VITE_API_URL override
    └── src/
        ├── App.jsx            # Public & protected React Router routes
        ├── index.css          # Responsive plain CSS
        ├── context/           # AuthContext (JWT session persistence & restore)
        ├── hooks/             # useAuth, useFetch
        ├── services/          # api.js (interceptors) + auth, deployment, incident, dashboard, ai
        ├── utils/formatters.js
        ├── components/        # Layout, ProtectedRoute, forms, lists, AiSearchBar, badges, cards
        ├── pages/             # Login, Register, Dashboard, Deployments, Incidents
        └── tests/             # DeploymentForm.test.jsx, DeploymentList.test.jsx
```

### API Endpoints

All endpoints return a consistent JSON envelope:
- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "message": "...", "errors": [{ "field": "...", "message": "..." }] }` (`errors` included on `400` validation failures)

| Group | Method & Path | Auth | Description |
|---|---|---|---|
| Auth | `POST /api/auth/register` | Public | Create user account and return JWT (`201`) |
| Auth | `POST /api/auth/login` | Public | Authenticate user and return JWT (`200`) |
| Auth | `GET /api/auth/me` | Required | Return current authenticated user (`200`) |
| Deployments | `GET /api/deployments` | Required | List user deployments (`?environment=&status=&service=`) |
| Deployments | `GET /api/deployments/:id` | Required | Get single owned deployment |
| Deployments | `POST /api/deployments` | Required | Create deployment (`201`) |
| Deployments | `PUT /api/deployments/:id` | Required | Update owned deployment |
| Deployments | `DELETE /api/deployments/:id` | Required | Delete owned deployment |
| Incidents | `GET /api/incidents` | Required | List user incidents (`?status=&severity=&service=`) |
| Incidents | `GET /api/incidents/:id` | Required | Get single owned incident |
| Incidents | `POST /api/incidents` | Required | Create incident (`201`), auto-calculates duration if resolved |
| Incidents | `PUT /api/incidents/:id` | Required | Update owned incident, recalculates or clears resolution fields |
| Incidents | `DELETE /api/incidents/:id` | Required | Delete owned incident |
| Dashboard | `GET /api/dashboard` | Required | Aggregated metrics scoped to current user |
| AI | `POST /api/ai/triage` | Required + Rate Limit | Suggest `{ suggestedSeverity, summary }` from `{ description }` |
| AI | `POST /api/ai/search` | Required + Rate Limit | Parse `{ query }` into whitelisted filters and run safe queries |
| AI | `POST /api/ai/insights` | Required + Rate Limit | Summarize aggregated numeric dashboard stats |

---

## Setup & Installation

### Prerequisites
- **Node.js** `>= 22` (recommended for `@google/genai` v3+) and **npm**
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/opsboard`) or a MongoDB Atlas URI
- *(Optional, for AI endpoints)* A **Google Gemini API key** from Google AI Studio

### 1. Clone the repository
```bash
git clone https://github.com/B8indu/OpsBoard.git
cd OpsBoard
```

### 2. Install & configure the backend (`server/`)
```bash
cd server
npm install
cp .env.example .env
```
*(On Windows PowerShell, use `Copy-Item .env.example .env`.)*

Edit `server/.env`:
```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/opsboard
JWT_SECRET=your_long_random_secret_string
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
```
- Never commit `.env` (it is already ignored in `.gitignore`).
- If `GEMINI_API_KEY` is left empty, core OpsBoard features still work normally and `/api/ai/*` endpoints return `503 Service Unavailable` cleanly.

### 3. Install & configure the frontend (`client/`)
```bash
cd ../client
npm install
```
*(Optional)* Copy `client/.env.example` to `client/.env` if your backend runs on a different URL than the default Vite proxy (`http://localhost:5000`).

---

## Running the Application

Open two terminals:

**Terminal 1 — Backend API (`http://localhost:5000`)**
```bash
cd server
npm run dev
```

**Terminal 2 — Frontend Client (`http://localhost:5173`)**
```bash
cd client
npm run dev
```

The Vite dev server automatically proxies `/api` requests to `http://localhost:5000`.

### Production Frontend Build
```bash
cd client
npm run build
```

---

## Running Tests

### Backend Tests (Jest + Supertest + `mongodb-memory-server`)
Covers auth, deployments CRUD, incidents CRUD & time-to-resolve math, validation failures, unauthorized access, cross-user isolation, dashboard stats, per-user AI rate limiting, and all 3 AI endpoints with `server/services/aiService.js` mocked (no real Gemini API calls).

```bash
cd server
npm test
```

### Frontend Tests (Vitest + React Testing Library)
Covers `DeploymentForm` (validation, submit payload, edit prefill/cancel) and `DeploymentList` (loading, error + retry, empty state, edit/delete actions).

```bash
cd client
npm test
```

### Manual End-to-End Verification Checklist
1. Register a user → verify redirect to `/dashboard`, reload persistence via `/api/auth/me`, logout, wrong-password error, and login.
2. Create, filter, search, edit (confirm unchanged timestamps keep exact seconds), and delete deployments.
3. Create an `open` incident → mark `resolved` with blank `Resolved At` (verify duration auto-calculates) → edit `title` only (verify duration does not shift) → reopen to `investigating` (verify resolution clears) → test `resolvedAt < createdAt` validation error.
4. Verify Dashboard totals, success rate %, open incident count, severity bars, and average time to resolve.
5. Register a second user and verify complete data isolation.
6. With `GEMINI_API_KEY` set: test `"Suggest with AI"` on the Incident form, natural-language search filter chips on the Dashboard, and `"Generate insights"` on the Dashboard.

---

## Screenshots / Demo

> *Add screenshots or a short screen-recording link before submitting.*

- **Login / Register:** `![Login Page](docs/screenshots/login.png)` *(placeholder)*
- **Dashboard & AI Insights / Search:** `![Dashboard](docs/screenshots/dashboard.png)` *(placeholder)*
- **Deployments:** `![Deployments](docs/screenshots/deployments.png)` *(placeholder)*
- **Incidents & AI Triage:** `![Incidents](docs/screenshots/incidents.png)` *(placeholder)*
- **Demo Video (optional):** `<add link here>`

---

## Known Limitations

- **Per-user scoping only:** Data is isolated per individual user account rather than shared team/organization workspaces with roles or invitations.
- **In-memory rate limiting:** `express-rate-limit` stores counters in process memory, so counts reset on server restart and do not share state across multiple backend instances.
- **No pagination:** Deployment and incident list endpoints return all matching records for the user, which is fine for small teams but would need pagination at large scale.
- **Timestamp input precision:** HTML `datetime-local` inputs display minute precision; unchanged timestamps are preserved on edit, while editing a timestamp sets seconds to `:00`.
- **Single-key Gemini configuration:** AI features require a valid `GEMINI_API_KEY` on the server; without one, `/api/ai/*` returns HTTP `503`.
- **No refresh token / password reset flow:** Authentication uses a single JWT stored in `localStorage` for simplicity.

---

## AI Development Experience

> **TODO — Complete honestly after using CodeZero AI IDE before submitting.**
>
> Tool: **[CodeZero AI IDE](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** (`frigga.code0`) by **Frigga Cloud Labs** — a local-first VS Code extension that builds a code graph of your repository, traces functions/requests end to end, turns larger tasks into phased Plans and Tasks (`Normal` / `Auto` / `Planned` / `Coffee` modes), and ships five built-in specialist agents (**PR Reviewer**, **Security Reviewer**, **Git Helper**, **Bug Hunter**, and **Test Writer**) alongside visual Git history and blame.

Document 3–5 tasks you actually run in CodeZero AI IDE on this repository, replacing each placeholder below with your real findings:

1. **Architecture & Request Tracing (Code Graph / Functions)** — *e.g., trace `POST /api/ai/search` from `AiSearchBar.jsx` → `aiRoutes.js` → `aiController.js` → `aiService.js` → Mongoose*
   - **How CodeZero helped:** `<describe what the Code Graph or Functions trace showed>`
   - **What I independently verified:** `<files/lines you checked manually>`
   - **Final outcome:** `<what you confirmed or adjusted>`

2. **Security Audit (`Security Reviewer` specialist)** — *e.g., review `authMiddleware.js`, `aiController.js`, `aiService.js`, and `.env` handling for prompt injection, raw query risks, or secret leaks*
   - **How CodeZero helped:** `<findings and severity ratings reported>`
   - **What I independently verified:** `<how you confirmed or tested each finding>`
   - **Final outcome:** `<fixes applied or accepted trade-offs>`

3. **Edge-Case Debugging (`Bug Hunter` specialist)** — *e.g., check `incidentHelpers.js`, `DeploymentForm.jsx`, and `IncidentForm.jsx` timestamp handling or any local test/runtime error*
   - **How CodeZero helped:** `<root cause or edge cases surfaced>`
   - **What I independently verified:** `<reproduction steps and verification>`
   - **Final outcome:** `<exact fix kept>`

4. **Test Coverage (`Test Writer` specialist)** — *e.g., review `server/tests/ai.test.js` or add React Testing Library tests for `IncidentForm` triage and `AiSearchBar` filter chips*
   - **How CodeZero helped:** `<edge cases or test scaffolding drafted>`
   - **What I independently verified:** `<actual npm test output and assertions checked>`
   - **Final outcome:** `<tests added/refined>`

5. **Pre-Submission Review (`PR Reviewer` specialist)** — *e.g., run a final branch check before pushing to GitHub*
   - **How CodeZero helped:** `<review feedback on bugs, missing tests, or docs>`
   - **What I independently verified:** `<changes double-checked manually>`
   - **Final outcome:** `<final cleanup before submission>`

