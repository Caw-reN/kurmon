import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/utils/auth.js';
import { createTotpSecret, matchTotpStep, totpAt } from '../server/utils/adminTwoFactor.mjs';
import { handleAuthRoutes } from '../server/routes/auth.mjs';

test('TOTP matches the RFC 6238 vectors and rejects reuse', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(totpAt(secret, Math.floor(59 / 30)), '287082');
  assert.equal(totpAt(secret, Math.floor(1111111109 / 30)), '081804');
  assert.equal(totpAt(secret, Math.floor(20000000000 / 30)), '353130');
  const now = 1111111109_000;
  const step = matchTotpStep(secret, '081 804', { now });
  assert.equal(step, 37037036);
  assert.equal(matchTotpStep(secret, '081804', { now, lastStep: step }), null);
  assert.equal(matchTotpStep(secret, '081804', { now: now + 120_000 }), null);
  assert.match(createTotpSecret(), /^[A-Z2-7]{32}$/);
});

const adminHash = await hashPassword('SandiAdminPanjang!1');
function server({ teachers = [] } = {}) {
  let row = null;
  let ip = 1;
  const session = { sessionId: 's1', id: 'boss', username: 'boss', role: 'admin' };
  const dbPool = { query: async (sql, params = []) => {
    if (sql.includes('user_two_factor_auth')) {
      if (sql.includes('SELECT')) return { rows: row ? [row] : [] };
      if (sql.includes('UPDATE user_two_factor_auth')) {
        if (row?.secret_key !== params[2]) return { rows: [], rowCount: 0 };
        row = { is_enabled: true, secret_key: params[0] };
        return { rows: [], rowCount: 1 };
      }
      row = sql.includes('DELETE') ? null : { is_enabled: true, secret_key: params[1] };
    }
    if (sql.includes('FROM mst_teachers')) return { rows: teachers.map(payload => ({ payload })) };
    return { rows: [], rowCount: 0 };
  } };
  return async (path, body, { method = 'POST', fixedIp, headers = {} } = {}) => {
    let out;
    let cookies;
    await handleAuthRoutes({ method, headers, socket: { remoteAddress: fixedIp || `198.51.100.${ip++}` } }, { setHeader(name, value) { if (name === 'Set-Cookie') cookies = value; } }, new URL(`http://localhost${path}`), {
      dbPool, verifyPassword, readJsonBody: async () => body, requireAuthenticated: () => session,
      readMainPayload: async () => ({ adminUser: { username: 'boss', name: 'Boss', password: adminHash, hasChangedPassword: true }, teachers, staffs: [], classes: [] }),
      ensureDatabaseReadable: async () => true, normalizeServerRole: (role, fallback) => role || fallback, logAudit: async () => {},
      createSession: async () => 'tok', sessions: new Map([['tok', { sessionId: 'new' }]]),
      send: (_q, _s, status, payload) => { out = { status, ...payload }; }, sendDatabaseError: (_q, _s, err) => { throw err; }, createDatabaseUnavailableError: () => new Error('db'),
    });
    return { ...out, cookies };
  };
}

test('once enabled, the admin password alone no longer signs in', async () => {
  const call = server();
  const login = (extra = {}) => call('/api/auth/login', { username: 'boss', password: 'SandiAdminPanjang!1', ...extra });
  assert.equal((await login()).ok, true, 'not enforced before enrolment');

  assert.equal((await call('/api/auth/2fa/setup', { password: 'salah' })).ok, false);
  const { secret } = await call('/api/auth/2fa/setup', { password: 'SandiAdminPanjang!1' });
  const step = Math.floor(Date.now() / 30_000);
  assert.equal((await call('/api/auth/2fa/enable', { code: 'abcdef' })).ok, false);
  const { recoveryCodes } = await call('/api/auth/2fa/enable', { code: totpAt(secret, step) });
  assert.equal(recoveryCodes.length, 8);

  const held = await login();
  assert.equal(held.code, 'OTP_REQUIRED');
  assert.equal(held.user, undefined);
  assert.equal((await call('/api/auth/login', { username: 'boss', password: 'salah' })).code, undefined, 'wrong password never reveals the OTP step');
  assert.equal((await login({ otp: totpAt(secret, step) })).status, 401, 'enrolment code cannot be replayed');
  assert.equal((await login({ otp: totpAt(secret, step + 1) })).ok, true);
  assert.equal((await login({ otp: recoveryCodes[0].toLowerCase() })).ok, true);
  assert.equal((await login({ otp: recoveryCodes[0] })).status, 401, 'recovery code is single use');

  assert.equal((await call('/api/auth/2fa/disable', { password: 'SandiAdminPanjang!1', code: recoveryCodes[0] })).ok, false);
  assert.equal((await call('/api/auth/2fa/disable', { password: 'SandiAdminPanjang!1', code: recoveryCodes[1] })).ok, true);
  assert.equal((await login()).ok, true);
});

test('a trusted browser requires a valid authenticator code and can be revoked', async () => {
  const call = server();
  const password = 'SandiAdminPanjang!1';
  const { secret } = await call('/api/auth/2fa/setup', { password });
  const step = Math.floor(Date.now() / 30_000);
  const setup = await call('/api/auth/2fa/enable', { code: totpAt(secret, step) });
  const https = { 'x-forwarded-proto': 'https' };
  const login = (extra, headers = https) => call('/api/auth/login', { username: 'boss', password, ...extra }, { headers });
  assert.equal((await login({ trustDevice: true })).code, 'OTP_REQUIRED');
  const trusted = await login({ otp: totpAt(secret, step + 1), trustDevice: true });
  assert.equal(trusted.ok, true);
  assert.equal(trusted.cookies.length, 2);
  const device = trusted.cookies.find(cookie => cookie.startsWith('__Secure-kurmonAdminDevice='));
  assert.match(device, /Max-Age=1209600; HttpOnly; Secure; SameSite=Strict/);
  const headers = { ...https, cookie: device.split(';')[0] };
  assert.equal((await login({}, headers)).ok, true);
  assert.equal((await login({ password: 'salah' }, headers)).status, 401);
  const revoked = await call('/api/auth/2fa/revoke-devices', { password, code: setup.recoveryCodes[0] }, { headers });
  assert.equal(revoked.ok, true);
  assert.equal((await login({}, headers)).code, 'OTP_REQUIRED');
  const recovered = await login({ otp: setup.recoveryCodes[1], trustDevice: true });
  assert.equal(recovered.ok, true);
  assert.equal(typeof recovered.cookies, 'string');
});

test('asking for the OTP step does not reset the wrong-code counter', async () => {
  const call = server();
  const { secret } = await call('/api/auth/2fa/setup', { password: 'SandiAdminPanjang!1' });
  await call('/api/auth/2fa/enable', { code: totpAt(secret, Math.floor(Date.now() / 30_000)) });
  let last;
  for (let i = 0; i < 5; i++) {
    await call('/api/auth/login', { username: 'boss', password: 'SandiAdminPanjang!1' });
    last = await call('/api/auth/login', { username: 'boss', password: 'SandiAdminPanjang!1', otp: 'zzzzzz' });
  }
  assert.match(last.error, /terkunci/);
});

test('many teachers held for default passwords do not lock the shared school IP', async () => {
  const teachers = Array.from({ length: 25 }, (_, i) => ({ code: `Q-${i}`, name: `Guru ${i}`, role: 'guru', password: '' }));
  const call = server({ teachers });
  for (const { code } of teachers) {
    assert.equal((await call('/api/auth/login', { username: code, password: code }, { fixedIp: '203.0.113.77' })).code, 'DEFAULT_PASSWORD');
  }
});
