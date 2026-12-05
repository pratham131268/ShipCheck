(function () {
  const reviewList = document.getElementById('review-list');
  const refreshBtn = document.getElementById('refresh-btn');
  const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));

  const countAll = document.getElementById('count-all');
  const countPending = document.getElementById('count-pending');
  const countApproved = document.getElementById('count-approved');
  const countChanges = document.getElementById('count-changes');

  const banner = document.getElementById('reviewer-banner');
  const bannerText = document.getElementById('reviewer-banner-text');
  const bannerClose = document.getElementById('reviewer-banner-close');
  const sessionUserName = document.getElementById('session-user-name');
  const sessionUserRole = document.getElementById('session-user-role');
  const logoutBtn = document.getElementById('logout-btn');

  let allSubmissions = [];
  let activeFilter = 'All';
  const pendingReviewIds = new Set();

  function showBanner(type, message) {
    banner.className = 'banner ' + (type === 'success' ? 'banner-success' : 'banner-error');
    bannerText.textContent = message;
  }

  function hideBanner() {
    banner.className = 'banner hidden';
    bannerText.textContent = '';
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

  function updateCounts() {
    let pending = 0;
    let approved = 0;
    let changes = 0;

    allSubmissions.forEach(function (item) {
      if (item.status === 'Pending') pending += 1;
      else if (item.status === 'Approved') approved += 1;
      else if (item.status === 'Changes Requested') changes += 1;
    });

    countAll.textContent = String(allSubmissions.length);
    countPending.textContent = String(pending);
    countApproved.textContent = String(approved);
    countChanges.textContent = String(changes);
  }

  function setRowBusy(controls, busy) {
    controls.textarea.disabled = busy;
    controls.approveBtn.disabled = busy;
    controls.changesBtn.disabled = busy;
  }

  async function submitReview(submissionId, targetStatus, controls) {
    if (pendingReviewIds.has(submissionId)) return;

    const feedbackValue = controls.textarea.value.trim();
    controls.textarea.classList.remove('is-invalid');
    controls.inlineMessage.textContent = '';
    controls.inlineMessage.className = 'row-inline-feedback';

    if (targetStatus === 'Changes Requested' && feedbackValue.length === 0) {
      controls.textarea.classList.add('is-invalid');
      controls.inlineMessage.classList.add('is-error');
      controls.inlineMessage.textContent = 'Feedback is required when requesting changes.';
      controls.textarea.focus();
      return;
    }

    pendingReviewIds.add(submissionId);
    setRowBusy(controls, true);
    controls.approveBtn.textContent = targetStatus === 'Approved' ? 'Saving...' : 'Approve';
    controls.changesBtn.textContent = targetStatus === 'Changes Requested' ? 'Saving...' : 'Request Changes';

    try {
      const response = await fetch('/api/submissions/' + encodeURIComponent(submissionId) + '/review', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          status: targetStatus,
          feedback: feedbackValue
        })
      });

      if (response.status === 401) {
        window.location.replace('/login.html');
        return;
      }

      const data = await response.json().catch(function () {
        return null;
      });

      if (!response.ok) {
        const message = (data && data.error) || 'Failed to update review status.';
        controls.inlineMessage.classList.add('is-error');
        controls.inlineMessage.textContent = message;
        showBanner('error', message);
        return;
      }

      const index = allSubmissions.findIndex(function (s) {
        return s.id === data.id;
      });
      if (index !== -1) {
        allSubmissions[index] = data;
      }

      updateCounts();
      renderReviewList();
      showBanner(
        'success',
        'Submission #' + data.id + ' ("' + data.title + '") updated to ' + data.status + '.'
      );
    } catch {
      const msg = 'Network error while saving review decision.';
      controls.inlineMessage.classList.add('is-error');
      controls.inlineMessage.textContent = msg;
      showBanner('error', msg);
    } finally {
      pendingReviewIds.delete(submissionId);
      setRowBusy(controls, false);
      controls.approveBtn.textContent = 'Approve';
      controls.changesBtn.textContent = 'Request Changes';
    }
  }

  function renderReviewList() {
    reviewList.innerHTML = '';

    const filtered = activeFilter === 'All'
      ? allSubmissions
      : allSubmissions.filter(function (item) {
          return item.status === activeFilter;
        });

    if (allSubmissions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'state-box';

      const title = document.createElement('p');
      title.className = 'state-title';
      title.textContent = 'No deliverables in the review queue';

      const desc = document.createElement('p');
      desc.className = 'state-desc';
      desc.textContent = 'Once developers submit GitHub repositories, they will appear here for review.';

      empty.appendChild(title);
      empty.appendChild(desc);
      reviewList.appendChild(empty);
      return;
    }

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'state-box';

      const title = document.createElement('p');
      title.className = 'state-title';
      title.textContent = 'No ' + activeFilter + ' submissions';

      const desc = document.createElement('p');
      desc.className = 'state-desc';
      desc.textContent = 'Select another status filter above to view matching deliverables.';

      empty.appendChild(title);
      empty.appendChild(desc);
      reviewList.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();

    filtered.forEach(function (item) {
      const row = document.createElement('article');
      row.className = 'submission-row';
      row.dataset.id = String(item.id);

      const top = document.createElement('div');
      top.className = 'row-top';

      const titleGroup = document.createElement('div');
      titleGroup.className = 'row-title-group';

      const idBadge = document.createElement('span');
      idBadge.className = 'row-id';
      idBadge.textContent = '#' + item.id;

      const title = document.createElement('h2');
      title.className = 'row-title';
      title.textContent = item.title;

      titleGroup.appendChild(idBadge);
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

      const createdAt = document.createElement('span');
      createdAt.textContent = 'Submitted ' + formatTimestamp(item.createdAt);

      meta.appendChild(repoLink);
      meta.appendChild(sep);
      meta.appendChild(createdAt);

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
        feedbackLabel.textContent = 'Current Reviewer Feedback';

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

      // Review Action Controls
      const controlsWrap = document.createElement('div');
      controlsWrap.className = 'review-controls';

      const controlsRow = document.createElement('div');
      controlsRow.className = 'review-controls-row';

      const feedbackWrap = document.createElement('div');
      feedbackWrap.className = 'review-feedback-wrap';

      const textareaId = 'feedback-input-' + item.id;
      const label = document.createElement('label');
      label.className = 'review-label';
      label.setAttribute('for', textareaId);
      label.textContent = 'Review Comment (optional for Approve, required for Request Changes)';

      const textarea = document.createElement('textarea');
      textarea.id = textareaId;
      textarea.className = 'textarea review-textarea';
      textarea.maxLength = 1000;
      textarea.placeholder = 'Enter review notes or specific changes required...';

      feedbackWrap.appendChild(label);
      feedbackWrap.appendChild(textarea);

      const buttonsWrap = document.createElement('div');
      buttonsWrap.className = 'review-buttons';

      const approveBtn = document.createElement('button');
      approveBtn.type = 'button';
      approveBtn.className = 'btn btn-approve btn-sm';
      approveBtn.textContent = 'Approve';

      const changesBtn = document.createElement('button');
      changesBtn.type = 'button';
      changesBtn.className = 'btn btn-changes btn-sm';
      changesBtn.textContent = 'Request Changes';

      buttonsWrap.appendChild(approveBtn);
      buttonsWrap.appendChild(changesBtn);

      controlsRow.appendChild(feedbackWrap);
      controlsRow.appendChild(buttonsWrap);

      const inlineMessage = document.createElement('div');
      inlineMessage.className = 'row-inline-feedback';
      inlineMessage.setAttribute('role', 'alert');

      controlsWrap.appendChild(controlsRow);
      controlsWrap.appendChild(inlineMessage);
      row.appendChild(controlsWrap);

      const rowControls = {
        textarea: textarea,
        approveBtn: approveBtn,
        changesBtn: changesBtn,
        inlineMessage: inlineMessage
      };

      textarea.addEventListener('input', function () {
        textarea.classList.remove('is-invalid');
        if (inlineMessage.classList.contains('is-error')) {
          inlineMessage.textContent = '';
          inlineMessage.className = 'row-inline-feedback';
        }
      });

      approveBtn.addEventListener('click', function () {
        submitReview(item.id, 'Approved', rowControls);
      });

      changesBtn.addEventListener('click', function () {
        submitReview(item.id, 'Changes Requested', rowControls);
      });

      fragment.appendChild(row);
    });

    reviewList.appendChild(fragment);
  }

  async function loadSubmissions() {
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
        throw new Error((payload && payload.error) || 'Failed to load review queue.');
      }

      allSubmissions = Array.isArray(payload) ? payload : [];
      updateCounts();
      renderReviewList();
    } catch (error) {
      showBanner('error', error.message || 'Unable to reach the server.');
      if (reviewList.querySelector('.spinner')) {
        reviewList.innerHTML = '';
      }
    } finally {
      refreshBtn.disabled = false;
    }
  }

  filterButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const nextFilter = btn.dataset.filter;
      if (!nextFilter || nextFilter === activeFilter) return;

      activeFilter = nextFilter;
      filterButtons.forEach(function (other) {
        const isCurrent = other === btn;
        other.classList.toggle('is-active', isCurrent);
        other.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
      });

      renderReviewList();
    });
  });

  bannerClose.addEventListener('click', hideBanner);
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

      if (data.user.role !== 'Reviewer') {
        window.location.replace('/');
        return;
      }

      sessionUserName.textContent = data.user.name;
      sessionUserRole.textContent = data.user.role;
      await loadSubmissions();
    } catch {
      window.location.replace('/login.html');
    }
  }

  initSession();
})();
