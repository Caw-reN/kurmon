import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getClientIp, isPrivateOrLoopbackIp } from '../server/utils/clientIp.mjs';
import { verifyPassword, hashPassword } from '../src/utils/auth.js';
import { generateStudentCardToken, verifyStudentCardToken } from '../server/utils/studentCardSecurity.mjs';
import { collectAccountsRequiringRevocation } from '../server/utils/masterAccountAccess.mjs';
import { buildAllowedOrigins, isAllowedOrigin } from '../server/cors.mjs';
import { handleAuthRoutes } from '../server/routes/auth.mjs';
import { handleHikvisionRoutes } from '../server/routes/hikvision.mjs';

test('getClientIp ignores spoofed X-Forwarded-For when TRUST_PROXY is off or socket is public', () => {
  const prevTrust = process.env.TRUST_PROXY;
  try {
    process.env.TRUST_PROXY = 'false';
    const spoofedDirect = {
      headers: { 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '5.6.7.8' },
      socket: { remoteAddress: '203.0.113.10' },
    };
    assert.equal(getClientIp(spoofedDirect), '203.0.113.10');

    process.env.TRUST_PROXY = 'true';
    // Public socket directly hitting backend must NOT trust forwarded headers
    assert.equal(getClientIp(spoofedDirect), '203.0.113.10');

    // Private Docker bridge socket trusts X-Real-IP set by Nginx, not leftmost spoofed XFF
    const viaDockerNginx = {
      headers: { 'x-forwarded-for': '127.0.0.1, 198.51.100.42', 'x-real-ip': '198.51.100.42' },
      socket: { remoteAddress: '::ffff:172.18.0.3' },
    };
    assert.equal(isPrivateOrLoopbackIp('::ffff:172.18.0.3'), true);
    assert.equal(getClientIp(viaDockerNginx), '198.51.100.42');

    // Without X-Real-IP, uses rightmost proxy-appended hop rather than leftmost client spoof
    const viaRightmostXff = {
      headers: { 'x-forwarded-for': '127.0.0.1, 198.51.100.99' },
      socket: { remoteAddress: '127.0.0.1' },
    };
    assert.equal(getClientIp(viaRightmostXff), '198.51.100.99');
  } finally {
    if (prevTrust === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = prevTrust;
  }
});

test('verifyPassword works cleanly with PBKDF2 constant-time comparison', async () => {
  const hash = await hashPassword('RahasiaSekolah2026!');
  assert.equal(await verifyPassword('RahasiaSekolah2026!', hash), true);
  assert.equal(await verifyPassword('RahasiaSekolah2026?', hash), false);
  assert.equal(await verifyPassword('', hash), false);
});

test('studentCardSecurity lazily derives key from process.env.CARD_SECRET_KEY', () => {
  const prev = process.env.CARD_SECRET_KEY;
  try {
    process.env.CARD_SECRET_KEY = 'unit-test-card-secret-key-2026';
    const token = generateStudentCardToken('202601234');
    const verified = verifyStudentCardToken(token);
    assert.equal(verified.valid, true);
    assert.equal(verified.nis, '202601234');

    // Tampering fails GCM auth tag
    const tampered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    assert.equal(verifyStudentCardToken(tampered).valid, false);
  } finally {
    if (prev === undefined) delete process.env.CARD_SECRET_KEY;
    else process.env.CARD_SECRET_KEY = prev;
  }
});

test('security audit patches remain enforced in key routes and frontend helpers', () => {
  const fileHelper = fs.readFileSync('src/utils/fileHelper.js', 'utf8');
  assert.match(fileHelper, /SAFE_BLOB_MIME_ALLOWLIST/);
  assert.match(fileHelper, /base64ToBlobUrl = \(base64Data, forcedType = null\)/);
  assert.match(fileHelper, /isSafeDownloadUrl/);

  const adminRoute = fs.readFileSync('server/routes/administrasi.mjs', 'utf8');
  assert.match(adminRoute, /%PDF-/);
  assert.match(adminRoute, /role \|\| ''\)\.trim\(\)\.toLowerCase\(\) === 'siswa'/);

  const bkPage = fs.readFileSync('src/pages/kedisiplinan/DashboardBPBK.jsx', 'utf8');
  assert.match(bkPage, /escapeHtmlTitle/);

  const pushRoute = fs.readFileSync('server/routes/push.mjs', 'utf8');
  assert.match(pushRoute, /fcm\.googleapis\.com/);
  assert.match(pushRoute, /isTrustedPushHost/);

  const authServer = fs.readFileSync('server/auth-server.mjs', 'utf8');
  assert.match(authServer, /maxOutputLength: maxBytes \+ 1/);
  assert.match(authServer, /ALLOWED_CLIENT_AUDIT_ACTIONS/);
  assert.doesNotMatch(authServer, /include_files/);

  const nginxConf = fs.readFileSync('nginx.conf', 'utf8');
  assert.match(nginxConf, /location \^~ \/api/);
  assert.match(nginxConf, /proxy_set_header X-Forwarded-For \$remote_addr;/);
});

