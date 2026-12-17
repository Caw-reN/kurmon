import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RELAY_HEARTBEAT_STALE_MS,
  DEVICE_HEALTH_STORE_KEY,
  resolveRelayDeviceHealth,
  updateDeviceHealthEntry
} from '../server/device-health.mjs';
import { handleHikvisionRoutes } from '../server/routes/hikvision.mjs';
import { getLastHeartbeatSentAt, pushDeviceHealthRelay } from '../server/attendance-relay.mjs';

const priorToken = process.env.ATTENDANCE_RELAY_TOKEN;
const priorUrl = process.env.ATTENDANCE_RELAY_URL;

before(() => {
  process.env.ATTENDANCE_RELAY_TOKEN = 'test-relay-heartbeat-secret-at-least-32-chars';
});

after(() => {
  if (priorToken === undefined) delete process.env.ATTENDANCE_RELAY_TOKEN;
  else process.env.ATTENDANCE_RELAY_TOKEN = priorToken;
  if (priorUrl === undefined) delete process.env.ATTENDANCE_RELAY_URL;
  else process.env.ATTENDANCE_RELAY_URL = priorUrl;
});

test('resolveRelayDeviceHealth marks relay device online when heartbeat is fresh even without recent scans', () => {
  const now = Date.parse('2026-12-09T06:40:00+07:00');
  const health = resolveRelayDeviceHealth({
    id: 14,
    ip: '192.168.101.250',
    isOnline: true,
    latency: 2,
    reportedAt: now - 2 * 60 * 1000,
    offlineSince: null,
    lastError: ''
  }, now);

  assert.equal(health.isOnline, true);
  assert.equal(health.offlineSince, null);
  assert.equal(health.latency, 2);
  assert.equal(health.healthSource, 'relay_heartbeat');
});

test('resolveRelayDeviceHealth marks relay device offline with real offlineSince when local probe fails', () => {
  const now = Date.parse('2026-12-09T06:40:00+07:00');
  const offlineTs = Date.parse('2026-12-09T05:10:00+07:00');
  const health = resolveRelayDeviceHealth({
    id: 8,
    ip: '192.168.111.252',
    isOnline: false,
    latency: null,
    reportedAt: now - 60 * 1000,
    offlineSince: offlineTs,
    lastError: 'Timeout (Mesin mati / kabel lepas)'
  }, now);

  assert.equal(health.isOnline, false);
  assert.equal(health.offlineSince, new Date(offlineTs).toISOString());
  assert.equal(health.healthSource, 'relay_heartbeat');
  assert.match(health.healthError, /Timeout/);
});

test('resolveRelayDeviceHealth flags stale or missing relay heartbeat without using scan time', () => {
  const now = Date.parse('2026-12-09T06:40:00+07:00');
  const missing = resolveRelayDeviceHealth(null, now);
  assert.equal(missing.isOnline, false);
  assert.equal(missing.offlineSince, null);
  assert.equal(missing.healthSource, 'relay_stale');

  const stale = resolveRelayDeviceHealth({
    id: 16,
    ip: '192.168.102.98',
    isOnline: true,
    reportedAt: now - DEFAULT_RELAY_HEARTBEAT_STALE_MS - 60_000
  }, now);
  assert.equal(stale.isOnline, false);
  assert.equal(stale.healthSource, 'relay_stale');
  assert.equal(stale.offlineSince, new Date(now - DEFAULT_RELAY_HEARTBEAT_STALE_MS - 60_000).toISOString());
});

test('updateDeviceHealthEntry tracks online-to-offline transition and clears offlineSince on recovery', () => {
  const tracker = new Map();
  const t1 = 1_700_000_000_000;
  const t2 = t1 + 5 * 60 * 1000;
  const t3 = t2 + 10 * 60 * 1000;

  const e1 = updateDeviceHealthEntry(tracker, { deviceId: 14, ip: '192.168.101.250', isOnline: true, latency: 3 }, t1);
  assert.equal(e1.isOnline, true);
  assert.equal(e1.offlineSince, null);

  const e2 = updateDeviceHealthEntry(tracker, { deviceId: 14, ip: '192.168.101.250', isOnline: false, errorMsg: 'Timeout' }, t2);
  assert.equal(e2.isOnline, false);
  assert.equal(e2.offlineSince, t1);

  const e3 = updateDeviceHealthEntry(tracker, { deviceId: 14, ip: '192.168.101.250', isOnline: true, latency: 1 }, t3);
  assert.equal(e3.isOnline, true);
  assert.equal(e3.offlineSince, null);
});

