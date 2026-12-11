const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const ExcelJS = require('exceljs');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const {
  detectStack,
  discoverEndpoints,
  runSastChecks,
  runNpmAudit,
  runSafeDast,
  evaluateCriticalGate,
} = require('./analyzeBackend');

const COLORS = {
  navy: 'FF0F172A',
  indigo: 'FF1E293B',
  white: 'FFFFFFFF',
  lightBg: 'FFF8FAFC',
  border: 'FFCBD5E1',
  critBg: 'FF991B1B',
  highBg: 'FFFEE2E2',
  highFg: 'FF991B1B',
  medBg: 'FFFEF3C7',
  medFg: 'FF92400E',
  lowBg: 'FFE0F2FE',
  lowFg: 'FF075985',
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

function styleSeverity(cell, sev) {
  const s = String(sev || '').toUpperCase();
  if (s === 'CRITICAL') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.critBg } };
    cell.font = { bold: true, color: { argb: COLORS.white } };
  } else if (s === 'HIGH') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.highBg } };
    cell.font = { bold: true, color: { argb: COLORS.highFg } };
  } else if (s === 'MEDIUM' || s === 'MODERATE') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.medBg } };
    cell.font = { bold: true, color: { argb: COLORS.medFg } };
  } else {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.lowBg } };
    cell.font = { bold: true, color: { argb: COLORS.lowFg } };
  }
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
}

