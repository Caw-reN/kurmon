import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePklRoutes } from '../server/routes/pkl.mjs';
import useAbsensiStore from '../src/store/monitoring/absensiStore.js';

function createMockCtx({ session, body = {}, queryImpl }) {
  const responses = [];
  const ctx = {
    dbPool: {
      query: async (sql, params) => {
        if (String(sql).includes('CREATE TABLE IF NOT EXISTS pkl_kunjungan_guru')) {
          return { rows: [], rowCount: 0 };
        }
        return queryImpl(sql, params);
      },
    },
    send: (_req, _res, status, payload) => {
      responses.push({ status, payload });
      return payload;
    },
    sendDatabaseError: (_req, _res, err) => {
      responses.push({ status: 500, payload: { ok: false, error: err.message } });
    },
    requireAuthenticated: () => session,
    getSession: () => session,
    readJsonBody: async () => body,
    readMainPayload: async () => ({}),
    isMonitoringAdmin: (role) => ['admin', 'hubin'].includes(String(role || '').toLowerCase()),
    isAdminRole: (role) => ['admin', 'superadmin'].includes(String(role || '').toLowerCase()),
  };
  return { ctx, responses };
}

test('PUT /api/pkl/locations/:id preserves status with COALESCE when status is omitted and returns 404 when missing', async () => {
  const executed = [];
  const { ctx, responses } = createMockCtx({
    session: { role: 'admin', username: 'admin' },
    body: {
      nama_perusahaan: 'PT Mitra Jaya',
      alamat: 'Jl. Industri No. 1',
      jurusan: 'TKJ',
      lat: -6.26,
      lng: 107.0,
      kuota: 12,
    },
    queryImpl: async (sql, params) => {
      executed.push({ sql, params });
      return { rows: [{ id: 10, nama_perusahaan: 'PT Mitra Jaya', status: 'aktif' }], rowCount: 1 };
    },
  });

  await handlePklRoutes(
    { method: 'PUT' },
    {},
    new URL('http://localhost/api/pkl/locations/10'),
    ctx
  );

  assert.equal(responses[0].status, 200);
  assert.equal(responses[0].payload.ok, true);
  assert.match(executed[0].sql, /COALESCE\(\$7,\s*status,\s*'aktif'\)/i);
  assert.equal(executed[0].params[6], null);

  // Missing row -> 404
  const notFound = createMockCtx({
    session: { role: 'admin', username: 'admin' },
    body: { nama_perusahaan: 'PT Tidak Ada' },
    queryImpl: async () => ({ rows: [], rowCount: 0 }),
  });
  await handlePklRoutes(
    { method: 'PUT' },
    {},
    new URL('http://localhost/api/pkl/locations/999'),
    notFound.ctx
  );
  assert.equal(notFound.responses[0].status, 404);
});

test('PUT /api/pkl/logbooks/student/:id allows revising own revision logbook and blocks approved or other students', async () => {
  const updates = [];
  const { ctx, responses } = createMockCtx({
    session: { role: 'siswa', id: '242510135', username: '242510135' },
    body: {
      kegiatan: 'Memperbaiki konfigurasi VLAN pada switch lab jaringan',
      kendala: 'Kabel patch cord longgar',
      solusi: 'Mengganti kabel patch cord baru',
      jamMasuk: '08:00',
      jamKeluar: '16:00',
    },
    queryImpl: async (sql, params) => {
      if (sql.includes('SELECT id, student_nis, status FROM pkl_logbooks')) {
        return { rows: [{ id: 7, student_nis: '242510135', status: 'revision' }], rowCount: 1 };
      }
      updates.push({ sql, params });
      return { rows: [], rowCount: 1 };
    },
  });

  await handlePklRoutes(
    { method: 'PUT' },
    {},
    new URL('http://localhost/api/pkl/logbooks/student/7'),
    ctx
  );
  assert.equal(responses[0].status, 200);
  assert.equal(updates.length, 1);
  assert.match(updates[0].sql, /status\s*=\s*'pending'/i);

  // Approved logbook cannot be edited by student
  const approvedCase = createMockCtx({
    session: { role: 'siswa', id: '242510135', username: '242510135' },
    body: { kegiatan: 'Edit coba-coba yang sudah disetujui', jamMasuk: '08:00', jamKeluar: '16:00' },
    queryImpl: async () => ({ rows: [{ id: 8, student_nis: '242510135', status: 'approved' }], rowCount: 1 }),
  });
  await handlePklRoutes(
    { method: 'PUT' },
    {},
    new URL('http://localhost/api/pkl/logbooks/student/8'),
    approvedCase.ctx
  );
  assert.equal(approvedCase.responses[0].status, 400);

  // Another student's logbook -> 403
  const otherStudent = createMockCtx({
    session: { role: 'siswa', id: '999999999', username: '999999999' },
    body: { kegiatan: 'Mencoba ubah jurnal siswa lain', jamMasuk: '08:00', jamKeluar: '16:00' },
    queryImpl: async () => ({ rows: [{ id: 7, student_nis: '242510135', status: 'revision' }], rowCount: 1 }),
  });
  await handlePklRoutes(
    { method: 'PUT' },
    {},
    new URL('http://localhost/api/pkl/logbooks/student/7'),
    otherStudent.ctx
  );
  assert.equal(otherStudent.responses[0].status, 403);
});

test('useAbsensiStore.hydrateFromServer never corrupts radiusMeters to undefined and supports flat payload', () => {
  useAbsensiStore.setState({
    metode: { gps: true, selfie: true, qrCode: false, manual: false },
    gpsConfig: { radiusMeters: 150 },
  });

  // Server default without radiusMeters or metode (like { eligibleClass: 'XII' })
  useAbsensiStore.getState().hydrateFromServer({
    metode: undefined,
    gpsConfig: { radiusMeters: undefined },
  });
  assert.equal(useAbsensiStore.getState().gpsConfig.radiusMeters, 150);
  assert.equal(useAbsensiStore.getState().metode.gps, true);

  // Flat payload from GET /api/settings/pkl
  useAbsensiStore.getState().hydrateFromServer({
    radiusMeters: 250,
    metode: { gps: true, selfie: false },
  });
  assert.equal(useAbsensiStore.getState().gpsConfig.radiusMeters, 250);
  assert.equal(useAbsensiStore.getState().metode.selfie, false);
  assert.equal(useAbsensiStore.getState().metode.gps, true);
});
