# ShipCheck — GitHub Deliverable Review Tracker

ShipCheck is a lightweight internal engineering workspace for tracking GitHub deliverable submissions and code reviews. Developers submit repository links with a short summary, and reviewers inspect, approve, or request changes in one persistent workspace backed by SQLite.

## Features

- **Role-Based Session Authentication (`/login.html`)**: Email/password login using `bcrypt` password hashing and `express-session` cookies, supporting `Developer` and `Reviewer` roles.
- **Developer Workspace (`/`)**: Authenticated `Developer` users can submit GitHub deliverables with client- and server-side validation, view submitted deliverables, and inspect review outcomes and feedback.
- **Reviewer Queue (`/reviewer.html` or `/reviewer`)**: Authenticated `Reviewer` users can view all deliverables sorted newest-first, filter by status (`All`, `Pending`, `Approved`, `Changes Requested`), approve submissions (with optional feedback), or request changes (with required feedback).
- **REST API**: Three protected submission endpoints (`POST /api/submissions`, `GET /api/submissions`, `PATCH /api/submissions/:id/review`) plus session auth endpoints (`/api/auth/login`, `/api/auth/logout`, `/api/auth/me`) with structured JSON error responses.
- **SQLite Persistence**: Automatically initializes the `submissions` and `users` tables on startup in `data/shipcheck.db` using parameterized queries.
- **Idempotent Demo Seeding**: Populates 2 demo users (one `Developer`, one `Reviewer`) and 5 realistic demo deliverables only when their respective tables are empty, without overwriting existing records on restart.

## Technology Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript, Fetch API
- **Backend**: Node.js, Express.js, `express-session`, `bcrypt`
- **Database**: SQLite via `better-sqlite3`
- **Testing**: Node.js built-in test runner (`node:test`)

## Folder Structure

```text
shipcheck/
├── data/
│   ├── .gitkeep
│   └── shipcheck.db         # Created automatically at runtime (gitignored)
├── public/
│   ├── css/
│   │   └── styles.css       # Engineering workspace styling
│   ├── js/
│   │   ├── developer.js     # Developer screen logic & Fetch calls
│   │   ├── login.js         # Sign-in screen logic & session check
│   │   └── reviewer.js      # Reviewer queue logic, filters & review actions
│   ├── index.html           # Developer screen (Developer role only)
│   ├── login.html           # Sign-in screen
│   └── reviewer.html        # Reviewer screen (Reviewer role only)
├── scripts/
│   └── seed.js              # Standalone idempotent demo seed script (users + submissions)
├── server/
│   ├── auth.js              # Auth routes, bcrypt verification & RBAC middleware
│   ├── database.js          # SQLite connection, schema init & parameterized queries
│   ├── routes.js            # Role-protected Express REST endpoints
│   └── validation.js        # Input & GitHub URL validation
├── tests/
│   └── api.test.js          # Automated API & restart persistence tests
├── .gitignore
├── package.json
├── README.md
├── server.js                # Express app entrypoint
└── TEST_LOG.md              # Test execution log & bug report
```

## Prerequisites

- **Node.js** v18+ (tested on Node.js v24.14.0)
- **npm** v9+
- **Git**

> **Windows PowerShell note**: If `npm` fails with a script execution policy error (`npm.ps1 cannot be loaded`), run `npm.cmd` instead (for example, `npm.cmd install`, `npm.cmd start`, `npm.cmd test`).

## Installation & Local Setup

1. Navigate into the project directory:
   ```bash
   cd shipcheck
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
   *(On Windows PowerShell with restricted execution policy, use `npm.cmd install`.)*

3. *(Optional)* Pre-seed the local SQLite database manually:
   ```bash
   npm run seed
   ```
   Note: Starting the server also automatically creates `data/shipcheck.db`, creates the `submissions` table, and seeds the 5 demo records if the database is empty.

## Starting the Server

Start the Express server on port `3000` (or set `PORT` in your environment):

```bash
npm start
```

You should see:

```text
ShipCheck server listening at http://localhost:3000
SQLite database: .../shipcheck/data/shipcheck.db
```

Open in your browser:
- **Sign In**: `http://localhost:3000/login.html` (visiting `/` or `/reviewer.html` while signed out redirects here automatically)
- **Developer Screen**: `http://localhost:3000/` (accessible only to `Developer` accounts)
- **Reviewer Screen**: `http://localhost:3000/reviewer.html` or `http://localhost:3000/reviewer` (accessible only to `Reviewer` accounts)

## Demo Login Credentials (Local Testing Only)

When the `users` table is empty, startup (or `npm run seed`) creates two local demo accounts with `bcrypt`-hashed passwords:

| Role | Name | Email | Password |
|---|---|---|---|
| **Developer** | Pranav Mahadik | `dev@shipcheck.local` | `Developer@123` |
| **Reviewer** | Prathmesh Gosavi | `reviewer@shipcheck.local` | `Reviewer@123` |

