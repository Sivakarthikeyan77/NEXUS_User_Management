/* ═══════════════════════════════════════════════
   NEXUS — script.js
   Full application logic — vanilla JS + LocalStorage
═══════════════════════════════════════════════ */

'use strict';

/* ── CONSTANTS ── */
const LS = {
  ACCOUNTS:  'nexus_accounts',
  SESSION:   'nexus_session',
  USERS:     'nexus_users',
  ACTIVITY:  'nexus_activity',
  THEME:     'nexus_theme',
};

/* ── STATE ── */
let currentAccount   = null;   // logged-in account object
let currentView      = 'dashboard';
let usersPage        = 1;
const USERS_PER_PAGE = 8;
let deleteTargetId   = null;
let editTargetId     = null;

/* ════════════════════════════════════════════
   STORAGE HELPERS
════════════════════════════════════════════ */
function getAccounts()  { return JSON.parse(localStorage.getItem(LS.ACCOUNTS)  || '[]'); }
function getUsers()     { return JSON.parse(localStorage.getItem(LS.USERS)     || '[]'); }
function getActivity()  { return JSON.parse(localStorage.getItem(LS.ACTIVITY)  || '[]'); }

function saveAccounts(arr) { localStorage.setItem(LS.ACCOUNTS, JSON.stringify(arr)); }
function saveUsers(arr)    { localStorage.setItem(LS.USERS,    JSON.stringify(arr)); }
function saveActivity(arr) { localStorage.setItem(LS.ACTIVITY, JSON.stringify(arr)); }

function getMyUsers() {
  if (!currentAccount) return [];
  return getUsers().filter(u => u.ownerId === currentAccount.id);
}

function getMyActivity() {
  if (!currentAccount) return [];
  return getActivity().filter(a => a.ownerId === currentAccount.id).slice(0, 20);
}

/* ── ID GENERATION ── */
function generateUserId() {
  const year  = new Date().getFullYear();
  const users = getUsers().filter(u => u.ownerId === currentAccount.id);
  let   max   = 0;
  users.forEach(u => {
    const parts = u.userId.split('-');
    if (parts.length === 3) {
      const n = parseInt(parts[2], 10);
      if (n > max) max = n;
    }
  });
  return `NXU-${year}-${String(max + 1).padStart(4, '0')}`;
}

function generateAccountId() {
  return 'acc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* ── ACTIVITY LOG ── */
function logActivity(type, message) {
  if (!currentAccount) return;
  const logs = getActivity();
  logs.unshift({ ownerId: currentAccount.id, type, message, time: new Date().toISOString() });
  saveActivity(logs.slice(0, 100)); // keep last 100
}

/* ════════════════════════════════════════════
   AUTH
════════════════════════════════════════════ */
function initAuth() {
  /* Always ensure auth-screen is visible and app is hidden first */
  const authEl = document.getElementById('auth-screen');
  const appEl  = document.getElementById('app');
  if (!authEl || !appEl) {
    // DOM not ready — should not happen since script is at bottom of body
    console.error('NEXUS: critical DOM elements missing.');
    return;
  }

  /* Show auth by default; only skip if a valid session exists */
  authEl.classList.remove('hidden');
  appEl.classList.add('hidden');

  const sessionData = localStorage.getItem(LS.SESSION);
  if (sessionData) {
    try {
      const session  = JSON.parse(sessionData);
      if (session && session.id) {
        const accounts = getAccounts();
        const acc      = accounts.find(a => a.id === session.id);
        if (acc) {
          currentAccount = acc;
          bootApp();
          return;
        }
      }
      /* Session points to a deleted account — clear it */
      localStorage.removeItem(LS.SESSION);
    } catch (e) {
      /* Corrupt session data — clear and show auth */
      localStorage.removeItem(LS.SESSION);
    }
  }
  showAuth();
}

function showAuth() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
  /* Reset to login panel whenever we show auth */
  document.querySelectorAll('.auth-panel').forEach(p => p.classList.remove('active'));
  const loginPanel = document.getElementById('login-panel');
  if (loginPanel) loginPanel.classList.add('active');
}

function bootApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  updateSidebarUser();
  navigateTo('dashboard');
  updateNavBadge();
}

