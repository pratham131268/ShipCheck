const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const Database = require('better-sqlite3');
const { createApp } = require('../server');

function requestHttp(baseUrl, method, urlPath, body, cookie = '') {
  return new Promise((resolve, reject) => {
    const target = new URL(urlPath, baseUrl);
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const headers = {};

    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (cookie) {
      headers['Cookie'] = cookie;
    }

    const req = http.request(
      target,
      {
        method,
        headers
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let parsed = null;
          const contentType = res.headers['content-type'] || '';
          if (contentType.includes('application/json') && raw) {
            try {
              parsed = JSON.parse(raw);
            } catch {
              parsed = raw;
            }
          } else {
            parsed = raw;
          }

          const setCookies = res.headers['set-cookie'];
          const nextCookie = Array.isArray(setCookies) && setCookies.length > 0
            ? setCookies.map((c) => c.split(';')[0]).join('; ')
            : cookie;

          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed,
            cookie: nextCookie
          });
        });
      }
    );

    req.on('error', reject);
    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

function startServer(dbPath, seed) {
  return new Promise((resolve) => {
    const { app, store } = createApp({ dbPath, seed });
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        store,
        close: () =>
          new Promise((resClose) => {
            server.close(() => {
              store.close();
              resClose();
            });
          })
      });
    });
  });
}