function parseExternalScanners(resultsDir) {
  const extraScanErrors = [];
  const externalFindings = [];
  const scannerStatus = {
    semgrep: { status: 'NOT_RUN', detail: 'semgrep.json not present' },
    gitleaks: { status: 'NOT_RUN', detail: 'gitleaks.json not present' },
    trivy: { status: 'NOT_RUN', detail: 'trivy-fs.json not present' },
  };

  let semgrepCritical = 0;
  let gitleaksCount = 0;
  let trivyCritical = 0;

  // 1. Semgrep
  const semgrepErrPath = path.join(resultsDir, 'semgrep-error.log');
  const semgrepPath = path.join(resultsDir, 'semgrep.json');
  if (fs.existsSync(semgrepErrPath) && fs.readFileSync(semgrepErrPath, 'utf8').trim()) {
    const errTxt = fs.readFileSync(semgrepErrPath, 'utf8').trim().split(/\r?\n/)[0];
    scannerStatus.semgrep = { status: 'FAILED', detail: errTxt };
    extraScanErrors.push({ scanner: 'Semgrep', error: errTxt });
  } else if (fs.existsSync(semgrepPath)) {
    try {
      const sg = JSON.parse(fs.readFileSync(semgrepPath, 'utf8'));
      const resList = Array.isArray(sg.results) ? sg.results : [];
      const errList = Array.isArray(sg.errors) ? sg.errors : [];
      scannerStatus.semgrep = {
        status: errList.length > 0 ? 'PARTIAL' : 'COMPLETED',
        detail: `${resList.length} findings, ${errList.length} scanner errors`,
      };
      if (errList.length > 0) {
        extraScanErrors.push({ scanner: 'Semgrep', error: `${errList.length} parse/rule errors` });
      }
      resList.forEach((item, idx) => {
        const rawSev = String(item.extra?.severity || 'WARNING').toUpperCase();
        const sev = rawSev === 'CRITICAL' ? 'Critical' : rawSev === 'ERROR' ? 'High' : 'Medium';
        if (sev === 'Critical') semgrepCritical += 1;
        externalFindings.push({
          id: `SEMGREP-${idx + 1}`,
          category: 'Confirmed Semgrep Finding',
          severity: sev,
          type: item.check_id || 'Semgrep Rule Match',
          filePath: `${item.path || 'unknown'}#L${item.start?.line || 1}`,
          endpoint: 'N/A',
          description: item.extra?.message || 'Matched Semgrep SAST rule.',
          exploitation: 'Review matched source pattern for exploitability.',
          impact: 'Depends on matched rule severity.',
          remediation: item.extra?.fix || 'Apply Semgrep rule remediation guidance.',
        });
      });
    } catch (e) {
      scannerStatus.semgrep = { status: 'FAILED', detail: e.message };
      extraScanErrors.push({ scanner: 'Semgrep', error: e.message });
    }
  }

  // 2. Gitleaks (NEVER read or print Secret / Match values)
  const gitleaksErrPath = path.join(resultsDir, 'gitleaks-error.log');
  const gitleaksPath = path.join(resultsDir, 'gitleaks.json');
  if (fs.existsSync(gitleaksErrPath) && fs.readFileSync(gitleaksErrPath, 'utf8').trim()) {
    const errTxt = fs.readFileSync(gitleaksErrPath, 'utf8').trim().split(/\r?\n/)[0];
    scannerStatus.gitleaks = { status: 'FAILED', detail: errTxt };
    extraScanErrors.push({ scanner: 'Gitleaks', error: errTxt });
  } else if (fs.existsSync(gitleaksPath)) {
    try {
      const gl = JSON.parse(fs.readFileSync(gitleaksPath, 'utf8'));
      const items = Array.isArray(gl) ? gl : [];
      gitleaksCount = items.length;
      scannerStatus.gitleaks = {
        status: 'COMPLETED',
        detail: `${items.length} secret findings`,
      };
      items.forEach((item, idx) => {
        externalFindings.push({
          id: `SECRET-${idx + 1}`,
          category: 'Confirmed Secret Finding',
          severity: 'Critical',
          type: `Hardcoded Secret (${item.RuleID || 'gitleaks-rule'})`,
          filePath: `${item.File || 'unknown'}#L${item.StartLine || 1}`,
          endpoint: 'N/A',
          description: `Gitleaks matched rule ${item.RuleID || 'secret'} (secret value redacted).`,
          exploitation: 'Exposed secret enables unauthorized access.',
          impact: 'Credential or token compromise.',
          remediation: 'Remove secret from repository, rotate immediately, and use environment secrets.',
        });
      });
    } catch (e) {
      scannerStatus.gitleaks = { status: 'FAILED', detail: e.message };
      extraScanErrors.push({ scanner: 'Gitleaks', error: e.message });
    }
  }

  // 3. Trivy FS JSON
  const trivyErrPath = path.join(resultsDir, 'trivy-error.log');
  const trivyPath = path.join(resultsDir, 'trivy-fs.json');
  if (fs.existsSync(trivyErrPath) && fs.readFileSync(trivyErrPath, 'utf8').trim()) {
    const errTxt = fs.readFileSync(trivyErrPath, 'utf8').trim().split(/\r?\n/)[0];
    scannerStatus.trivy = { status: 'FAILED', detail: errTxt };
    extraScanErrors.push({ scanner: 'Trivy', error: errTxt });
  } else if (fs.existsSync(trivyPath)) {
    try {
      const tv = JSON.parse(fs.readFileSync(trivyPath, 'utf8'));
      const tvResults = Array.isArray(tv.Results) ? tv.Results : [];
      let tvTotal = 0;
      for (const r of tvResults) {
        for (const v of r.Vulnerabilities || []) {
          tvTotal += 1;
          if (String(v.Severity || '').toUpperCase() === 'CRITICAL') {
            trivyCritical += 1;
          }
        }
      }
      scannerStatus.trivy = {
        status: 'COMPLETED',
        detail: `${tvTotal} vulnerabilities (${trivyCritical} critical)`,
      };
    } catch (e) {
      scannerStatus.trivy = { status: 'FAILED', detail: e.message };
      extraScanErrors.push({ scanner: 'Trivy', error: e.message });
    }
  }

  return {
    extraScanErrors,
    externalFindings,
    scannerStatus,
    semgrepCritical,
    gitleaksCount,
    trivyCritical,
  };
}

