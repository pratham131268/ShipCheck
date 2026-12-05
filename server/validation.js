const VALID_REVIEW_STATUSES = new Set(['Approved', 'Changes Requested']);
const GITHUB_OWNER_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const GITHUB_REPO_REGEX = /^[a-zA-Z0-9._-]+$/;

/**
 * Validates and normalizes a GitHub repository HTTPS URL.
 * Rejects non-HTTPS protocols, non-github.com hosts, missing owner/repo, and malformed URLs.
 *
 * @param {unknown} rawUrl
 * @returns {{ valid: true, value: string } | { valid: false, error: string }}
 */
function validateGitHubUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return { valid: false, error: 'GitHub repository URL is required.' };
  }

  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'Invalid URL format. Enter a full HTTPS link like https://github.com/owner/repository.'
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'GitHub repository URL must use HTTPS (https://github.com/owner/repository).'
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'GitHub repository URL must not include embedded credentials.'
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname !== 'github.com' && hostname !== 'www.github.com') {
    return {
      valid: false,
      error: 'URL must point to a GitHub repository on github.com.'
    };
  }

  if (parsed.port) {
    return {
      valid: false,
      error: 'GitHub repository URL must not specify a custom port.'
    };
  }

  if (parsed.search || parsed.hash) {
    return {
      valid: false,
      error: 'GitHub repository URL must point directly to the repository without query strings or fragments.'
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length !== 2) {
    return {
      valid: false,
      error: 'URL must point to a specific GitHub repository (https://github.com/owner/repository).'
    };
  }

  const owner = segments[0];
  const rawRepo = segments[1];
  const repo = rawRepo.endsWith('.git') ? rawRepo.slice(0, -4) : rawRepo;

  if (!GITHUB_OWNER_REGEX.test(owner)) {
    return {
      valid: false,
      error: 'Invalid GitHub owner or organization name in URL.'
    };
  }

  if (!repo || repo === '.' || repo === '..' || !GITHUB_REPO_REGEX.test(repo)) {
    return {
      valid: false,
      error: 'Invalid GitHub repository name in URL.'
    };
  }

  return {
    valid: true,
    value: `https://github.com/${owner}/${repo}`
  };
}

/**
 * Validates payload for POST /api/submissions.
 *
 * @param {unknown} body
 * @returns {{ valid: true, data: { title: string, githubUrl: string, summary: string } } | { valid: false, error: string }}
 */
function validateSubmissionInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const rawTitle = body.title;
  if (typeof rawTitle !== 'string' || rawTitle.trim().length === 0) {
    return { valid: false, error: 'Project title is required.' };
  }

  const title = rawTitle.trim();
  if (title.length < 3) {
    return { valid: false, error: 'Project title must be at least 3 characters long.' };
  }
  if (title.length > 100) {
    return { valid: false, error: 'Project title must not exceed 100 characters.' };
  }

  const urlCheck = validateGitHubUrl(body.githubUrl);
  if (!urlCheck.valid) {
    return { valid: false, error: urlCheck.error };
  }

  const rawSummary = body.summary;
  if (typeof rawSummary !== 'string' || rawSummary.trim().length === 0) {
    return { valid: false, error: 'Short summary is required.' };
  }

  const summary = rawSummary.trim();
  if (summary.length < 10) {
    return { valid: false, error: 'Short summary must be at least 10 characters long.' };
  }
  if (summary.length > 500) {
    return { valid: false, error: 'Short summary must not exceed 500 characters.' };
  }

  return {
    valid: true,
    data: {
      title,
      githubUrl: urlCheck.value,
      summary
    }
  };
}

/**
 * Validates route parameter :id as a positive integer.
 *
 * @param {string} rawId
 * @returns {{ valid: true, id: number } | { valid: false, error: string }}
 */
function validateSubmissionId(rawId) {
  if (typeof rawId !== 'string' || !/^[1-9]\d*$/.test(rawId.trim())) {
    return { valid: false, error: 'Invalid submission ID. Expected a positive integer.' };
  }

  const parsed = Number(rawId.trim());
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { valid: false, error: 'Invalid submission ID.' };
  }

  return { valid: true, id: parsed };
}

/**
 * Validates payload for PATCH /api/submissions/:id/review.
 *
 * @param {unknown} body
 * @returns {{ valid: true, data: { status: string, feedback: string | null } } | { valid: false, error: string }}
 */
function validateReviewInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const { status, feedback } = body;

  if (typeof status !== 'string' || !VALID_REVIEW_STATUSES.has(status)) {
    return {
      valid: false,
      error: "Invalid review status. Allowed values are 'Approved' or 'Changes Requested'."
    };
  }

  if (feedback !== undefined && feedback !== null && typeof feedback !== 'string') {
    return { valid: false, error: 'Feedback must be a text string.' };
  }

  const trimmedFeedback = typeof feedback === 'string' ? feedback.trim() : '';

  if (status === 'Changes Requested' && trimmedFeedback.length === 0) {
    return {
      valid: false,
      error: 'Feedback is required when requesting changes.'
    };
  }

  if (trimmedFeedback.length > 1000) {
    return {
      valid: false,
      error: 'Feedback must not exceed 1000 characters.'
    };
  }

  return {
    valid: true,
    data: {
      status,
      feedback: trimmedFeedback.length > 0 ? trimmedFeedback : null
    }
  };
}

module.exports = {
  validateGitHubUrl,
  validateSubmissionInput,
  validateSubmissionId,
  validateReviewInput
};