describe('ShipCheck Auth, RBAC, REST API & SQLite Persistence', () => {
  let tempDir;
  let dbPath;
  let instance;
  let devCookie = '';
  let reviewerCookie = '';
  let createdId;
  let secondCreatedId;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shipcheck-auth-test-'));
    dbPath = path.join(tempDir, 'test-shipcheck.db');
    instance = await startServer(dbPath, true);
  });

  after(async () => {
    if (instance) {
      await instance.close();
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated access to protected APIs and pages', async () => {
    const listRes = await requestHttp(instance.baseUrl, 'GET', '/api/submissions');
    assert.equal(listRes.status, 401);

    const createRes = await requestHttp(instance.baseUrl, 'POST', '/api/submissions', {
      title: 'Unauth Project',
      githubUrl: 'https://github.com/shipcheck-test/unauth',
      summary: 'Should not be allowed without login.'
    });
    assert.equal(createRes.status, 401);

    const reviewRes = await requestHttp(instance.baseUrl, 'PATCH', '/api/submissions/1/review', {
      status: 'Approved',
      feedback: ''
    });
    assert.equal(reviewRes.status, 401);

    const pageRes = await requestHttp(instance.baseUrl, 'GET', '/');
    assert.equal(pageRes.status, 302);
    assert.equal(pageRes.headers.location, '/login.html');

    const reviewerPageRes = await requestHttp(instance.baseUrl, 'GET', '/reviewer.html');
    assert.equal(reviewerPageRes.status, 302);
    assert.equal(reviewerPageRes.headers.location, '/login.html');
  });

  it('rejects invalid login credentials and missing fields', async () => {
    const missingRes = await requestHttp(instance.baseUrl, 'POST', '/api/auth/login', {
      email: '',
      password: ''
    });
    assert.equal(missingRes.status, 400);

    const wrongPassRes = await requestHttp(instance.baseUrl, 'POST', '/api/auth/login', {
      email: 'dev@shipcheck.local',
      password: 'WrongPassword!'
    });
    assert.equal(wrongPassRes.status, 401);
    assert.equal(wrongPassRes.body.error, 'Invalid email or password.');

    const unknownUserRes = await requestHttp(instance.baseUrl, 'POST', '/api/auth/login', {
      email: 'nobody@shipcheck.local',
      password: 'Developer@123'
    });
    assert.equal(unknownUserRes.status, 401);
  });

  it('logs in as Developer, views seeded submissions, and enforces role restriction against reviewer actions', async () => {
    const loginRes = await requestHttp(instance.baseUrl, 'POST', '/api/auth/login', {
      email: 'dev@shipcheck.local',
      password: 'Developer@123'
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.role, 'Developer');
    assert.equal(loginRes.body.user.email, 'dev@shipcheck.local');
    assert.equal(loginRes.body.user.password_hash, undefined);
    devCookie = loginRes.cookie;
    assert.ok(devCookie.includes('shipcheck.sid='));

    const meRes = await requestHttp(instance.baseUrl, 'GET', '/api/auth/me', undefined, devCookie);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.role, 'Developer');

    // Developer can open / but is redirected away from /reviewer.html
    const devPage = await requestHttp(instance.baseUrl, 'GET', '/', undefined, devCookie);
    assert.equal(devPage.status, 200);

    const blockedReviewerPage = await requestHttp(
      instance.baseUrl,
      'GET',
      '/reviewer.html',
      undefined,
      devCookie
    );
    assert.equal(blockedReviewerPage.status, 302);
    assert.equal(blockedReviewerPage.headers.location, '/');

    // Developer cannot call review PATCH endpoint directly (403 Forbidden)
    const forbiddenReview = await requestHttp(
      instance.baseUrl,
      'PATCH',
      '/api/submissions/1/review',
      { status: 'Approved', feedback: '' },
      devCookie
    );
    assert.equal(forbiddenReview.status, 403);

    // Developer can list the 5 seeded demo submissions
    const listRes = await requestHttp(instance.baseUrl, 'GET', '/api/submissions', undefined, devCookie);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.length, 5);
  });

  it('1-4. allows Developer to create valid submissions and rejects invalid inputs', async () => {
    const res = await requestHttp(
      instance.baseUrl,
      'POST',
      '/api/submissions',
      {
        title: 'DeployGuard CLI',
        githubUrl: 'https://github.com/shipcheck-test/deployguard-cli',
        summary: 'Pre-deployment verification tool that checks environment variables and database migrations.'
      },
      devCookie
    );
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'Pending');
    createdId = res.body.id;

    const res2 = await requestHttp(
      instance.baseUrl,
      'POST',
      '/api/submissions',
      {
        title: 'MetricStream Agent',
        githubUrl: 'https://github.com/shipcheck-test/metricstream-agent',
        summary: 'Lightweight process telemetry collector that batches metrics to SQLite.'
      },
      devCookie
    );
    assert.equal(res2.status, 201);
    secondCreatedId = res2.body.id;

    // Invalid GitHub URL
    const badUrl = await requestHttp(
      instance.baseUrl,
      'POST',
      '/api/submissions',
      {
        title: 'Bad URL Project',
        githubUrl: 'https://gitlab.com/org/repo',
        summary: 'Valid summary description for testing.'
      },
      devCookie
    );
    assert.equal(badUrl.status, 400);

    // Invalid empty title
    const badTitle = await requestHttp(
      instance.baseUrl,
      'POST',
      '/api/submissions',
      {
        title: '  ',
        githubUrl: 'https://github.com/shipcheck-test/valid-repo',
        summary: 'Valid summary description for testing.'
      },
      devCookie
    );
    assert.equal(badTitle.status, 400);

    // Invalid empty summary
    const badSummary = await requestHttp(
      instance.baseUrl,
      'POST',
      '/api/submissions',
      {
        title: 'Valid Project',
        githubUrl: 'https://github.com/shipcheck-test/valid-repo',
        summary: 'short'
      },
      devCookie
    );
    assert.equal(badSummary.status, 400);
  });

  it('logs out Developer and invalidates session cookie', async () => {
    const logoutRes = await requestHttp(instance.baseUrl, 'POST', '/api/auth/logout', undefined, devCookie);
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await requestHttp(instance.baseUrl, 'GET', '/api/auth/me', undefined, devCookie);
    assert.equal(afterLogoutMe.status, 401);

    const afterLogoutList = await requestHttp(
      instance.baseUrl,
      'GET',
      '/api/submissions',
      undefined,
      devCookie
    );
    assert.equal(afterLogoutList.status, 401);
  });

  it('5-9. logs in as Reviewer, enforces Reviewer permissions, approves and requests changes', async () => {
    const loginRes = await requestHttp(instance.baseUrl, 'POST', '/api/auth/login', {
      email: 'reviewer@shipcheck.local',
      password: 'Reviewer@123'
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.role, 'Reviewer');
    reviewerCookie = loginRes.cookie;

    const reviewerPage = await requestHttp(
      instance.baseUrl,
      'GET',
      '/reviewer.html',
      undefined,
      reviewerCookie
    );
    assert.equal(reviewerPage.status, 200);

    const redirectedDevPage = await requestHttp(instance.baseUrl, 'GET', '/', undefined, reviewerCookie);
    assert.equal(redirectedDevPage.status, 302);
    assert.equal(redirectedDevPage.headers.location, '/reviewer.html');

    // Approve submission without feedback
    const approveRes = await requestHttp(
      instance.baseUrl,
      'PATCH',
      `/api/submissions/${createdId}/review`,
      { status: 'Approved', feedback: '' },
      reviewerCookie
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.status, 'Approved');

    // Reject Changes Requested without feedback
    const missingFeedbackRes = await requestHttp(
      instance.baseUrl,
      'PATCH',
      `/api/submissions/${secondCreatedId}/review`,
      { status: 'Changes Requested', feedback: '   ' },
      reviewerCookie
    );
    assert.equal(missingFeedbackRes.status, 400);
    assert.equal(missingFeedbackRes.body.error, 'Feedback is required when requesting changes.');

    // Request changes with valid feedback
    const changesRes = await requestHttp(
      instance.baseUrl,
      'PATCH',
      `/api/submissions/${secondCreatedId}/review`,
      {
        status: 'Changes Requested',
        feedback: 'Please add retry backoff tests and document the retention flag.'
      },
      reviewerCookie
    );
    assert.equal(changesRes.status, 200);
    assert.equal(changesRes.body.status, 'Changes Requested');

    // Nonexistent & invalid IDs
    const notFoundRes = await requestHttp(
      instance.baseUrl,
      'PATCH',
      '/api/submissions/999999/review',
      { status: 'Approved', feedback: '' },
      reviewerCookie
    );
    assert.equal(notFoundRes.status, 404);

    const badIdRes = await requestHttp(
      instance.baseUrl,
      'PATCH',
      '/api/submissions/abc/review',
      { status: 'Approved', feedback: '' },
      reviewerCookie
    );
    assert.equal(badIdRes.status, 400);

    // List reflects updated status and feedback sorted newest first
    const listRes = await requestHttp(
      instance.baseUrl,
      'GET',
      '/api/submissions',
      undefined,
      reviewerCookie
    );
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.length, 7);
    assert.equal(listRes.body[0].id, secondCreatedId);
    assert.equal(listRes.body[0].status, 'Changes Requested');
  });

  it('10. persists users (with bcrypt hashes) and submissions across server restarts', async () => {
    await instance.close();
    instance = await startServer(dbPath, true);

    const loginRes = await requestHttp(instance.baseUrl, 'POST', '/api/auth/login', {
      email: 'dev@shipcheck.local',
      password: 'Developer@123'
    });
    assert.equal(loginRes.status, 200);
    const freshCookie = loginRes.cookie;

    const listRes = await requestHttp(instance.baseUrl, 'GET', '/api/submissions', undefined, freshCookie);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.length, 7);

    const persisted = listRes.body.find((s) => s.id === secondCreatedId);
    assert.ok(persisted);
    assert.equal(persisted.status, 'Changes Requested');
    assert.equal(
      persisted.feedback,
      'Please add retry backoff tests and document the retention flag.'
    );
  });

  it('preserves pre-existing submission records when upgrading a DB without a users table', async () => {
    const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shipcheck-legacy-'));
    const legacyDbPath = path.join(legacyDir, 'legacy.db');

    const legacyDb = new Database(legacyDbPath);
    legacyDb.exec(`
      CREATE TABLE submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        github_url TEXT NOT NULL,
        summary TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending',
        feedback TEXT DEFAULT NULL,
        created_at TEXT NOT NULL,
        reviewed_at TEXT DEFAULT NULL
      );
      INSERT INTO submissions (title, github_url, summary, status, feedback, created_at, reviewed_at)
      VALUES ('Legacy Repo', 'https://github.com/shipcheck-demo/legacy-repo', 'Existing record created prior to auth upgrade.', 'Pending', NULL, '2026-12-01T08:00:00.000Z', NULL);
    `);
    legacyDb.close();

    const upgraded = await startServer(legacyDbPath, true);
    try {
      const loginRes = await requestHttp(upgraded.baseUrl, 'POST', '/api/auth/login', {
        email: 'dev@shipcheck.local',
        password: 'Developer@123'
      });
      assert.equal(loginRes.status, 200);

      const listRes = await requestHttp(
        upgraded.baseUrl,
        'GET',
        '/api/submissions',
        undefined,
        loginRes.cookie
      );
      assert.equal(listRes.status, 200);
      assert.equal(listRes.body.length, 1);
      assert.equal(listRes.body[0].title, 'Legacy Repo');
    } finally {
      await upgraded.close();
      fs.rmSync(legacyDir, { recursive: true, force: true });
    }
  });
});