/* ── SIGNUP ── */
document.getElementById('signup-form').addEventListener('submit', function(e) {
  e.preventDefault();
  clearFormErrors('signup-form');

  const name     = val('signup-name').trim();
  const email    = val('signup-email').trim().toLowerCase();
  const password = val('signup-password');
  const confirm  = val('signup-confirm');

  let valid = true;

  if (!name) {
    setErr('signup-name-err', 'Full name is required.');
    setInvalid('signup-name');
    valid = false;
  }
  if (!email) {
    setErr('signup-email-err', 'Email address is required.');
    setInvalid('signup-email');
    valid = false;
  } else if (!validEmail(email)) {
    setErr('signup-email-err', 'Enter a valid email address.');
    setInvalid('signup-email');
    valid = false;
  }
  if (!password) {
    setErr('signup-pass-err', 'Password is required.');
    setInvalid('signup-password');
    valid = false;
  } else if (password.length < 6) {
    setErr('signup-pass-err', 'Password must be at least 6 characters.');
    setInvalid('signup-password');
    valid = false;
  }
  if (!confirm) {
    setErr('signup-confirm-err', 'Please confirm your password.');
    setInvalid('signup-confirm');
    valid = false;
  } else if (password !== confirm) {
    setErr('signup-confirm-err', 'Passwords do not match.');
    setInvalid('signup-confirm');
    valid = false;
  }

  if (!valid) return;

  const accounts = getAccounts();
  if (accounts.find(a => a.email === email)) {
    setErr('signup-general-err', 'An account with this email already exists.');
    return;
  }

  const account = {
    id:       generateAccountId(),
    name:     name,
    email:    email,
    password: password,
    created:  new Date().toISOString(),
  };
  accounts.push(account);
  saveAccounts(accounts);

  currentAccount = account;
  localStorage.setItem(LS.SESSION, JSON.stringify({ id: account.id }));
  document.getElementById('signup-form').reset();
  showToast('Account created! Welcome to NEXUS.', 'success');
  bootApp();
});

/* ── LOGIN ── */
document.getElementById('login-form').addEventListener('submit', function(e) {
  e.preventDefault();
  clearFormErrors('login-form');

  const email    = val('login-email').trim().toLowerCase();
  const password = val('login-password');

  let valid = true;

  if (!email) {
    setErr('login-email-err', 'Email address is required.');
    setInvalid('login-email');
    valid = false;
  } else if (!validEmail(email)) {
    setErr('login-email-err', 'Enter a valid email address.');
    setInvalid('login-email');
    valid = false;
  }
  if (!password) {
    setErr('login-pass-err', 'Password is required.');
    setInvalid('login-password');
    valid = false;
  }

  if (!valid) return;

  const accounts = getAccounts();
  const account  = accounts.find(a => a.email === email && a.password === password);

  if (!account) {
    setErr('login-general-err', 'Incorrect email or password.');
    return;
  }

  currentAccount = account;
  const remember = document.getElementById('remember-me').checked;
  if (remember) {
    localStorage.setItem(LS.SESSION, JSON.stringify({ id: account.id }));
  } else {
    localStorage.setItem(LS.SESSION, JSON.stringify({ id: account.id }));
  }

  document.getElementById('login-form').reset();
  showToast(`Welcome back, ${account.name.split(' ')[0]}!`, 'success');
  bootApp();
});

/* ── LOGOUT ── */
document.getElementById('logout-btn').addEventListener('click', function() {
  currentAccount = null;
  localStorage.removeItem(LS.SESSION);
  showToast('You have been logged out.', 'info');
  showAuth();
});

/* ── SWITCH AUTH PANELS ── */
document.getElementById('go-signup').addEventListener('click', function(e) {
  e.preventDefault();
  switchAuthPanel('signup');
});
document.getElementById('go-login').addEventListener('click', function(e) {
  e.preventDefault();
  switchAuthPanel('login');
});

function switchAuthPanel(panel) {
  document.querySelectorAll('.auth-panel').forEach(p => p.classList.remove('active'));
  document.getElementById(panel + '-panel').classList.add('active');
  clearFormErrors('login-form');
  clearFormErrors('signup-form');
}

/* ════════════════════════════════════════════
   NAVIGATION
════════════════════════════════════════════ */
function navigateTo(view) {
  currentView = view;

  /* Update nav items */
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  /* Show/hide views */
  document.querySelectorAll('.view').forEach(section => {
    section.classList.remove('active');
  });

  const targetView = document.getElementById('view-' + view);
  if (targetView) {
    targetView.classList.add('active');
  }

  /* Load view-specific data */
  switch (view) {
    case 'dashboard':     loadDashboard();   break;
    case 'view-users':    loadUsersTable();  break;
    case 'edit-user':     loadEditList();    break;
    case 'delete-user':   loadDeleteList();  break;
    case 'profile':       loadProfile();     break;
    case 'add-user':
      resetAddForm();
      break;
  }

  /* Close mobile sidebar */
  closeMobileSidebar();
}

/* Wire all nav buttons */
document.addEventListener('click', function(e) {
  const btn = e.target.closest('[data-view]');
  if (btn && btn.dataset.view) {
    e.preventDefault();
    const target = btn.dataset.view;
    // If this is a sidebar nav item or any [data-view] button
    if (btn.classList.contains('nav-item')) {
      navigateTo(target);
    } else {
      navigateTo(target);
    }
  }
});