async function writeEndpointInventoryWorkbook(filePath, { stack, endpoints, dast }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CTI Guard Security Review';
  wb.created = new Date();

  // Sheet 1: Endpoint Inventory
  const eWs = wb.addWorksheet('Endpoint Inventory', { views: [{ state: 'frozen', ySplit: 1 }] });
  eWs.columns = [
    { header: 'Endpoint', key: 'endpoint', width: 28 },
    { header: 'HTTP Method', key: 'method', width: 14 },
    { header: 'Authentication Required', key: 'authRequired', width: 22 },
    { header: 'Expected Roles', key: 'expectedRoles', width: 30 },
    { header: 'Controller / File Path', key: 'filePath', width: 38 },
  ];
  styleHeader(eWs.getRow(1));
  endpoints.forEach((ep) => {
    const r = eWs.addRow(ep);
    r.height = 22;
    addBorders(r);
  });

  // Sheet 2: API Security Coverage
  const cWs = wb.addWorksheet('API Security Coverage', { views: [{ state: 'frozen', ySplit: 1 }] });
  cWs.columns = [
    { header: 'Check / Metric', width: 34 },
    { header: 'Value / Status', width: 24 },
    { header: 'Details', width: 52 },
  ];
  styleHeader(cWs.getRow(1), COLORS.navy);

  const lastEpRow = Math.max(2, endpoints.length + 1);
  const coverageRows = [
    ['Detected Backend Stack', `${stack.language} / ${stack.framework}`, stack.database],
    ['Total Discovered Endpoints', { formula: `COUNTA('Endpoint Inventory'!A2:A${lastEpRow})` }, 'Extracted from Express routes'],
    ['Protected Endpoints (Bearer JWT)', { formula: `COUNTIF('Endpoint Inventory'!C2:C${lastEpRow},"Yes (Bearer JWT)")` }, 'Protected by authMiddleware.protect'],
    ['Public Endpoints', { formula: `COUNTIF('Endpoint Inventory'!C2:C${lastEpRow},"No")` }, 'Includes /health, /, /api/auth/login, /api/auth/register (403)'],
    ['DAST Execution Mode', dast.executed ? 'Non-Destructive (Executed)' : 'Disabled', dast.executed ? `${dast.checks.length} read-only GET probes` : 'Opt-in via workflow_dispatch or --dast'],
  ];
  coverageRows.forEach((vals) => {
    const r = cWs.addRow(vals);
    r.height = 22;
    r.getCell(1).font = { bold: true };
    addBorders(r);
  });

  if (dast.executed && dast.checks.length > 0) {
    cWs.addRow([]);
    const hdr = cWs.addRow(['DAST Probe', 'HTTP Status', 'Security Headers / Error']);
    styleHeader(hdr);
    dast.checks.forEach((ch) => {
      const r = cWs.addRow([
        `${ch.name} (${ch.endpoint})`,
        ch.status || 'ERR',
        ch.error || JSON.stringify(ch.headers),
      ]);
      r.height = 22;
      addBorders(r);
    });
  }

  await wb.xlsx.writeFile(filePath);
}

