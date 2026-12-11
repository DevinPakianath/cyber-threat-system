const fs = require('fs');
const path = require('path');
const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const edge = require('selenium-webdriver/edge');

async function createDriver({ browser = 'chrome', headless = false } = {}) {
  let builder = new Builder();

  if (browser === 'edge') {
    const options = new edge.Options();
    if (headless) {
      options.addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage');
    }
    options.addArguments('--window-size=1440,900');
    builder = builder.forBrowser('MicrosoftEdge').setEdgeOptions(options);
  } else {
    const options = new chrome.Options();
    if (headless) {
      options.addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage');
    }
    options.addArguments('--window-size=1440,900', '--disable-gpu');
    builder = builder.forBrowser('chrome').setChromeOptions(options);
  }

  const driver = await builder.build();
  await driver.manage().setTimeouts({ implicit: 2000, pageLoad: 45000, script: 20000 });
  return driver;
}

async function waitForVisible(driver, locator, timeout = 15000) {
  const el = await driver.wait(until.elementLocated(locator), timeout);
  await driver.wait(until.elementIsVisible(el), timeout);
  return el;
}

async function saveScreenshot(driver, screenshotsDir, name) {
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }
  const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filePath = path.join(screenshotsDir, `${safeName}.png`);
  const base64 = await driver.takeScreenshot();
  fs.writeFileSync(filePath, base64, 'base64');
  return filePath;
}

async function apiProbe(apiBaseUrl, token, method, endpoint, body = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${apiBaseUrl}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  return {
    status: res.status,
    message: data?.message || null,
    data,
  };
}

module.exports = {
  By,
  until,
  createDriver,
  waitForVisible,
  saveScreenshot,
  apiProbe,
};
