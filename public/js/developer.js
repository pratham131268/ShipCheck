(function () {
  const form = document.getElementById('submission-form');
  const titleInput = document.getElementById('title');
  const githubUrlInput = document.getElementById('github-url');
  const summaryInput = document.getElementById('summary');
  const summaryCount = document.getElementById('summary-count');
  const submitBtn = document.getElementById('submit-btn');
  const refreshBtn = document.getElementById('refresh-btn');

  const titleError = document.getElementById('title-error');
  const githubUrlError = document.getElementById('github-url-error');
  const summaryError = document.getElementById('summary-error');

  const formBanner = document.getElementById('form-banner');
  const formBannerText = document.getElementById('form-banner-text');
  const formBannerClose = document.getElementById('form-banner-close');

  const listBanner = document.getElementById('list-banner');
  const listBannerText = document.getElementById('list-banner-text');

  const submissionsContainer = document.getElementById('submissions-container');
  const submissionCount = document.getElementById('submission-count');
  const sessionUserName = document.getElementById('session-user-name');
  const sessionUserRole = document.getElementById('session-user-role');
  const logoutBtn = document.getElementById('logout-btn');

  const GITHUB_OWNER_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
  const GITHUB_REPO_REGEX = /^[a-zA-Z0-9._-]+$/;

  let isSubmitting = false;

  function showFormBanner(type, message) {
    formBanner.className = 'banner ' + (type === 'success' ? 'banner-success' : 'banner-error');
    formBannerText.textContent = message;
  }

  function hideFormBanner() {
    formBanner.className = 'banner hidden';
    formBannerText.textContent = '';
  }

  function setFieldError(inputEl, errorEl, message) {
    if (message) {
      inputEl.classList.add('is-invalid');
      errorEl.textContent = message;
    } else {
      inputEl.classList.remove('is-invalid');
      errorEl.textContent = '';
    }
  }

  function validateGitHubUrlClient(rawUrl) {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      return 'GitHub repository URL is required.';
    }

    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch {
      return 'Enter a valid URL such as https://github.com/owner/repository.';
    }

    if (parsed.protocol !== 'https:') {
      return 'GitHub repository URL must start with https://.';
    }

    if (parsed.username || parsed.password) {
      return 'GitHub repository URL must not include credentials.';
    }

    const host = parsed.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      return 'URL must point to a repository on github.com.';
    }

    if (parsed.port || parsed.search || parsed.hash) {
      return 'Use a clean repository URL (https://github.com/owner/repository).';
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length !== 2) {
      return 'URL must include both owner and repository name (https://github.com/owner/repository).';
    }

    const owner = segments[0];
    const rawRepo = segments[1];
    const repo = rawRepo.endsWith('.git') ? rawRepo.slice(0, -4) : rawRepo;

    if (!GITHUB_OWNER_REGEX.test(owner)) {
      return 'Invalid GitHub owner or organization name.';
    }

    if (!repo || repo === '.' || repo === '..' || !GITHUB_REPO_REGEX.test(repo)) {
      return 'Invalid GitHub repository name.';
    }

    return '';
  }

  function validateForm() {
    const title = titleInput.value.trim();
    const githubUrl = githubUrlInput.value.trim();
    const summary = summaryInput.value.trim();

    let titleMsg = '';
    if (!title) {
      titleMsg = 'Project title is required.';
    } else if (title.length < 3) {
      titleMsg = 'Project title must be at least 3 characters.';
    } else if (title.length > 100) {
      titleMsg = 'Project title must be 100 characters or fewer.';
    }

    const urlMsg = validateGitHubUrlClient(githubUrl);

    let summaryMsg = '';
    if (!summary) {
      summaryMsg = 'Short summary is required.';
    } else if (summary.length < 10) {
      summaryMsg = 'Short summary must be at least 10 characters.';
    } else if (summary.length > 500) {
      summaryMsg = 'Short summary must be 500 characters or fewer.';
    }

    setFieldError(titleInput, titleError, titleMsg);
    setFieldError(githubUrlInput, githubUrlError, urlMsg);
    setFieldError(summaryInput, summaryError, summaryMsg);

    if (titleMsg) {
      titleInput.focus();
      return false;
    }
    if (urlMsg) {
      githubUrlInput.focus();
      return false;
    }
    if (summaryMsg) {
      summaryInput.focus();
      return false;
    }

    return true;
  }

  function updateSummaryCounter() {
    summaryCount.textContent = summaryInput.value.length + ' / 500';
  }

  function formatTimestamp(isoString) {
    if (!isoString) return '—';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function createStatusBadge(status) {
    const badge = document.createElement('span');
    badge.className = 'status-badge';
    if (status === 'Approved') {
      badge.classList.add('status-approved');
    } else if (status === 'Changes Requested') {
      badge.classList.add('status-changes');
    } else {
      badge.classList.add('status-pending');
    }

    const dot = document.createElement('span');
    dot.className = 'status-dot';
    dot.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.textContent = status;

    badge.appendChild(dot);
    badge.appendChild(label);
    return badge;
  }

  function createExternalIcon() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '12');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', 'M6 3.5H3.5V12.5H12.5V10M9.5 3.5H12.5M12.5 3.5V6.5M12.5 3.5L7.5 8.5');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');

    svg.appendChild(path);
    return svg;
  }

  function renderSubmissions(submissions) {
    submissionsContainer.innerHTML = '';
    submissionCount.textContent = submissions.length + (submissions.length === 1 ? ' submission' : ' submissions');

    if (submissions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'state-box';

      const title = document.createElement('p');
      title.className = 'state-title';
      title.textContent = 'No deliverables submitted yet';

      const desc = document.createElement('p');
      desc.className = 'state-desc';
      desc.textContent = 'Submit a GitHub repository using the form above to track its review status.';

      empty.appendChild(title);
      empty.appendChild(desc);
      submissionsContainer.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();

    submissions.forEach(function (item) {
      const row = document.createElement('article');
      row.className = 'submission-row';
      row.dataset.id = String(item.id);

      const top = document.createElement('div');
      top.className = 'row-top';

      const titleGroup = document.createElement('div');
      titleGroup.className = 'row-title-group';

      const idTag = document.createElement('span');
      idTag.className = 'row-id';
      idTag.textContent = '#' + item.id;

      const title = document.createElement('h3');
      title.className = 'row-title';
      title.textContent = item.title;

      titleGroup.appendChild(idTag);
      titleGroup.appendChild(title);

      top.appendChild(titleGroup);
      top.appendChild(createStatusBadge(item.status));

      const meta = document.createElement('div');
      meta.className = 'row-meta';

      const repoLink = document.createElement('a');
      repoLink.className = 'repo-link';
      repoLink.href = item.githubUrl;
      repoLink.target = '_blank';
      repoLink.rel = 'noopener noreferrer';
      repoLink.textContent = item.githubUrl;
      repoLink.appendChild(createExternalIcon());

      const sep = document.createElement('span');
      sep.className = 'meta-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '•';

      const submittedAt = document.createElement('span');
      submittedAt.textContent = 'Submitted ' + formatTimestamp(item.createdAt);

      meta.appendChild(repoLink);
      meta.appendChild(sep);
      meta.appendChild(submittedAt);

      if (item.reviewedAt) {
        const sep2 = document.createElement('span');
        sep2.className = 'meta-sep';
        sep2.setAttribute('aria-hidden', 'true');
        sep2.textContent = '•';

        const reviewedAt = document.createElement('span');
        reviewedAt.textContent = 'Reviewed ' + formatTimestamp(item.reviewedAt);

        meta.appendChild(sep2);
        meta.appendChild(reviewedAt);
      }

      const summary = document.createElement('p');
      summary.className = 'row-summary';
      summary.textContent = item.summary;

      row.appendChild(top);
      row.appendChild(meta);
      row.appendChild(summary);

      if (item.feedback) {
        const feedbackBox = document.createElement('div');
        feedbackBox.className = 'feedback-box';
        if (item.status === 'Approved') {
          feedbackBox.classList.add('is-approved');
        } else if (item.status === 'Changes Requested') {
          feedbackBox.classList.add('is-changes');
        }

        const feedbackHeader = document.createElement('div');
        feedbackHeader.className = 'feedback-header';

        const feedbackLabel = document.createElement('span');
        feedbackLabel.textContent = 'Reviewer Feedback';

        const feedbackTime = document.createElement('span');
        feedbackTime.className = 'feedback-time';
        feedbackTime.textContent = item.reviewedAt ? formatTimestamp(item.reviewedAt) : '';

        feedbackHeader.appendChild(feedbackLabel);
        feedbackHeader.appendChild(feedbackTime);

        const feedbackText = document.createElement('p');
        feedbackText.className = 'feedback-text';
        feedbackText.textContent = item.feedback;

        feedbackBox.appendChild(feedbackHeader);
        feedbackBox.appendChild(feedbackText);
        row.appendChild(feedbackBox);
      }

      fragment.appendChild(row);
    });

    submissionsContainer.appendChild(fragment);
  }

  async function loadSubmissions() {
    listBanner.classList.add('hidden');
    refreshBtn.disabled = true;

    try {
      const response = await fetch('/api/submissions', {
        headers: { Accept: 'application/json' }
      });

      if (response.status === 401) {
        window.location.replace('/login.html');
        return;
      }

      const payload = await response.json().catch(function () {
        return null;
      });

      if (!response.ok) {
        throw new Error((payload && payload.error) || 'Failed to load submissions.');
      }

      renderSubmissions(Array.isArray(payload) ? payload : []);
    } catch (error) {
      listBannerText.textContent = error.message || 'Unable to reach the server.';
      listBanner.classList.remove('hidden');
      if (submissionsContainer.querySelector('.spinner')) {
        submissionsContainer.innerHTML = '';
      }
    } finally {
      refreshBtn.disabled = false;
    }
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (isSubmitting) return;

    hideFormBanner();
    if (!validateForm()) return;

    isSubmitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    const requestBody = {
      title: titleInput.value.trim(),
      githubUrl: githubUrlInput.value.trim(),
      summary: summaryInput.value.trim()
    };

    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (response.status === 401) {
        window.location.replace('/login.html');
        return;
      }

      const data = await response.json().catch(function () {
        return null;
      });

      if (!response.ok) {
        showFormBanner('error', (data && data.error) || 'Could not submit deliverable. Please verify your inputs.');
        return;
      }

      form.reset();
      updateSummaryCounter();
      setFieldError(titleInput, titleError, '');
      setFieldError(githubUrlInput, githubUrlError, '');
      setFieldError(summaryInput, summaryError, '');

      showFormBanner(
        'success',
        'Deliverable #' + data.id + ' ("' + data.title + '") submitted with status Pending.'
      );

      await loadSubmissions();
    } catch {
      showFormBanner('error', 'Network error while submitting deliverable. Ensure the ShipCheck server is running.');
    } finally {
      isSubmitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit Deliverable';
    }
  });

  titleInput.addEventListener('input', function () {
    setFieldError(titleInput, titleError, '');
  });

  githubUrlInput.addEventListener('input', function () {
    setFieldError(githubUrlInput, githubUrlError, '');
  });

  summaryInput.addEventListener('input', function () {
    setFieldError(summaryInput, summaryError, '');
    updateSummaryCounter();
  });

  formBannerClose.addEventListener('click', hideFormBanner);
  refreshBtn.addEventListener('click', loadSubmissions);

  logoutBtn.addEventListener('click', async function () {
    logoutBtn.disabled = true;
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.replace('/login.html');
    }
  });

  async function initSession() {
    try {
      const response = await fetch('/api/auth/me', {
        headers: { Accept: 'application/json' }
      });

      if (!response.ok) {
        window.location.replace('/login.html');
        return;
      }

      const data = await response.json();
      if (!data || !data.user) {
        window.location.replace('/login.html');
        return;
      }

      if (data.user.role !== 'Developer') {
        window.location.replace('/reviewer.html');
        return;
      }

      sessionUserName.textContent = data.user.name;
      sessionUserRole.textContent = data.user.role;
      updateSummaryCounter();
      await loadSubmissions();
    } catch {
      window.location.replace('/login.html');
    }
  }

  initSession();
})();
