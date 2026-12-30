import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordResetOtpStore, maskSecretsInMessage, OTP_ACCOUNT_MAX_SENDS, OTP_MAX_ATTEMPTS, OTP_TTL_MS } from '../server/utils/passwordResetOtp.mjs';
import { handleAuthRoutes } from '../server/routes/auth.mjs';

const account = { key: 'guru:g-017', role: 'guru', username: 'G-017', name: 'Guru', phone: '081234567890' };
const wrong = (code) => (code === '000000' ? '111111' : '000000');

test('OTP is single use, expires, and is burned after too many wrong attempts', () => {
  let t = 1_000;
  const store = createPasswordResetOtpStore({ now: () => t });
  const a = store.issue(account);
  assert.equal(store.verify(a.id, wrong(a.code)), null);
  assert.equal(store.verify(a.id, a.code), account);
  assert.equal(store.verify(a.id, a.code), null);

  const b = store.issue(account);
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) store.verify(b.id, wrong(b.code));
  assert.equal(store.verify(b.id, b.code), null);

  const c = store.issue(account);
  t += OTP_TTL_MS + 1;
  assert.equal(store.verify(c.id, c.code), null);

  const d = store.issue(account);
  const e = store.issue(account);
  assert.equal(store.verify(d.id, d.code), null, 'older code is replaced');
  assert.equal(store.verify(e.id, e.code), account);

  const decoy = store.issue(null);
  assert.equal(store.verify(decoy.id, decoy.code), null);
});

test('per-account send limit holds regardless of requester', () => {
  const store = createPasswordResetOtpStore();
  for (let i = 0; i < OTP_ACCOUNT_MAX_SENDS; i++) assert.equal(store.allowAccount('guru:x'), true);
  assert.equal(store.allowAccount('guru:x'), false);
  assert.equal(store.allowAccount('guru:y'), true);
});

test('temporary passwords and codes are masked in message logs', () => {
  assert.equal(maskSecretsInMessage('Sandi sementara: AbC123xyz. Segera ganti').includes('AbC123xyz'), false);
  assert.equal(maskSecretsInMessage('Kode verifikasi: 482913\nBerlaku').includes('482913'), false);
  assert.equal(maskSecretsInMessage('Rekap absensi: 30 siswa'), 'Rekap absensi: 30 siswa');
});

function harness({ waActive }) {
  const queued = [];
  const logs = [];
  const responses = [];
  const dbPool = { query: async (sql, params) => {
    if (sql.includes('FROM api_keys')) return { rows: waActive ? [{ api_key: 'tok' }] : [] };
    if (sql.includes('FROM mst_teachers')) return { rows: [{ payload: { code: 'G-017', name: 'Guru', phone: '081234567890' } }] };
    if (sql.includes('UPDATE app_data')) { queued.push(JSON.parse(params[0])); return { rowCount: 1, rows: [] }; }
    if (sql.includes('whatsapp_logs')) { logs.push(params); return { rowCount: 1, rows: [] }; }
    return { rows: [] };
  } };
  let ip = 0;
  const call = async (path, body, method = 'POST') => {
    responses.length = 0;
    const handled = await handleAuthRoutes(
      { method, headers: {}, socket: { remoteAddress: `203.0.113.${(ip += 1)}` } }, {}, new URL(`http://localhost${path}`),
      { dbPool, readJsonBody: async () => body, send: (_q, _s, status, payload) => responses.push({ status, payload }), sendDatabaseError: (_q, _s, err) => { throw err; }, createDatabaseUnavailableError: () => new Error('db') },
    );
    return handled === false ? false : responses[0].payload;
  };
  const request = async (username, whatsapp) => {
    const captcha = await call('/api/auth/captcha', {}, 'GET');
    const [, x, op, y] = captcha.question.match(/(\d+)\s*(\S)\s*(\d+)/);
    const answer = op === '+' ? +x + +y : op === '-' ? x - y : x * y;
    return call('/api/auth/forgot-password-request', { username, whatsapp, captchaId: captcha.id, captchaAnswer: String(answer) });
  };
  return { queued, logs, call, request };
}

test('knowing the teacher code and phone number is not enough to file a verified request', async () => {
  const originalFetch = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (_url, options) => { sent.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ status: true }) }; };
  try {
    const h = harness({ waActive: true });
    const hit = await h.request('g-017', '0812-3456-7890');
    const miss = await h.request('g-017', '089999999999');
    const unknown = await h.request('tidak-ada', '081234567890');
    await new Promise(resolve => setTimeout(resolve, 20));

    const shape = ({ challengeId, ...rest }) => ({ ...rest, idLength: challengeId.length });
    assert.deepEqual(shape(hit), shape(miss));
    assert.deepEqual(shape(hit), shape(unknown));
    assert.equal(sent.length, 1);
    assert.equal(sent[0].target, '6281234567890');
    assert.equal(h.queued.length, 0, 'nothing reaches the admin before the code is entered');

    const code = sent[0].message.match(/\b(\d{6})\b/)[1];
    assert.equal(h.logs[0][2].includes(code), false);
    assert.equal((await h.call('/api/auth/forgot-password-verify', { challengeId: miss.challengeId, code })).ok, false);
    assert.equal((await h.call('/api/auth/forgot-password-verify', { challengeId: hit.challengeId, code: wrong(code) })).ok, false);
    assert.equal((await h.call('/api/auth/forgot-password-verify', { challengeId: hit.challengeId, code })).ok, true);
    assert.equal(h.queued.length, 1);
    assert.equal(h.queued[0].verified, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('without an active WhatsApp gateway requests are queued as unverified, and the old oracle is gone', async () => {
  const h = harness({ waActive: false });
  const hit = await h.request('G-017', '6281234567890');
  const miss = await h.request('G-017', '080000000000');
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(hit, miss);
  assert.equal(h.queued.length, 1);
  assert.equal(h.queued[0].verified, false);
  assert.equal(await h.call('/api/auth/forgot-password-validate', { username: 'G-017', whatsapp: '081234567890' }), false);
});
