import test from 'node:test';
import assert from 'node:assert/strict';
import { saveOfflineSnapshot } from '../src/utils/offlineStorage.js';

test('offline save waits for commit and falls back if transaction aborts after put', async (t) => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else delete globalThis.window;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  });
  for (const abort of [false, true]) {
    const writes = new Map();
    let putSucceeded = false;
    let settled = false;
    let closed = false;
    let transaction;
    const db = {
      close: () => { closed = true; },
      transaction: () => {
        transaction = {
          objectStore: () => ({ put: () => {
            const request = {};
            queueMicrotask(() => { putSucceeded = true; request.onsuccess?.(); });
            return request;
          } }),
        };
        return transaction;
      },
    };
    globalThis.window = { indexedDB: { open: () => {
      const request = { result: db };
      queueMicrotask(() => request.onsuccess());
      return request;
    } } };
    globalThis.localStorage = { setItem: (key, value) => writes.set(key, value) };
    t.mock.method(console, 'warn', () => {});
    const pending = saveOfflineSnapshot({ schedule: ['test'] }).then((result) => { settled = true; return result; });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(putSucceeded, true);
    assert.equal(settled, false, 'put success is not a committed transaction');
    if (abort) transaction.onabort();
    else transaction.oncomplete();
    assert.equal(await pending, true);
    assert.equal(closed, true);
    assert.equal(writes.has('kurmon_offline_payload'), abort);
    t.mock.restoreAll();
  }
});
