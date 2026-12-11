const { saveScreenshot } = require('./driver');

class TestRunner {
  constructor({ driver, screenshotsDir }) {
    this.driver = driver;
    this.screenshotsDir = screenshotsDir;
    this.results = [];
    this.rbacMatrix = [];
    this.startedAt = new Date();
  }

  async runCase({ id, moduleName, role, scenario, steps, expected, fn, captureScreenshot = false }) {
    const startMs = Date.now();
    const timestamp = new Date().toISOString();
    let status = 'PASS';
    let actual = '';
    let errorDetails = '';
    let screenshotPath = '';

    try {
      const outcome = await fn();
      if (outcome && outcome.skipped) {
        status = 'SKIPPED';
        actual = outcome.reason || 'Skipped by configuration';
      } else {
        actual = typeof outcome === 'string' ? outcome : outcome?.actual || 'Verified successfully';
        if (captureScreenshot && this.driver) {
          screenshotPath = await saveScreenshot(this.driver, this.screenshotsDir, `${id}_pass`);
        }
      }
    } catch (err) {
      status = 'FAIL';
      errorDetails = err?.message || String(err);
      actual = `Failed: ${errorDetails}`;
      if (this.driver) {
        try {
          screenshotPath = await saveScreenshot(this.driver, this.screenshotsDir, `${id}_fail`);
        } catch {
          // Ignore screenshot capture failure if browser closed
        }
      }
    }

    const durationMs = Date.now() - startMs;
    const record = {
      id,
      moduleName,
      role,
      scenario,
      steps,
      expected,
      actual,
      status,
      durationMs,
      timestamp,
      screenshotPath,
      errorDetails,
    };
    this.results.push(record);
    console.log(`[${status}] ${id} | ${moduleName} | ${scenario} (${durationMs}ms)`);
    return record;
  }

  recordRbacCheck({ feature, admin = 'N/A', manager = 'N/A', employee = 'N/A', unauthenticated = 'N/A', notes = '' }) {
    this.rbacMatrix.push({ feature, admin, manager, employee, unauthenticated, notes });
  }

  getSummary() {
    const total = this.results.length;
    const passed = this.results.filter((r) => r.status === 'PASS').length;
    const failed = this.results.filter((r) => r.status === 'FAIL').length;
    const skipped = this.results.filter((r) => r.status === 'SKIPPED').length;
    const executed = passed + failed;
    const passRate = executed > 0 ? Number(((passed / executed) * 100).toFixed(2)) : 0;
    const totalDurationMs = Date.now() - this.startedAt.getTime();

    return {
      total,
      passed,
      failed,
      skipped,
      passRate,
      totalDurationMs,
      startedAt: this.startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
    };
  }
}

module.exports = { TestRunner };