test('collectAccountsRequiringRevocation flags deleted, deactivated, and privilege-changed accounts only', () => {
  const existing = new Map([
    ['g01', { code: 'G01', nip: '19800101', username: 'guru01', name: 'Guru A', role: 'guru', isAdmin: false, isActive: true }],
    ['g02', { code: 'G02', nip: '19800202', username: 'guru02', name: 'Guru B', role: 'guru', isAdmin: true, isActive: true }],
    ['g03', { code: 'G03', nip: '19800303', username: 'guru03', name: 'Guru C', role: 'guru', isAdmin: false, isActive: true }],
    ['g04', { code: 'G04', nip: '19800404', username: 'guru04', name: 'Guru D', role: 'guru', isAdmin: false, isActive: true }],
  ]);

  const incoming = [
    // Unchanged privileges (only name edited) -> must NOT revoke
    { code: 'G01', nip: '19800101', username: 'guru01', name: 'Guru A Updated', role: 'guru', isAdmin: false, isActive: true },
    // Demoted admin -> MUST revoke
    { code: 'G02', nip: '19800202', username: 'guru02', name: 'Guru B', role: 'guru', isAdmin: false, isActive: true },
    // Deactivated -> MUST revoke
    { code: 'G03', nip: '19800303', username: 'guru03', name: 'Guru C', role: 'guru', isAdmin: false, isActive: false },
    // G04 deleted -> MUST revoke
  ];

  const targets = new Set(
    collectAccountsRequiringRevocation(existing, incoming, (item) => String(item.code || '').toLowerCase())
  );

  assert.equal(targets.has('g01'), false);
  assert.equal(targets.has('guru01'), false);
  assert.equal(targets.has('g02'), true);
  assert.equal(targets.has('19800202'), true);
  assert.equal(targets.has('g03'), true);
  assert.equal(targets.has('guru03'), true);
  assert.equal(targets.has('g04'), true);
  assert.equal(targets.has('19800404'), true);

  // With revokeMissing: false (partial student save), missing IDs are not revoked
  const partialTargets = new Set(
    collectAccountsRequiringRevocation(existing, incoming, (item) => String(item.code || '').toLowerCase(), { revokeMissing: false })
  );
  assert.equal(partialTargets.has('g04'), false);
  assert.equal(partialTargets.has('g03'), true);
});

