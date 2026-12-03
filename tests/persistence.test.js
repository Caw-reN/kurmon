import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFromServer, saveToServerNow, saveToServer } from '../src/utils/persistence.js';

test('database saves reject business errors and unexpected successful HTTP responses', async (t) => {
  for (const body of ['<html>Proxy error</html>', '', JSON.stringify({ ok: false, message: 'Ditolak' })]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => new Response(body));
    await assert.rejects(saveToServerNow({ classes: [] }, 'test-token'));
    mock.mock.restore();
  }
});

test('database hydration rejects missing or malformed snapshots', async (t) => {
  for (const body of [{ ok: false }, { ok: true }, { ok: true, payload: null }, { ok: true, payload: [] }]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => Response.json(body));
    await assert.rejects(loadFromServer('test-token'));
    mock.mock.restore();
  }
});

test('valid empty snapshot is accepted and requests keep authentication headers', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    if (url.endsWith('/save')) {
      assert.equal(options.headers['Content-Type'], 'application/json');
      return Response.json({ ok: true });
    }
    return Response.json({ ok: true, payload: {} });
  });
  assert.deepEqual(await loadFromServer('test-token'), {});
  assert.equal((await saveToServerNow({}, 'test-token')).ok, true);
});

test('debounced save reports business rejection through onError', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: false, error: 'Ditolak' }));
  const completed = new Promise((resolve) => {
    saveToServer({}, 'test-token', {
      onSuccess: () => assert.fail('Rejected save must not report success'),
      onError: resolve,
    });
  });
  t.mock.timers.tick(1000);
  assert.equal((await completed).message, 'Ditolak');
});
