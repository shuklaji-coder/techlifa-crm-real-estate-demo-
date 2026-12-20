const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const { createInitialData, hashPassword } = require('../data/seed');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const TOKEN_SECRET = process.env.CRM_TOKEN_SECRET || 'estatepulse_crm_token_secret_2026';

let resolvedDbPath = null;
function getDbPath() {
  if (resolvedDbPath) return resolvedDbPath;
  const isServerless = Boolean(
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.NOW_REGION ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  if (isServerless) {
    resolvedDbPath = path.join(os.tmpdir(), 'estatepulse-crm-data', 'db.json');
    return resolvedDbPath;
  }
  const localDir = path.join(__dirname, '..', 'data');
  try {
    if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    resolvedDbPath = path.join(localDir, 'db.json');
  } catch {
    resolvedDbPath = path.join(os.tmpdir(), 'estatepulse-crm-data', 'db.json');
  }
  return resolvedDbPath;
}

function ensureDb() {
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(dbPath)) {
    const initial = createInitialData();
    fs.writeFileSync(dbPath, JSON.stringify(initial, null, 2), 'utf8');
  }
  return dbPath;
}

function readDb() {
  const dbPath = ensureDb();
  const raw = fs.readFileSync(dbPath, 'utf8');
  return JSON.parse(raw);
}

function writeDb(db) {
  const dbPath = ensureDb();
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');
}

function sanitizeEmployee(emp) {
  const { passwordHash, ...safe } = emp;
  return safe;
}

function generateId(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function getPeriodStart(period) {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === 'today') {
    return start;
  }
  if (period === 'week') {
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1; // Monday start
    start.setDate(start.getDate() - diff);
    return start;
  }
  if (period === 'month') {
    start.setDate(1);
    return start;
  }
  return new Date(0);
}

