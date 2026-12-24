import assert from 'node:assert/strict';
import test from 'node:test';
import { clearBrowserSession, hydrateBrowserSession, SESSION_STORAGE_KEY } from '../src/utils/browserSession.js';

function mockStorage(t, profile) {
  const stores = ['sessionStorage', 'localStorage'].map(name => {
    const entries = new Map([[SESSION_STORAGE_KEY, JSON.stringify(profile)]]);
    if (!Object.hasOwn(globalThis, name)) {
      globalThis[name] = undefined;
      t.after(() => { delete globalThis[name]; });
    }
    t.mock.property(globalThis, name, {
      getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
      removeItem: key => entries.delete(key),
    });
    return entries;
  });
  globalThis.window = { dispatchEvent() {} };
  t.after(() => { delete globalThis.window; });
  return stores;
}

test('browser restoration erases the legacy bearer before sending the cookie request', async t => {
  const stores = mockStorage(t, { authToken: 'legacy-value', role: 'admin', name: 'Previous Admin' });
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/auth/session');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers, undefined);
    for (const store of stores) assert.equal(store.get(SESSION_STORAGE_KEY).includes('legacy-value'), false);
    return Response.json({ ok: true, user: { sessionId: 'non-secret-marker', role: 'admin', name: 'Current Admin' } });
  });
  await hydrateBrowserSession('/dashboard');
  for (const store of stores) assert.deepEqual(JSON.parse(store.get(SESSION_STORAGE_KEY)), {
    sessionId: 'non-secret-marker', role: 'admin', name: 'Current Admin',
  });
});

test('an expired cookie clears the cached profile', async t => {
  const stores = mockStorage(t, { sessionId: 'expired-marker', role: 'guru' });
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  await hydrateBrowserSession('/pkl-teacher');
  for (const store of stores) assert.equal(store.has(SESSION_STORAGE_KEY), false);
});

test('logging out in an old tab does not erase a different account from shared storage', t => {
  const [tab, shared] = mockStorage(t, { sessionId: 'old-tab', role: 'guru' });
  shared.set(SESSION_STORAGE_KEY, JSON.stringify({ sessionId: 'new-account', role: 'siswa' }));
  clearBrowserSession('old-tab');
  assert.equal(tab.has(SESSION_STORAGE_KEY), false);
  assert.equal(JSON.parse(shared.get(SESSION_STORAGE_KEY)).sessionId, 'new-account');
});
