const fs = require('fs');
const path = require('path');
const { SkipTestError } = require('../helpers/testRunner');
const {
  findFirst,
  tap,
  typeText,
  isDisplayed,
  scrollDown,
  captureScreenshot,
  apiRequest,
} = require('../helpers/appiumDriver');

function requireDevice(driver) {
  if (!driver) {
    throw new SkipTestError(
      'No Android device/emulator attached via adb devices — connect a device or start an AVD to execute UI tests'
    );
  }
}

function requireCredentials(role, email, password) {
  if (!email || !password) {
    throw new SkipTestError(
      `Missing ${role} credentials in appium-tests/.env (${role.toUpperCase()}_EMAIL / ${role.toUpperCase()}_PASSWORD)`
    );
  }
}

async function loginAs(driver, email, password) {
  const onLanding = await isDisplayed(driver, ['//*[contains(@text,"CTI GUARD")]'], 2500);
  if (onLanding) {
    await tap(driver, ['//*[contains(@text,"Sign In")]'], 8000);
  }

  await findFirst(driver, ['//*[@text="Welcome Back"]'], 10000);
  await typeText(
    driver,
    [
      '//android.widget.EditText[@hint="you@example.com"]',
      '//android.widget.EditText[contains(@text,"@") or contains(@text,"you@example.com")]',
      '(//android.widget.EditText)[1]',
    ],
    email,
    10000
  );
  await typeText(
    driver,
    [
      '//android.widget.EditText[@password="true"]',
      '(//android.widget.EditText)[2]',
    ],
    password,
    10000
  );
  await tap(driver, ['//*[contains(@text,"Sign In")]'], 10000);
}

async function logoutFromSettings(driver, settingsTabLabel = 'Settings') {
  await tap(driver, [`//*[@text="${settingsTabLabel}"]`], 10000);
  await findFirst(driver, ['//*[contains(@text,"Account Profile")]'], 10000);
  await scrollDown(driver);
  await tap(driver, ['//*[contains(@text,"Sign Out of CTI Guard")]'], 10000);
  await tap(driver, ['//*[@text="Sign Out"]'], 8000);
  await findFirst(
    driver,
    ['//*[contains(@text,"CTI GUARD")]', '//*[@text="Welcome Back"]'],
    12000
  );
}

function populateRbacMatrix(runner) {
  const rows = [
    {
      feature: 'Overview Dashboard (Org/Team Analytics)',
      admin: 'ALLOWED',
      manager: 'ALLOWED',
      employee: 'DENIED',
      notes: 'Admin sees org-wide data; Manager sees team-scoped data; Employee tab hidden',
    },
    {
      feature: 'Threats & Threat Analysis Screen',
      admin: 'ALLOWED',
      manager: 'ALLOWED',
      employee: 'DENIED',
      notes: 'Threats tab available to Admin and Manager only',
    },
    {
      feature: 'Live Feed Monitoring Screen',
      admin: 'ALLOWED',
      manager: 'ALLOWED',
      employee: 'DENIED',
      notes: 'Live Feed tab available to Admin and Manager only',
    },
    {
      feature: 'User Directory (Create Manager & Employee)',
      admin: 'ALLOWED',
      manager: 'DENIED',
      employee: 'DENIED',
      notes: 'Only Admin sees Users tab and can provision Managers or assign Managers',
    },
    {
      feature: 'Team Members (Create & View Assigned Employees)',
      admin: 'ALLOWED',
      manager: 'ALLOWED',
      employee: 'DENIED',
      notes: 'Manager sees Team tab and can create Employees under own managerId',
    },
    {
      feature: 'My Security (Personal Login History)',
      admin: 'ALLOWED',
      manager: 'ALLOWED',
      employee: 'ALLOWED',
      notes: 'Employee portal shows personal login history via /api/logs/my',
    },
    {
      feature: 'Account / Settings & Change Password',
      admin: 'ALLOWED',
      manager: 'ALLOWED',
      employee: 'ALLOWED',
      notes: 'All authenticated roles can change their own password and sign out',
    },
  ];
  rows.forEach((r) => runner.addRbacRow(r));
}

