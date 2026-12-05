const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'shipcheck.db');

/**
 * Maps a raw SQLite row to the API JSON representation.
 *
 * @param {object | undefined} row
 * @returns {object | null}
 */
function mapSubmissionRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    githubUrl: row.github_url,
    summary: row.summary,
    status: row.status,
    feedback: row.feedback ?? null,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at ?? null
  };
}

/**
 * Opens the SQLite database, ensures the directory and table exist,
 * and returns the database connection along with parameterized query helpers.
 *
 * @param {string} [dbPath]
 */
function createDatabase(dbPath) {
  const resolvedPath = dbPath || process.env.SHIPCHECK_DB_PATH || DEFAULT_DB_PATH;
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(resolvedPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      github_url TEXT NOT NULL,
      summary TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      feedback TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      reviewed_at TEXT DEFAULT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('Developer', 'Reviewer'))
    );
  `);

  const selectAllStmt = db.prepare(`
    SELECT id, title, github_url, summary, status, feedback, created_at, reviewed_at
    FROM submissions
    ORDER BY created_at DESC, id DESC
  `);

  const selectByIdStmt = db.prepare(`
    SELECT id, title, github_url, summary, status, feedback, created_at, reviewed_at
    FROM submissions
    WHERE id = ?
  `);

  const insertStmt = db.prepare(`
    INSERT INTO submissions (title, github_url, summary, status, feedback, created_at, reviewed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const updateReviewStmt = db.prepare(`
    UPDATE submissions
    SET status = ?, feedback = ?, reviewed_at = ?
    WHERE id = ?
  `);

  const countStmt = db.prepare('SELECT COUNT(*) AS total FROM submissions');

  const selectUserByEmailStmt = db.prepare(`
    SELECT id, name, email, password_hash, role
    FROM users
    WHERE LOWER(email) = LOWER(?)
  `);

  const selectUserByIdStmt = db.prepare(`
    SELECT id, name, email, role
    FROM users
    WHERE id = ?
  `);

  const insertUserStmt = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, ?)
  `);

  const countUsersStmt = db.prepare('SELECT COUNT(*) AS total FROM users');

  function getAllSubmissions() {
    return selectAllStmt.all().map(mapSubmissionRow);
  }

  function getSubmissionById(id) {
    return mapSubmissionRow(selectByIdStmt.get(id));
  }

  function createSubmission({ title, githubUrl, summary }) {
    const createdAt = new Date().toISOString();
    const info = insertStmt.run(title, githubUrl, summary, 'Pending', null, createdAt, null);
    return getSubmissionById(Number(info.lastInsertRowid));
  }

  function reviewSubmission(id, { status, feedback }) {
    const existing = selectByIdStmt.get(id);
    if (!existing) {
      return null;
    }

    const reviewedAt = new Date().toISOString();
    updateReviewStmt.run(status, feedback, reviewedAt, id);
    return getSubmissionById(id);
  }

  function countSubmissions() {
    const row = countStmt.get();
    return row ? row.total : 0;
  }

  const seedTransaction = db.transaction((records) => {
    const currentCount = countSubmissions();
    if (currentCount > 0) {
      return { seeded: false, inserted: 0, total: currentCount };
    }

    for (const record of records) {
      insertStmt.run(
        record.title,
        record.githubUrl,
        record.summary,
        record.status || 'Pending',
        record.feedback ?? null,
        record.createdAt,
        record.reviewedAt ?? null
      );
    }

    return { seeded: true, inserted: records.length, total: records.length };
  });

  function seedIfEmpty(records) {
    return seedTransaction(records);
  }

  function findUserByEmail(email) {
    if (typeof email !== 'string') return null;
    return selectUserByEmailStmt.get(email.trim()) || null;
  }

  function findUserById(id) {
    return selectUserByIdStmt.get(id) || null;
  }

  function countUsers() {
    const row = countUsersStmt.get();
    return row ? row.total : 0;
  }

  const seedUsersTransaction = db.transaction((users) => {
    const currentCount = countUsers();
    if (currentCount > 0) {
      return { seeded: false, inserted: 0, total: currentCount };
    }

    for (const user of users) {
      insertUserStmt.run(user.name, user.email, user.passwordHash, user.role);
    }

    return { seeded: true, inserted: users.length, total: users.length };
  });

  function seedUsersIfEmpty(users) {
    return seedUsersTransaction(users);
  }

  return {
    db,
    dbPath: resolvedPath,
    getAllSubmissions,
    getSubmissionById,
    createSubmission,
    reviewSubmission,
    countSubmissions,
    seedIfEmpty,
    findUserByEmail,
    findUserById,
    countUsers,
    seedUsersIfEmpty,
    close: () => db.close()
  };
}

module.exports = {
  createDatabase,
  DEFAULT_DB_PATH
};