/* ════════════════════════════════════════════
   SIDEBAR USER INFO
════════════════════════════════════════════ */
function updateSidebarUser() {
  if (!currentAccount) return;
  document.getElementById('sidebar-user-name').textContent  = currentAccount.name;
  document.getElementById('sidebar-user-email').textContent = currentAccount.email;
  const initial = currentAccount.name.charAt(0).toUpperCase();
  document.getElementById('sidebar-avatar').textContent = initial;
}

/* ════════════════════════════════════════════
   DASHBOARD
════════════════════════════════════════════ */
function loadDashboard() {
  const users    = getMyUsers();
  const now      = new Date();
  const today    = now.toDateString();
  const weekAgo  = new Date(now - 7  * 86400000);
  const monthAgo = new Date(now - 30 * 86400000);

  /* Welcome */
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = currentAccount.name.split(' ')[0];
  document.getElementById('dashboard-welcome').textContent = `${greeting}, ${firstName}!`;

  /* Date */
  document.getElementById('dashboard-date').textContent = now.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  /* Stats */
  document.getElementById('stat-total').textContent =
    users.length;
  document.getElementById('stat-recent').textContent =
    users.filter(u => new Date(u.createdAt) > weekAgo).length;
  document.getElementById('stat-today').textContent =
    users.filter(u => new Date(u.createdAt).toDateString() === today).length;
  document.getElementById('stat-updated').textContent =
    users.filter(u => u.updatedAt && new Date(u.updatedAt) > monthAgo).length;

  /* Recent users table (last 5) */
  const recent = [...users].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  const tbody  = document.getElementById('dashboard-table-body');
  const empty  = document.getElementById('dashboard-empty');
  const table  = document.getElementById('dashboard-table');

  if (recent.length === 0) {
    table.classList.add('hidden');
    empty.classList.remove('hidden');
  } else {
    table.classList.remove('hidden');
    empty.classList.add('hidden');
    tbody.innerHTML = recent.map(u => `
      <tr>
        <td><span class="user-id-cell">${escHtml(u.userId)}</span></td>
        <td>${escHtml(u.name)}</td>
        <td>${escHtml(u.email)}</td>
        <td>${escHtml(u.phone)}</td>
        <td>${formatDate(u.createdAt)}</td>
      </tr>
    `).join('');
  }

  /* Activity */
  const activityList = document.getElementById('activity-list');
  const logs = getMyActivity();
  if (logs.length === 0) {
    activityList.innerHTML = '<li class="activity-empty">No activity recorded yet.</li>';
  } else {
    activityList.innerHTML = logs.slice(0, 8).map(log => `
      <li class="activity-item">
        <span class="activity-dot ${log.type}"></span>
        <span class="activity-text">${escHtml(log.message)}</span>
        <span class="activity-time">${timeAgo(log.time)}</span>
      </li>
    `).join('');
  }

  updateNavBadge();
}

function updateNavBadge() {
  const count = currentAccount ? getMyUsers().length : 0;
  document.getElementById('nav-user-count').textContent = count;
}

/* ════════════════════════════════════════════
   ADD USER
════════════════════════════════════════════ */
document.getElementById('add-user-form').addEventListener('submit', function(e) {
  e.preventDefault();
  if (!validateUserForm('au')) return;

  const userId = generateUserId();
  const user = {
    ownerId:   currentAccount.id,
    id:        'usr_' + Date.now().toString(36) + Math.random().toString(36).slice(2),
    userId:    userId,
    name:      val('au-name').trim(),
    email:     val('au-email').trim().toLowerCase(),
    phone:     val('au-phone').trim(),
    dob:       val('au-dob'),
    address:   val('au-address').trim(),
    createdAt: new Date().toISOString(),
    updatedAt: null,
  };

  const users = getUsers();
  users.push(user);
  saveUsers(users);

  logActivity('create', `Added user "${user.name}" (${user.userId})`);
  updateNavBadge();
  showToast(`User ${user.userId} added successfully!`, 'success');
  resetAddForm();
});

document.getElementById('au-clear-btn').addEventListener('click', resetAddForm);

function resetAddForm() {
  document.getElementById('add-user-form').reset();
  clearFormErrors('add-user-form');
}