> **Note**: These credentials are for local testing only. Set a strong `SESSION_SECRET` environment variable before deploying outside local development.

## Using the Application

### Sign In & Role Separation

1. Open `http://localhost:3000/` (you will be redirected to `/login.html` if not signed in).
2. Sign in with either the **Developer** or **Reviewer** demo credentials above.
3. ShipCheck automatically routes you to the workspace matching your role (`/` for Developers, `/reviewer.html` for Reviewers). The header displays your name, role badge, and a **Log out** button—there is no unrestricted role toggle.
4. Attempting to visit the other role's page or call restricted API endpoints (such as a Developer calling `PATCH /api/submissions/:id/review`) is blocked by server-side middleware (`403 Forbidden` on API calls).

### Developer Screen

1. Enter a **Project Title** (3–100 characters).
2. Enter an HTTPS **GitHub Repository URL** (e.g., `https://github.com/owner/repository`). Non-GitHub domains, HTTP URLs, malformed URLs, or missing repository segments are rejected on both frontend and backend.
3. Enter a **Short Summary** (10–500 characters).
4. Click **Submit Deliverable**.
   - The submit button disables while the request is in flight to prevent duplicate submissions.
   - On success, the submission is saved with status `Pending`, a confirmation banner appears, the form resets, and the list below refreshes immediately.
5. Inspect the **Submitted Deliverables** list below the form to track status badges (`Pending`, `Approved`, `Changes Requested`) and read reviewer feedback when available.

### Reviewer Screen

1. Sign in as a **Reviewer** (which routes directly to `/reviewer.html`).
2. Use the filter buttons (**All**, **Pending**, **Approved**, **Changes Requested**) to focus on specific deliverables.
3. Each row displays the submission ID (`#id`), title, status badge, clickable GitHub repository link, timestamps, summary, and current reviewer feedback (if any).

#### Review Outcome Workflows

- **Workflow 1: Approve**
  1. Optionally enter a short note in the row's comment box (or leave it empty).
  2. Click **Approve**.
  3. The server sets `status = 'Approved'`, saves optional feedback and `reviewed_at` in SQLite, and immediately updates the UI and filter counts.

- **Workflow 2: Request Changes**
  1. Enter specific feedback in the row's comment box explaining what needs to be updated.
  2. Click **Request Changes**.
  3. If the comment box is empty or whitespace-only, both frontend and backend reject the request (`Feedback is required when requesting changes.`).
  4. With valid feedback, the server sets `status = 'Changes Requested'`, saves the feedback and `reviewed_at` in SQLite, and displays the feedback immediately on both Reviewer and Developer screens.

## REST API Documentation

ShipCheck preserves the three primary submission REST endpoints under `/api` (protected by session authentication and role-checking middleware), alongside three session authentication endpoints under `/api/auth`:

### Authentication Endpoints

- `POST /api/auth/login` — Verifies `email` and `password` against `bcrypt` hashes in `users`, creates an Express session cookie (`shipcheck.sid`), and returns `{ "user": { "id", "name", "email", "role" } }` (`401` on invalid credentials).
- `POST /api/auth/logout` — Destroys the active session and clears the session cookie (`200 OK`).
- `GET /api/auth/me` — Returns the currently authenticated session user (`200 OK`) or `401 Unauthorized` if not signed in.

### 1. `POST /api/submissions` *(Developer role required)*

Creates a new deliverable submission with initial status `Pending`.

- **Request Body** (`application/json`):
  ```json
  {
    "title": "CampusSphere",
    "githubUrl": "https://github.com/example/CampusSphere",
    "summary": "Campus ride-sharing application with scheduled route matching."
  }
  ```
- **Success Response (`201 Created`)**:
  ```json
  {
    "id": 6,
    "title": "CampusSphere",
    "githubUrl": "https://github.com/example/CampusSphere",
    "summary": "Campus ride-sharing application with scheduled route matching.",
    "status": "Pending",
    "feedback": null,
    "createdAt": "2026-12-05T12:20:00.000Z",
    "reviewedAt": null
  }
  ```
- **Validation Error (`400 Bad Request`)**:
  ```json
  {
    "error": "URL must point to a GitHub repository on github.com."
  }
  ```

### 2. `GET /api/submissions` *(Authenticated Developer or Reviewer)*

Returns all submissions sorted newest first (`ORDER BY created_at DESC, id DESC`).

- **Success Response (`200 OK`)**: JSON array of submission objects.
- **Auth Error (`401 Unauthorized`)**: Returned when no active session exists.

### 3. `PATCH /api/submissions/:id/review` *(Reviewer role required)*

Updates a submission's review status (`Approved` or `Changes Requested`) and optional/required feedback.

- **Approve Request Body**:
  ```json
  {
    "status": "Approved",
    "feedback": ""
  }
  ```
- **Request Changes Request Body**:
  ```json
  {
    "status": "Changes Requested",
    "feedback": "Please update the README and add screenshots."
  }
  ```
