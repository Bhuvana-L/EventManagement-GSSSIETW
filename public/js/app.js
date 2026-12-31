
/* ================================================================
   GSSSIETW – Venue Booking & Event Management System
   Frontend SPA – Vanilla JS + Bootstrap 5
   ================================================================ */

// ---- Global State ----
let authToken   = localStorage.getItem('token') || null;
let currentRole = localStorage.getItem('role')  || null;
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');
let modalInstance = null;


document.addEventListener('DOMContentLoaded', () => {
  modalInstance = new bootstrap.Modal(document.getElementById('dynamicModal'));

  // Password visibility toggle
  document.getElementById('toggleLoginPass')?.addEventListener('click', () => {
    const inp = document.getElementById('loginPassword');
    const icon = document.querySelector('#toggleLoginPass i');

    if (inp.type === 'password') {
      inp.type = 'text';
      icon.className = 'bi bi-eye-slash';
    } else {
      inp.type = 'password';
      icon.className = 'bi bi-eye';
    }
  });
  document.querySelectorAll('[data-coordinator-list] input').forEach(el => {
    el.addEventListener('input', debounce(_liveUpdatePoster, 500));
  });

  // Restore the previous session after page refresh
  const savedToken = localStorage.getItem('token');
  const savedRole = localStorage.getItem('role');
  const savedUser = localStorage.getItem('user');

  if (savedToken && savedRole && savedUser) {
    try {
      authToken = savedToken;
      currentRole = savedRole;
      currentUser = JSON.parse(savedUser);

      if (currentUser && MENUS[currentRole]) {
        initDashboard();
      } else {
        throw new Error('Invalid saved session');
      }
    } catch (err) {
      authToken = null;
      currentRole = null;
      currentUser = null;
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      localStorage.removeItem('user');
    }
  }
});


// ================================================================
// UTILITY HELPERS
// ================================================================
function showToast(message, type = 'primary') {
  const container = document.getElementById('toastContainer');
  const id = 'toast-' + Date.now();
  const icons = { success: 'bi-check-circle-fill', danger: 'bi-exclamation-circle-fill',
                  warning: 'bi-exclamation-triangle-fill', primary: 'bi-info-circle-fill', info: 'bi-info-circle-fill' };
  container.insertAdjacentHTML('beforeend', `
    <div id="${id}" class="toast align-items-center text-bg-${type} border-0 show" role="alert" aria-live="assertive">
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center gap-2">
          <i class="bi ${icons[type] || icons.primary}"></i>
          <span>${message}</span>
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    </div>
  `);
  setTimeout(() => document.getElementById(id)?.remove(), 4500);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('show');
}

function openModal(title, html, size = 'modal-lg') {
  document.getElementById('dynamicModal').querySelector('.modal-dialog').className = `modal-dialog ${size} modal-dialog-scrollable`;
  document.getElementById('dynamicModalTitle').textContent = title;
  document.getElementById('dynamicModalBody').innerHTML = html;
  modalInstance.show();
}

function downloadWithAuth(url) {
  window.open(`${url}${url.includes('?') ? '&' : '?'}token=${authToken}`, '_blank');
}

function getStatusBadge(status) {
  const map = {
    'Draft':              'badge bg-secondary',
    'Published':          'badge bg-primary',
    'Registration Open':  'badge bg-success',
    'Registration Closed':'badge bg-warning text-dark',
    'Ongoing':            'badge bg-warning text-dark',
    'Completed':          'badge bg-info text-dark',
    'Cancelled':          'badge bg-danger',
    'Pending':            'badge bg-warning text-dark',
    'Approved':           'badge bg-success',
    'Rejected':           'badge bg-danger',
    'Shortlisted':        'badge bg-success',
    'Accepted':           'badge bg-primary',
    'Present':            'badge bg-success',
    'Absent':             'badge bg-danger',
    'Resolved':           'badge bg-success',
    'In Progress':        'badge bg-warning text-dark',
  };
  return `<span class="${map[status] || 'badge bg-secondary'}">${status}</span>`;
}

function loadingHTML() {
  return `<div class="loading-screen"><div class="spinner-border"></div><span>Loading...</span></div>`;
}

function emptyState(icon, msg) {
  return `<div class="empty-state"><i class="bi ${icon}"></i><p>${msg}</p></div>`;
}

// ================================================================
// AUTHENTICATION
// ================================================================
function handleRoleChange(role) {
  const signupTab = document.getElementById('signupTabItem');
  if (role === 'student') {
    signupTab.style.display = '';
  } else {
    // Teacher / Admin – hide Sign Up tab and switch back to login if on register
    signupTab.style.display = 'none';
    const registerForm = document.getElementById('registerForm');
    if (!registerForm.classList.contains('d-none')) {
      switchAuthTab('login');
    }
  }
}

function switchAuthTab(tab) {
  // Block register tab for non-students
  const role = document.getElementById('loginRole')?.value || 'student';
  if (tab === 'register' && role !== 'student') return;

  document.querySelectorAll('#authTabs .nav-link').forEach((btn, idx) => {
    const active = (tab === 'login' && idx === 0) ||
                   (tab === 'register' && idx === 1) ||
                   (tab === 'forgot' && idx === 2);
    btn.classList.toggle('active', active);
  });
  document.getElementById('loginForm').classList.toggle('d-none', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('d-none', tab !== 'register');
  document.getElementById('forgotForm').classList.toggle('d-none', tab !== 'forgot');
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';
  try {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        role:     document.getElementById('loginRole').value,
        email:    document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value
      })
    });
    authToken   = data.token;
    currentRole = data.role;
    currentUser = data.user;
    localStorage.setItem('token', authToken);
    localStorage.setItem('role', currentRole);
    localStorage.setItem('user', JSON.stringify(currentUser));
    showToast(`Welcome back, ${currentUser.name || currentUser.fullName}!`, 'success');
    initDashboard();
  } catch (err) {
    showToast(err.message, 'danger');
    btn.disabled = false; btn.innerHTML = 'Sign In to Portal';
  }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pass = document.getElementById('regPass').value;
  const conf = document.getElementById('regConfirmPass').value;
  if (pass !== conf) { showToast('Passwords do not match', 'danger'); return; }

  const btn = e.target.querySelector('button[type=submit]');
  btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creating Account...';
  try {
    const data = await apiFetch('/api/auth/student/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName:        document.getElementById('regName').value,
        usn:             document.getElementById('regUsn').value,
        email:           document.getElementById('regEmail').value,
        department:      document.getElementById('regDept').value,
        semester:        document.getElementById('regSem').value,
        phone:           document.getElementById('regPhone').value,
        password:        pass,
        confirmPassword: conf
      })
    });
    showToast(data.message || 'Registration successful! Check your email for the verification link.', 'success');
    switchAuthTab('login');
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-person-check me-1"></i>Create Student Account';
  }
});

document.getElementById('requestResetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/api/auth/forgot-password', {
      method: 'POST', body: JSON.stringify({ email: document.getElementById('forgotEmail').value })
    });
    showToast(data.message, 'success');
  } catch (err) { showToast(err.message, 'danger'); }
});

document.getElementById('confirmResetForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const data = await apiFetch('/api/auth/reset-password', {
      method: 'POST', body: JSON.stringify({
        token:       document.getElementById('resetTokenInput').value,
        newPassword: document.getElementById('newResetPassword').value
      })
    });
    showToast(data.message, 'success');
    switchAuthTab('login');
  } catch (err) { showToast(err.message, 'danger'); }
});

function logout() {
  localStorage.clear();

  authToken = null;
  currentRole = null;
  currentUser = null;

  // Reset login button
  const loginBtn = document.querySelector('#loginForm button[type="submit"]');

  if (loginBtn) {
    loginBtn.disabled = false;
    loginBtn.innerHTML = 'Sign In to Portal';
  }

  // Clear login fields
  document.getElementById('loginForm')?.reset();

  // Return to login page
  document.getElementById('dashboardView').classList.add('d-none');
  document.getElementById('authView').classList.remove('d-none');
}

// ================================================================
// DASHBOARD INITIALIZATION
// ================================================================
const MENUS = {
  admin: [
    { label: 'OVERVIEW',      items: [
      { id: 'admin-overview',  label: 'Analytics Dashboard',  icon: 'bi-speedometer2' },
    ]},
    { label: 'MANAGEMENT',    items: [
      { id: 'admin-teachers',  label: 'Teacher Management',   icon: 'bi-person-badge' },
      { id: 'admin-venues',    label: 'Venue Management',      icon: 'bi-building' },
      { id: 'admin-bookings',  label: 'Venue Bookings',        icon: 'bi-calendar-check' },
      { id: 'admin-events',    label: 'Event Monitoring',      icon: 'bi-calendar-event' },
      { id: 'admin-students',  label: 'Student Directory',     icon: 'bi-people' },
    ]},
    { label: 'SUPPORT',       items: [
      { id: 'admin-issues',    label: 'Issue Resolution',      icon: 'bi-exclamation-triangle' },
    ]}
  ],
  teacher: [
    { label: 'OVERVIEW',      items: [
      { id: 'teacher-overview',       label: 'My Dashboard',           icon: 'bi-grid-1x2' },
    ]},
    { label: 'VENUE & EVENTS',items: [
      { id: 'teacher-view-venues',    label: 'View All Venues',         icon: 'bi-building-check' },
      { id: 'teacher-venues',         label: 'Venue Availability',      icon: 'bi-calendar-check' },
      { id: 'teacher-create-event',   label: 'Create New Event',        icon: 'bi-calendar-plus' },
      { id: 'teacher-events',         label: 'My Events',               icon: 'bi-collection' },
    ]},
    { label: 'REPORTS',       items: [
      { id: 'teacher-feedback-report', label: 'Feedback Report', icon: 'bi-chat-square-text' },
      { id: 'teacher-event-report', label: 'Event Report', icon: 'bi-file-earmark-bar-graph' },
    ]},
    { label: 'PARTICIPANTS',  items: [
      { id: 'teacher-participants',   label: 'Shortlist & Attendance',  icon: 'bi-person-check' },
      { id: 'teacher-feedback',       label: 'Feedback Reports',        icon: 'bi-bar-chart-line' },
      { id: 'teacher-student-lookup', label: 'Student Event Lookup',    icon: 'bi-search' },
    ]},
    { label: 'SUPPORT',       items: [
      { id: 'shared-issues',          label: 'Report an Issue',         icon: 'bi-life-preserver' },
    ]}
  ],
  student: [
    { label: 'OVERVIEW',      items: [
      { id: 'student-overview',       label: 'My Dashboard',            icon: 'bi-house-door' },
    ]},
    { label: 'EVENTS',        items: [
      { id: 'student-browse',         label: 'Browse Events',           icon: 'bi-compass' },
      { id: 'student-registrations',  label: 'My Registrations',        icon: 'bi-ticket-perforated' },
    ]},
    { label: 'ATTENDANCE',    items: [
      { id: 'student-qr',             label: 'QR Code Attendance',       icon: 'bi-qr-code-scan' },
    ]},
    { label: 'CERTIFICATES',  items: [
      { id: 'student-certificates',   label: 'Feedback & Certificates', icon: 'bi-award' },
    ]},
    { label: 'PROFILE',       items: [
      { id: 'student-profile',        label: 'My Profile',               icon: 'bi-person-circle' },
      { id: 'shared-issues',          label: 'Help & Complaints',        icon: 'bi-chat-left-text' },
    ]}
  ]
};


function initDashboard() {
  document.getElementById('authView').classList.add('d-none');
  document.getElementById('dashboardView').classList.remove('d-none');

  const displayName = currentUser.name || currentUser.fullName || 'User';
  const displaySub = currentUser.usn || currentUser.teacherId || currentUser.email || '';

  document.getElementById('topbarUserName').textContent = displayName;
  document.getElementById('topbarUserSub').textContent = displaySub;

  document.getElementById('sidebarUserName').textContent = displayName;
  document.getElementById('sidebarUserRole').textContent =
    currentRole.charAt(0).toUpperCase() + currentRole.slice(1);
  document.getElementById('sidebarAvatar').textContent =
    displayName.charAt(0).toUpperCase();

  const nav = document.getElementById('sidebarNav');
  const groups = MENUS[currentRole] || [];
  let navHtml = '';

  groups.forEach(group => {
    navHtml += `<div class="sidebar-section-label">${group.label}</div>`;

    group.items.forEach(item => {
      navHtml += `<button class="nav-item-btn" data-section="${item.id}"
        onclick="navigate('${item.id}', this)">
        <i class="bi ${item.icon}"></i><span>${item.label}</span>
      </button>`;
    });
  });

  nav.innerHTML = navHtml;

  loadNotifications();

  // Restore last visited section for this role
  const savedSection = localStorage.getItem(`lastSection_${currentRole}`);

  const allItems = groups.flatMap(group => group.items);
  const sectionExists = allItems.some(item => item.id === savedSection);

  const firstItem = groups[0]?.items[0];
  const targetSection = sectionExists ? savedSection : firstItem?.id;

  if (targetSection) {
    const activeButton = document.querySelector(
      `[data-section="${targetSection}"]`
    );

    if (activeButton) {
      activeButton.classList.add('active');
      document.getElementById('pageTitle').textContent =
        activeButton.querySelector('span')?.textContent || targetSection;
    }

    navigate(targetSection);
  }
}


async function loadNotifications() {
  try {
    const data = await apiFetch('/api/shared/notifications');
    const unread = data.notifications.filter(n => !n.isRead).length;
    const badge = document.getElementById('notifBadge');
    badge.textContent = unread;
    badge.classList.toggle('d-none', unread === 0);

    const items = document.getElementById('notifItems');
    if (!data.notifications.length) {
      items.innerHTML = '<div class="p-3 text-center text-muted small">No notifications yet.</div>';
      return;
    }
    items.innerHTML = data.notifications.map(n => `
      <div class="notif-item ${n.isRead ? '' : 'unread'}">
        <div class="notif-item-title">${n.title}</div>
        <div class="notif-item-msg">${n.message}</div>
      </div>
    `).join('');
  } catch (_) {}
}

async function markNotificationsRead() {
  try {
    await apiFetch('/api/shared/notifications/mark-read', { method: 'PUT' });
    document.getElementById('notifBadge').classList.add('d-none');
  } catch (_) {}
}


function navigate(sectionId, btnEl = null) {
  if (['teacher-feedback-report', 'teacher-event-report'].includes(sectionId) && currentRole !== 'teacher') {
    document.getElementById('mainContentArea').innerHTML = '<div class="alert alert-danger">You are not authorized to view this report.</div>';
    return;
  }

  if (btnEl) {
    document.querySelectorAll('.nav-item-btn').forEach(b => b.classList.remove('active'));
    btnEl.classList.add('active');
    document.getElementById('pageTitle').textContent =
      btnEl.querySelector('span')?.textContent || sectionId;

    if (window.innerWidth < 992) {
      document.getElementById('sidebar').classList.remove('show');
    }
  }

  // Remember the last visited section
  if (currentRole) {
    localStorage.setItem(`lastSection_${currentRole}`, sectionId);
  }

  const area = document.getElementById('mainContentArea');
  area.innerHTML = loadingHTML();

  const routes = {
    'admin-overview': renderAdminOverview,
    'admin-teachers': renderAdminTeachers,
    'admin-venues': renderAdminVenues,
    'admin-bookings': renderAdminBookings,
    'admin-events': renderAdminEvents,
    'admin-students': renderAdminStudents,
    'admin-issues': renderAdminIssues,
    'teacher-overview': renderTeacherOverview,
    'teacher-view-venues': renderTeacherViewVenues,
    'teacher-venues': renderTeacherVenues,
    'teacher-create-event': renderTeacherCreateEvent,
    'teacher-events': renderTeacherEvents,
    'teacher-feedback-report': renderAdminFeedbackReport,
    'teacher-event-report': renderAdminEventReport,
    'teacher-participants': renderTeacherParticipants,
    'teacher-feedback': renderTeacherFeedback,
    'teacher-student-lookup': renderTeacherStudentLookup,
    'student-overview': renderStudentOverview,
    'student-browse': renderStudentBrowse,
    'student-registrations': renderStudentRegistrations,
    'student-qr': renderStudentQR,
    'student-certificates': renderStudentCertificates,
    'student-profile': renderStudentProfile,
    'shared-issues': renderSharedIssues
  };

  if (routes[sectionId]) routes[sectionId](area);
}

