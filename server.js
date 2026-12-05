const path = require('path');
const express = require('express');
const session = require('express-session');
const { createDatabase } = require('./server/database');
const { createApiRouter } = require('./server/routes');
const { createAuthRouter, requireAuth, requireRole } = require('./server/auth');
const { seedDemoData, seedDemoUsers } = require('./scripts/seed');

const DEFAULT_PORT = Number(process.env.PORT) || 3000;

/**
 * Creates and configures the Express application and SQLite store.
 * Exported so automated tests can mount or start isolated instances.
 *
 * @param {object} [options]
 * @param {string} [options.dbPath]
 * @param {boolean} [options.seed]
 * @param {boolean} [options.seedUsers]
 */
function createApp(options = {}) {
  const store = createDatabase(options.dbPath);

  const shouldSeed = options.seed !== undefined
    ? options.seed
    : process.env.SKIP_SEED !== 'true';

  const shouldSeedUsers = options.seedUsers !== undefined
    ? options.seedUsers
    : shouldSeed;

  if (shouldSeedUsers) {
    seedDemoUsers(store);
  }

  if (shouldSeed) {
    seedDemoData(store);
  }

  const app = express();

  // Trust Render's reverse proxy so secure session cookies work behind HTTPS termination
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '100kb' }));

  // Handle malformed JSON bodies with consistent JSON error responses
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON in request body.' });
    }
    return next(err);
  });

  app.use(
    session({
      name: 'shipcheck.sid',
      secret: process.env.SESSION_SECRET || 'shipcheck-local-session-secret',
      resave: false,
      saveUninitialized: false,
      proxy: true,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: 'auto',
        maxAge: 8 * 60 * 60 * 1000
      }
    })
  );

  app.use('/api/auth', createAuthRouter(store));
  app.use('/api', createApiRouter(store));

  // Return 404 JSON for unknown /api/* routes
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const publicDir = path.join(__dirname, 'public');

  // Protected workspace pages: enforce authentication and role separation
  app.get(['/', '/index.html'], requireAuth, requireRole('Developer'), (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.get(['/reviewer', '/reviewer.html'], requireAuth, requireRole('Reviewer'), (req, res) => {
    res.sendFile(path.join(publicDir, 'reviewer.html'));
  });

  app.get('/login', (req, res) => {
    if (req.session && req.session.user) {
      return res.redirect(req.session.user.role === 'Reviewer' ? '/reviewer.html' : '/');
    }
    return res.sendFile(path.join(publicDir, 'login.html'));
  });

  app.use(express.static(publicDir));

  // Central error handler
  app.use((err, req, res, _next) => {
    console.error('[ShipCheck Server Error]', err);
    if (req.path.startsWith('/api')) {
      return res.status(500).json({ error: 'An internal server error occurred.' });
    }
    return res.status(500).send('Internal Server Error');
  });

  return { app, store };
}

if (require.main === module) {
  const { app, store } = createApp();
  const server = app.listen(DEFAULT_PORT, () => {
    console.log(`ShipCheck server listening at http://localhost:${DEFAULT_PORT}`);
    console.log(`SQLite database: ${store.dbPath}`);
  });

  const shutdown = () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = {
  createApp
};
