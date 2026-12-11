const { captureScreenshot } = require('./appiumDriver');

class SkipTestError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SkipTestError';
  }
}

class TestRunner {
  constructor(environment = {}) {
    this.results = [];
    this.rbacMatrix = [];
    this.accounts = [];
    this.passedCases = [];
    this.quiet = false;
    this.driver = null;
    this.environment = {
      startedAt: new Date().toISOString(),
      ...environment,
    };
  }

  setDriver(driver) {
    this.driver = driver;
  }

  setEnvironment(patch) {
    Object.assign(this.environment, patch);
  }

  addRbacRow(row) {
    this.rbacMatrix.push(row);
  }

  addAccount(account) {
    this.accounts.push(account);
  }

  async runCase({ id, module, title, role = 'System', priority = 'P1', expected = '' }, fn) {
    const startMs = Date.now();
    const startedAt = new Date(startMs).toISOString();
    let status = 'PASS';
    let actual = '';
    let error = '';
    let screenshot = '';

    try {
      const outcome = await fn();
      if (typeof outcome === 'string') {
        actual = outcome;
      } else if (outcome && typeof outcome === 'object') {
        actual = outcome.actual || 'Verified successfully';
        screenshot = outcome.screenshot || '';
      } else {
        actual = 'Verified successfully';
      }
      this.passedCases.push({
        meta: { id, module, title, role, priority, expected },
        fn,
      });
      if (!this.quiet) {
        console.log(`  [PASS] ${id} - ${title}`);
      }
    } catch (err) {
      if (err instanceof SkipTestError || err?.name === 'SkipTestError') {
        status = 'SKIPPED';
        actual = err.message;
        console.log(`  [SKIP] ${id} - ${title}: ${err.message}`);
      } else {
        status = 'FAIL';
        error = err?.message || String(err);
        actual = `Failed: ${error}`;
        screenshot = err?.screenshot || '';
        if (!screenshot && this.driver) {
          screenshot = await captureScreenshot(this.driver, `fail_${id}`);
        }
        console.error(`  [FAIL] ${id} - ${title}: ${error}`);
      }
    }

    const endMs = Date.now();
    const durationMs = endMs - startMs;
    const finishedAt = new Date(endMs).toISOString();

    this.results.push({
      id,
      module,
      title,
      role,
      priority,
      status,
      durationMs,
      startedAt,
      finishedAt,
      expected,
      actual,
      error,
      screenshot,
    });
  }

  finish() {
    this.environment.finishedAt = new Date().toISOString();
    const startEpoch = Date.parse(this.environment.startedAt) || Date.now();
    const endEpoch = Date.parse(this.environment.finishedAt) || Date.now();
    this.environment.totalDurationMs = Math.max(0, endEpoch - startEpoch);

    const total = this.results.length;
    const passed = this.results.filter((r) => r.status === 'PASS').length;
    const failed = this.results.filter((r) => r.status === 'FAIL').length;
    const skipped = this.results.filter((r) => r.status === 'SKIPPED').length;
    return { total, passed, failed, skipped };
  }
}

module.exports = { TestRunner, SkipTestError };
