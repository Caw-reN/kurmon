import test from 'node:test';
import assert from 'node:assert/strict';
import useAuthStore from '../src/store/monitoring/authStore.js';

const key = 'school_schedule_session_v1';
const original = { sessionId: 'student-a', role: 'siswa', name: 'Student A' };
function setup(t) {
  for (const name of ['sessionStorage', 'localStorage', 'window']) {
    if (!Object.hasOwn(globalThis, name)) {
      globalThis[name] = undefined;
      t.after(() => { delete globalThis[name]; });
    }
  }
  for (const name of ['sessionStorage', 'localStorage']) {
    const data = new Map([[key, JSON.stringify(original)]]);
    t.mock.property(globalThis, name, {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, value) => data.set(k, value),
      removeItem: (k) => data.delete(k),
    });
  }
  t.mock.property(globalThis, 'window', { location: { href: '' }, dispatchEvent: () => {} });
  useAuthStore.setState({ user: original, isLoggedIn: true });
  t.after(() => useAuthStore.setState({ user: null, isLoggedIn: false }));
}

test('late student profile response cannot revive a logged-out session', async (t) => {
  setup(t);
  let resolve;
  t.mock.method(globalThis, 'fetch', url => url === '/api/auth/logout'
    ? Promise.resolve(Response.json({ ok: true }))
    : new Promise(r => { resolve = r; }));
  const pending = useAuthStore.getState().fetchStudentProfile();
  await useAuthStore.getState().logout();
  resolve(Response.json({ ok: true, data: { name: 'Late profile' } }));
  assert.equal(await pending, null);
  assert.equal(useAuthStore.getState().user, null);
  assert.equal(localStorage.getItem(key), null);
});

test('late student profile cannot replace a newly logged-in account', async (t) => {
  setup(t);
  let resolve;
  t.mock.method(globalThis, 'fetch', () => new Promise((r) => { resolve = r; }));
  const pending = useAuthStore.getState().fetchStudentProfile();
  const next = { sessionId: 'student-b', role: 'siswa', name: 'Student B' };
  sessionStorage.setItem(key, JSON.stringify(next));
  useAuthStore.getState().syncSession();
  resolve(Response.json({ ok: true, data: { name: 'Late profile' } }));
  assert.equal(await pending, null);
  assert.equal(useAuthStore.getState().user.name, 'Student B');
});

test('profile fields cannot replace the session role or identifier', async (t) => {
  setup(t);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true, data: {
    name: 'Updated', role: 'admin', sessionId: 'untrusted-profile-field',
  } }));
  const updated = await useAuthStore.getState().fetchStudentProfile();
  assert.equal(updated.name, 'Updated');
  assert.equal(updated.role, original.role);
  assert.equal(updated.sessionId, original.sessionId);
});
