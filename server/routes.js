const express = require('express');
const { requireAuth, requireRole } = require('./auth');
const {
  validateSubmissionInput,
  validateSubmissionId,
  validateReviewInput
} = require('./validation');

/**
 * Builds the Express router containing the three primary REST endpoints:
 * - POST /api/submissions (Developer only)
 * - GET /api/submissions (Authenticated Developer or Reviewer)
 * - PATCH /api/submissions/:id/review (Reviewer only)
 *
 * @param {ReturnType<import('./database').createDatabase>} store
 */
function createApiRouter(store) {
  const router = express.Router();

  // POST /api/submissions
  router.post('/submissions', requireAuth, requireRole('Developer'), (req, res, next) => {
    try {
      const validation = validateSubmissionInput(req.body);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      const created = store.createSubmission(validation.data);
      return res.status(201).json(created);
    } catch (err) {
      return next(err);
    }
  });

  // GET /api/submissions
  router.get('/submissions', requireAuth, (req, res, next) => {
    try {
      const submissions = store.getAllSubmissions();
      return res.status(200).json(submissions);
    } catch (err) {
      return next(err);
    }
  });

  // PATCH /api/submissions/:id/review
  router.patch('/submissions/:id/review', requireAuth, requireRole('Reviewer'), (req, res, next) => {
    try {
      const idCheck = validateSubmissionId(req.params.id);
      if (!idCheck.valid) {
        return res.status(400).json({ error: idCheck.error });
      }

      const reviewCheck = validateReviewInput(req.body);
      if (!reviewCheck.valid) {
        return res.status(400).json({ error: reviewCheck.error });
      }

      const updated = store.reviewSubmission(idCheck.id, reviewCheck.data);
      if (!updated) {
        return res.status(404).json({ error: 'Submission not found.' });
      }

      return res.status(200).json(updated);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = {
  createApiRouter
};
