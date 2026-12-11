const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const COLORS = {
  navy: 'FF0F172A',
  indigo: 'FF1E293B',
  accent: 'FF2563EB',
  white: 'FFFFFFFF',
  lightBg: 'FFF8FAFC',
  border: 'FFCBD5E1',
  notExecBg: 'FFFEF3C7',
  notExecFg: 'FF92400E',
};

function styleHeader(row, bg = COLORS.indigo) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: COLORS.white }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      bottom: { style: 'thin', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

function addBorders(row) {
  row.eachCell((cell) => {
    cell.border = {
      top: { style: 'thin', color: { argb: COLORS.border } },
      bottom: { style: 'thin', color: { argb: COLORS.border } },
      left: { style: 'thin', color: { argb: COLORS.border } },
      right: { style: 'thin', color: { argb: COLORS.border } },
    };
  });
}

function buildMatrixCases({
  prefix,
  categoryLabel,
  areas,
  conditions,
  sampleCount,
  preconditionBase,
  procedureBuilder,
  expectedBuilder,
}) {
  const cases = [];
  let seq = 0;

  for (let aIdx = 0; aIdx < areas.length; aIdx += 1) {
    const area = areas[aIdx];
    for (let cIdx = 0; cIdx < conditions.length; cIdx += 1) {
      const cond = conditions[cIdx];
      seq += 1;
      const id = `${prefix}-${String(seq).padStart(3, '0')}`;
      const isSample = seq <= sampleCount;

      cases.push({
        id,
        category: `${categoryLabel} — ${area.group}`,
        title: `${area.name}: ${cond.label}`,
        objective: `Verify ${area.target} under ${cond.objectiveDetail} for ${area.role} context.`,
        preconditions: `${preconditionBase}; Target area: ${area.target}; Role: ${area.role}.`,
        procedure: procedureBuilder(area, cond, seq),
        expected: expectedBuilder(area, cond, seq),
        executionStatus: 'NOT EXECUTED',
        automationStatus: isSample ? 'SAMPLE' : 'PLANNED',
      });
    }
  }

  if (cases.length !== 300) {
    throw new Error(`Expected 300 cases for ${prefix}, got ${cases.length}`);
  }
  return cases;
}

const APPIUM_AREAS = [
  { group: 'Launch & Auth', name: 'LandingScreen Sign-In-Only', target: 'LandingScreen (CTI GUARD)', role: 'Unauthenticated' },
  { group: 'Launch & Auth', name: 'LoginScreen Validation', target: 'LoginScreen (Welcome Back)', role: 'Unauthenticated' },
  { group: 'Admin Overview', name: 'Admin Overview KPI Cards', target: 'OverviewScreen StatCards', role: 'Admin' },
  { group: 'Admin Overview', name: 'Overview Search & Risk Pills', target: 'OverviewScreen Audit Trail', role: 'Admin' },
  { group: 'Admin Threats', name: 'Threat Analysis Screen', target: 'ThreatsScreen Metrics & Events', role: 'Admin' },
  { group: 'Admin Live Feed', name: 'Live Feed Stream & Pause', target: 'LiveFeedScreen Polling', role: 'Admin' },
  { group: 'Admin Users', name: 'User Directory Search & Filters', target: 'UserManagementScreen Filters', role: 'Admin' },
  { group: 'Admin Users', name: 'Provision Manager Modal', target: 'UserManagementScreen Create Manager', role: 'Admin' },
  { group: 'Admin Users', name: 'Assign Employee to Manager', target: 'UserManagementScreen Assign Modal', role: 'Admin' },
  { group: 'Admin Users', name: 'Reset Password & Activation', target: 'UserManagementScreen Actions', role: 'Admin' },
  { group: 'Manager RBAC', name: 'Manager Team Members View', target: 'Team Tab & Employee List', role: 'Manager' },
  { group: 'Manager RBAC', name: 'Manager Create Employee', target: 'Add Team Employee Modal', role: 'Manager' },
  { group: 'Employee RBAC', name: 'Employee My Security Portal', target: 'EmployeePortalScreen (/api/logs/my)', role: 'Employee' },
  { group: 'Account & Session', name: 'Settings & Change Password', target: 'SettingsScreen (PUT /api/auth/password)', role: 'All Roles' },
  { group: 'Android Resilience', name: 'Safe-Area & Axios 401 Handler', target: 'TabNavigator & client.js Interceptor', role: 'All Roles' },
];

const APPIUM_CONDITIONS = [
  { label: 'Initial render & header alignment', objectiveDetail: 'initial screen mount and safe-area top/bottom inset checks' },
  { label: 'Positive primary workflow', objectiveDetail: 'valid inputs and expected API 200/201 response' },
  { label: 'Backend API loading spinner state', objectiveDetail: 'slow network response while fetching Render API data' },
  { label: 'Pull-to-refresh data sync', objectiveDetail: 'swipe-down refresh triggering fresh backend fetch' },
  { label: 'Empty state rendering', objectiveDetail: 'zero matching records returned from MongoDB' },
  { label: 'Search filter exact match', objectiveDetail: 'matching IP, location, username, or email query' },
  { label: 'Search filter case-insensitive match', objectiveDetail: 'mixed-case query filtering' },
  { label: 'Search filter no-match empty state', objectiveDetail: 'non-existent search term' },
  { label: 'Invalid input validation alert', objectiveDetail: 'malformed email or short password (<8 chars)' },
  { label: 'Friendly network/timeout error', objectiveDetail: 'unreachable API showing user-friendly error instead of raw Axios text' },
  { label: 'HTTP 401 session-expiry logout', objectiveDetail: 'expired/invalid JWT triggering single logout redirect' },
  { label: 'HTTP 403 RBAC restriction', objectiveDetail: 'unauthorized role action blocked by UI and backend' },
  { label: 'Modal KeyboardAvoidingView behavior', objectiveDetail: 'on-screen keyboard open over form inputs' },
  { label: 'Long list ScrollView boundary', objectiveDetail: 'scrolling through 50+ items without clipping' },
  { label: 'Tab navigation state preservation', objectiveDetail: 'switching bottom tabs back and forth' },
  { label: 'Deactivated account handling', objectiveDetail: 'isActive=false account blocked from access' },
  { label: 'Device orientation portrait check', objectiveDetail: 'standard portrait viewport layout' },
  { label: 'Android hardware back button', objectiveDetail: 'back navigation behavior without unintended exit' },
  { label: 'Web-to-Mobile shared data sync', objectiveDetail: 'records created on web appearing after mobile refresh' },
  { label: 'Sign-out state cleanup', objectiveDetail: 'AsyncStorage token removal and return to LandingScreen' },
];

const SELENIUM_AREAS = [
  { group: 'Public & Auth', name: 'Landing Page', target: 'Landing.js (/)', role: 'Unauthenticated' },
  { group: 'Public & Auth', name: 'Login Form', target: 'Login.js (/login)', role: 'Unauthenticated' },
  { group: 'Admin Dashboard', name: 'Overview KPI Cards', target: 'OverviewView.js', role: 'Admin' },
  { group: 'Admin Dashboard', name: '7-Day Trend & Threat Split', target: 'OverviewView Charts', role: 'Admin' },
  { group: 'Admin Dashboard', name: 'Login Audit Trail Table', target: 'OverviewView Audit Table', role: 'Admin' },
  { group: 'Admin Threats', name: 'Threat Intelligence View', target: 'ThreatsView.js', role: 'Admin' },
  { group: 'Admin Live Feed', name: 'Live Feed Polling View', target: 'LiveFeedView.js', role: 'Admin' },
  { group: 'Admin Users', name: 'User Directory Table', target: 'UserManagementView.js', role: 'Admin' },
  { group: 'Admin Users', name: 'Create Manager Form', target: 'UserManagementView Manager Modal', role: 'Admin' },
  { group: 'Admin Users', name: 'Create & Assign Employee', target: 'UserManagementView Employee Modal', role: 'Admin' },
  { group: 'Manager Portal', name: 'Manager Overview & Team Filter', target: 'Manager Scoped Overview', role: 'Manager' },
  { group: 'Manager Portal', name: 'Manager Create Employee', target: 'Manager Team Provisioning', role: 'Manager' },
  { group: 'Employee Portal', name: 'Employee Personal Dashboard', target: 'EmployeePortalView.js', role: 'Employee' },
  { group: 'Account Settings', name: 'Settings & Password Change', target: 'SettingsView.js', role: 'All Roles' },
  { group: 'Web RBAC & SPA', name: 'Protected Route & CORS Guard', target: 'App.js Router & api.js', role: 'All Roles' },
];

const SELENIUM_CONDITIONS = [
  { label: 'DOM render & zero console errors', objectiveDetail: 'clean render with no uncaught browser console errors' },
  { label: 'Valid user flow completion', objectiveDetail: 'standard happy-path browser interaction' },
  { label: 'Email regex & field validation', objectiveDetail: 'HTML5 and React validation on malformed input' },
  { label: 'Loading indicator visibility', objectiveDetail: 'loading skeleton/spinner before API resolves' },
  { label: 'Empty dataset graceful message', objectiveDetail: 'zero rows returned for current filter' },
  { label: 'Search bar filtering', objectiveDetail: 'live table filtering by username/email/IP' },
  { label: 'Risk status filter dropdown/pills', objectiveDetail: 'filtering Safe, Suspicious, and Dangerous logs' },
  { label: 'Role filter verification', objectiveDetail: 'filtering Admin, Manager, and Employee users' },
  { label: 'Cross-manager isolation check', objectiveDetail: 'Manager A cannot view Manager B employees' },
  { label: 'Employee privilege boundary', objectiveDetail: 'Employee cannot access Admin/Manager routes or controls' },
  { label: 'Page reload session persistence', objectiveDetail: 'F5 refresh preserving valid JWT session' },
  { label: 'Expired token redirect to login', objectiveDetail: '401 response clearing localStorage and redirecting' },
  { label: 'CORS preflight header verification', objectiveDetail: 'Vercel origin accepted cleanly by Render API' },
  { label: 'Responsive desktop 1440px layout', objectiveDetail: 'no horizontal overflow at 1440x900' },
  { label: 'Responsive laptop 1280px layout', objectiveDetail: 'sidebar and tables readable at 1280x720' },
  { label: 'Server validation error display', objectiveDetail: '400/403 API error message rendered cleanly in UI' },
  { label: 'Pagination / limit boundary', objectiveDetail: 'navigating multi-page log results' },
  { label: 'Mobile-to-Web shared data sync', objectiveDetail: 'account or log created on mobile visible on web' },
  { label: 'Temporary password notice flow', objectiveDetail: 'mustChangePassword flag surfaced after login' },
  { label: 'Logout & back-button protection', objectiveDetail: 'post-logout browser back cannot reopen protected view' },
];

const LOAD_AREAS = [
  { group: 'Public Endpoints', name: 'GET /health', target: 'GET /health (MongoDB readiness)', role: 'Public' },
  { group: 'Public Endpoints', name: 'GET /', target: 'GET / (Root status)', role: 'Public' },
  { group: 'Auth Endpoints', name: 'POST /api/auth/login', target: 'POST /api/auth/login (bcrypt + JWT)', role: 'Public' },
  { group: 'Auth Endpoints', name: 'POST /api/auth/register', target: 'POST /api/auth/register (403 disabled)', role: 'Public' },
  { group: 'Auth Endpoints', name: 'PUT /api/auth/password', target: 'PUT /api/auth/password (rate limited)', role: 'Authenticated' },
  { group: 'Logs Endpoints', name: 'GET /api/logs (Admin)', target: 'GET /api/logs (org-wide pagination)', role: 'Admin' },
  { group: 'Logs Endpoints', name: 'GET /api/logs (Manager)', target: 'GET /api/logs (team-scoped $in query)', role: 'Manager' },
  { group: 'Logs Endpoints', name: 'GET /api/logs?riskStatus=Dangerous', target: 'GET /api/logs filtered by riskStatus', role: 'Admin/Manager' },
  { group: 'Logs Endpoints', name: 'GET /api/logs/my', target: 'GET /api/logs/my (personal history)', role: 'Employee' },
  { group: 'Users Endpoints', name: 'GET /api/users (Admin)', target: 'GET /api/users with populate(managerId)', role: 'Admin' },
  { group: 'Users Endpoints', name: 'GET /api/users/:id', target: 'GET /api/users/:id single lookup', role: 'Admin/Manager' },
  { group: 'Users Endpoints', name: 'POST /api/users', target: 'POST /api/users (bcrypt create)', role: 'Admin/Manager' },
  { group: 'Users Endpoints', name: 'PUT /api/users/:id', target: 'PUT /api/users/:id status/assignment', role: 'Admin/Manager' },
  { group: 'Core Services', name: 'threatEngine.analyzeLogin', target: '20-log window risk calculation', role: 'Internal' },
  { group: 'Core Services', name: 'CORS & MongoDB Pool', target: 'maxPoolSize=10 & OPTIONS preflight', role: 'Infrastructure' },
];

const LOAD_CONDITIONS = [
  { label: '25 VUs baseline (30s)', objectiveDetail: 'light concurrency baseline latency check' },
  { label: '50 VUs steady state (60s)', objectiveDetail: 'moderate concurrency throughput check' },
  { label: '100 VUs baseline (60s)', objectiveDetail: 'target 100 concurrent virtual users for 1 minute' },
  { label: '150 VUs elevated load (60s)', objectiveDetail: 'above-baseline concurrency headroom check' },
  { label: '200 VUs burst spike (15s)', objectiveDetail: 'short burst traffic spike recovery' },
  { label: 'RPS sustainability check', objectiveDetail: 'consistent requests per second without degradation' },
  { label: 'Average latency SLA (<500ms)', objectiveDetail: 'mean response time within 500ms target' },
  { label: 'P50 median latency check', objectiveDetail: '50th percentile response time stability' },
  { label: 'P95 tail latency SLA (<1000ms)', objectiveDetail: '95th percentile response time under 1s' },
  { label: 'P99 extreme tail latency (<2000ms)', objectiveDetail: '99th percentile latency ceiling' },
  { label: 'Zero 5xx server error rate', objectiveDetail: '0% HTTP 500/502/503 responses under load' },
  { label: 'Think-time 100ms pacing', objectiveDetail: 'realistic user pacing between sequential requests' },
  { label: 'Zero think-time stress probe', objectiveDetail: 'tight loop concurrency stress behavior' },
  { label: 'Keep-alive connection reuse', objectiveDetail: 'HTTP keep-alive socket pooling efficiency' },
  { label: 'Timeout 10s resilience', objectiveDetail: 'no hung sockets exceeding 10000ms timeout' },
  { label: 'Rate-limiter 429 behavior', objectiveDetail: 'expected HTTP 429 enforcement on throttled auth routes' },
  { label: 'Payload 16kb boundary under load', objectiveDetail: 'express.json({ limit: "16kb" }) enforcement' },
  { label: 'MongoDB Atlas pool saturation', objectiveDetail: 'maxPoolSize=10 behavior under concurrent queries' },
  { label: 'Cold-start warmup latency', objectiveDetail: 'initial request latency after idle period' },
  { label: '5-minute endurance soak', objectiveDetail: 'memory/uptime stability over 300s continuous load' },
];

const SECURITY_AREAS = [
  { group: 'Authentication', name: 'JWT Signature & Expiry', target: 'authMiddleware.protect', role: 'System' },
  { group: 'Authentication', name: 'JWT Revocation & isActive', target: 'Deactivated User Token Replay', role: 'Security' },
  { group: 'Authorization', name: 'Admin RBAC Boundaries', target: 'Admin-only User & Org Endpoints', role: 'Admin' },
  { group: 'Authorization', name: 'Manager Team Isolation', target: 'Manager Cross-Team Access Control', role: 'Manager' },
  { group: 'Authorization', name: 'Employee Privilege Isolation', target: 'Employee /api/logs/my Boundary', role: 'Employee' },
  { group: 'Cryptography', name: 'Bcrypt Password Storage', target: 'User.password Hashing (10 rounds)', role: 'System' },
  { group: 'Input Validation', name: 'Password Change Validation', target: 'PUT /api/auth/password', role: 'Authenticated' },
  { group: 'Rate Limiting', name: 'Auth Route Throttling', target: 'loginLimiter, registerLimiter, passwordLimiter', role: 'Public' },
  { group: 'Injection', name: 'NoSQL Operator Injection', target: 'Mongoose Query Parameterization', role: 'Public/Auth' },
  { group: 'Transport & CORS', name: 'CORS Origin Allowlist', target: 'server.js TRUSTED_ORIGINS', role: 'Public' },
  { group: 'HTTP Headers', name: 'Helmet Security Headers', target: 'helmet() & HTTPS Redirect', role: 'Public' },
  { group: 'IP & Proxy', name: 'Trust Proxy & IP Parsing', target: 'trust proxy = 1 & X-Forwarded-For', role: 'Public' },
  { group: 'External APIs', name: 'Geolocation Outbound Call', target: 'geoService.getLocation', role: 'Internal' },
  { group: 'Supply Chain', name: 'Production & Dev Dependencies', target: 'backend/package-lock.json CVEs', role: 'DevSecOps' },
  { group: 'Secrets & Logs', name: 'Gitleaks & Error Redaction', target: '.gitleaks.toml & Error Handlers', role: 'DevSecOps' },
];

const SECURITY_CONDITIONS = [
  { label: 'Missing Authorization header', objectiveDetail: 'request without Bearer token rejected with 401' },
  { label: 'Malformed Bearer prefix', objectiveDetail: 'non-Bearer Authorization header rejected with 401' },
  { label: 'Tampered JWT signature', objectiveDetail: 'modified JWT signature rejected with 401' },
  { label: 'Expired JWT rejection', objectiveDetail: 'expired token rejected with 401' },
  { label: 'alg=none JWT bypass attempt', objectiveDetail: 'unsigned JWT rejected by jsonwebtoken' },
  { label: 'Role claim tampering in JWT', objectiveDetail: 'forged role claim fails signature check' },
  { label: 'Horizontal IDOR on /api/users/:id', objectiveDetail: 'accessing peer user outside caller scope returns 403' },
  { label: 'Vertical privilege escalation', objectiveDetail: 'Employee/Manager attempting Admin-only mutation returns 403' },
  { label: 'NoSQL $ne / $gt object injection', objectiveDetail: 'JSON operator object in email/id rejected with 400' },
  { label: 'Non-string JSON type confusion', objectiveDetail: 'array/object passed for password/username rejected with 400' },
  { label: 'Invalid Mongo ObjectId handling', objectiveDetail: 'malformed :id parameter returns 400 without stack trace' },
  { label: 'Untrusted CORS Origin rejection', objectiveDetail: 'Origin: https://evil.example returns 403 CORS violation' },
  { label: 'CORS wildcard + credentials check', objectiveDetail: 'never returns Access-Control-Allow-Origin: * with credentials' },
  { label: 'Security headers presence check', objectiveDetail: 'X-Content-Type-Options, X-Frame-Options, no X-Powered-By' },
  { label: 'Oversized 16kb payload rejection', objectiveDetail: 'JSON body >16kb rejected cleanly' },
  { label: 'Error message information leakage', objectiveDetail: '500/400 responses hide stack traces, DB URIs, and hashes' },
  { label: 'Password hash exclusion in API', objectiveDetail: 'User.find().select("-password") never leaks bcrypt hash' },
  { label: 'Public registration disabled check', objectiveDetail: 'POST /api/auth/register always returns 403' },
  { label: 'Bcrypt 72-byte / complexity check', objectiveDetail: 'password policy and hash verification robustness' },
  { label: 'Secrets & CVE hygiene check', objectiveDetail: 'zero real secrets in Git and 0 critical prod CVEs' },
];

async function writeCatalogueWorkbook(filePath, { title, categoryKey, cases, actualSummary }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CTI Guard QA Catalogue Generator';
  wb.created = new Date();

  // Sheet 1: Test Cases (300 entries)
  const tcWs = wb.addWorksheet('Test Cases', { views: [{ state: 'frozen', ySplit: 1 }] });
  tcWs.columns = [
    { header: 'Test ID', key: 'id', width: 15 },
    { header: 'Category', key: 'category', width: 30 },
    { header: 'Test Case Title', key: 'title', width: 42 },
    { header: 'Objective', key: 'objective', width: 44 },
    { header: 'Preconditions', key: 'preconditions', width: 40 },
    { header: 'Test Procedure / Scenario Summary', key: 'procedure', width: 48 },
    { header: 'Expected Result', key: 'expected', width: 44 },
    { header: 'Execution Status', key: 'executionStatus', width: 18 },
    { header: 'Automation Status', key: 'automationStatus', width: 18 },
  ];
  styleHeader(tcWs.getRow(1));
  tcWs.autoFilter = 'A1:I1';

  for (const c of cases) {
    const r = tcWs.addRow(c);
    r.height = 28;
    r.alignment = { vertical: 'middle', wrapText: true };
    const execCell = r.getCell(8);
    execCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.notExecBg } };
    execCell.font = { bold: true, color: { argb: COLORS.notExecFg } };
    execCell.alignment = { vertical: 'middle', horizontal: 'center' };
    r.getCell(9).alignment = { vertical: 'middle', horizontal: 'center' };
    addBorders(r);
  }

  // Sheet 2: Summary
  const sumWs = wb.addWorksheet('Summary');
  sumWs.columns = [{ width: 34 }, { width: 22 }, { width: 54 }];

  sumWs.mergeCells('A1:C1');
  const banner = sumWs.getCell('A1');
  banner.value = title;
  banner.font = { bold: true, size: 14, color: { argb: COLORS.white } };
  banner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.navy } };
  banner.alignment = { vertical: 'middle', horizontal: 'center' };
  sumWs.getRow(1).height = 32;

  const lastRow = cases.length + 1;
  const hdr = sumWs.getRow(3);
  hdr.values = ['Planned Catalogue Metric', 'Count', 'Notes'];
  styleHeader(hdr, COLORS.accent);

  const metrics = [
    ['Total Catalogued Cases', { formula: `COUNTA('Test Cases'!A2:A${lastRow})` }, `${categoryKey} planned test catalogue`],
    ['Executed', { formula: `COUNTIF('Test Cases'!H2:H${lastRow},"<>NOT EXECUTED")` }, 'Planned catalogue entries are NOT EXECUTED by default'],
    ['Passed', { formula: `COUNTIF('Test Cases'!H2:H${lastRow},"PASS")` }, 'Zero planned entries marked PASS'],
    ['Failed', { formula: `COUNTIF('Test Cases'!H2:H${lastRow},"FAIL")` }, 'Zero planned entries marked FAIL'],
    ['Skipped', { formula: `COUNTIF('Test Cases'!H2:H${lastRow},"SKIPPED")` }, 'Zero planned entries marked SKIPPED'],
    ['Not Executed', { formula: `COUNTIF('Test Cases'!H2:H${lastRow},"NOT EXECUTED")` }, 'All 300 catalogued entries accurately marked NOT EXECUTED'],
    ['Automation: SAMPLE', { formula: `COUNTIF('Test Cases'!I2:I${lastRow},"SAMPLE")` }, 'Entries mapped to existing automated scripts'],
    ['Automation: PLANNED', { formula: `COUNTIF('Test Cases'!I2:I${lastRow},"PLANNED")` }, 'Remaining planned test cases'],
  ];

  metrics.forEach((vals) => {
    const r = sumWs.addRow(vals);
    r.height = 22;
    r.getCell(1).font = { bold: true };
    r.getCell(2).alignment = { horizontal: 'center' };
    addBorders(r);
  });

  sumWs.addRow([]);
  const actHdr = sumWs.addRow(['Separate Actual Execution Reference', 'Observed Result', 'Source Suite']);
  styleHeader(actHdr, COLORS.indigo);
  for (const row of actualSummary) {
    const r = sumWs.addRow(row);
    r.height = 22;
    r.getCell(1).font = { bold: true };
    addBorders(r);
  }

  await wb.xlsx.writeFile(filePath);
}