/* ════════════════════════════════════════════
   VIEW USERS TABLE
════════════════════════════════════════════ */
function loadUsersTable(pageOverride) {
  if (pageOverride !== undefined) usersPage = pageOverride;

  const sortVal  = document.getElementById('sort-select').value;
  let   users    = getMyUsers();

  /* Sort */
  users = sortUsers(users, sortVal);

  /* Subtitle */
  document.getElementById('view-users-subtitle').textContent =
    users.length === 1 ? '1 user record' : `${users.length} user records`;

  /* Paginate */
  const total   = users.length;
  const pages   = Math.max(1, Math.ceil(total / USERS_PER_PAGE));
  if (usersPage > pages) usersPage = pages;
  const start   = (usersPage - 1) * USERS_PER_PAGE;
  const slice   = users.slice(start, start + USERS_PER_PAGE);

  const tbody  = document.getElementById('users-table-body');
  const empty  = document.getElementById('view-users-empty');
  const table  = document.getElementById('users-table');
  const pager  = document.getElementById('pagination-wrap');

  if (users.length === 0) {
    table.classList.add('hidden');
    empty.classList.remove('hidden');
    pager.innerHTML = '';
    return;
  }

  table.classList.remove('hidden');
  empty.classList.add('hidden');

  tbody.innerHTML = slice.map(u => `
    <tr>
      <td><span class="user-id-cell">${escHtml(u.userId)}</span></td>
      <td>${escHtml(u.name)}</td>
      <td>${escHtml(u.email)}</td>
      <td>${escHtml(u.phone)}</td>
      <td>${escHtml(u.dob ? formatDOB(u.dob) : '—')}</td>
      <td>${formatDate(u.createdAt)}</td>
      <td>
        <div class="table-actions">
          <button class="action-btn view-btn" data-id="${u.id}" title="View details" aria-label="View ${escHtml(u.name)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button class="action-btn edit-btn" data-id="${u.id}" title="Edit user" aria-label="Edit ${escHtml(u.name)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="action-btn del-btn" data-id="${u.id}" title="Delete user" aria-label="Delete ${escHtml(u.name)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </div>
      </td>
    </tr>
  `).join('');

  /* Pagination */
  renderPagination(pager, usersPage, pages, (p) => loadUsersTable(p));
}

/* Sort handler */
document.getElementById('sort-select').addEventListener('change', () => {
  loadUsersTable(1);
});

/* Row action delegation for all tables */
document.addEventListener('click', function(e) {
  const viewBtn = e.target.closest('.view-btn');
  const editBtn = e.target.closest('.edit-btn');
  const delBtn  = e.target.closest('.del-btn');

  if (viewBtn) {
    const id   = viewBtn.dataset.id;
    const user = findUser(id);
    if (user) openDetailModal(user);
  }

  if (editBtn) {
    const id = editBtn.dataset.id;
    navigateTo('edit-user');
    setTimeout(() => openEditForm(id), 50);
  }

  if (delBtn) {
    const id   = delBtn.dataset.id;
    const user = findUser(id);
    if (user) openDeleteModal(id, user.name);
  }
});

/* ════════════════════════════════════════════
   EDIT USER
════════════════════════════════════════════ */
function loadEditList() {
  const users = getMyUsers().sort((a, b) => a.name.localeCompare(b.name));
  const wrap  = document.getElementById('edit-select-wrap');
  const form  = document.getElementById('edit-form-wrap');
  const list  = document.getElementById('edit-user-list');
  const empty = document.getElementById('edit-empty');

  form.classList.add('hidden');
  wrap.classList.remove('hidden');

  if (users.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  list.innerHTML = users.map(u => `
    <div class="user-select-item" data-edit-id="${u.id}" tabindex="0" role="button" aria-label="Edit ${escHtml(u.name)}">
      <div class="user-select-avatar">${u.name.charAt(0).toUpperCase()}</div>
      <div class="user-select-info">
        <div class="user-select-name">${escHtml(u.name)}</div>
        <div class="user-select-meta">${escHtml(u.userId)} · ${escHtml(u.email)}</div>
      </div>
      <div class="user-select-action">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
      </div>
    </div>
  `).join('');

  /* Keyboard support */
  list.querySelectorAll('[data-edit-id]').forEach(item => {
    item.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openEditForm(item.dataset.editId);
      }
    });
  });
}

document.getElementById('edit-user-list').addEventListener('click', function(e) {
  const item = e.target.closest('[data-edit-id]');
  if (item) openEditForm(item.dataset.editId);
});

function openEditForm(id) {
  const user = findUser(id);
  if (!user) { showToast('User not found.', 'error'); return; }

  editTargetId = id;
  document.getElementById('edit-select-wrap').classList.add('hidden');
  const form = document.getElementById('edit-form-wrap');
  form.classList.remove('hidden');

  /* Pre-fill */
  document.getElementById('eu-id').value      = user.id;
  document.getElementById('eu-name').value    = user.name;
  document.getElementById('eu-email').value   = user.email;
  document.getElementById('eu-phone').value   = user.phone;
  document.getElementById('eu-dob').value     = user.dob || '';
  document.getElementById('eu-address').value = user.address || '';
  document.getElementById('edit-user-id-badge').textContent = user.userId;
  clearFormErrors('edit-user-form');
}

document.getElementById('edit-back-btn').addEventListener('click', function() {
  document.getElementById('edit-form-wrap').classList.add('hidden');
  document.getElementById('edit-select-wrap').classList.remove('hidden');
  editTargetId = null;
});

