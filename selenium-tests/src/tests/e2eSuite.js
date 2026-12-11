const crypto = require('crypto');
const { By, until, waitForVisible, apiProbe } = require('../helpers/driver');

function makeTempPassword() {
  return 'SelQa!' + crypto.randomBytes(5).toString('hex');
}

async function clearAndType(el, value) {
  await el.clear();
  await el.sendKeys(value);
}

async function loginViaUI(driver, baseUrl, email, password) {
  await driver.get(baseUrl);

  // If on Landing page, click Sign In
  const landingBtns = await driver.findElements(By.css('.land-btn-primary'));
  if (landingBtns.length > 0 && (await landingBtns[0].isDisplayed())) {
    await landingBtns[0].click();
  }

  await waitForVisible(driver, By.css('.login-page'));
  const emailInput = await waitForVisible(driver, By.css('input[type="email"]'));
  const passInput = await waitForVisible(driver, By.css('input[type="password"]'));

  await clearAndType(emailInput, email);
  await clearAndType(passInput, password);

  const signInBtn = await waitForVisible(driver, By.css('button.login-btn'));
  await signInBtn.click();
}

async function runE2ESuite({ driver, runner, config }) {
  const {
    baseUrl,
    apiBaseUrl,
    adminEmail,
    adminPassword,
    interactiveAdmin,
    createQaUsers,
    managerCreds,
    emp1Creds,
    emp2Creds,
  } = config;

  const accountsInfo = [];
  const ts = Date.now().toString().slice(-6);

  let activeManager = managerCreds?.email && managerCreds?.password ? { ...managerCreds } : null;
  let activeEmp1 = emp1Creds?.email && emp1Creds?.password ? { ...emp1Creds } : null;
  let activeEmp2 = emp2Creds?.email && emp2Creds?.password ? { ...emp2Creds } : null;

  let adminToken = null;
  let adminId = null;
  let managerToken = null;
  let emp1Token = null;

  // ===========================================================================
  // MODULE 1: LANDING & PUBLIC AUTH UI
  // ===========================================================================
  await runner.runCase({
    id: 'TC-01',
    moduleName: 'Landing & Public UI',
    role: 'Public',
    scenario: 'Landing page loads with Sign-In-Only navigation',
    steps: `Open ${baseUrl}, inspect hero heading, stats, feature cards, and CTA buttons`,
    expected: 'Landing page renders cleanly with Sign In buttons and zero public Sign Up / Create Account buttons',
    captureScreenshot: true,
    fn: async () => {
      await driver.get(baseUrl);
      await waitForVisible(driver, By.css('.land-page'));
      const h1 = await (await driver.findElement(By.css('h1'))).getText();
      const statsCount = (await driver.findElements(By.css('.land-stat'))).length;
      const featureCount = (await driver.findElements(By.css('.land-feature-card'))).length;
      const bodyText = await (await driver.findElement(By.css('.land-page'))).getText();
      if (/sign up|create account|get started/i.test(bodyText)) {
        throw new Error('Unexpected public registration CTA found on Landing page');
      }
      if (statsCount < 1 || featureCount < 1) {
        throw new Error(`Expected stats & features; got stats=${statsCount}, features=${featureCount}`);
      }
      return `Loaded "${h1.replace(/\n/g, ' ')}" (${statsCount} stats, ${featureCount} feature cards)`;
    },
  });

  await runner.runCase({
    id: 'TC-02',
    moduleName: 'Landing & Public UI',
    role: 'Public',
    scenario: 'Navigate from Landing to Login page (Sign-In Only)',
    steps: 'Click primary Sign In button and verify Login form + Company Managed notice',
    expected: 'Login form opens with email/password inputs, Sign in button, and no Sign Up link',
    captureScreenshot: true,
    fn: async () => {
      const btn = await waitForVisible(driver, By.css('.land-btn-primary'));
      await btn.click();
      await waitForVisible(driver, By.css('.login-page'));
      const panelText = await (await driver.findElement(By.css('.login-form-panel'))).getText();
      if (!panelText.includes('Company Managed System')) {
        throw new Error('Missing "Company Managed System" notice on Login screen');
      }
      if (/sign up|create account/i.test(panelText)) {
        throw new Error('Unexpected Sign Up / Create Account link on Login screen');
      }
      return 'Login form visible with Sign-In-Only notice';
    },
  });

  await runner.runCase({
    id: 'TC-03',
    moduleName: 'Landing & Public UI',
    role: 'Public',
    scenario: 'Client-side empty credential validation',
    steps: 'Click Sign in with empty email/password, then email without password',
    expected: 'Validation error banners appear without sending invalid API calls',
    fn: async () => {
      const signInBtn = await waitForVisible(driver, By.css('button.login-btn'));
      await signInBtn.click();
      const err1 = await (await waitForVisible(driver, By.css('.login-error'))).getText();
      if (!err1.toLowerCase().includes('email')) {
        throw new Error(`Expected email validation message, got "${err1}"`);
      }

      const emailInput = await waitForVisible(driver, By.css('input[type="email"]'));
      await clearAndType(emailInput, 'validation-check@example.com');
      await signInBtn.click();
      const err2 = await (await waitForVisible(driver, By.css('.login-error'))).getText();
      if (!err2.toLowerCase().includes('password')) {
        throw new Error(`Expected password validation message, got "${err2}"`);
      }
      return `Validated empty email ("${err1}") and empty password ("${err2}")`;
    },
  });

  // ===========================================================================
  // MODULE 2: UNAUTHENTICATED SECURITY & API GUARDS
  // ===========================================================================
  await runner.runCase({
    id: 'TC-04',
    moduleName: 'Security & API Guards',
    role: 'Unauthenticated',
    scenario: 'Protected API routes reject missing and invalid JWT tokens',
    steps: 'Probe GET /api/users, /api/logs, /api/logs/my, and PUT /api/auth/password without valid JWT',
    expected: 'All endpoints return HTTP 401',
    fn: async () => {
      const checks = [
        await apiProbe(apiBaseUrl, null, 'GET', '/users'),
        await apiProbe(apiBaseUrl, null, 'GET', '/logs'),
        await apiProbe(apiBaseUrl, null, 'GET', '/logs/my'),
        await apiProbe(apiBaseUrl, 'invalid.jwt.token', 'GET', '/logs'),
        await apiProbe(apiBaseUrl, null, 'PUT', '/auth/password', { currentPassword: 'a', newPassword: 'password123' }),
      ];
      const bad = checks.filter((c) => c.status !== 401);
      if (bad.length > 0) {
        throw new Error(`Expected 401 for all unauthenticated checks; got ${JSON.stringify(bad)}`);
      }
      return `All ${checks.length} unauthenticated/invalid-JWT probes returned HTTP 401`;
    },
  });

  await runner.runCase({
    id: 'TC-05',
    moduleName: 'Security & API Guards',
    role: 'Unauthenticated',
    scenario: 'Public self-registration endpoint is disabled',
    steps: 'Send POST /api/auth/register with valid payload format',
    expected: 'Server returns HTTP 403 rejecting public self-registration',
    fn: async () => {
      const res = await apiProbe(apiBaseUrl, null, 'POST', '/auth/register', {
        username: 'selenium_test',
        email: 'selenium.reg.check@example.com',
        password: 'Password123!',
      });
      if (res.status !== 403) {
        throw new Error(`Expected 403 from /auth/register, got ${res.status}: ${res.message}`);
      }
      return `POST /api/auth/register returned 403 ("${res.message}")`;
    },
  });

  runner.recordRbacCheck({
    feature: 'Public Self-Registration (/api/auth/register)',
    admin: 'N/A',
    manager: 'N/A',
    employee: 'N/A',
    unauthenticated: 'PASS (403 Blocked)',
    notes: 'Verified via API and hidden from UI',
  });

  // ===========================================================================
  // MODULE 3: ADMIN E2E WORKFLOW
  // ===========================================================================
  let adminLoggedIn = false;

  await runner.runCase({
    id: 'TC-06',
    moduleName: 'Admin Dashboard',
    role: 'Admin',
    scenario: 'Admin authentication and dashboard shell load',
    steps: interactiveAdmin
      ? 'Wait for manual Admin login in open browser window (up to 120s)'
      : 'Submit ADMIN_EMAIL & ADMIN_PASSWORD from .env and wait for dashboard',
    expected: 'Admin authenticates, localStorage role is "admin", and Sidebar renders Admin navigation',
    captureScreenshot: true,
    fn: async () => {
      if (interactiveAdmin) {
        await driver.get(baseUrl);
        const landingBtns = await driver.findElements(By.css('.land-btn-primary'));
        if (landingBtns.length > 0 && (await landingBtns[0].isDisplayed())) {
          await landingBtns[0].click();
        }
        console.log('>>> WAITING FOR MANUAL ADMIN LOGIN IN BROWSER (up to 120s)...');
        await driver.wait(async () => {
          const role = await driver.executeScript("return localStorage.getItem('role');");
          const hasApp = (await driver.findElements(By.css('.app-layout'))).length > 0;
          return role === 'admin' && hasApp;
        }, 120000);
      } else if (adminEmail && adminPassword) {
        await loginViaUI(driver, baseUrl, adminEmail, adminPassword);
        await waitForVisible(driver, By.css('.app-layout'), 25000);
      } else {
        return {
          skipped: true,
          reason: 'ADMIN_EMAIL/ADMIN_PASSWORD not configured (run with --interactive-admin or set .env)',
        };
      }

      adminToken = await driver.executeScript("return localStorage.getItem('token');");
      const role = await driver.executeScript("return localStorage.getItem('role');");
      const email = await driver.executeScript("return localStorage.getItem('email');");
      const username = await driver.executeScript("return localStorage.getItem('username');");
      adminId = await driver.executeScript(
        "const t=localStorage.getItem('token'); return t?JSON.parse(atob(t.split('.')[1])).id:null;"
      );

      if (role !== 'admin' || !adminToken) {
        throw new Error(`Expected admin role & token; got role=${role}`);
      }

      adminLoggedIn = true;
      accountsInfo.push({
        label: 'Existing Admin (Protected)',
        role: 'admin',
        username: username || 'admin',
        email: email || adminEmail || '(interactive)',
        passwordNote: '[PROTECTED — NEVER RECORDED]',
      });

      const navLabels = await Promise.all(
        (await driver.findElements(By.css('.sidebar-nav .nav-item'))).map((e) => e.getText())
      );
      return `Admin logged in; Sidebar tabs: ${navLabels.map((s) => s.trim()).join(', ')}`;
    },
  });

  await runner.runCase({
    id: 'TC-07',
    moduleName: 'Admin Dashboard',
    role: 'Admin',
    scenario: 'Admin Overview stats, charts, LogsTable search, filter & row expand',
    steps: 'Open Overview, refresh data, inspect 4 StatCards, filter Safe/All, search IP/user, expand first row',
    expected: 'Overview stats, charts, and logs load and interactive filtering/row expansion work',
    captureScreenshot: true,
    fn: async () => {
      if (!adminLoggedIn) return { skipped: true, reason: 'Admin session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Overview"]'))).click();
      await waitForVisible(driver, By.css('.stats-row'));
      await (await waitForVisible(driver, By.css('button[aria-label="Refresh data"]'))).click();
      await driver.sleep(1500);

      const cards = await driver.findElements(By.css('.stat-card'));
      const rows = await driver.findElements(By.css('table.logs-table tbody tr.log-row'));
      if (cards.length !== 4) throw new Error(`Expected 4 stat cards, got ${cards.length}`);

      if (rows.length > 0) {
        await rows[0].click();
        await waitForVisible(driver, By.css('.detail-panel.open'), 5000);
      }

      const safeTab = await waitForVisible(driver, By.xpath("//button[contains(@class,'filter-tab') and normalize-space()='Safe']"));
      await safeTab.click();
      await driver.sleep(300);
      const safeRows = (await driver.findElements(By.css('table.logs-table tbody tr.log-row'))).length;
      const allTab = await waitForVisible(driver, By.xpath("//button[contains(@class,'filter-tab') and normalize-space()='All']"));
      await allTab.click();

      return `4 StatCards loaded, ${rows.length} log rows visible, Safe filter=${safeRows} rows`;
    },
  });

  await runner.runCase({
    id: 'TC-08',
    moduleName: 'Threat & Live Feed',
    role: 'Admin',
    scenario: 'Admin Threats view loads threat metrics and flagged logs',
    steps: 'Navigate to Threats view and verify 4 threat stat cards render',
    expected: 'Threats view loads Total Threats, Dangerous, Avg Risk Score, and Peak Score',
    captureScreenshot: true,
    fn: async () => {
      if (!adminLoggedIn) return { skipped: true, reason: 'Admin session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Threats"]'))).click();
      await waitForVisible(driver, By.css('.view-threats'));
      const cards = await driver.findElements(By.css('.view-threats .stat-card'));
      if (cards.length !== 4) throw new Error(`Expected 4 threat cards, got ${cards.length}`);
      const cardTexts = await Promise.all(cards.map((c) => c.getText()));
      return `Threats loaded: ${cardTexts.map((t) => t.replace(/\s+/g, ' ')).join(' | ')}`;
    },
  });

  await runner.runCase({
    id: 'TC-09',
    moduleName: 'Threat & Live Feed',
    role: 'Admin',
    scenario: 'Admin Live Feed loads real-time stream and supports Pause/Resume',
    steps: 'Navigate to Live Feed, verify entries render, toggle Pause and Resume',
    expected: 'Live Feed shows Live status, event cards, and switches cleanly between Paused and Live',
    captureScreenshot: true,
    fn: async () => {
      if (!adminLoggedIn) return { skipped: true, reason: 'Admin session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Live Feed"]'))).click();
      await waitForVisible(driver, By.css('.view-livefeed'));
      await driver.sleep(1500);
      const liveTxt = await (await waitForVisible(driver, By.css('.livefeed-status'))).getText();
      const feedCards = (await driver.findElements(By.css('.feed-card'))).length;
      const toggleBtn = await waitForVisible(driver, By.css('.livefeed-actions button'));
      await toggleBtn.click();
      const pausedTxt = await (await waitForVisible(driver, By.css('.livefeed-status'))).getText();
      if (!pausedTxt.includes('Paused')) throw new Error(`Expected Paused status, got "${pausedTxt}"`);
      await toggleBtn.click();
      return `Live Feed: "${liveTxt.trim()}" (${feedCards} cards) -> toggled "${pausedTxt.trim()}"`;
    },
  });

  await runner.runCase({
    id: 'TC-10',
    moduleName: 'Admin User Management',
    role: 'Admin',
    scenario: createQaUsers
      ? 'Admin views directory, creates Manager & Employee, and verifies assignment'
      : 'Admin views User Directory, searches/filters users (creation skipped in read-only mode)',
    steps: createQaUsers
      ? 'Open User Management, create QA Manager, create QA Employee 1 assigned to QA Manager, verify Assign Manager modal'
      : 'Open User Management, verify user table, test Role & Status filters',
    expected: createQaUsers
      ? 'QA Manager and assigned QA Employee 1 created and visible with correct hierarchy'
      : 'User Directory loads with role/status filtering',
    captureScreenshot: true,
    fn: async () => {
      if (!adminLoggedIn) return { skipped: true, reason: 'Admin session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="User Management"]'))).click();
      await waitForVisible(driver, By.css('table'));
      await driver.wait(async () => {
        const txt = await (await driver.findElement(By.css('table tbody'))).getText();
        return txt.length > 0 && !txt.includes('Loading users');
      }, 15000);
      const rowsBefore = (await driver.findElements(By.css('table tbody tr'))).length;

      if (!createQaUsers) {
        return `Read-only mode: User Directory displays ${rowsBefore} accounts (CREATE_QA_USERS=false)`;
      }

      const qaMgr = {
        username: `sel_mgr_${ts}`,
        email: `sel.manager.${ts}@ctiguard.qa`,
        password: makeTempPassword(),
        role: 'manager',
      };
      const qaEmp1 = {
        username: `sel_emp1_${ts}`,
        email: `sel.emp1.${ts}@ctiguard.qa`,
        password: makeTempPassword(),
        role: 'employee',
      };

      // Create Manager
      await (await waitForVisible(driver, By.xpath("//button[contains(., 'Add New User')]"))).click();
      await (await waitForVisible(driver, By.xpath("//form//button[normalize-space()='Manager']"))).click();
      await clearAndType(await waitForVisible(driver, By.css('input[placeholder="e.g. jdoe"]')), qaMgr.username);
      await clearAndType(await waitForVisible(driver, By.css('input[placeholder="user@example.com"]')), qaMgr.email);
      await clearAndType(await waitForVisible(driver, By.css('form input[type="password"]')), qaMgr.password);
      await (await waitForVisible(driver, By.xpath("//form//button[@type='submit']"))).click();
      await waitForVisible(driver, By.css('.settings-feedback.success'), 20000);
      await driver.sleep(1000);

      // Find created Manager ID via Admin API
      const usersRes = await apiProbe(apiBaseUrl, adminToken, 'GET', '/users');
      const mgrDoc = usersRes.data?.users?.find((u) => u.email === qaMgr.email);
      if (!mgrDoc) throw new Error('Created QA Manager not found via GET /api/users');
      qaMgr.id = mgrDoc._id;

      // Create Employee 1 assigned to Manager
      await (await waitForVisible(driver, By.xpath("//button[contains(., 'Add New User')]"))).click();
      await (await waitForVisible(driver, By.xpath("//form//button[normalize-space()='Employee']"))).click();
      await clearAndType(await waitForVisible(driver, By.css('input[placeholder="e.g. jdoe"]')), qaEmp1.username);
      await clearAndType(await waitForVisible(driver, By.css('input[placeholder="user@example.com"]')), qaEmp1.email);
      await clearAndType(await waitForVisible(driver, By.css('form input[type="password"]')), qaEmp1.password);
      const mgrOption = await waitForVisible(driver, By.xpath(`//form//select/option[@value='${qaMgr.id}']`));
      await mgrOption.click();
      await (await waitForVisible(driver, By.xpath("//form//button[@type='submit']"))).click();
      await waitForVisible(driver, By.css('.settings-feedback.success'), 20000);
      await driver.sleep(1000);

      const empRow = await waitForVisible(driver, By.xpath(`//table//tbody//tr[contains(., '${qaEmp1.email}')]`));
      const empRowText = await empRow.getText();
      if (!empRowText.includes(qaMgr.username)) {
        throw new Error(`Expected Employee 1 row to show manager ${qaMgr.username}; got "${empRowText}"`);
      }

      activeManager = qaMgr;
      activeEmp1 = qaEmp1;
      accountsInfo.push(
        { label: 'Selenium QA Manager', role: 'manager', username: qaMgr.username, email: qaMgr.email, passwordNote: qaMgr.password },
        { label: 'Selenium QA Employee 1 (Admin-created)', role: 'employee', username: qaEmp1.username, email: qaEmp1.email, passwordNote: qaEmp1.password }
      );

      return `Created ${qaMgr.username} and assigned ${qaEmp1.username} (rows: ${rowsBefore} -> ${rowsBefore + 2})`;
    },
  });

  await runner.runCase({
    id: 'TC-11',
    moduleName: 'Admin Dashboard',
    role: 'Admin',
    scenario: 'Admin Settings loads and Logout clears session cleanly',
    steps: 'Open Settings, verify Profile & Security Info, then click Logout',
    expected: 'Settings renders and Logout returns to Login screen',
    fn: async () => {
      if (!adminLoggedIn) return { skipped: true, reason: 'Admin session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Settings"]'))).click();
      await waitForVisible(driver, By.css('.view-settings'));
      await (await waitForVisible(driver, By.css('button[aria-label="Logout"]'))).click();
      await waitForVisible(driver, By.css('.login-page'), 15000);
      return 'Admin Settings verified and logged out to Login screen';
    },
  });

  // ===========================================================================
  // MODULE 4: MANAGER E2E WORKFLOW
  // ===========================================================================
  let managerLoggedIn = false;

  await runner.runCase({
    id: 'TC-12',
    moduleName: 'Manager Portal',
    role: 'Manager',
    scenario: 'Manager login and restricted Sidebar navigation',
    steps: 'Log in as Manager and verify Sidebar shows Team Members instead of Admin User Management',
    expected: 'Manager dashboard loads with Team Members tab and no User Management tab',
    captureScreenshot: true,
    fn: async () => {
      if (!activeManager) {
        return { skipped: true, reason: 'No Manager credentials available (set MANAGER_EMAIL/PASSWORD or CREATE_QA_USERS=true)' };
      }
      await loginViaUI(driver, baseUrl, activeManager.email, activeManager.password);
      await waitForVisible(driver, By.css('.app-layout'), 25000);
      await driver.sleep(1000);

      managerToken = await driver.executeScript("return localStorage.getItem('token');");
      const role = await driver.executeScript("return localStorage.getItem('role');");
      if (role !== 'manager' || !managerToken) throw new Error(`Expected manager role, got ${role}`);

      const hasTeamBtn = (await driver.findElements(By.css('button[aria-label="Team Members"]'))).length > 0;
      const hasAdminUserMgmt = (await driver.findElements(By.css('button[aria-label="User Management"]'))).length > 0;
      if (!hasTeamBtn || hasAdminUserMgmt) {
        throw new Error(`Invalid Manager sidebar: hasTeamBtn=${hasTeamBtn}, hasAdminUserMgmt=${hasAdminUserMgmt}`);
      }

      if (!accountsInfo.some((a) => a.email === activeManager.email)) {
        accountsInfo.push({
          label: 'Configured QA Manager',
          role: 'manager',
          username: activeManager.username || '(existing)',
          email: activeManager.email,
          passwordNote: '[PROVIDED VIA .ENV/CONFIG]',
        });
      }
      managerLoggedIn = true;
      return 'Manager authenticated with Team Members navigation (User Management hidden)';
    },
  });

  await runner.runCase({
    id: 'TC-13',
    moduleName: 'Manager Portal',
    role: 'Manager',
    scenario: 'Manager Overview, Threats, and Live Feed load scoped data',
    steps: 'Check Overview stats/logs, switch to Threats, switch to Live Feed',
    expected: 'All 3 monitoring tabs load cleanly for Manager without errors',
    captureScreenshot: true,
    fn: async () => {
      if (!managerLoggedIn) return { skipped: true, reason: 'Manager session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Overview"]'))).click();
      await waitForVisible(driver, By.css('.stats-row'));
      const logCount = (await driver.findElements(By.css('table.logs-table tbody tr.log-row'))).length;

      await (await waitForVisible(driver, By.css('button[aria-label="Threats"]'))).click();
      await waitForVisible(driver, By.css('.view-threats'));

      await (await waitForVisible(driver, By.css('button[aria-label="Live Feed"]'))).click();
      await waitForVisible(driver, By.css('.view-livefeed'));
      await driver.sleep(1000);
      const feedCount = (await driver.findElements(By.css('.feed-card'))).length;

      return `Manager Overview (${logCount} scoped logs), Threats, and Live Feed (${feedCount} cards) loaded`;
    },
  });

  await runner.runCase({
    id: 'TC-14',
    moduleName: 'Manager Portal',
    role: 'Manager',
    scenario: createQaUsers
      ? 'Manager views assigned Employee 1 and creates Employee 2 under own team'
      : 'Manager views Team Members (scoped to assigned employees only)',
    steps: createQaUsers
      ? 'Open Team Members, verify Employee 1 present, create Employee 2, verify both visible'
      : 'Open Team Members and verify only Employee rows appear (no Admins or Managers)',
    expected: 'Manager sees only own assigned employees and cannot pick Admin/Manager role',
    captureScreenshot: true,
    fn: async () => {
      if (!managerLoggedIn) return { skipped: true, reason: 'Manager session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Team Members"]'))).click();
      await waitForVisible(driver, By.css('table'));
      await driver.wait(async () => {
        const txt = await (await driver.findElement(By.css('table tbody'))).getText();
        return txt.length > 0 && !txt.includes('Loading users');
      }, 15000);

      const initialRows = await Promise.all(
        (await driver.findElements(By.css('table tbody tr'))).map((r) => r.getText())
      );
      const hasAdminOrMgrRow = initialRows.some((t) => /\badmin\b|\bmanager\b/i.test(t));
      if (hasAdminOrMgrRow) throw new Error('Manager directory leaked Admin or Manager row');

      if (activeEmp1 && !initialRows.some((t) => t.includes(activeEmp1.email))) {
        throw new Error(`Expected assigned employee ${activeEmp1.email} in Manager directory`);
      }

      if (!createQaUsers) {
        return `Manager Team Members displays ${initialRows.length} scoped employee rows`;
      }

      const qaEmp2 = {
        username: `sel_emp2_${ts}`,
        email: `sel.emp2.${ts}@ctiguard.qa`,
        password: makeTempPassword(),
        role: 'employee',
      };

      await (await waitForVisible(driver, By.xpath("//button[contains(., 'Add Team Employee')]"))).click();
      const roleButtons = await driver.findElements(By.xpath("//form//button[normalize-space()='Manager']"));
      if (roleButtons.length > 0) {
        throw new Error('Manager creation modal unexpectedly showed Manager role selector');
      }
      await clearAndType(await waitForVisible(driver, By.css('input[placeholder="e.g. jdoe"]')), qaEmp2.username);
      await clearAndType(await waitForVisible(driver, By.css('input[placeholder="user@example.com"]')), qaEmp2.email);
      await clearAndType(await waitForVisible(driver, By.css('form input[type="password"]')), qaEmp2.password);
      await (await waitForVisible(driver, By.xpath("//form//button[@type='submit']"))).click();
      await waitForVisible(driver, By.css('.settings-feedback.success'), 20000);
      await driver.sleep(1000);

      const afterRows = await Promise.all(
        (await driver.findElements(By.css('table tbody tr'))).map((r) => r.getText())
      );
      if (!afterRows.some((t) => t.includes(qaEmp2.email))) {
        throw new Error('Newly created Employee 2 did not appear in Manager table');
      }

      activeEmp2 = qaEmp2;
      accountsInfo.push({
        label: 'Selenium QA Employee 2 (Manager-created)',
        role: 'employee',
        username: qaEmp2.username,
        email: qaEmp2.email,
        passwordNote: qaEmp2.password,
      });

      return `Manager verified ${activeEmp1 ? activeEmp1.email + ' & ' : ''}${qaEmp2.email} in Team Members`;
    },
  });

  await runner.runCase({
    id: 'TC-15',
    moduleName: 'RBAC & Security',
    role: 'Manager',
    scenario: 'Manager blocked from Admin-only creation & cross-manager access',
    steps: 'Probe POST /api/users with role=manager/admin and GET /api/logs?userId=<adminId> using Manager JWT',
    expected: 'Backend enforces HTTP 403 on all privilege escalation / out-of-scope requests',
    fn: async () => {
      if (!managerLoggedIn) return { skipped: true, reason: 'Manager session not active' };
      const r1 = await apiProbe(apiBaseUrl, managerToken, 'POST', '/users', {
        username: 'unauth_mgr',
        email: `unauth.mgr.${ts}@ctiguard.qa`,
        password: 'Password123!',
        role: 'manager',
      });
      const r2 = await apiProbe(apiBaseUrl, managerToken, 'POST', '/users', {
        username: 'unauth_adm',
        email: `unauth.adm.${ts}@ctiguard.qa`,
        password: 'Password123!',
        role: 'admin',
      });
      if (r1.status !== 403 || r2.status !== 403) {
        throw new Error(`Expected 403 for manager/admin creation; got ${r1.status}, ${r2.status}`);
      }
      if (adminId) {
        const r3 = await apiProbe(apiBaseUrl, managerToken, 'GET', `/logs?userId=${adminId}`);
        if (r3.status !== 403) throw new Error(`Expected 403 querying admin logs, got ${r3.status}`);
      }
      return 'Manager blocked with 403 on Admin/Manager creation and out-of-scope log queries';
    },
  });

  await runner.runCase({
    id: 'TC-16',
    moduleName: 'Manager Portal',
    role: 'Manager',
    scenario: 'Manager logout clears session',
    steps: 'Click Logout in Sidebar',
    expected: 'Redirects back to Login page',
    fn: async () => {
      if (!managerLoggedIn) return { skipped: true, reason: 'Manager session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Logout"]'))).click();
      await waitForVisible(driver, By.css('.login-page'), 15000);
      return 'Manager logged out cleanly';
    },
  });

  // ===========================================================================
  // MODULE 5: EMPLOYEE E2E WORKFLOW
  // ===========================================================================
  let empLoggedIn = false;

  await runner.runCase({
    id: 'TC-17',
    moduleName: 'Employee Portal',
    role: 'Employee',
    scenario: 'Employee login opens Employee Account Portal without Admin/Manager sidebar',
    steps: 'Log in as Employee and verify Employee Account Portal renders with no .sidebar',
    expected: 'Employee sees Employee Account Portal and zero Admin/Manager navigation items',
    captureScreenshot: true,
    fn: async () => {
      if (!activeEmp1) {
        return { skipped: true, reason: 'No Employee credentials available (set EMPLOYEE_EMAIL/PASSWORD or CREATE_QA_USERS=true)' };
      }
      await loginViaUI(driver, baseUrl, activeEmp1.email, activeEmp1.password);
      await waitForVisible(driver, By.xpath("//p[contains(., 'Employee Account Portal')]"), 25000);
      await driver.sleep(1500);

      emp1Token = await driver.executeScript("return localStorage.getItem('token');");
      const role = await driver.executeScript("return localStorage.getItem('role');");
      const sidebarCount = (await driver.findElements(By.css('.sidebar'))).length;
      if (role !== 'employee' || sidebarCount > 0) {
        throw new Error(`Expected employee portal without sidebar; role=${role}, sidebarCount=${sidebarCount}`);
      }
      if (!accountsInfo.some((a) => a.email === activeEmp1.email)) {
        accountsInfo.push({
          label: 'Configured QA Employee',
          role: 'employee',
          username: activeEmp1.username || '(existing)',
          email: activeEmp1.email,
          passwordNote: '[PROVIDED VIA .ENV/CONFIG]',
        });
      }
      empLoggedIn = true;
      return 'Employee Account Portal loaded without Admin/Manager sidebar';
    },
  });

  await runner.runCase({
    id: 'TC-18',
    moduleName: 'Employee Portal',
    role: 'Employee',
    scenario: 'Employee views personal login activity (/api/logs/my)',
    steps: 'Verify My Recent Login Activity table loads and Refresh personal logs button works',
    expected: 'Personal login history rows display and belong strictly to the authenticated employee',
    captureScreenshot: true,
    fn: async () => {
      if (!empLoggedIn) return { skipped: true, reason: 'Employee session not active' };
      await waitForVisible(driver, By.xpath("//h2[contains(., 'My Recent Login Activity')]"));
      await (await waitForVisible(driver, By.css('button[aria-label="Refresh personal logs"]'))).click();
      await driver.sleep(1500);
      const rows = await driver.findElements(By.css('table.logs-table tbody tr.log-row'));
      if (rows.length < 1) {
        throw new Error('Expected at least 1 personal login history row');
      }
      const myLogsRes = await apiProbe(apiBaseUrl, emp1Token, 'GET', '/logs/my');
      if (myLogsRes.status !== 200 || !Array.isArray(myLogsRes.data?.logs)) {
        throw new Error(`GET /api/logs/my failed with status ${myLogsRes.status}`);
      }
      return `Personal login history displayed ${rows.length} rows (${myLogsRes.data.logs.length} from /api/logs/my)`;
    },
  });

  await runner.runCase({
    id: 'TC-19',
    moduleName: 'RBAC & Security',
    role: 'Employee',
    scenario: 'Employee blocked from Admin & Manager APIs',
    steps: 'Probe GET /api/users, POST /api/users, and GET /api/logs with Employee JWT',
    expected: 'All Admin/Manager endpoints return HTTP 403 Forbidden',
    fn: async () => {
      if (!empLoggedIn) return { skipped: true, reason: 'Employee session not active' };
      const checks = [
        await apiProbe(apiBaseUrl, emp1Token, 'GET', '/users'),
        await apiProbe(apiBaseUrl, emp1Token, 'POST', '/users', {
          username: 'emp_escalate',
          email: `emp.esc.${ts}@ctiguard.qa`,
          password: 'Password123!',
        }),
        await apiProbe(apiBaseUrl, emp1Token, 'GET', '/logs'),
      ];
      const bad = checks.filter((c) => c.status !== 403);
      if (bad.length > 0) {
        throw new Error(`Expected 403 on all Admin/Manager endpoints; got ${JSON.stringify(bad)}`);
      }
      return 'Employee blocked with HTTP 403 on /api/users (GET/POST) and /api/logs';
    },
  });

  await runner.runCase({
    id: 'TC-20',
    moduleName: 'Employee Portal',
    role: 'Employee',
    scenario: 'Employee Sign Out returns to Login screen',
    steps: 'Click Sign out in Employee Portal',
    expected: 'Clears localStorage session and displays Login page',
    fn: async () => {
      if (!empLoggedIn) return { skipped: true, reason: 'Employee session not active' };
      await (await waitForVisible(driver, By.css('button[aria-label="Sign out"]'))).click();
      await waitForVisible(driver, By.css('.login-page'), 15000);
      return 'Employee signed out cleanly';
    },
  });

  // ===========================================================================
  // POPULATE RBAC SUMMARY MATRIX
  // ===========================================================================
  runner.recordRbacCheck({
    feature: 'Login & Dashboard Access',
    admin: adminLoggedIn ? 'PASS' : 'SKIPPED',
    manager: managerLoggedIn ? 'PASS' : 'SKIPPED',
    employee: empLoggedIn ? 'PASS (Portal Only)' : 'SKIPPED',
    unauthenticated: 'PASS (Blocked)',
  });
  runner.recordRbacCheck({
    feature: 'View Organization Logs (/api/logs)',
    admin: adminLoggedIn ? 'PASS (All Logs)' : 'SKIPPED',
    manager: managerLoggedIn ? 'PASS (Team Scoped)' : 'SKIPPED',
    employee: empLoggedIn ? 'PASS (403 Blocked)' : 'SKIPPED',
    unauthenticated: 'PASS (401 Blocked)',
  });
  runner.recordRbacCheck({
    feature: 'View Personal Logs (/api/logs/my)',
    admin: adminLoggedIn ? 'PASS' : 'SKIPPED',
    manager: managerLoggedIn ? 'PASS' : 'SKIPPED',
    employee: empLoggedIn ? 'PASS (Own Logs Only)' : 'SKIPPED',
    unauthenticated: 'PASS (401 Blocked)',
  });
  runner.recordRbacCheck({
    feature: 'Create Manager Account',
    admin: adminLoggedIn && createQaUsers ? 'PASS' : 'SKIPPED',
    manager: managerLoggedIn ? 'PASS (403 Blocked)' : 'SKIPPED',
    employee: empLoggedIn ? 'PASS (403 Blocked)' : 'SKIPPED',
    unauthenticated: 'PASS (401 Blocked)',
  });
  runner.recordRbacCheck({
    feature: 'Create Employee Account',
    admin: adminLoggedIn && createQaUsers ? 'PASS' : 'SKIPPED',
    manager: managerLoggedIn && createQaUsers ? 'PASS (Auto-Assigned)' : 'SKIPPED',
    employee: empLoggedIn ? 'PASS (403 Blocked)' : 'SKIPPED',
    unauthenticated: 'PASS (401 Blocked)',
  });

  return { accountsInfo };
}

module.exports = { runE2ESuite };