- **Success Response (`200 OK`)**: Updated submission JSON object.
- **Error Responses**:
  - `400 Bad Request`: Invalid ID, invalid status, or missing feedback for `Changes Requested`.
  - `401 Unauthorized`: Not signed in.
  - `403 Forbidden`: Authenticated user does not have the `Reviewer` role.
  - `404 Not Found`: Submission ID does not exist (`{ "error": "Submission not found." }`).

### Sample `curl` Requests

```bash
# 1. Sign in as Developer and store session cookie
curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"dev@shipcheck.local","password":"Developer@123"}'

# 2. List all submissions
curl -b cookies.txt http://localhost:3000/api/submissions

# 3. Create a submission (Developer role)
curl -b cookies.txt -X POST http://localhost:3000/api/submissions \
  -H "Content-Type: application/json" \
  -d '{"title":"API Gateway Monitor","githubUrl":"https://github.com/shipcheck-demo/api-gateway-monitor","summary":"Tracks upstream latency percentiles and exposes Prometheus metrics."}'

# 4. Sign in as Reviewer
curl -c reviewer-cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"reviewer@shipcheck.local","password":"Reviewer@123"}'

# 5. Approve submission #1 (Reviewer role)
curl -b reviewer-cookies.txt -X PATCH http://localhost:3000/api/submissions/1/review \
  -H "Content-Type: application/json" \
  -d '{"status":"Approved","feedback":"Looks good to merge."}'

# 6. Request changes on submission #1 (Reviewer role)
curl -b reviewer-cookies.txt -X PATCH http://localhost:3000/api/submissions/1/review \
  -H "Content-Type: application/json" \
  -d '{"status":"Changes Requested","feedback":"Please update the README and add screenshots."}'

# 7. Log out
curl -b reviewer-cookies.txt -X POST http://localhost:3000/api/auth/logout
```

## SQLite Persistence & Demo Data

- The SQLite database is stored locally at `data/shipcheck.db` (configured via `DB_PATH` or `SHIPCHECK_DB_PATH` if you need a custom path).
- On startup, `server/database.js` creates both the `submissions` and `users` tables automatically if they do not already exist, preserving any existing records.
- All queries use parameterized prepared statements (`?` placeholders) via `better-sqlite3` to prevent SQL injection.
- On initial empty startup (or when running `npm run seed`), `scripts/seed.js` inserts 5 demo submissions inside a transaction **only if the table is empty**:
  1. **CampusSphere** (`Pending`)
  2. **CI Build Predictor** (`Changes Requested`)
  3. **FitGyan** (`Approved`)
  4. **Expense Tracker** (`Changes Requested`)
  5. **Student Library Portal** (`Approved`)
- Restarting the server preserves all submitted and reviewed records without overwriting existing data.

## Running Tests

Run the automated API, validation, and server-restart persistence test suite:

```bash
npm test
```

*(On Windows PowerShell with restricted execution policy, run `npm.cmd test`.)*

See [TEST_LOG.md](./TEST_LOG.md) for the complete test matrix and bug report.

## Publishing to GitHub

1. Create an empty repository on GitHub (e.g., `shipcheck`). Do not initialize it with a README or license on GitHub if pushing from local.
2. Verify `.gitignore` excludes `node_modules/` and `data/*.db*`.
3. Stage and commit the project files:
   ```bash
   git add .
   git commit -m "Initial ShipCheck GitHub deliverable review tracker"
   ```
4. Add your GitHub remote and push:
   ```bash
   git branch -M main
   git remote add origin https://github.com/<your-username>/shipcheck.git
   git push -u origin main
   ```

## Hosting on Render

ShipCheck is preconfigured for [Render](https://render.com) with `DB_PATH`, `PORT`, `trust proxy`, `secure: 'auto'` session cookies, and a [render.yaml](./render.yaml) Blueprint.

### Option A: Deploy with Blueprint (`render.yaml`)

1. Push your repository to GitHub (make sure `node_modules/` and `*.db` files are ignored by `.gitignore`).
2. In the Render Dashboard, click **New +** -> **Blueprint** and connect your GitHub repository.
3. Render reads `render.yaml`, installs dependencies (`npm install`), generates `SESSION_SECRET`, and starts the app (`npm start`).

### Option B: Manual Render Web Service Setup

1. In the Render Dashboard, click **New +** -> **Web Service** and select your GitHub repository.
2. Configure the service:
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
3. Add Environment Variables:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = *(a long random secret string)*
   - `DB_PATH` = `./data/shipcheck.db` *(or `/var/data/shipcheck.db` if using a Render Persistent Disk mounted at `/var/data`)*
4. Click **Create Web Service**. Render automatically injects `PORT` and exposes your app over HTTPS.

> **Persistence Note on Render**: On Render's free Web Service tier, the local filesystem resets on redeploys/spins down, so SQLite re-seeds demo data on fresh boots. For permanent production SQLite persistence on Render, attach a **Persistent Disk** (Starter+ plan) mounted at `/var/data` and set `DB_PATH=/var/data/shipcheck.db`.
