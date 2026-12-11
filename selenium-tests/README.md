# CTI Guard — Selenium E2E Test Suite & Excel Analysis Reporter

Standalone Node.js Selenium WebDriver test suite for end-to-end verification of the CTI Guard React web application, generating formatted multi-sheet Excel (`.xlsx`) QA reports.

## Folder Structure

```text
selenium-tests/
├── .env.example                 # Template configuration (copy to .env)
├── .gitignore                   # Excludes .env, node_modules, reports/*.xlsx, screenshots/*.png
├── package.json
├── reports/                     # Generated Excel (.xlsx) analysis workbooks
├── screenshots/                 # Captured screenshots on milestones and failures
└── src/
    ├── helpers/
    │   ├── driver.js            # Chrome/Edge WebDriver builder, waits, screenshots, API probes
    │   └── testRunner.js        # Test case runner, timings, and RBAC matrix collector
    ├── reports/
    │   └── excelReport.js       # Multi-sheet ExcelJS report generator
    ├── tests/
    │   └── e2eSuite.js          # 20 E2E scenarios across Public, Admin, Manager, Employee & Security
    └── runE2E.js                # CLI runner
```

## Setup

1. Install dependencies:
   ```powershell
   cd "d:\cyber threat system\selenium-tests"
   npm install
   ```
2. Create `.env` from `.env.example` (never commit `.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
   Configure `ADMIN_EMAIL` / `ADMIN_PASSWORD` (or use `--interactive-admin` to sign in manually in Chrome without storing your Admin password in `.env`).

## Run Commands

- **Interactive Admin Login (safest — type Admin password directly in Chrome):**
  ```powershell
  npm run test:interactive-admin
  ```
- **Headless E2E (using credentials from `.env`):**
  ```powershell
  npm run test:headless
  ```
- **Read-Only Smoke + Existing Accounts (no user creation):**
  ```powershell
  npm run test:read-only
  ```
- **Full Run with Visible Chrome:**
  ```powershell
  npm test
  ```

## Excel Analysis Report (`reports/*.xlsx`)

Each run generates a timestamped `.xlsx` workbook containing 5 sheets:
1. **Executive Summary** — Formula-backed KPI totals, Pass Rate %, Target URLs, browser info, and run duration.
2. **Detailed Test Cases** — Test ID, Module, Role, Scenario, Steps, Expected vs Actual Result, Status (`PASS`/`FAIL`/`SKIPPED`), Duration (ms), Screenshot path, and Error details.
3. **Module Analysis** — Dynamic `COUNTIFS` / `SUM` / Pass Rate % breakdown by functional module.
4. **Role & RBAC Matrix** — Cross-role permission summary across Admin, Manager, Employee, and Unauthenticated requests.
5. **Test Accounts Summary** — Records test accounts exercised while keeping Admin passwords protected (`[PROTECTED — NEVER RECORDED]`).
