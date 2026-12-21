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

test('POST /api/pkl/student/location rejects with 409 when verified company quota is full and allows when slot is free', async () => {
  const fullCase = createMockCtx({
    session: { role: 'siswa', username: '242510099' },
    body: { location_id: 5 },
    queryImpl: async (sql) => {
      if (sql.includes('SELECT location_update_count')) return { rows: [{ location_update_count: 0 }], rowCount: 1 };
      if (sql.includes('SELECT id, verified, status, kuota FROM pkl_locations')) {
        return { rows: [{ id: 5, verified: true, status: 'aktif', kuota: 2 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    clientQueryImpl: async (sql) => {
      if (sql.includes('AS occupied')) return { rows: [{ occupied: 2 }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    },
  });
  await handlePklRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/pkl/student/location'), fullCase.ctx);
  assert.equal(fullCase.responses[0].status, 409);
  assert.match(fullCase.responses[0].payload.error, /Kuota perusahaan ini sudah penuh/i);

  const okCase = createMockCtx({
    session: { role: 'siswa', username: '242510099' },
    body: { location_id: 5 },
    queryImpl: async (sql) => {
      if (sql.includes('SELECT location_update_count')) return { rows: [{ location_update_count: 0 }], rowCount: 1 };
      if (sql.includes('SELECT id, verified, status, kuota FROM pkl_locations')) {
        return { rows: [{ id: 5, verified: true, status: 'aktif', kuota: 3 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    clientQueryImpl: async (sql) => {
      if (sql.includes('AS occupied')) return { rows: [{ occupied: 2 }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    },
  });
  await handlePklRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/pkl/student/location'), okCase.ctx);
  assert.equal(okCase.responses[0].status, 200);
  assert.equal(okCase.responses[0].payload.ok, true);
});

test('Stage 5A P0 fixes remain intact across DataPerusahaan, ImportData, TeacherLayout, LaporanAdmin, KelolaAdministrasiPKL, SiswaBinaan, StudentLayout, and auth-server', () => {
  const dataPerusahaan = readFileSync(new URL('../src/pages/admin/master_data/DataPerusahaan.jsx', import.meta.url), 'utf8');
  assert.match(dataPerusahaan, /handleDownloadImportTemplate\s*=\s*async\s*\(\)\s*=>\s*\{[\s\S]*?import\('exceljs'\)/);
  assert.match(dataPerusahaan, /inputMode="decimal"/);

  const importData = readFileSync(new URL('../src/pages/admin/master_data/ImportData.jsx', import.meta.url), 'utf8');
  assert.match(importData, /'nama perusahaan':\s*'namaPerusahaan'/);
  assert.match(importData, /'tanggal mulai':\s*'tanggalMulai'/);
  assert.match(importData, /'tanggal selesai':\s*'tanggalSelesai'/);

  const teacherLayout = readFileSync(new URL('../src/components/monitoring/layout/TeacherLayout.jsx', import.meta.url), 'utf8');
  assert.match(teacherLayout, /isRouteBlocked\s*\?\s*<Navigate\s+to="\/pkl-teacher"\s+replace\s*\/>/);

  const laporanAdmin = readFileSync(new URL('../src/pages/admin/pkl/LaporanAdmin.jsx', import.meta.url), 'utf8');
  assert.match(laporanAdmin, /mapping\.teacher_name/);
  assert.match(laporanAdmin, /derivedReadOnly/);

  const adminPkl = readFileSync(new URL('../src/pages/admin/pkl/KelolaAdministrasiPKL.jsx', import.meta.url), 'utf8');
  assert.match(adminPkl, /effectiveReadOnly/);
  assert.match(adminPkl, /fetch\("\/api\/settings\/pkl",\s*\{\s*method:\s*"PUT"/);

  const siswaBinaan = readFileSync(new URL('../src/pages/monitoring/teacher/SiswaBinaan.jsx', import.meta.url), 'utf8');
  assert.match(siswaBinaan, /\/api\/pkl\/grades/);
  assert.match(siswaBinaan, /\/api\/pkl\/mutasi\/\$\{id\}\/acc/);

  const studentLayout = readFileSync(new URL('../src/components/monitoring/layout/StudentLayout.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(studentLayout, /navigate\('\/login'\)/);

  const authServer = readFileSync(new URL('../server/auth-server.mjs', import.meta.url), 'utf8');
  assert.match(authServer, /!\(usePklAttendance && hasSelfCheckin\)/);
  assert.match(authServer, /IZIN\|SAKIT\|DISPENSASI/);
});
