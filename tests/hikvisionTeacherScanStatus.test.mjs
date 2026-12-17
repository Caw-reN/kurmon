import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleHikvisionRoutes } from '../server/routes/hikvision.mjs';

test('teacher scan log is reported separately from machine user roster', async () => {
  let response;
  const dbPool = { query: async (sql, params) => {
    if (sql.includes('WITH hk_guru AS')) return { rows: [
      { nis: '53', code: '53', name: 'AGUNG HERYANTO, S.T', is_on_device: false }
    ] };
    if (sql.includes('SELECT DISTINCT employee_id FROM hikvision_logs')) {
      assert.ok(params[0].includes('53'));
      return { rows: [{ employee_id: '53' }] };
    }
    throw new Error(`Unexpected query: ${sql}`);
  } };
  await handleHikvisionRoutes(
    { method: 'GET' }, {}, { pathname: '/api/hikvision/students', searchParams: new URLSearchParams('type=guru') },
    { dbPool, requireAuthenticated: () => ({ role: 'admin' }), send: (_req, _res, status, body) => { response = { status, body }; }, sendDatabaseError: (_req, _res, error) => { throw error; } }
  );
  assert.equal(response.status, 200);
  assert.equal(response.body.data[0].is_on_device, false);
  assert.equal(response.body.data[0].has_scan_log, true);
});