test('CORS denies localhost and LAN origins in production unless explicitly allowlisted', () => {
  const prodEnv = { NODE_ENV: 'production', AUTH_ALLOWED_ORIGINS: 'https://school.smkkg2.sch.id' };
  const prodAllowed = buildAllowedOrigins({ env: prodEnv, frontendPort: 6677 });

  assert.equal(isAllowedOrigin('https://school.smkkg2.sch.id', prodAllowed, { env: prodEnv }), true);
  assert.equal(isAllowedOrigin('http://localhost:6677', prodAllowed, { env: prodEnv }), false);
  assert.equal(isAllowedOrigin('http://192.168.1.50:3000', prodAllowed, { env: prodEnv }), false);
  assert.equal(isAllowedOrigin('http://attacker.local', prodAllowed, { env: prodEnv }), false);

  const devEnv = { NODE_ENV: 'development' };
  const devAllowed = buildAllowedOrigins({ env: devEnv, frontendPort: 6677 });
  assert.equal(isAllowedOrigin('http://localhost:6677', devAllowed, { env: devEnv }), true);
  assert.equal(isAllowedOrigin('http://192.168.1.50:6677', devAllowed, { env: devEnv }), true);
});

test('2FA status reports unsupported and toggle refuses to falsely enable unimplemented 2FA', async () => {
  const makeCtx = (role) => {
    const responses = [];
    const ctx = {
      dbPool: {},
      send: (_req, _res, status, payload) => responses.push({ status, payload }),
      sendDatabaseError: () => {},
      requireAuthenticated: () => ({ id: 'admin', username: 'admin', role }),
      readJsonBody: async () => ({ enabled: true }),
      normalizeServerRole: (r) => String(r || '').toLowerCase(),
      sessions: new Map(),
      getSession: () => null,
      getBearerToken: () => '',
    };
    return { ctx, responses };
  };

  const statusRun = makeCtx('admin');
  await handleAuthRoutes(
    { method: 'GET', headers: {} },
    {},
    new URL('http://localhost/api/auth/2fa/status'),
    statusRun.ctx
  );
  assert.equal(statusRun.responses[0].status, 200);
  assert.equal(statusRun.responses[0].payload.data.is_enabled, false);
  assert.equal(statusRun.responses[0].payload.data.supported, false);

  const toggleAdmin = makeCtx('admin');
  await handleAuthRoutes(
    { method: 'POST', headers: {} },
    {},
    new URL('http://localhost/api/auth/2fa/toggle'),
    toggleAdmin.ctx
  );
  assert.equal(toggleAdmin.responses[0].status, 501);
  assert.equal(toggleAdmin.responses[0].payload.supported, false);

  const toggleGuru = makeCtx('guru');
  await handleAuthRoutes(
    { method: 'POST', headers: {} },
    {},
    new URL('http://localhost/api/auth/2fa/toggle'),
    toggleGuru.ctx
  );
  assert.equal(toggleGuru.responses[0].status, 403);
});