// ================================================================
// 1 --€ ADMIN SECTIONS
// ================================================================
async function renderAdminOverview(area) {
  try {
    const { cards, charts } = await apiFetch('/api/admin/overview');

    const cardDefs = [
      { label: 'Total Venues',       val: cards.totalVenues,          icon: 'bi-building',           cls: 'stat-icon-purple' },
      { label: 'Total Bookings',     val: cards.totalBookings,        icon: 'bi-calendar-check',      cls: 'stat-icon-blue'   },
      { label: 'Booked Venues',      val: cards.currentlyBookedVenues,icon: 'bi-lock-fill',           cls: 'stat-icon-gold'   },
      { label: 'Available Venues',   val: cards.availableVenues,      icon: 'bi-check-circle-fill',   cls: 'stat-icon-green'  },
      { label: 'Events Completed',   val: cards.totalEventsCompleted, icon: 'bi-trophy-fill',         cls: 'stat-icon-red'    },
      { label: 'Upcoming Events',    val: cards.upcomingEvents,       icon: 'bi-calendar-event-fill', cls: 'stat-icon-purple' },
      { label: 'Scheduled Events',   val: cards.scheduledEvents,      icon: 'bi-clock-history',       cls: 'stat-icon-blue'   },
      { label: 'Registered Students',val: cards.totalStudents,        icon: 'bi-mortarboard-fill',    cls: 'stat-icon-green'  },
      { label: 'Total Teachers',     val: cards.totalTeachers,        icon: 'bi-person-workspace',    cls: 'stat-icon-teal'   }
    ];

    area.innerHTML = `
      <div class="row g-3 mb-4">
        ${cardDefs.map(c => `
          <div class="col-6 col-md-4 col-xl-3">
            <div class="stat-card">
              <div>
                <div class="stat-card-label">${c.label}</div>
                <div class="stat-card-value">${c.val}</div>
              </div>
              <div class="stat-icon ${c.cls}"><i class="bi ${c.icon}"></i></div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="row g-3">
        <div class="col-lg-6">
          <div class="panel-card">
            <div class="panel-card-title"><i class="bi bi-graph-up text-primary"></i>Monthly Events Conducted</div>
            <div style="height: 180px; position: relative;">
  <canvas id="chartMonthly"></canvas>
</div>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="panel-card">
            <div class="panel-card-title"><i class="bi bi-pie-chart text-danger"></i>Venue Booking Status</div>
<div style="height: 180px; position: relative;">
  <canvas id="chartBookings"></canvas>
</div>          </div>
        </div>
        <div class="col-lg-6">
          <div class="panel-card">
            <div class="panel-card-title"><i class="bi bi-bar-chart text-primary"></i>Top Event Registrations</div>
<div style="height: 180px; position: relative;">
  <canvas id="chartRegs"></canvas>
</div>          </div>
        </div>
        <div class="col-lg-6">
          <div class="panel-card">
            <div class="panel-card-title"><i class="bi bi-bar-chart-fill" style="color:var(--gold);"></i>Most Used Venues</div>
<div style="height: 180px; position: relative;">
  <canvas id="chartVenues"></canvas>
</div>          </div>
        </div>
      </div>
    `;

    // Chart defaults
    const chartDefaults = { responsive: true, plugins: { legend: { labels: { font: { family: 'Inter', size: 12 } } } } };
    Chart.defaults.maintainAspectRatio = false;
    new Chart(document.getElementById('chartMonthly'), {
      type: 'line',
      data: {
        labels: Object.keys(charts.monthlyEvents),
        datasets: [{ label: 'Events', data: Object.values(charts.monthlyEvents),
          borderColor: '#7B1FA2', tension: 0.35, fill: true,
          backgroundColor: 'rgba(123,31,162,0.08)', pointBackgroundColor: '#7B1FA2' }]
      },
      options: { ...chartDefaults, scales: { y: { beginAtZero: true, grid: { color: '#F3E5F5' } } } }
    });

    new Chart(document.getElementById('chartBookings'), {
      type: 'doughnut',
      data: {
        labels: charts.bookingStats.map(b => b._id),
        datasets: [{ data: charts.bookingStats.map(b => b.count),
          backgroundColor: ['#4CAF50','#F57F17','#E53935','#9E9E9E'],
          borderWidth: 2, borderColor: '#fff' }]
      },
      options: { ...chartDefaults, cutout: '60%' }
    });

    new Chart(document.getElementById('chartRegs'), {
      type: 'bar',
      data: {
        labels: charts.regStats.map(r => r.title.length > 20 ? r.title.substring(0, 20) + '...' : r.title),
        datasets: [{ label: 'Registrations', data: charts.regStats.map(r => r.count),
          backgroundColor: '#7B1FA2', borderRadius: 6 }]
      },
      options: { ...chartDefaults, scales: { y: { beginAtZero: true, grid: { color: '#F3E5F5' } } } }
    });

    new Chart(document.getElementById('chartVenues'), {
      type: 'bar',
      data: {
        labels: charts.topVenues.map(v => v.name.length > 18 ? v.name.substring(0, 18) + '...' : v.name),
        datasets: [{ label: 'Approved Bookings', data: charts.topVenues.map(v => v.count),
          backgroundColor: '#F57F17', borderRadius: 6 }]
      },
      options: { ...chartDefaults, scales: { y: { beginAtZero: true, grid: { color: '#F3E5F5' } } } }
    });
  } catch (err) {
    area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
}

async function renderAdminTeachers(area) {
  try {
    const { teachers } = await apiFetch('/api/admin/teachers');
    area.innerHTML = `
      <div class="panel-card">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div class="panel-card-title mb-0"><i class="bi bi-person-badge"></i>Faculty & Teachers (${teachers.length})</div>
          <button class="btn btn-primary btn-sm" onclick="showAddTeacherModal()">
            <i class="bi bi-plus-lg me-1"></i>Add Teacher
          </button>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead>
              <tr><th>ID</th><th>Name & Designation</th><th>Email</th><th>Department</th><th>Phone</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${teachers.length ? teachers.map(t => `
                <tr>
                  <td><code style="font-size:0.8rem;color:var(--primary);">${t.teacherId}</code></td>
                  <td><div class="fw-semibold">${t.name}</div><div class="text-muted" style="font-size:0.75rem;">${t.designation}</div></td>
                  <td>${t.email}</td>
                  <td>${t.department}</td>
                  <td>${t.phone}</td>
                  <td>${getStatusBadge(t.isActive ? 'Approved' : 'Rejected')}</td>
                  <td>
  <div class="d-flex gap-1">
    <button class="btn btn-outline-primary btn-sm"
      onclick="showEditTeacherModal('${t._id}')">
      <i class="bi bi-pencil-square me-1"></i>Edit
    </button>

    <button class="btn btn-outline-secondary btn-sm"
      onclick="toggleTeacherStatus('${t._id}', ${!t.isActive})">
      ${t.isActive ? '<i class="bi bi-pause-circle me-1"></i>Deactivate' : '<i class="bi bi-play-circle me-1"></i>Activate'}
    </button>
  </div>
</td>
                </tr>
              `).join('') : `<tr><td colspan="7">${emptyState('bi-person-badge', 'No teachers added yet.')}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}


async function showEditTeacherModal(id) {
  try {
    const { teachers } = await apiFetch('/api/admin/teachers');
    const teacher = teachers.find(t => t._id === id);

    if (!teacher) {
      showToast('Teacher not found', 'danger');
      return;
    }

    const departments = [
      'Computer Science & Engineering',
      'Information Science & Engineering',
      'Electronics & Communication Engineering',
      'Electricals and Electronics Engineering',
      'CSE-Artificial Intelligence and Machine Learning',
      'Artificial Intelligence and Data Science(AIDS)',
      'Mathematics',
      'Chemistry',
      'Physics'
    ];

    openModal('Edit Teacher Details', `
      <form id="editTeacherForm">
        <div class="row g-3">
          <div class="col-md-6">
            <label class="form-label">Full Name</label>
            <input class="form-control" name="name"
              value="${teacher.name || ''}" required />
          </div>

          <div class="col-md-6">
            <label class="form-label">Teacher ID</label>
            <input class="form-control" value="${teacher.teacherId || ''}" disabled />
          </div>

          <div class="col-md-6">
            <label class="form-label">College Email</label>
            <input type="email" class="form-control" name="email"
              value="${teacher.email || ''}" required />
          </div>

          <div class="col-md-6">
            <label class="form-label">Phone Number</label>
            <input class="form-control" name="phone"
              value="${teacher.phone || ''}" required />
          </div>

          <div class="col-md-6">
            <label class="form-label">Department</label>
            <select class="form-select" name="department">
              ${departments.map(d => `
                <option value="${d}" ${teacher.department === d ? 'selected' : ''}>
                  ${d}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="col-md-6">
            <label class="form-label">Designation</label>
            <input class="form-control" name="designation"
              value="${teacher.designation || ''}" required />
          </div>
        </div>

        <button type="submit" class="btn btn-primary mt-3 w-100">
          <i class="bi bi-save me-1"></i>Save Changes
        </button>
      </form>
    `);

    document.getElementById('editTeacherForm').onsubmit = async (e) => {
      e.preventDefault();

      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;

      try {
        const updatedDetails = Object.fromEntries(new FormData(e.target));
        updatedDetails.isActive = teacher.isActive;

        await apiFetch(`/api/admin/teachers/${id}`, {
          method: 'PUT',
          body: JSON.stringify(updatedDetails)
        });

        modalInstance.hide();
        showToast('Teacher details updated successfully!', 'success');
        renderAdminTeachers(document.getElementById('mainContentArea'));

      } catch (err) {
        showToast(err.message, 'danger');
        btn.disabled = false;
      }
    };

  } catch (err) {
    showToast(err.message, 'danger');
  }
}


async function showAddTeacherModal() {
    const departments = [
  'Computer Science & Engineering',
  'Information Science & Engineering',
  'Electronics & Communication Engineering',
  'Electricals and Electronics Engineering',
  'CSE - Artificial Intelligence and Machine Learning(AIML)',
  'Artificial Intelligence and Data Science(AIDS)',
  'Mathematics',
  'Chemistry',
  'Physics'
];

  openModal('Add New Teacher', `
    <form id="addTeacherForm">
      <div class="row g-3">
        <div class="col-md-6">
          <label class="form-label">Full Name</label>
          <input class="form-control" name="name" required />
        </div>

        <div class="col-md-6">
          <label class="form-label">Teacher ID (Optional)</label>
          <input class="form-control" name="teacherId"
            placeholder="Auto-generated if empty" />
        </div>

        <div class="col-md-6">
          <label class="form-label">College Email</label>
          <input type="email" class="form-control" name="email" required />
        </div>

        <div class="col-md-6">
          <label class="form-label">Phone Number</label>
          <input class="form-control" name="phone" required />
        </div>

        <div class="col-md-6">
          <label class="form-label">Department</label>
          <select class="form-select" name="department" required>
            <option value="">Select Department</option>
            ${departments.map(d => `<option value="${d}">${d}</option>`).join('')}
          </select>
        </div>

        <div class="col-md-6">
          <label class="form-label">Designation</label>
          <input class="form-control" name="designation"
            value="Faculty" required />
        </div>

        <div class="col-12">
          <label class="form-label">Password (Optional)</label>
          <input type="text" class="form-control" name="password"
            placeholder="Auto-generated if empty" />
        </div>
      </div>

      <button type="submit" class="btn btn-primary mt-3 w-100">
        <i class="bi bi-person-plus me-1"></i>Add Teacher
      </button>
    </form>
  `);

  document.getElementById('addTeacherForm').onsubmit = async (e) => {
    e.preventDefault();

    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
      const teacherDetails = Object.fromEntries(new FormData(e.target));

      await apiFetch('/api/admin/teachers', {
        method: 'POST',
        body: JSON.stringify(teacherDetails)
      });

      modalInstance.hide();
      showToast('Teacher added successfully!', 'success');
      renderAdminTeachers(document.getElementById('mainContentArea'));

    } catch (err) {
      showToast(err.message, 'danger');
      btn.disabled = false;
    }
  };
}


async function toggleTeacherStatus(id, isActive) {
  try {
    await apiFetch(`/api/admin/teachers/${id}`, { method: 'PUT', body: JSON.stringify({ isActive }) });
    showToast(`Teacher ${isActive ? 'activated' : 'deactivated'}`, 'success');
    renderAdminTeachers(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

// ---- SHARED VENUE BLOCK BUILDER ----
// ---- SHARED VENUE BLOCK BUILDER (admin: delete btn, teacher: book btn) ----
function buildVenueBlocks(venues, mode, idPrefix) {
  const BLOCK_LABELS  = { A:'Block A', B:'Block B', D:'Block D – B.S. Pandit Memorial', '':'Other' };
  const BLOCK_COLORS  = { A:'#7B1FA2', B:'#1565C0', D:'#2E7D32', '':'#546E7A' };
  const FLOOR_ORDER   = ['Ground Floor','1st Floor','2nd Floor','3rd Floor'];

  const isSpecial = (v) => {
    const n = (v.name + ' ' + (v.description||'')).toLowerCase();
    if (n.includes('auditorium'))   return { label:'Auditorium',   icon:'bi-camera-video', color:'#B71C1C', bg:'#FFF3F3' };
    if (n.includes('seminar hall')) return { label:'Seminar Hall', icon:'bi-people',       color:'#1565C0', bg:'#E8F0FE' };
    return null;
  };

  const blocks = {};
  venues.forEach(v => {
    const b = v.block || ''; const f = v.floor || 'Other';
    if (!blocks[b]) blocks[b] = {};
    if (!blocks[b][f]) blocks[b][f] = [];
    blocks[b][f].push(v);
  });

  const keyVenues = venues.filter(v => isSpecial(v));
  const keyStrip  = keyVenues.length ? `
    <div class="mb-4 p-3 rounded-3" style="background:#F8F4FF;border:1px solid #E8D5F5;">
      <div class="mb-2" style="font-size:0.72rem;font-weight:700;letter-spacing:0.08em;color:var(--primary-dark);text-transform:uppercase;">
        <i class="bi bi-star-fill me-1" style="color:#F57F17;"></i>Key Venues
      </div>
      <div class="d-flex flex-wrap gap-2">
        ${keyVenues.map(v => {
          const sp = isSpecial(v);
          const click = mode === 'teacher' ? `onclick="openVenueBookingFromView('${v._id}','${v.name.replace(/'/g,'').replace(/"/g,'')}')" style="cursor:pointer;"` : '';
          return `<div class="d-flex align-items-center gap-2 px-3 py-2 rounded-2" ${click}
                       style="background:${sp.bg};border:1px solid ${sp.color}33;">
                    <i class="bi ${sp.icon}" style="color:${sp.color};font-size:0.9rem;"></i>
                    <div>
                      <div style="font-size:0.8rem;font-weight:600;color:${sp.color};">${v.name.replace(/^[A-Z0-9]-[\w]+\s*[?-]\s*/,'') || v.name}</div>
                      <div style="font-size:0.68rem;color:#9E9E9E;">${v.block ? 'Block '+v.block+', '+v.floor : v.location}</div>
                    </div>
                    ${mode === 'teacher' ? `<i class="bi bi-calendar-plus ms-1" style="color:${sp.color};font-size:0.78rem;"></i>` : ''}
                  </div>`;
        }).join('')}
      </div>
    </div>` : '';

  const blockKeys  = Object.keys(blocks).sort();
  const blocksHTML = blockKeys.map((b, bi) => {
    const bColor    = BLOCK_COLORS[b] || '#546E7A';
    const floors    = blocks[b];
    const floorKeys = FLOOR_ORDER.filter(f => floors[f]).concat(Object.keys(floors).filter(f => !FLOOR_ORDER.includes(f)));
    const total     = Object.values(floors).reduce((s, a) => s + a.length, 0);

    const floorsHTML = floorKeys.map(f => {
      const rooms = floors[f];
      return `<div class="mb-3">
        <div class="d-flex align-items-center gap-2 mb-2">
          <span class="badge" style="background:${bColor}18;color:${bColor};font-size:0.7rem;font-weight:600;">${f}</span>
          <span style="font-size:0.7rem;color:#BDBDBD;">${rooms.length} rooms</span>
        </div>
        <div class="row g-2">
          ${rooms.map(v => {
            const sp    = isSpecial(v);
            const avail = v.isAvailable;
            const label = v.name.replace(/^[A-Z0-9]-[\w]+\s*[?-]\s*/,'') || v.name;
            const actionBtn = mode === 'teacher'
              ? `<button class="btn btn-sm w-100 mt-2 fw-semibold"
                   style="background:${bColor}12;border:1px solid ${bColor}35;color:${bColor};font-size:0.73rem;padding:4px 0;"
                   onclick="openVenueBookingFromView('${v._id}','${v.name.replace(/'/g,'').replace(/"/g,'')}')">
                   <i class="bi bi-calendar-plus me-1"></i>Book
                 </button>`
              : `<button class="btn btn-sm p-0 text-muted" title="Delete" onclick="deleteVenue('${v._id}')">
                   <i class="bi bi-trash" style="font-size:0.72rem;"></i>
                 </button>`;
            return `<div class="col-6 col-md-4 col-xl-3">
              <div class="p-2 rounded-2 h-100 d-flex flex-column"
                   style="border:${sp ? '1.5px solid '+sp.color+'33' : '1px solid #EEEEEE'};background:${sp ? sp.bg : '#FFFFFF'};">
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span style="font-size:0.82rem;font-weight:700;color:${bColor};">${v.code}</span>
                  <div class="d-flex align-items-center gap-1">
                    <span style="font-size:0.6rem;padding:2px 6px;border-radius:4px;background:${avail?'#E8F5E9':'#FFEBEE'};color:${avail?'#2E7D32':'#C62828'};font-weight:600;">${avail?'Free':'Busy'}</span>
                    ${mode === 'admin' ? actionBtn : ''}
                  </div>
                </div>
                <div style="font-size:0.76rem;color:#546E7A;line-height:1.3;flex:1;">${label}</div>
                ${v.facilities && v.facilities.length ? `<div style="font-size:0.65rem;color:#BDBDBD;margin-top:3px;">${v.facilities.slice(0,2).join(' · ')}</div>` : ''}
                ${mode === 'teacher' ? actionBtn : ''}
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`;
    }).join('');

    return `<div class="mb-4 rounded-3 overflow-hidden" style="border:1px solid ${bColor}30;">
      <div class="d-flex align-items-center justify-content-between px-3 py-2"
           style="background:${bColor}10;cursor:pointer;border-bottom:1px solid ${bColor}20;"
           onclick="toggleBlock('${idPrefix}-${bi}')">
        <span style="font-size:0.88rem;font-weight:700;color:${bColor};">
          <i class="bi bi-building me-2" style="font-size:0.8rem;"></i>${BLOCK_LABELS[b] || 'Block '+b}
        </span>
        <div class="d-flex align-items-center gap-2">
          <span class="badge" style="background:${bColor};font-size:0.68rem;">${total}</span>
          <i class="bi bi-chevron-down" id="${idPrefix}-${bi}-icon" style="font-size:0.72rem;color:${bColor};transition:transform 0.2s;"></i>
        </div>
      </div>
      <div id="${idPrefix}-${bi}" class="p-3">${floorsHTML}</div>
    </div>`;
  }).join('');

  return keyStrip + blocksHTML;
}
async function renderAdminVenues(area) {
  try {
    const { venues } = await apiFetch('/api/admin/venues');

    // Determine special venue types for highlighting
    const isSpecial = (v) => {
      const n = (v.name + ' ' + v.description).toLowerCase();
      if (n.includes('auditorium'))   return { type: 'auditorium',   color: '#E53935', bg: '#FFEBEE', icon: 'bi-camera-video-fill' };
      if (n.includes('seminar hall')) return { type: 'seminar hall', color: '#1565C0', bg: '#E3F2FD', icon: 'bi-people-fill' };
      return null;
    };

    // Group by block → floor
    const blocks = {};
    const BLOCK_LABELS = { A:'Block A – GSSS', B:'Block B – GSSS', D:'Block D – Prof. B.S. Pandit Memorial Block', '':'Other / Standalone' };
    const FLOOR_ORDER  = ['Ground Floor','1st Floor','2nd Floor','3rd Floor'];

    venues.forEach(v => {
      const b = v.block || '';
      const f = v.floor || 'Other';
      if (!blocks[b]) blocks[b] = {};
      if (!blocks[b][f]) blocks[b][f] = [];
      blocks[b][f].push(v);
    });

    // Collect all auditoriums & seminar halls for the top highlights
    const highlights = venues.filter(v => isSpecial(v));

    const blockKeys = Object.keys(blocks).sort();

    const blockHTML = blockKeys.map((b, bi) => {
      const floors = blocks[b];
      const floorKeys = FLOOR_ORDER.filter(f => floors[f]).concat(
        Object.keys(floors).filter(f => !FLOOR_ORDER.includes(f))
      );
      const totalInBlock = Object.values(floors).reduce((s, arr) => s + arr.length, 0);

      const floorsHTML = floorKeys.map(f => {
        const rooms = floors[f];
        return `
          <div class="mb-3">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="badge bg-secondary" style="font-size:0.7rem;">${f}</span>
              <span class="text-muted" style="font-size:0.73rem;">${rooms.length} room${rooms.length>1?'s':''}</span>
            </div>
            <div class="row g-2">
              ${rooms.map(v => {
                const sp = isSpecial(v);
                const cardBg    = sp ? sp.bg       : '#FAFAFA';
                const codColor  = sp ? sp.color    : 'var(--primary-dark)';
                const border    = sp ? `2px solid ${sp.color}` : '1px solid #E8D5F5';
                const badge     = sp ? `<span class="badge ms-1" style="background:${sp.color};font-size:0.6rem;"><i class="bi ${sp.icon} me-1"></i>${sp.type}</span>` : '';
                return `
                  <div class="col-md-6 col-xl-4">
                    <div class="rounded-2 p-2" style="border:${border};background:${cardBg};">
                      <div class="d-flex justify-content-between align-items-start">
                        <div>
                          <span class="fw-bold" style="font-size:0.88rem;color:${codColor};">${v.code}</span>
                          ${badge}
                          <span class="badge ms-1 ${v.isAvailable?'bg-success':'bg-danger'} bg-opacity-10"
                                style="font-size:0.6rem;color:${v.isAvailable?'#2E7D32':'#B71C1C'};">
                            ${v.isAvailable ? '● On' : '● Off'}
                          </span>
                        </div>
                        <button class="btn btn-sm btn-link text-danger p-0" onclick="deleteVenue('${v._id}')" title="Delete">
                          <i class="bi bi-trash" style="font-size:0.78rem;"></i>
                        </button>
                      </div>
                      <div style="font-size:0.78rem;color:#546E7A;margin-top:3px;line-height:1.3;">
                        ${v.name.replace(/^[A-Z]-\d+[\w]*\s*[–-]\s*/,'') || v.name}
                      </div>
                      ${v.facilities.length ? `<div class="mt-1" style="font-size:0.68rem;color:#9E9E9E;">${v.facilities.slice(0,3).join(' · ')}</div>` : ''}
                    </div>
                  </div>`;
              }).join('')}
            </div>
          </div>`;
      }).join('');

      return `
        <div class="mb-3 border rounded-3 overflow-hidden" style="border-color:#E8D5F5!important;">
          <div class="d-flex align-items-center justify-content-between px-3 py-2"
               style="background:#EDE7F6;cursor:pointer;" onclick="toggleBlock('blk-${bi}')">
            <div class="fw-bold" style="color:var(--primary-dark);font-size:0.92rem;">
              <i class="bi bi-building me-2"></i>${BLOCK_LABELS[b] || ('Block ' + b)}
            </div>
            <div class="d-flex align-items-center gap-2">
              <span class="badge" style="background:var(--primary);font-size:0.7rem;">${totalInBlock} rooms</span>
              <i class="bi bi-chevron-down" id="blk-${bi}-icon" style="font-size:0.78rem;transition:transform 0.2s;"></i>
            </div>
          </div>
          <div id="blk-${bi}" class="p-3" style="display:block;">${floorsHTML}</div>
        </div>`;
    }).join('');

    area.innerHTML = `
      <div class="panel-card">
        <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
          <div class="panel-card-title mb-0"><i class="bi bi-building"></i>Campus Venues (${venues.length})</div>
          <div class="d-flex gap-2 flex-wrap">
            <button class="btn btn-outline-danger btn-sm" onclick="deleteOldVenues()">
              <i class="bi bi-trash me-1"></i>Remove Old Venues
            </button>
            <button class="btn btn-outline-secondary btn-sm" onclick="seedVenues()">
              <i class="bi bi-database-add me-1"></i>Load All Rooms
            </button>
            <button class="btn btn-primary btn-sm" onclick="showAddVenueModal()">
              <i class="bi bi-plus-lg me-1"></i>Add Room
            </button>
          </div>
        </div>

        ${highlights.length ? `
        <div class="mb-3 p-3 rounded-3" style="background:#FFF8E1;border:1.5px solid #FFD54F;">
          <div class="fw-bold mb-2" style="font-size:0.85rem;color:#E65100;">
            <i class="bi bi-star-fill me-2" style="color:#FFA000;"></i>Key Venues — Auditoriums &amp; Seminar Halls
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${highlights.map(v => {
              const sp = isSpecial(v);
              return `<span class="badge px-3 py-2" style="background:${sp.bg};color:${sp.color};border:1.5px solid ${sp.color};font-size:0.8rem;font-weight:600;">
                <i class="bi ${sp.icon} me-1"></i>${v.name.replace(/^[A-Z]-\d+[\w]*\s*[–-]\s*/,'') || v.name}
                <span class="ms-1" style="font-weight:400;font-size:0.72rem;">${v.block ? '(Block '+v.block+', '+v.floor+')' : ''}</span>
              </span>`;
            }).join('')}
          </div>
        </div>` : ''}

        ${venues.length ? blockHTML : `
          <div class="text-center py-4">
            ${emptyState('bi-building', 'No venues yet.')}
            <button class="btn btn-primary mt-2" onclick="seedVenues()">
              <i class="bi bi-database-add me-1"></i>Load All GSSSIETW Rooms
            </button>
          </div>`}
      </div>`;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}
function toggleBlock(id) {
  const el   = document.getElementById(id);
  const icon = document.getElementById(id + '-icon');
  if (!el) return;
  const open = el.style.display !== 'none';
  el.style.display = open ? 'none' : 'block';
  if (icon) icon.style.transform = open ? 'rotate(-90deg)' : 'rotate(0deg)';
}

async function seedVenues() {
  if (!confirm('This will load all Block A, B and D rooms into the venue list. Already-existing rooms will be skipped. Continue?')) return;
  try {
    const r = await apiFetch('/api/admin/venues/seed', { method: 'POST' });
    showToast(r.message, 'success');
    renderAdminVenues(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

async function deleteOldVenues() {
  if (!confirm('This will permanently delete all venues that do NOT belong to Block A, B, or D (old manually-added venues). Continue?')) return;
  try {
    const r = await apiFetch('/api/admin/venues/delete-old', { method: 'DELETE' });
    showToast(r.message, 'success');
    renderAdminVenues(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

function toggleBlock(id) {
  const el   = document.getElementById(id);
  const icon = document.getElementById(id + '-icon');
  if (!el) return;
  const open = el.style.display !== 'none';
  el.style.display = open ? 'none' : 'block';
  if (icon) icon.style.transform = open ? 'rotate(-90deg)' : 'rotate(0deg)';
}

async function seedVenues() {
  if (!confirm('This will load all Block A, B and D rooms into the venue list. Already-existing rooms will be skipped. Continue?')) return;
  try {
    const r = await apiFetch('/api/admin/venues/seed', { method: 'POST' });
    showToast(r.message, 'success');
    renderAdminVenues(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

async function deleteOldVenues() {
  if (!confirm('This will permanently delete all venues that do NOT belong to Block A, B, or D (old manually-added venues). Continue?')) return;
  try {
    const r = await apiFetch('/api/admin/venues/delete-old', { method: 'DELETE' });
    showToast(r.message, 'success');
    renderAdminVenues(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

function showAddVenueModal() {
  openModal('Add New Venue / Room', `
    <form id="addVenueForm">
      <div class="row g-3">
        <div class="col-md-4">
          <label class="form-label">Block</label>
          <select class="form-select" name="block">
            <option value="">Other / Not in a block</option>
            <option value="A">Block A</option>
            <option value="B">Block B</option>
            <option value="D">Block D</option>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label">Floor</label>
          <select class="form-select" name="floor">
            <option value="">—</option>
            <option>Ground Floor</option>
            <option>1st Floor</option>
            <option>2nd Floor</option>
            <option>3rd Floor</option>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label">Room Code</label>
          <input class="form-control text-uppercase" name="code" placeholder="e.g. A-203" required />
        </div>
        <div class="col-md-8">
          <label class="form-label">Room / Venue Name</label>
          <input class="form-control" name="name" placeholder="e.g. A-203 – CSE Class Room" required />
        </div>
        <div class="col-md-4">
          <label class="form-label">Capacity</label>
          <input type="number" class="form-control" name="capacity" min="1" value="60" required />
        </div>
        <div class="col-md-8">
          <label class="form-label">Location / Full Address</label>
          <input class="form-control" name="location" placeholder="e.g. Block A, 2nd Floor" required />
        </div>
        <div class="col-md-4">
          <label class="form-label">Facilities <span class="text-muted fw-normal">(comma-separated)</span></label>
          <input class="form-control" name="facilities" placeholder="Projector, AC, Lab" />
        </div>
        <div class="col-12">
          <div class="form-check">
            <input class="form-check-input" type="checkbox" name="requiresApproval" id="reqApproval" />
            <label class="form-check-label" for="reqApproval" style="font-size:0.85rem;">
              Require Admin Approval before confirming bookings
            </label>
          </div>
        </div>
      </div>
      <button type="submit" class="btn btn-primary mt-3 w-100">Save Venue</button>
    </form>
  `);
  document.getElementById('addVenueForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd   = new FormData(e.target);
    const body = Object.fromEntries(fd);
    body.requiresApproval = fd.get('requiresApproval') === 'on';
    try {
      await apiFetch('/api/admin/venues', { method: 'POST', body: JSON.stringify(body) });
      modalInstance.hide();
      showToast('Venue added successfully', 'success');
      renderAdminVenues(document.getElementById('mainContentArea'));
    } catch (err) { showToast(err.message, 'danger'); }
  };
}

async function deleteVenue(id) {
  if (!confirm('Are you sure you want to delete this venue? This action cannot be undone.')) return;
  try {
    await apiFetch(`/api/admin/venues/${id}`, { method: 'DELETE' });
    showToast('Venue deleted successfully', 'success');
    renderAdminVenues(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

async function renderAdminBookings(area) {
  try {
    const { bookings } = await apiFetch('/api/admin/bookings');
    area.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-calendar-check"></i>All Venue Bookings (${bookings.length})</div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead>
              <tr><th>Venue</th><th>Date & Time</th><th>Booked By</th><th>Purpose / Event</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${bookings.length ? bookings.map(b => `
                <tr>
                  <td class="fw-semibold">${b.venue?.name || 'N/A'}</td>
                  <td><div class="fw-semibold">${b.bookingDate}</div><div class="text-muted" style="font-size:0.75rem;">${b.startTime} – ${b.endTime}</div></td>
                  <td><div>${b.teacher?.name || 'N/A'}</div><div class="text-muted" style="font-size:0.75rem;">${b.teacher?.department || ''}</div></td>
                  <td>${b.purpose}</td>
                  <td>${getStatusBadge(b.status)}</td>
                  <td>
                    <div class="d-flex gap-1">
                      ${b.status === 'Pending' ? `<button class="btn btn-success btn-sm" onclick="updateBookingStatus('${b._id}','Approved')"><i class="bi bi-check2 me-1"></i>Approve</button>` : ''}
                      ${b.status !== 'Cancelled' ? `<button class="btn btn-outline-danger btn-sm" onclick="updateBookingStatus('${b._id}','Cancelled')"><i class="bi bi-x me-1"></i>Cancel</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="6">${emptyState('bi-calendar-x', 'No bookings found.')}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

async function updateBookingStatus(id, status) {
  try {
    await apiFetch(`/api/admin/bookings/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
    showToast(`Booking ${status.toLowerCase()}`, 'success');
    renderAdminBookings(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

async function renderAdminEvents(area) {
  try {
    const { events } = await apiFetch('/api/admin/events');
    area.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-calendar-event"></i>All Campus Events (${events.length})</div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead>
              <tr><th>Event Title</th><th>Organizer / Teacher</th><th>Date & Venue</th><th>Status</th><th>Registrations</th><th>Present</th><th>Feedback</th></tr>
            </thead>
            <tbody>
              ${events.length ? events.map(e => `
                <tr>
                  <td><div class="fw-semibold">${e.title}</div><div class="text-muted" style="font-size:0.75rem;">${e.category}</div></td>
                  <td>${e.createdBy?.name || e.organizerName}</td>
                  <td><div class="fw-semibold">${e.eventDate}</div><div class="text-muted" style="font-size:0.75rem;">${e.venue?.name || ''}</div></td>
                  <td>${getStatusBadge(e.status)}</td>
                  <td><span class="badge bg-light text-dark border">${e.stats.regCount} / ${e.maxParticipants}</span></td>
                  <td><span class="badge bg-success bg-opacity-15 text-success">${e.stats.presentCount}</span></td>
                  <td><span class="badge bg-warning bg-opacity-20 text-warning">${e.stats.feedbackCount}</span></td>
                </tr>
              `).join('') : `<tr><td colspan="7">${emptyState('bi-calendar', 'No events created yet.')}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

let adminFeedbackCharts = [];
let latestAdminFeedbackRows = [];

function escapeReportHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function adminFeedbackFilterQuery() {
  const params = new URLSearchParams();
  const eventId = document.getElementById('adminFeedbackEvent')?.value;
  const fromDate = document.getElementById('adminFeedbackFrom')?.value;
  const toDate = document.getElementById('adminFeedbackTo')?.value;
  if (eventId) params.set('eventId', eventId);
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  return params.toString();
}

async function renderAdminFeedbackReport(area) {
  if (currentRole !== 'teacher') {
    area.innerHTML = '<div class="alert alert-danger">You are not authorized to view this report.</div>';
    return;
  }

  area.innerHTML = `
    <div class="panel-card mb-3">
      <div class="panel-card-title"><i class="bi bi-chat-square-text"></i>Feedback Report</div>
      <form id="adminFeedbackFilters" class="row g-2 align-items-end">
        <div class="col-12 col-md-4">
          <label class="form-label" for="adminFeedbackEvent">Event</label>
          <select class="form-select" id="adminFeedbackEvent"><option value="">All events</option></select>
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label" for="adminFeedbackFrom">Submitted from</label>
          <input class="form-control" type="date" id="adminFeedbackFrom">
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label" for="adminFeedbackTo">Submitted to</label>
          <input class="form-control" type="date" id="adminFeedbackTo">
        </div>
        <div class="col-6 col-md-2 d-grid">
          <button class="btn btn-primary" type="submit"><i class="bi bi-funnel me-1"></i>Apply</button>
        </div>
        <div class="col-6 col-md-2 d-grid">
          <button class="btn btn-outline-secondary" type="button" onclick="resetAdminFeedbackFilters()">Reset</button>
        </div>
      </form>
      <div class="d-flex justify-content-end gap-2 mt-3">
        <button class="btn btn-outline-success btn-sm" type="button" onclick="exportAdminFeedbackCSV()">
          <i class="bi bi-file-earmark-spreadsheet me-1"></i>Export CSV
        </button>
        <button class="btn btn-outline-danger btn-sm" type="button" onclick="exportAdminFeedbackPDF()">
          <i class="bi bi-file-earmark-pdf me-1"></i>Export PDF
        </button>
      </div>
    </div>
    <div id="adminFeedbackReportContent">${loadingHTML()}</div>
  `;

  document.getElementById('adminFeedbackFilters').addEventListener('submit', event => {
    event.preventDefault();
    loadAdminFeedbackReport();
  });
  await loadAdminFeedbackReport();
}

async function loadAdminFeedbackReport() {
  const content = document.getElementById('adminFeedbackReportContent');
  if (!content) return;
  adminFeedbackCharts.forEach(chart => chart.destroy());
  adminFeedbackCharts = [];
  latestAdminFeedbackRows = [];
  content.innerHTML = loadingHTML();

  try {
    const query = adminFeedbackFilterQuery();
    const report = await apiFetch(`/api/admin/reports/feedback${query ? `?${query}` : ''}`);
    latestAdminFeedbackRows = report.feedbacks;

    const eventSelect = document.getElementById('adminFeedbackEvent');
    const selectedEvent = eventSelect.value;
    eventSelect.innerHTML = `<option value="">All events</option>${report.events.map(event =>
      `<option value="${escapeReportHtml(event._id)}">${escapeReportHtml(event.title)} (${escapeReportHtml(event.eventDate || '')})</option>`
    ).join('')}`;
    if ([...eventSelect.options].some(option => option.value === selectedEvent)) eventSelect.value = selectedEvent;

    content.innerHTML = `
      <div class="row g-3 mb-3">
        ${[
          ['Responses', report.summary.totalResponses, 'bi-chat-dots', 'stat-icon-blue'],
          ['Overall Average', `${report.summary.overallAverage} / 5`, 'bi-star-fill', 'stat-icon-gold'],
          ['Events Represented', report.summary.eventCount, 'bi-calendar-event', 'stat-icon-purple']
        ].map(([label, value, icon, cls]) => `
          <div class="col-12 col-md-4"><div class="stat-card"><div><div class="stat-card-label">${label}</div><div class="stat-card-value">${value}</div></div><div class="stat-icon ${cls}"><i class="bi ${icon}"></i></div></div></div>
        `).join('')}
      </div>
      <div class="row g-3 mb-3">
        <div class="col-lg-6"><div class="panel-card"><div class="panel-card-title"><i class="bi bi-bar-chart"></i>Average Ratings by Dimension</div><canvas id="adminFeedbackAverages" height="220"></canvas></div></div>
        <div class="col-lg-6"><div class="panel-card"><div class="panel-card-title"><i class="bi bi-bar-chart-steps"></i>Rating Distribution</div><canvas id="adminFeedbackDistribution" height="220"></canvas></div></div>
      </div>
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-list-ul"></i>Individual Responses (${report.feedbacks.length})</div>
        <div class="table-responsive">
          <table class="table table-sm table-bordered table-hover align-middle" style="font-size:0.82rem;">
            <thead class="table-light"><tr><th>Event</th><th>Submitted</th><th>Student / USN</th><th>Overall</th><th>Organization</th><th>Content</th><th>Speaker</th><th>Venue</th><th>Comments &amp; Suggestions</th></tr></thead>
            <tbody>${report.feedbacks.length ? report.feedbacks.map(feedback => {
              const comments = [feedback.comments, feedback.suggestions ? `Suggestion: ${feedback.suggestions}` : ''].filter(Boolean).join(' | ');
              return `<tr>
                <td>${escapeReportHtml(feedback.event?.title || 'Event unavailable')}</td>
                <td>${feedback.createdAt ? new Date(feedback.createdAt).toLocaleString() : '-'}</td>
                <td>${escapeReportHtml(feedback.student?.fullName || 'Student unavailable')}<div class="text-muted small">${escapeReportHtml(feedback.student?.usn || '')}</div></td>
                <td class="text-center fw-bold">${feedback.overallRating ?? '-'}</td><td class="text-center">${feedback.organizationRating ?? '-'}</td>
                <td class="text-center">${feedback.contentQuality ?? '-'}</td><td class="text-center">${feedback.speakerRating ?? '-'}</td><td class="text-center">${feedback.venueRating ?? '-'}</td>
                <td>${escapeReportHtml(comments || '-')}</td>
              </tr>`;
            }).join('') : `<tr><td colspan="9">${emptyState('bi-chat-square', 'No feedback responses match these filters.')}</td></tr>`}</tbody>
          </table>
        </div>
      </div>
    `;

    adminFeedbackCharts = [
      new Chart(document.getElementById('adminFeedbackAverages'), {
        type: 'bar',
        data: {
          labels: ['Overall', 'Organization', 'Content', 'Speaker', 'Venue'],
          datasets: [{ label: 'Average rating / 5', data: [
            report.summary.averages.overallRating, report.summary.averages.organizationRating,
            report.summary.averages.contentQuality, report.summary.averages.speakerRating,
            report.summary.averages.venueRating
          ], backgroundColor: ['#7B1FA2', '#1565C0', '#00897B', '#F57F17', '#E53935'], borderRadius: 4 }]
        },
        options: { responsive: true, scales: { y: { min: 0, max: 5, ticks: { stepSize: 1 } } }, plugins: { legend: { display: false } } }
      }),
      new Chart(document.getElementById('adminFeedbackDistribution'), {
        type: 'bar',
        data: {
          labels: ['1', '2', '3', '4', '5'],
          datasets: [
            ['Overall', 'overallRating', '#7B1FA2'], ['Organization', 'organizationRating', '#1565C0'],
            ['Content', 'contentQuality', '#00897B'], ['Speaker', 'speakerRating', '#F57F17'], ['Venue', 'venueRating', '#E53935']
          ].map(([label, field, color]) => ({ label, data: [1, 2, 3, 4, 5].map(rating => report.ratingDistribution[field][rating]), backgroundColor: color }))
        },
        options: { responsive: true, scales: { x: { title: { display: true, text: 'Rating' } }, y: { beginAtZero: true, ticks: { precision: 0 } } } }
      })
    ];
  } catch (err) {
    content.innerHTML = `<div class="alert alert-danger">${escapeReportHtml(err.message)}</div>`;
  }
}

function resetAdminFeedbackFilters() {
  document.getElementById('adminFeedbackFilters')?.reset();
  loadAdminFeedbackReport();
}

function exportAdminFeedbackCSV() {
  if (currentRole !== 'teacher') return;
  if (!latestAdminFeedbackRows.length) { showToast('No feedback data to export', 'warning'); return; }
  const csvCell = value => {
    const text = String(value ?? '');
    const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  };
  const headers = ['Event', 'Event Date', 'Feedback Submitted', 'Student Name', 'USN', 'Department', 'Overall', 'Organization', 'Content', 'Speaker', 'Venue', 'Comments', 'Suggestions', 'Form Responses'];
  const rows = latestAdminFeedbackRows.map(feedback => [
    feedback.event?.title, feedback.event?.eventDate, feedback.createdAt,
    feedback.student?.fullName, feedback.student?.usn, feedback.student?.department,
    feedback.overallRating, feedback.organizationRating, feedback.contentQuality,
    feedback.speakerRating, feedback.venueRating, feedback.comments, feedback.suggestions,
    JSON.stringify(feedback.formResponses || {})
  ].map(csvCell).join(','));
  const blob = new Blob([`\uFEFF${[headers.map(csvCell).join(','), ...rows].join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  const downloadUrl = URL.createObjectURL(blob);
  link.href = downloadUrl;
  link.download = 'GSSSIETW-Teacher-Feedback-Report.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

function exportAdminFeedbackPDF() {
  if (currentRole !== 'teacher') return;
  const query = adminFeedbackFilterQuery();
  downloadWithAuth(`/api/admin/reports/feedback/pdf${query ? `?${query}` : ''}`);
}

let latestAdminEventRows = [];
let adminEventCharts = [];

function adminEventFilterQuery() {
  const params = new URLSearchParams();
  const department = document.getElementById('adminEventDepartment')?.value;
  const fromDate = document.getElementById('adminEventFrom')?.value;
  const toDate = document.getElementById('adminEventTo')?.value;
  if (department) params.set('department', department);
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  return params.toString();
}

async function renderAdminEventReport(area) {
  if (currentRole !== 'teacher') {
    area.innerHTML = '<div class="alert alert-danger">You are not authorized to view this report.</div>';
    return;
  }

  area.innerHTML = `
    <div class="panel-card mb-3">
      <div class="panel-card-title"><i class="bi bi-file-earmark-bar-graph"></i>Event Report</div>
      <form id="adminEventFilters" class="row g-2 align-items-end">
        <div class="col-12 col-md-4">
          <label class="form-label" for="adminEventDepartment">Department</label>
          <select class="form-select" id="adminEventDepartment"><option value="">All departments</option></select>
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label" for="adminEventFrom">Event date from</label>
          <input class="form-control" type="date" id="adminEventFrom">
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label" for="adminEventTo">Event date to</label>
          <input class="form-control" type="date" id="adminEventTo">
        </div>
        <div class="col-6 col-md-2 d-grid">
          <button class="btn btn-primary" type="submit"><i class="bi bi-funnel me-1"></i>Apply</button>
        </div>
        <div class="col-6 col-md-2 d-grid">
          <button class="btn btn-outline-secondary" type="button" onclick="resetAdminEventFilters()">Reset</button>
        </div>
      </form>
      <div class="d-flex justify-content-end gap-2 mt-3">
        <button class="btn btn-outline-success btn-sm" type="button" onclick="exportAdminEventCSV()">
          <i class="bi bi-file-earmark-spreadsheet me-1"></i>Export CSV
        </button>
        <button class="btn btn-outline-danger btn-sm" type="button" onclick="exportAdminEventPDF()">
          <i class="bi bi-file-earmark-pdf me-1"></i>Export PDF
        </button>
      </div>
    </div>
    <div id="adminEventReportContent">${loadingHTML()}</div>
  `;

  document.getElementById('adminEventFilters').addEventListener('submit', event => {
    event.preventDefault();
    loadAdminEventReport();
  });
  await loadAdminEventReport();
}

async function loadAdminEventReport() {
  const content = document.getElementById('adminEventReportContent');
  if (!content) return;
  adminEventCharts.forEach(chart => chart.destroy());
  adminEventCharts = [];
  latestAdminEventRows = [];
  content.innerHTML = loadingHTML();

  try {
    const query = adminEventFilterQuery();
    const report = await apiFetch(`/api/admin/reports/events${query ? `?${query}` : ''}`);
    latestAdminEventRows = report.events;

    const departmentSelect = document.getElementById('adminEventDepartment');
    const selectedDepartment = departmentSelect.value;
    departmentSelect.innerHTML = `<option value="">All departments</option>${report.departments.map(department =>
      `<option value="${escapeReportHtml(department)}">${escapeReportHtml(department)}</option>`
    ).join('')}`;
    if ([...departmentSelect.options].some(option => option.value === selectedDepartment)) departmentSelect.value = selectedDepartment;

    content.innerHTML = `
      <div class="row g-3 mb-3">
        ${[
          ['Total Events', report.summary.totalEvents, 'bi-calendar-event', 'stat-icon-purple'],
          ['Registrations', report.summary.registrationCount, 'bi-people', 'stat-icon-blue'],
          ['Present', report.summary.presentCount, 'bi-person-check', 'stat-icon-green'],
          ['Attendance Rate', `${report.summary.attendanceRate}%`, 'bi-clipboard-check', 'stat-icon-gold']
        ].map(([label, value, icon, cls]) => `
          <div class="col-6 col-xl-3"><div class="stat-card"><div><div class="stat-card-label">${label}</div><div class="stat-card-value">${value}</div></div><div class="stat-icon ${cls}"><i class="bi ${icon}"></i></div></div></div>
        `).join('')}
      </div>
      <div class="row g-3 mb-3">
        <div class="col-lg-5"><div class="panel-card"><div class="panel-card-title"><i class="bi bi-diagram-3"></i>Events by Department</div><canvas id="adminEventDepartments" height="220"></canvas></div></div>
        <div class="col-lg-7"><div class="panel-card"><div class="panel-card-title"><i class="bi bi-bar-chart"></i>Registrations and Attendance by Event</div><canvas id="adminEventParticipation" height="220"></canvas></div></div>
      </div>
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-list-ul"></i>Event Details (${report.events.length})</div>
        <div class="table-responsive">
          <table class="table table-sm table-bordered table-hover align-middle" style="font-size:0.82rem;">
            <thead class="table-light"><tr><th>Event</th><th>Date</th><th>Department</th><th>Venue</th><th>Organizer</th><th>Status</th><th>Registrations</th><th>Present</th><th>Absent</th><th>Attendance Rate</th></tr></thead>
            <tbody>${report.events.length ? report.events.map(event => `<tr>
              <td><div class="fw-semibold">${escapeReportHtml(event.title)}</div><div class="text-muted small">${escapeReportHtml(event.category || '')}</div></td>
              <td>${escapeReportHtml(event.eventDate || '-')}</td><td>${escapeReportHtml(event.department || 'Unspecified')}</td>
              <td>${escapeReportHtml(event.venue?.name || 'Not recorded')}</td>
              <td>${escapeReportHtml(event.organizerName || event.createdBy?.name || 'Not recorded')}</td>
              <td>${getStatusBadge(event.status || 'Unknown')}</td><td class="text-center">${event.stats.registrationCount}</td>
              <td class="text-center">${event.stats.presentCount}</td><td class="text-center">${event.stats.absentCount}</td>
              <td class="text-center">${event.stats.attendanceRate}% <span class="text-muted small">(${event.stats.attendanceRecordCount} marked)</span></td>
            </tr>`).join('') : `<tr><td colspan="10">${emptyState('bi-calendar', 'No events match these filters.')}</td></tr>`}</tbody>
          </table>
        </div>
      </div>
    `;

    const topEvents = [...report.events].sort((a, b) => b.stats.registrationCount - a.stats.registrationCount).slice(0, 10);
    adminEventCharts = [
      new Chart(document.getElementById('adminEventDepartments'), {
        type: 'bar',
        data: {
          labels: report.departmentStats.map(item => item.department),
          datasets: [{ label: 'Events', data: report.departmentStats.map(item => item.eventCount), backgroundColor: '#7B1FA2' }]
        },
        options: { indexAxis: 'y', responsive: true, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }, plugins: { legend: { display: false } } }
      }),
      new Chart(document.getElementById('adminEventParticipation'), {
        type: 'bar',
        data: {
          labels: topEvents.map(event => event.title.length > 22 ? `${event.title.slice(0, 22)}...` : event.title),
          datasets: [
            { label: 'Registrations', data: topEvents.map(event => event.stats.registrationCount), backgroundColor: '#1565C0' },
            { label: 'Present', data: topEvents.map(event => event.stats.presentCount), backgroundColor: '#00897B' }
          ]
        },
        options: { responsive: true, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
      })
    ];
  } catch (err) {
    content.innerHTML = `<div class="alert alert-danger">${escapeReportHtml(err.message)}</div>`;
  }
}

function resetAdminEventFilters() {
  document.getElementById('adminEventFilters')?.reset();
  loadAdminEventReport();
}

function exportAdminEventCSV() {
  if (currentRole !== 'teacher') return;
  if (!latestAdminEventRows.length) { showToast('No event data to export', 'warning'); return; }
  const csvCell = value => {
    const text = String(value ?? '');
    const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  };
  const headers = ['Event', 'Event Date', 'Department', 'Venue', 'Organizer', 'Faculty Coordinator', 'Status', 'Category', 'Registrations', 'Present', 'Absent', 'Attendance Records', 'Attendance Rate'];
  const rows = latestAdminEventRows.map(event => [
    event.title, event.eventDate, event.department, event.venue?.name, event.organizerName,
    event.facultyCoordinator, event.status, event.category, event.stats.registrationCount,
    event.stats.presentCount, event.stats.absentCount, event.stats.attendanceRecordCount,
    `${event.stats.attendanceRate}%`
  ].map(csvCell).join(','));
  const blob = new Blob([`\uFEFF${[headers.map(csvCell).join(','), ...rows].join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  const downloadUrl = URL.createObjectURL(blob);
  link.href = downloadUrl;
  link.download = 'GSSSIETW-Teacher-Event-Report.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

function exportAdminEventPDF() {
  if (currentRole !== 'teacher') return;
  const query = adminEventFilterQuery();
  downloadWithAuth(`/api/admin/reports/events/pdf${query ? `?${query}` : ''}`);
}

async function renderAdminStudents(area) {
  try {
    const { students } = await apiFetch('/api/admin/students');
    area.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-people"></i>Registered Students (${students.length})</div>
        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead>
              <tr><th>USN</th><th>Name</th><th>Department / Semester</th><th>Email</th><th>Verified</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${students.length ? students.map(s => `
                <tr>
                  <td><code style="font-size:0.8rem;color:var(--primary);">${s.usn}</code></td>
                  <td class="fw-semibold">${s.fullName}</td>
                  <td>${s.department}<div class="text-muted" style="font-size:0.75rem;">Semester ${s.semester}</div></td>
                  <td>${s.email}</td>
                  <td>${s.isVerified ? '<i class="bi bi-check-circle-fill text-success fs-5"></i>' : '<i class="bi bi-x-circle-fill text-danger fs-5"></i>'}</td>
                  <td>${getStatusBadge(s.isActive ? 'Approved' : 'Rejected')}</td>
                  <td>
                    <div class="d-flex gap-1 flex-wrap">
                      <button class="btn btn-outline-secondary btn-sm" onclick="toggleStudent('${s._id}')">
                        ${s.isActive ? 'Suspend' : 'Activate'}
                      </button>
                      ${!s.isVerified ? `
                        <button class="btn btn-outline-success btn-sm" onclick="verifyStudentEmail('${s._id}')">
                          <i class="bi bi-envelope-check me-1"></i>Verify Email
                        </button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="7">${emptyState('bi-mortarboard', 'No students registered yet.')}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

async function toggleStudent(id) {
  try {
    await apiFetch(`/api/admin/students/${id}/toggle-status`, { method: 'PUT' });
    showToast('Student status updated', 'success');
    renderAdminStudents(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

async function verifyStudentEmail(id) {
  try {
    const r = await apiFetch(`/api/admin/students/${id}/verify-email`, { method: 'PUT' });
    showToast(r.message, 'success');
    renderAdminStudents(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

async function renderAdminIssues(area) {
  try {
    const { issues } = await apiFetch('/api/admin/issues');
    area.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-exclamation-triangle"></i>Complaints & Issue Management (${issues.length})</div>
        ${issues.length ? issues.map(i => `
          <div class="issue-card ${i.status === 'Resolved' ? 'resolved' : i.status === 'In Progress' ? 'in-progress' : 'pending'}">
            <div class="d-flex justify-content-between align-items-start mb-1">
              <div>
                <span class="badge bg-secondary me-1">${i.submitterRole.toUpperCase()}</span>
                <span class="badge bg-light text-dark border">${i.category}</span>
                <h6 class="fw-bold mt-1 mb-0">${i.subject}</h6>
                <div class="text-muted" style="font-size:0.78rem;">By: ${i.submitterName} &lt;${i.submitterEmail}&gt;</div>
              </div>
              ${getStatusBadge(i.status)}
            </div>
            <p class="text-muted mt-2 mb-2" style="font-size:0.85rem;">${i.description}</p>
            <div class="row g-2 pt-2 border-top">
              <div class="col-md-3">
                <select class="form-select form-select-sm" id="issue-status-${i._id}">
                  <option ${i.status === 'Pending' ? 'selected' : ''}>Pending</option>
                  <option ${i.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                  <option ${i.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
                </select>
              </div>
              <div class="col-md-7">
                <input class="form-control form-control-sm" id="issue-resp-${i._id}"
                  value="${i.adminResponse || ''}" placeholder="Admin response / resolution..." />
              </div>
              <div class="col-md-2">
                <button class="btn btn-primary btn-sm w-100" onclick="resolveIssue('${i._id}','${i.category}')">Update</button>
              </div>
            </div>
          </div>
        `).join('') : emptyState('bi-patch-check', 'No issues submitted. All clear!')}
      </div>
    `;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

async function resolveIssue(id, category) {
  const status       = document.getElementById(`issue-status-${id}`).value;
  const adminResponse = document.getElementById(`issue-resp-${id}`).value;
  try {
    await apiFetch(`/api/admin/issues/${id}`, { method: 'PUT', body: JSON.stringify({ status, category, adminResponse }) });
    showToast('Issue updated & user notified', 'success');
    renderAdminIssues(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

// ================================================================
// 2 --€ TEACHER SECTIONS
// ================================================================
async function renderTeacherOverview(area) {
  try {
    const { stats } = await apiFetch('/api/teacher/overview');
    const cards = [
      { label: 'Events Created',       val: stats.totalEvents,         icon: 'bi-calendar-event-fill',  cls: 'stat-icon-purple' },
      { label: 'Upcoming Events',       val: stats.upcomingEvents,      icon: 'bi-clock-fill',            cls: 'stat-icon-blue'   },
      { label: 'Completed Events',      val: stats.completedEvents,     icon: 'bi-check2-circle',         cls: 'stat-icon-green'  },
      { label: 'Total Registrations',   val: stats.totalRegistrations,  icon: 'bi-people-fill',           cls: 'stat-icon-gold'   },
      { label: 'Shortlisted Students',  val: stats.totalShortlisted,    icon: 'bi-person-check-fill',     cls: 'stat-icon-purple' },
      { label: 'Total Attendance',      val: stats.totalAttendance,     icon: 'bi-qr-code-scan',          cls: 'stat-icon-teal'   }
    ];
    area.innerHTML = `
      <div class="row g-3 mb-3">
        ${cards.map(c => `
          <div class="col-md-4">
            <div class="stat-card">
              <div>
                <div class="stat-card-label">${c.label}</div>
                <div class="stat-card-value">${c.val}</div>
              </div>
              <div class="stat-icon ${c.cls}"><i class="bi ${c.icon}"></i></div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="alert alert-info">
        <i class="bi bi-lightbulb-fill me-2"></i>
        <strong>Tip:</strong> Use <strong>Venue Availability</strong> to book a slot, then head to <strong>Create New Event</strong> to publish your event with auto-generated poster, rules PDF/DOCX, and attendance QR code.
      </div>
    `;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

// ---- TEACHER: VIEW ALL VENUES (Block / Floor accordion) ----
async function renderTeacherViewVenues(area) {
  area.innerHTML = loadingHTML();
  try {
    const { venues } = await apiFetch('/api/teacher/venues');

    const isSpecial = (v) => {
      const n = (v.name + ' ' + (v.description || '')).toLowerCase();
      if (n.includes('auditorium'))   return { type:'Auditorium',   color:'#E53935', bg:'#FFEBEE', icon:'bi-camera-video-fill' };
      if (n.includes('seminar hall')) return { type:'Seminar Hall', color:'#1565C0', bg:'#E3F2FD', icon:'bi-people-fill' };
      return null;
    };

    const BLOCK_LABELS = { A:'Block A', B:'Block B', D:'Block D (B.S. Pandit Memorial)', '':'Other' };
    const FLOOR_ORDER  = ['Ground Floor','1st Floor','2nd Floor','3rd Floor'];

    const blocks = {};
    venues.forEach(v => {
      const b = v.block || '';
      const f = v.floor || 'Other';
      if (!blocks[b]) blocks[b] = {};
      if (!blocks[b][f]) blocks[b][f] = [];
      blocks[b][f].push(v);
    });

    const highlights = venues.filter(v => isSpecial(v));

    const blockKeys = Object.keys(blocks).sort();
    const blockHTML = blockKeys.map((b, bi) => {
      const floors = blocks[b];
      const floorKeys = FLOOR_ORDER.filter(f => floors[f]).concat(
        Object.keys(floors).filter(f => !FLOOR_ORDER.includes(f))
      );
      const total = Object.values(floors).reduce((s, a) => s + a.length, 0);

      const floorsHTML = floorKeys.map(f => {
        const rooms = floors[f];
        return `
          <div class="mb-3">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="badge bg-secondary" style="font-size:0.7rem;">${f}</span>
              <span class="text-muted" style="font-size:0.72rem;">${rooms.length} room${rooms.length>1?'s':''}</span>
            </div>
            <div class="row g-2">
              ${rooms.map(v => {
                const sp = isSpecial(v);
                const cardBg   = sp ? sp.bg    : '#FAFAFA';
                const border   = sp ? `2px solid ${sp.color}` : '1px solid #E8D5F5';
                const badge    = sp ? `<span class="badge ms-1" style="background:${sp.color};font-size:0.6rem;"><i class="bi ${sp.icon} me-1"></i>${sp.type}</span>` : '';
                const avail    = v.isAvailable;
                return `
                  <div class="col-md-6 col-xl-4">
                    <div class="rounded-2 p-2 h-100 d-flex flex-column" style="border:${border};background:${cardBg};">
                      <div class="d-flex justify-content-between align-items-start mb-1">
                        <div>
                          <span class="fw-bold" style="font-size:0.88rem;color:${sp ? sp.color : 'var(--primary-dark)'};">${v.code}</span>
                          ${badge}
                        </div>
                        <span class="badge ${avail?'bg-success':'bg-danger'} bg-opacity-15"
                              style="font-size:0.6rem;color:${avail?'#2E7D32':'#B71C1C'};">
                          ${avail ? '● Available' : '● Unavailable'}
                        </span>
                      </div>
                      <div style="font-size:0.78rem;color:#37474F;line-height:1.3;flex:1;">
                        ${v.name.replace(/^[A-Z]-\d+[\w]*\s*[–-]\s*/,'') || v.name}
                      </div>
                      ${v.facilities && v.facilities.length ? `<div style="font-size:0.68rem;color:#9E9E9E;margin-top:3px;">${v.facilities.slice(0,3).join(' · ')}</div>` : ''}
                      <button class="btn btn-sm btn-primary mt-2 w-100 fw-semibold"
                              style="font-size:0.78rem;"
                              onclick="openVenueBookingFromView('${v._id}','${v.name.replace(/'/g,'').replace(/"/g,'')}')">
                        <i class="bi bi-calendar-plus me-1"></i>Book this Room
                      </button>
                    </div>
                  </div>`;
              }).join('')}
            </div>
          </div>`;
      }).join('');

      return `
        <div class="mb-3 border rounded-3 overflow-hidden" style="border-color:#E8D5F5!important;">
          <div class="d-flex align-items-center justify-content-between px-3 py-2"
               style="background:#EDE7F6;cursor:pointer;" onclick="toggleBlock('tv-blk-${bi}')">
            <div class="fw-bold" style="color:var(--primary-dark);font-size:0.92rem;">
              <i class="bi bi-building me-2"></i>${BLOCK_LABELS[b] || ('Block ' + b)}
            </div>
            <div class="d-flex align-items-center gap-2">
              <span class="badge" style="background:var(--primary);font-size:0.7rem;">${total} rooms</span>
              <i class="bi bi-chevron-down" id="tv-blk-${bi}-icon" style="font-size:0.78rem;transition:transform 0.2s;"></i>
            </div>
          </div>
          <div id="tv-blk-${bi}" class="p-3" style="display:block;">${floorsHTML}</div>
        </div>`;
    }).join('');

    area.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-building-check"></i>All Campus Venues</div>

        ${highlights.length ? `
        <div class="mb-3 p-3 rounded-3" style="background:#FFF8E1;border:1.5px solid #FFD54F;">
          <div class="fw-bold mb-2" style="font-size:0.85rem;color:#E65100;">
            <i class="bi bi-star-fill me-2" style="color:#FFA000;"></i>Key Venues — Auditoriums &amp; Seminar Halls
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${highlights.map(v => {
              const sp = isSpecial(v);
              return `
                <div class="d-flex align-items-center gap-2 px-3 py-2 rounded-2"
                     style="background:${sp.bg};border:1.5px solid ${sp.color};cursor:pointer;"
                     onclick="openVenueBookingFromView('${v._id}','${v.name.replace(/'/g,'').replace(/"/g,'')}')">
                  <i class="bi ${sp.icon}" style="color:${sp.color};font-size:1rem;"></i>
                  <div>
                    <div class="fw-bold" style="color:${sp.color};font-size:0.82rem;">${v.name.replace(/^[A-Z]-\d+[\w]*\s*[–-]\s*/,'') || v.name}</div>
                    <div style="font-size:0.68rem;color:#546E7A;">${v.block ? 'Block '+v.block+', '+v.floor : v.location}</div>
                  </div>
                  <i class="bi bi-calendar-plus ms-1" style="color:${sp.color};font-size:0.85rem;"></i>
                </div>`;
            }).join('')}
          </div>
        </div>` : ''}

        ${blockHTML}
      </div>`;

  } catch(err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

function openVenueBookingFromView(venueId, venueName) {
  // Switch to the Venue Availability / Booking tab and pre-fill
  navigate('teacher-venues', document.querySelector('[data-section=teacher-venues]'));
  // After render, pre-select the venue if it's in the create event form
  setTimeout(() => {
    // Show a quick booking modal
    openModal(`Book Venue – ${venueName}`, `
      <form id="quickBookForm">
        <div class="mb-3">
          <label class="form-label fw-semibold">Venue</label>
          <input class="form-control bg-light" value="${venueName}" disabled />
        </div>
        <div class="row g-3">
          <div class="col-md-4">
            <label class="form-label">Date</label>
            <input type="date" class="form-control" id="qbDate" required />
          </div>
          <div class="col-md-4">
            <label class="form-label">Start Time</label>
            <input type="time" class="form-control" id="qbStart" value="09:00" required />
          </div>
          <div class="col-md-4">
            <label class="form-label">End Time</label>
            <input type="time" class="form-control" id="qbEnd" value="17:00" required />
          </div>
          <div class="col-12">
            <label class="form-label">Purpose</label>
            <input class="form-control" id="qbPurpose" placeholder="e.g. Workshop, Guest Lecture" required />
          </div>
        </div>
        <button type="submit" class="btn btn-primary mt-3 w-100 fw-semibold">
          <i class="bi bi-calendar-check me-1"></i>Request Booking
        </button>
      </form>
    `);
    document.getElementById('quickBookForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/teacher/bookings', {
          method: 'POST',
          body: JSON.stringify({
            venueId:     venueId,
            bookingDate: document.getElementById('qbDate').value,
            startTime:   document.getElementById('qbStart').value,
            endTime:     document.getElementById('qbEnd').value,
            purpose:     document.getElementById('qbPurpose').value
          })
        });
        modalInstance.hide();
        showToast('Booking request submitted successfully!', 'success');
      } catch (err) { showToast(err.message, 'danger'); }
    };
  }, 100);
}

async function renderTeacherVenues(area) {
  try {
    const [{ bookings }, { venues }] = await Promise.all([
      apiFetch('/api/teacher/bookings'),
      apiFetch('/api/teacher/venues')
    ]);

    const today = new Date().toISOString().split('T')[0];

    area.innerHTML = `
      <!-- --€--€ REAL-TIME CHECKER --€--€ -->
      <div class="panel-card mb-4">
        <div class="panel-card-title"><i class="bi bi-search-heart me-2"></i>Real-Time Venue Availability Checker</div>
        <div class="row g-2 align-items-end">
          <div class="col-md-3">
            <label class="form-label">Date</label>
            <input type="date" class="form-control" id="chkDate" value="${today}" min="${today}" />
          </div>
          <div class="col-md-3">
            <label class="form-label">Start Time</label>
            <input type="time" class="form-control" id="chkStart" value="10:00" />
          </div>
          <div class="col-md-3">
            <label class="form-label">End Time</label>
            <input type="time" class="form-control" id="chkEnd" value="13:00" />
          </div>
          <div class="col-md-3">
            <button class="btn btn-primary w-100 fw-semibold" onclick="checkVenuesNow()">
              <i class="bi bi-lightning-charge-fill me-1"></i>Check Now
            </button>
          </div>
        </div>
        <div id="venueAvailabilityResults" class="mt-3"></div>
      </div>

      <!-- --€--€ BOOKING CALENDAR --€--€ -->
      <div class="panel-card">
        <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
          <div class="panel-card-title mb-0"><i class="bi bi-calendar3 me-2"></i>Venue Booking Calendar</div>
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-sm btn-outline-primary fw-semibold" onclick="calNav(-1)">
              <i class="bi bi-chevron-left"></i>
            </button>
            <span class="fw-bold" id="calMonthLabel" style="min-width:140px;text-align:center;color:var(--primary-dark);"></span>
            <button class="btn btn-sm btn-outline-primary fw-semibold" onclick="calNav(1)">
              <i class="bi bi-chevron-right"></i>
            </button>
            <button class="btn btn-sm btn-primary ms-2" onclick="calNav(0)">Today</button>
          </div>
        </div>

        <!-- Legend -->
        <div class="d-flex flex-wrap gap-3 mb-3" style="font-size:0.78rem;">
          <span><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:var(--primary);margin-right:4px;"></span>Booked</span>
          <span><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:#E8F5E9;border:1px solid #81C784;margin-right:4px;"></span>Today</span>
          <span><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:#EDE7F6;border:1px solid #CE93D8;margin-right:4px;"></span>Has Bookings</span>
        </div>

        <div id="venueCalendar"></div>

        <!-- Day detail panel -->
        <div id="calDayDetail" class="mt-3"></div>
      </div>
    `;

    // Store bookings globally for calendar use
    window._calBookings = bookings;
    window._calYear  = new Date().getFullYear();
    window._calMonth = new Date().getMonth(); // 0-indexed

    renderCalendar();
  } catch (err) {
    area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
}

// --€--€ CALENDAR RENDER --€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€
function renderCalendar() {
  const year  = window._calYear;
  const month = window._calMonth;
  const bookings = window._calBookings || [];

  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  document.getElementById('calMonthLabel').textContent = `${monthNames[month]} ${year}`;

  // Build a map: date string → array of bookings
  const bookingMap = {};
  bookings.forEach(b => {
    if (!bookingMap[b.bookingDate]) bookingMap[b.bookingDate] = [];
    bookingMap[b.bookingDate].push(b);
  });

  const today    = new Date().toISOString().split('T')[0];
  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const dayHeaders = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  let html = `
    <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;">
      ${dayHeaders.map(d => `
        <div style="text-align:center;font-size:0.72rem;font-weight:700;color:#9E9E9E;padding:4px 0;text-transform:uppercase;">${d}</div>
      `).join('')}
  `;

  // Empty cells before first day
  for (let i = 0; i < firstDay; i++) {
    html += `<div style="min-height:70px;"></div>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr  = `${year}-${String(month + 1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const dayBooks = bookingMap[dateStr] || [];
    const isToday  = dateStr === today;
    const hasBooks = dayBooks.length > 0;
    const isPast   = dateStr < today;

    let cellStyle = `
      min-height:70px;
      border-radius:8px;
      border:1px solid ${isToday ? '#CE93D8' : '#EEE'};
      background:${isToday ? '#EDE7F6' : hasBooks ? '#F9F5FF' : '#FAFAFA'};
      padding:5px;
      cursor:${isPast && !hasBooks ? 'default' : 'pointer'};
      transition:box-shadow 0.15s;
      position:relative;
    `;

    html += `
      <div style="${cellStyle}" onclick="showCalDay('${dateStr}')"
        onmouseover="this.style.boxShadow='0 2px 8px rgba(123,31,162,0.15)'"
        onmouseout="this.style.boxShadow='none'">
        <div style="font-size:0.82rem;font-weight:${isToday ? '800' : '600'};color:${isToday ? 'var(--primary)' : isPast ? '#BDBDBD' : 'var(--primary-dark)'};">
          ${day}${isToday ? ' <span style="font-size:0.6rem;background:var(--primary);color:#fff;padding:1px 5px;border-radius:999px;">Today</span>' : ''}
        </div>
        ${dayBooks.slice(0, 2).map(b => `
          <div style="margin-top:2px;background:var(--primary);color:#fff;border-radius:4px;padding:1px 5px;font-size:0.65rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${b.startTime} ${b.venue?.name ? b.venue.name.substring(0,10) : ''}
          </div>
        `).join('')}
        ${dayBooks.length > 2 ? `<div style="font-size:0.62rem;color:var(--primary);margin-top:1px;">+${dayBooks.length - 2} more</div>` : ''}
      </div>
    `;
  }

  html += `</div>`;
  document.getElementById('venueCalendar').innerHTML = html;
  document.getElementById('calDayDetail').innerHTML = '';
}

function calNav(dir) {
  if (dir === 0) {
    window._calYear  = new Date().getFullYear();
    window._calMonth = new Date().getMonth();
  } else {
    window._calMonth += dir;
    if (window._calMonth > 11) { window._calMonth = 0;  window._calYear++; }
    if (window._calMonth < 0)  { window._calMonth = 11; window._calYear--; }
  }
  renderCalendar();
}

function showCalDay(dateStr) {
  const bookings = (window._calBookings || []).filter(b => b.bookingDate === dateStr);
  const detail   = document.getElementById('calDayDetail');
  const today    = new Date().toISOString().split('T')[0];

  if (!detail) return;

  detail.innerHTML = `
    <div class="border rounded-3 p-3" style="border-color:#E8D5F5!important;background:#FDFAFF;">
      <div class="d-flex justify-content-between align-items-center mb-2">
        <div class="fw-bold" style="color:var(--primary-dark);font-size:0.95rem;">
          <i class="bi bi-calendar-day me-2"></i>${dateStr}
        </div>
        ${dateStr >= today ? `
          <button class="btn btn-primary btn-sm fw-semibold"
            onclick="document.getElementById('chkDate').value='${dateStr}'; document.querySelector('[data-section=teacher-venues]') && checkVenuesNow();">
            <i class="bi bi-lightning-charge me-1"></i>Check Availability for This Day
          </button>` : ''}
      </div>
      ${bookings.length ? `
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0" style="font-size:0.82rem;">
            <thead style="background:#F3E5F5;">
              <tr>
                <th>Time Slot</th><th>Venue</th><th>Booked By</th><th>Purpose</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${bookings.map(b => `
                <tr>
                  <td><span class="badge bg-light text-dark border">${b.startTime} – ${b.endTime}</span></td>
                  <td class="fw-semibold">${b.venue?.name || 'N/A'}</td>
                  <td>${b.teacher?.name || 'N/A'}</td>
                  <td>${b.purpose}</td>
                  <td>${getStatusBadge(b.status)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `<div class="text-muted small"><i class="bi bi-check-circle text-success me-2"></i>No bookings on this day – all venues are free.</div>`}
    </div>
  `;

  detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function checkVenuesNow() {
  const bookingDate = document.getElementById('chkDate')?.value;
  const startTime   = document.getElementById('chkStart')?.value;
  const endTime     = document.getElementById('chkEnd')?.value;

  if (!bookingDate || !startTime || !endTime) {
    showToast('Please select date, start time, and end time', 'warning'); return;
  }
  const resultsEl = document.getElementById('venueAvailabilityResults');
  if (!resultsEl) return;
  resultsEl.innerHTML = loadingHTML();

  try {
    const { results } = await apiFetch('/api/teacher/venues/check-availability', {
      method: 'POST', body: JSON.stringify({ bookingDate, startTime, endTime })
    });

    if (!results.length) {
      resultsEl.innerHTML = emptyState('bi-building-x', 'No venues configured. Ask Admin to add venues.');
      return;
    }

    const available = results.filter(r => r.isAvailable).length;
    resultsEl.innerHTML = `
      <div class="d-flex align-items-center gap-3 mb-3 p-2 rounded-3" style="background:#F3E5F5;">
        <div style="font-size:0.82rem;color:var(--primary-dark);">
          <i class="bi bi-info-circle me-1"></i>
          Showing availability for <strong>${bookingDate}</strong> from <strong>${startTime}</strong> to <strong>${endTime}</strong>
        </div>
        <div class="ms-auto d-flex gap-2" style="font-size:0.78rem;">
          <span style="background:#E8F5E9;color:#2E7D32;padding:3px 10px;border-radius:999px;font-weight:600;">
            ✓ ${available} Free
          </span>
          <span style="background:#FFEBEE;color:#C62828;padding:3px 10px;border-radius:999px;font-weight:600;">
            ✗ ${results.length - available} Booked
          </span>
        </div>
      </div>
      <div class="row g-3">
        ${results.map(r => `
          <div class="col-md-4">
            <div class="h-100 rounded-3 p-3" style="border:2px solid ${r.isAvailable ? '#81C784' : '#EF9A9A'};background:${r.isAvailable ? '#F1F8E9' : '#FFF5F5'};">
              <div class="d-flex justify-content-between align-items-start mb-2">
                <div>
                  <div class="fw-bold" style="color:var(--primary-dark);font-size:0.9rem;">${r.venue.name}</div>
                  <div class="text-muted" style="font-size:0.72rem;">
                    <i class="bi bi-geo-alt me-1"></i>${r.venue.location}
                    &nbsp;·&nbsp;
                    <i class="bi bi-people me-1"></i>Capacity: ${r.venue.capacity}
                  </div>
                </div>
                <span class="badge" style="background:${r.isAvailable ? '#E8F5E9' : '#FFEBEE'};color:${r.isAvailable ? '#2E7D32' : '#C62828'};font-size:0.72rem;">
                  ${r.isAvailable ? '● Available' : '● Booked'}
                </span>
              </div>
              <div class="d-flex flex-wrap gap-1 mb-2">
                ${r.venue.facilities.slice(0, 3).map(f => `
                  <span class="badge bg-light text-dark border" style="font-size:0.65rem;">${f}</span>
                `).join('')}
              </div>
              ${r.isAvailable
                ? `<button class="btn btn-success btn-sm w-100 fw-semibold"
                     onclick="bookVenueDirect('${r.venue._id}','${bookingDate}','${startTime}','${endTime}')">
                     <i class="bi bi-bookmark-check me-1"></i>Book This Slot
                   </button>`
                : `<div class="rounded-2 p-2" style="background:#FFEBEE;font-size:0.78rem;color:#C62828;">
                     <i class="bi bi-clock me-1"></i>${r.conflictReason}
                   </div>`
              }
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } catch (err) {
    resultsEl.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
}

async function bookVenueDirect(venueId, bookingDate, startTime, endTime) {
  openModal('Book Venue Slot', `
    <form id="quickBookForm">
      <div class="mb-3">
        <label class="form-label">Purpose of Booking</label>
        <input class="form-control" name="purpose" placeholder="e.g. Guest Lecture on Machine Learning" required />
      </div>
      <button type="submit" class="btn btn-primary w-100 fw-semibold">Confirm Booking</button>
    </form>
  `, 'modal-sm');
  document.getElementById('quickBookForm').onsubmit = async (e) => {
    e.preventDefault();
    const purpose = new FormData(e.target).get('purpose');
    try {
      await apiFetch('/api/teacher/bookings', { method: 'POST', body: JSON.stringify({ venueId, bookingDate, startTime, endTime, purpose }) });
      modalInstance.hide();
      showToast('Venue booked successfully!', 'success');
      renderTeacherVenues(document.getElementById('mainContentArea'));
    } catch (err) { showToast(err.message, 'danger'); }
  };
}

async function renderTeacherCreateEvent(area) {
  try {
    const { venues } = await apiFetch('/api/teacher/venues');
    const today = new Date().toISOString().split('T')[0];

    // Default registration form fields
    window._gfbFields   = [
      { id:'rf1', type:'short',     label:'Full Name',          required:true,  options:[], order:0 },
      { id:'rf2', type:'short',     label:'USN',                required:true,  options:[], order:1 },
      { id:'rf3', type:'email',     label:'Email',      required:true,  options:[], order:2 },
      { id:'rf4', type:'short',     label:'Department',         required:true,  options:[], order:3 },
      { id:'rf5', type:'number',    label:'Semester',           required:true,  options:[], order:4 },
      { id:'rf6', type:'short',     label:'Phone Number',       required:true,  options:[], order:5 },
    ];
    window._gfbFormType  = 'create';  // special mode – save inline, not via API
    window._gfbSaveUrl   = null;

    area.innerHTML = `
      <div class="gform-wrapper">

        <!-- ==== HEADER ==== -->
        <div class="gform-header">
          <div class="gform-header-title">
            <i class="bi bi-calendar-plus me-2" style="color:var(--primary);"></i>Create New Event
          </div>
          <div class="gform-header-desc">
            Fill in the event details, build your registration form, and publish – the system auto-generates
            poster PDF, rules PDF/DOCX, and attendance QR code.
          </div>
        </div>

        <form id="createEventForm" enctype="multipart/form-data">

          <!-- ==== SECTION 1: BASIC INFO ==== -->
          <div class="gform-section mt-3">
            <div class="gform-section-title"><i class="bi bi-info-circle me-2"></i>Event Information</div>
          </div>

          <div class="gform-card">
            <label class="gform-label">Event Title <span class="required-star">*</span></label>
            <input class="gform-input" name="title" placeholder="e.g. National AI Hackathon 2026" required />
          </div>

          <div class="gform-card">
  <label class="gform-label">Event Category <span class="required-star">*</span></label>
  <select class="gform-select" name="category" required>
    <option>Technical</option>
    <option>Hackathon</option>
    <option>Workshop</option>
    <option>Seminar</option>
    <option>Cultural</option>
    <option>Sports</option>
    <option>Guest Lecture</option>
    <option>Bootcamp</option>
    <option>Other</option>
  </select>
</div>

<div class="gform-card">
  <label class="gform-label">Shortlisting Required?</label>

  <div class="form-check form-switch mt-2">
    <input
      class="form-check-input"
      type="checkbox"
      role="switch"
      name="requiresShortlisting"
      value="true"
      id="requiresShortlisting"
      checked
      style="width: 2.5em; height: 1.25em; cursor:pointer;"
    />
    <label class="form-check-label ms-2" for="requiresShortlisting">
      Enable shortlisting
    </label>
  </div>

  <div class="form-text">
    ON: Registrations require teacher approval.
    OFF: Students are automatically accepted after registering.
  </div>
</div>

          <div class="gform-card">
            <label class="gform-label">Poster Subtitle <span class="required-star">*</span></label>
            <input class="gform-input" name="subtitle" placeholder="e.g. Innovate • Code • Create" required />
            <div class="form-text">Displayed in the second poster box.</div>
          </div>

          <div class="gform-card">
            <label class="gform-label">Event Description <span class="required-star">*</span></label>
            <textarea class="gform-textarea" name="description" maxlength="160"
              oninput="updatePosterDescriptionCount(this)"
              placeholder="Describe the event objectives, highlights, and what participants will gain..." required></textarea>
            <div class="form-text text-end"><span data-poster-description-count>0</span>/160 characters</div>
          </div>

          <!-- ==== SECTION 2: SCHEDULE & VENUE ==== -->
          <div class="gform-section">
            <div class="gform-section-title"><i class="bi bi-calendar3 me-2"></i>Schedule &amp; Venue</div>
          </div>

          <div class="gform-card">
            <label class="gform-label">Select Venue <span class="required-star">*</span></label>
            <select class="gform-select" name="venueId" required>
              ${venues.map(v => `<option value="${v._id}">${v.name} – Capacity: ${v.capacity} | ${v.location}</option>`).join('')}
            </select>
          </div>

          <div class="gform-card">
            <label class="gform-label">Event Date <span class="required-star">*</span></label>
            <input type="date" class="gform-input" name="eventDate" value="${today}" min="${today}" required />
          </div>

          <div class="gform-card">
            <div class="row g-3">
              <div class="col-6">
                <label class="gform-label">Start Time <span class="required-star">*</span></label>
                <input type="time" class="gform-input" name="startTime" value="10:00" required />
              </div>
              <div class="col-6">
                <label class="gform-label">End Time <span class="required-star">*</span></label>
                <input type="time" class="gform-input" name="endTime" value="16:00" required />
              </div>
            </div>
          </div>

          <div class="gform-card">
            <div class="row g-3">
              <div class="col-6">
                <label class="gform-label">Registration Start Date <span class="required-star">*</span></label>
                <input type="date" class="gform-input" name="registrationStartDate" value="${today}" required />
              </div>
              <div class="col-6">
                <label class="gform-label">Registration Deadline <span class="required-star">*</span></label>
                <input type="date" class="gform-input" name="registrationDeadline" value="${today}" required />
              </div>
            </div>
          </div>

          <!-- ==== SECTION 3: COORDINATORS ==== -->
          <div class="gform-section">
            <div class="gform-section-title"><i class="bi bi-person-badge me-2"></i>Coordinator Details</div>
          </div>

          <div class="gform-card">
            <label class="gform-label">Department <span class="required-star">*</span></label>
            <input class="gform-input" name="department" value="${currentUser.department || ''}" placeholder="e.g. Information Science and Engineering" required />
          </div>

          ${coordinatorRows('faculty', [{ name: currentUser.name, phone: '' }])}
          ${coordinatorRows('student', [{ name: '', phone: '' }])}

          <div class="gform-card">
            <label class="gform-label">Contact Email <span class="required-star">*</span></label>
            <input class="gform-input" name="contactInfo" value="${currentUser.email}" required />
          </div>

          <!-- ==== SECTION 4: PARTICIPANT SETTINGS ==== -->
<div class="gform-section" id="participantSettingsTitle">
  <div class="gform-section-title">
    <i class="bi bi-people me-2"></i>Participant Settings
  </div>
</div>

<div class="gform-card" id="participantLimitsCard">
            <div class="row g-3">
              <div class="col-6">
                <label class="gform-label">Maximum Participants <span class="required-star">*</span></label>
                <input type="number" class="gform-input" name="maxParticipants" value="100" min="1" required />
              </div>
            </div>
          </div>

          <div class="gform-card">
            <label class="gform-label">Eligibility Criteria <span class="required-star">*</span></label>
            <input class="gform-input" name="eligibilityCriteria" value="Open to all B.E./B.Tech students of GSSSIETW" required />
          </div>

          <div class="gform-card" id="registrationTypeCard">
            <label class="gform-label">Registration Type <span class="required-star">*</span></label>
            <div class="mt-2 d-flex flex-column gap-2">
              <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.88rem;">
                <input type="radio" name="teamEvent" value="false" checked style="accent-color:var(--primary);width:16px;height:16px;" onchange="toggleTeamFields(false)" />
                <div><strong>Individual Registration</strong><div style="font-size:0.78rem;color:#9E9E9E;">Each student registers alone</div></div>
              </label>
              <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.88rem;">
                <input type="radio" name="teamEvent" value="true" style="accent-color:var(--primary);width:16px;height:16px;" onchange="toggleTeamFields(true)" />
                <div><strong>Team Registration</strong><div style="font-size:0.78rem;color:#9E9E9E;">Students register as a team with members</div></div>
              </label>
            </div>
          </div>

          <div id="teamSizeFields" class="d-none">
            <div class="gform-card">
              <label class="gform-label">Team Size Range</label>
              <div class="row g-3">
                <div class="col-6">
                  <label class="gform-label" style="font-size:0.8rem;">Minimum members per team</label>
                  <input type="number" class="gform-input" name="teamMinSize" value="2" min="2" />
                </div>
                <div class="col-6">
                  <label class="gform-label" style="font-size:0.8rem;">Maximum members per team</label>
                  <input type="number" class="gform-input" name="teamMaxSize" value="4" min="2" />
                </div>
              </div>
            </div>
          </div>

          <div class="gform-card">
            <label class="gform-label">
              <i class="bi bi-whatsapp me-2" style="color:#25D366;"></i>WhatsApp Group Link
              <span class="optional-tag">(optional)</span>
            </label>
            <input class="gform-input" name="whatsappLink" placeholder="https://chat.whatsapp.com/xxxxxxxxxxxxxxx" />
            <div class="form-text" style="font-size:0.72rem;">Students will see a "Join WhatsApp Group" button after registering.</div>
          </div>

          <!-- ==== SECTION 5: RULES ==== -->
          <div class="gform-section">
            <div class="gform-section-title"><i class="bi bi-file-text me-2"></i>Rules &amp; Documents</div>
            <div class="gform-section-sub">Auto-fills the Rules PDF and DOCX document.</div>
          </div>

          <div class="gform-card">
            <label class="gform-label">Event Rules &amp; Instructions <span class="required-star">*</span></label>
            <textarea class="gform-textarea" name="rules" style="min-height:120px;" required>1. Carry your valid GSSSIETW College ID card at all times.
2. Report at the venue 15 minutes before the session begins.
3. Scan the official QR code at the venue for attendance marking.
4. Maintain discipline and respect for fellow participants and organizers.
5. Mobile phones must be in silent mode during the event.</textarea>
          </div>

          <!-- ==== SECTION 6: REGISTRATION FORM BUILDER ==== -->
          <div class="gform-section">
            <div class="gform-section-title"><i class="bi bi-ui-checks me-2"></i>Student Registration Form</div>
            <div class="gform-section-sub">Build the form students fill when registering. Add, remove or reorder questions freely.</div>
          </div>

          <!-- Inline form builder -->
          <div id="inlineFormBuilder" style="margin-top:4px;">
            <!-- rendered by renderInlineFormBuilder() -->
          </div>

          <!-- ==== SECTION 7: PUBLISH ==== -->
          <div class="gform-section">
            <div class="gform-section-title"><i class="bi bi-send me-2"></i>Publish Settings</div>
          </div>

          <div class="gform-card">
            <label class="gform-label">Initial Status <span class="required-star">*</span></label>
            <div class="mt-2 d-flex flex-column gap-2">
              <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.88rem;">
                <input type="radio" name="status" value="Registration Open" checked style="accent-color:var(--primary);width:16px;height:16px;" />
                <div><strong>Publish &amp; Open Registration</strong><div style="font-size:0.78rem;color:#9E9E9E;">Students can register immediately</div></div>
              </label>
              <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.88rem;">
                <input type="radio" name="status" value="Published" style="accent-color:var(--primary);width:16px;height:16px;" />
                <div><strong>Publish Only</strong><div style="font-size:0.78rem;color:#9E9E9E;">Visible but registration not open yet</div></div>
              </label>
              <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-size:0.88rem;">
                <input type="radio" name="status" value="Draft" style="accent-color:var(--primary);width:16px;height:16px;" />
                <div><strong>Save as Draft</strong><div style="font-size:0.78rem;color:#9E9E9E;">Hidden from students until published</div></div>
              </label>
            </div>
          </div>

          <!-- ==== SECTION 8: POSTER PREVIEW ==== -->
          <div class="gform-section">
            <div class="gform-section-title"><i class="bi bi-image me-2"></i>Event Poster</div>
            <div class="gform-section-sub">
              Your poster is generated automatically from your event details.
            </div>
          </div>

          <div class="gform-card" style="padding-bottom:20px;">
            <div id="posterPreviewArea">
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div style="font-size:0.9rem;font-weight:700;color:var(--primary-dark);">
                  <i class="bi bi-eye me-1"></i>Poster Preview
                  <span style="font-size:0.72rem;font-weight:500;color:#888;margin-left:8px;">
                    (updates as you fill the form)
                  </span>
                </div>
                <div class="d-flex gap-2 flex-wrap">
                  <button type="button" class="btn btn-sm btn-outline-primary" onclick="previewCurrentPoster()">
                    <i class="bi bi-zoom-in me-1"></i>Preview
                  </button>
                  <button type="button" class="btn btn-sm btn-primary" onclick="downloadPoster()">
                    <i class="bi bi-download me-1"></i>Download PNG
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-danger" onclick="downloadPosterPDF_ui()">
                    <i class="bi bi-file-pdf me-1"></i>Download PDF
                  </button>
                </div>
              </div>
              <!-- Loading overlay -->
              <div style="position:relative;">
                <div id="posterLoadingSpinner"
                     style="display:none;position:absolute;inset:0;z-index:10;
                            align-items:center;justify-content:center;flex-direction:column;
                            background:rgba(255,255,255,0.65);border-radius:12px;">
                  <div class="spinner-border text-primary" style="width:2.5rem;height:2.5rem;"></div>
                  <div style="margin-top:10px;font-size:0.8rem;color:#555;font-weight:600;">
                    Generating poster…
                  </div>
                </div>
                <div id="posterCanvasWrap" style="display:flex;justify-content:center;transition:opacity 0.2s;">
                  <canvas id="posterCanvas"
                    style="max-width:100%;border-radius:12px;
                           box-shadow:0 4px 24px rgba(74,20,140,0.18);display:block;">
                  </canvas>
                </div>
              </div>
            </div>
          </div>

          <!-- Submit -->
          <div class="gform-actions">
            <button type="submit" class="btn btn-primary fw-semibold px-4">
              <i class="bi bi-magic me-2"></i>Create Event &amp; Generate Documents
            </button>
            <span class="text-muted" style="font-size:0.8rem;">Auto-generates: Poster · Rules PDF · Rules DOCX · Attendance QR</span>
          </div>

        </form>
      </div>
    `;
    // Show/hide participant settings based on event category
const categorySelect = document.querySelector('#createEventForm select[name="category"]');

function updateParticipantSettings() {
  const isNonCompetitive = [
    'Guest Lecture',
    'Bootcamp',
    'Workshop',
    'Seminar'
  ].includes(categorySelect.value);

  document.getElementById('participantSettingsTitle').classList.toggle('d-none', isNonCompetitive);
  document.getElementById('participantLimitsCard').classList.toggle('d-none', isNonCompetitive);
  document.getElementById('registrationTypeCard').classList.toggle('d-none', isNonCompetitive);
  document.getElementById('teamSizeFields').classList.add('d-none');

  // Set the default shortlisting preference based on category
  const shortlistingToggle = document.getElementById('requiresShortlisting');
  if (shortlistingToggle) {
    shortlistingToggle.checked = !isNonCompetitive;
  }

  const maxParticipantsInput = document.querySelector('[name="maxParticipants"]');

  if (maxParticipantsInput) {
    maxParticipantsInput.required = !isNonCompetitive;
  }

  if (isNonCompetitive) {
    const individualRadio = document.querySelector('input[name="teamEvent"][value="false"]');
    if (individualRadio) individualRadio.checked = true;
  }
}

categorySelect.addEventListener('change', updateParticipantSettings);
updateParticipantSettings();
    // Render the inline form builder
    renderInlineFormBuilder();

    // Init the dynamic poster generator
    renderPosterTemplatePicker();

    // Live-update the poster from all event fields.
    const createForm = document.getElementById('createEventForm');
    createForm.addEventListener('input', debounce(_liveUpdatePoster, 500));
    createForm.addEventListener('change', debounce(_liveUpdatePoster, 100));

    // Form submit
    document.getElementById('createEventForm').onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creating Event...';
      try {
        const fd = new FormData(e.target);
        fd.append('facultyCoordinatorsJson', JSON.stringify(collectCoordinatorRows('faculty', e.target)));
        fd.append('studentCoordinatorsJson', JSON.stringify(collectCoordinatorRows('student', e.target)));
        // Attach the registration form fields as JSON
        fd.append('registrationFormFieldsJson', JSON.stringify(window._gfbFields || []));
        // Pass venue name + selected poster template for server-side generation
        const venueEl = document.querySelector('#createEventForm [name="venueId"]');
        if (venueEl && venueEl.selectedIndex >= 0) {
          fd.append('venueName', (venueEl.options[venueEl.selectedIndex]?.text || '').split('–')[0].trim());
        }
        if (window._selectedPosterTemplate) {
          fd.append('posterTemplateId', window._selectedPosterTemplate);
        }
        const r = await apiFetch('/api/teacher/events', { method: 'POST', body: fd });
        showToast('Event created! Poster, Rules (PDF & DOCX), and QR Code generated.', 'success');
        const evBtn = document.querySelector('[data-section="teacher-events"]');
        navigate('teacher-events', evBtn);
      } catch (err) {
        showToast(err.message, 'danger');
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-magic me-2"></i>Create Event & Generate Documents';
      }
    };

  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

// Inline form builder — delegates to renderFormBuilder
function renderInlineFormBuilder() {
  window._gfbFormType = 'create';
  renderFormBuilder();
}

function inlineAddField(type) {
  const hasOptions = ['multiple_choice','checkbox','dropdown'].includes(type);
  if (!window._gfbFields) window._gfbFields = [];
  window._gfbFields.push({
    id: gfbUid(), type, label: '', required: false,
    options: hasOptions ? ['Option 1','Option 2'] : [],
    order: window._gfbFields.length
  });
  renderInlineFormBuilder();
  setTimeout(function() {
    const inputs = document.querySelectorAll('#inlineQuestions .gfb-q-label');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }, 50);
}

function toggleTeamFields(isTeam) {
  const el = document.getElementById('teamSizeFields');
  if (el) el.classList.toggle('d-none', !isTeam);
}

// --€--€ EDIT EVENT – Google Form Style --€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€--€
function updatePosterDescriptionCount(textarea) {
  const counter = textarea.parentElement.querySelector('[data-poster-description-count]');
  if (counter) counter.textContent = textarea.value.length;
}

function coordinatorRows(type, coordinators) {
  const label = type === 'faculty' ? 'Faculty' : 'Student';
  const items = coordinators.length ? coordinators : [{ name: '', phone: '' }];
  return `
    <div class="gform-card" data-coordinator-list="${type}">
      <div class="d-flex justify-content-between align-items-center mb-2">
        <label class="gform-label mb-0">${label} Coordinators</label>
        <button type="button" class="btn btn-sm btn-outline-primary"
          onclick="addCoordinatorRow('${type}')">
          <i class="bi bi-plus-lg me-1"></i>Add ${label} Coordinator
        </button>
      </div>
      <div data-coordinator-rows>
        ${items.map(item => `
          <div class="row g-2 mb-2" data-coordinator-row>
            <div class="col-md-5">
              <input class="gform-input" data-coordinator-name
                value="${item.name || ''}" placeholder="${label} coordinator name" required />
            </div>
            <div class="col-md-5">
              <input class="gform-input" data-coordinator-phone
                value="${item.phone || ''}" placeholder="10-digit phone number" required />
            </div>
            <div class="col-md-2 d-flex align-items-center">
              <button type="button" class="btn btn-sm btn-outline-danger w-100"
                onclick="removeCoordinatorRow(this)" ${items.length === 1 ? 'disabled' : ''}
                title="Remove coordinator"><i class="bi bi-trash"></i></button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>`;
}

function addCoordinatorRow(type) {
  const container = document.querySelector(`[data-coordinator-list="${type}"] [data-coordinator-rows]`);
  if (!container) return;
  const label = type === 'faculty' ? 'Faculty' : 'Student';
  const row = document.createElement('div');
  row.className = 'row g-2 mb-2';
  row.setAttribute('data-coordinator-row', '');
  row.innerHTML = `
    <div class="col-md-5"><input class="gform-input" data-coordinator-name placeholder="${label} coordinator name" required /></div>
    <div class="col-md-5"><input class="gform-input" data-coordinator-phone placeholder="10-digit phone number" required /></div>
    <div class="col-md-2 d-flex align-items-center">
      <button type="button" class="btn btn-sm btn-outline-danger w-100"
        onclick="removeCoordinatorRow(this)" title="Remove coordinator"><i class="bi bi-trash"></i></button>
    </div>`;
  container.appendChild(row);
  container.querySelectorAll('[data-coordinator-row] button').forEach(button => button.disabled = false);
  row.querySelector('[data-coordinator-name]').focus();
}

function removeCoordinatorRow(button) {
  const container = button.closest('[data-coordinator-rows]');
  const rows = container.querySelectorAll('[data-coordinator-row]');
  if (rows.length <= 1) return;
  button.closest('[data-coordinator-row]').remove();
  const remaining = container.querySelectorAll('[data-coordinator-row]');
  remaining.forEach(row => row.querySelector('button').disabled = remaining.length === 1);
}

function collectCoordinatorRows(type, form) {
  return [...form.querySelectorAll(`[data-coordinator-list="${type}"] [data-coordinator-row]`)]
    .map(row => ({
      name: row.querySelector('[data-coordinator-name]')?.value.trim() || '',
      phone: row.querySelector('[data-coordinator-phone]')?.value.trim() || ''
    }))
    .filter(item => item.name && item.phone);
}

function showEditEventModal(ev, venues) {
  window._gfbFields = (ev.registrationFormFields && ev.registrationFormFields.length)
    ? ev.registrationFormFields
    : [
        { id:'rf1', type:'short', label:'Full Name', required:true, options:[], order:0 },
        { id:'rf2', type:'short', label:'USN', required:true, options:[], order:1 },
        { id:'rf3', type:'email', label:'College Email', required:true, options:[], order:2 },
        { id:'rf4', type:'short', label:'Department', required:true, options:[], order:3 },
        { id:'rf5', type:'number', label:'Semester', required:true, options:[], order:4 },
        { id:'rf6', type:'short', label:'Phone Number', required:true, options:[], order:5 }
      ];
  window._gfbFormType = 'edit';
  window._gfbSaveUrl = null;

  openModal(`Edit Event – ${ev.title}`, `
    <form id="editEventForm" class="gform-wrapper">
      <div class="gform-section">
        <div class="gform-section-title"><i class="bi bi-info-circle me-2"></i>Event Information</div>
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Event Title <span class="required-star">*</span></label>
        <input class="gform-input" name="title" value="${ev.title}" required />
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Category</label>
        <select class="gform-select" name="category" required>
  <option>Technical</option>
  <option>Hackathon</option>
  <option>Workshop</option>
  <option>Seminar</option>
  <option>Cultural</option>
  <option>Sports</option>
  <option>Other</option>
  <option>Guest Lecture</option>
</select>
      </div>

      <div class="gform-card mb-2">
        <label class="gform-label">Shortlisting Required?</label>
        <div class="form-check form-switch mt-2">
          <input
            class="form-check-input"
            type="checkbox"
            role="switch"
            name="requiresShortlisting"
            id="editRequiresShortlisting"
            ${ev.requiresShortlisting !== undefined
              ? (ev.requiresShortlisting ? 'checked' : '')
              : (!['Guest Lecture', 'Bootcamp', 'Workshop', 'Seminar'].includes(ev.category) ? 'checked' : '')}
            style="width:2.5em;height:1.25em;cursor:pointer;"
          />
          <label class="form-check-label ms-2" for="editRequiresShortlisting">
            Enable shortlisting
          </label>
        </div>
        <div class="form-text">
          ON: Registrations require teacher approval.
          OFF: Students are automatically accepted.
        </div>
      </div>

      <div class="gform-card mb-2">
        <label class="gform-label">Poster Subtitle <span class="required-star">*</span></label>
        <input class="gform-input" name="subtitle" value="${ev.subtitle || ''}" placeholder="e.g. Innovate • Code • Create" required />
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Description</label>
        <textarea class="gform-textarea" name="description" maxlength="160"
          oninput="updatePosterDescriptionCount(this)">${ev.description}</textarea>
        <div class="form-text text-end"><span data-poster-description-count>${ev.description.length}</span>/160 characters</div>
      </div>
      <div class="gform-section">
        <div class="gform-section-title"><i class="bi bi-calendar3 me-2"></i>Schedule &amp; Venue</div>
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Venue</label>
        <select class="gform-select" name="venueId">
          ${venues.map(v => `<option value="${v._id}" ${String(ev.venue?._id || ev.venue) === String(v._id) ? 'selected' : ''}>${v.name}</option>`).join('')}
        </select>
      </div>
      <div class="row g-2 mb-2">
        <div class="col-4">
          <div class="gform-card">
            <label class="gform-label">Event Date</label>
            <input type="date" class="gform-input" name="eventDate" value="${ev.eventDate}" />
          </div>
        </div>
        <div class="col-4">
          <div class="gform-card">
            <label class="gform-label">Start Time</label>
            <input type="time" class="gform-input" name="startTime" value="${ev.startTime}" />
          </div>
        </div>
        <div class="col-4">
          <div class="gform-card">
            <label class="gform-label">End Time</label>
            <input type="time" class="gform-input" name="endTime" value="${ev.endTime}" />
          </div>
        </div>
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Organizer Name</label>
        <input class="gform-input" name="organizerName" value="${ev.organizerName}" />
      </div>

      <div class="gform-card mb-2">
        <label class="gform-label">Faculty Coordinator</label>
        <input class="gform-input" name="facultyCoordinator" value="${ev.facultyCoordinator || ''}" />
      </div>

      <div class="gform-card mb-2">
        <label class="gform-label">Student Coordinator Name <span class="optional-tag">(optional)</span></label>
        <input class="gform-input" name="coordinatorName" value="${ev.coordinatorName || ''}" placeholder="Student coordinator full name" />
      </div>

      <div class="gform-card mb-2">
        <label class="gform-label">Student Coordinator Phone <span class="optional-tag">(optional)</span></label>
        <input class="gform-input" name="coordinatorPhone" value="${ev.coordinatorPhone || ''}" placeholder="10-digit phone number" />
      </div>

      <div class="gform-card mb-2">
        <label class="gform-label">Contact Info</label>
        <input class="gform-input" name="contactInfo" value="${ev.contactInfo}" />
      </div>
      <div class="row g-2 mb-2">
        <div class="col-6">
          <div class="gform-card">
            <label class="gform-label">Reg. Start Date</label>
            <input type="date" class="gform-input" name="registrationStartDate" value="${ev.registrationStartDate}" />
          </div>
        </div>
        <div class="col-6">
          <div class="gform-card">
            <label class="gform-label">Reg. Deadline</label>
            <input type="date" class="gform-input" name="registrationDeadline" value="${ev.registrationDeadline}" />
          </div>
        </div>
      </div>
      <div class="gform-section">
        <div class="gform-section-title"><i class="bi bi-person-badge me-2"></i>Coordinator Details</div>
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Department</label>
        <input class="gform-input" name="department" value="${ev.department || ''}" required />
      </div>
      ${coordinatorRows('faculty', ev.facultyCoordinators?.length
        ? ev.facultyCoordinators
        : [{ name: ev.facultyCoordinator, phone: ev.organizerName }])}
      ${coordinatorRows('student', ev.studentCoordinators?.length
        ? ev.studentCoordinators
        : [{ name: ev.coordinatorName, phone: ev.coordinatorPhone }])}
      <div class="gform-card mb-2">
        <label class="gform-label">Contact Email</label>
        <input class="gform-input" name="contactInfo" value="${ev.contactInfo || ''}" required />
      </div>
      <div class="gform-section">
        <div class="gform-section-title"><i class="bi bi-people me-2"></i>Participant Settings</div>
      </div>
      <div class="gform-card mb-2">
        <div class="row g-2">
          <div class="col-6">
            <label class="gform-label">Max Participants</label>
            <input type="number" class="gform-input" name="maxParticipants" value="${ev.maxParticipants}" min="1" />
          </div>
          <div class="col-6">
            <label class="gform-label">Minimum Participants</label>
            <input type="number" class="gform-input" name="minParticipants" value="${ev.minParticipants || 1}" min="1" />
          </div>
        </div>
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Eligibility Criteria</label>
        <input class="gform-input" name="eligibilityCriteria" value="${ev.eligibilityCriteria}" />
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Registration Type</label>
        <div class="mt-2 d-flex flex-column gap-2">
          <label><input type="radio" name="teamEvent" value="false" ${!ev.teamEvent ? 'checked' : ''} onchange="toggleTeamFields(false)"> Individual Registration</label>
          <label><input type="radio" name="teamEvent" value="true" ${ev.teamEvent ? 'checked' : ''} onchange="toggleTeamFields(true)"> Team Registration</label>
        </div>
      </div>
      <div id="teamSizeFields" class="${ev.teamEvent ? '' : 'd-none'}">
        <div class="gform-card mb-2">
          <div class="row g-2">
            <div class="col-6"><label class="gform-label">Minimum Team Size</label><input type="number" class="gform-input" name="teamMinSize" value="${ev.teamMinSize || 2}" min="2"></div>
            <div class="col-6"><label class="gform-label">Maximum Team Size</label><input type="number" class="gform-input" name="teamMaxSize" value="${ev.teamMaxSize || 4}" min="2"></div>
          </div>
        </div>
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">WhatsApp Group Link</label>
        <input class="gform-input" name="whatsappLink" value="${ev.whatsappLink || ''}" placeholder="https://chat.whatsapp.com/...">
      </div>
      <div class="gform-section">
        <div class="gform-section-title"><i class="bi bi-file-text me-2"></i>Rules &amp; Documents</div>
      </div>
      <div class="gform-card mb-2">
        <label class="gform-label">Rules &amp; Instructions</label>
        <textarea class="gform-textarea" name="rules" style="min-height:100px;">${ev.rules}</textarea>
      </div>
      <div class="gform-section">
        <div class="gform-section-title"><i class="bi bi-ui-checks me-2"></i>Student Registration Form</div>
      </div>
      <div id="inlineFormBuilder"></div>
      <div class="gform-section">
        <div class="gform-section-title"><i class="bi bi-send me-2"></i>Publish Settings</div>
      </div>
      <div class="gform-card mb-3">
        <label class="gform-label">Status</label>
        <select class="gform-select" name="status">
          ${['Draft','Published','Registration Open','Registration Closed','Ongoing','Completed','Cancelled']
            .map(s => `<option ${ev.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>
      <button type="submit" class="btn btn-primary w-100 fw-semibold">
        <i class="bi bi-check2-circle me-2"></i>Save Changes
      </button>
    </form>
  `);

  renderInlineFormBuilder();

  document.getElementById('editEventForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...';
    try {
      const body = Object.fromEntries(new FormData(e.target));
      
body.requiresShortlisting =
  document.getElementById('editRequiresShortlisting').checked;

body.registrationFormFieldsJson = JSON.stringify(window._gfbFields || []);
body.facultyCoordinatorsJson = JSON.stringify(collectCoordinatorRows('faculty', e.target));
body.studentCoordinatorsJson = JSON.stringify(collectCoordinatorRows('student', e.target));
      await apiFetch(`/api/teacher/events/${ev._id}`, { method: 'PUT', body: JSON.stringify(body) });
      modalInstance.hide();
      showToast('Event updated successfully!', 'success');
      renderTeacherEvents(document.getElementById('mainContentArea'));
    } catch (err) {
      showToast(err.message, 'danger');
      btn.disabled = false;
      btn.innerHTML = '<i class="bi bi-check2-circle me-2"></i>Save Changes';
    }
  };
}

async function renderTeacherEvents(area) {
  try {
    const [{ events }, { venues }] = await Promise.all([
      apiFetch('/api/teacher/events'),
      apiFetch('/api/teacher/venues')
    ]);
    window._venueList = venues;

    // Partition events into groups
    const groups = {
      upcoming:    events.filter(e => ['Published','Registration Open','Registration Closed'].includes(e.status)),
      ongoing:     events.filter(e => e.status === 'Ongoing'),
      completed:   events.filter(e => e.status === 'Completed'),
      cancelled:   events.filter(e => e.status === 'Cancelled'),
      draft:       events.filter(e => e.status === 'Draft')
    };

    const tabDefs = [
      { key: 'upcoming',  label: 'Upcoming',  icon: 'bi-calendar-event',   color: '#7B1FA2' },
      { key: 'ongoing',   label: 'Ongoing',   icon: 'bi-broadcast',        color: '#E65100' },
      { key: 'completed', label: 'Completed', icon: 'bi-patch-check-fill', color: '#2E7D32' },
      { key: 'cancelled', label: 'Cancelled', icon: 'bi-x-circle',         color: '#B71C1C' },
      { key: 'draft',     label: 'Drafts',    icon: 'bi-pencil-square',    color: '#546E7A' }
    ];

    const eventCardHTML = (ev) => {
      const isCurrent = ev.status;
      // Status-to-workflow step mapping for the status strip
      const statusSteps = [
        { s: 'Registration Open',   label: 'Open Reg',   icon: 'bi-door-open'   },
        { s: 'Ongoing',             label: 'Ongoing',    icon: 'bi-broadcast'   },
        { s: 'Completed',           label: 'Completed',  icon: 'bi-check2-all'  },
        { s: 'Cancelled',           label: 'Cancel',     icon: 'bi-x-circle'    }
      ];
      const statusBtns = statusSteps.map(step => {
        const isActive  = ev.status === step.s;
        const isDone    = ev.status === 'Completed' && step.s !== 'Cancelled';
        const isCancelled = ev.status === 'Cancelled';
        let cls = 'btn-sm px-3 py-1 rounded-pill ';
        if (isActive) {
          cls += step.s === 'Cancelled' ? 'btn-danger' : step.s === 'Ongoing' ? 'btn-warning text-dark' : 'btn-success';
        } else {
          cls += step.s === 'Cancelled' ? 'btn-outline-danger' : step.s === 'Ongoing' ? 'btn-outline-warning' : 'btn-outline-secondary';
        }
        return `<button class="btn ${cls}" style="font-size:0.78rem;font-weight:${isActive?'700':'400'};"
          onclick="changeEventStatus('${ev._id}','${step.s}',this)"
          ${isActive ? 'disabled' : ''}>
          <i class="bi ${step.icon} me-1"></i>${isActive && step.s==='Completed' ? 'Completed ✓' : step.label}
        </button>`;
      }).join('');

      return `
      <div class="mb-3 rounded-3 overflow-hidden" style="border:1px solid #E8D5F5;box-shadow:0 1px 4px rgba(123,31,162,0.07);">
        <!-- Card header strip: status color accent -->
        <div style="height:4px;background:${
          ev.status==='Completed' ? '#2E7D32' :
          ev.status==='Ongoing'   ? '#E65100' :
          ev.status==='Cancelled' ? '#B71C1C' :
          ev.status==='Registration Open' ? '#1565C0' : '#7B1FA2'
        };"></div>

        <div class="p-3">
          <!-- Title row -->
          <div class="d-flex justify-content-between align-items-start mb-2">
            <div>
              <span class="badge me-1" style="background:${
                ev.status==='Completed'?'#E8F5E9': ev.status==='Ongoing'?'#FFF3E0': ev.status==='Cancelled'?'#FFEBEE':'#EDE7F6'
              };color:${
                ev.status==='Completed'?'#2E7D32': ev.status==='Ongoing'?'#E65100': ev.status==='Cancelled'?'#B71C1C':'#6A1B9A'
              };font-size:0.72rem;font-weight:600;">${ev.status}</span>
              <span class="badge bg-light text-muted border" style="font-size:0.72rem;">${ev.category}</span>
            </div>
            <!-- Edit button — icon only, top right -->
            <button class="btn btn-sm btn-light border" style="padding:3px 8px;"
              onclick='showEditEventModal(${JSON.stringify(ev).replace(/'/g,"&#39;")}, window._venueList)' title="Edit Event">
              <i class="bi bi-pencil" style="font-size:0.8rem;"></i>
            </button>
          </div>

          <h6 class="fw-bold mb-1" style="color:var(--primary-dark);font-size:1rem;">${ev.title}</h6>
          <div class="text-muted mb-3" style="font-size:0.8rem;display:flex;flex-wrap:wrap;gap:12px;">
            <span><i class="bi bi-calendar3 me-1"></i>${ev.eventDate}</span>
            <span><i class="bi bi-clock me-1"></i>${ev.startTime} – ${ev.endTime}</span>
            <span><i class="bi bi-geo-alt me-1"></i>${ev.venue?.name || 'Campus Venue'}</span>
          </div>

          <!-- Action buttons: grouped by purpose, icon-only with tooltip -->
          <div class="d-flex flex-wrap gap-2 mb-3">
            <!-- Documents group -->
            <div class="btn-group" role="group">
              <button class="btn btn-sm btn-outline-secondary" title="Download Auto-Generated Poster (PNG)"
                onclick="downloadServerPoster('${ev._id}','${ev.title}')">
                <i class="bi bi-file-earmark-image"></i><span class="ms-1 d-none d-md-inline" style="font-size:0.78rem;">Poster</span>
              </button>
              <div class="btn-group" role="group">
                <button class="btn btn-sm btn-outline-secondary dropdown-toggle" type="button"
                  data-bs-toggle="dropdown" aria-expanded="false" title="Download Rules">
                  <i class="bi bi-file-earmark-text"></i><span class="ms-1 d-none d-md-inline" style="font-size:0.78rem;">Rules</span>
                </button>
                <ul class="dropdown-menu">
                  <li>
                    <button class="dropdown-item" type="button"
                      onclick="downloadWithAuth('/api/shared/events/${ev._id}/rules?format=pdf')">
                      <i class="bi bi-file-pdf me-2"></i>Download PDF
                    </button>
                  </li>
                  <li>
                    <button class="dropdown-item" type="button"
                      onclick="downloadWithAuth('/api/shared/events/${ev._id}/rules?format=docx')">
                      <i class="bi bi-file-word me-2"></i>Download Word
                    </button>
                  </li>
                </ul>
              </div>
            </div>

            <!-- QR -->
            <button class="btn btn-sm btn-outline-secondary" title="Show QR Code"
              onclick='showEventQRModal("${ev.title}", "${ev.qrToken}", \`${ev.qrCodeDataUrl}\`)'>
              <i class="bi bi-qr-code"></i><span class="ms-1 d-none d-md-inline" style="font-size:0.78rem;">QR</span>
            </button>

            <!-- Forms group -->
            <div class="btn-group" role="group">
              <button class="btn btn-sm btn-outline-primary" title="Build Registration Form"
                onclick="openFormBuilder('${ev._id}','registration')">
                <i class="bi bi-ui-checks"></i><span class="ms-1 d-none d-md-inline" style="font-size:0.78rem;">Reg Form</span>
              </button>
              <button class="btn btn-sm btn-outline-primary" title="Build Feedback Form"
                onclick="openFormBuilder('${ev._id}','feedback')">
                <i class="bi bi-chat-square-text"></i><span class="ms-1 d-none d-md-inline" style="font-size:0.78rem;">Feedback Form</span>
              </button>
            </div>
            ${ev.posterUrl ? `
            <!-- Poster preview thumbnail -->
            <div class="ms-auto d-none d-md-block" style="cursor:pointer;" title="Click to preview poster"
              onclick="previewServerPoster('${ev.posterUrl}','${ev.title}')">
              <img src="${ev.posterUrl}?v=${ev.updatedAt || Date.now()}" alt="Poster"
                style="height:52px;border-radius:5px;border:1.5px solid #CE93D8;box-shadow:0 2px 8px rgba(123,31,162,0.15);object-fit:cover;width:40px;" />
            </div>` : ''}
          </div>

          <!-- Status workflow strip -->
          <div class="pt-2 border-top d-flex flex-wrap align-items-center gap-2" style="border-color:#F3E5F5!important;">
            <span class="text-muted" style="font-size:0.75rem;min-width:80px;">Move to:</span>
            ${statusBtns}
          </div>
        </div>
      </div>`; };


    const tabsHTML = tabDefs.map((t, i) => `
      <li class="nav-item">
        <button class="nav-link d-flex align-items-center gap-2 ${i===0?'active':''}"
                id="evtab-${t.key}" onclick="switchEventTab('${t.key}')"
                style="font-size:0.85rem;padding:8px 14px;">
          <i class="bi ${t.icon}" style="color:${t.color};"></i>
          ${t.label}
          <span class="badge rounded-pill ms-1"
                style="background:${t.color};font-size:0.7rem;">${groups[t.key].length}</span>
        </button>
      </li>`).join('');

    const panelsHTML = tabDefs.map((t, i) => `
      <div id="evpanel-${t.key}" style="display:${i===0?'block':'none'};">
        ${groups[t.key].length
          ? groups[t.key].map(ev => eventCardHTML(ev)).join('')
          : `<div class="text-center py-4 text-muted">
               <i class="bi ${t.icon} d-block mb-2" style="font-size:2rem;color:${t.color};opacity:0.4;"></i>
               No ${t.label.toLowerCase()} events.
             </div>`
        }
      </div>`).join('');

    area.innerHTML = `
      <div class="panel-card">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div class="panel-card-title mb-0"><i class="bi bi-collection"></i>My Events (${events.length})</div>
          <button class="btn btn-primary btn-sm" onclick="navigate('teacher-create-event', document.querySelector('[data-section=teacher-create-event]'))">
            <i class="bi bi-plus-lg me-1"></i>New Event
          </button>
        </div>
        <!-- TABS -->
        <ul class="nav nav-tabs mb-3" style="border-bottom:2px solid #E8D5F5;gap:4px;" id="evTabs">
          ${tabsHTML}
        </ul>
        <!-- PANELS -->
        <div id="evPanels">
          ${panelsHTML}
        </div>
      </div>`;

  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

function switchEventTab(key) {
  // Update tab active state
  document.querySelectorAll('#evTabs .nav-link').forEach(btn => {
    btn.classList.toggle('active', btn.id === 'evtab-' + key);
  });
  // Show/hide panels
  document.querySelectorAll('#evPanels > div').forEach(panel => {
    panel.style.display = panel.id === 'evpanel-' + key ? 'block' : 'none';
  });
}

async function changeEventStatus(eventId, status, btn) {
  if (status === 'Completed' && !confirm(`Mark this event as Completed? This will:\n• Disable QR attendance\n• Enable feedback for participants\n• Send certificate-unlock emails`)) return;
  if (status === 'Cancelled' && !confirm('Cancel this event? All registered students will be notified.')) return;

  // Visual feedback on button immediately
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving...';
  }

  try {
    await apiFetch(`/api/teacher/events/${eventId}`, { method: 'PUT', body: JSON.stringify({ status }) });
    showToast(`Event marked as "${status}"${status === 'Completed' ? ' – Feedback emails sent to participants' : ''}`, 'success');
    // Re-render the whole events section so tabs and badges update
    renderTeacherEvents(document.getElementById('mainContentArea'));
  } catch (err) {
    showToast(err.message, 'danger');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = btn.dataset.origLabel || 'Retry';
    }
  }
}

// ---- GOOGLE FORM BUILDER ----
// Called from My Events page – open form builder for reg or feedback
async function openFormBuilder(eventId, formType) {
  const r = await apiFetch(`/api/teacher/events/${eventId}/detail`);
  const ev = r.event;
  const fields = formType === 'registration'
    ? (ev.registrationFormFields || [])
    : (ev.feedbackFormFields || []);

  const title   = formType === 'registration' ? 'Registration Form' : 'Feedback Form';
  const saveUrl = formType === 'registration'
    ? `/api/teacher/events/${eventId}/registration-form`
    : `/api/teacher/events/${eventId}/feedback-form`;

  // Default fields for feedback if empty
  const defaultFeedback = [
    { id:'f1', type:'multiple_choice', label:'Overall Event Rating', required:true, options:['1 - Poor','2 - Fair','3 - Good','4 - Very Good','5 - Excellent'], order:0 },
    { id:'f2', type:'multiple_choice', label:'Event Organization Rating', required:true, options:['1 - Poor','2 - Fair','3 - Good','4 - Very Good','5 - Excellent'], order:1 },
    { id:'f3', type:'multiple_choice', label:'Content Quality Rating', required:true, options:['1 - Poor','2 - Fair','3 - Good','4 - Very Good','5 - Excellent'], order:2 },
    { id:'f4', type:'multiple_choice', label:'Speaker / Resource Person Rating', required:false, options:['1 - Poor','2 - Fair','3 - Good','4 - Very Good','5 - Excellent'], order:3 },
    { id:'f5', type:'multiple_choice', label:'Venue & Arrangements Rating', required:false, options:['1 - Poor','2 - Fair','3 - Good','4 - Very Good','5 - Excellent'], order:4 },
    { id:'f6', type:'paragraph', label:'Suggestions for Improvement', required:false, options:[], order:5 },
    { id:'f7', type:'paragraph', label:'Any additional comments?', required:false, options:[], order:6 }
  ];

  window._gfbFields   = fields.length ? JSON.parse(JSON.stringify(fields)) : (formType === 'feedback' ? defaultFeedback : []);
  window._gfbSaveUrl  = saveUrl;
  window._gfbFormType = formType;
  window._gfbEventTitle = ev.title;

  openModal(`${title} Builder – ${ev.title}`,
    `<div id="gfbContainer"></div>`, 'modal-xl');

  // Override modal size
  document.querySelector('#dynamicModal .modal-dialog').style.maxWidth = '760px';
  renderFormBuilder();
}

function gfbUid() { return 'fld_' + Date.now() + '_' + Math.floor(Math.random()*1000); }

const GFB_TYPES = [
  { value:'short',          label:'Short Answer' },
  { value:'paragraph',      label:'Paragraph' },
  { value:'multiple_choice',label:'Multiple Choice' },
  { value:'checkbox',       label:'Checkboxes' },
  { value:'dropdown',       label:'Dropdown' },
  { value:'number',         label:'Number' },
  { value:'email',          label:'Email' },
  { value:'date',           label:'Date' },
  { value:'time',           label:'Time' }
];

function renderFormBuilder() {
  const fields = window._gfbFields;
  const isInline = window._gfbFormType === 'create';
  const containerId = isInline ? 'inlineFormBuilder' : 'gfbContainer';
  const container = document.getElementById(containerId);
  if (!container) return;
  const questionsId = isInline ? 'inlineQuestions' : 'gfbQuestions';
  const addFn = isInline ? 'inlineAddField' : 'gfbAddField';

  const headerTitle = window._gfbEventTitle
    ? (window._gfbEventTitle + ' — ' + (window._gfbFormType === 'feedback' ? 'Feedback' : 'Registration') + ' Form')
    : (window._gfbFormType === 'feedback' ? 'Feedback Form' : 'Registration Form');

  container.innerHTML =
    '<div style="background:#EDE7F6;border-top:6px solid var(--primary);border-radius:8px 8px 0 0;padding:14px 18px;margin-bottom:4px;">' +
      '<div style="font-size:0.95rem;font-weight:700;color:var(--primary-dark);">' + headerTitle + '</div>' +
      '<div style="font-size:0.76rem;color:#9E9E9E;margin-top:3px;">' +
        (window._gfbFormType === 'feedback'
          ? 'Students fill this after attending the event to unlock their certificate.'
          : 'Students fill this form when registering for the event.') +
      '</div>' +
    '</div>' +
    '<div id="' + questionsId + '">' +
      fields.map(function(f, idx) { return renderGFBQuestion(f, idx, addFn); }).join('') +
    '</div>' +
    '<div style="background:#fff;border:1px dashed #CE93D8;border-radius:8px;padding:12px 16px;margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
      '<span style="font-size:0.76rem;color:#9E9E9E;font-weight:600;width:100%;margin-bottom:4px;">ADD QUESTION TYPE:</span>' +
      GFB_TYPES.map(function(t) {
        return '<button type="button" class="btn btn-sm" style="font-size:0.72rem;border:1px solid #E8D5F5;background:#F9F5FF;color:var(--primary-dark);" onclick="' + addFn + '(\'' + t.value + '\')">' +
          '+ ' + t.label + '</button>';
      }).join('') +
    '</div>' +
    (!isInline ?
      '<div style="display:flex;gap:10px;margin-top:14px;align-items:center;">' +
        '<button class="btn btn-primary fw-semibold px-4" onclick="gfbSave()">' +
          '<i class="bi bi-check2-circle me-2"></i>Save Form</button>' +
        '<span style="font-size:0.78rem;color:#9E9E9E;">' + fields.length + ' question' + (fields.length !== 1 ? 's' : '') + '</span>' +
      '</div>'
    : '');
}
function renderGFBQuestion(f, idx, addFn) {
  const hasOptions = ['multiple_choice','checkbox','dropdown'].includes(f.type);
  const optionsHtml = hasOptions ? `
    <div id="opts_${f.id}" style="margin-top:8px;">
      ${(f.options||[]).map((opt, oi) => `
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
          <span style="color:#BDBDBD;font-size:0.8rem;">${f.type === 'multiple_choice' ? '◉' : f.type === 'checkbox' ? '☐' : `${oi+1}.`}</span>
          <input class="gfb-option-input" value="${opt}"
            onchange="gfbUpdateOption('${f.id}',${oi},this.value)"
            placeholder="Option ${oi+1}" />
          <button onclick="gfbRemoveOption('${f.id}',${oi})" style="border:none;background:none;color:#EF9A9A;font-size:1rem;cursor:pointer;">×</button>
        </div>
      `).join('')}
      <button class="btn btn-link btn-sm" style="font-size:0.8rem;color:var(--primary);padding:0;margin-top:4px;"
        onclick="gfbAddOption('${f.id}')">
        <i class="bi bi-plus-lg me-1"></i>Add Option
      </button>
    </div>
  ` : `<div style="margin-top:8px;color:#BDBDBD;font-size:0.82rem;font-style:italic;">
    ${f.type === 'short' ? 'Short answer text' :
      f.type === 'paragraph' ? 'Long answer text' :
      f.type === 'number' ? 'Number input' :
      f.type === 'email' ? 'Email address' :
      f.type === 'date' ? 'Date picker' :
      f.type === 'time' ? 'Time picker' : ''}
  </div>`;

  return `
    <div class="gfb-question" id="q_${f.id}" onclick="gfbActivate('${f.id}')">
      <div style="display:flex;align-items:flex-start;gap:10px;">
        <div style="flex:1;">
          <input class="gfb-q-label" value="${f.label}"
            placeholder="Question"
            onchange="gfbUpdateField('${f.id}','label',this.value)" />
        </div>
        <select class="gfb-type-select" onchange="gfbUpdateField('${f.id}','type',this.value);renderFormBuilder()">
          ${GFB_TYPES.map(t => `<option value="${t.value}" ${f.type===t.value?'selected':''}>${t.label}</option>`).join('')}
        </select>
      </div>
      ${optionsHtml}
      <div class="gfb-question-toolbar">
        <label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;color:#546E7A;cursor:pointer;">
          <input type="checkbox" ${f.required?'checked':''} style="accent-color:var(--primary);"
            onchange="gfbUpdateField('${f.id}','required',this.checked)" />
          Required
        </label>
        <div style="width:1px;height:20px;background:#E0E0E0;margin:0 4px;"></div>
        ${idx > 0 ? `<button onclick="gfbMoveUp('${f.id}')" style="border:none;background:none;color:#9E9E9E;cursor:pointer;" title="Move up">→</button>` : ''}
        ${idx < window._gfbFields.length-1 ? `<button onclick="gfbMoveDown('${f.id}')" style="border:none;background:none;color:#9E9E9E;cursor:pointer;" title="Move down">↓</button>` : ''}
        <button onclick="gfbDuplicate('${f.id}')" style="border:none;background:none;color:#9E9E9E;cursor:pointer;font-size:0.85rem;" title="Duplicate">
          <i class="bi bi-copy"></i>
        </button>
        <button onclick="gfbRemoveField('${f.id}')" style="border:none;background:none;color:#EF9A9A;cursor:pointer;font-size:1rem;" title="Delete">
          <i class="bi bi-trash"></i>
        </button>
      </div>
    </div>
  `;
}

function gfbActivate(id) {
  document.querySelectorAll('.gfb-question').forEach(el => el.classList.remove('active'));
  document.getElementById(`q_${id}`)?.classList.add('active');
}

function gfbUpdateField(id, key, val) {
  const f = window._gfbFields.find(f => f.id === id);
  if (f) f[key] = val;
}

function gfbUpdateOption(id, idx, val) {
  const f = window._gfbFields.find(f => f.id === id);
  if (f && f.options) f.options[idx] = val;
}

function gfbAddOption(id) {
  const f = window._gfbFields.find(f => f.id === id);
  if (f) { f.options = f.options || []; f.options.push(''); renderFormBuilder(); }
}

function gfbRemoveOption(id, idx) {
  const f = window._gfbFields.find(f => f.id === id);
  if (f) { f.options.splice(idx, 1); renderFormBuilder(); }
}

function gfbAddField(type) {
  const hasOptions = ['multiple_choice','checkbox','dropdown'].includes(type);
  window._gfbFields.push({
    id: gfbUid(), type, label: '', required: false,
    options: hasOptions ? ['Option 1','Option 2'] : [],
    order: window._gfbFields.length
  });
  renderFormBuilder();
  setTimeout(() => {
    const last = document.querySelector('.gfb-question:last-of-type input.gfb-q-label');
    if (last) last.focus();
  }, 50);
}

function gfbRemoveField(id) {
  window._gfbFields = window._gfbFields.filter(f => f.id !== id);
  renderFormBuilder();
}

function gfbDuplicate(id) {
  const f = window._gfbFields.find(f => f.id === id);
  if (!f) return;
  const copy = JSON.parse(JSON.stringify(f));
  copy.id = gfbUid();
  copy.label = copy.label + ' (copy)';
  const idx = window._gfbFields.findIndex(f => f.id === id);
  window._gfbFields.splice(idx + 1, 0, copy);
  renderFormBuilder();
}

function gfbMoveUp(id) {
  const idx = window._gfbFields.findIndex(f => f.id === id);
  if (idx > 0) {
    [window._gfbFields[idx-1], window._gfbFields[idx]] = [window._gfbFields[idx], window._gfbFields[idx-1]];
    renderFormBuilder();
  }
}

function gfbMoveDown(id) {
  const idx = window._gfbFields.findIndex(f => f.id === id);
  if (idx < window._gfbFields.length - 1) {
    [window._gfbFields[idx], window._gfbFields[idx+1]] = [window._gfbFields[idx+1], window._gfbFields[idx]];
    renderFormBuilder();
  }
}

async function gfbSave() {
  const fields = window._gfbFields.map((f, i) => ({ ...f, order: i }));
  try {
    await apiFetch(window._gfbSaveUrl, { method: 'PUT', body: JSON.stringify({ fields }) });
    showToast('Form saved successfully!', 'success');
    modalInstance.hide();
    renderTeacherEvents(document.getElementById('mainContentArea'));
  } catch (err) { showToast(err.message, 'danger'); }
}

function showEventQRModal(title, token, dataUrl) {
  openModal(`Attendance QR Code – ${title}`, `
    <div class="text-center py-2">
      <div class="qr-container d-inline-block mb-3">
        <img src="${dataUrl}" alt="Attendance QR Code" />
      </div>
      <div class="mb-3">
        <div class="text-muted small mb-1">QR Token (students can also type this manually)</div>
        <code class="fs-5 text-primary fw-bold">${token}</code>
      </div>
      <div class="alert alert-info text-start" style="font-size:0.82rem;">
        <i class="bi bi-info-circle me-2"></i>
        Display this QR code at the venue entrance. Only <strong>Shortlisted / Accepted</strong> students can mark attendance by scanning or entering the token in their <em>QR Code Attendance</em> page.
      </div>
    </div>
  `, 'modal-sm');
}

async function renderTeacherParticipants(area) {
  try {
    const { events } = await apiFetch('/api/teacher/events');
    if (!events.length) {
      area.innerHTML = `<div class="panel-card">${emptyState('bi-calendar-plus', 'Create an event first to manage participants.')}</div>`;
      return;
    }
    area.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-person-check"></i>Shortlisting &amp; Attendance</div>
        <div class="row g-2 align-items-center mb-3">
          <div class="col-md-5">
            <label class="form-label">Select Event</label>
            <select class="form-select" id="partEventSelect" onchange="onEventSelectChange()">
              ${events.map(e => `
  <option
    value="${e._id}"
    data-requires-shortlisting="${e.requiresShortlisting !== false}"
  >
    ${e.title} (${e.eventDate}) — ${e.status}
  </option>
`).join('')}
            </select>
          </div>
          <div class="col-md-7 d-flex gap-2 flex-wrap align-items-end">
            <button class="btn btn-outline-success btn-sm" onclick="exportParticipants('Shortlisted')">
              <i class="bi bi-file-earmark-spreadsheet me-1"></i>Export Shortlisted CSV
            </button>
            <button class="btn btn-outline-primary btn-sm" onclick="exportParticipants('All')">
              <i class="bi bi-download me-1"></i>Export All CSV
            </button>
          </div>
        </div>

        <ul class="nav nav-pills mb-3 gap-1" id="participantTabs">
          <li class="nav-item">
            <button class="nav-link active" id="tab-shortlist" onclick="switchPartTab('shortlist', this)">
              <i class="bi bi-people me-1"></i>Registrations &amp; Shortlisting
            </button>
          </li>
          <li class="nav-item">
            <button class="nav-link" id="tab-attendance" onclick="switchPartTab('attendance', this)">
              <i class="bi bi-patch-check me-1"></i>Attendance
            </button>
          </li>
        </ul>

        <div id="shortlistContainer">${loadingHTML()}</div>
        <div id="attendanceContainer" class="d-none"></div>
      </div>
    `;
    loadEventParticipants();
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

function onEventSelectChange() {
  const active = document.querySelector('#participantTabs .nav-link.active');
  if (active?.id === 'tab-attendance') loadAttendanceTab();
  else loadEventParticipants();
}

function switchPartTab(tab, btn) {
  document.querySelectorAll('#participantTabs .nav-link').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  if (tab === 'shortlist') {
    document.getElementById('shortlistContainer').classList.remove('d-none');
    document.getElementById('attendanceContainer').classList.add('d-none');
    loadEventParticipants();
  } else {
    document.getElementById('shortlistContainer').classList.add('d-none');
    document.getElementById('attendanceContainer').classList.remove('d-none');
    loadAttendanceTab();
  }
}

function exportParticipants(statusFilter) {
  const eventId = document.getElementById('partEventSelect')?.value;
  if (!eventId) return;
  const url = `/api/teacher/events/${eventId}/registrations/export` +
    (statusFilter !== 'All' ? `?status=${statusFilter}` : '');
  downloadWithAuth(url);
}


// ---- SHORTLISTING TAB ----
async function loadEventParticipants() {
  const eventId = document.getElementById('partEventSelect')?.value;
  const container = document.getElementById('shortlistContainer');

  if (!eventId || !container) return;

  container.innerHTML = loadingHTML();

  try {
    const response = await apiFetch(
      `/api/teacher/events/${eventId}/registrations`
    );

    const registrations = response.registrations || [];
    const event = response.event;

    const requiresShortlisting = event?.requiresShortlisting !== false;
    const isFinalized = event?.shortlistingFinalized === true;

    const shortlisted = registrations.filter(r =>
      ['Shortlisted', 'Accepted'].includes(r.status)
    );

    const pending = registrations.filter(r => r.status === 'Pending');

    const notShortlisted = registrations.filter(
      r => r.status === 'Not Shortlisted'
    );

    const rejected = registrations.filter(r => r.status === 'Rejected');

    const renderRows = (rows) => {
      let sno = 0;

      return rows.map(r => {
        const isShortlisted = ['Shortlisted', 'Accepted'].includes(r.status);
        const hasFormData = r.membersFormData && r.membersFormData.length > 0;
        const isTeam = r.isTeamRegistration && r.teamMembers?.length;
        const visibleTeamMembers = isTeam
  ? r.teamMembers.filter(m => m.invitationStatus === 'Accepted')
  : [];

        sno++;

        let html = `
          <tr id="row-${r._id}" style="${isTeam ? 'background:#FAFAFA;' : ''}">
            <td class="text-center text-muted" style="font-size:0.75rem;">
              ${sno}
            </td>

            ${requiresShortlisting ? `
              <td class="text-center" style="width:40px;">
                <input type="checkbox"
                       class="form-check-input reg-checkbox"
                       value="${r._id}"
                       ${isShortlisted ? 'checked' : ''}
                       ${isFinalized ? 'disabled' : ''}
                       onchange="updateSelectAllState(); updateSelCount();" />
              </td>
            ` : ''}

            <td>
              <div class="fw-semibold" style="font-size:0.88rem;">
                ${isTeam ? '<span class="badge bg-primary me-1" style="font-size:0.65rem;">LEADER</span>' : ''}
                ${r.student?.fullName || 'Student unavailable'}
              </div>
              <div style="font-size:0.72rem;color:#9E9E9E;">
                ${r.student?.email || ''}
              </div>
            </td>

            <td>
              <code style="font-size:0.78rem;color:var(--primary);">
                ${r.student?.usn || '—'}
              </code>
              <div style="font-size:0.72rem;color:#9E9E9E;">
                ${r.student?.department || ''} / Sem ${r.student?.semester || ''}
              </div>
            </td>

            <td>
              ${isTeam
                ? `<span class="fw-semibold" style="font-size:0.8rem;color:var(--primary);">
                     ${r.teamName || 'Team'}
                   </span>
                   <div style="font-size:0.72rem;color:#9E9E9E;">
${visibleTeamMembers.length + 1} members                   </div>`
                : '<span class="text-muted" style="font-size:0.78rem;">Individual</span>'}
            </td>

            <td id="status-${r._id}">
              ${getStatusBadge(r.status)}
            </td>

            <td>
              ${hasFormData
                ? `<button class="btn btn-outline-secondary btn-sm py-0"
                           onclick='showMemberFormData(${JSON.stringify(r.membersFormData).replace(/'/g, "&#39;")}, "${r.teamName || ''}")'>
                     <i class="bi bi-eye"></i>
                   </button>`
                : ''}
            </td>
          </tr>
        `;

        // Team member sub-rows
        if (isTeam) {
visibleTeamMembers.forEach((m, idx) => {
              html += `
              <tr style="background:#F8F4FF;">
                <td class="text-center text-muted"
                    style="font-size:0.75rem;color:#CE93D8!important;">
                  ${sno}.${idx + 2}
                </td>

                ${requiresShortlisting ? `
                  <td class="text-center" style="padding-left:20px;">
                    <i class="bi bi-arrow-return-right text-muted"
                       style="font-size:0.8rem;"></i>
                  </td>
                ` : ''}

                <td>
                  <div style="font-size:0.85rem;padding-left:8px;">
                    <span class="badge bg-light text-dark border me-1"
                          style="font-size:0.65rem;">
                      MEMBER ${idx + 2}
                    </span>
                    ${m.name || '—'}
                  </div>
                  <div style="font-size:0.72rem;color:#9E9E9E;padding-left:8px;">
                    ${m.email || ''}
                  </div>
                </td>

                <td>
                  <code style="font-size:0.78rem;color:var(--primary);">
                    ${m.usn || '—'}
                  </code>
                </td>

                <td>
                  <span style="font-size:0.78rem;color:#9E9E9E;">
                    ${r.teamName || 'Team'}
                  </span>
                </td>

                <td colspan="2">
                  <span class="badge bg-secondary" style="font-size:0.72rem;">
                    Follows Team Status
                  </span>
                </td>
              </tr>
            `;
          });
        }

        return html;
      }).join('');
    };

    container.innerHTML = `
      <div class="d-flex flex-wrap gap-2 align-items-center mb-3 p-3 rounded-3"
           style="background:#F3E5F5;border:1px solid #CE93D8;">

        ${requiresShortlisting ? `
          <div class="d-flex flex-wrap align-items-center gap-2 w-100">

            ${!isFinalized ? `
              <div class="d-flex align-items-center gap-2">
                <input type="checkbox"
                       class="form-check-input"
                       id="selectAllChk"
                       style="width:18px;height:18px;"
                       onchange="toggleSelectAll(this)" />

                <label for="selectAllChk"
                       class="fw-semibold mb-0"
                       style="font-size:0.85rem;color:var(--primary-dark);">
                  Select All
                </label>
              </div>

              <div class="vr" style="height:28px;"></div>

              <button class="btn btn-success btn-sm fw-semibold"
                      onclick="bulkShortlist('${eventId}', true)">
                <i class="bi bi-check2-all me-1"></i>
                Shortlist Selected
              </button>

              <button class="btn btn-outline-danger btn-sm"
                      onclick="bulkShortlist('${eventId}', false)">
                <i class="bi bi-x-circle me-1"></i>
                Remove Shortlist
              </button>

              <button class="btn btn-primary btn-sm fw-semibold ms-auto"
                      onclick="finalizeShortlisting('${eventId}')">
                <i class="bi bi-lock-fill me-1"></i>
                Finalize Shortlisting
              </button>
            ` : `
              <div class="d-flex flex-wrap align-items-center gap-2 w-100">
                <span class="badge bg-success">
                  <i class="bi bi-check-circle-fill me-1"></i>
                  Shortlisting Finalized
                </span>

                <span class="text-muted" style="font-size:0.8rem;">
                  Status changes are locked.
                </span>

                <button class="btn btn-warning btn-sm fw-semibold ms-auto"
                        onclick="reopenShortlisting('${eventId}')">
                  <i class="bi bi-unlock-fill me-1"></i>
                  Reopen Shortlisting
                </button>
              </div>
            `}
          </div>

          <div class="d-flex flex-wrap gap-3 mt-2 w-100"
               style="font-size:0.8rem;">
            <span>Total: <strong>${registrations.length}</strong></span>
            <span class="text-success">
              Shortlisted: <strong>${shortlisted.length}</strong>
            </span>
            <span class="text-primary">
              Pending: <strong>${pending.length}</strong>
            </span>
            <span class="text-danger">
              Not Shortlisted: <strong>${notShortlisted.length}</strong>
            </span>
            <span class="text-muted">
              Rejected: <strong>${rejected.length}</strong>
            </span>
          </div>
        ` : `
          <span class="text-success fw-semibold" style="font-size:0.85rem;">
            <i class="bi bi-check-circle-fill me-1"></i>
            Shortlisting disabled — registrations are automatically accepted.
          </span>

          <span class="ms-auto text-muted" style="font-size:0.78rem;">
            Total: <strong>${registrations.length}</strong>
            &nbsp;|&nbsp;
            Accepted: <strong>${registrations.filter(r => r.status === 'Accepted').length}</strong>
          </span>
        `}
      </div>

      <div class="table-responsive">
        <table class="table table-hover align-middle" style="font-size:0.83rem;">
          <thead style="background:#F3E5F5;">
            <tr>
              <th style="width:36px;font-size:0.78rem;">Si.No</th>
              ${requiresShortlisting ? '<th style="width:40px;"></th>' : ''}
              <th>Name</th>
              <th>USN / Dept</th>
              <th>Team</th>
              <th>Status</th>
              <th>Details</th>
            </tr>
          </thead>

          <tbody>
            ${registrations.length
              ? renderRows(registrations)
              : `<tr>
                   <td colspan="${requiresShortlisting ? 7 : 6}">
                     ${emptyState('bi-person-x', 'No registrations yet.')}
                   </td>
                 </tr>`
            }
          </tbody>
        </table>
      </div>
    `;

    if (requiresShortlisting && !isFinalized) {
      updateSelectAllState();
      updateSelCount();
    }

  } catch (err) {
    container.innerHTML = `
      <div class="alert alert-danger">${err.message}</div>
    `;
  }
}


// Finalize shortlisting
async function finalizeShortlisting(eventId) {
  const confirmed = confirm(
    'Are you sure you want to finalize shortlisting?\n\n' +
    'All remaining Pending registrations will be marked as Not Shortlisted.\n' +
    'You can reopen shortlisting later.'
  );

  if (!confirmed) return;

  try {
    const response = await apiFetch(
      `/api/teacher/events/${eventId}/registrations/finalize-shortlisting`,
      { method: 'PUT' }
    );

    alert(response.message || 'Shortlisting finalized successfully.');

    await loadEventParticipants();

  } catch (err) {
    alert(err.message || 'Unable to finalize shortlisting.');
  }
}


// Reopen shortlisting
async function reopenShortlisting(eventId) {
  const confirmed = confirm(
    'Are you sure you want to reopen shortlisting?\n\n' +
    'All Not Shortlisted registrations will return to Pending.\n' +
    'Teachers will be able to shortlist students again.'
  );

  if (!confirmed) return;

  try {
    const response = await apiFetch(
      `/api/teacher/events/${eventId}/registrations/reopen-shortlisting`,
      { method: 'PUT' }
    );

    alert(response.message || 'Shortlisting reopened successfully.');

    await loadEventParticipants();

  } catch (err) {
    alert(err.message || 'Unable to reopen shortlisting.');
  }
}

// ---- ATTENDANCE TAB ----
async function loadAttendanceTab() {
  const eventId = document.getElementById('partEventSelect')?.value;
  const container = document.getElementById('attendanceContainer');
  if (!eventId || !container) return;
  container.innerHTML = loadingHTML();
  try {
    const [{ registrations }, { list: attList }] = await Promise.all([
      apiFetch(`/api/teacher/events/${eventId}/registrations`),
      apiFetch(`/api/teacher/events/${eventId}/attendance`)
    ]);

    // Only shortlisted registrations
    const shortlisted = registrations.filter(r => ['Shortlisted','Accepted'].includes(r.status));

    // Build a flat list of all participants (leader + team members)
    // Each entry: { name, usn, studentId, department, isLeader, teamName, regId }
    const allParticipants = [];
    shortlisted.forEach(r => {
      allParticipants.push({
        name:       r.student.fullName,
        usn:        r.student.usn,
        studentId:  String(r.student._id),
        department: r.student.department,
        isLeader:   r.isTeamRegistration,
        teamName:   r.teamName || '',
        regId:      String(r._id)
      });
      if (r.isTeamRegistration && r.teamMembers?.length) {
        r.teamMembers.forEach(m => {
          allParticipants.push({
            name:       m.name || m.usn,
            usn:        m.usn,
            studentId:  m.usn, // used as key; actual DB id resolved server-side
            department: '',
            isLeader:   false,
            teamName:   r.teamName || '',
            regId:      String(r._id),
            isMember:   true
          });
        });
      }
    });

    // Build attendance map: studentId -> attendance record
    const attMap = {};
    attList.forEach(item => {
      if (item.attendance) attMap[String(item.student._id)] = item.attendance;
    });
    // Also map by USN for team members
    const attMapByUsn = {};
    attList.forEach(item => {
      if (item.attendance && item.student?.usn) {
        attMapByUsn[item.student.usn.toUpperCase()] = item.attendance;
      }
    });

    const present  = allParticipants.filter(p => {
      const a = p.isMember ? attMapByUsn[p.usn?.toUpperCase()] : attMap[p.studentId];
      return a?.status === 'Present';
    });
    const absent   = allParticipants.filter(p => {
      const a = p.isMember ? attMapByUsn[p.usn?.toUpperCase()] : attMap[p.studentId];
      return a?.status === 'Absent';
    });
    const unmarked = allParticipants.filter(p => {
      const a = p.isMember ? attMapByUsn[p.usn?.toUpperCase()] : attMap[p.studentId];
      return !a;
    });

    window._attEventId     = eventId;
    window._allParticipants= allParticipants;
    window._attMap         = attMap;
    window._attMapByUsn    = attMapByUsn;

    container.innerHTML = `
      <div class="row g-3">
        <!-- LEFT: Search & mark attendance -->
<div class="col-md-6">
  <label class="gform-label">Student Coordinator Name <span class="optional-tag">(optional)</span></label>
  <input class="gform-input" name="coordinatorName" placeholder="Student coordinator full name" />
</div>
<div class="col-md-6">
  <label class="gform-label">Student Coordinator Phone <span class="optional-tag">(optional)</span></label>
  <input class="gform-input" name="coordinatorPhone" placeholder="10-digit phone number" />
</div>
        <!-- RIGHT: Attendance summary -->
        <div class="col-md-6">
          <div class="border rounded-3 p-3 h-100" style="border-color:#E8D5F5!important;">
            <div class="fw-bold mb-3" style="color:var(--primary-dark);font-size:0.95rem;">
              <i class="bi bi-clipboard-data me-2"></i>Attendance Summary
            </div>
            <div class="d-flex gap-2 flex-wrap mb-3">
              <span class="badge fs-6 px-3 py-2" style="background:#E8F5E9;color:#2E7D32;border:1px solid #A5D6A7;">
                <i class="bi bi-check-circle-fill me-1"></i>Present: <strong>${present.length}</strong>
              </span>
              <span class="badge fs-6 px-3 py-2" style="background:#FFEBEE;color:#B71C1C;border:1px solid #FFCDD2;">
                <i class="bi bi-x-circle-fill me-1"></i>Absent: <strong>${absent.length}</strong>
              </span>
              <span class="badge fs-6 px-3 py-2" style="background:#F5F5F5;color:#546E7A;border:1px solid #E0E0E0;">
                <i class="bi bi-dash-circle me-1"></i>Not Marked: <strong>${unmarked.length}</strong>
              </span>
            </div>
            <div class="fw-semibold mb-2" style="font-size:0.82rem;color:#2E7D32;">
              <i class="bi bi-check2-all me-1"></i>Attended (${present.length})
            </div>
            <div style="max-height:320px;overflow-y:auto;" id="attSummaryList">
              ${present.length
                ? present.map(p => `
                    <div class="d-flex justify-content-between align-items-center py-2 px-2 mb-1 rounded-2"
                         style="background:#E8F5E9;border:1px solid #C8E6C9;">
                      <div>
                        <div class="fw-semibold" style="font-size:0.85rem;">${p.name}
                          ${p.isMember ? '<span class="badge bg-info text-dark ms-1" style="font-size:0.65rem;">MEMBER</span>' : ''}
                          ${p.teamName ? `<span class="text-muted ms-1" style="font-size:0.72rem;">(${p.teamName})</span>` : ''}
                        </div>
                        <code style="font-size:0.75rem;color:var(--primary);">${p.usn}</code>
                      </div>
                      <span class="badge bg-primary" style="font-size:0.68rem;">
                        ${(p.isMember ? attMapByUsn[p.usn?.toUpperCase()] : attMap[p.studentId])?.method || 'Manual'}
                      </span>
                    </div>`).join('')
                : `<div class="text-muted text-center py-3" style="font-size:0.85rem;">
                     <i class="bi bi-hourglass d-block mb-1" style="font-size:1.5rem;"></i>
                     No attendance marked yet.
                   </div>`
              }
            </div>
            <div class="mt-3 pt-2 border-top">
              <button class="btn btn-outline-success btn-sm" onclick="exportAttendedCSV()">
                <i class="bi bi-file-earmark-spreadsheet me-1"></i>Export Attended CSV
              </button>
            </div>
          </div>
        </div>
      </div>`;

    window._attendedList = present;
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
}

function renderAttRows(participants, attMap, attMapByUsn, eventId) {
  if (!participants.length) return `<div class="text-muted text-center py-3" style="font-size:0.85rem;">No shortlisted participants.</div>`;
  return participants.map(p => {
    const att    = p.isMember ? attMapByUsn[p.usn?.toUpperCase()] : attMap[p.studentId];
    const status = att?.status || 'Not Marked';
    const bgStyle = status === 'Present'
      ? 'background:#E8F5E9;border-color:#A5D6A7;'
      : status === 'Absent'
        ? 'background:#FFEBEE;border-color:#FFCDD2;'
        : 'background:#fff;border-color:#E8D5F5;';
    // For team members we pass USN; backend resolves to student ID
    const markTarget = p.isMember ? `'${eventId}',null,'Present','${p.usn}'` : `'${eventId}','${p.studentId}','Present'`;
    const markAbsent = p.isMember ? `'${eventId}',null,'Absent','${p.usn}'`  : `'${eventId}','${p.studentId}','Absent'`;
    return `
      <div class="d-flex justify-content-between align-items-center p-2 mb-2 rounded-2 border att-row"
           data-name="${(p.name || '').toLowerCase()}" data-usn="${(p.usn || '').toLowerCase()}"
           style="${bgStyle}">
        <div>
          <div class="fw-semibold" style="font-size:0.85rem;">${p.name}
            ${p.isMember ? '<span class="badge bg-info text-dark ms-1" style="font-size:0.65rem;">MEMBER</span>' : ''}
            ${p.teamName ? `<span class="text-muted ms-1" style="font-size:0.72rem;">(${p.teamName})</span>` : ''}
          </div>
          <code style="font-size:0.75rem;color:var(--primary);">${p.usn}</code>
          ${p.department ? `<span class="text-muted ms-2" style="font-size:0.72rem;">${p.department}</span>` : ''}
        </div>
        <div class="d-flex align-items-center gap-1">
          <span class="badge ${status === 'Present' ? 'bg-success' : status === 'Absent' ? 'bg-danger' : 'bg-secondary'}"
                style="font-size:0.72rem;">${status}</span>
          <button class="btn btn-success btn-sm py-0 px-2" style="font-size:0.78rem;"
                  onclick="markAttAndRefresh(${markTarget})">P</button>
          <button class="btn btn-outline-danger btn-sm py-0 px-2" style="font-size:0.78rem;"
                  onclick="markAttAndRefresh(${markAbsent})">A</button>
        </div>
      </div>`;
  }).join('');
}

function filterAttendanceList() {
  const q = (document.getElementById('attSearch')?.value || '').toLowerCase().trim();
  document.querySelectorAll('#attSearchResults .att-row').forEach(row => {
    const name = row.dataset.name || '';
    const usn  = row.dataset.usn  || '';
    row.style.display = (!q || name.includes(q) || usn.includes(q)) ? '' : 'none';
  });
}

async function markAttAndRefresh(eventId, studentId, status, usn) {
  try {
    await apiFetch(`/api/teacher/events/${eventId}/attendance/manual`, {
      method: 'POST',
      body: JSON.stringify({ studentId, status, usn, reason: 'Manual mark by faculty organizer' })
    });
    loadAttendanceTab();
  } catch (err) { showToast(err.message, 'danger'); }
}

function updateSelectAllState() {
  const all  = document.querySelectorAll('.reg-checkbox');
  const chkd = document.querySelectorAll('.reg-checkbox:checked');
  const master = document.getElementById('selectAllChk');
  if (!master) return;
  master.indeterminate = chkd.length > 0 && chkd.length < all.length;
  master.checked = all.length > 0 && chkd.length === all.length;
}

function updateSelCount() {
  const n = document.querySelectorAll('.reg-checkbox:checked').length;
  const el = document.getElementById('selCount');
  if (el) el.textContent = n + ' selected';
}


function toggleSelectAll(masterCheckbox) {
  const checkboxes = document.querySelectorAll('.reg-checkbox');

  checkboxes.forEach(checkbox => {
    checkbox.checked = masterCheckbox.checked;
  });

  updateSelectAllState();
  updateSelCount();
}


async function bulkShortlist(eventId, shortlist) {
  const checked = document.querySelectorAll('.reg-checkbox:checked');

  if (!checked.length) {
    showToast('Select at least one student.', 'warning');
    return;
  }

  const regIds = Array.from(checked).map(c => c.value);
  const newStatus = shortlist ? 'Shortlisted' : 'Pending';

  const confirmMsg = shortlist
    ? `Shortlist ${regIds.length} student(s)? Only newly shortlisted students will be notified by email.`
    : `Remove shortlist from ${regIds.length} student(s)?`;

  if (!confirm(confirmMsg)) return;

  try {
    const response = await apiFetch(
      `/api/teacher/events/${eventId}/registrations/bulk-shortlist`,
      {
        method: 'PUT',
        body: JSON.stringify({ regIds, status: newStatus })
      }
    );

    showToast(
      response.message || 'Registration status updated successfully.',
      'success'
    );

    loadEventParticipants();

  } catch (err) {
    showToast(err.message, 'danger');
  }
}


async function onRegCheckbox(chk, eventId) {
  updateSelectAllState();
  updateSelCount();
}

function exportAttendedCSV() {
  const list = window._attendedList || [];
  if (!list.length) { showToast('No attended students to export.', 'warning'); return; }
  const rows = ['#,Name,USN,Department,Semester,Email,Method,Marked At'];
  list.forEach((item, idx) => {
    const s = item.student || item;
    rows.push([
      idx + 1,
      '"' + (s?.fullName || '') + '"',
      s?.usn || '',
      '"' + (s?.department || '') + '"',
      s?.semester || '',
      s?.email || '',
      item.method || '',
      '"' + (item.markedAt ? new Date(item.markedAt).toLocaleString('en-IN') : '') + '"'
    ].join(','));
  });
  const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Attended_Students.csv';
  a.click();
  showToast('Attended students exported.', 'success');
}

function showMemberFormData(membersData, teamName) {
  var html = '';
  if (teamName) {
    html += '<div style="font-weight:700;color:var(--primary-dark);margin-bottom:12px;font-size:1rem;">';
    html += '<i class="bi bi-people-fill me-2"></i>Team: ' + teamName + '</div>';
  }
  membersData.forEach(function(member, idx) {
    var isLeader = idx === 0;
    html += '<div style="background:' + (isLeader ? '#EDE7F6' : '#F9F5FF') + ';border-radius:8px;border:1.5px solid ' + (isLeader ? 'var(--primary)' : '#E8D5F5') + ';padding:12px 14px;margin-bottom:10px;">';
    html += '<div style="font-weight:700;color:var(--primary-dark);margin-bottom:8px;font-size:0.88rem;display:flex;align-items:center;gap:6px;">';
    html += '<span style="background:' + (isLeader ? 'var(--primary)' : '#CE93D8') + ';color:#fff;border-radius:50%;width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-size:0.72rem;font-weight:800;">' + (idx + 1) + '</span>';
    html += (isLeader ? 'Member 1 — Team Leader' : 'Member ' + (idx + 1)) + '</div>';
    html += '<table style="width:100%;font-size:0.82rem;">';
    Object.keys(member).forEach(function(key) {
      var val = Array.isArray(member[key]) ? member[key].join(', ') : member[key];
      html += '<tr><td style="color:#9E9E9E;padding:2px 8px 2px 0;white-space:nowrap;font-weight:600;">' + key + '</td>';
      html += '<td style="color:#37474F;padding:2px 0;">' + (val || '—') + '</td></tr>';
    });
    html += '</table></div>';
  });
  openModal('Registration Details', html, 'modal-lg');
}

async function setRegStatus(regId, status) {
  try {
    await apiFetch(`/api/teacher/registrations/${regId}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
    showToast(`Student ${status} & email notification sent`, 'success');
    loadEventParticipants();
  } catch (err) { showToast(err.message, 'danger'); }
}

async function markManualAtt(eventId, studentId, status) {
  try {
    await apiFetch(`/api/teacher/events/${eventId}/attendance/manual`, {
      method: 'POST', body: JSON.stringify({ studentId, status, reason: 'Manual mark by faculty organizer' })
    });
    showToast(`Attendance marked: ${status}`, 'success');
    loadEventParticipants();
  } catch (err) { showToast(err.message, 'danger'); }
}

async function renderTeacherFeedback(area) {
  try {
    const { events } = await apiFetch('/api/teacher/events');
    if (!events.length) {
      area.innerHTML = `<div class="panel-card">${emptyState('bi-bar-chart', 'No events found.')}</div>`;
      return;
    }
    area.innerHTML = `
      <div class="panel-card">
        <div class="d-flex justify-content-between align-items-end mb-3">
          <div class="col-md-6">
            <label class="form-label">Select Your Event</label>
            <select class="form-select" id="fbEventSelect" onchange="loadFeedbackReport()">
              ${events.map(e => `<option value="${e._id}">${e.title} (${e.status})</option>`).join('')}
            </select>
          </div>
          <button class="btn btn-outline-success btn-sm" onclick="exportFeedbackCSV()">
            <i class="bi bi-file-earmark-spreadsheet me-1"></i>Export CSV
          </button>
          <button class="btn btn-outline-danger btn-sm" onclick="exportFeedbackPDF()">
            <i class="bi bi-file-earmark-pdf me-1"></i>Export PDF
          </button>
        </div>
        <div id="feedbackReportBody">${loadingHTML()}</div>
      </div>
    `;
    loadFeedbackReport();
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

let latestFeedbackRows = [];
async function loadFeedbackReport() {
  const eventId = document.getElementById('fbEventSelect')?.value;
  if (!eventId) return;
  document.getElementById('feedbackReportBody').innerHTML = loadingHTML();
  try {
    const { summary, feedbacks } = await apiFetch(`/api/teacher/events/${eventId}/feedback`);
    latestFeedbackRows = feedbacks;

    document.getElementById('feedbackReportBody').innerHTML = `
      <div class="row g-2 mb-3">
        ${[
          ['Responses', summary.totalResponses, 'bi-chat-dots'],
          ['Overall', `${summary.overallRating}/5`, 'bi-star-fill'],
          ['Organization', `${summary.organizationRating}/5`, 'bi-diagram-3'],
          ['Content', `${summary.contentQuality}/5`, 'bi-book'],
          ['Speaker', `${summary.speakerRating}/5`, 'bi-person-video'],
          ['Venue', `${summary.venueRating}/5`, 'bi-building']
        ].map(([label, val, icon]) => `
          <div class="col">
            <div class="rating-box">
              <i class="bi ${icon} text-primary mb-1"></i>
              <div class="rating-label">${label}</div>
              <div class="rating-value">${val}</div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="table-responsive">
        <table class="table table-sm table-bordered align-middle" style="font-size:0.82rem;">
          <thead class="table-light">
            <tr><th>Student (USN)</th><th>Overall</th><th>Org.</th><th>Content</th><th>Speaker</th><th>Venue</th><th>Comments & Suggestions</th></tr>
          </thead>
          <tbody>
            ${feedbacks.length ? feedbacks.map(f => `
              <tr>
                <td>${f.student?.fullName}<div class="text-muted" style="font-size:0.72rem;">${f.student?.usn}</div></td>
                <td class="text-center fw-bold text-primary">${f.overallRating}</td>
                <td class="text-center">${f.organizationRating}</td>
                <td class="text-center">${f.contentQuality}</td>
                <td class="text-center">${f.speakerRating}</td>
                <td class="text-center">${f.venueRating}</td>
                <td class="text-muted">${[f.comments, f.suggestions ? `Suggestion: ${f.suggestions}` : ''].filter(Boolean).join(' | ') || '–'}</td>
              </tr>
            `).join('') : `<tr><td colspan="7">${emptyState('bi-chat-square', 'No feedback submitted for this event yet.')}</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    document.getElementById('feedbackReportBody').innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
}

function exportFeedbackCSV() {
  if (!latestFeedbackRows.length) { showToast('No feedback data to export', 'warning'); return; }
  const headers = 'USN,Student Name,Overall,Organization,Content,Speaker,Venue,Suggestions,Comments';
  const rows = latestFeedbackRows.map(f =>
    `"${f.student?.usn}","${f.student?.fullName}",${f.overallRating},${f.organizationRating},${f.contentQuality},${f.speakerRating},${f.venueRating},"${(f.suggestions||'').replace(/"/g,'–')}","${(f.comments||'').replace(/"/g,'–')}"`
  );
  const blob = new Blob([[headers, ...rows].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'GSSSIETW-Event-Feedback-Report.csv'; a.click();
  showToast('Feedback CSV exported', 'success');
}

function exportFeedbackPDF() {
  const eventId = document.getElementById('fbEventSelect')?.value;
  if (!eventId) { showToast('Select an event first', 'warning'); return; }
  if (!latestFeedbackRows.length) { showToast('No feedback data to export', 'warning'); return; }
  downloadWithAuth(`/api/teacher/events/${eventId}/feedback/pdf`);
  showToast('Generating PDF report...', 'info');
}

// ================================================================
// TEACHER -- STUDENT EVENT LOOKUP
// ================================================================

// Correct USN branch codes as per GSSSIETW
// 4GW24CS015 = CSE, 4GW24CI015 = CSE-AIML, 4GW24IS015 = ISE,
// 4GW24EC015 = ECE, 4GW24EE015 = EEE, 4GW24AD015 = AIDS, 4GW24AI015 = AIML
const USN_BRANCH_MAP = {
  'CS': 'Computer Science & Engineering',
  'CI': 'Computer Science & Engineering (AI/ML)',
  'IS': 'Information Science & Engineering',
  'EC': 'Electronics & Communication Engineering',
  'EE': 'Electrical & Electronics Engineering',
  'AD': 'Artificial Intelligence & Data Science',
  'AI': 'Artificial Intelligence & Machine Learning'
};

// Generate pass-out year options dynamically:
// earliest = current year (students who already passed)
// latest   = current year + 4 (students joining this year pass out in 4 years)
function getPassOutYears() {
  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = currentYear - 3; y <= currentYear + 4; y++) {
    years.push(y);
  }
  return years;
}

async function renderTeacherStudentLookup(area) {
  const yearOptions = getPassOutYears()
    .map(y => `<option value="${y}">${y}</option>`)
    .join('');

  area.innerHTML = `
    <div class="panel-card">
      <div class="panel-card-title"><i class="bi bi-search"></i>Student Event Participation Lookup</div>
      <p class="text-muted mb-3" style="font-size:0.85rem;">
        Shows only students who <strong>attended</strong> an event and have a <strong>certificate issued</strong>.
        Filter by department and year of passing, then search by name or USN.
      </p>

      <!-- FILTERS -->
      <div class="row g-2 mb-3 align-items-end">
        <div class="col-md-3">
          <label class="form-label fw-semibold" style="font-size:0.82rem;">Department</label>
          <select class="form-select" id="slDept">
            <option value="">All Departments</option>
            <option value="CS">CSE – Computer Science &amp; Engineering</option>
            <option value="CI">CSE-AIML – CS (AI/ML)</option>
            <option value="IS">ISE – Information Science &amp; Engineering</option>
            <option value="EC">ECE – Electronics &amp; Communication</option>
            <option value="EE">EEE – Electrical &amp; Electronics</option>
            <option value="AD">AIDS – AI &amp; Data Science</option>
            <option value="AI">AIML – Artificial Intelligence &amp; ML</option>
          </select>
        </div>
        <div class="col-md-2">
          <label class="form-label fw-semibold" style="font-size:0.82rem;">Year of Passing</label>
          <select class="form-select" id="slYear">
            <option value="">All Years</option>
            ${yearOptions}
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label fw-semibold" style="font-size:0.82rem;">Search by Name or USN</label>
          <input class="form-control" id="slSearch" placeholder="e.g. Bhuvana or 4GW24IS015" />
        </div>
        <div class="col-md-2">
          <button class="btn btn-primary w-100" onclick="runStudentLookup()">
            <i class="bi bi-search me-1"></i>Search
          </button>
        </div>
        <div class="col-md-1">
          <button class="btn btn-outline-secondary w-100" title="Reset" onclick="
            document.getElementById('slDept').value='';
            document.getElementById('slYear').value='';
            document.getElementById('slSearch').value='';
            document.getElementById('slResults').innerHTML='';
            document.getElementById('slSummary').classList.add('d-none');">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      </div>

      <!-- SUMMARY BAR -->
      <div id="slSummary" class="d-none mb-3 p-2 rounded-3 d-flex justify-content-between align-items-center"
           style="background:#EDE7F6;border:1px solid #CE93D8;font-size:0.83rem;">
        <span id="slSummaryText" style="color:var(--primary-dark);font-weight:600;"></span>
        <button class="btn btn-sm btn-outline-success" onclick="downloadStudentLookupCSV()">
          <i class="bi bi-file-earmark-spreadsheet me-1"></i>Download CSV
        </button>
      </div>

      <!-- RESULTS -->
      <div id="slResults"></div>
    </div>
  `;
}

// Holds last result for CSV download
window._slLastResult = [];

async function runStudentLookup() {
  const dept   = document.getElementById('slDept').value.trim();
  const year   = document.getElementById('slYear').value.trim();
  const search = document.getElementById('slSearch').value.trim();
  const resultsEl = document.getElementById('slResults');
  const summaryEl = document.getElementById('slSummary');
  const summaryTxt = document.getElementById('slSummaryText');

  resultsEl.innerHTML = loadingHTML();
  summaryEl.classList.add('d-none');

  try {
    const params = new URLSearchParams();
    if (dept)   params.set('dept', dept);
    if (year)   params.set('year', year);
    if (search) params.set('search', search);

    const { students } = await apiFetch(`/api/teacher/student-lookup?${params}`);
    window._slLastResult = students;

    if (!students.length) {
      resultsEl.innerHTML = emptyState('bi-person-x', 'No students found matching your filters.');
      return;
    }

    // Build dept label from USN code
    const deptLabel = dept
      ? (document.getElementById('slDept').options[document.getElementById('slDept').selectedIndex].text)
      : 'All Departments';
    const yearLabel = year ? `Passing ${year}` : 'All Years';

    summaryTxt.textContent = `${students.length} student${students.length > 1 ? 's' : ''} found  |  ${deptLabel}  |  ${yearLabel}`;
    summaryEl.classList.remove('d-none');

    resultsEl.innerHTML = students.map(s => {
      const eventRows = s.events.length ? s.events.map((ev, i) => `
        <tr>
          <td class="text-muted" style="font-size:0.78rem;">${i + 1}</td>
          <td class="fw-semibold" style="font-size:0.82rem;">${ev.title}</td>
          <td><span class="badge bg-light text-dark border" style="font-size:0.72rem;">${ev.category}</span></td>
          <td style="font-size:0.82rem;">${ev.eventDate}</td>
          <td style="font-size:0.82rem;">${ev.startTime} – ${ev.endTime}</td>
          <td><span class="badge bg-success"><i class="bi bi-check2 me-1"></i>Present</span></td>
          <td><span class="badge bg-primary"><i class="bi bi-award me-1"></i>Certified</span></td>
        </tr>`).join('')
        : `<tr><td colspan="7" class="text-muted text-center py-2" style="font-size:0.8rem;">No certified events.</td></tr>`;

      return `
        <div class="border rounded-3 mb-3 overflow-hidden" style="border-color:#E8D5F5!important;">
          <div class="d-flex justify-content-between align-items-center px-3 py-2"
               style="background:#F3E5F5;border-bottom:1px solid #E8D5F5;">
            <div>
              <span class="fw-bold" style="color:var(--primary-dark);font-size:0.95rem;">${s.fullName}</span>
              <code class="ms-2" style="font-size:0.78rem;color:var(--primary);">${s.usn}</code>
              <span class="ms-2 text-muted" style="font-size:0.78rem;">${s.department}</span>
            </div>
            <div class="d-flex gap-2 align-items-center">
              <span class="badge" style="background:var(--primary);font-size:0.72rem;">
                ${s.events.length} event${s.events.length !== 1 ? 's' : ''}
              </span>
              <span class="badge bg-success" style="font-size:0.72rem;">
                <i class="bi bi-award me-1"></i>${s.events.length} certified
              </span>
            </div>
          </div>
          <div class="table-responsive px-2 py-1">
            <table class="table table-sm table-hover mb-1 align-middle">
              <thead style="font-size:0.75rem;color:#9E9E9E;">
                <tr>
                  <th>#</th><th>Event</th><th>Category</th>
                  <th>Date</th><th>Time</th><th>Attended</th><th>Certificate</th>
                </tr>
              </thead>
              <tbody>${eventRows}</tbody>
            </table>
          </div>
        </div>`;
    }).join('');

  } catch (err) {
    resultsEl.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
}

function downloadStudentLookupCSV() {
  const data = window._slLastResult || [];
  if (!data.length) { showToast('No data to export', 'warning'); return; }

  const rows = [['Full Name','USN','Department','Year of Passing',
                  'Event Title','Category','Event Date','Time','Attended','Certificate']];

  data.forEach(s => {
    s.events.forEach(ev => {
      rows.push([
        '"' + s.fullName + '"', s.usn, '"' + s.department + '"', s.passOutYear || '',
        '"' + ev.title + '"', ev.category, ev.eventDate,
        ev.startTime + ' - ' + ev.endTime,
        'Present', 'Issued'
      ]);
    });
  });

  const csv = rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const deptEl = document.getElementById('slDept');
  const yearEl = document.getElementById('slYear');
  const deptVal = deptEl ? deptEl.value || 'All' : 'All';
  const yearVal = yearEl ? yearEl.value || 'All' : 'All';
  a.download = 'GSSSIETW_Student_Participation_' + deptVal + '_' + yearVal + '.csv';
  a.click();
  showToast('CSV downloaded', 'success');
}

// ================================================================
// 3 --€ STUDENT SECTIONS
// ================================================================
async function renderStudentOverview(area) {
  try {
    const { stats, pendingFeedbackEvents, deptStats, myDepartment } = await apiFetch('/api/student/overview');
    const cards = [
      { label: 'Upcoming Events',     val: stats.availableUpcoming,    icon: 'bi-calendar-event-fill',  cls: 'stat-icon-purple' },
      { label: 'My Registrations',    val: stats.registeredCount,      icon: 'bi-ticket-perforated-fill',cls: 'stat-icon-blue'   },
      { label: 'Shortlisted',         val: stats.shortlistedCount,     icon: 'bi-patch-check-fill',      cls: 'stat-icon-green'  },
      { label: 'Events Attended',     val: stats.attendanceCount,      icon: 'bi-qr-code-scan',          cls: 'stat-icon-teal'   },
      { label: 'Pending Feedback',    val: stats.pendingFeedbackCount, icon: 'bi-chat-square-dots-fill', cls: 'stat-icon-gold'   },
      { label: 'Certificates Earned', val: stats.certificatesCount,    icon: 'bi-award-fill',            cls: 'stat-icon-red'    }
    ];

    // Dept chart data — sort by count descending
    const DEPT_SHORT = {
      'Computer Science & Engineering':              'CSE',
      'Computer Science & Engineering (AI/ML)':      'CSE-AIML',
      'Information Science & Engineering':           'ISE',
      'Electronics & Communication Engineering':     'ECE',
      'Electrical & Electronics Engineering':        'EEE',
      'Artificial Intelligence & Data Science':      'AIDS',
      'Artificial Intelligence & Machine Learning':  'AIML'
    };
    const deptEntries = Object.entries(deptStats || {}).sort((a, b) => b[1] - a[1]);
    const deptLabels  = deptEntries.map(e => DEPT_SHORT[e[0]] || e[0]);
    const deptCounts  = deptEntries.map(e => e[1]);
    const myDeptShort = DEPT_SHORT[myDepartment] || myDepartment || '';
    const myDeptIdx   = deptLabels.indexOf(myDeptShort);
    const myDeptCount = myDeptIdx >= 0 ? deptCounts[myDeptIdx] : 0;
    const totalRegs   = deptCounts.reduce((a, b) => a + b, 0) || 1;
    const myDeptPct   = Math.round((myDeptCount / totalRegs) * 100);
    const topDept     = deptLabels[0] || '';
    const isMyDeptTop = myDeptShort === topDept;

    // Motivational message based on dept ranking
    const rank = myDeptIdx + 1;
    const motiveMsgs = [
      { icon: '🏆', msg: `${myDeptShort} is leading the campus! You're on the winning team — keep the streak alive!` },
      { icon: '🔥', msg: `${myDeptShort} is #${rank} — so close to the top! One more registration and you could overtake ${topDept}!` },
      { icon: '⚡', msg: `${myDeptShort} is #${rank} on the leaderboard. Time to level up — your branch needs you!` },
      { icon: '🚀', msg: `${myDeptShort} is ranked #${rank}. Climb higher — register for an event and move your branch up the chart!` },
      { icon: '💪', msg: `${myDeptShort} is ranked #${rank}. Every registration counts — be the one who makes the difference!` }
    ];
    const motiveIdx = isMyDeptTop ? 0 : Math.min(rank - 1, motiveMsgs.length - 1);
    const motive    = motiveMsgs[motiveIdx];

    // Bar colors — highlight student's own dept
    const barColors = deptLabels.map(d =>
      d === myDeptShort ? '#7B1FA2' : 'rgba(123,31,162,0.25)'
    );
    const borderColors = deptLabels.map(d =>
      d === myDeptShort ? '#4A148C' : 'rgba(123,31,162,0.5)'
    );

    area.innerHTML = `
      ${pendingFeedbackEvents.length ? `
        <div class="alert alert-warning d-flex justify-content-between align-items-center mb-3">
          <div>
            <i class="bi bi-exclamation-circle-fill me-2"></i>
            <strong>Action Required:</strong> Submit feedback for
            <strong>"${pendingFeedbackEvents[0].title}"</strong> to unlock your participation certificate!
          </div>
          <button class="btn btn-warning btn-sm fw-semibold ms-3" style="white-space:nowrap;"
            onclick="navigate('student-certificates', document.querySelector('[data-section=student-certificates]'))">
            Submit Feedback →
          </button>
        </div>
      ` : ''}

      <div class="row g-3 mb-3 student-stat-grid">
        ${cards.map(c => `
          <div class="col-md-4">
            <div class="stat-card">
              <div>
                <div class="stat-card-label">${c.label}</div>
                <div class="stat-card-value">${c.val}</div>
              </div>
              <div class="stat-icon ${c.cls}"><i class="bi ${c.icon}"></i></div>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- DEPARTMENT PARTICIPATION CHART -->
      <div class="panel-card mb-3">
        <div class="panel-card-title"><i class="bi bi-bar-chart-fill" style="color:var(--primary);"></i>Department Event Participation Race 🏁</div>

        <!-- Motivational banner -->
        <div class="mb-3 p-3 rounded-3 d-flex align-items-center gap-3"
             style="background:linear-gradient(135deg,#EDE7F6,#F3E5F5);border:1.5px solid #CE93D8;">
          <div style="font-size:2rem;line-height:1;">${motive.icon}</div>
          <div>
            <div class="fw-bold" style="color:var(--primary-dark);font-size:0.95rem;">${motive.msg}</div>
            <div class="mt-1" style="font-size:0.8rem;color:#7B1FA2;">
              Your department <strong>${myDeptShort}</strong> has
              <strong>${myDeptCount}</strong> registration${myDeptCount !== 1 ? 's' : ''} —
              that's <strong>${myDeptPct}%</strong> of all campus registrations.
              ${!isMyDeptTop ? `<span style="color:#E53935;">Don't let <strong>${topDept}</strong> have all the fun!</span>` : '<span style="color:#2E7D32;">Keep dominating! 💚</span>'}
            </div>
          </div>
        </div>

<div style="height: 280px; position: relative;">
  <canvas id="deptParticipationChart"></canvas>
</div>
        <div class="mt-2 text-center" style="font-size:0.75rem;color:#9E9E9E;">
          Total campus event registrations: <strong>${totalRegs}</strong> &nbsp;|&nbsp;
          Your dept share: <strong>${myDeptPct}%</strong>
          &nbsp;|&nbsp; <span style="display:inline-block;width:12px;height:12px;background:#7B1FA2;border-radius:2px;"></span> = your department
        </div>
      </div>

      <div class="alert" style="background:#EDE7F6;border:1px solid #CE93D8;color:var(--primary-dark);font-size:0.85rem;">
        <i class="bi bi-info-circle-fill me-2"></i>
        <strong>Certificate eligibility:</strong> You must register → get shortlisted → attend the event → submit feedback.
        Only after all 4 steps, your certificate gets generated automatically.
      </div>
    `;

    // Render chart after DOM is set
    if (deptLabels.length) {
      new Chart(document.getElementById('deptParticipationChart'), {
        type: 'bar',
        data: {
          labels: deptLabels,
          datasets: [{
            label: 'Registrations',
            data: deptCounts,
            backgroundColor: barColors,
            borderColor: borderColors,
            borderWidth: 2,
            borderRadius: 8,
            borderSkipped: false
          }]
        },
        options: {
  responsive: true,
  maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: function(ctx) {
                  const pct = Math.round((ctx.raw / totalRegs) * 100);
                  const isMe = ctx.label === myDeptShort;
                  return ` ${ctx.raw} registration${ctx.raw !== 1 ? 's' : ''} (${pct}%)${isMe ? ' ← YOU' : ''}`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { stepSize: 1, font: { size: 11 } },
              grid: { color: '#F3E5F5' }
            },
            x: {
              ticks: { font: { size: 11, weight: 'bold' } },
              grid: { display: false }
            }
          }
        }
      });
    }

  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

async function renderStudentBrowse(area) {
  area.innerHTML = `
    <div class="panel-card">
      <div class="panel-card-title"><i class="bi bi-compass"></i>Browse Campus Events</div>
      <div class="row g-2 mb-3">
        <div class="col-md-4">
          <input class="form-control" id="evSearch" placeholder="Search events..." oninput="filterStudentEvents()" />
        </div>
        <div class="col-md-3">
          <select class="form-select" id="evCat" onchange="filterStudentEvents()">
            <option value="All">All Categories</option>
            <option>Technical</option><option>Workshop</option><option>Hackathon</option>
            <option>Seminar</option><option>Cultural</option><option>Guest Lecture</option><option>Bootcamp</option>
          </select>
        </div>
        <div class="col-md-3">
          <input type="date" class="form-control" id="evDate" onchange="filterStudentEvents()" />
        </div>
        <div class="col-md-2">
          <button class="btn btn-outline-secondary w-100" onclick="
            document.getElementById('evSearch').value='';
            document.getElementById('evDate').value='';
            document.getElementById('evCat').value='All';
            filterStudentEvents();">Reset</button>
        </div>
      </div>
      <div class="row g-3" id="studentEventsGrid">
        ${loadingHTML()}
      </div>
    </div>
  `;
  filterStudentEvents();
}

async function filterStudentEvents() {
  const search   = document.getElementById('evSearch')?.value || '';
  const category = document.getElementById('evCat')?.value || 'All';
  const date     = document.getElementById('evDate')?.value || '';
  const grid     = document.getElementById('studentEventsGrid');
  if (!grid) return;
  grid.innerHTML = loadingHTML();

  try {
    const params = new URLSearchParams({ search, category, date });
    const { events } = await apiFetch(`/api/student/events?${params}`);
    
    // Display recently created events first
events.sort((a, b) => {
  return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
});

    if (!events.length) {
      grid.innerHTML = `<div class="col-12">${emptyState('bi-calendar-x', 'No events match your search. Try different filters.')}</div>`;
      return;
    }

    grid.innerHTML = events.map(ev => `
      <div class="col-12 col-md-6 col-xl-4">
        <div class="event-card">
          <div class="event-card-top">
            <div class="d-flex justify-content-between align-items-start">
              <span class="badge bg-white bg-opacity-20 border border-white border-opacity-25" style="color:#fff;font-size:0.72rem;">${ev.category}</span>
              ${getStatusBadge(ev.status)}
            </div>
            <h6 class="fw-bold mt-2 mb-0" style="font-size:1rem;">${ev.title}</h6>
          </div>
          <div class="event-card-body">
            <p class="text-muted mb-2" style="font-size:0.82rem;line-height:1.5;">${ev.description.substring(0, 120)}${ev.description.length > 120 ? '...' : ''}</p>
            <div class="text-muted" style="font-size:0.8rem;line-height:1.9;">
              <div><i class="bi bi-calendar3 me-2 text-primary"></i><strong>${ev.eventDate}</strong> &nbsp; ${ev.startTime} – ${ev.endTime}</div>
              <div><i class="bi bi-geo-alt me-2 text-primary"></i>${ev.venue?.name || 'Campus Venue'}</div>
              <div><i class="bi bi-person me-2 text-primary"></i>Coordinator: ${ev.facultyCoordinator}</div>
              ${ev.coordinatorPhone ? `<div><i class="bi bi-telephone me-2 text-primary"></i>${ev.coordinatorName || ev.facultyCoordinator}: ${ev.coordinatorPhone}</div>` : ''}
              <div><i class="bi bi-clock me-2 text-primary"></i>Register by: <strong>${ev.registrationDeadline}</strong></div>
              ${ev.teamEvent ? `<div><i class="bi bi-people-fill me-2 text-primary"></i>Team Event – ${ev.teamMinSize}–${ev.teamMaxSize} members</div>` : '<div><i class="bi bi-person-check me-2 text-primary"></i>Individual Registration</div>'}
            </div>
          </div>
          <div class="event-card-footer">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <div>
                <span class="badge bg-light text-dark border" style="font-size:0.72rem;">
                  <i class="bi bi-people me-1"></i>${ev.availableSeats} seats left
                </span>
              </div>
              <div class="d-flex gap-1">
                <button class="btn btn-outline-secondary btn-sm" onclick="downloadWithAuth('/api/shared/events/${ev._id}/poster')" title="Download Poster">
                  <i class="bi bi-file-earmark-image"></i>
                </button>
                <div class="btn-group">
                  <button class="btn btn-outline-secondary btn-sm dropdown-toggle" type="button"
                    data-bs-toggle="dropdown" aria-expanded="false" title="Download Rules">
                    <i class="bi bi-file-earmark-text"></i>
                  </button>
                  <ul class="dropdown-menu dropdown-menu-end">
                    <li>
                      <button class="dropdown-item" type="button"
                        onclick="downloadWithAuth('/api/shared/events/${ev._id}/rules?format=pdf')">
                        <i class="bi bi-file-pdf me-2"></i>Download PDF
                      </button>
                    </li>
                    <li>
                      <button class="dropdown-item" type="button"
                        onclick="downloadWithAuth('/api/shared/events/${ev._id}/rules?format=docx')">
                        <i class="bi bi-file-word me-2"></i>Download Word
                      </button>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
            ${ev.myRegistrationStatus
              ? `<div class="text-center py-1">
                   <span class="text-muted small">My Status: </span>${getStatusBadge(ev.myRegistrationStatus)}
                 </div>`
              : ev.availableSeats > 0 && !['Completed','Cancelled'].includes(ev.status)
                ? `<button class="btn btn-primary btn-sm w-100 fw-semibold" onclick="openRegisterModal('${ev._id}', '${ev.title}', ${ev.teamEvent || false}, ${ev.teamMinSize || 1}, ${ev.teamMaxSize || 1})">
                     <i class="bi bi-person-plus me-1"></i>Register Now
                   </button>`
                : `<button class="btn btn-secondary btn-sm w-100" disabled>
                     ${ev.availableSeats <= 0 ? 'Seats Full' : 'Registration Closed'}
                   </button>`
            }
          </div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    grid.innerHTML = `<div class="col-12"><div class="alert alert-danger">${err.message}</div></div>`;
  }
}

// ================================================================
// REGISTRATION MODAL — Per-member Google Form style
// ================================================================

function openRegisterModal(eventId, title, isTeam, teamMin, teamMax) {
  apiFetch('/api/student/events').then(function(res) {
    const ev = res.events.find(function(e) { return e._id === eventId; });
    const fields = (ev && ev.registrationFormFields) || [];
    window._regWhatsapp = (ev && ev.whatsappLink) || '';
    window._regFields      = fields;
    window._regIsTeam      = isTeam;
    window._regTeamMin     = teamMin;
    window._regTeamMax     = teamMax;
    window._regEventId     = eventId;
    window._regRequiresShortlisting = ev ? ev.requiresShortlisting !== false : true;
    console.log('Registration event:', eventId);
console.log('Shortlisting value from API:', ev?.requiresShortlisting);
console.log('Shortlisting value stored:', window._regRequiresShortlisting);
    window._regMemberCount = isTeam ? teamMin : 1;
    openModal('Register — ' + title, buildRegFormHTML(), 'modal-xl');
    document.querySelector('#dynamicModal .modal-dialog').style.maxWidth = '700px';
  }).catch(function() {
    window._regWhatsapp = '';
    window._regFields = [];
    window._regIsTeam = isTeam;
    window._regTeamMin = teamMin;
    window._regTeamMax = teamMax;
    window._regEventId = eventId;
    window._regRequiresShortlisting = true;
    window._regMemberCount = isTeam ? teamMin : 1;
    openModal('Register — ' + title, buildRegFormHTML(), 'modal-xl');
    document.querySelector('#dynamicModal .modal-dialog').style.maxWidth = '700px';
  });
}

function buildRegFormHTML() {
  const isTeam      = window._regIsTeam;
  const teamMin     = window._regTeamMin;
  const teamMax     = window._regTeamMax;
  const fields      = window._regFields || [];
  const memberCount = window._regMemberCount || 1;
  var html = '';

  // Form header
  html += '<div style="background:#EDE7F6;border-top:5px solid var(--primary);border-radius:8px;padding:14px 18px;margin-bottom:14px;">';
  html += '<div style="font-size:1rem;font-weight:700;color:var(--primary-dark);">Registration Form</div>';
  html += '<div style="font-size:0.78rem;color:#9E9E9E;margin-top:3px;">Fill in the details for ' + (isTeam ? 'each team member' : 'yourself') + ' below.</div>';
  html += '</div>';

  // Team name + member count
  if (isTeam) {
    html += '<div class="gfr-question mb-2">';
    html += '<label class="gfr-label">Team Name <span class="gfr-required">*</span></label>';
    html += '<input class="gfr-input" id="regTeamName" placeholder="e.g. Code Warriors" required />';
    html += '</div>';
    html += '<div class="gfr-question mb-3">';
    html += '<label class="gfr-label">Number of Members <span class="gfr-required">*</span> <span style="font-size:0.72rem;color:#9E9E9E;">(' + teamMin + '&ndash;' + teamMax + ' members)</span></label>';
    html += '<div style="display:flex;gap:8px;align-items:center;margin-top:8px;">';
    html += '<button type="button" onclick="changeRegCount(-1)" class="btn btn-outline-primary btn-sm" style="width:36px;height:36px;padding:0;font-size:1.3rem;">&#8722;</button>';
    html += '<span id="regCountDisplay" style="font-size:1.6rem;font-weight:800;color:var(--primary-dark);min-width:48px;text-align:center;">' + memberCount + '</span>';
    html += '<button type="button" onclick="changeRegCount(1)" class="btn btn-outline-primary btn-sm" style="width:36px;height:36px;padding:0;font-size:1.3rem;">&#43;</button>';
    html += '<span style="font-size:0.8rem;color:#9E9E9E;">members</span></div></div>';
  }

  // One section per member
  for (var m = 0; m < memberCount; m++) {
    var isLeader = (m === 0);
    var bg    = isLeader ? '#EDE7F6' : '#F9F5FF';
    var border = isLeader ? 'var(--primary)' : '#E8D5F5';
    var badgeBg = isLeader ? 'var(--primary)' : '#CE93D8';
    var memberLabel = isLeader
      ? 'Member 1 &mdash; Team Leader (You)'
      : 'Member ' + (m + 1);
    if (!isTeam) memberLabel = 'Your Details';

    html += '<div style="background:' + bg + ';border-radius:10px;border:1.5px solid ' + border + ';padding:14px 16px;margin-bottom:12px;">';
    html += '<div style="font-weight:700;color:var(--primary-dark);margin-bottom:10px;font-size:0.9rem;display:flex;align-items:center;gap:8px;">';
    html += '<span style="background:' + badgeBg + ';color:#fff;border-radius:50%;width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-size:0.78rem;font-weight:800;flex-shrink:0;">' + (m + 1) + '</span>';
    html += memberLabel + '</div>';

    if (fields.length > 0) {
      for (var fi = 0; fi < fields.length; fi++) {
        html += buildMemberFieldHTML(fields[fi], m);
      }
    } else {
      // Default fields
      html += '<div class="gfr-question" style="margin-bottom:8px;"><label class="gfr-label">Full Name <span class="gfr-required">*</span></label>';
      html += '<input class="gfr-input" id="reg_' + m + '_name" placeholder="Full name" required /></div>';
      html += '<div class="gfr-question" style="margin-bottom:8px;"><label class="gfr-label">USN <span class="gfr-required">*</span></label>';
      html += '<input class="gfr-input" id="reg_' + m + '_usn" placeholder="e.g. 1GS22CS001" required /></div>';
      html += '<div class="gfr-question" style="margin-bottom:8px;"><label class="gfr-label">Email <span class="gfr-required">*</span></label>';
      html += '<input type="email" class="gfr-input" id="reg_' + m + '_email" placeholder="email@domain.com" required /></div>';
      html += '<div class="gfr-question" style="margin-bottom:0;"><label class="gfr-label">Phone Number <span class="gfr-required">*</span></label>';
      html += '<input class="gfr-input" id="reg_' + m + '_phone" placeholder="10-digit phone number" required /></div>';
    }
    html += '</div>';
  }

  // Submit
  html += '<button class="btn btn-primary w-100 fw-semibold py-2 mt-2" onclick="submitRegForm()">';
  html += '<i class="bi bi-person-check me-2"></i>Submit Registration</button>';

  return '<div style="max-width:660px;margin:auto;" id="regFormWrap">' + html + '</div>';
}

function buildMemberFieldHTML(f, m) {
  var id  = 'reg_' + m + '_' + f.id;
  var req = f.required ? '<span class="gfr-required">*</span>' : '';
  var input = '';
  if (f.type === 'short') {
    input = '<input class="gfr-input" id="' + id + '" placeholder="Your answer" ' + (f.required ? 'required' : '') + ' />';
  } else if (f.type === 'paragraph') {
    input = '<textarea class="gfr-textarea" id="' + id + '" placeholder="Your answer" ' + (f.required ? 'required' : '') + '></textarea>';
  } else if (f.type === 'number') {
    input = '<input type="number" class="gfr-input" id="' + id + '" ' + (f.required ? 'required' : '') + ' />';
  } else if (f.type === 'email') {
    input = '<input type="email" class="gfr-input" id="' + id + '" placeholder="email@domain.com" ' + (f.required ? 'required' : '') + ' />';
  } else if (f.type === 'date') {
    input = '<input type="date" class="gfr-input" id="' + id + '" ' + (f.required ? 'required' : '') + ' />';
  } else if (f.type === 'time') {
    input = '<input type="time" class="gfr-input" id="' + id + '" ' + (f.required ? 'required' : '') + ' />';
  } else if (f.type === 'dropdown') {
    input = '<select class="form-select form-select-sm mt-1" id="' + id + '" ' + (f.required ? 'required' : '') + '><option value=–>Choose...</option>';
    (f.options || []).forEach(function(o) { input += '<option>' + o + '</option>'; });
    input += '</select>';
  } else if (f.type === 'multiple_choice') {
    (f.options || []).forEach(function(o, oi) {
      input += '<div style="display:flex;align-items:center;gap:8px;margin-top:5px;">';
      input += '<input type="radio" name="' + id + '" id="' + id + '_' + oi + '" value="' + o + '" style="accent-color:var(--primary);" ' + (f.required ? 'required' : '') + ' />';
      input += '<label for="' + id + '_' + oi + '" style="font-size:0.88rem;cursor:pointer;">' + o + '</label></div>';
    });
  } else if (f.type === 'checkbox') {
    (f.options || []).forEach(function(o, oi) {
      input += '<div style="display:flex;align-items:center;gap:8px;margin-top:5px;">';
      input += '<input type="checkbox" id="' + id + '_' + oi + '" value="' + o + '" style="accent-color:var(--primary);" />';
      input += '<label for="' + id + '_' + oi + '" style="font-size:0.88rem;cursor:pointer;">' + o + '</label></div>';
    });
  }
  return '<div class="gfr-question" style="margin-bottom:8px;"><label class="gfr-label">' + f.label + ' ' + req + '</label>' + input + '</div>';
}

function changeRegCount(delta) {
  var teamMin = window._regTeamMin;
  var teamMax = window._regTeamMax;
  var current = window._regMemberCount || teamMin;
  var next = Math.min(teamMax, Math.max(teamMin, current + delta));
  if (next === current) return;

  // Save current inputs
  var saved = {};
  document.querySelectorAll('#regFormWrap [id]').forEach(function(el) {
    saved[el.id] = el.value || '';
  });
  saved['__teamName'] = document.getElementById('regTeamName') ? document.getElementById('regTeamName').value : '';

  window._regMemberCount = next;
  document.getElementById('dynamicModalBody').innerHTML = buildRegFormHTML();

  // Restore saved values
  Object.keys(saved).forEach(function(id) {
    var el = document.getElementById(id);
    if (el && saved[id]) el.value = saved[id];
  });
  var tn = document.getElementById('regTeamName');
  if (tn) tn.value = saved['__teamName'] || '';
}

async function submitRegForm() {
  var isTeam      = window._regIsTeam;
  var memberCount = window._regMemberCount || 1;
  var fields      = window._regFields || [];
  var eventId     = window._regEventId;

  var membersData = [];

  for (var m = 0; m < memberCount; m++) {
    var memberResponse = {};

    if (fields.length > 0) {
      for (var fi = 0; fi < fields.length; fi++) {
        var f = fields[fi];
        var id = 'reg_' + m + '_' + f.id;
        var el = document.getElementById(id);
        if (el) {
          if (f.required && !el.value.trim()) {
            showToast('Please fill "' + f.label + '" for Member ' + (m + 1) + '.', 'warning');
            return;
          }
          memberResponse[f.label] = el.value;
          continue;
        }
        // Radio
        var radioEl = document.querySelector('input[name="' + id + '"]:checked');
        if (radioEl) { memberResponse[f.label] = radioEl.value; continue; }
        // Checkboxes
        var checkboxEls = document.querySelectorAll('[id^="' + id + '_"]');
        var checked = Array.from(checkboxEls).filter(function(b) { return b.type === 'checkbox' && b.checked; });
        if (checked.length) memberResponse[f.label] = checked.map(function(b) { return b.value; });
      }
    } else {
      // Default fields
      var name  = document.getElementById('reg_' + m + '_name')  ? document.getElementById('reg_' + m + '_name').value.trim()  : '';
      var usn   = document.getElementById('reg_' + m + '_usn')   ? document.getElementById('reg_' + m + '_usn').value.trim()   : '';
      var email = document.getElementById('reg_' + m + '_email') ? document.getElementById('reg_' + m + '_email').value.trim() : '';
      var phone = document.getElementById('reg_' + m + '_phone') ? document.getElementById('reg_' + m + '_phone').value.trim() : '';
      if (!name || !usn || !email || !phone) {
        showToast('Please fill all fields for Member ' + (m + 1) + '.', 'warning');
        return;
      }
      memberResponse['Full Name'] = name;
      memberResponse['USN']       = usn.toUpperCase();
      memberResponse['Email']     = email;
      memberResponse['Phone']     = phone;
    }
    membersData.push(memberResponse);
  }

  var body = {
    formResponses:   membersData[0] || {},
    membersFormData: membersData
  };

  if (isTeam) {
    var tnEl = document.getElementById('regTeamName');
    body.teamName = tnEl ? tnEl.value.trim() : '';
    if (!body.teamName) { showToast('Please enter a team name.', 'warning'); return; }
    body.teamMembers = membersData.slice(1).map(function(md) {
      return {
        name:  md['Full Name'] || md[Object.keys(md)[0]] || '',
        usn:   md['USN']       || md[Object.keys(md)[1]] || '',
        email: md['Email']     || md[Object.keys(md)[2]] || ''
      };
    });
  }

  var btn = document.querySelector('#dynamicModalBody button.btn-primary');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Submitting...'; }

  try {
    await apiFetch('/api/student/events/' + eventId + '/register', { method: 'POST', body: JSON.stringify(body) });
    showRegSuccess(isTeam, memberCount, window._regRequiresShortlisting);
  } catch (err) {
    showToast(err.message, 'danger');
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-person-check me-2"></i>Submit Registration'; }
  }
}

function showRegSuccess(isTeam, memberCount, requiresShortlisting) {  var whatsapp = window._regWhatsapp || '';
  var html = '<div style="text-align:center;padding:20px 12px;">';
  html += '<div style="font-size:3.5rem;margin-bottom:8px;">&#127881;</div>';
  html += '<h5 style="color:var(--primary-dark);font-weight:800;margin-bottom:6px;">Registration Successful!</h5>';
  if (requiresShortlisting) {
  html += '<p style="color:#546E7A;font-size:0.88rem;margin-bottom:20px;">Your registration is submitted and pending review.<br/>';
  html += 'You will be notified once ' + (isTeam ? 'your team is' : 'you are') + ' shortlisted.</p>';
} else {
  html += '<p style="color:#546E7A;font-size:0.88rem;margin-bottom:20px;">Your registration has been confirmed successfully.<br/>';
  html += 'We look forward to seeing you at the event!</p>';
}

  if (isTeam) {
    html += '<div style="background:#E8F5E9;border:1px solid #A5D6A7;border-radius:8px;padding:12px 16px;margin-bottom:16px;text-align:left;">';
    html += '<div style="font-weight:700;color:#1B5E20;margin-bottom:4px;"><i class="bi bi-people-fill me-2"></i>Team Registered</div>';
    html += '<div style="font-size:0.82rem;color:#2E7D32;">' + memberCount + ' member' + (memberCount > 1 ? 's' : '') + ' registered successfully.</div>';
    html += '</div>';
  }

  if (whatsapp) {
    html += '<a href="' + whatsapp + '" target="_blank" class="btn btn-lg w-100 fw-semibold mb-3" style="background:#25D366;border-color:#25D366;color:#fff;">';
    html += '<i class="bi bi-whatsapp me-2"></i>Join WhatsApp Group</a>';
    html += '<div style="font-size:0.75rem;color:#9E9E9E;margin-bottom:14px;">Stay updated with event announcements</div>';
  }

  html += '<button class="btn btn-outline-primary w-100 fw-semibold" onclick="modalInstance.hide(); filterStudentEvents();">';
  html += '<i class="bi bi-check2-circle me-2"></i>Done</button></div>';

  document.getElementById('dynamicModalBody').innerHTML = html;
}

function openFeedbackModal(eventId, title) {
  apiFetch('/api/student/events').then(function(res) {
    const ev = res.events.find(function(e) { return e._id === eventId; });
    const fields = (ev && ev.feedbackFormFields) || [];
    showFeedbackModal(eventId, title, fields);
  }).catch(function() { showFeedbackModal(eventId, title, []); });
}

function showFeedbackModal(eventId, title, fields) {
  const customFields = fields.length > 0;
  let fieldsHtml = '';

  if (customFields) {
    fieldsHtml = fields.map(function(f) {
      const id = 'gfr_' + f.id;
      const req = f.required ? '<span class="gfr-required">*</span>' : '';
      let input = '';
      if (f.type === 'short') input = '<input class="gfr-input" id="' + id + '" placeholder="Your answer" />';
      else if (f.type === 'paragraph') input = '<textarea class="gfr-textarea" id="' + id + '" placeholder="Your answer"></textarea>';
      else if (f.type === 'number') input = '<input type="number" class="gfr-input" id="' + id + '" />';
      else if (f.type === 'email') input = '<input type="email" class="gfr-input" id="' + id + '" />';
      else if (f.type === 'date') input = '<input type="date" class="gfr-input" id="' + id + '" />';
      else if (f.type === 'multiple_choice') {
        (f.options || []).forEach(function(o, oi) {
          input += '<div style="display:flex;align-items:center;gap:8px;margin-top:5px;">';
          input += '<input type="radio" name="' + id + '" id="' + id + '_' + oi + '" value="' + o + '" style="accent-color:var(--primary);" />';
          input += '<label for="' + id + '_' + oi + '" style="font-size:0.88rem;cursor:pointer;">' + o + '</label></div>';
        });
      } else if (f.type === 'checkbox') {
        (f.options || []).forEach(function(o, oi) {
          input += '<div style="display:flex;align-items:center;gap:8px;margin-top:5px;">';
          input += '<input type="checkbox" id="' + id + '_' + oi + '" value="' + o + '" style="accent-color:var(--primary);" />';
          input += '<label for="' + id + '_' + oi + '" style="font-size:0.88rem;cursor:pointer;">' + o + '</label></div>';
        });
      }
      return '<div class="gfr-question"><label class="gfr-label">' + f.label + ' ' + req + '</label>' + input + '</div>';
    }).join('');
  } else {
    // Default 5-star rating form
    const ratingFields = [
      ['overallRating',      'Overall Event Rating'],
      ['organizationRating', 'Event Organization'],
      ['contentQuality',     'Content Quality'],
      ['speakerRating',      'Speaker / Resource Person'],
      ['venueRating',        'Venue &amp; Arrangements']
    ];
    fieldsHtml = ratingFields.map(function(pair) {
      const name = pair[0], label = pair[1];
      let stars = '<div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap;">';
      [1,2,3,4,5].forEach(function(n) {
        stars += '<label style="display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;font-size:0.78rem;">';
        stars += '<input type="radio" name="' + name + '" value="' + n + '" style="accent-color:var(--primary);" required />';
        stars += '&nbsp;' + n + '</label>';
      });
      stars += '</div>';
      return '<div class="gfr-question"><label class="gfr-label">' + label + ' <span class="gfr-required">*</span></label>' + stars + '</div>';
    }).join('');
    fieldsHtml += '<div class="gfr-question"><label class="gfr-label">Suggestions <span style="font-size:0.72rem;color:#9E9E9E;">(optional)</span></label><textarea class="gfr-textarea" id="fbSuggestions" placeholder="What can be improved?"></textarea></div>';
    fieldsHtml += '<div class="gfr-question"><label class="gfr-label">Comments <span style="font-size:0.72rem;color:#9E9E9E;">(optional)</span></label><textarea class="gfr-textarea" id="fbComments" placeholder="Any other feedback..."></textarea></div>';
  }

  openModal('Feedback — ' + title, `
    <div style="max-width:620px;margin:auto;">
      <div style="background:#EDE7F6;border-top:5px solid var(--primary);border-radius:8px;padding:14px 18px;margin-bottom:10px;">
        <div style="font-size:1rem;font-weight:700;color:var(--primary-dark);">${title}</div>
        <div style="font-size:0.78rem;color:#9E9E9E;">Your feedback helps improve future events. Submit to unlock your certificate.</div>
      </div>
      <div id="gfrFeedbackFields">${fieldsHtml}</div>
      <div style="background:#E8F5E9;border-radius:8px;padding:12px 14px;margin:12px 0;font-size:0.82rem;">
        <i class="bi bi-award-fill me-2 text-success"></i>
        After submitting, your <strong>GSSSIETW Participation Certificate</strong> will be automatically generated.
      </div>
      <button class="btn btn-success w-100 fw-semibold py-2" onclick="gfrSubmitFeedback('${eventId}', ${customFields})">
        <i class="bi bi-send me-2"></i>Submit Feedback &amp; Unlock Certificate
      </button>
    </div>
  `);
}

async function gfrSubmitFeedback(eventId, customFields) {
  const body = {};

  if (customFields) {
    // Collect dynamic responses
    const formResponses = {};
    document.querySelectorAll('#gfrFeedbackFields .gfr-question').forEach(q => {
      const inp = q.querySelector('input[id^="gfr_"], textarea[id^="gfr_"], select[id^="gfr_"]');
      if (inp) { formResponses[inp.id.replace('gfr_','')] = inp.value; return; }
      const checked = q.querySelector('input[type=radio]:checked');
      if (checked) { formResponses[checked.name.replace('gfr_','')] = checked.value; return; }
      const boxes = q.querySelectorAll('input[type=checkbox]:checked');
      if (boxes.length) {
        const id = boxes[0].id.replace(/_\d+$/, '').replace('gfr_','');
        formResponses[id] = Array.from(boxes).map(b => b.value);
      }
    });
    body.formResponses = formResponses;
    body.overallRating = 5; body.organizationRating = 5; body.contentQuality = 5;
    body.speakerRating = 5; body.venueRating = 5;
  } else {
    // Standard star ratings
    const getRadio = name => {
      const el = document.querySelector(`input[name="${name}"]:checked`);
      return el ? Number(el.value) : null;
    };
    body.overallRating      = getRadio('overallRating');
    body.organizationRating = getRadio('organizationRating');
    body.contentQuality     = getRadio('contentQuality');
    body.speakerRating      = getRadio('speakerRating');
    body.venueRating        = getRadio('venueRating');
    body.suggestions        = document.getElementById('fbSuggestions')?.value || '';
    body.comments           = document.getElementById('fbComments')?.value || '';

    if (!body.overallRating) { showToast('Please rate the overall event.', 'warning'); return; }
  }

  const btn = document.querySelector('#dynamicModalBody button.btn-success');
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Submitting...'; }

  try {
    const res = await apiFetch(`/api/student/events/${eventId}/feedback`, {
      method: 'POST', body: JSON.stringify(body)
    });
    modalInstance.hide();
    showToast(res.message, 'success');
    renderStudentCertificates(document.getElementById('mainContentArea'));
    loadNotifications();
  } catch (err) {
    showToast(err.message, 'danger');
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-send me-2"></i>Submit Feedback & Unlock Certificate'; }
  }
}

async function renderStudentRegistrations(area) {
  try {
    const {
  registrations = [],
  attendanceHistory = [],
  teamInvitations = [],
  teamMemberships = []
} = await apiFetch('/api/student/overview');

    const displayRegistrations = [
  ...registrations.map(r => ({
    ...r,
    isTeamMembership: false
  })),
  ...teamMemberships.map(r => ({
    ...r,
    isTeamMembership: true
  }))
];

displayRegistrations.sort((a, b) => {
  return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
});

    const attMap = {};
    attendanceHistory.forEach(a => {
      attMap[String(a.event?._id || a.event)] = a;
    });

    // Pending invitations received by this student
    const invitationsHTML = teamInvitations.length
      ? teamInvitations.map(inv => `
          <div class="border rounded p-3 mb-3">
            <div class="fw-semibold">${inv.event?.title || 'Event'}</div>

            <div class="text-muted small mb-2">
              Invited by: ${inv.student?.fullName || 'Team Leader'}
              ${inv.student?.usn ? `(${inv.student.usn})` : ''}
            </div>

            <div class="d-flex gap-2">
              <button class="btn btn-success btn-sm"
                type="button"
                data-team-action="Accept"
                data-registration-id="${inv._id}">
                <i class="bi bi-check-circle me-1"></i>Accept
              </button>

              <button class="btn btn-outline-danger btn-sm"
                type="button"
                data-team-action="Decline"
                data-registration-id="${inv._id}">
                <i class="bi bi-x-circle me-1"></i>Decline
              </button>
            </div>
          </div>
        `).join('')
      : '<p class="text-muted small mb-0">No pending team invitations.</p>';

    // Existing registrations and team leader controls
    const registrationsHTML = displayRegistrations.length
  ? displayRegistrations.map(r => {
          const att = attMap[String(r.event?._id)];

          const teamMembers = r.teamMembers || [];
          const pendingCount = teamMembers.filter(
            m => m.invitationStatus === 'Pending'
          ).length;

          const acceptedCount = 1 + teamMembers.filter(
            m => m.invitationStatus === 'Accepted'
          ).length;

         const teamInfo = r.isTeamRegistration
  ? `
      <div style="font-size:0.78rem;">
        <strong>${r.teamName || 'Team'}</strong><br/>

        ${
          r.isTeamMembership
            ? `Leader: ${r.student?.fullName || 'Team Leader'}
               ${r.student?.usn ? `(${r.student.usn})` : ''}`
            : 'Leader (You)'
        }

        ${teamMembers.map(m => `
          <div class="mt-1">
            ${m.name || m.usn || 'Member'}
            (${m.usn || 'No USN'})
            <br/>
            ${getStatusBadge(m.invitationStatus || 'Pending')}
          </div>
        `).join('')}

        <div class="mt-2">
          <strong>Accepted team size:</strong> ${acceptedCount}
        </div>

        <div class="mt-1">
          <strong>Team status:</strong>
          ${getStatusBadge(r.teamStatus || 'InvitationsPending')}
        </div>
      </div>
    `
  : '<span class="text-muted small">Individual</span>';

          let leaderControls = '';

          if (
  r.isTeamRegistration &&
  !r.isTeamMembership &&
  ['AwaitingLeaderConfirmation', 'NeedsReplacement'].includes(r.teamStatus)
) {
            if (pendingCount > 0) {
              leaderControls = `
                <div class="alert alert-info mt-2 mb-0 small">
                  Waiting for ${pendingCount} team member(s) to respond.
                </div>
              `;
            } else {
              leaderControls = `
                <div class="mt-2">
                  ${
                    r.teamStatus === 'AwaitingLeaderConfirmation'
                      ? `
                        <button class="btn btn-success btn-sm mb-2"
                          type="button"
                          data-leader-decision="Continue"
                          data-registration-id="${r._id}">
                          <i class="bi bi-check-circle me-1"></i>
                          Continue with Current Team
                        </button>
                      `
                      : `
                        <div class="alert alert-warning small mb-2">
                          Your accepted team size is below the required minimum.
                          Add a replacement member to continue.
                        </div>
                      `
                  }

                  ${
                    r.leaderDecision !== 'Replace'
                      ? `
                        <button class="btn btn-outline-primary btn-sm"
                          type="button"
                          data-leader-decision="Replace"
                          data-registration-id="${r._id}">
                          <i class="bi bi-person-plus me-1"></i>
                          Add Replacement
                        </button>
                      `
                      : `
                        <form class="replacement-form mt-2"
                          data-registration-id="${r._id}">

                          <div class="mb-2">
                            <input type="text"
                              class="form-control form-control-sm"
                              name="usn"
                              placeholder="Replacement student USN"
                              required>
                          </div>

                          <div class="mb-2">
                            <input type="email"
                              class="form-control form-control-sm"
                              name="email"
                              placeholder="Replacement student email"
                              required>
                          </div>

                          <button type="submit"
                            class="btn btn-primary btn-sm">
                            <i class="bi bi-send me-1"></i>
                            Send Invitation
                          </button>
                        </form>
                      `
                  }
                </div>
              `;
            }
          }

          return `
            <tr>
              <td class="fw-semibold">
                ${r.event?.title || '—'}
              </td>

              <td>
                <div>${r.event?.eventDate || '—'}</div>
                <div class="text-muted" style="font-size:0.75rem;">
                  ${r.event?.venue?.name || ''}
                </div>
              </td>

              <td>
                ${teamInfo}
                ${leaderControls}
              </td>

              <td>
                ${getStatusBadge(r.event?.status || 'Unknown')}
              </td>

              <td>
                ${getStatusBadge(r.status)}
              </td>

              <td>
                ${att
                  ? `${getStatusBadge(att.status)}
                     <div class="text-muted" style="font-size:0.72rem;">
                       ${new Date(att.markedAt).toLocaleString()}
                     </div>`
                  : '<span class="text-muted small">Not Marked</span>'
                }
              </td>
            </tr>
          `;
        }).join('')
      : `
          <tr>
            <td colspan="6">
              ${emptyState('bi-ticket', 'No registrations yet.')}
            </td>
          </tr>
        `;

    area.innerHTML = `
      <div class="panel-card mb-4">
        <div class="panel-card-title">
          <i class="bi bi-people"></i>Team Invitations
        </div>

        ${invitationsHTML}
      </div>

      <div class="panel-card">
        <div class="panel-card-title">
          <i class="bi bi-ticket-perforated"></i>My Registered Events
        </div>

        <div class="table-responsive">
          <table class="table table-hover align-middle">
            <thead>
              <tr>
                <th>Event</th>
                <th>Date &amp; Venue</th>
                <th>Team</th>
                <th>Event Status</th>
                <th>Registration</th>
                <th>Attendance</th>
              </tr>
            </thead>

            <tbody>${registrationsHTML}</tbody>
          </table>
        </div>
      </div>
    `;

    // Accept / Decline invitation
    area.querySelectorAll('[data-team-action]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.teamAction;
        const registrationId = btn.dataset.registrationId;

        btn.disabled = true;

        try {
          const res = await apiFetch(
            `/api/student/team-invitations/${registrationId}/respond`,
            {
              method: 'POST',
              body: JSON.stringify({ action })
            }
          );

          showToast(res.message, 'success');
          await renderStudentRegistrations(area);

        } catch (err) {
          showToast(err.message, 'danger');
          btn.disabled = false;
        }
      });
    });

    // Team leader: Continue or Add Replacement
    area.querySelectorAll('[data-leader-decision]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const decision = btn.dataset.leaderDecision;
        const registrationId = btn.dataset.registrationId;

        btn.disabled = true;

        try {
          const res = await apiFetch(
            `/api/student/team-invitations/${registrationId}/leader-decision`,
            {
              method: 'POST',
              body: JSON.stringify({ decision })
            }
          );

          showToast(res.message, 'success');
          await renderStudentRegistrations(area);

        } catch (err) {
          showToast(err.message, 'danger');
          btn.disabled = false;
        }
      });
    });

    // Send replacement invitation
    area.querySelectorAll('.replacement-form').forEach(form => {
      form.addEventListener('submit', async e => {
        e.preventDefault();

        const registrationId = form.dataset.registrationId;
        const usn = form.querySelector('[name="usn"]').value.trim();
        const email = form.querySelector('[name="email"]').value.trim();

        const submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;

        try {
          const res = await apiFetch(
            `/api/student/team-invitations/${registrationId}/replacement`,
            {
              method: 'POST',
              body: JSON.stringify({ usn, email })
            }
          );

          showToast(res.message, 'success');
          await renderStudentRegistrations(area);

        } catch (err) {
          showToast(err.message, 'danger');
          submitBtn.disabled = false;
        }
      });
    });

  } catch (err) {
    area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
}


function renderStudentQR(area) {
  area.innerHTML = `
    <div class="row justify-content-center">
      <div class="col-md-6">
        <div class="panel-card text-center">
          <div class="mb-3">
            <div class="stat-icon stat-icon-purple d-inline-flex mb-2" style="width:60px;height:60px;font-size:1.75rem;">
              <i class="bi bi-qr-code-scan"></i>
            </div>
            <div class="panel-card-title justify-content-center">QR Code Attendance Check-In</div>
            <p class="text-muted" style="font-size:0.85rem;">
              Enter the QR Token displayed at the event venue.<br/>
              You must have a shortlisted or accepted registration.
            </p>
          </div>
          <form id="qrScanForm">
            <div class="mb-3 text-start">
              <label class="form-label">Event QR Token</label>
              <input type="text" class="form-control fw-bold text-center" id="qrTokenInput"
                placeholder="e.g. GSSS-EVT-HACK2026" required
                style="font-size:1.1rem;letter-spacing:2px;" />
            </div>
            <button type="submit" class="btn btn-primary w-100 py-2 fw-semibold">
              <i class="bi bi-qr-code-scan me-2"></i>Verify &amp; Mark Attendance
            </button>
          </form>
        </div>
      </div>
    </div>
  `;
  document.getElementById('qrScanForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Verifying...';
    try {
      const res = await apiFetch('/api/student/attendance/scan', {
        method: 'POST', body: JSON.stringify({ qrToken: document.getElementById('qrTokenInput').value })
      });
      showToast(res.message, 'success');
      document.getElementById('qrTokenInput').value = '';
    } catch (err) {
      showToast(err.message, 'danger');
    } finally {
      btn.disabled = false; btn.innerHTML = '<i class="bi bi-qr-code-scan me-2"></i>Verify &amp; Mark Attendance';
    }
  };
}

async function renderStudentCertificates(area) {
  try {
    const { pendingFeedbackEvents, certificates } = await apiFetch('/api/student/overview');
    area.innerHTML = `
      <div class="panel-card mb-4">
        <div class="panel-card-title"><i class="bi bi-chat-square-dots"></i>Pending Feedback (Required to Unlock Certificates)</div>
        ${pendingFeedbackEvents.length
          ? pendingFeedbackEvents.map(ev => `
            <div class="border rounded-3 p-3 mb-2" style="border-color:#FFE082!important;background:#FFFDE7;">
              <div class="d-flex justify-content-between align-items-center">
                <div>
                  <h6 class="fw-bold mb-1" style="color:var(--primary-dark);">${ev.title}</h6>
                  <div class="text-muted" style="font-size:0.8rem;">
                    <i class="bi bi-calendar me-1"></i>${ev.eventDate} &nbsp;
                    <i class="bi bi-lock-fill me-2 ms-2 text-warning"></i>
                    <strong>Certificate Locked</strong> — submit feedback to unlock
                  </div>
                </div>
                <button class="btn btn-primary btn-sm fw-semibold ms-3" style="white-space:nowrap;"
                  onclick="openFeedbackModal('${ev._id}','${ev.title.replace(/'/g,"\\'")}')">
                  <i class="bi bi-chat-dots me-1"></i>Submit Feedback
                </button>
              </div>
            </div>`).join('')
          : `<div class="text-muted small"><i class="bi bi-check-circle-fill text-success me-2"></i>No pending feedback. All good!</div>`
        }
      </div>

      <div class="panel-card">
        <div class="panel-card-title"><i class="bi bi-award"></i>My Participation Certificates (${certificates.length})</div>
        ${certificates.length
          ? `<div class="row g-3">${certificates.map(c => `
              <div class="col-md-6">
                <div class="cert-card">
                  <div class="d-flex justify-content-between align-items-start mb-2">
                    <span class="badge bg-success"><i class="bi bi-patch-check-fill me-1"></i>Verified</span>
                    <code style="font-size:0.72rem;color:var(--primary);">${c.certificateId}</code>
                  </div>
                  <h6 class="fw-bold mb-1" style="color:var(--primary-dark);">${c.eventName}</h6>
                  <div class="text-muted mb-3" style="font-size:0.8rem;">
                    <div><i class="bi bi-calendar me-1"></i>${c.eventDate}</div>
                    <div><i class="bi bi-person me-1"></i>${c.coordinatorName}</div>
                    <div><i class="bi bi-calendar-check me-1"></i>Issued: ${new Date(c.issueDate).toLocaleDateString('en-IN',{year:'numeric',month:'long',day:'numeric'})}</div>
                  </div>
                  <button class="btn btn-primary btn-sm w-100 fw-semibold"
                    onclick="downloadWithAuth('/api/shared/certificates/${c.certificateId}/download')">
                    <i class="bi bi-download me-1"></i>Download Certificate (PDF)
                  </button>
                </div>
              </div>`).join('')}
            </div>`
          : emptyState('bi-award', 'No certificates yet. Attend a completed event and submit feedback to earn yours!')
        }
      </div>
    `;
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

async function renderStudentProfile(area) {
  try {
    const { user } = await apiFetch('/api/auth/me');
    area.innerHTML = `
      <div class="row justify-content-center">
        <div class="col-md-7">
          <div class="panel-card">
            <div class="d-flex align-items-center gap-3 mb-4 pb-3" style="border-bottom:1px solid #F3E5F5;">
              <div class="sidebar-user-avatar" style="width:56px;height:56px;font-size:1.5rem;border-radius:50%;background:linear-gradient(135deg,var(--primary-dark),var(--primary));display:flex;align-items:center;justify-content:center;font-weight:700;color:#fff;">
                ${user.fullName.charAt(0).toUpperCase()}
              </div>
              <div>
                <div class="fw-bold fs-5" style="color:var(--primary-dark);">${user.fullName}</div>
                <div class="text-muted" style="font-size:0.8rem;"><code>${user.usn}</code> · ${user.department}</div>
                <span class="badge bg-success mt-1">${user.isVerified ? 'Email Verified' : 'Not Verified'}</span>
              </div>
            </div>
            <div class="panel-card-title">Edit Profile Details</div>
            <form id="profileForm">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label">USN <span class="text-muted fw-normal">(read-only)</span></label>
                  <input class="form-control bg-light" value="${user.usn}" disabled />
                </div>
                <div class="col-md-6">
                  <label class="form-label">Email <span class="text-muted fw-normal">(read-only)</span></label>
                  <input class="form-control bg-light" value="${user.email}" disabled />
                </div>
                <div class="col-md-6">
                  <label class="form-label">Full Name</label>
                  <input class="form-control" name="fullName" value="${user.fullName}" required />
                </div>
                <div class="col-md-6">
                  <label class="form-label">Phone Number</label>
                  <input class="form-control" name="phone" value="${user.phone}" required />
                </div>
                <div class="col-md-8">
                  <label class="form-label">Department</label>
                  <input class="form-control" name="department" value="${user.department}" required />
                </div>
                <div class="col-md-4">
                  <label class="form-label">Semester</label>
                  <input type="number" class="form-control" name="semester" value="${user.semester}" min="1" max="8" required />
                </div>
              </div>
              <button type="submit" class="btn btn-primary mt-3 fw-semibold">
                <i class="bi bi-check2-circle me-1"></i>Save Changes
              </button>
            </form>
          </div>
        </div>
      </div>
    `;
    document.getElementById('profileForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      try {
        const res = await apiFetch('/api/auth/student/profile', { method: 'PUT', body: JSON.stringify(body) });
        currentUser = res.user;
        localStorage.setItem('user', JSON.stringify(currentUser));
        document.getElementById('topbarUserName').textContent = res.user.fullName;
        document.getElementById('sidebarUserName').textContent = res.user.fullName;
        showToast('Profile updated successfully!', 'success');
      } catch (err) { showToast(err.message, 'danger'); }
    };
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}

// ================================================================
// 4 --€ SHARED – ISSUE SUBMISSION (TEACHER & STUDENT)
// ================================================================
async function renderSharedIssues(area) {
  try {
    const { issues } = await apiFetch('/api/shared/my-issues');
    area.innerHTML = `
      <div class="row g-3">
        <div class="col-md-5">
          <div class="panel-card">
            <div class="panel-card-title"><i class="bi bi-chat-left-text"></i>Submit a Complaint / Issue</div>
            <form id="submitIssueForm">
              <div class="mb-2">
                <label class="form-label">Issue Category</label>
                <select class="form-select" name="category">
                  <option>Venue Issue</option>
                  <option>Event Registration</option>
                  <option>Certificate Issue</option>
                  <option>Attendance Issue</option>
                  <option>Technical Bug</option>
                  <option>Other</option>
                </select>
              </div>
              <div class="mb-2">
                <label class="form-label">Subject</label>
                <input class="form-control" name="subject" placeholder="Brief issue subject" required />
              </div>
              <div class="mb-3">
                <label class="form-label">Detailed Description</label>
                <textarea class="form-control" name="description" rows="4"
                  placeholder="Describe your issue in detail so Admin can resolve it quickly..." required></textarea>
              </div>
              <button type="submit" class="btn btn-primary w-100 fw-semibold">
                <i class="bi bi-send me-1"></i>Submit to Admin
              </button>
            </form>
          </div>
        </div>
        <div class="col-md-7">
          <div class="panel-card">
            <div class="panel-card-title"><i class="bi bi-clock-history"></i>My Submitted Issues (${issues.length})</div>
            ${issues.length
              ? issues.map(i => `
                  <div class="issue-card ${i.status === 'Resolved' ? 'resolved' : i.status === 'In Progress' ? 'in-progress' : 'pending'}">
                    <div class="d-flex justify-content-between">
                      <div>
                        <strong>${i.subject}</strong>
                        <span class="badge bg-light text-dark border ms-1" style="font-size:0.72rem;">${i.category}</span>
                      </div>
                      ${getStatusBadge(i.status)}
                    </div>
                    <p class="text-muted mt-1 mb-1" style="font-size:0.82rem;">${i.description}</p>
                    ${i.adminResponse
                      ? `<div class="mt-1 small" style="color:#2E7D32;font-weight:600;">
                           <i class="bi bi-check-circle me-1"></i>Admin Response: ${i.adminResponse}
                         </div>`
                      : ''
                    }
                  </div>
                `).join('')
              : emptyState('bi-patch-check', 'No issues submitted. Hope everything is working well!')
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('submitIssueForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      try {
        await apiFetch('/api/shared/issues', { method: 'POST', body: JSON.stringify(body) });
        showToast('Issue submitted to Administrator', 'success');
        e.target.reset();
        renderSharedIssues(area);
      } catch (err) { showToast(err.message, 'danger'); }
    };
  } catch (err) { area.innerHTML = `<div class="alert alert-danger">${err.message}</div>`; }
}


// ================================================================
// POSTER — single template overlay, no regenerate
// ================================================================

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** Collect form values */
function collectPosterData(formSelector = '#createEventForm') {
  const form = document.querySelector(formSelector);
  if (!form) return {};
  const v = name => {
    const el = form.querySelector(`[name="${name}"]`);
    return el ? (el.value || '').trim() : '';
  };
  const rawDate   = v('eventDate');
  const rawDeadline = v('registrationDeadline');
  const startTime = v('startTime');
  const endTime   = v('endTime');
  const eventDate = rawDate ? (() => {
    try { return new Date(rawDate + 'T00:00:00').toLocaleDateString('en-IN',
      { day:'numeric', month:'long', year:'numeric' }); }
    catch { return rawDate; }
  })() : '';
  const registrationDeadline = rawDeadline ? (() => {
    try { return new Date(rawDeadline + 'T00:00:00').toLocaleDateString('en-IN',
      { day:'numeric', month:'long', year:'numeric' }); }
    catch { return rawDeadline; }
  })() : '';
  const fmt12 = t => {
    if (!t) return '';
    const [h, m] = t.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h >= 12 ? 'PM' : 'AM'}`;
  };
  const timeRange = startTime && endTime
    ? `${fmt12(startTime)} – ${fmt12(endTime)}` : (startTime ? fmt12(startTime) : '');
  const venueEl = form.querySelector('[name="venueId"]');
  const venue   = venueEl ? (venueEl.options[venueEl.selectedIndex]?.text || '').split('–')[0].trim() : '';

  const facultyCoordinators = collectCoordinatorRows('faculty', form);
  const studentCoordinators = collectCoordinatorRows('student', form);

  const teamEl  = form.querySelector('[name="teamEvent"]:checked');
  const teamEvent = teamEl ? teamEl.value === 'true' : false;
  const teamMin = v('teamMinSize') || '2';
  const teamMax = v('teamMaxSize') || '4';

  return {
    title:       v('title')       || 'Event Title',
    category:    v('category')    || '',
    subtitle:    v('subtitle')    || '',
    department:  v('department')  || '',
    description: v('description') || '',
    eventDate, timeRange, venue, registrationDeadline,
    maxParticipants: v('maxParticipants') || '',
    facultyCoordinator: facultyCoordinators[0]?.name || '',
    facultyPhone: facultyCoordinators[0]?.phone || '',
    coordinator: studentCoordinators[0]?.name || '',
    coordinatorPhone: studentCoordinators[0]?.phone || '',
    facultyCoordinators,
    studentCoordinators,
    eligibility: v('eligibilityCriteria') || '',
    contact:     v('contactInfo')         || '',
    teamEvent, teamMin, teamMax,
  };
}

function _setPosterLoading(on) {
  const wrap    = document.getElementById('posterCanvasWrap');
  const spinner = document.getElementById('posterLoadingSpinner');
  if (wrap)    wrap.style.opacity = on ? '0.4' : '1';
  if (spinner) spinner.style.display = on ? 'flex' : 'none';
}

async function _renderPoster() {
  const canvas = document.getElementById('posterCanvas');
  if (!canvas) return;
  _setPosterLoading(true);
  try { await renderDynamicPoster(canvas, collectPosterData(), 0); }
  finally { _setPosterLoading(false); }
}

function renderPosterTemplatePicker() {
  const area = document.getElementById('posterPreviewArea');
  if (area) area.classList.remove('d-none');
  setTimeout(_renderPoster, 150);
}

function regeneratePoster()  { _renderPoster(); }
function _liveUpdatePoster() { _renderPoster(); }

function downloadPoster() {
  const canvas = document.getElementById('posterCanvas');
  if (!canvas) { showToast('No poster to download', 'warning'); return; }
  const data = collectPosterData();
  const a = document.createElement('a');
  a.download = `poster_${data.title.replace(/[^a-z0-9]/gi,'_').toLowerCase()}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
  showToast('Poster downloaded!', 'success');
}

function downloadPosterPDF_ui() {
  const canvas = document.getElementById('posterCanvas');
  if (!canvas) { showToast('No poster to download', 'warning'); return; }
  const data = collectPosterData();
  if (!downloadPosterPDF(canvas, data.title)) { downloadPoster(); showToast('Downloaded as PNG', 'info'); }
  else showToast('PDF downloaded!', 'success');
}

function previewCurrentPoster() {
  const canvas = document.getElementById('posterCanvas');
  if (!canvas) { showToast('Generate a poster first', 'warning'); return; }
  const dataUrl = canvas.toDataURL('image/png');
  const data    = collectPosterData();
  openModal(`📌 Poster — ${data.title}`, `
    <div style="text-align:center;">
      <img src="${dataUrl}" alt="Poster"
        style="max-width:100%;max-height:75vh;border-radius:10px;box-shadow:0 4px 24px rgba(0,0,0,0.3);"/>
    </div>
    <div class="mt-3 d-flex justify-content-center gap-2 flex-wrap">
      <button class="btn btn-primary btn-sm" onclick="downloadPoster();closeModal();">
        <i class="bi bi-download me-1"></i>Download PNG
      </button>
      <button class="btn btn-outline-secondary btn-sm" onclick="downloadPosterPDF_ui();closeModal();">
        <i class="bi bi-file-pdf me-1"></i>Download PDF
      </button>
    </div>
  `);
}

function selectPosterTemplate() { _renderPoster(); }
window._selectedPosterTemplate = 'clg';

// ================================================================
//  SERVER-SIDE POSTER — download / preview (events list)
// ================================================================

async function downloadServerPoster(eventId, title) {
  try {
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/teacher/events/${eventId}/poster`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) { showToast('Poster not ready yet — try again shortly.', 'warning'); return; }
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `poster_${(title||'event').replace(/[^a-z0-9]/gi,'_')}.png`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) { showToast('Download failed: ' + err.message, 'danger'); }
}

function previewServerPoster(posterUrl, title) {
  const cacheBustedUrl = `${posterUrl}?v=${Date.now()}`;
  openModal(`📌 Poster — ${title}`, `
    <div style="text-align:center;">
      <img src="${cacheBustedUrl}" alt="Event Poster"
        style="max-width:100%;border-radius:10px;box-shadow:0 4px 24px rgba(0,0,0,0.25);" />
    </div>
    <div class="mt-3 d-flex justify-content-center gap-3">
      <a href="${cacheBustedUrl}" download class="btn btn-primary btn-sm">
        <i class="bi bi-download me-1"></i>Download PNG
      </a>
    </div>
  `);
}

async function openPosterRegenModal(eventId) {
  openModal('🎨 Generate Poster', `
    <div style="text-align:center;padding:20px 0 10px;">
      <div style="font-size:3rem;margin-bottom:12px;">🎨</div>
      <p style="font-size:0.9rem;color:#555;margin-bottom:20px;">
        Generate the official college event poster for this event.
      </p>
      <div id="regenSpinner" style="display:none;padding:20px;">
        <div class="spinner-border text-primary" role="status"></div>
        <div class="mt-2 text-muted" style="font-size:0.85rem;">Generating…</div>
      </div>
    </div>
    <div class="d-flex justify-content-end gap-2 mt-2">
      <button class="btn btn-secondary btn-sm" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary btn-sm" id="regenConfirmBtn"
        onclick="confirmRegenPoster('${eventId}')">
        <i class="bi bi-magic me-1"></i>Generate Poster
      </button>
    </div>
  `);
}

async function confirmRegenPoster(eventId) {
  const btn     = document.getElementById('regenConfirmBtn');
  const spinner = document.getElementById('regenSpinner');
  if (btn)     { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Generating…'; }
  if (spinner) spinner.style.display = 'block';
  try {
    await apiFetch(`/api/teacher/events/${eventId}/poster/regenerate`, {
      method: 'POST', body: JSON.stringify({ templateId: 'auto' }),
      headers: { 'Content-Type': 'application/json' }
    });
    closeModal();
    showToast('Poster generated!', 'success');
    setTimeout(() => renderTeacherEvents(document.getElementById('mainContentArea')), 800);
  } catch (err) {
    showToast('Generation failed: ' + err.message, 'danger');
    if (btn)     { btn.disabled = false; btn.innerHTML = '<i class="bi bi-magic me-1"></i>Generate Poster'; }
    if (spinner) spinner.style.display = 'none';
  }
}