test('POST /api/hikvision/relay/heartbeat enforces auth and persists unified health tracker', async () => {
  const responses = [];
  const savedPayloads = [];
  const ctx = {
    dbPool: {
      query: async (sql, params) => {
        if (sql.includes('SELECT data FROM app_data')) return { rows: [] };
        if (sql.includes('SELECT id, location, device_type, relay_only FROM hikvision_devices')) {
          return { rows: [{ id: 14, location: 'Absensi TKR Kampus B', device_type: 'siswa', relay_only: true }] };
        }
        if (sql.includes('INSERT INTO app_data')) {
          savedPayloads.push({ key: params[0], data: JSON.parse(params[1]) });
        }
        return { rows: [], rowCount: 1 };
      }
    },
    readJsonBody: async () => ({
      devices: [
        {
          ip_address: '192.168.101.250',
          location: 'Absensi TKR Kampus B',
          device_type: 'siswa',
          is_online: true,
          latency: 2,
          error: '',
          offline_since: null,
          checked_at: '2026-12-09T00:00:00.000Z'
        }
      ]
    }),
    send: (_req, _res, status, body) => { responses.push({ status, body }); },
    sendDatabaseError: (_req, _res, err) => { throw err; }
  };

  // Unauthorized
  await handleHikvisionRoutes(
    { method: 'POST', headers: { authorization: 'Bearer wrong' } }, {},
    { pathname: '/api/hikvision/relay/heartbeat' }, ctx
  );
  assert.equal(responses[0].status, 403);

  // Authorized
  await handleHikvisionRoutes(
    { method: 'POST', headers: { authorization: `Bearer ${process.env.ATTENDANCE_RELAY_TOKEN}` } }, {},
    { pathname: '/api/hikvision/relay/heartbeat' }, ctx
  );
  assert.equal(responses[1].status, 200);
  assert.deepEqual(responses[1].body, { ok: true, updated: 1 });
  assert.equal(savedPayloads.length, 1);
  assert.equal(savedPayloads[0].key, DEVICE_HEALTH_STORE_KEY);
  assert.equal(savedPayloads[0].data['14'].isOnline, true);
  assert.equal(savedPayloads[0].data['14'].latency, 2);
});

test('relay heartbeat does not overwrite a device configured for direct access', async () => {
  const queries = [];
  const responses = [];
  const ctx = {
    dbPool: { query: async (sql) => {
      queries.push(sql);
      if (sql.includes('SELECT data FROM app_data')) return { rows: [] };
      if (sql.includes('SELECT id, location, device_type, relay_only FROM hikvision_devices')) {
        return { rows: [{ id: 14, location: 'Gerbang', device_type: 'siswa', relay_only: false }] };
      }
      return { rows: [], rowCount: 1 };
    } },
    readJsonBody: async () => ({ devices: [{ ip_address: '192.168.1.10', is_online: true }] }),
    send: (_req, _res, status, body) => responses.push({ status, body }),
    sendDatabaseError: (_req, _res, error) => { throw error; }
  };
  await handleHikvisionRoutes(
    { method: 'POST', headers: { authorization: `Bearer ${process.env.ATTENDANCE_RELAY_TOKEN}` } }, {},
    { pathname: '/api/hikvision/relay/heartbeat' }, ctx
  );
  assert.equal(responses[0].status, 200);
  assert.ok(!queries.some(sql => sql.includes('UPDATE hikvision_devices SET relay_only')));
  assert.ok(!queries.some(sql => sql.includes('INSERT INTO app_data')));
});

test('device listing does not expose encrypted credentials', async () => {
  const responses = [];
  const ctx = {
    dbPool: { query: async (sql) => sql.includes('FROM hikvision_devices')
      ? { rows: [{ id: 14, ip_address: '192.168.1.10', relay_only: false, encrypted_password: 'ciphertext', iv_vector: 'iv' }] }
      : { rows: [] } },
    requireAuthenticated: () => ({ role: 'admin' }),
    send: (_req, _res, status, body) => responses.push({ status, body }),
    sendDatabaseError: (_req, _res, error) => { throw error; }
  };
  await handleHikvisionRoutes({ method: 'GET' }, {}, { pathname: '/api/hikvision/devices' }, ctx);
  assert.equal(responses[0].status, 200);
  assert.equal(responses[0].body.data[0].has_password, true);
  assert.equal(responses[0].body.data[0].encrypted_password, undefined);
  assert.equal(responses[0].body.data[0].iv_vector, undefined);
});

test('pushDeviceHealthRelay probes local devices and posts heartbeat to main server', async () => {
  process.env.ATTENDANCE_RELAY_URL = 'https://school.smkkg2.sch.id/api/hikvision/relay/logs';
  const posted = [];
  const dbPool = {
    query: async (sql) => {
      if (sql.includes('FROM hikvision_devices')) {
        return {
          rows: [
            { id: 14, ip_address: '192.168.101.250', location: 'Absensi TKR Kampus B', device_type: 'siswa' },
            { id: 8, ip_address: '192.168.111.252', location: 'Abensi AK Kampus A', device_type: 'siswa' }
          ]
        };
      }
      return { rows: [], rowCount: 1 };
    }
  };

  const res = await pushDeviceHealthRelay(dbPool, {
    probeFn: async (ip) => (ip === '192.168.101.250'
      ? { ok: true, latency: 1, code: null, message: '' }
      : { ok: false, latency: null, code: 'ETIMEDOUT', message: 'Timeout' }),
    fetchImpl: async (url, init) => {
      posted.push({ url: String(url), body: JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true, updated: 2 }) };
    }
  });

  assert.equal(res.sent, 2);
  assert.ok(Date.now() - getLastHeartbeatSentAt() < 5000);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].url, 'https://school.smkkg2.sch.id/api/hikvision/relay/heartbeat');
  assert.equal(posted[0].body.devices[0].is_online, true);
  assert.equal(posted[0].body.devices[0].latency, 1);
  assert.equal(posted[0].body.devices[1].is_online, false);
  assert.match(posted[0].body.devices[1].error, /Timeout/);
});
