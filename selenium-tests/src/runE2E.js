const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const { createDriver } = require('./helpers/driver');
const { TestRunner } = require('./helpers/testRunner');
const { runE2ESuite } = require('./tests/e2eSuite');
const { generateExcelReport } = require('./reports/excelReport');

function parseArgs(argv) {
  const args = new Set(argv.slice(2));
  return {
    headless: args.has('--headless') || process.env.HEADLESS === 'true',
    interactiveAdmin: args.has('--interactive-admin'),
    skipCreate: args.has('--skip-create'),
  };
}

async function main() {
  const flags = parseArgs(process.argv);
  const browser = (process.env.BROWSER || 'chrome').toLowerCase();
  const baseUrl = (process.env.BASE_URL || 'https://frontend-react-steel.vercel.app').replace(/\/+$/, '');
  const apiBaseUrl = (process.env.API_BASE_URL || 'https://cyber-threat-system-2.onrender.com/api').replace(/\/+$/, '');
  const createQaUsers = !flags.skipCreate && process.env.CREATE_QA_USERS === 'true';

  const config = {
    baseUrl,
    apiBaseUrl,
    browser,
    headless: flags.headless,
    interactiveAdmin: flags.interactiveAdmin,
    createQaUsers,
    adminEmail: process.env.ADMIN_EMAIL || '',
    adminPassword: process.env.ADMIN_PASSWORD || '',
    managerCreds: {
      email: process.env.MANAGER_EMAIL || '',
      password: process.env.MANAGER_PASSWORD || '',
    },
    emp1Creds: {
      email: process.env.EMPLOYEE_EMAIL || '',
      password: process.env.EMPLOYEE_PASSWORD || '',
    },
    emp2Creds: {
      email: process.env.EMPLOYEE2_EMAIL || '',
      password: process.env.EMPLOYEE2_PASSWORD || '',
    },
  };

  const rootDir = path.resolve(__dirname, '..');
  const screenshotsDir = path.join(rootDir, 'screenshots');
  const reportsDir = path.join(rootDir, 'reports');

  console.log('============================================================');
  console.log('CTI Guard — Selenium WebDriver E2E + Excel Analysis Runner');
  console.log(`Target URL : ${baseUrl}`);
  console.log(`API Base   : ${apiBaseUrl}`);
  console.log(`Browser    : ${browser} (${flags.headless ? 'headless' : 'visible'})`);
  console.log(`Create QA  : ${createQaUsers}`);
  console.log('============================================================');

  const driver = await createDriver({ browser, headless: flags.headless });
  const runner = new TestRunner({ driver, screenshotsDir });

  let accountsInfo = [];
  try {
    const out = await runE2ESuite({ driver, runner, config });
    accountsInfo = out.accountsInfo || [];
  } finally {
    await driver.quit().catch(() => {});
  }

  const summary = runner.getSummary();
  const reportPath = await generateExcelReport({
    reportsDir,
    summary,
    results: runner.results,
    rbacMatrix: runner.rbacMatrix,
    accountsInfo,
    meta: { baseUrl, apiBaseUrl, browser, headless: flags.headless },
  });

  console.log('============================================================');
  console.log(`Total   : ${summary.total}`);
  console.log(`Passed  : ${summary.passed}`);
  console.log(`Failed  : ${summary.failed}`);
  console.log(`Skipped : ${summary.skipped}`);
  console.log(`Rate    : ${summary.passRate}%`);
  console.log(`Excel   : ${reportPath}`);
  console.log('============================================================');

  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Selenium E2E Runner Fatal Error:', err);
  process.exit(1);
});
