const express = require('express');
const bcrypt = require('bcrypt');

function isApiRequest(req) {
  return req.originalUrl.startsWith('/api');
}

/**
 * Ensures the request has an authenticated session.
 * Returns HTTP 401 JSON for API routes or redirects page requests to /login.html.
 */
function requireAuth(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }

  if (isApiRequest(req)) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  return res.redirect('/login.html');
}

/**
 * Ensures the authenticated user holds one of the allowed roles.
 * Returns HTTP 403 JSON for API routes or redirects page requests to the user's workspace.
 *
 * @param {...('Developer' | 'Reviewer')} allowedRoles
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      if (isApiRequest(req)) {
        return res.status(401).json({ error: 'Authentication required. Please sign in.' });
      }
      return res.redirect('/login.html');
    }

    if (!allowedRoles.includes(req.session.user.role)) {
      if (isApiRequest(req)) {
        return res.status(403).json({
          error: `Forbidden: ${allowedRoles.join(' or ')} role is required for this action.`
        });
      }
      return res.redirect(req.session.user.role === 'Reviewer' ? '/reviewer.html' : '/');
    }

    return next();
  };
}

/**
 * Auth endpoints:
 * - POST /api/auth/login
 * - POST /api/auth/logout
 * - GET /api/auth/me
 *
 * @param {ReturnType<import('./database').createDatabase>} store
 */
function createAuthRouter(store) {
  const router = express.Router();

  router.post('/login', async (req, res, next) => {
    try {
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({ error: 'Request body must be a JSON object.' });
      }

      const rawEmail = body.email;
      const rawPassword = body.password;

      if (typeof rawEmail !== 'string' || rawEmail.trim().length === 0) {
        return res.status(400).json({ error: 'Email address is required.' });
      }

      if (typeof rawPassword !== 'string' || rawPassword.length === 0) {
        return res.status(400).json({ error: 'Password is required.' });
      }

      const userRecord = store.findUserByEmail(rawEmail.trim());
      if (!userRecord) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const passwordMatches = await bcrypt.compare(rawPassword, userRecord.password_hash);
      if (!passwordMatches) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const sessionUser = {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        role: userRecord.role
      };

      req.session.regenerate((regenErr) => {
        if (regenErr) {
          return next(regenErr);
        }

        req.session.user = sessionUser;
        req.session.save((saveErr) => {
          if (saveErr) {
            return next(saveErr);
          }
          return res.status(200).json({ user: sessionUser });
        });
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', (req, res, next) => {
    if (!req.session) {
      return res.status(200).json({ message: 'Logged out.' });
    }

    req.session.destroy((err) => {
      if (err) {
        return next(err);
      }
      res.clearCookie('shipcheck.sid');
      return res.status(200).json({ message: 'Logged out.' });
    });
  });

  router.get('/me', (req, res) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    return res.status(200).json({ user: req.session.user });
  });

  return router;
}

module.exports = {
  requireAuth,
  requireRole,
  createAuthRouter
};
