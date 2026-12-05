(function () {
  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const emailError = document.getElementById('email-error');
  const passwordError = document.getElementById('password-error');
  const loginBtn = document.getElementById('login-btn');

  const banner = document.getElementById('login-banner');
  const bannerText = document.getElementById('login-banner-text');
  const bannerClose = document.getElementById('login-banner-close');

  let isSubmitting = false;

  function showBanner(message) {
    bannerText.textContent = message;
    banner.classList.remove('hidden');
  }

  function hideBanner() {
    banner.classList.add('hidden');
    bannerText.textContent = '';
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

  function redirectByRole(role) {
    window.location.replace(role === 'Reviewer' ? '/reviewer.html' : '/');
  }

  async function checkExistingSession() {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Accept: 'application/json' }
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.user && data.user.role) {
          redirectByRole(data.user.role);
        }
      }
    } catch {
      // Ignore network failure during initial session probe
    }
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (isSubmitting) return;

    hideBanner();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    let emailMsg = '';
    if (!email) {
      emailMsg = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      emailMsg = 'Enter a valid email address.';
    }

    let passwordMsg = '';
    if (!password) {
      passwordMsg = 'Password is required.';
    }

    setFieldError(emailInput, emailError, emailMsg);
    setFieldError(passwordInput, passwordError, passwordMsg);

    if (emailMsg) {
      emailInput.focus();
      return;
    }
    if (passwordMsg) {
      passwordInput.focus();
      return;
    }

    isSubmitting = true;
    loginBtn.disabled = true;
    loginBtn.textContent = 'Signing in...';

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ email: email, password: password })
      });

      const data = await response.json().catch(function () {
        return null;
      });

      if (!response.ok) {
        showBanner((data && data.error) || 'Invalid email or password.');
        return;
      }

      if (data && data.user && data.user.role) {
        redirectByRole(data.user.role);
      } else {
        showBanner('Unexpected authentication response.');
      }
    } catch {
      showBanner('Network error while signing in. Ensure the ShipCheck server is running.');
    } finally {
      isSubmitting = false;
      loginBtn.disabled = false;
      loginBtn.textContent = 'Sign In';
    }
  });

  emailInput.addEventListener('input', function () {
    setFieldError(emailInput, emailError, '');
  });

  passwordInput.addEventListener('input', function () {
    setFieldError(passwordInput, passwordError, '');
  });

  bannerClose.addEventListener('click', hideBanner);

  checkExistingSession();
})();
