(function () {
  'use strict';

  const state = {
    token: localStorage.getItem('crm_token') || '',
    user: null,
    activeAttendance: null,
    employees: [],
    clients: [],
    currentView: 'dashboard',
    clientLayout: 'cards', // 'cards' | 'table'
    filters: {
      enquiry: { search: '', assignedTo: '', status: '' },
      details_shared: { search: '', assignedTo: '', response: '' },
      visited: { search: '', assignedTo: '', outcome: '' },
      calls: { employeeId: '', period: 'all', status: '', reportMode: 'daily' },
      attendance: { employeeId: '', period: 'all' },
      performance: { employeeId: '', period: 'all' }
    },
    liveCall: {
      active: false,
      startedAt: null,
      elapsedSeconds: 0,
      clientId: '',
      clientName: '',
      clientPhone: '',
      clientSection: 'general',
      direction: 'Outbound'
    },
    timers: {
      shiftInterval: null,
      callInterval: null
    }
  };

  const ICONS = {
    phone: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    calendar: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    edit: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
    whatsapp: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    arrowRight: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
    cards: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
    table: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`
  };

  function phoneDigits(phone) {
    return String(phone || '').replace(/[^\d]/g, '');
  }

  function whatsappUrl(client) {
    const digits = phoneDigits(client.phone);
    if (!digits) return '#';
    const prop = client.visited?.propertyVisited || client.enquiry?.propertyType || 'our property options';
    const msg = encodeURIComponent(`Hello ${client.name}, following up regarding ${prop} from EstatePulse Real Estate.`);
    return `https://wa.me/${digits}?text=${msg}`;
  }

  function followUpUrgency(dateStr, client) {
    if (client?.visited?.visitOutcome === 'Booked / Closed') return 'closed';
    if (!dateStr) return 'none';
    const today = new Date().toISOString().slice(0, 10);
    const d = dateStr.slice(0, 10);
    if (d < today) return 'overdue';
    if (d === today) return 'due';
    return 'upcoming';
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('crm_theme', next);
    const moon = $('themeIconMoon');
    const sun = $('themeIconSun');
    if (moon && sun) {
      moon.classList.toggle('hidden', next === 'dark');
      sun.classList.toggle('hidden', next !== 'dark');
    }
  }

  // ---------- Helpers ----------
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && !path.startsWith('/api/auth/login')) {
        handleSessionExpired();
      }
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function handleSessionExpired() {
    state.token = '';
    state.user = null;
    state.activeAttendance = null;
    localStorage.removeItem('crm_token');
    stopShiftTimer();
    showLoginScreen();
  }

  function getEmployee(empId) {
    return state.employees.find(e => e.id === empId) || null;
  }

  function getEmployeeName(empId) {
    return getEmployee(empId)?.name || 'Unassigned';
  }

  function getInitials(name) {
    return String(name || '?')
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p[0]?.toUpperCase() || '')
      .join('');
  }

  function avatarColorFor(seed) {
    const palette = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#e11d48', '#0891b2'];
    let sum = 0;
    for (const ch of String(seed || '')) sum += ch.charCodeAt(0);
    return palette[sum % palette.length];
  }

  function renderEmpBadge(empId) {
    const emp = getEmployee(empId);
    if (!emp) return `<span class="muted">Unassigned</span>`;
    return `
      <span style="display:inline-flex;align-items:center;gap:7px;">
        <span class="avatar avatar-sm" style="background:${escapeHtml(emp.avatarColor || '#2563eb')}">${getInitials(emp.name)}</span>
        <span>${escapeHtml(emp.name)}</span>
      </span>
    `;
  }

  function formatDurationHMS(totalSeconds) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return [hrs, mins, secs].map(v => String(v).padStart(2, '0')).join(':');
  }

  function formatDurationShort(totalSeconds) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }

  function formatHoursDecimal(totalSeconds) {
    const hrs = (Number(totalSeconds) || 0) / 3600;
    return `${hrs.toFixed(2)} hrs`;
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatDateOnly(str) {
    if (!str) return '—';
    const d = new Date(str.length === 10 ? `${str}T00:00:00` : str);
    if (Number.isNaN(d.getTime())) return str;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function isFollowUpDueOrOverdue(dateStr) {
    if (!dateStr) return false;
    const today = new Date().toISOString().slice(0, 10);
    return dateStr.slice(0, 10) <= today;
  }

  function badgeClassForStatus(val) {
    const v = String(val || '').toLowerCase();
    if (['booked / closed', 'closed won', 'positive / interested', 'highly interested', 'connected', 'active', 'qualified'].includes(v)) {
      return 'badge-emerald';
    }
    if (['negotiating', 'site visit scheduled', 'visit scheduled', 'callback requested', 'reviewing', 'contacted'].includes(v)) {
      return 'badge-blue';
    }
    if (['new', 'follow-up required', 'requested revision', 'busy', 'on hold'].includes(v)) {
      return 'badge-amber';
    }
    if (['not interested', 'lost', 'no answer', 'no response'].includes(v)) {
      return 'badge-rose';
    }
    return 'badge-neutral';
  }

  function downloadCsv(filename, rows) {
    const csv = rows
      .map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------- Modal ----------
  function openModal(title, htmlContent) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = htmlContent;
    $('modalBackdrop').classList.remove('hidden');
  }

  function closeModal() {
    $('modalBackdrop').classList.add('hidden');
    $('modalBody').innerHTML = '';
  }

  // ---------- Auth & Shift Timer ----------
  async function showLoginScreen() {
    $('appShell').classList.add('hidden');
    $('loginScreen').classList.remove('hidden');
    $('loginError').classList.add('hidden');
    try {
      const data = await api('/api/auth/demo-employees');
      const grid = $('demoAccountCards');
      grid.innerHTML = data.employees
        .map(
          emp => `
          <button type="button" class="demo-account-btn" data-email="${escapeHtml(emp.email)}">
            <span class="avatar avatar-sm" style="background:${escapeHtml(emp.avatarColor || '#2563eb')}">${getInitials(emp.name)}</span>
            <div>
              <div class="da-name">${escapeHtml(emp.name)}</div>
              <div class="da-meta">${escapeHtml(emp.empCode)} · ${escapeHtml(emp.role)}</div>
            </div>
          </button>
        `
        )
        .join('');

      grid.querySelectorAll('.demo-account-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          $('loginIdentifier').value = btn.dataset.email;
          $('loginPassword').value = 'demo123';
          $('loginForm').requestSubmit();
        });
      });
    } catch (err) {
      console.error(err);
    }
  }

  function startShiftTimer() {
    stopShiftTimer();
    const update = () => {
      const active = state.activeAttendance;
      if (active && active.status === 'Active') {
        const elapsed = Math.max(0, Math.floor((Date.now() - new Date(active.loginTime).getTime()) / 1000));
        $('shiftElapsedTimer').textContent = formatDurationHMS(elapsed);
        $('shiftStatusDot').className = 'status-dot online';
        $('shiftStatusLabel').textContent = 'Active Shift';
        $('btnToggleClock').textContent = 'Clock Out';
      } else {
        $('shiftElapsedTimer').textContent = '00:00:00';
        $('shiftStatusDot').className = 'status-dot offline';
        $('shiftStatusLabel').textContent = 'Clocked Out';
        $('btnToggleClock').textContent = 'Clock In';
      }
    };
    update();
    state.timers.shiftInterval = setInterval(update, 1000);
  }

  function stopShiftTimer() {
    if (state.timers.shiftInterval) {
      clearInterval(state.timers.shiftInterval);
      state.timers.shiftInterval = null;
    }
  }

  async function enterApp() {
    $('loginScreen').classList.add('hidden');
    $('appShell').classList.remove('hidden');

    $('sidebarAvatar').textContent = getInitials(state.user.name);
    $('sidebarAvatar').style.background = state.user.avatarColor || '#2563eb';
    $('sidebarEmpName').textContent = state.user.name;
    $('sidebarEmpRole').textContent = `${state.user.empCode} · ${state.user.role}`;

    startShiftTimer();
    await refreshSharedData();
    await switchView(state.currentView || 'dashboard');
  }

  async function refreshSharedData() {
    const [empRes, clientRes] = await Promise.all([
      api('/api/employees'),
      api('/api/clients')
    ]);
    state.employees = empRes.employees;
    state.clients = clientRes.clients;

    $('navCountEnquiry').textContent = state.clients.filter(c => c.section === 'enquiry').length;
    $('navCountDetails').textContent = state.clients.filter(c => c.section === 'details_shared').length;
    $('navCountVisited').textContent = state.clients.filter(c => c.section === 'visited').length;
  }

  // ---------- Live Call Timer ----------
  function startLiveCall({ clientId = '', clientName = '', clientPhone = '', clientSection = 'general', direction = 'Outbound' }) {
    if (state.liveCall.active) {
      showToast('A call is already in progress. End & save it first.', 'error');
      return;
    }
    state.liveCall = {
      active: true,
      startedAt: Date.now(),
      elapsedSeconds: 0,
      clientId,
      clientName,
      clientPhone,
      clientSection,
      direction
    };
    $('liveCallLabel').textContent = clientName ? `Call: ${clientName}` : 'Call in progress';
    $('liveCallTimer').textContent = '00:00';
    $('liveCallBanner').classList.remove('hidden');

    if (state.timers.callInterval) clearInterval(state.timers.callInterval);
    state.timers.callInterval = setInterval(() => {
      state.liveCall.elapsedSeconds = Math.floor((Date.now() - state.liveCall.startedAt) / 1000);
      const mins = String(Math.floor(state.liveCall.elapsedSeconds / 60)).padStart(2, '0');
      const secs = String(state.liveCall.elapsedSeconds % 60).padStart(2, '0');
      const formatted = `${mins}:${secs}`;
      $('liveCallTimer').textContent = formatted;
      const dialerDisp = $('dialerTimerDisplay');
      if (dialerDisp) dialerDisp.textContent = formatted;
    }, 500);

    showToast(`Live call started${clientName ? ` with ${clientName}` : ''}.`, 'success');
    if (state.currentView === 'calls') {
      renderCallsView();
    }
  }

  function finishLiveCallPrompt() {
    if (!state.liveCall.active) return;
    if (state.timers.callInterval) {
      clearInterval(state.timers.callInterval);
      state.timers.callInterval = null;
    }
    const elapsed = Math.max(1, Math.floor((Date.now() - state.liveCall.startedAt) / 1000));
    const snapshot = { ...state.liveCall, elapsedSeconds: elapsed };
    state.liveCall.active = false;
    $('liveCallBanner').classList.add('hidden');
    openLogCallModal({
      clientId: snapshot.clientId,
      clientName: snapshot.clientName,
      clientPhone: snapshot.clientPhone,
      clientSection: snapshot.clientSection,
      direction: snapshot.direction,
      durationSeconds: elapsed
    });
  }

  // ---------- View Routing ----------
  const VIEW_META = {
    dashboard: { title: 'Command Dashboard', subtitle: 'Live real estate pipeline, follow-ups, calls & active shift overview' },
    enquiry: { title: 'Enquiry Clients', subtitle: 'Separate section for new enquiries, status, requirements & follow-ups' },
    details_shared: { title: 'Details Shared Clients', subtitle: 'Separate section for clients shared with brochures, plans & responses' },
    visited: { title: 'Visited Clients', subtitle: 'Separate section for personally visited clients, visit details & follow-ups' },
    calls: { title: 'Call Tracking & Reports', subtitle: 'Employee call logs, live timer, duration history & daily/weekly reports' },
    attendance: { title: 'Attendance & Working Hours', subtitle: 'Individual employee login/logout records & working hours tracking' },
    performance: { title: 'Employee Performance Tracking', subtitle: 'Monitor enquiries, contacts, visits, follow-ups & generate reports' }
  };

  async function switchView(view) {
    state.currentView = view;
    document.querySelectorAll('.nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.view === view);
    });
    const meta = VIEW_META[view] || VIEW_META.dashboard;
    $('viewTitle').textContent = meta.title;
    $('viewSubtitle').textContent = meta.subtitle;

    if (view === 'dashboard') return renderDashboardView();
    if (view === 'enquiry' || view === 'details_shared' || view === 'visited') return renderClientSectionView(view);
    if (view === 'calls') return renderCallsView();
    if (view === 'attendance') return renderAttendanceView();
    if (view === 'performance') return renderPerformanceView();
  }

  function renderPipelineDonut(c) {
    const visitedActive = Math.max(0, c.visitedCount - c.closedCount);
    const segments = [
      { label: 'Enquiry Clients', count: c.enquiryCount, color: '#4f46e5' },
      { label: 'Details Shared', count: c.detailsSharedCount, color: '#7c3aed' },
      { label: 'Visited (Active)', count: visitedActive, color: '#059669' },
      { label: 'Booked / Closed', count: c.closedCount, color: '#d97706' }
    ];
    const total = Math.max(1, segments.reduce((s, x) => s + x.count, 0));
    const r = 46;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const arcs = segments
      .map(seg => {
        const len = (seg.count / total) * circ;
        const arc = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${seg.color}" stroke-width="14" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" />`;
        offset += len;
        return arc;
      })
      .join('');

    return `
      <div class="donut-wrap">
        <svg width="132" height="132" viewBox="0 0 120 120" style="transform:rotate(-90deg);flex-shrink:0;">
          <circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--track-bg)" stroke-width="14" />
          ${arcs}
          <g style="transform:rotate(90deg);transform-origin:60px 60px;">
            <text x="60" y="57" text-anchor="middle" fill="var(--text)" font-size="18" font-weight="800">${c.totalClients}</text>
            <text x="60" y="72" text-anchor="middle" fill="var(--text-muted)" font-size="9.5" font-weight="700">CLIENTS</text>
          </g>
        </svg>
        <div class="donut-legend">
          ${segments
            .map(
              seg => `
            <div class="legend-row">
              <span class="legend-label"><span class="legend-dot" style="background:${seg.color}"></span>${seg.label}</span>
              <span><strong>${seg.count}</strong> <span class="muted">(${Math.round((seg.count / total) * 100)}%)</span></span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function animateCountUps(root) {
    if (!root) return;
    root.querySelectorAll('[data-count]').forEach(el => {
      const target = Number(el.dataset.count) || 0;
      if (target <= 0) {
        el.textContent = '0';
        return;
      }
      const duration = 520;
      const start = performance.now();
      const step = now => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = String(Math.round(target * eased));
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function renderDashboardMiniSection(title, sectionKey, badgeLabel, badgeClass, items) {
    return `
      <div class="panel">
        <div class="panel-header">
          <div style="display:flex;align-items:center;gap:8px;">
            <h3>${escapeHtml(title)}</h3>
            <span class="badge ${badgeClass}">${items.length}</span>
          </div>
          <button class="btn btn-xs btn-outline" data-jump="${sectionKey}">View All →</button>
        </div>
        <div class="panel-body">
          ${items.length === 0
            ? `<div class="empty-state" style="padding:18px;">No clients in this section yet.</div>`
            : `<div class="mini-lead-list">
                ${items.slice(0, 3).map(c => {
                  let statusText = c.enquiry?.status || 'New';
                  let subText = `${c.enquiry?.propertyType || 'Property'} ${c.enquiry?.budget ? `· ${c.enquiry.budget}` : ''}`;
                  if (sectionKey === 'details_shared') {
                    statusText = c.detailsShared?.clientResponse || 'Reviewing';
                    subText = `${c.detailsShared?.sharedChannel || 'Shared'} · ${c.detailsShared?.sharedItems || 'Details shared'}`;
                  } else if (sectionKey === 'visited') {
                    statusText = c.visited?.visitOutcome || 'Visited';
                    subText = `${c.visited?.propertyVisited || 'Site Visit'} · ${'★'.repeat(c.visited?.rating || 4)}`;
                  }
                  return `
                    <div class="mini-lead-item" data-action="open-drawer" data-id="${c.id}">
                      <div class="mini-lead-top">
                        <strong style="font-size:13.5px;">${escapeHtml(c.name)}</strong>
                        <span class="badge ${badgeClassForStatus(statusText)}">${escapeHtml(statusText)}</span>
                      </div>
                      <div class="cell-sub">${escapeHtml(subText)}</div>
                      <div class="cell-sub" style="display:flex;justify-content:space-between;">
                        <span>${escapeHtml(getEmployeeName(c.assignedTo))}</span>
                        <span>Follow-up: ${formatDateOnly(c.nextFollowUpDate)}</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>`
          }
        </div>
      </div>
    `;
  }

  // ---------- DASHBOARD VIEW ----------
  async function renderDashboardView() {
    const container = $('viewContainer');
    container.innerHTML = `<div class="panel"><div class="panel-body">Loading command dashboard...</div></div>`;
    try {
      const [dash, perf, callRep, attRes] = await Promise.all([
        api('/api/dashboard'),
        api('/api/performance?period=week'),
        api('/api/calls/reports?mode=weekly'),
        api('/api/attendance?period=week'),
        refreshSharedData()
      ]);

      const c = dash.counts;
      const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
      const totalPipeline = Math.max(1, c.totalClients);
      const visitShare = Math.round((c.visitedCount / totalPipeline) * 100);
      const maxDayCalls = Math.max(1, ...callRep.dailySeries.map(d => d.totalCalls));

      const enquiryList = state.clients.filter(x => x.section === 'enquiry');
      const detailsList = state.clients.filter(x => x.section === 'details_shared');
      const visitedList = state.clients.filter(x => x.section === 'visited');

      container.innerHTML = `
        <div class="hero-banner">
          <div>
            <h2>Good day, ${escapeHtml(state.user.name)}!</h2>
            <p>${escapeHtml(todayLabel)} · ${c.dueFollowUpsCount} follow-up(s) due today · ${c.todayCallsCount} calls today · ${c.onlineEmployeesCount} employee(s) active</p>
          </div>
          <div class="hero-actions">
            <button id="heroAddEnquiry" class="btn btn-primary">+ New Enquiry</button>
            <button id="heroLogCall" class="btn btn-outline" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.22);">☎ Log Call</button>
            <button class="btn btn-outline" data-jump="performance" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.22);">Performance Reports</button>
          </div>
        </div>

        <!-- 4-Stage Pipeline Funnel -->
        <div class="funnel-grid">
          <div class="funnel-card accent-indigo" data-jump="enquiry">
            <div class="funnel-top">
              <span class="funnel-stage-label">1. Enquiry Clients</span>
              <span class="badge badge-indigo">New Leads</span>
            </div>
            <div class="funnel-num" data-count="${c.enquiryCount}">0</div>
            <div class="funnel-foot">
              <span>Status &amp; requirements</span>
              <span>Open →</span>
            </div>
          </div>

          <div class="funnel-card accent-violet" data-jump="details_shared">
            <div class="funnel-top">
              <span class="funnel-stage-label">2. Details Shared</span>
              <span class="badge badge-violet">Brochures &amp; Quotes</span>
            </div>
            <div class="funnel-num" data-count="${c.detailsSharedCount}">0</div>
            <div class="funnel-foot">
              <span>Responses &amp; follow-ups</span>
              <span>Open →</span>
            </div>
          </div>

          <div class="funnel-card accent-emerald" data-jump="visited">
            <div class="funnel-top">
              <span class="funnel-stage-label">3. Visited Clients</span>
              <span class="badge badge-emerald">${visitShare}% of pipeline</span>
            </div>
            <div class="funnel-num" data-count="${c.visitedCount}">0</div>
            <div class="funnel-foot">
              <span>Site tours &amp; outcomes</span>
              <span>Open →</span>
            </div>
          </div>

          <div class="funnel-card accent-amber" data-jump="calls">
            <div class="funnel-top">
              <span class="funnel-stage-label">Calls &amp; Closures</span>
              <span class="badge badge-amber">${c.closedCount} Booked</span>
            </div>
            <div class="funnel-num" data-count="${c.todayCallsCount}">0</div>
            <div class="funnel-foot">
              <span>${c.todayConnectedCalls} connected today</span>
              <span>Call Log →</span>
            </div>
          </div>
        </div>

        <!-- All 3 Separate Client Sections at a Glance -->
        <div class="grid-3">
          ${renderDashboardMiniSection('Enquiry Clients', 'enquiry', 'Enquiries', 'badge-indigo', enquiryList)}
          ${renderDashboardMiniSection('Details Shared', 'details_shared', 'Shared', 'badge-violet', detailsList)}
          ${renderDashboardMiniSection('Visited Clients', 'visited', 'Visited', 'badge-emerald', visitedList)}
        </div>

        <div class="grid-2">
          <div class="panel">
            <div class="panel-header">
              <h3>Priority Follow-up Queue</h3>
              <span class="badge badge-amber">${dash.dueFollowUps.length} due today</span>
            </div>
            <div class="panel-body">
              ${dash.dueFollowUps.length === 0
                ? `<div class="empty-state">All follow-ups are up to date for today.</div>`
                : `<div class="timeline">
                    ${dash.dueFollowUps.map(cli => `
                      <div class="timeline-item">
                        <div class="timeline-meta">
                          <span style="display:inline-flex;align-items:center;gap:8px;">
                            <button type="button" class="client-name-link" data-action="open-drawer" data-id="${cli.id}">${escapeHtml(cli.name)}</button>
                            <span class="badge badge-neutral">${escapeHtml(cli.section.replace('_', ' '))}</span>
                          </span>
                          <span class="badge badge-amber">Due ${formatDateOnly(cli.nextFollowUpDate)}</span>
                        </div>
                        <div class="cell-sub">${escapeHtml(cli.nextFollowUpNote || 'Follow-up scheduled')} · Owner: ${escapeHtml(getEmployeeName(cli.assignedTo))}</div>
                        <div class="row-actions" style="margin-top:9px;">
                          <button class="btn btn-xs btn-outline" data-action="call-client" data-id="${cli.id}">${ICONS.phone} Call</button>
                          <button class="btn btn-xs btn-primary" data-action="followup-client" data-id="${cli.id}">${ICONS.calendar} Log Follow-up</button>
                          <a class="btn btn-xs btn-wa" href="${whatsappUrl(cli)}" target="_blank" rel="noopener">${ICONS.whatsapp} WhatsApp</a>
                        </div>
                      </div>
                    `).join('')}
                  </div>`
              }
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Pipeline Distribution</h3>
              <span class="muted">Live stage breakdown</span>
            </div>
            <div class="panel-body">
              ${renderPipelineDonut(c)}

              <div style="margin-top:20px;padding-top:14px;border-top:1px solid var(--border);">
                <div class="kpi-label" style="margin-bottom:8px;">7-Day Call Activity (${callRep.summary.totalCalls} this week)</div>
                <div class="vchart" style="height:130px;padding-top:8px;">
                  ${callRep.dailySeries.map(day => {
                    const h = Math.round((day.totalCalls / maxDayCalls) * 100);
                    return `
                      <div class="vbar-col" title="${escapeHtml(day.label)}: ${day.totalCalls} calls">
                        <div class="vbar-count">${day.totalCalls}</div>
                        <div class="vbar-track" style="height:80px;"><div class="vbar-fill" style="height:${h}%"></div></div>
                        <div class="vbar-label">${escapeHtml(day.label.split(',')[0])}</div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="panel">
            <div class="panel-header">
              <h3>Team Attendance &amp; Weekly Performance</h3>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-xs btn-outline" data-jump="attendance">Attendance →</button>
                <button class="btn btn-xs btn-outline" data-jump="performance">Reports →</button>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Shift</th>
                    <th>Today Hrs</th>
                    <th>Enq / Visits / F-ups</th>
                    <th>Calls</th>
                  </tr>
                </thead>
                <tbody>
                  ${perf.report.map((row, idx) => {
                    const att = attRes.employeeSummary.find(a => a.employee.id === row.employee.id);
                    const rankClass = idx < 3 ? `rank-${idx + 1}` : 'rank-other';
                    return `
                      <tr>
                        <td>
                          <div style="display:flex;align-items:center;gap:7px;">
                            <span class="rank-badge ${rankClass}">#${idx + 1}</span>
                            ${renderEmpBadge(row.employee.id)}
                          </div>
                        </td>
                        <td>
                          ${att?.isOnline
                            ? `<span class="badge badge-emerald">● Active</span>`
                            : `<span class="badge badge-neutral">Offline</span>`
                          }
                        </td>
                        <td><strong>${formatDurationShort(att?.todaySeconds || 0)}</strong></td>
                        <td>${row.metrics.enquiriesHandled} / <span class="badge badge-emerald">${row.metrics.visitsCompleted}</span> / <span class="badge badge-violet">${row.metrics.followUpsDone}</span></td>
                        <td><strong>${row.metrics.callsMade}</strong> <span class="cell-sub">(${row.metrics.connectedCalls} conn)</span></td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="panel">
            <div class="panel-header">
              <h3>Recent Team Call Activity</h3>
              <button class="btn btn-xs btn-outline" data-jump="calls">All Calls →</button>
            </div>
            <div class="panel-body">
              ${dash.recentCalls.length === 0
                ? `<div class="empty-state">No recent calls logged yet.</div>`
                : `<div class="timeline">
                    ${dash.recentCalls.map(call => `
                      <div class="timeline-item">
                        <div class="timeline-meta">
                          <span>${renderEmpBadge(call.employeeId)} → <strong>${escapeHtml(call.clientName)}</strong></span>
                          <span class="badge ${badgeClassForStatus(call.status)}">${escapeHtml(call.status)} · ${formatDurationShort(call.durationSeconds)}</span>
                        </div>
                        <div class="cell-sub">${escapeHtml(call.notes || call.direction)} · ${formatDateTime(call.timestamp)}</div>
                      </div>
                    `).join('')}
                  </div>`
              }
            </div>
          </div>
        </div>
      `;

      animateCountUps(container);

      $('heroAddEnquiry').addEventListener('click', () => openClientModal({ section: 'enquiry' }));
      $('heroLogCall').addEventListener('click', () => openLogCallModal());

      container.querySelectorAll('[data-jump]').forEach(el => {
        el.addEventListener('click', ev => {
          ev.preventDefault();
          switchView(el.dataset.jump);
        });
      });

      bindClientRowActions(container);
    } catch (err) {
      container.innerHTML = `<div class="panel"><div class="panel-body form-error">${escapeHtml(err.message)}</div></div>`;
    }
  }

  // ---------- CLIENT SECTION VIEWS (Enquiry / Details Shared / Visited) ----------
  function renderSectionSummaryKpis(section, allSectionClients) {
    const today = new Date().toISOString().slice(0, 10);
    const dueCount = allSectionClients.filter(c => c.nextFollowUpDate && c.nextFollowUpDate <= today).length;

    if (section === 'enquiry') {
      const newCount = allSectionClients.filter(c => c.enquiry?.status === 'New').length;
      const qualCount = allSectionClients.filter(c => ['Qualified', 'Site Visit Scheduled'].includes(c.enquiry?.status)).length;
      return `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Total Enquiries</div><div class="kpi-value">${allSectionClients.length}</div></div>
          <div class="kpi-card"><div class="kpi-label">New / Uncontacted</div><div class="kpi-value">${newCount}</div></div>
          <div class="kpi-card"><div class="kpi-label">Qualified / Visit Ready</div><div class="kpi-value">${qualCount}</div></div>
          <div class="kpi-card"><div class="kpi-label">Follow-ups Due</div><div class="kpi-value">${dueCount}</div></div>
        </div>
      `;
    }
    if (section === 'details_shared') {
      const posCount = allSectionClients.filter(c => c.detailsShared?.clientResponse === 'Positive / Interested').length;
      const revCount = allSectionClients.filter(c => ['Reviewing', 'Requested Revision', 'Callback Requested'].includes(c.detailsShared?.clientResponse)).length;
      return `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Details Shared Total</div><div class="kpi-value">${allSectionClients.length}</div></div>
          <div class="kpi-card"><div class="kpi-label">Positive / Interested</div><div class="kpi-value">${posCount}</div></div>
          <div class="kpi-card"><div class="kpi-label">Reviewing / Revision</div><div class="kpi-value">${revCount}</div></div>
          <div class="kpi-card"><div class="kpi-label">Follow-ups Due</div><div class="kpi-value">${dueCount}</div></div>
        </div>
      `;
    }
    const closed = allSectionClients.filter(c => c.visited?.visitOutcome === 'Booked / Closed').length;
    const neg = allSectionClients.filter(c => ['Negotiating', 'Highly Interested'].includes(c.visited?.visitOutcome)).length;
    return `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Total Visited Clients</div><div class="kpi-value">${allSectionClients.length}</div></div>
        <div class="kpi-card"><div class="kpi-label">Highly Interested / Negotiating</div><div class="kpi-value">${neg}</div></div>
        <div class="kpi-card"><div class="kpi-label">Booked / Closed</div><div class="kpi-value">${closed}</div></div>
        <div class="kpi-card"><div class="kpi-label">Follow-ups Due</div><div class="kpi-value">${dueCount}</div></div>
      </div>
    `;
  }

  async function renderClientSectionView(section) {
    await refreshSharedData();
    const container = $('viewContainer');
    const f = state.filters[section];
    const allSectionClients = state.clients.filter(c => c.section === section);
    let list = allSectionClients.slice();

    if (f.assignedTo) {
      list = list.filter(c => c.assignedTo === f.assignedTo || (section === 'visited' && c.visited?.visitedBy === f.assignedTo));
    }
    if (f.search) {
      const q = f.search.toLowerCase();
      list = list.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.enquiry?.propertyType || '').toLowerCase().includes(q) ||
        (c.enquiry?.preferredLocation || '').toLowerCase().includes(q) ||
        (c.visited?.propertyVisited || '').toLowerCase().includes(q) ||
        (c.detailsShared?.sharedItems || '').toLowerCase().includes(q)
      );
    }
    if (section === 'enquiry' && f.status) {
      list = list.filter(c => c.enquiry?.status === f.status);
    }
    if (section === 'details_shared' && f.response) {
      list = list.filter(c => c.detailsShared?.clientResponse === f.response);
    }
    if (section === 'visited' && f.outcome) {
      list = list.filter(c => c.visited?.visitOutcome === f.outcome);
    }

    const empOptions = state.employees
      .map(e => `<option value="${e.id}" ${f.assignedTo === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`)
      .join('');

    let secondaryFilter = '';
    if (section === 'enquiry') {
      const statuses = ['New', 'Contacted', 'Qualified', 'Site Visit Scheduled', 'On Hold', 'Lost'];
      secondaryFilter = `
        <select id="filterSubSelect">
          <option value="">All Enquiry Statuses</option>
          ${statuses.map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      `;
    } else if (section === 'details_shared') {
      const responses = ['Positive / Interested', 'Reviewing', 'Requested Revision', 'Callback Requested', 'No Response', 'Not Interested'];
      secondaryFilter = `
        <select id="filterSubSelect">
          <option value="">All Client Responses</option>
          ${responses.map(s => `<option value="${s}" ${f.response === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      `;
    } else if (section === 'visited') {
      const outcomes = ['Highly Interested', 'Negotiating', 'Follow-up Required', 'Booked / Closed', 'Not Interested'];
      secondaryFilter = `
        <select id="filterSubSelect">
          <option value="">All Visit Outcomes</option>
          ${outcomes.map(s => `<option value="${s}" ${f.outcome === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      `;
    }

    const addButtonLabel =
      section === 'enquiry'
        ? '+ Add Enquiry Client'
        : section === 'details_shared'
        ? '+ Add Details Shared Client'
        : '+ Add Visited Client';

    container.innerHTML = `
      ${renderSectionSummaryKpis(section, allSectionClients)}

      <div class="toolbar">
        <div class="toolbar-filters">
          <input id="filterSearchInput" class="search-input" type="text" placeholder="Search name, phone, property, location..." value="${escapeHtml(f.search)}" />
          <select id="filterEmployeeSelect">
            <option value="">All Employees</option>
            ${empOptions}
          </select>
          ${secondaryFilter}
        </div>
        <div class="toolbar-actions">
          <div class="segmented" role="group" aria-label="View layout">
            <button type="button" id="layoutCardsBtn" class="${state.clientLayout === 'cards' ? 'active' : ''}">${ICONS.cards} Cards</button>
            <button type="button" id="layoutTableBtn" class="${state.clientLayout === 'table' ? 'active' : ''}">${ICONS.table} Table</button>
          </div>
          <button id="btnAddSectionClient" class="btn btn-primary">${addButtonLabel}</button>
        </div>
      </div>

      ${state.clientLayout === 'cards'
        ? renderSectionCards(section, list)
        : `<div class="panel">
            <div class="panel-header">
              <h3>${VIEW_META[section].title} (${list.length})</h3>
              <span class="muted">Click Call or Follow-up to update tracking &amp; employee performance</span>
            </div>
            <div class="table-wrap">${renderSectionTable(section, list)}</div>
          </div>`
      }
    `;

    const searchInput = $('filterSearchInput');
    searchInput.addEventListener('input', async ev => {
      const caret = ev.target.selectionStart;
      f.search = ev.target.value;
      await renderClientSectionView(section);
      const nextInput = $('filterSearchInput');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(caret, caret);
      }
    });
    $('filterEmployeeSelect').addEventListener('change', ev => {
      f.assignedTo = ev.target.value;
      renderClientSectionView(section);
    });
    const subSel = $('filterSubSelect');
    if (subSel) {
      subSel.addEventListener('change', ev => {
        if (section === 'enquiry') f.status = ev.target.value;
        if (section === 'details_shared') f.response = ev.target.value;
        if (section === 'visited') f.outcome = ev.target.value;
        renderClientSectionView(section);
      });
    }
    $('layoutCardsBtn').addEventListener('click', () => {
      state.clientLayout = 'cards';
      renderClientSectionView(section);
    });
    $('layoutTableBtn').addEventListener('click', () => {
      state.clientLayout = 'table';
      renderClientSectionView(section);
    });
    $('btnAddSectionClient').addEventListener('click', () => openClientModal({ section }));
    bindClientRowActions(container);
  }

  function renderSectionCards(section, list) {
    if (list.length === 0) {
      return `<div class="panel"><div class="empty-state">No clients found in this section matching the current filters.</div></div>`;
    }

    return `
      <div class="client-grid">
        ${list.map(c => {
          const isDue = isFollowUpDueOrOverdue(c.nextFollowUpDate);
          const ownerId = section === 'visited' ? (c.visited?.visitedBy || c.assignedTo) : (section === 'details_shared' ? (c.detailsShared?.sharedBy || c.assignedTo) : c.assignedTo);

          let statusBadge = '';
          let detailBox = '';
          let moveButtons = '';

          if (section === 'enquiry') {
            statusBadge = `<span class="badge ${badgeClassForStatus(c.enquiry?.status)}">${escapeHtml(c.enquiry?.status || 'New')}</span>`;
            detailBox = `
              <div class="client-card-box">
                <div class="client-card-box-title">Enquiry Requirements · ${escapeHtml(c.enquiry?.source || 'Direct')}</div>
                <div class="cell-main">${escapeHtml(c.enquiry?.propertyType || '—')} ${c.enquiry?.budget ? `· ${escapeHtml(c.enquiry.budget)}` : ''}</div>
                <div class="cell-sub">Location: ${escapeHtml(c.enquiry?.preferredLocation || 'Flexible')}</div>
                ${c.enquiry?.requirements ? `<div class="cell-sub">${escapeHtml(c.enquiry.requirements)}</div>` : ''}
              </div>
            `;
            moveButtons = `
              <button class="btn btn-xs btn-emerald" data-action="move-details" data-id="${c.id}">→ Details Shared</button>
              <button class="btn btn-xs btn-outline" data-action="move-visited" data-id="${c.id}">→ Visited</button>
            `;
          } else if (section === 'details_shared') {
            statusBadge = `<span class="badge ${badgeClassForStatus(c.detailsShared?.clientResponse)}">${escapeHtml(c.detailsShared?.clientResponse || 'Reviewing')}</span>`;
            detailBox = `
              <div class="client-card-box">
                <div class="client-card-box-title">Shared via ${escapeHtml(c.detailsShared?.sharedChannel || '—')} · ${formatDateTime(c.detailsShared?.sharedDate)}</div>
                <div class="cell-main">${escapeHtml(c.detailsShared?.sharedItems || '—')}</div>
                ${c.detailsShared?.responseNotes ? `<div class="cell-sub">Response: ${escapeHtml(c.detailsShared.responseNotes)}</div>` : ''}
              </div>
            `;
            moveButtons = `
              <button class="btn btn-xs btn-emerald" data-action="move-visited" data-id="${c.id}">→ Mark Visited</button>
            `;
          } else {
            const stars = '★'.repeat(c.visited?.rating || 4) + '☆'.repeat(5 - (c.visited?.rating || 4));
            statusBadge = `<span class="badge ${badgeClassForStatus(c.visited?.visitOutcome)}">${escapeHtml(c.visited?.visitOutcome || 'Follow-up Required')}</span>`;
            detailBox = `
              <div class="client-card-box">
                <div class="client-card-box-title">Personal Visit · ${formatDateTime(c.visited?.visitDate)}</div>
                <div class="cell-main">${escapeHtml(c.visited?.propertyVisited || '—')}</div>
                <div class="cell-sub">${escapeHtml(c.visited?.visitLocation || '')} · <span style="color:#d97706;">${stars}</span></div>
                ${c.visited?.visitNotes ? `<div class="cell-sub">${escapeHtml(c.visited.visitNotes)}</div>` : ''}
              </div>
            `;
          }

          const urgency = followUpUrgency(c.nextFollowUpDate, c);
          const cardPriorityClass =
            urgency === 'closed' ? 'priority-closed' : urgency === 'overdue' ? 'priority-overdue' : urgency === 'due' ? 'priority-due' : '';
          const fuBoxClass = urgency === 'overdue' ? 'overdue' : urgency === 'due' ? 'due' : '';

          return `
            <article class="client-card ${cardPriorityClass}">
              <div class="client-card-head">
                <div class="client-identity">
                  <span class="avatar" style="background:${avatarColorFor(c.name)}">${getInitials(c.name)}</span>
                  <div>
                    <button type="button" class="client-name-link" style="font-size:15px;" data-action="open-drawer" data-id="${c.id}">${escapeHtml(c.name)}</button>
                    <div class="cell-sub">${escapeHtml(c.phone)}</div>
                    ${c.email ? `<div class="cell-sub">${escapeHtml(c.email)}</div>` : ''}
                  </div>
                </div>
                ${statusBadge}
              </div>

              ${detailBox}

              <div class="client-card-followup ${fuBoxClass}">
                <div>
                  <strong style="color:var(--text);">Next Follow-up: ${formatDateOnly(c.nextFollowUpDate)}</strong>
                  <div class="cell-sub">${escapeHtml(c.nextFollowUpNote || 'No note set')}</div>
                </div>
                <span class="badge ${urgency === 'overdue' ? 'badge-rose' : urgency === 'due' ? 'badge-amber' : 'badge-neutral'}">${(c.followUps || []).length} logged</span>
              </div>

              <div class="client-card-footer">
                <div class="cell-sub">${renderEmpBadge(ownerId)}</div>
                <div class="row-actions">
                  <button class="btn btn-xs btn-outline" data-action="open-drawer" data-id="${c.id}">360°</button>
                  <a class="btn btn-xs btn-wa" href="${whatsappUrl(c)}" target="_blank" rel="noopener" title="Message on WhatsApp">${ICONS.whatsapp}</a>
                  <button class="btn btn-xs btn-outline" data-action="call-client" data-id="${c.id}">${ICONS.phone} Call</button>
                  <button class="btn btn-xs btn-primary" data-action="followup-client" data-id="${c.id}">${ICONS.calendar} Follow-up</button>
                  <button class="btn btn-xs btn-outline" data-action="edit-client" data-id="${c.id}">${ICONS.edit}</button>
                  ${moveButtons}
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderSectionTable(section, list) {
    if (list.length === 0) {
      return `<div class="empty-state">No clients found in this section matching the current filters.</div>`;
    }

    if (section === 'enquiry') {
      return `
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Enquiry Status &amp; Source</th>
              <th>Requirements &amp; Budget</th>
              <th>Assigned To</th>
              <th>Next Follow-up</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(c => `
              <tr>
                <td>
                  <button type="button" class="client-name-link" data-action="open-drawer" data-id="${c.id}">${escapeHtml(c.name)}</button>
                  <div class="cell-sub">${escapeHtml(c.phone)}</div>
                  <div class="cell-sub">${escapeHtml(c.email || '')}</div>
                </td>
                <td>
                  <span class="badge ${badgeClassForStatus(c.enquiry?.status)}">${escapeHtml(c.enquiry?.status || 'New')}</span>
                  <div class="cell-sub">Source: ${escapeHtml(c.enquiry?.source || '—')}</div>
                  <div class="cell-sub">${(c.followUps || []).length} follow-up(s)</div>
                </td>
                <td>
                  <div class="cell-main">${escapeHtml(c.enquiry?.propertyType || '—')} · ${escapeHtml(c.enquiry?.budget || '—')}</div>
                  <div class="cell-sub">Location: ${escapeHtml(c.enquiry?.preferredLocation || '—')}</div>
                  <div class="cell-sub">${escapeHtml(c.enquiry?.requirements || '')}</div>
                </td>
                <td>${renderEmpBadge(c.assignedTo)}</td>
                <td>
                  <span class="badge ${isFollowUpDueOrOverdue(c.nextFollowUpDate) ? 'badge-amber' : 'badge-neutral'}">${formatDateOnly(c.nextFollowUpDate)}</span>
                  <div class="cell-sub">${escapeHtml(c.nextFollowUpNote || '—')}</div>
                </td>
                <td>
                  <div class="row-actions">
                    <button class="btn btn-xs btn-outline" data-action="call-client" data-id="${c.id}">${ICONS.phone} Call</button>
                    <button class="btn btn-xs btn-primary" data-action="followup-client" data-id="${c.id}">Follow-up</button>
                    <button class="btn btn-xs btn-outline" data-action="edit-client" data-id="${c.id}">Edit</button>
                    <button class="btn btn-xs btn-emerald" data-action="move-details" data-id="${c.id}">→ Details Shared</button>
                    <button class="btn btn-xs btn-outline" data-action="move-visited" data-id="${c.id}">→ Visited</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }

    if (section === 'details_shared') {
      return `
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Details / Services Shared</th>
              <th>Client Response</th>
              <th>Shared By &amp; Date</th>
              <th>Next Follow-up</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(c => `
              <tr>
                <td>
                  <button type="button" class="client-name-link" data-action="open-drawer" data-id="${c.id}">${escapeHtml(c.name)}</button>
                  <div class="cell-sub">${escapeHtml(c.phone)}</div>
                  <div class="cell-sub">${escapeHtml(c.enquiry?.propertyType || '')} ${c.enquiry?.budget ? `· ${escapeHtml(c.enquiry.budget)}` : ''}</div>
                </td>
                <td>
                  <div class="cell-main">${escapeHtml(c.detailsShared?.sharedItems || '—')}</div>
                  <div class="cell-sub">Channel: <span class="badge badge-neutral">${escapeHtml(c.detailsShared?.sharedChannel || '—')}</span></div>
                </td>
                <td>
                  <span class="badge ${badgeClassForStatus(c.detailsShared?.clientResponse)}">${escapeHtml(c.detailsShared?.clientResponse || 'Reviewing')}</span>
                  <div class="cell-sub">${escapeHtml(c.detailsShared?.responseNotes || '')}</div>
                </td>
                <td>
                  <div>${renderEmpBadge(c.detailsShared?.sharedBy || c.assignedTo)}</div>
                  <div class="cell-sub">${formatDateTime(c.detailsShared?.sharedDate)} · ${(c.followUps || []).length} f/u</div>
                </td>
                <td>
                  <span class="badge ${isFollowUpDueOrOverdue(c.nextFollowUpDate) ? 'badge-amber' : 'badge-neutral'}">${formatDateOnly(c.nextFollowUpDate)}</span>
                  <div class="cell-sub">${escapeHtml(c.nextFollowUpNote || '—')}</div>
                </td>
                <td>
                  <div class="row-actions">
                    <button class="btn btn-xs btn-outline" data-action="call-client" data-id="${c.id}">${ICONS.phone} Call</button>
                    <button class="btn btn-xs btn-primary" data-action="followup-client" data-id="${c.id}">Follow-up</button>
                    <button class="btn btn-xs btn-outline" data-action="edit-client" data-id="${c.id}">Edit</button>
                    <button class="btn btn-xs btn-emerald" data-action="move-visited" data-id="${c.id}">→ Visited</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }

    return `
      <table>
        <thead>
          <tr>
            <th>Client</th>
            <th>Visit Details (Property &amp; Date)</th>
            <th>Visited By</th>
            <th>Outcome &amp; Notes</th>
            <th>Next Follow-up</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(c => {
            const stars = '★'.repeat(c.visited?.rating || 4) + '☆'.repeat(5 - (c.visited?.rating || 4));
            return `
              <tr>
                <td>
                  <button type="button" class="client-name-link" data-action="open-drawer" data-id="${c.id}">${escapeHtml(c.name)}</button>
                  <div class="cell-sub">${escapeHtml(c.phone)}</div>
                  <div class="cell-sub">${escapeHtml(c.email || '')}</div>
                </td>
                <td>
                  <div class="cell-main">${escapeHtml(c.visited?.propertyVisited || '—')}</div>
                  <div class="cell-sub">${escapeHtml(c.visited?.visitLocation || '')} · ${formatDateTime(c.visited?.visitDate)}</div>
                  <div class="cell-sub" style="color:#d97706;">Interest: ${stars}</div>
                </td>
                <td>
                  <div>${renderEmpBadge(c.visited?.visitedBy || c.assignedTo)}</div>
                  <div class="cell-sub">${(c.followUps || []).length} follow-up(s)</div>
                </td>
                <td>
                  <span class="badge ${badgeClassForStatus(c.visited?.visitOutcome)}">${escapeHtml(c.visited?.visitOutcome || 'Follow-up Required')}</span>
                  <div class="cell-sub">${escapeHtml(c.visited?.visitNotes || '')}</div>
                </td>
                <td>
                  <span class="badge ${isFollowUpDueOrOverdue(c.nextFollowUpDate) ? 'badge-amber' : 'badge-neutral'}">${formatDateOnly(c.nextFollowUpDate)}</span>
                  <div class="cell-sub">${escapeHtml(c.nextFollowUpNote || '—')}</div>
                </td>
                <td>
                  <div class="row-actions">
                    <button class="btn btn-xs btn-outline" data-action="call-client" data-id="${c.id}">${ICONS.phone} Call</button>
                    <button class="btn btn-xs btn-primary" data-action="followup-client" data-id="${c.id}">Follow-up</button>
                    <button class="btn btn-xs btn-outline" data-action="edit-client" data-id="${c.id}">Edit</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  function closeDrawer() {
    $('drawerBackdrop')?.classList.add('hidden');
    if ($('drawerBody')) $('drawerBody').innerHTML = '';
  }

  async function openClientDrawer(clientId) {
    const client = state.clients.find(c => c.id === clientId);
    if (!client) return;
    $('drawerTitle').textContent = client.name;
    $('drawerBody').innerHTML = `<div class="muted">Loading 360° timeline...</div>`;
    $('drawerBackdrop').classList.remove('hidden');

    let clientCalls = [];
    try {
      const res = await api('/api/calls');
      clientCalls = res.calls.filter(call => call.clientId === client.id);
    } catch {
      clientCalls = [];
    }

    const stageIdx = client.section === 'enquiry' ? 1 : client.section === 'details_shared' ? 2 : 3;
    const timelineItems = [
      ...(client.followUps || []).map(f => ({
        kind: 'follow_up',
        date: f.date,
        title: `Follow-up · ${f.outcome}`,
        by: getEmployeeName(f.doneBy),
        body: f.note,
        badgeClass: badgeClassForStatus(f.outcome)
      })),
      ...clientCalls.map(call => ({
        kind: 'call',
        date: call.timestamp,
        title: `${call.direction} Call · ${call.status} (${formatDurationShort(call.durationSeconds)})`,
        by: getEmployeeName(call.employeeId),
        body: call.notes || 'Call logged',
        badgeClass: badgeClassForStatus(call.status)
      }))
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    const digits = phoneDigits(client.phone);
    const stars = '★'.repeat(client.visited?.rating || 4) + '☆'.repeat(5 - (client.visited?.rating || 4));

    $('drawerBody').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div class="client-identity">
          <span class="avatar" style="background:${avatarColorFor(client.name)};width:44px;height:44px;font-size:15px;">${getInitials(client.name)}</span>
          <div>
            <div class="cell-main" style="font-size:15px;">${escapeHtml(client.phone)}</div>
            <div class="cell-sub">${escapeHtml(client.email || 'No email')} · Owner: ${escapeHtml(getEmployeeName(client.assignedTo))}</div>
          </div>
        </div>
        <span class="badge badge-blue">${escapeHtml(client.section.replace('_', ' ').toUpperCase())}</span>
      </div>

      <div class="row-actions">
        ${digits ? `<a class="btn btn-sm btn-wa" href="${whatsappUrl(client)}" target="_blank" rel="noopener">${ICONS.whatsapp} WhatsApp</a>` : ''}
        ${digits ? `<a class="btn btn-sm btn-outline" href="tel:${digits}">${ICONS.phone} Direct Dial</a>` : ''}
        <button id="drCallBtn" class="btn btn-sm btn-emerald">${ICONS.phone} Live Call Timer</button>
        <button id="drFollowBtn" class="btn btn-sm btn-primary">${ICONS.calendar} Follow-up</button>
        <button id="drEditBtn" class="btn btn-sm btn-outline">${ICONS.edit} Edit</button>
      </div>

      <div>
        <div class="kpi-label" style="margin-bottom:7px;">Client Pipeline Journey</div>
        <div class="journey-stepper">
          <div class="journey-step ${stageIdx === 1 ? 'current' : 'done'}">1. Enquiry</div>
          <div class="journey-step ${stageIdx === 2 ? 'current' : stageIdx > 2 ? 'done' : ''}">2. Details Shared</div>
          <div class="journey-step ${stageIdx === 3 ? 'current' : ''}">3. Visited</div>
        </div>
      </div>

      <div class="client-card-box">
        <div class="client-card-box-title">Enquiry &amp; Requirements (${escapeHtml(client.enquiry?.source || 'Direct')})</div>
        <div class="cell-main">${escapeHtml(client.enquiry?.propertyType || '—')} ${client.enquiry?.budget ? `· ${escapeHtml(client.enquiry.budget)}` : ''}</div>
        <div class="cell-sub">Status: <strong>${escapeHtml(client.enquiry?.status || 'New')}</strong> · Location: ${escapeHtml(client.enquiry?.preferredLocation || 'Flexible')}</div>
        ${client.enquiry?.requirements ? `<div class="cell-sub">${escapeHtml(client.enquiry.requirements)}</div>` : ''}
      </div>

      ${client.detailsShared ? `
        <div class="client-card-box">
          <div class="client-card-box-title">Details Shared (${escapeHtml(client.detailsShared.sharedChannel || '—')} · ${formatDateTime(client.detailsShared.sharedDate)})</div>
          <div class="cell-main">${escapeHtml(client.detailsShared.sharedItems || '—')}</div>
          <div class="cell-sub">Response: <strong>${escapeHtml(client.detailsShared.clientResponse || 'Reviewing')}</strong> ${client.detailsShared.responseNotes ? `— ${escapeHtml(client.detailsShared.responseNotes)}` : ''}</div>
        </div>
      ` : ''}

      ${client.visited ? `
        <div class="client-card-box">
          <div class="client-card-box-title">Personal Site Visit (${formatDateTime(client.visited.visitDate)})</div>
          <div class="cell-main">${escapeHtml(client.visited.propertyVisited || '—')}</div>
          <div class="cell-sub">${escapeHtml(client.visited.visitLocation || '')} · Outcome: <strong>${escapeHtml(client.visited.visitOutcome || '')}</strong> · <span style="color:#d97706;">${stars}</span></div>
          ${client.visited.visitNotes ? `<div class="cell-sub">${escapeHtml(client.visited.visitNotes)}</div>` : ''}
        </div>
      ` : ''}

      <div class="client-card-followup ${isFollowUpDueOrOverdue(client.nextFollowUpDate) ? 'due' : ''}">
        <div>
          <strong style="color:var(--text);">Next Follow-up: ${formatDateOnly(client.nextFollowUpDate)}</strong>
          <div class="cell-sub">${escapeHtml(client.nextFollowUpNote || 'No note set')}</div>
        </div>
        ${client.section !== 'visited' ? `
          <button id="drMoveBtn" class="btn btn-xs btn-emerald">${client.section === 'enquiry' ? '→ Details Shared' : '→ Mark Visited'}</button>
        ` : ''}
      </div>

      <div>
        <div class="kpi-label" style="margin-bottom:8px;">Unified Activity Timeline (${timelineItems.length})</div>
        ${timelineItems.length === 0
          ? `<div class="muted">No calls or follow-ups logged yet.</div>`
          : `<div class="timeline">
              ${timelineItems.map(item => `
                <div class="timeline-item">
                  <div class="timeline-meta">
                    <span><strong style="color:var(--text);">${escapeHtml(item.by)}</strong> · <span class="badge ${item.badgeClass}">${escapeHtml(item.title)}</span></span>
                    <span>${formatDateTime(item.date)}</span>
                  </div>
                  <div class="cell-sub" style="color:var(--text-secondary);">${escapeHtml(item.body)}</div>
                </div>
              `).join('')}
            </div>`
        }
      </div>
    `;

    $('drCallBtn').addEventListener('click', () => {
      closeDrawer();
      openCallChoiceModal(client);
    });
    $('drFollowBtn').addEventListener('click', () => {
      closeDrawer();
      openFollowUpModal(client);
    });
    $('drEditBtn').addEventListener('click', () => {
      closeDrawer();
      openClientModal({ section: client.section, client });
    });
    $('drMoveBtn')?.addEventListener('click', () => {
      closeDrawer();
      openMoveClientModal(client, client.section === 'enquiry' ? 'details_shared' : 'visited');
    });
  }

  function bindClientRowActions(container) {
    container.querySelectorAll('[data-action="open-drawer"]').forEach(btn => {
      btn.addEventListener('click', () => openClientDrawer(btn.dataset.id));
    });

    container.querySelectorAll('[data-action="call-client"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const client = state.clients.find(c => c.id === btn.dataset.id);
        if (client) openCallChoiceModal(client);
      });
    });

    container.querySelectorAll('[data-action="followup-client"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const client = state.clients.find(c => c.id === btn.dataset.id);
        if (client) openFollowUpModal(client);
      });
    });

    container.querySelectorAll('[data-action="edit-client"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const client = state.clients.find(c => c.id === btn.dataset.id);
        if (client) openClientModal({ section: client.section, client });
      });
    });

    container.querySelectorAll('[data-action="move-details"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const client = state.clients.find(c => c.id === btn.dataset.id);
        if (client) openMoveClientModal(client, 'details_shared');
      });
    });

    container.querySelectorAll('[data-action="move-visited"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const client = state.clients.find(c => c.id === btn.dataset.id);
        if (client) openMoveClientModal(client, 'visited');
      });
    });
  }

  // ---------- CALL TRACKING VIEW ----------
  async function renderCallsView() {
    await refreshSharedData();
    const container = $('viewContainer');
    const f = state.filters.calls;
    const qs = new URLSearchParams();
    if (f.employeeId) qs.set('employeeId', f.employeeId);
    if (f.period) qs.set('period', f.period);
    if (f.status) qs.set('status', f.status);

    const [callsRes, reportRes] = await Promise.all([
      api(`/api/calls?${qs.toString()}`),
      api(`/api/calls/reports?mode=${encodeURIComponent(f.reportMode)}&employeeId=${encodeURIComponent(f.employeeId)}`)
    ]);

    const calls = callsRes.calls;
    const rep = reportRes;
    const maxDayCalls = Math.max(1, ...rep.dailySeries.map(d => d.totalCalls));

    const clientOptions = state.clients
      .map(c => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.phone)}) — ${escapeHtml(c.section.replace('_', ' '))}</option>`)
      .join('');

    const empOptions = state.employees
      .map(e => `<option value="${e.id}" ${f.employeeId === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`)
      .join('');

    container.innerHTML = `
      <div class="call-dialer-grid">
        <div class="panel">
          <div class="panel-header">
            <h3>Live Call Timer &amp; Quick Log</h3>
          </div>
          <div class="panel-body">
            <div class="dialer-timer-box">
              <div style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.08em;font-weight:700;">
                ${state.liveCall.active ? 'Live Call Running' : 'Ready to Dial'}
              </div>
              <div id="dialerTimerDisplay" class="dialer-timer-display">
                ${state.liveCall.active
                  ? `${String(Math.floor(state.liveCall.elapsedSeconds / 60)).padStart(2, '0')}:${String(state.liveCall.elapsedSeconds % 60).padStart(2, '0')}`
                  : '00:00'}
              </div>
              <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;">
                ${state.liveCall.active
                  ? `<button id="dialerEndBtn" class="btn btn-danger btn-sm">End &amp; Save Call</button>`
                  : `<button id="dialerStartBtn" class="btn btn-emerald btn-sm">▶ Start Live Call</button>
                     <button id="dialerManualBtn" class="btn btn-outline btn-sm" style="color:#0f172a;background:#fff;">Log Completed</button>`
                }
              </div>
            </div>

            <div class="stack-form">
              <div class="form-group">
                <label for="dialerClientSelect">Select Client</label>
                <select id="dialerClientSelect">
                  <option value="">-- Optional / Manual Contact --</option>
                  ${clientOptions}
                </select>
              </div>
              <div class="form-group">
                <label for="dialerDirection">Direction</label>
                <select id="dialerDirection">
                  <option value="Outbound">Outbound</option>
                  <option value="Inbound">Inbound</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h3>${f.reportMode === 'weekly' ? 'Weekly' : 'Daily (Today)'} Call Activity Report</h3>
            <div style="display:flex;gap:8px;align-items:center;">
              <div class="segmented">
                <button type="button" id="callRepDailyBtn" class="${f.reportMode === 'daily' ? 'active' : ''}">Daily</button>
                <button type="button" id="callRepWeeklyBtn" class="${f.reportMode === 'weekly' ? 'active' : ''}">Weekly</button>
              </div>
              <button id="btnExportCallReport" class="btn btn-xs btn-outline">Export CSV</button>
            </div>
          </div>
          <div class="panel-body">
            <div class="kpi-grid" style="margin-bottom:16px;">
              <div class="kpi-card">
                <div class="kpi-label">Total Calls</div>
                <div class="kpi-value">${rep.summary.totalCalls}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-label">Connected</div>
                <div class="kpi-value">${rep.summary.connectedCalls}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-label">Total Talk Time</div>
                <div class="kpi-value">${formatDurationShort(rep.summary.totalDurationSeconds)}</div>
              </div>
              <div class="kpi-card">
                <div class="kpi-label">Avg Duration</div>
                <div class="kpi-value">${formatDurationShort(rep.summary.avgDurationSeconds)}</div>
              </div>
            </div>

            <div class="kpi-label">7-Day Call Trend</div>
            <div class="vchart">
              ${rep.dailySeries.map(day => {
                const h = Math.round((day.totalCalls / maxDayCalls) * 100);
                return `
                  <div class="vbar-col" title="${escapeHtml(day.label)}: ${day.totalCalls} calls (${formatDurationShort(day.totalDurationSeconds)})">
                    <div class="vbar-count">${day.totalCalls}</div>
                    <div class="vbar-track"><div class="vbar-fill" style="height:${h}%"></div></div>
                    <div class="vbar-label">${escapeHtml(day.label.split(',')[0])}</div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="table-wrap" style="margin-top:16px;">
              <table>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Total Calls</th>
                    <th>Connected</th>
                    <th>Unanswered / Other</th>
                    <th>Total Talk Time</th>
                    <th>Avg Duration</th>
                  </tr>
                </thead>
                <tbody>
                  ${rep.byEmployee.map(r => `
                    <tr>
                      <td>${renderEmpBadge(r.employee.id)}</td>
                      <td><strong>${r.totalCalls}</strong></td>
                      <td><span class="badge badge-emerald">${r.connectedCalls}</span></td>
                      <td>${r.missedOrUnanswered}</td>
                      <td>${formatDurationShort(r.totalDurationSeconds)}</td>
                      <td>${formatDurationShort(r.avgDurationSeconds)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="callFilterEmp">
            <option value="">All Employees</option>
            ${empOptions}
          </select>
          <select id="callFilterPeriod">
            <option value="all" ${f.period === 'all' ? 'selected' : ''}>All Time</option>
            <option value="today" ${f.period === 'today' ? 'selected' : ''}>Today</option>
            <option value="week" ${f.period === 'week' ? 'selected' : ''}>This Week</option>
            <option value="month" ${f.period === 'month' ? 'selected' : ''}>This Month</option>
          </select>
          <select id="callFilterStatus">
            <option value="">All Call Outcomes</option>
            ${['Connected', 'No Answer', 'Busy', 'Voicemail', 'Callback Requested'].map(s => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <button id="btnLogCallHistory" class="btn btn-primary">+ Log Manual Call</button>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Call History (${calls.length})</h3>
        </div>
        <div class="table-wrap">
          ${calls.length === 0
            ? `<div class="empty-state">No call logs match the selected filters.</div>`
            : `<table>
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Client</th>
                    <th>Section</th>
                    <th>Employee</th>
                    <th>Direction &amp; Outcome</th>
                    <th>Duration</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  ${calls.map(c => `
                    <tr>
                      <td>${formatDateTime(c.timestamp)}</td>
                      <td>
                        <div class="cell-main">${escapeHtml(c.clientName)}</div>
                        <div class="cell-sub">${escapeHtml(c.clientPhone || '')}</div>
                      </td>
                      <td><span class="badge badge-neutral">${escapeHtml((c.clientSection || 'general').replace('_', ' '))}</span></td>
                      <td>${renderEmpBadge(c.employeeId)}</td>
                      <td>
                        <span class="badge badge-neutral">${escapeHtml(c.direction)}</span>
                        <span class="badge ${badgeClassForStatus(c.status)}">${escapeHtml(c.status)}</span>
                      </td>
                      <td><strong>${formatDurationShort(c.durationSeconds)}</strong></td>
                      <td>${escapeHtml(c.notes || '—')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>`
          }
        </div>
      </div>
    `;

    const startBtn = $('dialerStartBtn');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        const cid = $('dialerClientSelect').value;
        const cli = state.clients.find(c => c.id === cid);
        startLiveCall({
          clientId: cli ? cli.id : '',
          clientName: cli ? cli.name : 'Walk-in / Manual Contact',
          clientPhone: cli ? cli.phone : '',
          clientSection: cli ? cli.section : 'general',
          direction: $('dialerDirection').value
        });
      });
    }
    const endBtn = $('dialerEndBtn');
    if (endBtn) endBtn.addEventListener('click', finishLiveCallPrompt);

    const manualBtn = $('dialerManualBtn');
    if (manualBtn) {
      manualBtn.addEventListener('click', () => {
        const cid = $('dialerClientSelect').value;
        const cli = state.clients.find(c => c.id === cid);
        openLogCallModal(cli ? {
          clientId: cli.id,
          clientName: cli.name,
          clientPhone: cli.phone,
          clientSection: cli.section,
          direction: $('dialerDirection').value
        } : {});
      });
    }

    $('callRepDailyBtn').addEventListener('click', () => {
      f.reportMode = 'daily';
      renderCallsView();
    });
    $('callRepWeeklyBtn').addEventListener('click', () => {
      f.reportMode = 'weekly';
      renderCallsView();
    });
    $('callFilterEmp').addEventListener('change', ev => {
      f.employeeId = ev.target.value;
      renderCallsView();
    });
    $('callFilterPeriod').addEventListener('change', ev => {
      f.period = ev.target.value;
      renderCallsView();
    });
    $('callFilterStatus').addEventListener('change', ev => {
      f.status = ev.target.value;
      renderCallsView();
    });
    $('btnLogCallHistory').addEventListener('click', () => openLogCallModal());
    $('btnExportCallReport').addEventListener('click', () => {
      const rows = [
        ['Employee', 'Report Mode', 'Total Calls', 'Connected Calls', 'Unanswered/Other', 'Total Duration (sec)', 'Avg Duration (sec)'],
        ...rep.byEmployee.map(r => [
          r.employee.name,
          f.reportMode,
          r.totalCalls,
          r.connectedCalls,
          r.missedOrUnanswered,
          r.totalDurationSeconds,
          r.avgDurationSeconds
        ])
      ];
      downloadCsv(`call-report-${f.reportMode}.csv`, rows);
      showToast('Call activity report exported.', 'success');
    });
  }

  // ---------- ATTENDANCE & WORKING HOURS VIEW ----------
  async function renderAttendanceView() {
    const container = $('viewContainer');
    const f = state.filters.attendance;
    const qs = new URLSearchParams();
    if (f.employeeId) qs.set('employeeId', f.employeeId);
    if (f.period) qs.set('period', f.period);

    const data = await api(`/api/attendance?${qs.toString()}`);

    const empOptions = state.employees
      .map(e => `<option value="${e.id}" ${f.employeeId === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`)
      .join('');

    const mySummary = data.employeeSummary.find(s => s.employee.id === state.user.id);

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Your Shift Status</div>
          <div class="kpi-value" style="font-size:19px;">
            ${mySummary?.isOnline ? '<span class="badge badge-emerald">● Logged In / Active</span>' : '<span class="badge badge-neutral">Clocked Out</span>'}
          </div>
          <div class="kpi-foot">
            ${mySummary?.activeAttendance ? `Started at ${formatDateTime(mySummary.activeAttendance.loginTime)}` : 'Click Clock In to resume'}
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Your Hours Today</div>
          <div class="kpi-value">${formatDurationShort(mySummary?.todaySeconds || 0)}</div>
          <div class="kpi-foot">${formatHoursDecimal(mySummary?.todaySeconds || 0)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Your Hours This Week</div>
          <div class="kpi-value">${formatDurationShort(mySummary?.weekSeconds || 0)}</div>
          <div class="kpi-foot">${formatHoursDecimal(mySummary?.weekSeconds || 0)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Team Online Now</div>
          <div class="kpi-value">${data.employeeSummary.filter(s => s.isOnline).length} / ${data.employeeSummary.length}</div>
          <div class="kpi-foot">Auto-tracked on login &amp; logout</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Employee Attendance &amp; Working Hours Summary</h3>
          <button id="btnAttExport" class="btn btn-xs btn-outline">Export Attendance CSV</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Current Status</th>
                <th>Today's Hours</th>
                <th>This Week's Hours</th>
                <th>Logged Sessions</th>
              </tr>
            </thead>
            <tbody>
              ${data.employeeSummary.map(s => `
                <tr>
                  <td>
                    <div>${renderEmpBadge(s.employee.id)}</div>
                    <div class="cell-sub">${escapeHtml(s.employee.empCode)} · ${escapeHtml(s.employee.email)}</div>
                  </td>
                  <td>${escapeHtml(s.employee.role)}</td>
                  <td>
                    ${s.isOnline
                      ? `<span class="badge badge-emerald">● Active (${formatDurationShort(s.activeAttendance?.liveDurationSeconds)})</span>`
                      : `<span class="badge badge-neutral">Offline</span>`
                    }
                  </td>
                  <td><strong>${formatDurationShort(s.todaySeconds)}</strong> <span class="cell-sub">(${formatHoursDecimal(s.todaySeconds)})</span></td>
                  <td><strong>${formatDurationShort(s.weekSeconds)}</strong> <span class="cell-sub">(${formatHoursDecimal(s.weekSeconds)})</span></td>
                  <td>${s.totalSessions}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="attFilterEmp">
            <option value="">All Employees</option>
            ${empOptions}
          </select>
          <select id="attFilterPeriod">
            <option value="all" ${f.period === 'all' ? 'selected' : ''}>All Time</option>
            <option value="today" ${f.period === 'today' ? 'selected' : ''}>Today</option>
            <option value="week" ${f.period === 'week' ? 'selected' : ''}>This Week</option>
            <option value="month" ${f.period === 'month' ? 'selected' : ''}>This Month</option>
          </select>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Login &amp; Logout History (${data.logs.length})</h3>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Date</th>
                <th>Login Time</th>
                <th>Logout Time</th>
                <th>Working Duration</th>
                <th>Status</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              ${data.logs.map(log => `
                <tr>
                  <td>${renderEmpBadge(log.employeeId)}</td>
                  <td>${formatDateOnly(log.date)}</td>
                  <td>${formatDateTime(log.loginTime)}</td>
                  <td>${log.logoutTime ? formatDateTime(log.logoutTime) : '<span class="muted">Active shift</span>'}</td>
                  <td><strong>${formatDurationShort(log.liveDurationSeconds)}</strong></td>
                  <td><span class="badge ${badgeClassForStatus(log.status)}">${escapeHtml(log.status)}</span></td>
                  <td>${escapeHtml(log.notes || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('attFilterEmp').addEventListener('change', ev => {
      f.employeeId = ev.target.value;
      renderAttendanceView();
    });
    $('attFilterPeriod').addEventListener('change', ev => {
      f.period = ev.target.value;
      renderAttendanceView();
    });
    $('btnAttExport').addEventListener('click', () => {
      const rows = [
        ['Employee', 'Date', 'Login Time', 'Logout Time', 'Working Seconds', 'Working Hours', 'Status', 'Notes'],
        ...data.logs.map(l => [
          getEmployeeName(l.employeeId),
          l.date,
          l.loginTime,
          l.logoutTime || 'Active',
          l.liveDurationSeconds,
          (l.liveDurationSeconds / 3600).toFixed(2),
          l.status,
          l.notes || ''
        ])
      ];
      downloadCsv('attendance-working-hours.csv', rows);
      showToast('Attendance report exported.', 'success');
    });
  }

  // ---------- EMPLOYEE PERFORMANCE VIEW ----------
  async function renderPerformanceView() {
    const container = $('viewContainer');
    const f = state.filters.performance;
    const qs = new URLSearchParams();
    qs.set('period', f.period || 'all');
    if (f.employeeId) qs.set('employeeId', f.employeeId);

    const data = await api(`/api/performance?${qs.toString()}`);
    const report = data.report;

    const totals = report.reduce(
      (acc, r) => {
        acc.enquiries += r.metrics.enquiriesHandled;
        acc.contacted += r.metrics.clientsContacted;
        acc.visits += r.metrics.visitsCompleted;
        acc.followUps += r.metrics.followUpsDone;
        acc.closed += r.metrics.dealsClosed;
        return acc;
      },
      { enquiries: 0, contacted: 0, visits: 0, followUps: 0, closed: 0 }
    );

    const maxVisits = Math.max(1, ...report.map(r => r.metrics.visitsCompleted));
    const maxFollowUps = Math.max(1, ...report.map(r => r.metrics.followUpsDone));

    const empOptions = state.employees
      .map(e => `<option value="${e.id}" ${f.employeeId === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`)
      .join('');

    container.innerHTML = `
      <div class="toolbar no-print">
        <div class="toolbar-filters">
          <select id="perfPeriodSelect">
            <option value="all" ${f.period === 'all' ? 'selected' : ''}>All Time</option>
            <option value="today" ${f.period === 'today' ? 'selected' : ''}>Today</option>
            <option value="week" ${f.period === 'week' ? 'selected' : ''}>This Week</option>
            <option value="month" ${f.period === 'month' ? 'selected' : ''}>This Month</option>
          </select>
          <select id="perfEmpSelect">
            <option value="">All Employees</option>
            ${empOptions}
          </select>
        </div>
        <div style="display:flex;gap:8px;">
          <button id="btnPerfPrint" class="btn btn-outline">Print Report</button>
          <button id="btnPerfCsv" class="btn btn-primary">Download Performance CSV</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Enquiries Handled</div>
          <div class="kpi-value">${totals.enquiries}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Clients Contacted</div>
          <div class="kpi-value">${totals.contacted}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Visits Completed</div>
          <div class="kpi-value">${totals.visits}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Follow-ups Done</div>
          <div class="kpi-value">${totals.followUps}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Deals Booked / Closed</div>
          <div class="kpi-value">${totals.closed}</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="panel">
          <div class="panel-header"><h3>Visits Completed by Employee</h3></div>
          <div class="panel-body">
            <div class="bar-chart">
              ${report.map(r => `
                <div class="bar-row">
                  <div>${renderEmpBadge(r.employee.id)}</div>
                  <div class="bar-track"><div class="bar-fill emerald" style="width:${Math.round((r.metrics.visitsCompleted / maxVisits) * 100)}%"></div></div>
                  <div class="bar-val">${r.metrics.visitsCompleted} visits</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Follow-ups Done by Employee</h3></div>
          <div class="panel-body">
            <div class="bar-chart">
              ${report.map(r => `
                <div class="bar-row">
                  <div>${renderEmpBadge(r.employee.id)}</div>
                  <div class="bar-track"><div class="bar-fill violet" style="width:${Math.round((r.metrics.followUpsDone / maxFollowUps) * 100)}%"></div></div>
                  <div class="bar-val">${r.metrics.followUpsDone} done</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Employee Performance Scorecard</h3>
          <span class="muted">Generated ${formatDateTime(data.generatedAt)}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Employee</th>
                <th>Enquiries Handled</th>
                <th>Clients Contacted</th>
                <th>Details Shared</th>
                <th>Visits Completed</th>
                <th>Follow-ups Done</th>
                <th>Calls (Connected)</th>
                <th>Working Hours</th>
                <th>Closed / Conv.</th>
                <th class="no-print">Report</th>
              </tr>
            </thead>
            <tbody>
              ${report.map((r, idx) => {
                const m = r.metrics;
                const rankClass = idx < 3 ? `rank-${idx + 1}` : 'rank-other';
                return `
                  <tr>
                    <td><span class="rank-badge ${rankClass}">#${idx + 1}</span></td>
                    <td>
                      <div>${renderEmpBadge(r.employee.id)}</div>
                      <div class="cell-sub">${escapeHtml(r.employee.role)}</div>
                    </td>
                    <td><strong>${m.enquiriesHandled}</strong></td>
                    <td><strong>${m.clientsContacted}</strong></td>
                    <td>${m.detailsSharedCount}</td>
                    <td><span class="badge badge-emerald">${m.visitsCompleted}</span></td>
                    <td><span class="badge badge-violet">${m.followUpsDone}</span></td>
                    <td>${m.callsMade} <span class="cell-sub">(${m.connectedCalls} conn.)</span></td>
                    <td>${formatDurationShort(m.workingSeconds)}</td>
                    <td>
                      <strong>${m.dealsClosed}</strong>
                      <div class="cell-sub">${m.visitConversionRate}% visit rate</div>
                    </td>
                    <td class="no-print">
                      <button class="btn btn-xs btn-outline" data-perf-detail="${r.employee.id}">View Report</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('perfPeriodSelect').addEventListener('change', ev => {
      f.period = ev.target.value;
      renderPerformanceView();
    });
    $('perfEmpSelect').addEventListener('change', ev => {
      f.employeeId = ev.target.value;
      renderPerformanceView();
    });
    $('btnPerfPrint').addEventListener('click', () => window.print());
    $('btnPerfCsv').addEventListener('click', () => {
      const rows = [
        ['Employee', 'Code', 'Role', 'Period', 'Enquiries Handled', 'Clients Contacted', 'Details Shared', 'Visits Completed', 'Follow-ups Done', 'Calls Made', 'Connected Calls', 'Call Duration (sec)', 'Working Hours', 'Deals Closed', 'Visit Conversion %'],
        ...report.map(r => [
          r.employee.name,
          r.employee.empCode,
          r.employee.role,
          f.period,
          r.metrics.enquiriesHandled,
          r.metrics.clientsContacted,
          r.metrics.detailsSharedCount,
          r.metrics.visitsCompleted,
          r.metrics.followUpsDone,
          r.metrics.callsMade,
          r.metrics.connectedCalls,
          r.metrics.totalCallDurationSeconds,
          (r.metrics.workingSeconds / 3600).toFixed(2),
          r.metrics.dealsClosed,
          r.metrics.visitConversionRate
        ])
      ];
      downloadCsv(`employee-performance-${f.period}.csv`, rows);
      showToast('Performance report CSV downloaded.', 'success');
    });

    container.querySelectorAll('[data-perf-detail]').forEach(btn => {
      btn.addEventListener('click', () => {
        const entry = report.find(r => r.employee.id === btn.dataset.perfDetail);
        if (entry) openIndividualPerfModal(entry, f.period);
      });
    });
  }

  function openIndividualPerfModal(entry, period) {
    const { employee: e, metrics: m } = entry;
    openModal(
      `Performance Report — ${e.name}`,
      `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <span class="avatar" style="background:${escapeHtml(e.avatarColor || '#2563eb')};width:42px;height:42px;font-size:15px;">${getInitials(e.name)}</span>
          <div>
            <div class="cell-main" style="font-size:16px;">${escapeHtml(e.name)} (${escapeHtml(e.empCode)})</div>
            <div class="cell-sub">${escapeHtml(e.role)} · ${escapeHtml(e.department || '')}</div>
          </div>
        </div>
        <span class="badge badge-blue">Period: ${escapeHtml(period.toUpperCase())}</span>
      </div>

      <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:14px;">
        <div class="kpi-card"><div class="kpi-label">Enquiries Handled</div><div class="kpi-value">${m.enquiriesHandled}</div></div>
        <div class="kpi-card"><div class="kpi-label">Clients Contacted</div><div class="kpi-value">${m.clientsContacted}</div></div>
        <div class="kpi-card"><div class="kpi-label">Visits Completed</div><div class="kpi-value">${m.visitsCompleted}</div></div>
        <div class="kpi-card"><div class="kpi-label">Follow-ups Done</div><div class="kpi-value">${m.followUpsDone}</div></div>
        <div class="kpi-card">
          <div class="kpi-label">Calls Made</div>
          <div class="kpi-value">${m.callsMade}</div>
          <div class="kpi-foot">${m.connectedCalls} connected (${formatDurationShort(m.totalCallDurationSeconds)})</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Working Hours</div>
          <div class="kpi-value" style="font-size:20px;">${formatDurationShort(m.workingSeconds)}</div>
          <div class="kpi-foot">${m.attendanceDays} day(s) logged</div>
        </div>
      </div>

      <div class="panel" style="margin-bottom:14px;">
        <div class="panel-body">
          <strong>Current Active Pipeline Ownership</strong>
          <div class="cell-sub" style="margin-top:6px;">
            Enquiry Clients: <strong>${m.currentEnquiries}</strong> ·
            Details Shared: <strong>${m.currentDetailsShared}</strong> ·
            Visited Clients: <strong>${m.currentVisited}</strong> ·
            Deals Booked/Closed: <strong>${m.dealsClosed}</strong>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-outline" onclick="window.print()">Print Report</button>
        <button type="button" id="closeIndPerfBtn" class="btn btn-primary">Close</button>
      </div>
      `
    );
    $('closeIndPerfBtn').addEventListener('click', closeModal);
  }

  // ---------- MODALS: Client Add/Edit, Follow-Up, Move Section, Log Call ----------
  function openClientModal({ section = 'enquiry', client = null } = {}) {
    const isEdit = Boolean(client);
    const activeSection = client ? client.section : section;
    const empOptions = state.employees
      .map(e => `<option value="${e.id}" ${(client?.assignedTo || state.user.id) === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`)
      .join('');

    openModal(
      isEdit ? `Edit Client — ${client.name}` : `Add Client (${activeSection.replace('_', ' ').toUpperCase()})`,
      `
      <form id="clientModalForm" class="stack-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label>Client Name *</label>
            <input name="name" required value="${escapeHtml(client?.name || '')}" placeholder="Full name" />
          </div>
          <div class="form-group">
            <label>Phone *</label>
            <input name="phone" required value="${escapeHtml(client?.phone || '')}" placeholder="+1 (555) ..." />
          </div>
          <div class="form-group">
            <label>Email</label>
            <input name="email" type="email" value="${escapeHtml(client?.email || '')}" placeholder="client@example.com" />
          </div>
          <div class="form-group">
            <label>Assigned Employee</label>
            <select name="assignedTo">${empOptions}</select>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label>Property Requirement</label>
            <input name="propertyType" value="${escapeHtml(client?.enquiry?.propertyType || '3 BHK Apartment')}" placeholder="e.g. 3 BHK Apartment, Villa" />
          </div>
          <div class="form-group">
            <label>Budget</label>
            <input name="budget" value="${escapeHtml(client?.enquiry?.budget || '')}" placeholder="e.g. $450K - $550K" />
          </div>
          <div class="form-group">
            <label>Preferred Location</label>
            <input name="preferredLocation" value="${escapeHtml(client?.enquiry?.preferredLocation || '')}" placeholder="e.g. Downtown Heights" />
          </div>
          <div class="form-group">
            <label>Enquiry Status</label>
            <select name="enquiryStatus">
              ${['New', 'Contacted', 'Qualified', 'Site Visit Scheduled', 'On Hold', 'Lost'].map(s => `<option value="${s}" ${(client?.enquiry?.status || 'New') === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Lead Source</label>
            <select name="source">
              ${['Website', 'Walk-in', 'Referral', 'Property Portal', 'Social Media'].map(s => `<option value="${s}" ${(client?.enquiry?.source || 'Website') === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Next Follow-up Date</label>
            <input name="nextFollowUpDate" type="date" value="${escapeHtml((client?.nextFollowUpDate || '').slice(0, 10))}" />
          </div>
        </div>

        <div class="form-group">
          <label>Requirements / Notes</label>
          <textarea name="requirements" rows="2" placeholder="Specific preferences, sq.ft., timeline...">${escapeHtml(client?.enquiry?.requirements || '')}</textarea>
        </div>

        <div class="form-group">
          <label>Next Follow-up Action Note</label>
          <input name="nextFollowUpNote" value="${escapeHtml(client?.nextFollowUpNote || '')}" placeholder="What to discuss on next follow-up" />
        </div>

        ${activeSection === 'details_shared' ? `
          <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;" />
          <strong>Details Shared Information</strong>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Details / Services Shared</label>
              <input name="sharedItems" value="${escapeHtml(client?.detailsShared?.sharedItems || 'Brochure, Floor Plan, Pricing Sheet')}" />
            </div>
            <div class="form-group">
              <label>Shared Channel</label>
              <select name="sharedChannel">
                ${['WhatsApp', 'Email', 'In-Person', 'Phone Call'].map(ch => `<option value="${ch}" ${(client?.detailsShared?.sharedChannel || 'WhatsApp') === ch ? 'selected' : ''}>${ch}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Client Response</label>
              <select name="clientResponse">
                ${['Positive / Interested', 'Reviewing', 'Requested Revision', 'Callback Requested', 'No Response', 'Not Interested'].map(r => `<option value="${r}" ${(client?.detailsShared?.clientResponse || 'Reviewing') === r ? 'selected' : ''}>${r}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Response Notes</label>
              <input name="responseNotes" value="${escapeHtml(client?.detailsShared?.responseNotes || '')}" />
            </div>
          </div>
        ` : ''}

        ${activeSection === 'visited' ? `
          <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;" />
          <strong>Personal Visit Details</strong>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Property / Site Visited</label>
              <input name="propertyVisited" value="${escapeHtml(client?.visited?.propertyVisited || '')}" placeholder="e.g. Skyline Residences - Tower B" />
            </div>
            <div class="form-group">
              <label>Visit Location</label>
              <input name="visitLocation" value="${escapeHtml(client?.visited?.visitLocation || '')}" />
            </div>
            <div class="form-group">
              <label>Visit Outcome</label>
              <select name="visitOutcome">
                ${['Highly Interested', 'Negotiating', 'Follow-up Required', 'Booked / Closed', 'Not Interested'].map(o => `<option value="${o}" ${(client?.visited?.visitOutcome || 'Follow-up Required') === o ? 'selected' : ''}>${o}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Interest Rating (1-5)</label>
              <select name="rating">
                ${[5, 4, 3, 2, 1].map(n => `<option value="${n}" ${(client?.visited?.rating || 4) === n ? 'selected' : ''}>${n} Star${n > 1 ? 's' : ''}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Visit Notes</label>
            <textarea name="visitNotes" rows="2">${escapeHtml(client?.visited?.visitNotes || '')}</textarea>
          </div>
        ` : ''}

        <div class="modal-footer">
          <button type="button" class="btn btn-outline" id="cancelClientModal">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Client'}</button>
        </div>
      </form>
      `
    );

    $('cancelClientModal').addEventListener('click', closeModal);
    $('clientModalForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const payload = {
        section: activeSection,
        name: fd.get('name'),
        phone: fd.get('phone'),
        email: fd.get('email'),
        assignedTo: fd.get('assignedTo'),
        nextFollowUpDate: fd.get('nextFollowUpDate'),
        nextFollowUpNote: fd.get('nextFollowUpNote'),
        enquiry: {
          status: fd.get('enquiryStatus'),
          propertyType: fd.get('propertyType'),
          budget: fd.get('budget'),
          preferredLocation: fd.get('preferredLocation'),
          requirements: fd.get('requirements'),
          source: fd.get('source')
        }
      };

      if (activeSection === 'details_shared') {
        payload.detailsShared = {
          sharedItems: fd.get('sharedItems'),
          sharedChannel: fd.get('sharedChannel'),
          clientResponse: fd.get('clientResponse'),
          responseNotes: fd.get('responseNotes')
        };
      }
      if (activeSection === 'visited') {
        payload.visited = {
          propertyVisited: fd.get('propertyVisited'),
          visitLocation: fd.get('visitLocation'),
          visitOutcome: fd.get('visitOutcome'),
          rating: Number(fd.get('rating')) || 4,
          visitNotes: fd.get('visitNotes')
        };
      }

      try {
        if (isEdit) {
          await api(`/api/clients/${client.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
          showToast('Client updated successfully.', 'success');
        } else {
          await api('/api/clients', { method: 'POST', body: JSON.stringify(payload) });
          showToast('New client added.', 'success');
        }
        closeModal();
        await refreshSharedData();
        await switchView(state.currentView);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openFollowUpModal(client) {
    const historyHtml = (client.followUps || []).length
      ? client.followUps
          .map(
            fu => `
          <div class="timeline-item">
            <div class="timeline-meta">
              <span style="display:inline-flex;align-items:center;gap:6px;">
                <strong style="color:var(--text);">${escapeHtml(getEmployeeName(fu.doneBy))}</strong>
                <span class="badge ${badgeClassForStatus(fu.outcome)}">${escapeHtml(fu.outcome)}</span>
              </span>
              <span>${formatDateTime(fu.date)}</span>
            </div>
            <div>${escapeHtml(fu.note)}</div>
            ${fu.nextDate ? `<div class="cell-sub">Next scheduled: ${formatDateOnly(fu.nextDate)}</div>` : ''}
          </div>
        `
          )
          .join('')
      : `<div class="muted">No follow-ups logged yet for this client.</div>`;

    openModal(
      `Follow-ups — ${client.name}`,
      `
      <form id="followUpForm" class="stack-form">
        <div class="form-grid-2">
          <div class="form-group">
            <label>Follow-up Outcome</label>
            <select name="outcome">
              <option value="Followed Up">Followed Up</option>
              <option value="Interested">Interested</option>
              <option value="Positive">Positive</option>
              <option value="Callback Requested">Callback Requested</option>
              <option value="Visit Scheduled">Visit Scheduled</option>
              <option value="Negotiating">Negotiating</option>
              <option value="Closed Won">Closed Won</option>
              <option value="No Response">No Response</option>
            </select>
          </div>
          <div class="form-group">
            <label>Next Follow-up Date</label>
            <input name="nextDate" type="date" value="${escapeHtml((client.nextFollowUpDate || '').slice(0, 10))}" />
          </div>
        </div>
        <div class="form-group">
          <label>Follow-up Summary / Notes *</label>
          <textarea name="note" rows="2" required placeholder="Enter discussion details &amp; client feedback..."></textarea>
        </div>
        <div class="form-group">
          <label>Next Follow-up Reminder Note</label>
          <input name="nextFollowUpNote" value="${escapeHtml(client.nextFollowUpNote || '')}" placeholder="Reminder for next contact" />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="submit" class="btn btn-primary">Save Follow-up</button>
        </div>
      </form>

      <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;" />
      <div class="kpi-label" style="margin-bottom:8px;">Follow-up History (${(client.followUps || []).length})</div>
      <div class="timeline">${historyHtml}</div>
      `
    );

    $('followUpForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      try {
        await api(`/api/clients/${client.id}/follow-ups`, {
          method: 'POST',
          body: JSON.stringify({
            outcome: fd.get('outcome'),
            nextDate: fd.get('nextDate'),
            note: fd.get('note'),
            nextFollowUpNote: fd.get('nextFollowUpNote')
          })
        });
        showToast('Follow-up logged.', 'success');
        closeModal();
        await refreshSharedData();
        await switchView(state.currentView);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openMoveClientModal(client, targetSection) {
    const label = targetSection === 'details_shared' ? 'Details Shared Clients' : 'Visited Clients';
    openModal(
      `Move "${client.name}" to ${label}`,
      `
      <form id="moveClientForm" class="stack-form">
        ${targetSection === 'details_shared' ? `
          <div class="form-group">
            <label>Details / Services Shared *</label>
            <input name="sharedItems" required value="Project Brochure, Floor Plans &amp; Price Sheet" />
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Shared Channel</label>
              <select name="sharedChannel">
                <option value="WhatsApp">WhatsApp</option>
                <option value="Email">Email</option>
                <option value="In-Person">In-Person</option>
                <option value="Phone Call">Phone Call</option>
              </select>
            </div>
            <div class="form-group">
              <label>Initial Client Response</label>
              <select name="clientResponse">
                <option value="Reviewing">Reviewing</option>
                <option value="Positive / Interested">Positive / Interested</option>
                <option value="Requested Revision">Requested Revision</option>
                <option value="Callback Requested">Callback Requested</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Response Notes</label>
            <input name="responseNotes" placeholder="Client feedback on shared details" />
          </div>
        ` : `
          <div class="form-grid-2">
            <div class="form-group">
              <label>Property / Site Visited *</label>
              <input name="propertyVisited" required placeholder="e.g. Skyline Residences - Tower B" />
            </div>
            <div class="form-group">
              <label>Location</label>
              <input name="visitLocation" value="${escapeHtml(client.enquiry?.preferredLocation || '')}" />
            </div>
            <div class="form-group">
              <label>Visit Outcome</label>
              <select name="visitOutcome">
                <option value="Highly Interested">Highly Interested</option>
                <option value="Negotiating">Negotiating</option>
                <option value="Follow-up Required">Follow-up Required</option>
                <option value="Booked / Closed">Booked / Closed</option>
                <option value="Not Interested">Not Interested</option>
              </select>
            </div>
            <div class="form-group">
              <label>Interest Rating (1-5)</label>
              <select name="rating">
                <option value="5">5 Stars</option>
                <option value="4" selected>4 Stars</option>
                <option value="3">3 Stars</option>
                <option value="2">2 Stars</option>
                <option value="1">1 Star</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Visit Notes</label>
            <textarea name="visitNotes" rows="2" placeholder="Observations from the personal visit..."></textarea>
          </div>
        `}

        <div class="form-grid-2">
          <div class="form-group">
            <label>Next Follow-up Date</label>
            <input name="nextFollowUpDate" type="date" value="${escapeHtml((client.nextFollowUpDate || '').slice(0, 10))}" />
          </div>
          <div class="form-group">
            <label>Next Follow-up Note</label>
            <input name="nextFollowUpNote" value="${escapeHtml(client.nextFollowUpNote || '')}" />
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-outline" id="cancelMoveBtn">Cancel</button>
          <button type="submit" class="btn btn-emerald">Confirm Move</button>
        </div>
      </form>
      `
    );

    $('cancelMoveBtn').addEventListener('click', closeModal);
    $('moveClientForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const body = {
        targetSection,
        nextFollowUpDate: fd.get('nextFollowUpDate'),
        nextFollowUpNote: fd.get('nextFollowUpNote')
      };

      if (targetSection === 'details_shared') {
        body.detailsShared = {
          sharedItems: fd.get('sharedItems'),
          sharedChannel: fd.get('sharedChannel'),
          clientResponse: fd.get('clientResponse'),
          responseNotes: fd.get('responseNotes')
        };
        body.transitionNote = `Shared details (${fd.get('sharedItems')}) via ${fd.get('sharedChannel')}.`;
      } else {
        body.visited = {
          propertyVisited: fd.get('propertyVisited'),
          visitLocation: fd.get('visitLocation'),
          visitOutcome: fd.get('visitOutcome'),
          rating: Number(fd.get('rating')) || 4,
          visitNotes: fd.get('visitNotes')
        };
        body.transitionNote = `Personal visit completed at ${fd.get('propertyVisited')}.`;
      }

      try {
        await api(`/api/clients/${client.id}/move`, { method: 'POST', body: JSON.stringify(body) });
        showToast(`Client moved to ${label}.`, 'success');
        closeModal();
        await refreshSharedData();
        await switchView(targetSection);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openCallChoiceModal(client) {
    openModal(
      `Call ${client.name}`,
      `
      <div style="margin-bottom:16px;">
        <div class="cell-main" style="font-size:15px;">${escapeHtml(client.name)} · ${escapeHtml(client.phone)}</div>
        <div class="cell-sub">Section: ${escapeHtml(client.section.replace('_', ' '))}</div>
      </div>
      <div class="grid-2">
        <button id="choiceStartLive" class="btn btn-emerald" style="padding:14px;">▶ Start Live Call Timer</button>
        <button id="choiceLogCompleted" class="btn btn-primary" style="padding:14px;">✎ Log Completed Call</button>
      </div>
      `
    );

    $('choiceStartLive').addEventListener('click', () => {
      closeModal();
      startLiveCall({
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone,
        clientSection: client.section,
        direction: 'Outbound'
      });
    });

    $('choiceLogCompleted').addEventListener('click', () => {
      closeModal();
      openLogCallModal({
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone,
        clientSection: client.section
      });
    });
  }

  function openLogCallModal(prefill = {}) {
    const mins = Math.floor((prefill.durationSeconds || 120) / 60);
    const secs = (prefill.durationSeconds || 120) % 60;
    const clientOptions = state.clients
      .map(c => `<option value="${c.id}" ${prefill.clientId === c.id ? 'selected' : ''}>${escapeHtml(c.name)} (${escapeHtml(c.phone)})</option>`)
      .join('');

    openModal(
      'Log Employee Call Activity',
      `
      <form id="logCallForm" class="stack-form">
        <div class="form-group">
          <label>Linked Client (Optional)</label>
          <select id="callModalClientSelect" name="clientId">
            <option value="">-- Manual / New Contact --</option>
            ${clientOptions}
          </select>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label>Contact Name *</label>
            <input id="callModalClientName" name="clientName" required value="${escapeHtml(prefill.clientName || '')}" placeholder="Client name" />
          </div>
          <div class="form-group">
            <label>Phone Number</label>
            <input id="callModalClientPhone" name="clientPhone" value="${escapeHtml(prefill.clientPhone || '')}" placeholder="+1 (555) ..." />
          </div>
          <div class="form-group">
            <label>Direction</label>
            <select name="direction">
              <option value="Outbound" ${(prefill.direction || 'Outbound') === 'Outbound' ? 'selected' : ''}>Outbound</option>
              <option value="Inbound" ${prefill.direction === 'Inbound' ? 'selected' : ''}>Inbound</option>
            </select>
          </div>
          <div class="form-group">
            <label>Call Status / Outcome</label>
            <select name="status">
              <option value="Connected">Connected</option>
              <option value="No Answer">No Answer</option>
              <option value="Busy">Busy</option>
              <option value="Voicemail">Voicemail</option>
              <option value="Callback Requested">Callback Requested</option>
            </select>
          </div>
          <div class="form-group">
            <label>Duration (Minutes)</label>
            <input name="minutes" type="number" min="0" value="${mins}" />
          </div>
          <div class="form-group">
            <label>Duration (Seconds)</label>
            <input name="seconds" type="number" min="0" max="59" value="${secs}" />
          </div>
        </div>

        <div class="form-group">
          <label>Call Notes</label>
          <textarea name="notes" rows="2" placeholder="Summary of call conversation..."></textarea>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-outline" id="cancelCallModal">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Call Record</button>
        </div>
      </form>
      `
    );

    $('callModalClientSelect').addEventListener('change', ev => {
      const cli = state.clients.find(c => c.id === ev.target.value);
      if (cli) {
        $('callModalClientName').value = cli.name;
        $('callModalClientPhone').value = cli.phone;
      }
    });

    $('cancelCallModal').addEventListener('click', closeModal);
    $('logCallForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const durationSeconds = (Number(fd.get('minutes')) || 0) * 60 + (Number(fd.get('seconds')) || 0);
      try {
        await api('/api/calls', {
          method: 'POST',
          body: JSON.stringify({
            clientId: fd.get('clientId') || null,
            clientName: fd.get('clientName'),
            clientPhone: fd.get('clientPhone'),
            clientSection: prefill.clientSection || 'general',
            direction: fd.get('direction'),
            status: fd.get('status'),
            durationSeconds,
            notes: fd.get('notes')
          })
        });
        showToast('Call logged to Call Tracking.', 'success');
        closeModal();
        await switchView(state.currentView);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // ---------- GLOBAL EVENT WIRING ----------
  function bindGlobalEvents() {
    $('loginForm').addEventListener('submit', async ev => {
      ev.preventDefault();
      $('loginError').classList.add('hidden');
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            identifier: $('loginIdentifier').value,
            password: $('loginPassword').value
          })
        });
        state.token = res.token;
        state.user = res.employee;
        state.activeAttendance = res.activeAttendance;
        localStorage.setItem('crm_token', res.token);
        showToast(`Welcome ${res.employee.name}! Shift started.`, 'success');
        await enterApp();
      } catch (err) {
        $('loginError').textContent = err.message;
        $('loginError').classList.remove('hidden');
      }
    });

    $('btnLogout').addEventListener('click', async () => {
      try {
        const res = await api('/api/auth/logout', { method: 'POST' });
        const dur = res.closedAttendance ? formatDurationShort(res.closedAttendance.durationSeconds) : '';
        showToast(`Logged out. Shift recorded${dur ? ` (${dur})` : ''}.`, 'success');
      } catch {
        // ignore if already expired
      } finally {
        handleSessionExpired();
      }
    });

    $('btnToggleClock').addEventListener('click', async () => {
      try {
        if (state.activeAttendance && state.activeAttendance.status === 'Active') {
          const res = await api('/api/attendance/clock-out', { method: 'POST', body: JSON.stringify({}) });
          state.activeAttendance = null;
          showToast(`Clocked out (${formatDurationShort(res.closedAttendance.durationSeconds)}).`, 'success');
        } else {
          const res = await api('/api/attendance/clock-in', { method: 'POST', body: JSON.stringify({}) });
          state.activeAttendance = res.activeAttendance;
          showToast('Clocked in. Shift active.', 'success');
        }
        startShiftTimer();
        if (state.currentView === 'attendance' || state.currentView === 'dashboard') {
          switchView(state.currentView);
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    const closeMobileNav = () => {
      $('sidebar')?.classList.remove('open');
      $('sidebarBackdrop')?.classList.add('hidden');
    };
    const openMobileNav = () => {
      $('sidebar')?.classList.add('open');
      $('sidebarBackdrop')?.classList.remove('hidden');
    };

    $('mobileOpenNav')?.addEventListener('click', openMobileNav);
    $('mobileCloseNav')?.addEventListener('click', closeMobileNav);
    $('sidebarBackdrop')?.addEventListener('click', closeMobileNav);

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        closeMobileNav();
        switchView(btn.dataset.view);
      });
    });

    $('btnQuickCall').addEventListener('click', () => openLogCallModal());
    $('btnQuickAddClient').addEventListener('click', () => {
      const sec = ['enquiry', 'details_shared', 'visited'].includes(state.currentView) ? state.currentView : 'enquiry';
      openClientModal({ section: sec });
    });
    $('btnEndLiveCall').addEventListener('click', finishLiveCallPrompt);

    $('btnResetDemo').addEventListener('click', async () => {
      if (!confirm('Reset all CRM demo data (clients, calls, attendance) back to initial sample records?')) return;
      try {
        await api('/api/demo/reset', { method: 'POST' });
        showToast('Demo data restored. Please log in again.', 'success');
        handleSessionExpired();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('modalCloseBtn').addEventListener('click', closeModal);
    $('modalBackdrop').addEventListener('click', ev => {
      if (ev.target === $('modalBackdrop')) closeModal();
    });

    $('drawerCloseBtn')?.addEventListener('click', closeDrawer);
    $('drawerBackdrop')?.addEventListener('click', ev => {
      if (ev.target === $('drawerBackdrop')) closeDrawer();
    });

    $('togglePasswordBtn')?.addEventListener('click', () => {
      const pw = $('loginPassword');
      if (!pw) return;
      pw.type = pw.type === 'password' ? 'text' : 'password';
    });

    $('btnThemeToggle')?.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    // Global Quick Search
    const globalSearchInput = $('globalSearchInput');
    const globalSearchResults = $('globalSearchResults');
    if (globalSearchInput && globalSearchResults) {
      const renderResults = q => {
        const query = q.trim().toLowerCase();
        if (!query) {
          globalSearchResults.classList.add('hidden');
          return;
        }
        const matches = state.clients
          .filter(c =>
            c.name.toLowerCase().includes(query) ||
            c.phone.toLowerCase().includes(query) ||
            (c.enquiry?.propertyType || '').toLowerCase().includes(query) ||
            (c.enquiry?.preferredLocation || '').toLowerCase().includes(query) ||
            (c.visited?.propertyVisited || '').toLowerCase().includes(query)
          )
          .slice(0, 8);

        if (matches.length === 0) {
          globalSearchResults.innerHTML = `<div class="muted" style="padding:10px;font-size:12.5px;">No matching clients found.</div>`;
        } else {
          globalSearchResults.innerHTML = matches
            .map(
              m => `
              <button type="button" class="global-search-item" data-gs-id="${m.id}">
                <div>
                  <div class="cell-main">${escapeHtml(m.name)}</div>
                  <div class="cell-sub">${escapeHtml(m.phone)} · ${escapeHtml(getEmployeeName(m.assignedTo))}</div>
                </div>
                <span class="badge badge-neutral">${escapeHtml(m.section.replace('_', ' '))}</span>
              </button>
            `
            )
            .join('');
          globalSearchResults.querySelectorAll('[data-gs-id]').forEach(btn => {
            btn.addEventListener('click', () => {
              globalSearchResults.classList.add('hidden');
              globalSearchInput.value = '';
              openClientDrawer(btn.dataset.gsId);
            });
          });
        }
        globalSearchResults.classList.remove('hidden');
      };

      globalSearchInput.addEventListener('input', ev => renderResults(ev.target.value));
      globalSearchInput.addEventListener('focus', ev => {
        if (ev.target.value.trim()) renderResults(ev.target.value);
      });
      document.addEventListener('click', ev => {
        if (!ev.target.closest('.global-search-wrap')) {
          globalSearchResults.classList.add('hidden');
        }
      });
      document.addEventListener('keydown', ev => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
          ev.preventDefault();
          globalSearchInput.focus();
        }
        if (ev.key === 'Escape') {
          closeDrawer();
          closeModal();
          globalSearchResults.classList.add('hidden');
        }
      });
    }
  }

  async function init() {
    applyTheme(localStorage.getItem('crm_theme') || 'light');
    bindGlobalEvents();
    if (!state.token) {
      return showLoginScreen();
    }
    try {
      const me = await api('/api/auth/me');
      state.user = me.employee;
      state.activeAttendance = me.activeAttendance;
      await enterApp();
    } catch {
      handleSessionExpired();
    }
  }

  init();
})();
