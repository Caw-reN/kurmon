import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleHikvisionRoutes } from '../server/routes/hikvision.mjs';
import { pushAttendanceRelay } from '../server/attendance-relay.mjs';

const priorToken = process.env.ATTENDANCE_RELAY_TOKEN;
before(() => { process.env.ATTENDANCE_RELAY_TOKEN = 'test-relay-secret-with-at-least-32-characters'; });
after(() => {
  if (priorToken === undefined) delete process.env.ATTENDANCE_RELAY_TOKEN;
  else process.env.ATTENDANCE_RELAY_TOKEN = priorToken;
});

const sampleLog = {
  ip_address: '192.168.1.10', location: 'Gerbang', device_type: 'siswa',
  employee_id: '123456789', timestamp: '2026-12-04 07:05:00',
  event_type: '1-75', person_type: 'siswa'
};

async function callRelay(logs, token) {
  const responses = [];
  const queries = [];
  const ctx = {
    dbPool: { query: async (sql, params) => {
      queries.push([sql, params]);
      if (sql.startsWith('SELECT EXISTS')) return { rows: [{ has_students: true }] };
      if (sql.startsWith('SELECT id FROM hikvision_devices')) return { rows: [] };
      if (sql.includes('INSERT INTO hikvision_logs')) return { rowCount: logs.length };
      return { rows: [], rowCount: 1 };
    } },
    readJsonBody: async () => ({ logs }),
    send: (_req, _res, status, body) => { responses.push({ status, body }); },
    sendDatabaseError: (_req, _res, error) => { throw error; }
  };
  await handleHikvisionRoutes(
    { method: 'POST', headers: { authorization: `Bearer ${token}` } }, {},
    { pathname: '/api/hikvision/relay/logs' }, ctx
  );
  return { response: responses[0], queries };
}

test('relay rejects a missing or incorrect shared token before database access', async () => {
  const { response, queries } = await callRelay([sampleLog], 'incorrect');
  assert.equal(response.status, 403);
  assert.equal(queries.length, 0);
});

test('relay rejects student RFID events without inserting logs', async () => {
  const { response, queries } = await callRelay([{ ...sampleLog, event_type: '1-1' }], process.env.ATTENDANCE_RELAY_TOKEN);
  assert.equal(response.status, 400);
  assert.equal(queries.length, 0);
});

test('relay accepts a biometric event and inserts it idempotently', async () => {
  const { response, queries } = await callRelay([sampleLog], process.env.ATTENDANCE_RELAY_TOKEN);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { ok: true, received: 1, inserted: 1 });
  assert.ok(queries.some(([sql]) => sql.includes('ON CONFLICT (device_id, employee_id, timestamp) DO NOTHING')));
});

test('sender advances its cursor only after the server acknowledges a batch', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'kurmon-relay-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const stateFile = join(dir, 'state.json');
  const priorUrl = process.env.ATTENDANCE_RELAY_URL;
  process.env.ATTENDANCE_RELAY_URL = 'https://school.smkkg2.sch.id/api/hikvision/relay/logs';
  t.after(() => {
    if (priorUrl === undefined) delete process.env.ATTENDANCE_RELAY_URL;
    else process.env.ATTENDANCE_RELAY_URL = priorUrl;
  });
  const seenCursors = [];
  const dbPool = { query: async (sql, [cursor]) => {
    assert.match(sql, /l\.person_type IN \('siswa', 'guru', 'karyawan'\)/);
    seenCursors.push(cursor);
    return { rows: cursor === 0 ? [{ id: 42, ...sampleLog }] : [] };
  } };
  await assert.rejects(pushAttendanceRelay(dbPool, {
    stateFile,
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({ error: 'offline' }) })
  }), /HTTP 503/);
  await assert.rejects(readFile(stateFile), { code: 'ENOENT' });

  const sent = await pushAttendanceRelay(dbPool, {
    stateFile,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) })
  });
  assert.equal(sent.sent, 1);
  assert.equal(JSON.parse(await readFile(stateFile, 'utf8')).lastId, 42);
  assert.deepEqual(seenCursors, [0, 0]);
});
