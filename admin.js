async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  let data = {};
  try {
    data = await response.json();
  } catch (_error) {
    data = {};
  }

  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

const loginCard = document.querySelector('[data-admin-login]');
const dashboardCard = document.querySelector('[data-admin-dashboard]');
const loginForm = document.querySelector('[data-login-form]');
const statusEl = document.querySelector('[data-admin-status]');
const contentField = document.querySelector('[data-content-editor]');
const saveBtn = document.querySelector('[data-save-content]');
const reloadBtn = document.querySelector('[data-reload-content]');
const logoutBtn = document.querySelector('[data-logout]');

function setStatus(message, isError) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? '#b62424' : '#32558c';
}

function showDashboard(authenticated) {
  if (loginCard) loginCard.classList.toggle('hidden', authenticated);
  if (dashboardCard) dashboardCard.classList.toggle('hidden', !authenticated);
}

async function loadContent() {
  const content = await request('./content.json', { method: 'GET' });
  if (contentField) {
    contentField.value = JSON.stringify(content, null, 2);
  }
  setStatus('Content loaded.', false);
}

if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (window.location.protocol === 'file:') {
      setStatus('Admin editing needs server/API support. Static preview only.', true);
      return;
    }

    const username = loginForm.username.value.trim();
    const password = loginForm.password.value;

    try {
      await request('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      showDashboard(true);
      await loadContent();
      loginForm.reset();
      setStatus('Authenticated.', false);
    } catch (error) {
      setStatus(error.message, true);
    }
  });
}

if (saveBtn) {
  saveBtn.addEventListener('click', async () => {
    if (window.location.protocol === 'file:') {
      setStatus('Static preview mode. Saving is disabled.', true);
      return;
    }

    try {
      const content = JSON.parse(contentField.value);
      await request('/api/admin/content', {
        method: 'PUT',
        body: JSON.stringify(content)
      });
      setStatus('Content saved.', false);
    } catch (error) {
      setStatus(error.message, true);
    }
  });
}

if (reloadBtn) {
  reloadBtn.addEventListener('click', async () => {
    try {
      await loadContent();
    } catch (error) {
      setStatus(error.message, true);
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    if (window.location.protocol !== 'file:') {
      try {
        await request('/api/admin/logout', { method: 'POST', body: '{}' });
      } catch (_error) {
      }
    }
    showDashboard(false);
    setStatus('Logged out.', false);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  if (window.location.protocol === 'file:') {
    showDashboard(false);
    setStatus('Static preview mode. Admin API is not available here.', true);
    return;
  }

  try {
    const session = await request('/api/admin/session', { method: 'GET' });
    showDashboard(Boolean(session.authenticated));
    if (session.authenticated) {
      await loadContent();
    }
  } catch (_error) {
    showDashboard(false);
  }
});
