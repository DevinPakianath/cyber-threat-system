# CTI Guard — Appium Android E2E Test Suite

Automated end-to-end **Appium (UiAutomator2 + WebdriverIO)** test suite in **Node.js** for the CTI Guard Android application (`com.ctiguard.app`), with multi-sheet **Excel (`.xlsx`) analysis reporting** via `exceljs`.

## Folder Structure

- `src/runMobileE2E.js` — CLI runner (ADB preflight, optional auto-start Appium server, session lifecycle, Excel report export)
- `src/tests/mobileE2ESuite.js` — 16 end-to-end test cases (`MOB-01` through `MOB-16`) covering APK/API readiness, Sign-In-Only launch, Admin, Manager, and Employee workflows & RBAC
- `src/helpers/appiumDriver.js` — ADB detection, Appium server launcher, WebdriverIO Android driver, UiAutomator2 selectors, screenshots, and API probe helper
- `src/helpers/testRunner.js` — Test runner, timing, `SkipTestError`, and RBAC matrix collector
- `src/reports/excelReport.js` — 5-sheet ExcelJS workbook generator (`Executive Summary`, `Detailed Test Cases`, `Module Analysis`, `Role & RBAC Matrix`, `Test Accounts Summary`)
- `reports/` — Generated `.xlsx` reports (ignored by Git)
- `screenshots/` — Failure/checkpoint `.png` screenshots (ignored by Git)

## Prerequisites

1. **Install Node dependencies** (already done if `node_modules/` exists):
   ```powershell
   cd "D:\cyber threat system\appium-tests"
   npm install
   ```
2. **Install the Appium UiAutomator2 driver** (one-time):
   ```powershell
   npm run appium:driver
   ```
3. **Connect an Android device or start an Android Emulator** and verify:
   ```powershell
   adb devices
   ```
4. **Configure local credentials** (never commit `.env`):
   Copy `.env.example` to `.env` and fill in `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `MANAGER_EMAIL`, `MANAGER_PASSWORD`, `EMPLOYEE_EMAIL`, and `EMPLOYEE_PASSWORD`.

## Running Tests

### Full E2E Run (with connected Android device or emulator)
```powershell
cd "D:\cyber threat system\appium-tests"
npm run test:e2e
```

### Preflight & Excel Report Verification (no Android device required)
Runs `MOB-01` through `MOB-03` (APK + Render `/health` + API 401 RBAC checks), marks device UI cases `SKIPPED`, and generates a complete `.xlsx` report in `reports/`:
```powershell
cd "D:\cyber threat system\appium-tests"
npm run test:preflight
```
