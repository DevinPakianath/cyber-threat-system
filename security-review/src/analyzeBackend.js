const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function listSourceFiles(rootDir, exts = ['.js', '.ts', '.py', '.java', '.go', '.php', '.rb', '.cs']) {
  const results = [];
  const skipDirs = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '__tests__', 'android', 'ios']);

  function walk(dir) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (skipDirs.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && exts.includes(path.extname(entry.name).toLowerCase())) {
        results.push(full);
      }
    }
  }

  walk(rootDir);
  return results;
}

function detectStack(backendDir) {
  const pkgPath = path.join(backendDir, 'package.json');
  const pkg = readJsonSafe(pkgPath);

  if (pkg) {
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    const framework = deps['@nestjs/core']
      ? 'NestJS'
      : deps.express
      ? `Express (${deps.express})`
      : deps.fastify
      ? `Fastify (${deps.fastify})`
      : 'Node.js';
    const db = deps.mongoose
      ? `MongoDB (Mongoose ${deps.mongoose})`
      : deps.pg || deps.sequelize
      ? 'PostgreSQL / SQL'
      : 'Unknown';
    const auth = deps.jsonwebtoken
      ? `JWT (jsonwebtoken ${deps.jsonwebtoken})`
      : deps.passport
      ? 'Passport'
      : 'Custom / Unknown';

    const middleware = [];
    if (deps.helmet) middleware.push(`helmet (${deps.helmet})`);
    if (deps.cors) middleware.push(`cors (${deps.cors})`);
    if (deps['express-rate-limit']) middleware.push(`express-rate-limit (${deps['express-rate-limit']})`);
    if (deps.bcrypt || deps.bcryptjs) middleware.push(`bcrypt (${deps.bcrypt || deps.bcryptjs})`);

    return {
      language: 'JavaScript (Node.js)',
      runtime: pkg.engines?.node || 'Node.js',
      framework,
      apiArchitecture: 'REST JSON API',
      database: db,
      authMechanism: auth,
      authorizationModel: 'Role-Based Access Control (RBAC: admin / manager / employee)',
      apiDocs: deps['swagger-ui-express'] || deps['swagger-jsdoc'] ? 'Swagger / OpenAPI' : 'None detected',
      fileUploads: deps.multer || deps.busboy ? 'Detected' : 'None detected',
      sessionHandling: 'Stateless Bearer JWT (no server-side session store)',
      middleware,
      thirdPartyIntegrations: deps.axios ? ['ip-api.com via axios'] : [],
      dependenciesCount: Object.keys(pkg.dependencies || {}).length,
      devDependenciesCount: Object.keys(pkg.devDependencies || {}).length,
    };
  }

  if (fs.existsSync(path.join(backendDir, 'pom.xml')) || fs.existsSync(path.join(backendDir, 'build.gradle'))) {
    return {
      language: 'Java / Kotlin',
      framework: 'Spring Boot (detected)',
      apiArchitecture: 'REST API',
      database: 'Inspect application.properties/yml',
      authMechanism: 'Inspect SecurityConfig',
      authorizationModel: 'Inspect @PreAuthorize / SecurityFilterChain',
      apiDocs: 'Inspect OpenAPI/Swagger',
      fileUploads: 'Inspect MultipartFile',
      sessionHandling: 'Inspect SessionCreationPolicy',
      middleware: [],
      thirdPartyIntegrations: [],
      dependenciesCount: 0,
      devDependenciesCount: 0,
    };
  }

  if (fs.existsSync(path.join(backendDir, 'requirements.txt')) || fs.existsSync(path.join(backendDir, 'pyproject.toml'))) {
    return {
      language: 'Python',
      framework: 'Django / Flask / FastAPI (detected)',
      apiArchitecture: 'REST API',
      database: 'Inspect settings / models',
      authMechanism: 'Inspect auth middleware',
      authorizationModel: 'Inspect decorators / permissions',
      apiDocs: 'Inspect OpenAPI / drf-spectacular',
      fileUploads: 'Inspect UploadFile / FileField',
      sessionHandling: 'Inspect session/JWT config',
      middleware: [],
      thirdPartyIntegrations: [],
      dependenciesCount: 0,
      devDependenciesCount: 0,
    };
  }

  return {
    language: 'Unknown',
    framework: 'Unknown',
    apiArchitecture: 'REST API',
    database: 'Unknown',
    authMechanism: 'Unknown',
    authorizationModel: 'Unknown',
    apiDocs: 'None detected',
    fileUploads: 'None detected',
    sessionHandling: 'Unknown',
    middleware: [],
    thirdPartyIntegrations: [],
    dependenciesCount: 0,
    devDependenciesCount: 0,
  };
}