document.getElementById('eu-cancel-btn').addEventListener('click', function() {
  document.getElementById('edit-form-wrap').classList.add('hidden');
  document.getElementById('edit-select-wrap').classList.remove('hidden');
  editTargetId = null;
});

document.getElementById('edit-user-form').addEventListener('submit', function(e) {
  e.preventDefault();
  if (!validateUserForm('eu')) return;

  const id    = document.getElementById('eu-id').value;
  const users = getUsers();
  const idx   = users.findIndex(u => u.id === id && u.ownerId === currentAccount.id);

  if (idx === -1) { showToast('User record not found.', 'error'); return; }

  const updated = {
    ...users[idx],
    name:      val('eu-name').trim(),
    email:     val('eu-email').trim().toLowerCase(),
    phone:     val('eu-phone').trim(),
    dob:       val('eu-dob'),
    address:   val('eu-address').trim(),
    updatedAt: new Date().toISOString(),
  };

  users[idx] = updated;
  saveUsers(users);
  logActivity('update', `Updated user "${updated.name}" (${updated.userId})`);
  showToast('User updated successfully!', 'success');
  updateNavBadge();

  /* Return to list */
  document.getElementById('edit-form-wrap').classList.add('hidden');
  document.getElementById('edit-select-wrap').classList.remove('hidden');
  loadEditList();
  editTargetId = null;
});

