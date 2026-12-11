const { performance } = require('perf_hooks');

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarizeLatencies(latencies) {
  if (!latencies.length) {
    return { count: 0, minMs: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 };
  }
  const sorted = [...latencies].sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < sorted.length; i += 1) sum += sorted[i];
  return {
    count: sorted.length,
    minMs: Number(sorted[0].toFixed(2)),
    avgMs: Number((sum / sorted.length).toFixed(2)),
    p50Ms: Number(percentile(sorted, 50).toFixed(2)),
    p95Ms: Number(percentile(sorted, 95).toFixed(2)),
    p99Ms: Number(percentile(sorted, 99).toFixed(2)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
  };
}

async function runBaselineLoad({
  baseUrl,
  vus = 100,
  durationSeconds = 60,
  timeoutMs = 10000,
  thinkTimeMs = 100,
  targets = [],
}) {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const activeTargets =
    targets.length > 0 ? targets : [{ name: 'GET /health', method: 'GET', path: '/health', headers: {} }];

  const allLatencies = [];
  const perEndpoint = new Map();
  const perSecond = new Map();

  for (const t of activeTargets) {
    perEndpoint.set(t.name, {
      name: t.name,
      method: t.method,
      path: t.path,
      latencies: [],
      ok2xx: 0,
      err4xx: 0,
      err5xx: 0,
      netErr: 0,
    });
  }

  let totalOk = 0;
  let total4xx = 0;
  let total5xx = 0;
  let totalNetErr = 0;

  const startWall = performance.now();
  const endWall = startWall + durationSeconds * 1000;

  function recordSecond(secIdx, elapsedMs, isError) {
    const bucket = perSecond.get(secIdx) || {
      second: secIdx,
      requests: 0,
      errors: 0,
      latencies: [],
    };
    bucket.requests += 1;
    if (isError) bucket.errors += 1;
    bucket.latencies.push(elapsedMs);
    perSecond.set(secIdx, bucket);
  }

  async function virtualUserWorker(vuIndex) {
    let step = vuIndex;
    while (performance.now() < endWall) {
      const target = activeTargets[step % activeTargets.length];
      step += 1;

      const epStats = perEndpoint.get(target.name);
      const reqStart = performance.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      let isError = false;
      try {
        const res = await fetch(`${cleanBase}${target.path}`, {
          method: target.method || 'GET',
          headers: target.headers || {},
          signal: controller.signal,
        });
        // Drain body so connection is reused cleanly
        await res.arrayBuffer();
        const latency = performance.now() - reqStart;

        allLatencies.push(latency);
        epStats.latencies.push(latency);

        if (res.status >= 200 && res.status < 400) {
          totalOk += 1;
          epStats.ok2xx += 1;
        } else if (res.status >= 400 && res.status < 500) {
          total4xx += 1;
          epStats.err4xx += 1;
          isError = true;
        } else {
          total5xx += 1;
          epStats.err5xx += 1;
          isError = true;
        }

        const secIdx = Math.min(
          durationSeconds,
          Math.max(1, Math.ceil((performance.now() - startWall) / 1000))
        );
        recordSecond(secIdx, latency, isError);
      } catch {
        const latency = performance.now() - reqStart;
        totalNetErr += 1;
        epStats.netErr += 1;
        allLatencies.push(latency);
        epStats.latencies.push(latency);

        const secIdx = Math.min(
          durationSeconds,
          Math.max(1, Math.ceil((performance.now() - startWall) / 1000))
        );
        recordSecond(secIdx, latency, true);
      } finally {
        clearTimeout(timer);
      }

      if (thinkTimeMs > 0 && performance.now() < endWall) {
        await new Promise((r) => setTimeout(r, thinkTimeMs));
      }
    }
  }

  const workers = [];
  for (let i = 0; i < vus; i += 1) {
    workers.push(virtualUserWorker(i));
  }
  await Promise.all(workers);

  const actualDurationSec = Math.max(0.001, (performance.now() - startWall) / 1000);
  const totalRequests = allLatencies.length;
  const overallLatency = summarizeLatencies(allLatencies);
  const rps = Number((totalRequests / actualDurationSec).toFixed(2));
  const totalErrors = total4xx + total5xx + totalNetErr;
  const errorRatePct = totalRequests
    ? Number(((totalErrors / totalRequests) * 100).toFixed(2))
    : 0;

  const endpointRows = [...perEndpoint.values()].map((ep) => {
    const s = summarizeLatencies(ep.latencies);
    return {
      name: ep.name,
      totalRequests: s.count,
      rps: Number((s.count / actualDurationSec).toFixed(2)),
      minMs: s.minMs,
      avgMs: s.avgMs,
      p95Ms: s.p95Ms,
      maxMs: s.maxMs,
      ok2xx: ep.ok2xx,
      err4xx: ep.err4xx,
      err5xx: ep.err5xx,
      netErr: ep.netErr,
    };
  });

  const timelineRows = [...perSecond.values()]
    .sort((a, b) => a.second - b.second)
    .map((b) => {
      const s = summarizeLatencies(b.latencies);
      return {
        second: b.second,
        requests: b.requests,
        rps: b.requests,
        avgMs: s.avgMs,
        minMs: s.minMs,
        maxMs: s.maxMs,
        errors: b.errors,
      };
    });

  return {
    config: {
      baseUrl: cleanBase,
      vus,
      durationSeconds,
      actualDurationSec: Number(actualDurationSec.toFixed(2)),
      thinkTimeMs,
      timeoutMs,
      startedAt: new Date(Date.now() - actualDurationSec * 1000).toISOString(),
      finishedAt: new Date().toISOString(),
    },
    summary: {
      totalRequests,
      rps,
      ok2xx: totalOk,
      err4xx: total4xx,
      err5xx: total5xx,
      netErr: totalNetErr,
      totalErrors,
      errorRatePct,
      ...overallLatency,
    },
    endpointRows,
    timelineRows,
  };
}

module.exports = { runBaselineLoad };
