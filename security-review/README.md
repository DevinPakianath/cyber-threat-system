# CTI Guard — Automated Security Review & Report Generator

Stack-adaptive backend security assessment toolkit that generates:
- `Vulnerability Test Results/security-review.md`
- `Vulnerability Test Results/executive-summary.md`
- `Vulnerability Test Results/dependency-report.md`
- `Vulnerability Test Results/endpoint-inventory.xlsx`
- `Vulnerability Test Results/findings.xlsx`

## Local Usage (Read-Only / Non-Destructive)

```powershell
cd "D:\cyber threat system\security-review"
npm install
npm run scan
```

## Optional Non-Destructive DAST (Explicit Opt-In Only)

Never run DAST automatically on push. To run read-only DAST against an explicitly approved target URL:

```powershell
node src/generateReports.js --dast --target=https://cyber-threat-system-2.onrender.com
```