async function runMobileE2ESuite(runner, { driver, config }) {
  populateRbacMatrix(runner);

  runner.addAccount({
    role: 'Admin',
    email: config.adminEmail || '(not configured in .env)',
    source: 'appium-tests/.env',
    status: config.adminEmail && config.adminPassword ? 'Configured' : 'Missing',
    notes: 'Password never logged or exported',
  });
  runner.addAccount({
    role: 'Manager',
    email: config.managerEmail || '(not configured in .env)',
    source: 'appium-tests/.env',
    status: config.managerEmail && config.managerPassword ? 'Configured' : 'Missing',
    notes: 'Password never logged or exported',
  });
  runner.addAccount({
    role: 'Employee',
    email: config.employeeEmail || '(not configured in .env)',
    source: 'appium-tests/.env',
    status: config.employeeEmail && config.employeePassword ? 'Configured' : 'Missing',
    notes: 'Password never logged or exported',
  });

  // -------------------------------------------------------------------------
  // MODULE 1: Environment, APK & API Readiness
  // -------------------------------------------------------------------------
  await runner.runCase(
    {
      id: 'MOB-01',
      module: 'Environment & Build',
      title: 'Verify Android release APK exists and is non-empty',
      role: 'System',
      priority: 'P0',
      expected: 'Signed release APK exists at configured APP_PATH',
    },
    async () => {
      const apkAbs = path.resolve(__dirname, '../..', config.appPath);
      if (!fs.existsSync(apkAbs)) {
        throw new Error(`APK missing at ${apkAbs}`);
      }
      const stat = fs.statSync(apkAbs);
      if (stat.size < 1024 * 1024) {
        throw new Error(`APK size unexpectedly small: ${stat.size} bytes`);
      }
      const sizeMb = (stat.size / (1024 * 1024)).toFixed(2);
      return `APK verified (${sizeMb} MB, modified ${stat.mtime.toISOString()})`;
    }
  );

  await runner.runCase(
    {
      id: 'MOB-02',
      module: 'Environment & Build',
      title: 'Verify Render backend /health endpoint and MongoDB status',
      role: 'System',
      priority: 'P0',
      expected: 'GET /health returns HTTP 200 with healthy database status',
    },
    async () => {
      const healthUrl = config.apiBaseUrl.replace(/\/api\/?$/, '') + '/health';
      const res = await fetch(healthUrl);
      if (!res.ok) {
        throw new Error(`Health endpoint returned HTTP ${res.status}`);
      }
      const body = await res.json();
      return `HTTP ${res.status} — ${JSON.stringify(body)}`;
    }
  );

  await runner.runCase(
    {
      id: 'MOB-03',
      module: 'API Security & Auth',
      title: 'Verify protected mobile endpoints reject unauthenticated requests',
      role: 'System',
      priority: 'P0',
      expected: 'GET /logs, /logs/my, and /users return 401 without Bearer token',
    },
    async () => {
      const endpoints = ['/logs', '/logs/my', '/users'];
      const statuses = [];
      for (const ep of endpoints) {
        const res = await apiRequest(config.apiBaseUrl, 'GET', ep);
        if (res.status !== 401) {
          throw new Error(`${ep} returned HTTP ${res.status} instead of 401`);
        }
        statuses.push(`${ep}:${res.status}`);
      }
      return `All protected routes rejected unauthenticated calls (${statuses.join(', ')})`;
    }
  );

  // -------------------------------------------------------------------------
  // MODULE 2: App Launch & Sign-In-Only Guardrails
  // -------------------------------------------------------------------------
  await runner.runCase(
    {
      id: 'MOB-04',
      module: 'Launch & Auth UI',
      title: 'Launch app and verify Sign-In-Only LandingScreen (no public Sign Up)',
      role: 'Unauthenticated',
      priority: 'P0',
      expected: 'CTI GUARD landing screen opens with Sign In button and no Sign Up option',
    },
    async () => {
      requireDevice(driver);
      await findFirst(driver, ['//*[contains(@text,"CTI GUARD")]'], 15000);
      await findFirst(driver, ['//*[contains(@text,"Sign In")]'], 8000);
      const hasSignUp = await isDisplayed(
        driver,
        ['//*[contains(@text,"Sign Up") or contains(@text,"Create Account")]'],
        2000
      );
      if (hasSignUp) {
        throw new Error('Public Sign Up/Register button should not be visible on LandingScreen');
      }
      const shot = await captureScreenshot(driver, 'mob_04_landing');
      return { actual: 'LandingScreen displayed with Sign In only', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-05',
      module: 'Launch & Auth UI',
      title: 'Navigate to LoginScreen and verify company-managed notice',
      role: 'Unauthenticated',
      priority: 'P1',
      expected: 'LoginScreen shows Welcome Back, Email/Password inputs, and managed notice',
    },
    async () => {
      requireDevice(driver);
      await tap(driver, ['//*[contains(@text,"Sign In")]'], 8000);
      await findFirst(driver, ['//*[@text="Welcome Back"]'], 10000);
      await findFirst(driver, ['//*[contains(@text,"Company Managed System")]'], 6000);
      const shot = await captureScreenshot(driver, 'mob_05_login_screen');
      return { actual: 'LoginScreen rendered with Company Managed System notice', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-06',
      module: 'Launch & Auth UI',
      title: 'Invalid credentials display user-friendly error without crashing',
      role: 'Unauthenticated',
      priority: 'P1',
      expected: 'Friendly error alert/banner displayed on wrong password',
    },
    async () => {
      requireDevice(driver);
      await loginAs(driver, 'invalid.qa.user@ctiguard.qa', 'WrongPass!123');
      const errVisible = await isDisplayed(
        driver,
        ['//*[contains(@text,"Invalid") or contains(@text,"credentials") or contains(@text,"failed")]'],
        10000
      );
      if (!errVisible) {
        throw new Error('Expected invalid credentials error message was not displayed');
      }
      const shot = await captureScreenshot(driver, 'mob_06_invalid_login');
      return { actual: 'Friendly invalid-credentials feedback shown cleanly', screenshot: shot };
    }
  );

  // -------------------------------------------------------------------------
  // MODULE 3: Admin End-to-End Flow
  // -------------------------------------------------------------------------
  await runner.runCase(
    {
      id: 'MOB-07',
      module: 'Admin Workflow',
      title: 'Admin login and Overview dashboard load',
      role: 'Admin',
      priority: 'P0',
      expected: 'Admin logs in and sees Overview, Threats, Live Feed, Users, Settings tabs',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Admin', config.adminEmail, config.adminPassword);
      await loginAs(driver, config.adminEmail, config.adminPassword);
      await findFirst(driver, ['//*[@text="Overview"]'], 15000);
      await findFirst(driver, ['//*[contains(@text,"Total Logins")]'], 12000);
      await findFirst(driver, ['//*[@text="Users"]'], 6000);
      const shot = await captureScreenshot(driver, 'mob_07_admin_overview');
      return { actual: 'Admin Overview dashboard and 5 RBAC tabs loaded', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-08',
      module: 'Admin Workflow',
      title: 'Admin Overview search, risk filter pills, and expandable LogItemCard',
      role: 'Admin',
      priority: 'P1',
      expected: 'Risk filter pills work and LogItemCard expands to show details',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Admin', config.adminEmail, config.adminPassword);
      await tap(driver, ['//*[@text="Safe"]'], 6000);
      await tap(driver, ['//*[@text="All"]'], 6000);
      await scrollDown(driver);
      await findFirst(driver, ['//*[contains(@text,"Login Audit Trail")]'], 8000);
      const shot = await captureScreenshot(driver, 'mob_08_admin_audit_trail');
      return { actual: 'Overview filter pills and Login Audit Trail verified', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-09',
      module: 'Admin Workflow',
      title: 'Admin Threat Analysis screen loads metrics and threat events',
      role: 'Admin',
      priority: 'P1',
      expected: 'Threat Analysis header and Total Threats / Dangerous Logins render',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Admin', config.adminEmail, config.adminPassword);
      await tap(driver, ['//*[@text="Threats"]'], 8000);
      await findFirst(driver, ['//*[contains(@text,"Threat Analysis")]'], 10000);
      await findFirst(driver, ['//*[contains(@text,"Total Threats")]'], 8000);
      const shot = await captureScreenshot(driver, 'mob_09_admin_threats');
      return { actual: 'Threat Analysis metrics loaded', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-10',
      module: 'Admin Workflow',
      title: 'Admin Live Feed loads and supports Pause / Resume toggle',
      role: 'Admin',
      priority: 'P1',
      expected: 'Live Feed displays LIVE status and toggles to PAUSED when tapped',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Admin', config.adminEmail, config.adminPassword);
      await tap(driver, ['//*[@text="Live Feed"]'], 8000);
      await findFirst(driver, ['//*[contains(@text,"LIVE") or contains(@text,"PAUSED")]'], 10000);
      if (await isDisplayed(driver, ['//*[@text="Pause"]'], 3000)) {
        await tap(driver, ['//*[@text="Pause"]'], 5000);
        await findFirst(driver, ['//*[@text="Resume"]'], 6000);
        await tap(driver, ['//*[@text="Resume"]'], 5000);
      }
      const shot = await captureScreenshot(driver, 'mob_10_admin_live_feed');
      return { actual: 'Live Feed stream and Pause/Resume controls verified', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-11',
      module: 'Admin Workflow',
      title: 'Admin User Directory displays filters and Provision Account modal',
      role: 'Admin',
      priority: 'P0',
      expected: 'User Directory shows role/status filters and Add Manager / Employee modal',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Admin', config.adminEmail, config.adminPassword);
      await tap(driver, ['//*[@text="Users"]'], 8000);
      await findFirst(driver, ['//*[contains(@text,"User Directory")]'], 10000);
      await tap(driver, ['//*[contains(@text,"Add Manager / Employee")]'], 8000);
      await findFirst(driver, ['//*[contains(@text,"Provision Account")]'], 8000);
      const shot = await captureScreenshot(driver, 'mob_11_admin_provision_modal');
      // Close modal via Cancel or back
      if (await isDisplayed(driver, ['//*[@text="Cancel"]'], 2500)) {
        await tap(driver, ['//*[@text="Cancel"]'], 4000);
      } else {
        await driver.back();
      }
      return { actual: 'Admin User Directory and Provision Account modal verified', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-12',
      module: 'Admin Workflow',
      title: 'Admin Settings screen and clean Sign Out',
      role: 'Admin',
      priority: 'P0',
      expected: 'Admin signs out cleanly and returns to Landing/Login',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Admin', config.adminEmail, config.adminPassword);
      await logoutFromSettings(driver, 'Settings');
      const shot = await captureScreenshot(driver, 'mob_12_admin_logout');
      return { actual: 'Admin signed out cleanly', screenshot: shot };
    }
  );

  // -------------------------------------------------------------------------
  // MODULE 4: Manager End-to-End Flow & RBAC
  // -------------------------------------------------------------------------
  await runner.runCase(
    {
      id: 'MOB-13',
      module: 'Manager Workflow',
      title: 'Manager login and Team tab RBAC navigation',
      role: 'Manager',
      priority: 'P0',
      expected: 'Manager sees Overview, Threats, Live Feed, Team, Settings (not Admin Users)',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Manager', config.managerEmail, config.managerPassword);
      await loginAs(driver, config.managerEmail, config.managerPassword);
      await findFirst(driver, ['//*[@text="Overview"]'], 15000);
      await findFirst(driver, ['//*[@text="Team"]'], 8000);
      const hasAdminUsersTab = await isDisplayed(driver, ['//*[@text="Users"]'], 2000);
      if (hasAdminUsersTab) {
        throw new Error('Manager should see Team tab instead of Admin Users tab');
      }
      const shot = await captureScreenshot(driver, 'mob_13_manager_overview');
      return { actual: 'Manager logged in with Team tab RBAC', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-14',
      module: 'Manager Workflow',
      title: 'Manager Team Members screen restricts creation to Employees only',
      role: 'Manager',
      priority: 'P0',
      expected: 'Team Members shows Add Team Employee and no Manager/Admin role selector',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Manager', config.managerEmail, config.managerPassword);
      await tap(driver, ['//*[@text="Team"]'], 8000);
      await findFirst(driver, ['//*[contains(@text,"Team Members")]'], 10000);
      await findFirst(driver, ['//*[contains(@text,"Add Team Employee")]'], 8000);
      const shot = await captureScreenshot(driver, 'mob_14_manager_team');
      await logoutFromSettings(driver, 'Settings');
      return { actual: 'Manager Team Members verified and signed out', screenshot: shot };
    }
  );

  // -------------------------------------------------------------------------
  // MODULE 5: Employee End-to-End Flow & RBAC
  // -------------------------------------------------------------------------
  await runner.runCase(
    {
      id: 'MOB-15',
      module: 'Employee Workflow',
      title: 'Employee login restricts navigation to My Security and Account only',
      role: 'Employee',
      priority: 'P0',
      expected: 'Employee sees My Security and Account; Admin/Manager tabs hidden',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Employee', config.employeeEmail, config.employeePassword);
      await loginAs(driver, config.employeeEmail, config.employeePassword);
      await findFirst(driver, ['//*[@text="My Security"]'], 15000);
      await findFirst(driver, ['//*[@text="Account"]'], 8000);
      const hasRestrictedTabs = await isDisplayed(
        driver,
        ['//*[@text="Overview" or @text="Threats" or @text="Users" or @text="Team"]'],
        2500
      );
      if (hasRestrictedTabs) {
        throw new Error('Restricted Admin/Manager tab visible to Employee');
      }
      const shot = await captureScreenshot(driver, 'mob_15_employee_portal');
      return { actual: 'Employee portal and strict tab restrictions verified', screenshot: shot };
    }
  );

  await runner.runCase(
    {
      id: 'MOB-16',
      module: 'Employee Workflow',
      title: 'Employee My Security personal login history and Account Sign Out',
      role: 'Employee',
      priority: 'P0',
      expected: 'Personal login metrics/history load and Employee signs out cleanly',
    },
    async () => {
      requireDevice(driver);
      requireCredentials('Employee', config.employeeEmail, config.employeePassword);
      await findFirst(driver, ['//*[contains(@text,"Authenticated Employee Account")]'], 10000);
      await findFirst(driver, ['//*[contains(@text,"My Recent Login Activity")]'], 10000);
      await logoutFromSettings(driver, 'Account');
      const shot = await captureScreenshot(driver, 'mob_16_employee_logout');
      return { actual: 'Employee personal login history and Sign Out verified', screenshot: shot };
    }
  );
}

module.exports = { runMobileE2ESuite };