function inPeriod(isoString, period) {
  if (!period || period === 'all') return true;
  if (!isoString) return false;
  const ts = new Date(isoString).getTime();
  return ts >= getPeriodStart(period).getTime();
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function parseBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return Promise.resolve(req.body ? JSON.parse(req.body) : {});
      } catch {
        return Promise.reject(new Error('Invalid JSON body'));
      }
    }
    if (typeof req.body === 'object' && req.body !== null) {
      return Promise.resolve(req.body);
    }
  }
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function createAuthToken(employeeId) {
  const payload = Buffer.from(
    JSON.stringify({
      sub: employeeId,
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      jti: crypto.randomBytes(8).toString('hex')
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAuthToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded.sub || (decoded.exp && Date.now() > decoded.exp)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function getAuthSession(req, db) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const revoked = db.revokedTokens || [];
  if (revoked.includes(token)) return null;

  const session = (db.sessions || []).find(s => s.token === token);
  if (session) {
    const employee = db.employees.find(e => e.id === session.employeeId);
    return employee ? { session, employee } : null;
  }

  const verified = verifyAuthToken(token);
  if (!verified) return null;
  const employee = db.employees.find(e => e.id === verified.sub);
  if (!employee) return null;
  return { session: { token, employeeId: employee.id }, employee };
}

function getActiveAttendance(db, employeeId) {
  return db.attendance.find(a => a.employeeId === employeeId && a.status === 'Active') || null;
}

function closeAttendanceRecord(record, logoutIso = new Date().toISOString()) {
  if (!record || record.status !== 'Active') return record;
  record.logoutTime = logoutIso;
  const startMs = new Date(record.loginTime).getTime();
  const endMs = new Date(logoutIso).getTime();
  record.durationSeconds = Math.max(0, Math.round((endMs - startMs) / 1000));
  record.status = 'Completed';
  return record;
}

function computeAttendanceDuration(record) {
  if (record.status === 'Completed') {
    return record.durationSeconds || 0;
  }
  const startMs = new Date(record.loginTime).getTime();
  return Math.max(0, Math.round((Date.now() - startMs) / 1000));
}

function computePerformance(db, period = 'all', employeeFilter = '') {
  const employees = employeeFilter
    ? db.employees.filter(e => e.id === employeeFilter)
    : db.employees;

  return employees.map(emp => {
    const empId = emp.id;

    // Enquiries handled: clients assigned to or created by employee that have enquiry context in period
    const enquiriesHandled = db.clients.filter(c => {
      const owner = c.assignedTo === empId || c.createdBy === empId;
      return owner && inPeriod(c.createdAt, period);
    }).length;

    // Active pipeline breakdown currently assigned
    const currentEnquiries = db.clients.filter(c => c.section === 'enquiry' && c.assignedTo === empId).length;
    const currentDetailsShared = db.clients.filter(c => c.section === 'details_shared' && c.assignedTo === empId).length;
    const currentVisited = db.clients.filter(c => c.section === 'visited' && (c.visited?.visitedBy === empId || c.assignedTo === empId)).length;

    // Details shared in period
    const detailsSharedCount = db.clients.filter(c =>
      c.detailsShared &&
      (c.detailsShared.sharedBy === empId || c.assignedTo === empId) &&
      inPeriod(c.detailsShared.sharedDate, period)
    ).length;

    // Visits completed in period
    const visitsCompleted = db.clients.filter(c =>
      c.section === 'visited' &&
      c.visited &&
      (c.visited.visitedBy === empId || c.assignedTo === empId) &&
      inPeriod(c.visited.visitDate, period)
    ).length;

    const dealsClosed = db.clients.filter(c =>
      c.section === 'visited' &&
      c.visited &&
      (c.visited.visitedBy === empId || c.assignedTo === empId) &&
      c.visited.visitOutcome === 'Booked / Closed' &&
      inPeriod(c.visited.visitDate, period)
    ).length;

    // Follow-ups done in period
    let followUpsDone = 0;
    const contactedClientIds = new Set();

    for (const c of db.clients) {
      for (const fu of (c.followUps || [])) {
        if (fu.doneBy === empId && inPeriod(fu.date, period)) {
          followUpsDone += 1;
          contactedClientIds.add(c.id);
        }
      }
    }

    // Calls in period
    const empCalls = db.calls.filter(call => call.employeeId === empId && inPeriod(call.timestamp, period));
    const callsMade = empCalls.length;
    const connectedCalls = empCalls.filter(call => call.status === 'Connected').length;
    const totalCallDurationSeconds = empCalls.reduce((sum, call) => sum + (call.durationSeconds || 0), 0);

    for (const call of empCalls) {
      if (call.clientId) {
        contactedClientIds.add(call.clientId);
      } else if (call.clientPhone) {
        contactedClientIds.add(`phone:${call.clientPhone}`);
      }
    }

    const clientsContacted = contactedClientIds.size;

    // Attendance / Working hours in period
    const empAttendance = db.attendance.filter(a => a.employeeId === empId && inPeriod(a.loginTime, period));
    const workingSeconds = empAttendance.reduce((sum, a) => sum + computeAttendanceDuration(a), 0);
    const activeAttendance = empAttendance.find(a => a.status === 'Active') || null;
    const uniqueDays = new Set(empAttendance.map(a => a.date)).size;

    const visitConversionRate = enquiriesHandled > 0
      ? Math.round((visitsCompleted / enquiriesHandled) * 100)
      : (visitsCompleted > 0 ? 100 : 0);

    // Weighted activity score for leaderboard sorting
    const score =
      (dealsClosed * 30) +
      (visitsCompleted * 15) +
      (detailsSharedCount * 8) +
      (followUpsDone * 5) +
      (connectedCalls * 3) +
      (enquiriesHandled * 4);

    return {
      employee: sanitizeEmployee(emp),
      metrics: {
        enquiriesHandled,
        clientsContacted,
        detailsSharedCount,
        visitsCompleted,
        followUpsDone,
        callsMade,
        connectedCalls,
        totalCallDurationSeconds,
        workingSeconds,
        attendanceDays: uniqueDays,
        dealsClosed,
        visitConversionRate,
        currentEnquiries,
        currentDetailsShared,
        currentVisited,
        score,
        isOnline: Boolean(activeAttendance)
      }
    };
  }).sort((a, b) => b.metrics.score - a.metrics.score);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, pathname) {
  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, relPath);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        const fallback = path.join(PUBLIC_DIR, 'index.html');
        fs.readFile(fallback, (fbErr, fbContent) => {
          if (fbErr) {
            res.writeHead(404);
            return res.end('Not Found');
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(fbContent);
        });
        return;
      }
      res.writeHead(500);
      return res.end('Server error');
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method.toUpperCase();
  const db = readDb();

  // Public auth endpoints
  if (pathname === '/api/auth/demo-employees' && method === 'GET') {
    return sendJson(res, 200, {
      employees: db.employees.map(sanitizeEmployee)
    });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await parseBody(req);
    const identifier = String(body.identifier || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!identifier || !password) {
      return sendJson(res, 400, { error: 'Employee email/code and password are required.' });
    }

    const emp = db.employees.find(
      e => e.email.toLowerCase() === identifier || e.empCode.toLowerCase() === identifier
    );

    if (!emp || emp.passwordHash !== hashPassword(password)) {
      return sendJson(res, 401, { error: 'Invalid credentials. Check email/employee ID or password.' });
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);

    // Ensure any stale active attendance for this employee is closed or reuse if desired;
    // creating a dedicated shift record on login makes login/logout hours crystal clear.
    let activeAttendance = getActiveAttendance(db, emp.id);
    if (!activeAttendance) {
      activeAttendance = {
        id: generateId('att'),
        employeeId: emp.id,
        date: todayStr,
        loginTime: nowIso,
        logoutTime: null,
        durationSeconds: 0,
        status: 'Active',
        notes: 'Logged in via CRM'
      };
      db.attendance.unshift(activeAttendance);
    }

    const token = createAuthToken(emp.id);
    db.sessions = db.sessions || [];
    db.sessions.push({
      token,
      employeeId: emp.id,
      attendanceId: activeAttendance.id,
      createdAt: nowIso
    });
    writeDb(db);

    return sendJson(res, 200, {
      token,
      employee: sanitizeEmployee(emp),
      activeAttendance
    });
  }

  if (pathname === '/api/demo/reset' && method === 'POST') {
    const fresh = createInitialData();
    writeDb(fresh);
    return sendJson(res, 200, { ok: true, message: 'Demo database reset to initial state.' });
  }

  // Protected routes below
  const auth = getAuthSession(req, db);
  if (!auth) {
    return sendJson(res, 401, { error: 'Unauthorized. Please log in.' });
  }

  const currentEmp = auth.employee;

  if (pathname === '/api/auth/me' && method === 'GET') {
    const activeAttendance = getActiveAttendance(db, currentEmp.id);
    return sendJson(res, 200, {
      employee: sanitizeEmployee(currentEmp),
      activeAttendance
    });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const nowIso = new Date().toISOString();
    const activeAttendance = getActiveAttendance(db, currentEmp.id);
    if (activeAttendance) {
      closeAttendanceRecord(activeAttendance, nowIso);
    }
    db.sessions = (db.sessions || []).filter(s => s.token !== auth.session.token);
    db.revokedTokens = db.revokedTokens || [];
    db.revokedTokens.push(auth.session.token);
    if (db.revokedTokens.length > 200) db.revokedTokens = db.revokedTokens.slice(-200);
    writeDb(db);
    return sendJson(res, 200, {
      ok: true,
      loggedOutAt: nowIso,
      closedAttendance: activeAttendance || null
    });
  }

  // Employees
  if (pathname === '/api/employees' && method === 'GET') {
    return sendJson(res, 200, {
      employees: db.employees.map(emp => ({
        ...sanitizeEmployee(emp),
        isOnline: Boolean(getActiveAttendance(db, emp.id))
      }))
    });
  }

  // Dashboard summary
  if (pathname === '/api/dashboard' && method === 'GET') {
    const todayStr = new Date().toISOString().slice(0, 10);
    const enquiryCount = db.clients.filter(c => c.section === 'enquiry').length;
    const detailsSharedCount = db.clients.filter(c => c.section === 'details_shared').length;
    const visitedCount = db.clients.filter(c => c.section === 'visited').length;
    const closedCount = db.clients.filter(c => c.section === 'visited' && c.visited?.visitOutcome === 'Booked / Closed').length;

    const todayCalls = db.calls.filter(c => c.timestamp.slice(0, 10) === todayStr);
    const dueFollowUps = db.clients
      .filter(c => c.nextFollowUpDate && c.nextFollowUpDate <= todayStr && c.visited?.visitOutcome !== 'Booked / Closed' && c.enquiry?.status !== 'Lost')
      .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

    const upcomingFollowUps = db.clients
      .filter(c => c.nextFollowUpDate && c.nextFollowUpDate > todayStr)
      .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''))
      .slice(0, 6);

    const activeEmployees = db.employees
      .filter(e => Boolean(getActiveAttendance(db, e.id)))
      .map(sanitizeEmployee);

    return sendJson(res, 200, {
      counts: {
        enquiryCount,
        detailsSharedCount,
        visitedCount,
        closedCount,
        totalClients: db.clients.length,
        todayCallsCount: todayCalls.length,
        todayConnectedCalls: todayCalls.filter(c => c.status === 'Connected').length,
        dueFollowUpsCount: dueFollowUps.length,
        onlineEmployeesCount: activeEmployees.length
      },
      dueFollowUps,
      upcomingFollowUps,
      recentCalls: db.calls.slice(0, 5),
      activeEmployees
    });
  }

  // Clients list & creation
  if (pathname === '/api/clients' && method === 'GET') {
    const section = urlObj.searchParams.get('section') || '';
    const assignedTo = urlObj.searchParams.get('assignedTo') || '';
    const search = (urlObj.searchParams.get('search') || '').trim().toLowerCase();

    let list = db.clients.slice();
    if (section) list = list.filter(c => c.section === section);
    if (assignedTo) list = list.filter(c => c.assignedTo === assignedTo);
    if (search) {
      list = list.filter(c =>
        c.name.toLowerCase().includes(search) ||
        c.phone.toLowerCase().includes(search) ||
        (c.email || '').toLowerCase().includes(search) ||
        (c.enquiry?.propertyType || '').toLowerCase().includes(search) ||
        (c.enquiry?.preferredLocation || '').toLowerCase().includes(search) ||
        (c.visited?.propertyVisited || '').toLowerCase().includes(search)
      );
    }

    list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    return sendJson(res, 200, { clients: list });
  }

  if (pathname === '/api/clients' && method === 'POST') {
    const body = await parseBody(req);
    const section = ['enquiry', 'details_shared', 'visited'].includes(body.section) ? body.section : 'enquiry';
    if (!body.name || !body.phone) {
      return sendJson(res, 400, { error: 'Client name and phone are required.' });
    }

    const nowIso = new Date().toISOString();
    const assignedTo = body.assignedTo || currentEmp.id;

    const newClient = {
      id: generateId('cli'),
      section,
      name: String(body.name).trim(),
      phone: String(body.phone).trim(),
      email: String(body.email || '').trim(),
      assignedTo,
      createdBy: currentEmp.id,
      createdAt: nowIso,
      updatedAt: nowIso,
      nextFollowUpDate: body.nextFollowUpDate || '',
      nextFollowUpNote: String(body.nextFollowUpNote || '').trim(),
      enquiry: {
        status: body.enquiry?.status || 'New',
        propertyType: body.enquiry?.propertyType || '3 BHK Apartment',
        budget: body.enquiry?.budget || '',
        preferredLocation: body.enquiry?.preferredLocation || '',
        requirements: body.enquiry?.requirements || '',
        source: body.enquiry?.source || 'Website'
      },
      followUps: []
    };

    if (section === 'details_shared') {
      newClient.detailsShared = {
        sharedItems: body.detailsShared?.sharedItems || 'Project Brochure & Pricing Sheet',
        sharedChannel: body.detailsShared?.sharedChannel || 'WhatsApp',
        sharedDate: body.detailsShared?.sharedDate || nowIso,
        sharedBy: body.detailsShared?.sharedBy || currentEmp.id,
        clientResponse: body.detailsShared?.clientResponse || 'Reviewing',
        responseNotes: body.detailsShared?.responseNotes || ''
      };
    }

    if (section === 'visited') {
      newClient.visited = {
        visitDate: body.visited?.visitDate || nowIso,
        propertyVisited: body.visited?.propertyVisited || 'Model Residence',
        visitLocation: body.visited?.visitLocation || newClient.enquiry.preferredLocation || '',
        visitedBy: body.visited?.visitedBy || currentEmp.id,
        visitOutcome: body.visited?.visitOutcome || 'Follow-up Required',
        visitNotes: body.visited?.visitNotes || '',
        rating: Number(body.visited?.rating) || 4
      };
    }

    db.clients.unshift(newClient);
    writeDb(db);
    return sendJson(res, 201, { client: newClient });
  }

  // Client update / follow-up / move / delete
  const clientMatch = pathname.match(/^\/api\/clients\/([^/]+)(?:\/(follow-ups|move))?$/);
  if (clientMatch) {
    const clientId = clientMatch[1];
    const subAction = clientMatch[2] || '';
    const clientIndex = db.clients.findIndex(c => c.id === clientId);
    if (clientIndex === -1) {
      return sendJson(res, 404, { error: 'Client not found.' });
    }
    const client = db.clients[clientIndex];

    if (!subAction && method === 'PATCH') {
      const body = await parseBody(req);
      const nowIso = new Date().toISOString();

      if (body.name !== undefined) client.name = String(body.name).trim();
      if (body.phone !== undefined) client.phone = String(body.phone).trim();
      if (body.email !== undefined) client.email = String(body.email).trim();
      if (body.assignedTo !== undefined) client.assignedTo = body.assignedTo;
      if (body.nextFollowUpDate !== undefined) client.nextFollowUpDate = body.nextFollowUpDate;
      if (body.nextFollowUpNote !== undefined) client.nextFollowUpNote = String(body.nextFollowUpNote).trim();
      if (body.enquiry) {
        client.enquiry = { ...(client.enquiry || {}), ...body.enquiry };
      }
      if (body.detailsShared) {
        client.detailsShared = {
          ...(client.detailsShared || {}),
          ...body.detailsShared,
          sharedBy: body.detailsShared.sharedBy || client.detailsShared?.sharedBy || currentEmp.id,
          sharedDate: body.detailsShared.sharedDate || client.detailsShared?.sharedDate || nowIso
        };
      }
      if (body.visited) {
        client.visited = {
          ...(client.visited || {}),
          ...body.visited,
          visitedBy: body.visited.visitedBy || client.visited?.visitedBy || currentEmp.id,
          visitDate: body.visited.visitDate || client.visited?.visitDate || nowIso
        };
      }
      client.updatedAt = nowIso;
      writeDb(db);
      return sendJson(res, 200, { client });
    }

    if (!subAction && method === 'DELETE') {
      db.clients.splice(clientIndex, 1);
      writeDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (subAction === 'follow-ups' && method === 'POST') {
      const body = await parseBody(req);
      if (!body.note) {
        return sendJson(res, 400, { error: 'Follow-up note is required.' });
      }
      const nowIso = new Date().toISOString();
      const followUp = {
        id: generateId('fu'),
        date: nowIso,
        note: String(body.note).trim(),
        outcome: body.outcome || 'Followed Up',
        doneBy: currentEmp.id,
        nextDate: body.nextDate || ''
      };
      client.followUps = client.followUps || [];
      client.followUps.unshift(followUp);
      if (body.nextDate !== undefined) client.nextFollowUpDate = body.nextDate;
      if (body.nextFollowUpNote !== undefined) client.nextFollowUpNote = String(body.nextFollowUpNote).trim();
      client.updatedAt = nowIso;
      writeDb(db);
      return sendJson(res, 201, { client, followUp });
    }

    if (subAction === 'move' && method === 'POST') {
      const body = await parseBody(req);
      const targetSection = body.targetSection;
      if (!['enquiry', 'details_shared', 'visited'].includes(targetSection)) {
        return sendJson(res, 400, { error: 'Invalid target section.' });
      }
      const nowIso = new Date().toISOString();
      client.section = targetSection;
      if (body.nextFollowUpDate !== undefined) client.nextFollowUpDate = body.nextFollowUpDate;
      if (body.nextFollowUpNote !== undefined) client.nextFollowUpNote = String(body.nextFollowUpNote).trim();

      if (targetSection === 'details_shared') {
        client.detailsShared = {
          ...(client.detailsShared || {}),
          ...(body.detailsShared || {}),
          sharedDate: body.detailsShared?.sharedDate || nowIso,
          sharedBy: body.detailsShared?.sharedBy || currentEmp.id
        };
      } else if (targetSection === 'visited') {
        client.visited = {
          ...(client.visited || {}),
          ...(body.visited || {}),
          visitDate: body.visited?.visitDate || nowIso,
          visitedBy: body.visited?.visitedBy || currentEmp.id,
          rating: Number(body.visited?.rating) || 4
        };
      }

      client.followUps = client.followUps || [];
      client.followUps.unshift({
        id: generateId('fu'),
        date: nowIso,
        note: body.transitionNote || `Moved client to ${targetSection.replace('_', ' ')} section.`,
        outcome: targetSection === 'visited' ? 'Site Visit Completed' : 'Details Shared',
        doneBy: currentEmp.id,
        nextDate: client.nextFollowUpDate || ''
      });
      client.updatedAt = nowIso;
      writeDb(db);
      return sendJson(res, 200, { client });
    }
  }

  // Calls endpoints
  if (pathname === '/api/calls' && method === 'GET') {
    const employeeId = urlObj.searchParams.get('employeeId') || '';
    const period = urlObj.searchParams.get('period') || 'all';
    const section = urlObj.searchParams.get('section') || '';
    const status = urlObj.searchParams.get('status') || '';

    let calls = db.calls.slice();
    if (employeeId) calls = calls.filter(c => c.employeeId === employeeId);
    if (period && period !== 'all') calls = calls.filter(c => inPeriod(c.timestamp, period));
    if (section) calls = calls.filter(c => c.clientSection === section);
    if (status) calls = calls.filter(c => c.status === status);

    calls.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return sendJson(res, 200, { calls });
  }

  if (pathname === '/api/calls' && method === 'POST') {
    const body = await parseBody(req);
    if (!body.clientName && !body.clientId) {
      return sendJson(res, 400, { error: 'Client name or client selection is required.' });
    }
    const nowIso = new Date().toISOString();
    const linkedClient = body.clientId ? db.clients.find(c => c.id === body.clientId) : null;

    const newCall = {
      id: generateId('call'),
      clientId: linkedClient ? linkedClient.id : null,
      clientName: linkedClient ? linkedClient.name : String(body.clientName).trim(),
      clientPhone: linkedClient ? linkedClient.phone : String(body.clientPhone || '').trim(),
      clientSection: linkedClient ? linkedClient.section : (body.clientSection || 'general'),
      employeeId: body.employeeId || currentEmp.id,
      direction: body.direction || 'Outbound',
      status: body.status || 'Connected',
      durationSeconds: Math.max(0, Number(body.durationSeconds) || 0),
      timestamp: body.timestamp || nowIso,
      notes: String(body.notes || '').trim()
    };

    db.calls.unshift(newCall);
    if (linkedClient) {
      linkedClient.updatedAt = nowIso;
    }
    writeDb(db);
    return sendJson(res, 201, { call: newCall });
  }

  if (pathname === '/api/calls/reports' && method === 'GET') {
    const mode = urlObj.searchParams.get('mode') || 'daily'; // daily | weekly
    const employeeFilter = urlObj.searchParams.get('employeeId') || '';

    const period = mode === 'weekly' ? 'week' : 'today';
    const filteredCalls = db.calls.filter(c =>
      inPeriod(c.timestamp, period) &&
      (!employeeFilter || c.employeeId === employeeFilter)
    );

    const employees = employeeFilter
      ? db.employees.filter(e => e.id === employeeFilter)
      : db.employees;

    const byEmployee = employees.map(emp => {
      const empCalls = filteredCalls.filter(c => c.employeeId === emp.id);
      const connected = empCalls.filter(c => c.status === 'Connected');
      const totalDuration = empCalls.reduce((s, c) => s + (c.durationSeconds || 0), 0);
      return {
        employee: sanitizeEmployee(emp),
        totalCalls: empCalls.length,
        connectedCalls: connected.length,
        missedOrUnanswered: empCalls.length - connected.length,
        totalDurationSeconds: totalDuration,
        avgDurationSeconds: empCalls.length ? Math.round(totalDuration / empCalls.length) : 0
      };
    });

    // Daily trend for past 7 days
    const dailySeries = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const dayCalls = db.calls.filter(c =>
        c.timestamp.slice(0, 10) === dateStr &&
        (!employeeFilter || c.employeeId === employeeFilter)
      );
      dailySeries.push({
        date: dateStr,
        label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
        totalCalls: dayCalls.length,
        connectedCalls: dayCalls.filter(c => c.status === 'Connected').length,
        totalDurationSeconds: dayCalls.reduce((s, c) => s + (c.durationSeconds || 0), 0)
      });
    }

    return sendJson(res, 200, {
      mode,
      summary: {
        totalCalls: filteredCalls.length,
        connectedCalls: filteredCalls.filter(c => c.status === 'Connected').length,
        totalDurationSeconds: filteredCalls.reduce((s, c) => s + (c.durationSeconds || 0), 0),
        avgDurationSeconds: filteredCalls.length
          ? Math.round(filteredCalls.reduce((s, c) => s + (c.durationSeconds || 0), 0) / filteredCalls.length)
          : 0
      },
      byEmployee,
      dailySeries
    });
  }

  // Attendance endpoints
  if (pathname === '/api/attendance' && method === 'GET') {
    const employeeFilter = urlObj.searchParams.get('employeeId') || '';
    const period = urlObj.searchParams.get('period') || 'all';

    const logs = db.attendance
      .filter(a => (!employeeFilter || a.employeeId === employeeFilter) && inPeriod(a.loginTime, period))
      .map(a => ({
        ...a,
        liveDurationSeconds: computeAttendanceDuration(a)
      }))
      .sort((a, b) => new Date(b.loginTime) - new Date(a.loginTime));

    const todayStr = new Date().toISOString().slice(0, 10);
    const employeeSummary = db.employees.map(emp => {
      const empLogs = db.attendance.filter(a => a.employeeId === emp.id);
      const todayLogs = empLogs.filter(a => a.date === todayStr);
      const weekLogs = empLogs.filter(a => inPeriod(a.loginTime, 'week'));
      const active = empLogs.find(a => a.status === 'Active') || null;
      return {
        employee: sanitizeEmployee(emp),
        isOnline: Boolean(active),
        activeAttendance: active ? { ...active, liveDurationSeconds: computeAttendanceDuration(active) } : null,
        todaySeconds: todayLogs.reduce((s, a) => s + computeAttendanceDuration(a), 0),
        weekSeconds: weekLogs.reduce((s, a) => s + computeAttendanceDuration(a), 0),
        totalSessions: empLogs.length
      };
    });

    return sendJson(res, 200, { logs, employeeSummary });
  }

  if (pathname === '/api/attendance/clock-in' && method === 'POST') {
    const body = await parseBody(req);
    const existing = getActiveAttendance(db, currentEmp.id);
    if (existing) {
      return sendJson(res, 200, { activeAttendance: existing, message: 'Already clocked in.' });
    }
    const nowIso = new Date().toISOString();
    const rec = {
      id: generateId('att'),
      employeeId: currentEmp.id,
      date: nowIso.slice(0, 10),
      loginTime: nowIso,
      logoutTime: null,
      durationSeconds: 0,
      status: 'Active',
      notes: String(body.notes || 'Clocked in manually').trim()
    };
    db.attendance.unshift(rec);
    writeDb(db);
    return sendJson(res, 201, { activeAttendance: rec });
  }

  if (pathname === '/api/attendance/clock-out' && method === 'POST') {
    const body = await parseBody(req);
    const existing = getActiveAttendance(db, currentEmp.id);
    if (!existing) {
      return sendJson(res, 400, { error: 'No active shift found to clock out.' });
    }
    if (body.notes) {
      existing.notes = String(body.notes).trim();
    }
    closeAttendanceRecord(existing, new Date().toISOString());
    writeDb(db);
    return sendJson(res, 200, { closedAttendance: existing });
  }

  // Performance endpoints
  if (pathname === '/api/performance' && method === 'GET') {
    const period = urlObj.searchParams.get('period') || 'all';
    const employeeId = urlObj.searchParams.get('employeeId') || '';
    const report = computePerformance(db, period, employeeId);
    return sendJson(res, 200, {
      period,
      generatedAt: new Date().toISOString(),
      report
    });
  }

  return sendJson(res, 404, { error: 'API endpoint not found.' });
}

const requestListener = async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj.pathname);
    }
  } catch (err) {
    console.error('Request error:', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
};

const server = http.createServer(requestListener);

if (require.main === module) {
  ensureDb();
  server.listen(PORT, () => {
    console.log(`Real Estate CRM Demo running at http://localhost:${PORT}`);
  });
}

module.exports = { server, requestListener };
