# ShipCheck Test Log

**Test Environment**:
- OS: Windows
- Node.js: `v24.14.0`
- Automated Test Suite: `node --test tests/api.test.js` (`npm test` / `npm.cmd test`)
- Live Server Verification: `node server.js` on `http://localhost:3000` with `data/shipcheck.db`

---

## Automated & Live Verification Results

| # | Test Case | Input / Action | Expected Result | Actual Result | Status |
|---|-----------|----------------|-----------------|---------------|--------|
| A1 | Unauthenticated request blocking | Request `GET /api/submissions`, `POST /api/submissions`, `PATCH /api/submissions/1/review`, `GET /`, `GET /reviewer.html` without session cookie | HTTP `401` on `/api/*`; HTTP `302` redirect to `/login.html` on page routes | All 3 `/api/*` routes returned `401`; `/` and `/reviewer.html` redirected (`302`) to `/login.html` | **PASS** |
| A2 | Invalid login rejection | `POST /api/auth/login` with empty fields, wrong password (`WrongPassword!`), or unknown email | HTTP `400` for empty fields; HTTP `401` (`"Invalid email or password."`) for bad credentials | Returned `400` for missing fields and `401` for wrong password and unknown email | **PASS** |
| A3 | Developer login & role restriction | Sign in as `dev@shipcheck.local`; access `/`, `/reviewer.html`, `GET /api/submissions`, and `PATCH /api/submissions/1/review` | `200` on `/api/auth/login`, `/`, and `GET /api/submissions`; `302` redirect to `/` on `/reviewer.html`; `403 Forbidden` on `PATCH /api/submissions/1/review` | Login returned `200` with `role: "Developer"` and session cookie; `/reviewer.html` redirected to `/`; `PATCH /review` returned `403` | **PASS** |
| A4 | Logout session invalidation | `POST /api/auth/logout` with active Developer session cookie, then call `GET /api/auth/me` and `GET /api/submissions` | `200` on logout; `401` on subsequent requests using old cookie | Logout returned `200`; subsequent `/api/auth/me` and `/api/submissions` returned `401` | **PASS** |
| A5 | Reviewer login & workspace isolation | Sign in as `reviewer@shipcheck.local`; access `/reviewer.html` and `/` | `200` on `/reviewer.html`; `302` redirect to `/reviewer.html` when visiting `/` | Login returned `200` with `role: "Reviewer"`; `/reviewer.html` returned `200` (without mode toggle); `/` redirected (`302`) to `/reviewer.html` | **PASS** |
| A6 | Existing DB upgrade preservation | Open a legacy SQLite DB containing only `submissions` rows (no `users` table) via `createApp` | Creates `users` table and seeds demo accounts without modifying or overwriting existing `submissions` rows | `users` table created and seeded; existing `'Legacy Repo'` submission returned intact via `GET /api/submissions` | **PASS** |
| 0 | Initial Demo Seeding | Start app / run `node scripts/seed.js` on empty SQLite DB; run seed a second time | Inserts 2 demo users (`bcrypt` hashes) and 5 demo submissions (1 Pending, 2 Approved, 2 Changes Requested); skips existing rows | Seeded 2 demo users onto existing `data/shipcheck.db` and skipped overwriting existing submission records | **PASS** |
| 1 | Create a valid submission | `POST /api/submissions` with title `"DeployGuard CLI"`, valid HTTPS GitHub URL, 88-char summary | HTTP `201`, assigns `Pending` status, `feedback: null`, ISO `createdAt` timestamp | Returned HTTP `201` with `id`, `status: "Pending"`, `feedback: null`, and `createdAt` | **PASS** |
| 2 | Reject an invalid GitHub URL | `POST /api/submissions` with `https://gitlab.com/org/repo`, `http://github.com/org/repo`, `not-a-valid-url`, `https://github.com/only-owner`, `https://github.com.evil.example/org/repo`, `https://github.com/org/repo/issues` | HTTP `400` JSON `{ "error": "..." }` for every invalid URL | All 6 invalid URL variants returned HTTP `400` with descriptive JSON error message | **PASS** |
| 3 | Reject an empty or invalid title | `POST /api/submissions` with `""`, `"   "`, `"AB"`, and 101-char string | HTTP `400` JSON `{ "error": "..." }` | All 4 invalid title cases returned HTTP `400` with JSON error message | **PASS** |
| 4 | Reject an empty or invalid summary | `POST /api/submissions` with `""`, `"   "`, `"Too short"`, and 501-char string | HTTP `400` JSON `{ "error": "..." }` | All 4 invalid summary cases returned HTTP `400` with JSON error message | **PASS** |
| 5 | Approve a submission | `PATCH /api/submissions/:id/review` with `{ "status": "Approved", "feedback": "" }` | HTTP `200`, updates `status` to `"Approved"`, sets `reviewedAt`, allows empty feedback | Returned HTTP `200` with `status: "Approved"`, `feedback: null`, and ISO `reviewedAt` | **PASS** |
| 6 | Request changes with valid feedback | `PATCH /api/submissions/:id/review` with `{ "status": "Changes Requested", "feedback": "Please add retry backoff tests and document the retention flag." }` | HTTP `200`, updates `status` to `"Changes Requested"`, persists feedback and `reviewedAt` | Returned HTTP `200` with `status: "Changes Requested"`, exact feedback text, and `reviewedAt` | **PASS** |
| 7 | Reject Changes Requested without feedback | `PATCH /api/submissions/:id/review` with `status: "Changes Requested"` and `feedback` as `""`, `"   \t\n "`, `undefined`, and `null` | HTTP `400` with `{ "error": "Feedback is required when requesting changes." }` | All 4 cases returned HTTP `400` with exact error `"Feedback is required when requesting changes."` | **PASS** |
| 8 | Reject review of nonexistent or invalid submission ID | `PATCH /api/submissions/999999/review` and `PATCH /api/submissions/not-an-id/review` | HTTP `404` for nonexistent ID; HTTP `400` for non-numeric ID | Returned HTTP `404` (`"Submission not found."`) and HTTP `400` (`"Invalid submission ID. Expected a positive integer."`) | **PASS** |
| 9 | Verify status and feedback appear in submission list | `GET /api/submissions` after creating and reviewing records | HTTP `200` array sorted newest first containing updated statuses and feedback | Returned HTTP `200` array with newest record at index 0, updated `"Approved"` and `"Changes Requested"` statuses, and feedback intact | **PASS** |
| 10 | Restart server and verify persistence | Close Express server and SQLite connection, start a fresh `createApp` instance against the same DB file, call `GET /api/submissions` | All created and reviewed records remain saved; demo seeding does not overwrite existing rows | Returned all 7 submissions (5 seeded + 2 test-created) with updated statuses and feedback preserved | **PASS** |

