import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getClientIp, isPrivateOrLoopbackIp } from '../server/utils/clientIp.mjs';
import { verifyPassword, hashPassword } from '../src/utils/auth.js';
import { generateStudentCardToken, verifyStudentCardToken } from '../server/utils/studentCardSecurity.mjs';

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
