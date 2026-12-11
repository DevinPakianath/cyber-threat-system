const fs = require('fs');
const path = require('path');

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateHtmlReport(runner, summary, outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const htmlPath = path.join(outputDir, `CTI_Guard_Mobile_Appium_Report_${stamp}.html`);
  const summaryJsonPath = path.join(outputDir, `CTI_Guard_Mobile_Appium_Summary_${stamp}.json`);

  const env = runner.environment || {};
  const results = runner.results || [];
  const executed = summary.passed + summary.failed;
  const passRate = executed > 0 ? ((summary.passed / executed) * 100).toFixed(1) : '0.0';

  const rowsHtml = results
    .map((r) => {
      const badgeClass =
        r.status === 'PASS' ? 'pass' : r.status === 'FAIL' ? 'fail' : 'skip';
      return `<tr>
        <td><code>${escapeHtml(r.id)}</code></td>
        <td>${escapeHtml(r.module)}</td>
        <td>${escapeHtml(r.title)}</td>
        <td>${escapeHtml(r.role)}</td>
        <td><span class="badge ${badgeClass}">${escapeHtml(r.status)}</span></td>
        <td>${escapeHtml(r.durationMs)} ms</td>
        <td>${escapeHtml(r.actual || '')}</td>
        <td>${escapeHtml(r.error || '-')}</td>
        <td>${escapeHtml(r.screenshot || '-')}</td>
      </tr>`;
    })
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CTI Guard — Appium Android E2E Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 24px; background: #0f172a; color: #e2e8f0; }
    h1 { margin: 0 0 8px; font-size: 22px; }
    .meta { color: #94a3b8; font-size: 13px; margin-bottom: 20px; }
    .kpis { display: grid; grid-template-columns: repeat(5, minmax(120px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 14px; }
    .card .label { font-size: 12px; color: #94a3b8; text-transform: uppercase; }
    .card .val { font-size: 24px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; background: #1e293b; border-radius: 8px; overflow: hidden; font-size: 13px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #334155; text-align: left; vertical-align: top; }
    th { background: #0b1220; color: #cbd5e1; font-weight: 600; }
    .badge { padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 11px; }
    .pass { background: #14532d; color: #86efac; }
    .fail { background: #7f1d1d; color: #fca5a5; }
    .skip { background: #78350f; color: #fde68a; }
  </style>
</head>
<body>
  <h1>CTI Guard — Android Appium E2E Test Report</h1>
  <div class="meta">
    Mode: ${escapeHtml(env.executionMode)} | ADB: ${escapeHtml(env.adbDevices)} | APK: ${escapeHtml(env.apkStatus)} | Started: ${escapeHtml(env.startedAt)} | Finished: ${escapeHtml(env.finishedAt)}
  </div>
  <div class="kpis">
    <div class="card"><div class="label">Total</div><div class="val">${summary.total}</div></div>
    <div class="card"><div class="label">Passed</div><div class="val" style="color:#86efac">${summary.passed}</div></div>
    <div class="card"><div class="label">Failed</div><div class="val" style="color:#fca5a5">${summary.failed}</div></div>
    <div class="card"><div class="label">Skipped</div><div class="val" style="color:#fde68a">${summary.skipped}</div></div>
    <div class="card"><div class="label">Executed Pass %</div><div class="val">${passRate}%</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Case ID</th>
        <th>Module</th>
        <th>Scenario</th>
        <th>Role</th>
        <th>Status</th>
        <th>Duration</th>
        <th>Observation</th>
        <th>Error</th>
        <th>Screenshot</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;

  fs.writeFileSync(htmlPath, html, 'utf8');
  fs.writeFileSync(
    summaryJsonPath,
    JSON.stringify(
      {
        summary: { ...summary, executedPassRatePct: Number(passRate) },
        environment: env,
      },
      null,
      2
    ),
    'utf8'
  );

  return { htmlPath, summaryJsonPath };
}

module.exports = { generateHtmlReport };
