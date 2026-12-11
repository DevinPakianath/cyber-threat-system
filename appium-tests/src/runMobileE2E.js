const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { TestRunner } = require('./helpers/testRunner');
const {
  getConnectedDevices,
  collectEmulatorDiagnostics,
  startAppiumServerIfNeeded,
  createAndroidDriver,
} = require('./helpers/appiumDriver');
const { runMobileE2ESuite } = require('./tests/mobileE2ESuite');
const { generateExcelReport } = require('./reports/excelReport');
const { generateHtmlReport } = require('./reports/htmlReport');

function parseArgValue(prefix, fallback = '') {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const preflightOnly = args.has('--preflight');
  const repeatPassing = Math.max(
    0,
    Number(parseArgValue('--repeat-passing=', process.env.REPEAT_PASSING || '0')) || 0
  );
  const repeatId = parseArgValue('--repeat-id=', process.env.REPEAT_ID || '');

  const config = {
    appiumHost: process.env.APPIUM_HOST || '127.0.0.1',
    appiumPort: Number(process.env.APPIUM_PORT || 4723),
    autoStartAppium: String(process.env.AUTO_START_APPIUM || 'true').toLowerCase() === 'true',
    deviceName: process.env.ANDROID_DEVICE_NAME || 'Android Emulator',
    udid: process.env.ANDROID_UDID || '',
    appPath: process.env.APP_PATH || '../mobile/android/app/build/outputs/apk/release/app-release.apk',
    appPackage: process.env.APP_PACKAGE || 'com.ctiguard.app',
    appActivity: process.env.APP_ACTIVITY || 'com.ctiguard.app.MainActivity',
    noReset: String(process.env.NO_RESET || 'false').toLowerCase() === 'true',
    apiBaseUrl: process.env.API_BASE_URL || 'https://cyber-threat-system-2.onrender.com/api',
    adminEmail: process.env.ADMIN_EMAIL || '',
    adminPassword: process.env.ADMIN_PASSWORD || '',
    managerEmail: process.env.MANAGER_EMAIL || '',
    managerPassword: process.env.MANAGER_PASSWORD || '',
    employeeEmail: process.env.EMPLOYEE_EMAIL || '',
    employeePassword: process.env.EMPLOYEE_PASSWORD || '',
  };

  const apkAbs = path.resolve(__dirname, '..', config.appPath);
  const apkExists = fs.existsSync(apkAbs);
  const apkSizeMb = apkExists ? (fs.statSync(apkAbs).size / (1024 * 1024)).toFixed(2) : '0';

  const devices = preflightOnly ? [] : getConnectedDevices();
  const deviceSummary =
    devices.length > 0 ? devices.map((d) => `${d.serial} (${d.state})`).join(', ') : 'None connected';
  const emuDiag =
    devices.length > 0
      ? collectEmulatorDiagnostics(config.udid || devices[0].serial)
      : { androidVersion: 'N/A', sdkLevel: 'N/A', deviceModel: 'N/A', abi: 'N/A' };

  const runner = new TestRunner({
    platform: 'Android (Expo / React Native APK)',
    appPackage: config.appPackage,
    appActivity: config.appActivity,
    apkPath: config.appPath,
    apkStatus: apkExists ? `Found (${apkSizeMb} MB)` : 'Missing',
    adbDevices: deviceSummary,
    ...emuDiag,
    apiBaseUrl: config.apiBaseUrl,
    executionMode: preflightOnly
      ? 'Preflight + Report Generation (no device requested)'
      : devices.length > 0
      ? 'Live Appium UiAutomator2 Device Run'
      : 'Preflight + Report Generation (no ADB device attached)',
  });

  let appiumProc = null;
  let driver = null;

  console.log('============================================================');
  console.log('CTI GUARD — ANDROID APPIUM E2E TEST RUNNER');
  console.log(`APK: ${config.appPath} (${apkExists ? `${apkSizeMb} MB` : 'MISSING'})`);
  console.log(`ADB Devices: ${deviceSummary}`);
  if (devices.length > 0) {
    console.log(
      `Emulator: ${emuDiag.deviceModel} | Android ${emuDiag.androidVersion} (SDK ${emuDiag.sdkLevel}, ${emuDiag.abi})`
    );
  }
  console.log(`Backend API: ${config.apiBaseUrl}`);
  console.log('============================================================');

  try {
    if (!preflightOnly && devices.length > 0) {
      if (config.autoStartAppium) {
        console.log(`Starting/checking Appium server on ${config.appiumHost}:${config.appiumPort}...`);
        appiumProc = await startAppiumServerIfNeeded(config.appiumHost, config.appiumPort);
      }
      driver = await createAndroidDriver(config);
      runner.setDriver(driver);
      console.log('Appium UiAutomator2 session established.');
    } else if (!preflightOnly) {
      console.log(
        'No Android device/emulator attached. Running non-device checks and marking UI cases SKIPPED.'
      );
    }

    await runMobileE2ESuite(runner, { driver, config });

    if (repeatPassing > 0) {
      if (runner.passedCases.length === 0) {
        console.log('No passing test available to repeat.');
      } else {
        const selected =
          (repeatId && runner.passedCases.find((c) => c.meta.id === repeatId)) ||
          runner.passedCases.find((c) => c.meta.id === 'MOB-04') ||
          runner.passedCases.find((c) => Number(c.meta.id.replace(/\D/g, '')) >= 4) ||
          runner.passedCases[0];

        console.log('------------------------------------------------------------');
        console.log(
          `REPEATING PASSING TEST ${selected.meta.id} (${selected.meta.title}) x${repeatPassing}...`
        );
        runner.quiet = true;
        for (let i = 1; i <= repeatPassing; i += 1) {
          const iterTag = String(i).padStart(3, '0');
          await runner.runCase(
            {
              ...selected.meta,
              id: `${selected.meta.id}-R${iterTag}`,
              module: `${selected.meta.module} (Repeat ${repeatPassing}x)`,
              title: `${selected.meta.title} [Run ${i}/${repeatPassing}]`,
            },
            selected.fn
          );
          if (i % 50 === 0 || i === repeatPassing) {
            console.log(`  [REPEAT PROGRESS] ${i}/${repeatPassing} completed`);
          }
        }
        runner.quiet = false;
      }
    }
  } finally {
    if (driver) {
      try {
        await driver.deleteSession();
      } catch {
        // ignore session teardown error
      }
    }
    if (appiumProc) {
      try {
        appiumProc.kill();
      } catch {
        // ignore child process teardown error
      }
    }
  }

  const summary = runner.finish();
  const reportsDir = path.resolve(__dirname, '../reports');
  const reportPath = await generateExcelReport(runner, reportsDir);
  const { htmlPath, summaryJsonPath } = generateHtmlReport(runner, summary, reportsDir);

  // Mirror reports, screenshots, and logs into mobile/appium/
  const mobileAppiumDir = path.resolve(__dirname, '../../mobile/appium');
  const mobileReportsDir = path.join(mobileAppiumDir, 'reports');
  const mobileShotsDir = path.join(mobileAppiumDir, 'screenshots');
  const mobileLogsDir = path.join(mobileAppiumDir, 'logs');
  fs.mkdirSync(mobileReportsDir, { recursive: true });
  fs.mkdirSync(mobileShotsDir, { recursive: true });
  fs.mkdirSync(mobileLogsDir, { recursive: true });

  fs.copyFileSync(reportPath, path.join(mobileReportsDir, path.basename(reportPath)));
  fs.copyFileSync(htmlPath, path.join(mobileReportsDir, path.basename(htmlPath)));
  fs.copyFileSync(summaryJsonPath, path.join(mobileReportsDir, path.basename(summaryJsonPath)));

  const localShotsDir = path.resolve(__dirname, '../screenshots');
  if (fs.existsSync(localShotsDir)) {
    for (const f of fs.readdirSync(localShotsDir)) {
      if (f.endsWith('.png')) {
        fs.copyFileSync(path.join(localShotsDir, f), path.join(mobileShotsDir, f));
      }
    }
  }
  for (const logName of ['appium.log', 'emulator-diagnostics.log', 'appium-output.log']) {
    const srcLog = path.resolve(__dirname, '..', logName);
    if (fs.existsSync(srcLog)) {
      fs.copyFileSync(srcLog, path.join(mobileLogsDir, logName));
    }
  }

  console.log('============================================================');
  console.log(
    `RESULTS: Total=${summary.total} | PASS=${summary.passed} | FAIL=${summary.failed} | SKIPPED=${summary.skipped}`
  );
  console.log(`EXCEL REPORT: ${reportPath}`);
  console.log(`HTML REPORT : ${htmlPath}`);
  console.log(`MOBILE APPIUM MIRROR: ${mobileAppiumDir}`);
  console.log('============================================================');

  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal Appium runner error:', err);
  process.exit(1);
});
