import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handlePklRoutes } from '../server/routes/pkl.mjs';

function createMockCtx({ session, body = {}, queryImpl, clientQueryImpl }) {
  const responses = [];
  const qFn = queryImpl || (async () => ({ rows: [], rowCount: 0 }));
  const ctx = {
    dbPool: {
      query: async (sql, params) => {
        if (String(sql).includes('CREATE TABLE IF NOT EXISTS pkl_kunjungan_guru')) {
          return { rows: [], rowCount: 0 };
        }
        return qFn(sql, params);
      },
      connect: async () => ({
        query: async (sql, params) => {
          if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(String(sql).trim())) return { rows: [], rowCount: 0 };
          return (clientQueryImpl || qFn)(sql, params);
        },
        release: () => {},
      }),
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
    isMonitoringAdmin: (role) => ['admin', 'hubin', 'waka', 'kaprog'].includes(String(role || '').toLowerCase()),
    isAdminRole: (role) => ['admin', 'superadmin'].includes(String(role || '').toLowerCase()),
  };
  return { ctx, responses };
}

test('POST /api/pkl/surat-pengantar reuses existing pkl_locations row instead of creating duplicates', async () => {
  const insertedLocations = [];
  const { ctx, responses } = createMockCtx({
    session: { role: 'siswa', id: 12, username: '242510135' },
    body: {
      pt_name: 'PT Telkom Indonesia',
      pt_address: 'Jl. Bekasi Raya No. 10',
      students: [{ nis: '242510135' }],
    },
    queryImpl: async (sql) => {
      if (sql.includes('FROM mst_students')) {
        return { rows: [{ nis: '242510135', nama: 'Budi', kelas: 'XII TKJ 1', nisn: '001' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    clientQueryImpl: async (sql) => {
      if (sql.includes('SELECT id FROM pkl_locations')) {
        return { rows: [{ id: 99 }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO pkl_locations')) {
        insertedLocations.push(sql);
        return { rows: [{ id: 100 }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO pkl_surat_pengantar ')) {
        return { rows: [{ id: 55 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
  });

  await handlePklRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/pkl/surat-pengantar'), ctx);
  assert.equal(responses[0].status, 200);
  assert.equal(responses[0].payload.surat_id, 55);
  assert.equal(insertedLocations.length, 0, 'Should reuse existing company row without inserting a duplicate');
});

test('PUT /api/pkl/student/location/reset/:nis resets quota for Hubin/Admin and returns 404 for unknown student', async () => {
  const okCase = createMockCtx({
    session: { role: 'waka_hubin', username: 'hubin' },
    queryImpl: async () => ({ rows: [{ nis: '242510135' }], rowCount: 1 }),
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/student/location/reset/242510135'), okCase.ctx);
  assert.equal(okCase.responses[0].status, 200);

  const missingCase = createMockCtx({
    session: { role: 'waka_hubin', username: 'hubin' },
    queryImpl: async () => ({ rows: [], rowCount: 0 }),
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/student/location/reset/000000000'), missingCase.ctx);
  assert.equal(missingCase.responses[0].status, 404);
});

test('Stage 3 frontend fixes remain intact (PageHeader, ImportData, PklLocationsPage, Mobile Views, StudentLayout)', () => {
  const pageHeader = readFileSync(new URL('../src/components/monitoring/ui/PageHeader.jsx', import.meta.url), 'utf8');
  assert.match(pageHeader, /rightContent/);
  assert.match(pageHeader, /customButtons/);

  const importData = readFileSync(new URL('../src/pages/admin/master_data/ImportData.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(importData, /row\.kelas\.split\(''\)/);
  assert.match(importData, /import\s+\{\s*PageHeader,\s*Badge\s*\}\s+from\s+'[^']*monitoring\/ui\/index\.js'/);

  const publicPkl = readFileSync(new URL('../src/pages/monitoring/public/PklLocationsPage.jsx', import.meta.url), 'utf8');
  assert.match(publicPkl, /color-mix\(in srgb/);
  assert.doesNotMatch(publicPkl, /label:\s*'Menunggu'/);

  const jurnalAdmin = readFileSync(new URL('../src/pages/admin/pkl/JurnalAdmin.jsx', import.meta.url), 'utf8');
  assert.match(jurnalAdmin, /md:hidden/);
  assert.match(jurnalAdmin, /hidden md:block/);

  const laporanAdmin = readFileSync(new URL('../src/pages/admin/pkl/LaporanAdmin.jsx', import.meta.url), 'utf8');
  assert.match(laporanAdmin, /md:hidden/);
  assert.match(laporanAdmin, /hidden md:block/);

  const studentLayout = readFileSync(new URL('../src/components/monitoring/layout/StudentLayout.jsx', import.meta.url), 'utf8');
  assert.match(studentLayout, /\{passError &&/);
  assert.match(studentLayout, /\{passSuccess &&/);
});