---

## Live HTTP Server Smoke Test Output

Executed against `node server.js` listening on port `3099`:

- `GET /login.html`: served `200 OK` containing `Sign In`
- `GET /api/submissions` (unauthenticated): returned `401 Unauthorized`
- `POST /api/auth/login` (`dev@shipcheck.local`): returned `200 OK` with session cookie
- `PATCH /api/submissions/1/review` (as `Developer`): returned `403 Forbidden`
- `POST /api/auth/logout`: returned `200 OK`
- `POST /api/auth/login` (`reviewer@shipcheck.local`): returned `200 OK` with session cookie
- `GET /reviewer.html` (as `Reviewer`): served `200 OK` with unrestricted `mode-switch` toggle removed

*(Note: Automated browser interaction via Chrome DevTools MCP could not run in this environment because local Chrome remote debugging was not enabled; frontend JS files passed `node -c` syntax verification and full HTML/API/session flows were verified via automated tests and live HTTP requests.)*

---

## Real Bug Discovered and Fixed During Development

### 1. Native `better-sqlite3` Installation Hang on Node.js v24

- **What the bug was**: Running `npm install` with the initial dependency `"better-sqlite3": "^11.0.0"` stalled indefinitely during installation after emitting `prebuild-install` warnings.
- **Why it occurred**: `better-sqlite3` v11.x did not ship prebuilt native binaries for Node.js v24 (`v24.14.0`) on Windows, causing `prebuild-install` to fail finding a matching release and fall back to `node-gyp` native compilation in an environment without Visual Studio C++ build tools configured.
- **How it was fixed**: Checked the latest published version of `better-sqlite3` (`13.2.0` via `npm view better-sqlite3 version`), which includes Node.js 24 prebuilt binaries, and updated `package.json` to `"better-sqlite3": "^13.2.0"`.
- **How the fix was verified**: Re-ran `npm.cmd install`, which completed cleanly in 14 seconds with `0 vulnerabilities`. Verified SQLite operations via `npm.cmd run seed` (seeded `data/shipcheck.db`) and `npm.cmd test` (all 11 tests passed, including cross-restart persistence).
