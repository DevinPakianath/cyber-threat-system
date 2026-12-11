const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync, spawn } = require('child_process');
const { remote } = require('webdriverio');

function resolveAdbPath() {
  const localSdkAdb = path.join(
    process.env.LOCALAPPDATA || '',
    'Android',
    'Sdk',
    'platform-tools',
    'adb.exe'
  );
  if (localSdkAdb && fs.existsSync(localSdkAdb)) {
    return localSdkAdb;
  }
  if (process.env.ANDROID_HOME) {
    const bin = process.platform === 'win32' ? 'adb.exe' : 'adb';
    const sdkAdb = path.join(process.env.ANDROID_HOME, 'platform-tools', bin);
    if (fs.existsSync(sdkAdb)) return sdkAdb;
  }
  return 'adb';
}

function getConnectedDevices() {
  const adb = resolveAdbPath();
  try {
    const out = execFileSync(adb, ['devices'], { encoding: 'utf8', timeout: 10000 });
    const lines = out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('List of devices') && !l.startsWith('*'));
    return lines
      .map((line) => {
        const [serial, state] = line.split(/\s+/);
        return { serial, state };
      })
      .filter((d) => d.serial && d.state === 'device');
  } catch {
    return [];
  }
}

function collectEmulatorDiagnostics(serial) {
  const adb = resolveAdbPath();
  const baseArgs = serial ? ['-s', serial] : [];
  const getProp = (prop) => {
    try {
      return execFileSync(adb, [...baseArgs, 'shell', 'getprop', prop], {
        encoding: 'utf8',
        timeout: 5000,
      }).trim();
    } catch {
      return 'Unknown';
    }
  };

  return {
    androidVersion: getProp('ro.build.version.release'),
    sdkLevel: getProp('ro.build.version.sdk'),
    deviceModel: getProp('ro.product.model'),
    abi: getProp('ro.product.cpu.abi'),
  };
}

function isPortListening(host, port) {
  return new Promise((resolve) => {
    const req = http.get({ host, port, path: '/status', timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function startAppiumServerIfNeeded(host, port) {
  if (await isPortListening(host, port)) {
    return null;
  }

  const rootDir = path.resolve(__dirname, '../..');
  const logPath = path.join(rootDir, 'appium.log');
  const logFd = fs.openSync(logPath, 'a');
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const child = spawn(npxCmd, ['appium', '--address', host, '--port', String(port)], {
    cwd: rootDir,
    stdio: ['ignore', logFd, logFd],
    detached: false,
    shell: process.platform === 'win32',
  });

  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    if (await isPortListening(host, port)) {
      return child;
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  try {
    child.kill();
  } catch {
    // ignore cleanup error
  }
  throw new Error(`Appium server failed to start on ${host}:${port} within 25s`);
}

async function createAndroidDriver(config) {
  const apkAbsPath = path.resolve(__dirname, '../..', config.appPath);
  if (!fs.existsSync(apkAbsPath)) {
    throw new Error(`APK not found at ${apkAbsPath}`);
  }

  const capabilities = {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': config.deviceName || 'Android Emulator',
    'appium:app': apkAbsPath,
    'appium:appPackage': config.appPackage || 'com.ctiguard.app',
    'appium:appActivity': config.appActivity || 'com.ctiguard.app.MainActivity',
    'appium:autoGrantPermissions': true,
    'appium:noReset': Boolean(config.noReset),
    'appium:newCommandTimeout': 180,
  };

  if (config.udid) {
    capabilities['appium:udid'] = config.udid;
  }

  return remote({
    hostname: config.appiumHost || '127.0.0.1',
    port: Number(config.appiumPort || 4723),
    path: '/',
    logLevel: 'error',
    capabilities,
  });
}

async function findFirst(driver, selectors, timeoutMs = 15000) {
  const list = Array.isArray(selectors) ? selectors : [selectors];
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    for (const selector of list) {
      try {
        const el = await driver.$(selector);
        if (await el.isDisplayed()) {
          return el;
        }
      } catch {
        // try next selector
      }
    }
    await driver.pause(400);
  }

  throw new Error(`Element not found/visible within ${timeoutMs}ms: ${list.join(' | ')}`);
}

async function tap(driver, selectors, timeoutMs = 15000) {
  const el = await findFirst(driver, selectors, timeoutMs);
  await el.click();
  return el;
}

async function typeText(driver, selectors, value, timeoutMs = 15000) {
  const el = await findFirst(driver, selectors, timeoutMs);
  await el.click();
  try {
    await el.clearValue();
  } catch {
    // ignore if clearValue not supported on custom input
  }
  await el.setValue(value);
  return el;
}

async function isDisplayed(driver, selectors, timeoutMs = 4000) {
  try {
    await findFirst(driver, selectors, timeoutMs);
    return true;
  } catch {
    return false;
  }
}

async function scrollDown(driver) {
  try {
    const size = await driver.getWindowSize();
    const startX = Math.floor(size.width * 0.5);
    const startY = Math.floor(size.height * 0.78);
    const endY = Math.floor(size.height * 0.25);
    await driver.performActions([
      {
        type: 'pointer',
        id: 'finger1',
        parameters: { pointerType: 'touch' },
        actions: [
          { type: 'pointerMove', duration: 0, x: startX, y: startY },
          { type: 'pointerDown', button: 0 },
          { type: 'pause', duration: 150 },
          { type: 'pointerMove', duration: 450, x: startX, y: endY },
          { type: 'pointerUp', button: 0 },
        ],
      },
    ]);
    await driver.releaseActions();
  } catch {
    // non-fatal scroll fallback
  }
}

async function captureScreenshot(driver, name) {
  if (!driver) return '';
  const dir = path.resolve(__dirname, '../../screenshots');
  fs.mkdirSync(dir, { recursive: true });
  const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filePath = path.join(dir, `${safeName}.png`);
  try {
    await driver.saveScreenshot(filePath);
    return path.relative(path.resolve(__dirname, '../..'), filePath).replace(/\\/g, '/');
  } catch {
    return '';
  }
}

async function apiRequest(baseUrl, method, endpoint, { token, body } = {}) {
  const url = `${baseUrl.replace(/\/$/, '')}${endpoint}`;
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, ok: response.ok, data };
}

module.exports = {
  resolveAdbPath,
  getConnectedDevices,
  collectEmulatorDiagnostics,
  isPortListening,
  startAppiumServerIfNeeded,
  createAndroidDriver,
  findFirst,
  tap,
  typeText,
  isDisplayed,
  scrollDown,
  captureScreenshot,
  apiRequest,
};