test('change-password rotates the active session token and invalidates old tokens', async () => {
  const oldPassHash = await hashPassword('OldSecret123!');
  const sessions = new Map([
    ['tok-active', { role: 'guru', id: 'g01', username: 'g01', code: 'G01', name: 'Guru Satu', createdAt: 1000 }],
    ['tok-other-device', { role: 'guru', id: 'g01', username: 'g01', code: 'G01', name: 'Guru Satu', createdAt: 900 }],
    ['tok-unrelated', { role: 'guru', id: 'g02', username: 'g02', code: 'G02', name: 'Guru Dua', createdAt: 950 }],
  ]);
  const deletedFromDb = [];
  const revokedCalls = [];
  const responseHeaders = {};
  const responses = [];

  const dbPool = {
    query: async (sql) => {
      if (sql.includes('FROM mst_teachers') && sql.includes('SELECT')) {
        return { rows: [{ id: 'g01', payload: { code: 'G01', password: oldPassHash } }], rowCount: 1 };
      }
      if (sql.includes('UPDATE mst_teachers')) {
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const ctx = {
    dbPool,
    send: (_req, _res, status, payload) => responses.push({ status, payload }),
    sendDatabaseError: (_req, _res, err) => { throw err; },
    requireAuthenticated: () => sessions.get('tok-active'),
    readJsonBody: async () => ({ oldPassword: 'OldSecret123!', newPassword: 'NewStrongPassword2026!' }),
    verifyPassword,
    normalizeServerRole: (r) => String(r || '').toLowerCase(),
    sessions,
    getSession: () => sessions.get('tok-active'),
    getBearerToken: () => 'tok-active',
    createSession: async (role, extra) => {
      const nextToken = 'tok-rotated-new';
      sessions.set(nextToken, { ...extra, role, sessionId: 'sid-new', cookieOnly: true });
      return nextToken;
    },
    deleteSessionFromDb: async (token) => deletedFromDb.push(token),
    revokeSessionsByTarget: async (opts) => revokedCalls.push(opts),
    logAudit: async () => {},
  };

  await handleAuthRoutes(
    { method: 'POST', headers: { host: 'school.smkkg2.sch.id', 'x-forwarded-proto': 'https' } },
    { setHeader: (k, v) => { responseHeaders[k] = v; } },
    new URL('http://localhost/api/auth/change-password'),
    ctx
  );

  assert.equal(responses[0].status, 200);
  assert.equal(responses[0].payload.ok, true);
  assert.equal(sessions.has('tok-active'), false);
  assert.equal(sessions.has('tok-other-device'), false);
  assert.equal(sessions.has('tok-rotated-new'), true);
  assert.equal(sessions.has('tok-unrelated'), true);
  assert.deepEqual(deletedFromDb, ['tok-active']);
  assert.match(String(responseHeaders['Set-Cookie'] || ''), /tok-rotated-new/);
  assert.equal(revokedCalls.every((c) => c.excludeToken === 'tok-rotated-new'), true);
});

test('guru-permits create and update reject unsafe attachment URLs and HTML/SVG data URIs', async () => {
  const runPermitRequest = async (bodyPayload) => {
    const responses = [];
    const ctx = {
      dbPool: {
        query: async (sql) => {
          if (sql.includes('SELECT * FROM guru_attendance_records')) {
            return {
              rows: [{ record_id: 'rec-1', teacher_code: 'G01', person_type: 'guru', status: 'Izin', note: 'Old', gdrive_url: null }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        },
      },
      send: (_req, _res, status, payload) => responses.push({ status, payload }),
      sendDatabaseError: (_req, _res, err) => { throw err; },
      requireAuthenticated: () => ({ id: 'admin', username: 'admin', role: 'admin', name: 'Admin' }),
      readJsonBody: async () => bodyPayload,
      normalizeServerRole: (r) => String(r || '').toLowerCase(),
    };
    await handleHikvisionRoutes(
      { method: 'POST', headers: {} },
      {},
      new URL('http://localhost/api/hikvision/guru-permits'),
      ctx
    );
    return responses[0];
  };

  const badCreate = await runPermitRequest({
    action: 'create',
    teacherCode: 'G01',
    startDate: '2026-12-27',
    status: 'Izin',
    gdrive_url: 'javascript:alert(1)',
  });
  assert.equal(badCreate.status, 400);

  const badSvgUpdate = await runPermitRequest({
    action: 'update',
    recordId: 'rec-1',
    status: 'Sakit',
    fileData: 'data:image/svg+xml;base64,PHN2Zy8+',
  });
  assert.equal(badSvgUpdate.status, 400);
});

test('collectAccountsRequiringRevocation does not re-revoke accounts that were already inactive', () => {
  const existing = new Map([['g1', { code: 'G1', role: 'guru', status: 'nonaktif' }]]);
  const incoming = [{ code: 'G1', role: 'guru', status: 'nonaktif' }];
  assert.deepEqual(
    collectAccountsRequiringRevocation(existing, incoming, (item) => String(item.code || '').toLowerCase()),
    []
  );
});

test('vite config does not force recharts into a manual chunk that drags React into entry preloads', () => {
  const config = fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
  assert.equal(/return\s+['"]charts-recharts['"]/.test(config), false);
});
