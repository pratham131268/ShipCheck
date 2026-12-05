const bcrypt = require('bcrypt');
const { createDatabase } = require('../server/database');

const DEMO_USERS = [
  {
    name: 'Pranav Mahadik',
    email: 'dev@shipcheck.local',
    password: 'Developer@123',
    role: 'Developer'
  },
  {
    name: 'Prathmesh Gosavi',
    email: 'reviewer@shipcheck.local',
    password: 'Reviewer@123',
    role: 'Reviewer'
  }
];

const DEMO_SUBMISSIONS = [
  {
    title: 'CampusSphere',
    githubUrl: 'https://github.com/shipcheck-demo/CampusSphere',
    summary:
      'Campus ride-sharing coordination app with route matching, verified university email sign-in, and scheduled pickup windows.',
    status: 'Pending',
    feedback: null,
    createdAt: '2026-12-05T10:15:00.000Z',
    reviewedAt: null
  },
  {
    title: 'CI Build Predictor',
    githubUrl: 'https://github.com/shipcheck-demo/ci-build-predictor',
    summary:
      'CLI and webhook analyzer that estimates pipeline duration from recent commit diffs and flags flaky test targets before merge.',
    status: 'Changes Requested',
    feedback:
      'Add unit tests for the cache-miss fallback heuristic and document the required CSV input columns in README.md.',
    createdAt: '2026-12-04T16:40:00.000Z',
    reviewedAt: '2026-12-04T18:05:00.000Z'
  },
  {
    title: 'FitGyan',
    githubUrl: 'https://github.com/shipcheck-demo/fitgyan-tracker',
    summary:
      'Lightweight workout progression tracker supporting custom split templates, rest timers, and weekly volume summaries.',
    status: 'Approved',
    feedback:
      'Session timer edge cases and mobile viewport layouts verified cleanly. Ready to tag v1.0.',
    createdAt: '2026-12-03T14:20:00.000Z',
    reviewedAt: '2026-12-03T17:10:00.000Z'
  },
  {
    title: 'Expense Tracker',
    githubUrl: 'https://github.com/shipcheck-demo/expense-tracker-cli',
    summary:
      'Multi-currency ledger with monthly budget thresholds, category tagging, and CSV statement import/export.',
    status: 'Changes Requested',
    feedback:
      'Handle malformed CSV rows gracefully with line-number errors instead of exiting on the first invalid record.',
    createdAt: '2026-12-02T11:05:00.000Z',
    reviewedAt: '2026-12-02T15:30:00.000Z'
  },
  {
    title: 'Student Library Portal',
    githubUrl: 'https://github.com/shipcheck-demo/student-library-portal',
    summary:
      'Catalog search, ISBN availability lookup, reservation hold queue, and automated overdue return notifications.',
    status: 'Approved',
    feedback: null,
    createdAt: '2026-12-01T09:30:00.000Z',
    reviewedAt: '2026-12-01T13:45:00.000Z'
  }
];

function seedDemoData(dbInstance) {
  return dbInstance.seedIfEmpty(DEMO_SUBMISSIONS);
}

function seedDemoUsers(dbInstance) {
  if (dbInstance.countUsers() > 0) {
    return { seeded: false, inserted: 0, total: dbInstance.countUsers() };
  }

  const hashedUsers = DEMO_USERS.map((u) => ({
    name: u.name,
    email: u.email,
    passwordHash: bcrypt.hashSync(u.password, 10),
    role: u.role
  }));

  return dbInstance.seedUsersIfEmpty(hashedUsers);
}

if (require.main === module) {
  const store = createDatabase();
  try {
    const userResult = seedDemoUsers(store);
    if (userResult.seeded) {
      console.log(`Seeded ${userResult.inserted} demo user(s) into ${store.dbPath}.`);
    } else {
      console.log(`Skipped user seeding: database already contains ${userResult.total} user(s).`);
    }

    const subResult = seedDemoData(store);
    if (subResult.seeded) {
      console.log(`Seeded ${subResult.inserted} demo submissions into ${store.dbPath}.`);
    } else {
      console.log(`Skipped submission seeding: database already contains ${subResult.total} submission(s).`);
    }
  } finally {
    store.close();
  }
}

module.exports = {
  DEMO_USERS,
  DEMO_SUBMISSIONS,
  seedDemoData,
  seedDemoUsers
};
