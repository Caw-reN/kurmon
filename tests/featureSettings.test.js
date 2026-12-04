import test from 'node:test';
import assert from 'node:assert/strict';
import useFiturStore, { FITUR_CONFIG } from '../src/store/monitoring/fiturStore.js';
import useAuthStore from '../src/store/monitoring/authStore.js';
import { useAppStore } from '../src/store/useAppStore.js';

test('feature catalog has unique keys and a visible category for every switch', () => {
  assert.equal(new Set(FITUR_CONFIG.map(({ key }) => key)).size, FITUR_CONFIG.length);
  assert.ok(FITUR_CONFIG.every(({ category, affectedRoles }) => category && affectedRoles.length));
});

test('server feature state includes integration toggles and saves a single-key patch', async (t) => {
  const previousUser = useAuthStore.getState().user;
  const previousFitur = useFiturStore.getState().fitur;
  const previousSettings = useAppStore.getState().featureSettings;
  useAuthStore.setState({ user: { authToken: 'test-admin-token', role: 'admin' } });
  t.after(() => {
    useAuthStore.setState({ user: previousUser });
    useFiturStore.setState({ fitur: previousFitur });
    useAppStore.setState({ featureSettings: previousSettings });
  });

  let patch;
  let serverData = { wa_auto_password: false, attendanceCorrections: false };
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    if (options?.method === 'PUT') {
      patch = JSON.parse(options.body);
      serverData = { ...serverData, ...patch };
      return Response.json({ ok: true, data: serverData });
    }
    return Response.json({ ok: true, data: serverData });
  });

  await useFiturStore.getState().fetchFiturFromServer();
  assert.equal(useFiturStore.getState().isFiturAktif('wa_auto_password'), false);
  assert.equal(useFiturStore.getState().fitur.attendanceCorrections, false);

  await useFiturStore.getState().toggleFitur('wa_auto_password');
  assert.deepEqual(patch, { wa_auto_password: true });
  assert.equal(useFiturStore.getState().isFiturAktif('wa_auto_password'), true);
  assert.equal(useAppStore.getState().featureSettings.attendanceCorrections, false);

  await useFiturStore.getState().resetFitur();
  assert.equal(patch.wa_auto_password, undefined);
  assert.equal(Object.keys(patch).length, FITUR_CONFIG.length);
  assert.equal(useFiturStore.getState().isFiturAktif('wa_auto_password'), true);
  assert.equal(useFiturStore.getState().fitur.attendanceCorrections, true);
});
