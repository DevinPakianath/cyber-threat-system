const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { runBaselineLoad } = require('./loadEngine');
const { generateLoadExcelReport } = require('./excelReport');

function parseNumberArg(name, fallback) {
  const prefix = `--${name}=`;
  const match = process.argv.find((a) => a.startsWith(prefix));
  if (!match) return fallback;
  const val = Number(match.slice(prefix.length));
  return Number.isFinite(val) && val > 0 ? val : fallback;
}

async function resolveTargets(baseUrl, email, password) {
  const targets = [{ name: 'GET /health', method: 'GET', path: '/health', headers: {} }];

  if (email && password) {
    try {
      const loginRes = await fetch(`${baseUrl.replace(/\/$/, '')}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await loginRes.json().catch(() => null);
      if (loginRes.ok && data?.token) {
        const authHeader = { Authorization: `Bearer ${data.token}` };
        targets.push(
          { name: 'GET /api/logs/my', method: 'GET', path: '/api/logs/my', headers: authHeader },
          { name: 'GET /api/auth/me', method: 'GET', path: '/api/auth/me', headers: authHeader }
        );
        console.log('Authenticated read-only targets enabled (single login performed).');
      } else {
        console.log('Optional login did not return a token; running /health load target only.');
      }
    } catch {
      console.log('Optional login failed; running /health load target only.');
    }
  }

  return targets;
}

async function main() {
  const baseUrl = process.env.TARGET_BASE_URL || 'https://cyber-threat-system-2.onrender.com';
  const vus = parseNumberArg('vus', Number(process.env.VUS || 100));
  const durationSeconds = parseNumberArg(
    'duration',
    Number(process.env.DURATION_SECONDS || 60)
  );
  const thinkTimeMs = parseNumberArg('think', Number(process.env.THINK_TIME_MS || 100));
  const timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS || 10000);

  console.log('============================================================');
  console.log('CTI GUARD — BASELINE / LOAD TEST RUNNER');
  console.log(`Target: ${baseUrl}`);
  console.log(`Profile: ${vus} virtual users continuously for ${durationSeconds}s`);
  console.log('============================================================');

  const targets = await resolveTargets(baseUrl, process.env.TEST_EMAIL, process.env.TEST_PASSWORD);
  const reportData = await runBaselineLoad({
    baseUrl,
    vus,
    durationSeconds,
    timeoutMs,
    thinkTimeMs,
    targets,
  });

  const reportsDir = path.resolve(__dirname, '../reports');
  const xlsxPath = await generateLoadExcelReport(reportData, reportsDir);

  const s = reportData.summary;
  console.log('------------------------------------------------------------');
  console.log(`Total Requests : ${s.totalRequests}`);
  console.log(`Requests / Sec : ${s.rps} req/sec`);
  console.log(`Response Time  : Avg=${s.avgMs}ms | Min=${s.minMs}ms | P95=${s.p95Ms}ms | Max=${s.maxMs}ms`);
  console.log(`Status Counts  : 2xx=${s.ok2xx} | 4xx=${s.err4xx} | 5xx=${s.err5xx} | NetErr=${s.netErr}`);
  console.log(`Error Rate     : ${s.errorRatePct}%`);
  console.log(`Excel Report   : ${xlsxPath}`);
  console.log('============================================================');
}

main().catch((err) => {
  console.error('Fatal load test error:', err);
  process.exit(1);
});