/* ════════════════════════════════════════════
   DELETE USER
════════════════════════════════════════════ */
function loadDeleteList() {
  const users = getMyUsers().sort((a, b) => a.name.localeCompare(b.name));
  const list  = document.getElementById('delete-user-list');
  const empty = document.getElementById('delete-empty');

  if (users.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  list.innerHTML = users.map(u => `
    <div class="user-select-item delete-item" data-del-id="${u.id}" tabindex="0" role="button" aria-label="Delete ${escHtml(u.name)}">
      <div class="user-select-avatar">${u.name.charAt(0).toUpperCase()}</div>
      <div class="user-select-info">
        <div class="user-select-name">${escHtml(u.name)}</div>
        <div class="user-select-meta">${escHtml(u.userId)} · ${escHtml(u.email)}</div>
      </div>
      <div class="user-select-action">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('[data-del-id]').forEach(item => {
    item.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const user = findUser(item.dataset.delId);
        if (user) openDeleteModal(item.dataset.delId, user.name);
      }
    });
  });
}

document.getElementById('delete-user-list').addEventListener('click', function(e) {
  const item = e.target.closest('[data-del-id]');
  if (!item) return;
  const user = findUser(item.dataset.delId);
  if (user) openDeleteModal(item.dataset.delId, user.name);
});

function openDeleteModal(id, name) {
  deleteTargetId = id;
  document.getElementById('delete-modal-text').textContent =
    `Are you sure you want to delete "${name}"? This action cannot be undone.`;
  document.getElementById('delete-modal').classList.remove('hidden');
}

document.getElementById('delete-cancel-btn').addEventListener('click', closeDeleteModal);
document.getElementById('delete-modal').addEventListener('click', function(e) {
  if (e.target === this) closeDeleteModal();
});

function closeDeleteModal() {
  document.getElementById('delete-modal').classList.add('hidden');
  deleteTargetId = null;
}

document.getElementById('delete-confirm-btn').addEventListener('click', function() {
  if (!deleteTargetId) return;
  const users = getUsers();
  const user  = users.find(u => u.id === deleteTargetId && u.ownerId === currentAccount.id);

  if (!user) {
    showToast('User not found.', 'error');
    closeDeleteModal();
    return;
  }

  const remaining = users.filter(u => !(u.id === deleteTargetId && u.ownerId === currentAccount.id));
  saveUsers(remaining);
  logActivity('delete', `Deleted user "${user.name}" (${user.userId})`);
  showToast(`User "${user.name}" deleted.`, 'success');
  updateNavBadge();
  closeDeleteModal();

  /* Refresh whichever view is showing */
  if (currentView === 'delete-user') loadDeleteList();
  if (currentView === 'view-users')  loadUsersTable();
  if (currentView === 'dashboard')   loadDashboard();
  if (currentView === 'edit-user')   loadEditList();
});

/* ════════════════════════════════════════════
   DETAIL MODAL
════════════════════════════════════════════ */
function openDetailModal(user) {
  const grid = document.getElementById('detail-modal-content');
  grid.innerHTML = `
    <div class="detail-field"><label>User ID</label><span>${escHtml(user.userId)}</span></div>
    <div class="detail-field"><label>Full Name</label><span>${escHtml(user.name)}</span></div>
    <div class="detail-field"><label>Email</label><span>${escHtml(user.email)}</span></div>
    <div class="detail-field"><label>Phone</label><span>${escHtml(user.phone)}</span></div>
    <div class="detail-field"><label>Date of Birth</label><span>${user.dob ? escHtml(formatDOB(user.dob)) : '—'}</span></div>
    <div class="detail-field"><label>Added</label><span>${formatDate(user.createdAt)}</span></div>
    <div class="detail-field" style="grid-column:1/-1"><label>Address</label><span>${escHtml(user.address || '—')}</span></div>
    ${user.updatedAt ? `<div class="detail-field" style="grid-column:1/-1"><label>Last Updated</label><span>${formatDate(user.updatedAt)}</span></div>` : ''}
  `;
  document.getElementById('detail-modal').classList.remove('hidden');
}

document.getElementById('detail-modal-close').addEventListener('click', function() {
  document.getElementById('detail-modal').classList.add('hidden');
});
document.getElementById('detail-modal').addEventListener('click', function(e) {
  if (e.target === this) this.classList.add('hidden');
});

/* ════════════════════════════════════════════
   PROFILE SETTINGS
════════════════════════════════════════════ */
function loadProfile() {
  document.getElementById('pf-name').value  = currentAccount.name;
  document.getElementById('pf-email').value = currentAccount.email;
  clearFormErrors('profile-form');
  clearFormErrors('password-form');
}

document.getElementById('profile-form').addEventListener('submit', function(e) {
  e.preventDefault();
  clearFormErrors('profile-form');

  const name  = val('pf-name').trim();
  const email = val('pf-email').trim().toLowerCase();

  let valid = true;
  if (!name) {
    setErr('pf-name-err', 'Name is required.');
    setInvalid('pf-name');
    valid = false;
  }
  if (!email || !validEmail(email)) {
    setErr('pf-email-err', 'Valid email is required.');
    setInvalid('pf-email');
    valid = false;
  }
  if (!valid) return;

  /* Check email duplicate (excluding self) */
  const accounts = getAccounts();
  if (accounts.find(a => a.email === email && a.id !== currentAccount.id)) {
    setErr('pf-email-err', 'That email is already used by another account.');
    return;
  }

  const idx = accounts.findIndex(a => a.id === currentAccount.id);
  if (idx === -1) return;

  accounts[idx].name  = name;
  accounts[idx].email = email;
  saveAccounts(accounts);
  currentAccount = accounts[idx];
  localStorage.setItem(LS.SESSION, JSON.stringify({ id: currentAccount.id }));

  updateSidebarUser();
  showToast('Profile updated successfully!', 'success');
});

document.getElementById('password-form').addEventListener('submit', function(e) {
  e.preventDefault();
  clearFormErrors('password-form');

  const current  = val('pw-current');
  const newPw    = val('pw-new');
  const confirm  = val('pw-confirm');

  let valid = true;
  if (!current) {
    setErr('pw-current-err', 'Enter your current password.');
    setInvalid('pw-current');
    valid = false;
  } else if (current !== currentAccount.password) {
    setErr('pw-current-err', 'Current password is incorrect.');
    setInvalid('pw-current');
    valid = false;
  }
  if (!newPw || newPw.length < 6) {
    setErr('pw-new-err', 'New password must be at least 6 characters.');
    setInvalid('pw-new');
    valid = false;
  }
  if (!confirm) {
    setErr('pw-confirm-err', 'Please confirm your new password.');
    setInvalid('pw-confirm');
    valid = false;
  } else if (newPw !== confirm) {
    setErr('pw-confirm-err', 'Passwords do not match.');
    setInvalid('pw-confirm');
    valid = false;
  }
  if (!valid) return;

  const accounts = getAccounts();
  const idx      = accounts.findIndex(a => a.id === currentAccount.id);
  if (idx === -1) return;

  accounts[idx].password = newPw;
  saveAccounts(accounts);
  currentAccount = accounts[idx];

  document.getElementById('password-form').reset();
  showToast('Password changed successfully!', 'success');
});

/* ════════════════════════════════════════════
   GLOBAL SEARCH
════════════════════════════════════════════ */
const searchInput  = document.getElementById('global-search');
const clearSearch  = document.getElementById('clear-search');
let   searchTimer  = null;

searchInput.addEventListener('input', function() {
  const q = this.value.trim();
  clearSearch.classList.toggle('hidden', q.length === 0);

  clearTimeout(searchTimer);
  if (q.length === 0) {
    if (currentView === 'search-results') navigateTo('dashboard');
    return;
  }
  searchTimer = setTimeout(() => runSearch(q), 220);
});

clearSearch.addEventListener('click', function() {
  searchInput.value = '';
  clearSearch.classList.add('hidden');
  if (currentView === 'search-results') navigateTo('dashboard');
});

document.getElementById('clear-search-btn-view').addEventListener('click', function() {
  searchInput.value = '';
  clearSearch.classList.add('hidden');
  navigateTo('dashboard');
});

function runSearch(q) {
  const lower = q.toLowerCase();
  const users = getMyUsers().filter(u =>
    u.name.toLowerCase().includes(lower)   ||
    u.email.toLowerCase().includes(lower)  ||
    u.phone.toLowerCase().includes(lower)  ||
    u.userId.toLowerCase().includes(lower) ||
    (u.address && u.address.toLowerCase().includes(lower))
  );

  document.getElementById('search-result-subtitle').textContent =
    `Showing ${users.length} result${users.length !== 1 ? 's' : ''} for "${q}"`;

  const tbody = document.getElementById('search-table-body');
  const empty = document.getElementById('search-empty');
  const table = document.getElementById('search-table');

  if (users.length === 0) {
    table.classList.add('hidden');
    empty.classList.remove('hidden');
  } else {
    table.classList.remove('hidden');
    empty.classList.add('hidden');
    tbody.innerHTML = users.map(u => `
      <tr>
        <td><span class="user-id-cell">${escHtml(u.userId)}</span></td>
        <td>${highlightMatch(escHtml(u.name), lower)}</td>
        <td>${highlightMatch(escHtml(u.email), lower)}</td>
        <td>${highlightMatch(escHtml(u.phone), lower)}</td>
        <td>${escHtml(u.dob ? formatDOB(u.dob) : '—')}</td>
        <td>${formatDate(u.createdAt)}</td>
        <td>
          <div class="table-actions">
            <button class="action-btn view-btn" data-id="${u.id}" title="View">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button class="action-btn edit-btn" data-id="${u.id}" title="Edit">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="action-btn del-btn" data-id="${u.id}" title="Delete">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  /* Switch to search results view without updating nav active state */
  document.querySelectorAll('.view').forEach(s => s.classList.remove('active'));
  document.getElementById('view-search-results').classList.add('active');
  currentView = 'search-results';
}

function highlightMatch(text, q) {
  if (!q) return text;
  const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return text.replace(re, '<mark style="background:#FEF9C3;border-radius:2px;padding:0 1px;">$1</mark>');
}

/* ════════════════════════════════════════════
   DARK MODE
════════════════════════════════════════════ */
(function initTheme() {
  const saved = localStorage.getItem(LS.THEME) || 'light';
  document.documentElement.setAttribute('data-theme', saved);
})();

document.getElementById('theme-toggle').addEventListener('click', function() {
  const current = document.documentElement.getAttribute('data-theme');
  const next    = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(LS.THEME, next);
});

/* ════════════════════════════════════════════
   MOBILE SIDEBAR
════════════════════════════════════════════ */
document.getElementById('hamburger').addEventListener('click', openMobileSidebar);
document.getElementById('sidebar-close').addEventListener('click', closeMobileSidebar);
document.getElementById('sidebar-overlay').addEventListener('click', closeMobileSidebar);

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebar-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('active');
  document.body.style.overflow = '';
}

/* ════════════════════════════════════════════
   TOAST NOTIFICATIONS
════════════════════════════════════════════ */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast     = document.createElement('div');
  toast.className = `toast ${type}`;

  const iconMap = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>',
    error:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    info:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>',
  };

  toast.innerHTML = `
    <div class="toast-icon">${iconMap[type] || iconMap.info}</div>
    <span class="toast-text">${escHtml(message)}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    toast.addEventListener('animationend', () => toast.remove());
  }, 3200);
}

/* ════════════════════════════════════════════
   PAGINATION HELPER
════════════════════════════════════════════ */
function renderPagination(container, current, total, onPage) {
  if (total <= 1) { container.innerHTML = ''; return; }

  let html = '';

  /* Prev */
  html += `<button class="page-btn" ${current <= 1 ? 'disabled' : ''} data-page="${current - 1}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="15 18 9 12 15 6"/></svg>
  </button>`;

  /* Page numbers */
  const pages = [];
  if (total <= 7) {
    for (let i = 1; i <= total; i++) pages.push(i);
  } else {
    pages.push(1);
    if (current > 3) pages.push('…');
    for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
    if (current < total - 2) pages.push('…');
    pages.push(total);
  }

  pages.forEach(p => {
    if (p === '…') {
      html += `<span class="page-btn" style="pointer-events:none;border:none;color:var(--text-secondary)">…</span>`;
    } else {
      html += `<button class="page-btn ${p === current ? 'active' : ''}" data-page="${p}">${p}</button>`;
    }
  });

  /* Next */
  html += `<button class="page-btn" ${current >= total ? 'disabled' : ''} data-page="${current + 1}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="9 18 15 12 9 6"/></svg>
  </button>`;

  container.innerHTML = html;
  container.querySelectorAll('.page-btn[data-page]').forEach(btn => {
    btn.addEventListener('click', function() {
      onPage(parseInt(this.dataset.page, 10));
    });
  });
}

/* ════════════════════════════════════════════
   PASSWORD TOGGLE
════════════════════════════════════════════ */
document.addEventListener('click', function(e) {
  const btn = e.target.closest('.toggle-password');
  if (!btn) return;
  const target = document.getElementById(btn.dataset.target);
  if (!target) return;
  const isHidden = target.type === 'password';
  target.type = isHidden ? 'text' : 'password';
  const icon  = btn.querySelector('.eye-icon');
  if (!icon) return;
  if (isHidden) {
    icon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
  } else {
    icon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
  }
});

/* ════════════════════════════════════════════
   FORM VALIDATION
════════════════════════════════════════════ */
function validateUserForm(prefix) {
  clearFormErrors(prefix + '-name');
  clearErrEl(prefix + '-name-err');
  clearErrEl(prefix + '-email-err');
  clearErrEl(prefix + '-phone-err');
  clearErrEl(prefix + '-dob-err');
  clearErrEl(prefix + '-address-err');

  const name    = val(prefix + '-name').trim();
  const email   = val(prefix + '-email').trim();
  const phone   = val(prefix + '-phone').trim();
  const dob     = val(prefix + '-dob');
  const address = val(prefix + '-address').trim();

  let valid = true;

  if (!name) {
    setErr(prefix + '-name-err', 'Full name is required.');
    setInvalid(prefix + '-name');
    valid = false;
  }
  if (!email) {
    setErr(prefix + '-email-err', 'Email address is required.');
    setInvalid(prefix + '-email');
    valid = false;
  } else if (!validEmail(email)) {
    setErr(prefix + '-email-err', 'Enter a valid email address.');
    setInvalid(prefix + '-email');
    valid = false;
  }
  if (!phone) {
    setErr(prefix + '-phone-err', 'Phone number is required.');
    setInvalid(prefix + '-phone');
    valid = false;
  }
  if (!dob) {
    setErr(prefix + '-dob-err', 'Date of birth is required.');
    setInvalid(prefix + '-dob');
    valid = false;
  }
  if (!address) {
    setErr(prefix + '-address-err', 'Address is required.');
    setInvalid(prefix + '-address');
    valid = false;
  }

  return valid;
}

/* ════════════════════════════════════════════
   UTILITY FUNCTIONS
════════════════════════════════════════════ */
function val(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}

function setErr(id, msg) {
  const el = document.getElementById(id);
  if (el) el.textContent = msg;
}

function clearErrEl(id) {
  const el = document.getElementById(id);
  if (el) el.textContent = '';
}

function setInvalid(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('invalid');
}

function clearFormErrors(formIdOrPrefix) {
  /* Accept form id OR a prefix string */
  const formEl = document.getElementById(formIdOrPrefix);
  if (formEl) {
    formEl.querySelectorAll('.field-error').forEach(el => el.textContent = '');
    formEl.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
  } else {
    /* treat as prefix */
    document.querySelectorAll(`[id^="${formIdOrPrefix}-"][id$="-err"]`).forEach(el => el.textContent = '');
    document.querySelectorAll(`.invalid`).forEach(el => el.classList.remove('invalid'));
  }
}

/* Remove invalid styling on input focus */
document.addEventListener('focus', function(e) {
  if (e.target.tagName === 'INPUT') {
    e.target.classList.remove('invalid');
  }
}, true);

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function escHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDOB(dobStr) {
  if (!dobStr) return '—';
  const [y, m, d] = dobStr.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d} ${months[parseInt(m, 10) - 1]} ${y}`;
}

function timeAgo(isoStr) {
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins  = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7)  return `${days}d ago`;
  return formatDate(isoStr);
}

function findUser(id) {
  return getUsers().find(u => u.id === id && u.ownerId === currentAccount.id) || null;
}

function sortUsers(users, mode) {
  const sorted = [...users];
  switch (mode) {
    case 'name-asc':  sorted.sort((a, b) => a.name.localeCompare(b.name)); break;
    case 'name-desc': sorted.sort((a, b) => b.name.localeCompare(a.name)); break;
    case 'date-asc':  sorted.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); break;
    case 'date-desc': sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); break;
    case 'id-asc':    sorted.sort((a, b) => a.userId.localeCompare(b.userId)); break;
    default:          sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  return sorted;
}

/* ════════════════════════════════════════════
   KEYBOARD SHORTCUTS
════════════════════════════════════════════ */
document.addEventListener('keydown', function(e) {
  /* Escape closes modals */
  if (e.key === 'Escape') {
    document.getElementById('delete-modal').classList.add('hidden');
    document.getElementById('detail-modal').classList.add('hidden');
    closeMobileSidebar();
  }
});

/* ════════════════════════════════════════════
   BOOT
════════════════════════════════════════════ */
initAuth();