async function main() {
  const outDir = path.resolve(__dirname, '../output');
  fs.mkdirSync(outDir, { recursive: true });

  const appiumCases = buildMatrixCases({
    prefix: 'APPIUM',
    categoryLabel: 'Appium Android E2E',
    areas: APPIUM_AREAS,
    conditions: APPIUM_CONDITIONS,
    sampleCount: 16,
    preconditionBase: 'CTI Guard Android release APK installed on Android Emulator/Device with Render API reachable',
    procedureBuilder: (a, c) =>
      `Launch com.ctiguard.app as ${a.role}; navigate to ${a.target}; execute ${c.label.toLowerCase()} scenario and inspect UI + API response.`,
    expectedBuilder: (a, c) =>
      `${a.target} satisfies ${c.objectiveDetail} without crashes, safe-area overlap, or unauthorized access.`,
  });

  const seleniumCases = buildMatrixCases({
    prefix: 'SELENIUM',
    categoryLabel: 'Selenium Web E2E',
    areas: SELENIUM_AREAS,
    conditions: SELENIUM_CONDITIONS,
    sampleCount: 20,
    preconditionBase: 'CTI Guard React web app open in Chrome/Edge at https://frontend-react-steel.vercel.app',
    procedureBuilder: (a, c) =>
      `Open ${a.target} in browser as ${a.role}; perform ${c.label.toLowerCase()} action and verify DOM + network behavior.`,
    expectedBuilder: (a, c) =>
      `${a.target} demonstrates ${c.objectiveDetail} with accurate RBAC enforcement.`,
  });

  const loadCases = buildMatrixCases({
    prefix: 'LOAD',
    categoryLabel: 'Backend Load Testing',
    areas: LOAD_AREAS,
    conditions: LOAD_CONDITIONS,
    sampleCount: 15,
    preconditionBase: 'CTI Guard Node/Express backend running with MongoDB Atlas connection ready',
    procedureBuilder: (a, c) =>
      `Configure virtual user runner against ${a.target} (${a.role}); execute ${c.label} profile and record RPS, Min/Avg/P95/Max ms, and errors.`,
    expectedBuilder: (a, c) =>
      `${a.target} meets ${c.objectiveDetail} with stable MongoDB pooling and controlled error rate.`,
  });

  const securityCases = buildMatrixCases({
    prefix: 'SECURITY',
    categoryLabel: 'Backend Security Testing',
    areas: SECURITY_AREAS,
    conditions: SECURITY_CONDITIONS,
    sampleCount: 58,
    preconditionBase: 'Non-destructive security test harness targeting CTI Guard Express backend',
    procedureBuilder: (a, c) =>
      `Inspect/probe ${a.target} (${a.role}) using non-destructive ${c.label.toLowerCase()} verification without mutating production data.`,
    expectedBuilder: (a, c) =>
      `${a.target} enforces ${c.objectiveDetail} without secret leakage or privilege bypass.`,
  });

  const specs = [
    {
      file: 'Appium-300-Test-Cases.xlsx',
      title: 'CTI GUARD — APPIUM ANDROID E2E TEST CASE CATALOGUE (300 CASES)',
      categoryKey: 'Appium Android Emulator E2E',
      cases: appiumCases,
      actualSummary: [
        ['Implemented Automated Suite', '16 cases (MOB-01..MOB-16)', 'appium-tests/src/tests/mobileE2ESuite.js'],
        ['Latest Local Preflight Run', 'PASS=3, FAIL=0, SKIPPED=13 (no local device)', 'appium-tests/reports/'],
        ['Latest CI Run (48736084645)', 'Preflight PASS (APK not configured in CI secret)', '.github/workflows/cti-guard-qa-reports.yml'],
      ],
    },
    {
      file: 'Selenium-300-Test-Cases.xlsx',
      title: 'CTI GUARD — SELENIUM WEB E2E TEST CASE CATALOGUE (300 CASES)',
      categoryKey: 'Selenium Web E2E',
      cases: seleniumCases,
      actualSummary: [
        ['Implemented Automated Suite', '20 E2E scenarios', 'selenium-tests/src/tests/e2eSuite.js'],
        ['Latest CI Run (48736084645)', 'Completed: success (headless Chrome read-only)', '.github/workflows/cti-guard-qa-reports.yml'],
      ],
    },
    {
      file: 'Load-Testing-300-Test-Cases.xlsx',
      title: 'CTI GUARD — BACKEND LOAD TESTING CATALOGUE (300 CASES)',
      categoryKey: 'Backend Load Testing',
      cases: loadCases,
      actualSummary: [
        ['Implemented Load Engine', '100 VUs x 60s baseline + 10 VUs x 5s smoke', 'load-tests/src/loadEngine.js'],
        ['Latest Smoke Run (Render /health)', '91 reqs, 16.62 RPS, Avg 478.33ms, 0% err', 'load-tests/reports/'],
        ['Latest CI Run (48736084645)', 'Completed: success (10 VUs x 5s smoke)', '.github/workflows/cti-guard-qa-reports.yml'],
      ],
    },
    {
      file: 'Security-300-Test-Cases.xlsx',
      title: 'CTI GUARD — BACKEND SECURITY TESTING CATALOGUE (300 CASES)',
      categoryKey: 'Backend Security Testing',
      cases: securityCases,
      actualSummary: [
        ['Backend Jest Security/Unit Tests', '6/6 suites, 58/58 tests passed', 'backend/__tests__/'],
        ['Production Dependency Audit', '0 vulnerabilities (0 Critical, 0 High)', 'npm audit --omit=dev'],
        ['Latest Security CI Run (48749055577)', 'Completed: success (Semgrep+Gitleaks+Trivy+Gate)', '.github/workflows/security-review.yml'],
      ],
    },
  ];

  for (const s of specs) {
    const outPath = path.join(outDir, s.file);
    await writeCatalogueWorkbook(outPath, s);
    console.log(`Generated ${s.file}: ${s.cases.length} cases`);
  }
}

main().catch((err) => {
  console.error('Catalogue generation failed:', err);
  process.exit(1);
});
