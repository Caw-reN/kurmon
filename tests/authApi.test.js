import test from 'node:test';
import assert from 'node:assert/strict';
import { changePasswordViaServer, syncAuthSnapshot } from '../src/utils/authApi.js';

test('auth requests preserve JSON content type alongside the browser session identifier', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/auth/sync');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers['X-Session-Id'], 'test-token');
    assert.equal(options.headers.Authorization, undefined);
    return new Response(JSON.stringify({ ok: true }));
  });
  await syncAuthSnapshot({ teachers: [], sessionId: 'test-token' });
});

test('password changes send credentials to the dedicated endpoint', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/auth/change-password');
    assert.equal(options.headers['X-Session-Id'], 'test-token');
    assert.deepEqual(JSON.parse(options.body), { oldPassword: 'current-passphrase', newPassword: 'test-passphrase' });
    return new Response(JSON.stringify({ ok: true, hasChangedPassword: true }));
  });
  assert.equal((await changePasswordViaServer({ oldPassword: 'current-passphrase', newPassword: 'test-passphrase', sessionId: 'test-token' })).ok, true);
});

test('HTTP 200 password rejection must not be reported as success', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ ok: false, message: 'Kata sandi lama salah!' })));
  await assert.rejects(changePasswordViaServer({ newPassword: 'test-passphrase' }), /Kata sandi lama salah/);
});

test('password changes preserve server authorization failures', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ error: 'Sesi kedaluwarsa' }), { status: 401 }));
  await assert.rejects(changePasswordViaServer({ newPassword: 'test-passphrase' }), { status: 401 });
});