function discoverEndpoints(backendDir) {
  const endpoints = [];
  const serverFile = path.join(backendDir, 'server.js');
  const mountMap = new Map();

  if (fs.existsSync(serverFile)) {
    const serverSrc = fs.readFileSync(serverFile, 'utf8');
    const varToFile = new Map();
    for (const m of serverSrc.matchAll(/const\s+(\w+)\s*=\s*require\(["'](\.[^"']+)["']\)/g)) {
      varToFile.set(m[1], m[2].replace(/^\.\//, '') + '.js');
    }
    for (const m of serverSrc.matchAll(/app\.use\(\s*["']([^"']+)["']\s*,\s*(\w+)\s*\)/g)) {
      const routeRel = varToFile.get(m[2]);
      if (routeRel) {
        mountMap.set(routeRel.replace(/\\/g, '/'), m[1]);
      }
    }
    for (const m of serverSrc.matchAll(/app\.(get|post|put|patch|delete)\(\s*["']([^"']+)["']/g)) {
      endpoints.push({
        endpoint: m[2],
        method: m[1].toUpperCase(),
        authRequired: 'No',
        expectedRoles: 'Public',
        filePath: 'backend/server.js',
      });
    }
  }

  const routesDir = path.join(backendDir, 'routes');
  if (fs.existsSync(routesDir)) {
    for (const file of fs.readdirSync(routesDir)) {
      if (!file.endsWith('.js')) continue;
      const rel = `routes/${file}`;
      const prefix = mountMap.get(rel) || '';
      const src = fs.readFileSync(path.join(routesDir, file), 'utf8');

      const routerProtectAll = /router\.use\(\s*protect\s*\)/.test(src);
      const routerRolesMatch = src.match(/router\.use\(\s*authorizeRoles\(([^)]+)\)\s*\)/);
      const routerRoles = routerRolesMatch
        ? routerRolesMatch[1].replace(/["'\s]/g, '').split(',').filter(Boolean).join(', ')
        : '';

      const lines = src.split(/\r?\n/);
      lines.forEach((line, idx) => {
        const m = line.match(/router\.(get|post|put|patch|delete)\(\s*["']([^"']+)["'](.*)/);
        if (!m) return;
        const method = m[1].toUpperCase();
        const subPath = m[2] === '/' ? '' : m[2];
        const fullPath = `${prefix}${subPath}` || '/';
        const rest = m[3] || '';

        const hasProtect = routerProtectAll || /\bprotect\b/.test(rest);
        const rolesMatch = rest.match(/authorizeRoles\(([^)]+)\)/);
        const roles = rolesMatch
          ? rolesMatch[1].replace(/["'\s]/g, '').split(',').filter(Boolean).join(', ')
          : routerRoles || (hasProtect ? 'admin, manager, employee' : 'Public');

        endpoints.push({
          endpoint: fullPath,
          method,
          authRequired: hasProtect ? 'Yes (Bearer JWT)' : 'No',
          expectedRoles: roles,
          filePath: `backend/${rel}#L${idx + 1}`,
        });
      });
    }
  }

  return endpoints;
}

function findLine(src, regex) {
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if (regex.test(lines[i])) return i + 1;
  }
  return 1;
}

function runSastChecks(backendDir) {
  const findings = [];
  const authMwPath = path.join(backendDir, 'middleware', 'authMiddleware.js');
  const authCtrlPath = path.join(backendDir, 'controllers', 'authController.js');
  const authRoutesPath = path.join(backendDir, 'routes', 'authRoutes.js');
  const geoPath = path.join(backendDir, 'services', 'geoService.js');
  const validatePath = path.join(backendDir, 'middleware', 'validate.js');

  // 1. JWT revocation / isActive re-check
  if (fs.existsSync(authMwPath)) {
    const src = fs.readFileSync(authMwPath, 'utf8');
    if (src.includes('jwt.verify') && !src.includes('User.findById') && !src.includes('isActive')) {
      findings.push({
        id: 'SAST-01',
        category: 'Confirmed Vulnerability',
        severity: 'Medium',
        type: 'Missing Session / Token Revocation Check on Deactivated Accounts',
        filePath: 'backend/middleware/authMiddleware.js#L13-L19',
        endpoint: 'All JWT-protected endpoints',
        description:
          'protect() validates JWT signature and expiration via jwt.verify() without checking current User.isActive status or a tokenVersion in MongoDB. Deactivated users or accounts after an admin password reset retain valid API access until the 24h JWT expires.',
        exploitation:
          'An employee or manager deactivated by an administrator continues querying /api/logs or /api/users using a previously issued JWT until token expiration.',
        impact: 'Delayed revocation of access for compromised or deactivated accounts (up to 24h window).',
        remediation:
          'Add a lightweight tokenVersion or isActive check in protect() (or short-lived access tokens + refresh token rotation).',
      });
    }
  }

  // 2. Plaintext HTTP geolocation call
  if (fs.existsSync(geoPath)) {
    const src = fs.readFileSync(geoPath, 'utf8');
    const ln = findLine(src, /http:\/\/ip-api\.com/);
    if (/http:\/\/ip-api\.com/.test(src)) {
      findings.push({
        id: 'SAST-02',
        category: 'Confirmed Vulnerability',
        severity: 'Medium',
        type: 'Cleartext HTTP External API Request',
        filePath: `backend/services/geoService.js#L${ln}`,
        endpoint: 'POST /api/auth/login (outbound)',
        description:
          'getLocation() sends user IP addresses over unencrypted HTTP (http://ip-api.com/json/${ip}) instead of HTTPS.',
        exploitation:
          'An on-path network attacker between the backend host and ip-api.com can observe client IP lookups or spoof geolocation responses to manipulate LoginLog location data.',
        impact: 'Exposure of client IP metadata in transit and potential integrity tampering of geolocation logs.',
        remediation: 'Switch to an HTTPS geolocation provider (or ip-api Pro over TLS) and validate response fields.',
      });
    }
  }

  // 3. Missing rate limiter & input type validation on PUT /api/auth/password
  if (fs.existsSync(authRoutesPath) && fs.existsSync(authCtrlPath)) {
    const routeSrc = fs.readFileSync(authRoutesPath, 'utf8');
    const ctrlSrc = fs.readFileSync(authCtrlPath, 'utf8');
    const routeLn = findLine(routeSrc, /\/password/);
    const ctrlLn = findLine(ctrlSrc, /const changePassword/);

    if (/router\.put\(\s*["']\/password["']\s*,\s*protect\s*,\s*changePassword/.test(routeSrc)) {
      findings.push({
        id: 'SAST-03',
        category: 'Confirmed Vulnerability',
        severity: 'Medium',
        type: 'Missing Rate Limiting & Type Validation on Password Change',
        filePath: `backend/routes/authRoutes.js#L${routeLn}; backend/controllers/authController.js#L${ctrlLn}`,
        endpoint: 'PUT /api/auth/password',
        description:
          'PUT /api/auth/password has no express-rate-limit middleware and changePassword() checks newPassword.length < 8 without verifying typeof currentPassword === "string" && typeof newPassword === "string".',
        exploitation:
          'With a captured JWT, an attacker can rapidly brute-force currentPassword without throttling, or submit non-string JSON types (e.g., array/object) to trigger unexpected type errors.',
        impact: 'Weakens protection against current-password guessing on stolen sessions and missing strict type validation.',
        remediation:
          'Apply a dedicated rate limiter on PUT /api/auth/password and enforce typeof === "string" checks for currentPassword and newPassword.',
      });
    }
  }

  // 4. Account status enumeration before bcrypt.compare
  if (fs.existsSync(authCtrlPath)) {
    const src = fs.readFileSync(authCtrlPath, 'utf8');
    const isActiveIdx = src.indexOf('user.isActive === false');
    const bcryptIdx = src.indexOf('bcrypt.compare');
    if (isActiveIdx !== -1 && bcryptIdx !== -1 && isActiveIdx < bcryptIdx) {
      const ln = findLine(src, /user\.isActive === false/);
      findings.push({
        id: 'SAST-04',
        category: 'Confirmed Vulnerability',
        severity: 'Low',
        type: 'Account Status Enumeration Before Password Verification',
        filePath: `backend/controllers/authController.js#L${ln}`,
        endpoint: 'POST /api/auth/login',
        description:
          'login() checks user.isActive === false and returns HTTP 403 ("Account is deactivated...") before running bcrypt.compare().',
        exploitation:
          'An unauthenticated caller can probe email addresses to distinguish deactivated valid accounts (HTTP 403) from non-existent accounts (HTTP 400).',
        impact: 'Minor account enumeration and timing discrepancy.',
        remediation:
          'Verify the password with bcrypt.compare() first (or return a uniform 401/403 after password verification) before disclosing deactivation status.',
      });
    }
  }

  // 5. Recommendation: mustChangePassword enforcement
  if (fs.existsSync(authMwPath)) {
    const src = fs.readFileSync(authMwPath, 'utf8');
    if (!src.includes('mustChangePassword')) {
      findings.push({
        id: 'REC-01',
        category: 'Recommendation',
        severity: 'Low',
        type: 'mustChangePassword Flag Enforced Only on Client UI',
        filePath: 'backend/middleware/authMiddleware.js#L13-L22',
        endpoint: 'All protected routes',
        description:
          'mustChangePassword is included in the JWT payload and login JSON response, but backend routes do not block API calls when req.user.mustChangePassword is true.',
        exploitation:
          'A user with a temporary password could call /api/logs/my or /api/users directly with their JWT without first calling PUT /api/auth/password.',
        impact: 'Temporary passwords remain usable for direct API calls until changed in the UI.',
        remediation:
          'Add optional middleware rejecting API calls (except PUT /api/auth/password) with 403 when mustChangePassword is true.',
      });
    }
  }

  // 6. Recommendation: Password complexity & bcrypt 72-byte limit
  if (fs.existsSync(validatePath)) {
    const src = fs.readFileSync(validatePath, 'utf8');
    if (src.includes('password.length < 8') && !src.includes('72')) {
      findings.push({
        id: 'REC-02',
        category: 'Recommendation',
        severity: 'Low',
        type: 'Minimal Password Complexity & Unbounded Bcrypt Input Length',
        filePath: 'backend/middleware/validate.js#L15',
        endpoint: 'POST /api/users, PUT /api/auth/password',
        description:
          'Password validation checks only minimum length (>= 8) without complexity checks or a max length guard (bcrypt truncates inputs over 72 bytes).',
        exploitation: 'Weak 8-character passwords (e.g., "12345678") are accepted when creating users or changing passwords.',
        impact: 'Increased susceptibility to offline cracking if hashes are ever exposed.',
        remediation: 'Enforce upper/lower/digit complexity and cap password length at 72 characters.',
      });
    }
  }

  // Generic SAST pattern sweep across all backend JS files
  const files = listSourceFiles(backendDir, ['.js']);
  for (const fullPath of files) {
    const rel = path.relative(path.dirname(backendDir), fullPath).replace(/\\/g, '/');
    const src = fs.readFileSync(fullPath, 'utf8');
    const lines = src.split(/\r?\n/);

    lines.forEach((line, idx) => {
      if (/\beval\s*\(/.test(line)) {
        findings.push({
          id: `SAST-EVAL-${idx + 1}`,
          category: 'Confirmed Vulnerability',
          severity: 'High',
          type: 'Dynamic Code Execution (eval)',
          filePath: `${rel}#L${idx + 1}`,
          endpoint: 'N/A',
          description: 'Use of eval() detected in backend source code.',
          exploitation: 'Potential arbitrary code execution if user input reaches eval().',
          impact: 'Remote code execution.',
          remediation: 'Remove eval() and use safe structured parsing.',
        });
      }
      if (/mongodb\+srv:\/\/[^"'\s]+:[^"'\s]+@/i.test(line)) {
        findings.push({
          id: `SAST-SECRET-${idx + 1}`,
          category: 'Confirmed Vulnerability',
          severity: 'Critical',
          type: 'Hardcoded MongoDB Credentials',
          filePath: `${rel}#L${idx + 1}`,
          endpoint: 'N/A',
          description: 'Hardcoded MongoDB connection string with embedded credentials detected.',
          exploitation: 'Direct database compromise from source code access.',
          impact: 'Full database exposure.',
          remediation: 'Move credentials to environment variables and rotate immediately.',
        });
      }
    });
  }

  return findings;
}

function runNpmAudit(backendDir) {
  const lock = readJsonSafe(path.join(backendDir, 'package-lock.json')) || {};
  const lockPackages = lock.packages || {};
  const scanErrors = [];
  const vulnerabilities = [];

  function runScope(omitDev) {
    const args = ['audit', '--json'];
    if (omitDev) args.push('--omit=dev');
    try {
      const out = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
        cwd: backendDir,
        encoding: 'utf8',
        timeout: 30000,
        shell: process.platform === 'win32',
      });
      return { ok: true, data: JSON.parse(out) };
    } catch (err) {
      // npm audit exits with code 1 when vulnerabilities are found, putting JSON in stdout
      const stdout = err?.stdout ? String(err.stdout) : '';
      if (stdout.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(stdout);
          if (parsed.error) {
            return { ok: false, error: parsed.error.summary || parsed.error.code || 'npm audit error' };
          }
          return { ok: true, data: parsed };
        } catch (parseErr) {
          return { ok: false, error: parseErr.message };
        }
      }
      return { ok: false, error: err?.message || 'npm audit execution failed' };
    }
  }

  const prodRes = runScope(true);
  const fullRes = runScope(false);

  if (!prodRes.ok) {
    scanErrors.push({ scanner: 'npm audit --omit=dev', error: prodRes.error });
  }
  if (!fullRes.ok) {
    scanErrors.push({ scanner: 'npm audit (all)', error: fullRes.error });
  }

  const prodNames = new Set(Object.keys(prodRes.data?.vulnerabilities || {}));
  const allVulns = fullRes.data?.vulnerabilities || prodRes.data?.vulnerabilities || {};

  for (const [name, info] of Object.entries(allVulns)) {
    const lockEntry = lockPackages[`node_modules/${name}`];
    const installedVersion = lockEntry?.version || info.range || 'unknown';
    const viaItems = Array.isArray(info.via) ? info.via : [];
    const cves = [];
    const titles = [];

    for (const v of viaItems) {
      if (typeof v === 'object' && v !== null) {
        if (v.url) {
          const m = String(v.url).match(/(GHSA-[a-z0-9-]+|CVE-\d{4}-\d+)/i);
          if (m) cves.push(m[1]);
        }
        if (v.title) titles.push(v.title);
      } else if (typeof v === 'string') {
        titles.push(`via ${v}`);
      }
    }

    let fixInfo = 'Fixed version unavailable';
    if (info.fixAvailable && typeof info.fixAvailable === 'object') {
      fixInfo = `${info.fixAvailable.name}@${info.fixAvailable.version}${
        info.fixAvailable.isSemVerMajor ? ' (major)' : ''
      }`;
    } else if (info.fixAvailable === true) {
      fixInfo = 'Fixed version unavailable (npm audit fix available)';
    }

    vulnerabilities.push({
      packageName: name,
      installedVersion,
      scope: prodNames.has(name) ? 'production' : 'devDependency',
      severity: String(info.severity || 'unknown').toUpperCase(),
      identifiers: [...new Set(cves)].join(', ') || 'No CVE/GHSA in advisory',
      advisoryTitle: [...new Set(titles)].slice(0, 3).join(' | ') || 'Advisory listed',
      fixedVersion: fixInfo,
    });
  }

  const sevOrder = { CRITICAL: 0, HIGH: 1, MODERATE: 2, LOW: 3, INFO: 4 };
  vulnerabilities.sort((a, b) => (sevOrder[a.severity] ?? 9) - (sevOrder[b.severity] ?? 9));

  return {
    prodMetadata: prodRes.data?.metadata?.vulnerabilities || null,
    fullMetadata: fullRes.data?.metadata?.vulnerabilities || null,
    vulnerabilities,
    scanErrors,
  };
}

async function runSafeDast(targetUrl) {
  const checks = [];
  if (!targetUrl) {
    return { executed: false, checks, error: 'No target URL supplied' };
  }
  const base = targetUrl.replace(/\/$/, '');

  async function safeFetch(name, pathSuffix, options = {}) {
    try {
      const res = await fetch(`${base}${pathSuffix}`, options);
      const headers = {};
      for (const h of [
        'x-content-type-options',
        'x-frame-options',
        'strict-transport-security',
        'content-security-policy',
        'x-powered-by',
        'access-control-allow-origin',
      ]) {
        const val = res.headers.get(h);
        if (val !== null) headers[h] = val;
      }
      checks.push({ name, endpoint: pathSuffix, status: res.status, headers, error: '' });
    } catch (err) {
      checks.push({ name, endpoint: pathSuffix, status: 0, headers: {}, error: err.message });
    }
  }

  await safeFetch('Health & Security Headers', '/health');
  await safeFetch('Unauthenticated /api/logs', '/api/logs');
  await safeFetch('Unauthenticated /api/logs/my', '/api/logs/my');
  await safeFetch('Unauthenticated /api/users', '/api/users');
  await safeFetch('Invalid JWT Rejection', '/api/logs', {
    headers: { Authorization: 'Bearer invalid.jwt.signature' },
  });
  await safeFetch('CORS Untrusted Origin Check', '/health', {
    headers: { Origin: 'https://untrusted-origin.example' },
  });

  return { executed: true, checks, error: '' };
}

function evaluateCriticalGate({
  codeCritical = 0,
  prodCriticalDeps = 0,
  semgrepCritical = 0,
  gitleaksCount = 0,
  trivyCritical = 0,
}) {
  const reasons = [];
  if (codeCritical > 0) reasons.push(`Confirmed Critical SAST findings: ${codeCritical}`);
  if (prodCriticalDeps > 0) reasons.push(`Critical production dependencies: ${prodCriticalDeps}`);
  if (semgrepCritical > 0) reasons.push(`Confirmed Critical Semgrep findings: ${semgrepCritical}`);
  if (gitleaksCount > 0) reasons.push(`Confirmed Gitleaks secret findings: ${gitleaksCount}`);
  if (trivyCritical > 0) reasons.push(`Confirmed Critical Trivy findings: ${trivyCritical}`);
  return {
    shouldFail: reasons.length > 0,
    reasons,
  };
}

module.exports = {
  detectStack,
  discoverEndpoints,
  runSastChecks,
  runNpmAudit,
  runSafeDast,
  evaluateCriticalGate,
};