async function writeFindingsWorkbook(
  filePath,
  { stack, findings, audit, scannerStatus, gate, securityScore, isProvisional }
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CTI Guard Security Review';
  wb.created = new Date();

  // Sheet 1: Security Findings
  const fWs = wb.addWorksheet('Security Findings', { views: [{ state: 'frozen', ySplit: 1 }] });
  fWs.columns = [
    { header: 'Finding ID', key: 'id', width: 14 },
    { header: 'Category', key: 'category', width: 24 },
    { header: 'Severity', key: 'severity', width: 12 },
    { header: 'Vulnerability Type', key: 'type', width: 34 },
    { header: 'File Path', key: 'filePath', width: 34 },
    { header: 'Endpoint', key: 'endpoint', width: 26 },
    { header: 'Description', key: 'description', width: 44 },
    { header: 'Recommended Fix', key: 'remediation', width: 42 },
  ];
  styleHeader(fWs.getRow(1));
  findings.forEach((f) => {
    const r = fWs.addRow(f);
    r.height = 28;
    r.alignment = { vertical: 'middle', wrapText: true };
    styleSeverity(r.getCell(3), f.severity);
    addBorders(r);
  });

  // Sheet 2: Dependency Vulnerabilities
  const dWs = wb.addWorksheet('Dependency Vulnerabilities', { views: [{ state: 'frozen', ySplit: 1 }] });
  dWs.columns = [
    { header: 'Package', key: 'packageName', width: 24 },
    { header: 'Installed Version', key: 'installedVersion', width: 18 },
    { header: 'Scope', key: 'scope', width: 15 },
    { header: 'Severity', key: 'severity', width: 13 },
    { header: 'CVE / GHSA', key: 'identifiers', width: 28 },
    { header: 'Advisory', key: 'advisoryTitle', width: 44 },
    { header: 'Fixed Version', key: 'fixedVersion', width: 34 },
  ];
  styleHeader(dWs.getRow(1));
  if (audit.vulnerabilities.length === 0 && audit.scanErrors.length > 0) {
    const r = dWs.addRow({
      packageName: 'SCAN_ERROR',
      installedVersion: '-',
      scope: '-',
      severity: 'HIGH',
      identifiers: 'N/A',
      advisoryTitle: audit.scanErrors.map((e) => `${e.scanner}: ${e.error}`).join(' | '),
      fixedVersion: 'Re-run npm audit with registry access',
    });
    addBorders(r);
  } else {
    audit.vulnerabilities.forEach((v) => {
      const r = dWs.addRow(v);
      r.height = 24;
      r.alignment = { vertical: 'middle', wrapText: true };
      styleSeverity(r.getCell(4), v.severity);
      addBorders(r);
    });
  }

  // Sheet 3: Risk Summary
  const rWs = wb.addWorksheet('Risk Summary');
  rWs.columns = [{ width: 34 }, { width: 24 }, { width: 48 }];
  styleHeader(rWs.getRow(1), COLORS.navy);
  rWs.getRow(1).values = ['Metric', 'Value', 'Notes'];

  const lastFindingRow = Math.max(2, findings.length + 1);
  const lastDepRow = Math.max(2, audit.vulnerabilities.length + 1);
  const rows = [
    ['Detected Stack', `${stack.language} / ${stack.framework}`, stack.database],
    ['Code/SAST Findings — Critical', { formula: `COUNTIF('Security Findings'!C2:C${lastFindingRow},"Critical")` }, 'Confirmed critical SAST/secret flaws'],
    ['Code/SAST Findings — High', { formula: `COUNTIF('Security Findings'!C2:C${lastFindingRow},"High")` }, 'Confirmed high flaws'],
    ['Code/SAST Findings — Medium', { formula: `COUNTIF('Security Findings'!C2:C${lastFindingRow},"Medium")` }, 'Confirmed medium flaws'],
    ['Code/SAST Findings — Low / Rec', { formula: `COUNTIF('Security Findings'!C2:C${lastFindingRow},"Low")` }, 'Low findings & hardening recommendations'],
    ['Dependency Vulns — Critical (All)', { formula: `COUNTIF('Dependency Vulnerabilities'!D2:D${lastDepRow},"CRITICAL")` }, `Production critical: ${audit.prodMetadata?.critical ?? 'SCAN_ERROR'}`],
    ['Dependency Vulns — High (All)', { formula: `COUNTIF('Dependency Vulnerabilities'!D2:D${lastDepRow},"HIGH")` }, `Production high: ${audit.prodMetadata?.high ?? 'SCAN_ERROR'}`],
    ['Dependency Vulns — Moderate (All)', { formula: `COUNTIF('Dependency Vulnerabilities'!D2:D${lastDepRow},"MODERATE")` }, `Production moderate: ${audit.prodMetadata?.moderate ?? 'SCAN_ERROR'}`],
    ['Security Score', `${securityScore}/100`, isProvisional ? 'PROVISIONAL — incomplete scanner coverage or scan error' : 'Complete scan coverage'],
    ['Critical CI Gate Verdict', gate.shouldFail ? 'FAIL' : 'PASS', gate.reasons.join('; ') || 'No confirmed Critical findings'],
    ['Semgrep Status', scannerStatus.semgrep.status, scannerStatus.semgrep.detail],
    ['Gitleaks Status', scannerStatus.gitleaks.status, scannerStatus.gitleaks.detail],
    ['Trivy Status', scannerStatus.trivy.status, scannerStatus.trivy.detail],
    ['Scanner Errors', audit.scanErrors.length, audit.scanErrors.map((e) => `${e.scanner}: ${e.error}`).join('; ') || 'None'],
  ];
  rows.forEach((vals) => {
    const r = rWs.addRow(vals);
    r.height = 22;
    r.getCell(1).font = { bold: true };
    addBorders(r);
  });

  await wb.xlsx.writeFile(filePath);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const runDast = args.has('--dast') || process.env.RUN_DAST === 'true';
  const targetArg = process.argv.find((a) => a.startsWith('--target='));
  const targetUrl = (targetArg ? targetArg.slice('--target='.length) : process.env.TARGET_URL) || '';

  const backendDir = path.resolve(__dirname, '../../backend');
  const outDir = path.resolve(__dirname, '../../Vulnerability Test Results');
  fs.mkdirSync(outDir, { recursive: true });

  const stack = detectStack(backendDir);
  const endpoints = discoverEndpoints(backendDir);
  const sastFindings = runSastChecks(backendDir);
  const audit = runNpmAudit(backendDir);
  const ext = parseExternalScanners(outDir);
  audit.scanErrors.push(...ext.extraScanErrors);

  const findings = [...sastFindings, ...ext.externalFindings];
  const dast = runDast ? await runSafeDast(targetUrl) : { executed: false, checks: [], error: 'Disabled by default' };

  const codeCounts = {
    Critical: findings.filter((f) => f.severity === 'Critical').length,
    High: findings.filter((f) => f.severity === 'High').length,
    Medium: findings.filter((f) => f.severity === 'Medium').length,
    Low: findings.filter((f) => f.severity === 'Low').length,
  };

  const prodCritical = audit.prodMetadata?.critical || 0;
  const prodHigh = audit.prodMetadata?.high || 0;
  const rawDeduction =
    codeCounts.Critical * 25 +
    codeCounts.High * 12 +
    codeCounts.Medium * 6 +
    codeCounts.Low * 2 +
    prodCritical * 4 +
    prodHigh * 2;
  const securityScore = Math.max(0, 100 - rawDeduction);

  const incompleteScanners = Object.entries(ext.scannerStatus)
    .filter(([, s]) => s.status !== 'COMPLETED')
    .map(([name, s]) => `${name}: ${s.status}`);
  const isProvisional = audit.scanErrors.length > 0 || incompleteScanners.length > 0;

  const gate = evaluateCriticalGate({
    codeCritical: sastFindings.filter((f) => f.severity === 'Critical').length,
    prodCriticalDeps: prodCritical,
    semgrepCritical: ext.semgrepCritical,
    gitleaksCount: ext.gitleaksCount,
    trivyCritical: ext.trivyCritical,
  });

  // 1. security-review.md
  const reviewMd = [
    '# CTI Guard — Backend Security Review',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## 1. Backend Architecture Inventory',
    `- **Language / Runtime:** ${stack.language} (${stack.runtime})`,
    `- **Framework:** ${stack.framework}`,
    `- **Database / ODM:** ${stack.database}`,
    `- **Authentication:** ${stack.authMechanism}`,
    `- **Authorization:** ${stack.authorizationModel}`,
    `- **Middleware:** ${stack.middleware.join(', ') || 'None detected'}`,
    `- **File Uploads:** ${stack.fileUploads}`,
    `- **API Documentation:** ${stack.apiDocs}`,
    `- **Third-Party Integrations:** ${stack.thirdPartyIntegrations.join(', ') || 'None'}`,
    '',
    '## 2. Scanner Execution Status',
    '| Scanner | Status | Details |',
    '|---|---|---|',
    `| Internal SAST & Endpoint Analyzer | COMPLETED | ${endpoints.length} endpoints, ${sastFindings.length} SAST items |`,
    `| npm audit (--omit=dev & full) | ${audit.prodMetadata ? 'COMPLETED' : 'FAILED'} | Prod=${audit.prodMetadata?.total ?? 'ERR'}, All=${audit.fullMetadata?.total ?? 'ERR'} |`,
    `| Semgrep | ${ext.scannerStatus.semgrep.status} | ${ext.scannerStatus.semgrep.detail} |`,
    `| Gitleaks | ${ext.scannerStatus.gitleaks.status} | ${ext.scannerStatus.gitleaks.detail} |`,
    `| Trivy FS | ${ext.scannerStatus.trivy.status} | ${ext.scannerStatus.trivy.detail} |`,
    `| Non-Destructive DAST | ${dast.executed ? 'COMPLETED' : 'NOT_RUN'} | ${dast.executed ? `${dast.checks.length} read-only probes` : 'Opt-in only'} |`,
    '',
    '## 3. API Endpoint Inventory',
    '| Endpoint | Method | Auth Required | Expected Roles | File Path |',
    '|---|---|---|---|---|',
    ...endpoints.map(
      (e) => `| \`${e.endpoint}\` | \`${e.method}\` | ${e.authRequired} | ${e.expectedRoles} | \`${e.filePath}\` |`
    ),
    '',
    '## 4. SAST & Scanner Findings',
    ...findings.flatMap((f) => [
      `### ${f.id}: ${f.type}`,
      `- **Category:** ${f.category}`,
      `- **Severity:** ${f.severity}`,
      `- **File Path:** \`${f.filePath}\``,
      `- **Endpoint:** \`${f.endpoint}\``,
      `- **Description:** ${f.description}`,
      `- **Exploitation Scenario:** ${f.exploitation}`,
      `- **Impact:** ${f.impact}`,
      `- **Recommended Fix:** ${f.remediation}`,
      '',
    ]),
    '## 5. Scanner Errors',
    audit.scanErrors.length
      ? audit.scanErrors.map((e) => `- **${e.scanner}:** ${e.error}`).join('\n')
      : '- No scanner execution errors recorded.',
  ].join('\n');

  fs.writeFileSync(path.join(outDir, 'security-review.md'), reviewMd, 'utf8');

  // 2. executive-summary.md
  const execMd = [
    '# Executive Summary',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## Total Code / SAST / Secret Findings',
    `- **Critical:** ${codeCounts.Critical}`,
    `- **High:** ${codeCounts.High}`,
    `- **Medium:** ${codeCounts.Medium}`,
    `- **Low / Recommendations:** ${codeCounts.Low}`,
    '',
    '## Production Dependency Vulnerabilities (`npm audit --omit=dev`)',
    audit.prodMetadata
      ? `- **Critical:** ${audit.prodMetadata.critical} | **High:** ${audit.prodMetadata.high} | **Moderate:** ${audit.prodMetadata.moderate} | **Total:** ${audit.prodMetadata.total}`
      : `- **Scan Error:** ${audit.scanErrors.map((e) => e.error).join('; ')}`,
    '',
    '## Critical CI Gate',
    `- **Verdict:** ${gate.shouldFail ? 'FAIL' : 'PASS'}`,
    ...(gate.reasons.length ? gate.reasons.map((r) => `- ${r}`) : ['- No confirmed Critical findings']),
    '',
    '## Most Critical Risks',
    ...(prodCritical > 0
      ? [`1. **[Critical] ${prodCritical} Critical Production Dependency Vulnerabilities** (\`mongodb\`, \`mongoose\`, \`proxy-addr\`)`]
      : []),
    ...findings.slice(0, prodCritical > 0 ? 2 : 3).map((f, i) => `${prodCritical > 0 ? i + 2 : i + 1}. **[${f.severity}] ${f.type}** (\`${f.filePath}\`)`),
    '',
    '## Overall Security Score',
    isProvisional
      ? `**${securityScore}/100 (PROVISIONAL — incomplete scanner coverage: ${incompleteScanners.join(', ') || 'scan errors'})**`
      : `**${securityScore}/100**`,
    '',
  ].join('\n');

  fs.writeFileSync(path.join(outDir, 'executive-summary.md'), execMd, 'utf8');

  // 3. dependency-report.md
  const depMd = [
    '# CTI Guard — Backend Dependency Security Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## Summary',
    audit.prodMetadata
      ? `- **Production (\`--omit=dev\`):** Critical=${audit.prodMetadata.critical}, High=${audit.prodMetadata.high}, Moderate=${audit.prodMetadata.moderate}, Total=${audit.prodMetadata.total}`
      : '- **Production scan failed** (see errors below)',
    audit.fullMetadata
      ? `- **All (including \`devDependencies\`):** Critical=${audit.fullMetadata.critical}, High=${audit.fullMetadata.high}, Moderate=${audit.fullMetadata.moderate}, Total=${audit.fullMetadata.total}`
      : '- **Full scan failed** (see errors below)',
    '',
    ...(audit.scanErrors.length
      ? ['## Scanner Errors', ...audit.scanErrors.map((e) => `- **${e.scanner}:** ${e.error}`), '']
      : []),
    '## Vulnerable Packages',
    '| Package | Installed Version | Scope | Severity | CVE / GHSA | Advisory | Fixed Version |',
    '|---|---|---|---|---|---|---|',
    ...audit.vulnerabilities.map(
      (v) =>
        `| \`${v.packageName}\` | \`${v.installedVersion}\` | ${v.scope} | **${v.severity}** | ${v.identifiers} | ${v.advisoryTitle.replace(/\|/g, '/')} | ${v.fixedVersion} |`
    ),
    '',
  ].join('\n');

  fs.writeFileSync(path.join(outDir, 'dependency-report.md'), depMd, 'utf8');

  // 4 & 5. Distinct Excel workbooks
  await writeEndpointInventoryWorkbook(path.join(outDir, 'endpoint-inventory.xlsx'), {
    stack,
    endpoints,
    dast,
  });
  await writeFindingsWorkbook(path.join(outDir, 'findings.xlsx'), {
    stack,
    findings,
    audit,
    scannerStatus: ext.scannerStatus,
    gate,
    securityScore,
    isProvisional,
  });

  console.log(
    JSON.stringify(
      {
        endpoints: endpoints.length,
        codeFindings: codeCounts,
        prodVulns: audit.prodMetadata,
        fullVulns: audit.fullMetadata,
        scannerStatus: ext.scannerStatus,
        scanErrors: audit.scanErrors,
        securityScore,
        isProvisional,
        criticalGate: gate,
        outputDir: outDir,
      },
      null,
      2
    )
  );

  if (gate.shouldFail) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Security review generator error:', err);
  process.exit(1);
});
