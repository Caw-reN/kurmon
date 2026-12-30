import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import QRCode from 'qrcode';
import { handlePklRoutes } from '../server/routes/pkl.mjs';
import {
  calculatePklGradeSummary,
  buildSuratPengantarHtml,
  buildSertifikatPklHtml,
  printSuratPengantar,
} from '../src/utils/pklDocuments.js';

function createMockCtx({ session, body = {}, queryImpl }) {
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
        query: async (sql, params) => qFn(sql, params),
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

test('PKL routes stop after the authentication guard sends its response', async () => {
  for (const [method, path] of [
    ['POST', '/api/pkl/locations'],
    ['POST', '/api/pkl/student/location'],
    ['POST', '/api/pkl/logbooks/student'],
  ]) {
    const { ctx, responses } = createMockCtx({ session: null });
    ctx.requireAuthenticated = (req, res) => {
      ctx.send(req, res, 403, { ok: false });
      return null;
    };
    await handlePklRoutes({ method }, {}, new URL(path, 'http://localhost'), ctx);
    assert.deepEqual(responses.map(response => response.status), [403]);
  }
});

test('PUT /api/pkl/surat-pengantar/:id/reject enforces Hubin role, validates ID, and updates status to ditolak', async () => {
  const denied = createMockCtx({ session: { role: 'kepsek', username: 'kepsek' } });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/surat-pengantar/12/reject'), denied.ctx);
  assert.equal(denied.responses[0].status, 403);

  const deniedAnggota = createMockCtx({ session: { role: 'anggota_hubin', isHubin: true, username: 'anggota' } });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/surat-pengantar/12/reject'), deniedAnggota.ctx);
  assert.equal(deniedAnggota.responses[0].status, 403);

  const deniedDashboardStudent = createMockCtx({ session: { role: 'siswa', username: '242510001' } });
  await handlePklRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/pkl/dashboard-stats'), deniedDashboardStudent.ctx);
  assert.equal(deniedDashboardStudent.responses[0].status, 403);

  const badId = createMockCtx({ session: { role: 'waka_hubin', username: 'hubin' } });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/surat-pengantar/abc/reject'), badId.ctx);
  assert.equal(badId.responses[0].status, 400);

  const missing = createMockCtx({
    session: { role: 'waka_hubin', username: 'hubin' },
    queryImpl: async () => ({ rows: [], rowCount: 0 }),
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/surat-pengantar/999/reject'), missing.ctx);
  assert.equal(missing.responses[0].status, 404);

  const ok = createMockCtx({
    session: { role: 'waka_hubin', username: 'hubin' },
    queryImpl: async (sql) => {
      assert.match(sql, /status\s*=\s*'ditolak'/i);
      return { rows: [{ id: 12 }], rowCount: 1 };
    },
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/surat-pengantar/12/reject'), ok.ctx);
  assert.equal(ok.responses[0].status, 200);
  assert.equal(ok.responses[0].payload.ok, true);
});

test('GET /api/pkl/grades scopes student and teacher responses while allowing Hubin/Kepsek full read', async () => {
  const stored = {
    '242510001': { nis: '242510001', sikap: 90, teknis: 88, laporan: 85, nilaiAkhir: 88, huruf: 'A', predikat: 'Sangat Baik' },
    '242510002': { nis: '242510002', sikap: 78, teknis: 80, laporan: 75, nilaiAkhir: 78, huruf: 'B', predikat: 'Baik' },
  };
  const queryImpl = async (sql) => {
    if (sql.includes("store_key = 'pkl_grades'")) {
      return { rows: [{ data: JSON.stringify(stored) }], rowCount: 1 };
    }
    if (sql.includes('FROM pkl_students WHERE teacher_code')) {
      return { rows: [{ nis: '242510002' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  const studentCtx = createMockCtx({ session: { role: 'siswa', username: '242510001' }, queryImpl });
  await handlePklRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/pkl/grades'), studentCtx.ctx);
  assert.equal(studentCtx.responses[0].status, 200);
  assert.deepEqual(Object.keys(studentCtx.responses[0].payload.data), ['242510001']);

  const teacherCtx = createMockCtx({ session: { role: 'guru', code: 'G01' }, queryImpl });
  await handlePklRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/pkl/grades'), teacherCtx.ctx);
  assert.equal(teacherCtx.responses[0].status, 200);
  assert.deepEqual(Object.keys(teacherCtx.responses[0].payload.data), ['242510002']);

  const kepsekCtx = createMockCtx({ session: { role: 'kepsek', username: 'kepsek' }, queryImpl });
  await handlePklRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/pkl/grades'), kepsekCtx.ctx);
  assert.equal(kepsekCtx.responses[0].status, 200);
  assert.deepEqual(Object.keys(kepsekCtx.responses[0].payload.data).sort(), ['242510001', '242510002']);
});

test('PUT /api/pkl/grades/:nis validates bounds, enforces teacher scope, and persists weighted summary', async () => {
  const deniedKepsek = createMockCtx({
    session: { role: 'kepsek', username: 'kepsek' },
    body: { sikap: 90, teknis: 90, laporan: 90 },
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/grades/242510001'), deniedKepsek.ctx);
  assert.equal(deniedKepsek.responses[0].status, 403);

  const deniedTeacher = createMockCtx({
    session: { role: 'guru', code: 'G01' },
    body: { sikap: 90, teknis: 90, laporan: 90 },
    queryImpl: async () => ({ rows: [], rowCount: 0 }),
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/grades/242510001'), deniedTeacher.ctx);
  assert.equal(deniedTeacher.responses[0].status, 403);

  const blankScore = createMockCtx({
    session: { role: 'waka_hubin', username: 'hubin' },
    body: { sikap: '', teknis: 90, laporan: 80 },
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/grades/242510001'), blankScore.ctx);
  assert.equal(blankScore.responses[0].status, 400);

  const outOfRange = createMockCtx({
    session: { role: 'waka_hubin', username: 'hubin' },
    body: { sikap: 105, teknis: 90, laporan: 80 },
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/grades/242510001'), outOfRange.ctx);
  assert.equal(outOfRange.responses[0].status, 400);

  let savedJson = null;
  const okSave = createMockCtx({
    session: { role: 'waka_hubin', username: 'hubin', name: 'Waka Hubin' },
    body: { sikap: 90, teknis: 86, laporan: 80, catatan: 'Disiplin baik', nomorSertifikat: 'SERT/01/2026' },
    queryImpl: async (sql, params) => {
      if (sql.includes('SELECT data FROM app_data')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO app_data')) {
        savedJson = JSON.parse(params[0]);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  });
  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/grades/242510001'), okSave.ctx);
  assert.equal(okSave.responses[0].status, 200);
  // 90*0.3 + 86*0.5 + 80*0.2 = 27 + 43 + 16 = 86 -> A (Sangat Baik)
  assert.equal(okSave.responses[0].payload.data.nilaiAkhir, 86);
  assert.equal(okSave.responses[0].payload.data.huruf, 'A');
  assert.equal(okSave.responses[0].payload.data.predikat, 'Sangat Baik');
  assert.equal(savedJson['242510001'].nomorSertifikat, 'SERT/01/2026');
});

test('PKL document utilities compute grades accurately and escape HTML safely', () => {
  const high = calculatePklGradeSummary({ sikap: 90, teknis: 88, laporan: 85 });
  assert.equal(high.nilaiAkhir, 88);
  assert.equal(high.huruf, 'A');
  assert.equal(high.predikat, 'Sangat Baik');

  const low = calculatePklGradeSummary({ sikap: 50, teknis: 55, laporan: 50 });
  assert.equal(low.huruf, 'D');
  assert.equal(low.predikat, 'Kurang');

  const suratHtml = buildSuratPengantarHtml({
    surat: {
      nomor_surat: '001/HUBIN/PKL/2026',
      nama_perusahaan: 'PT <script>alert(1)</script> Maju',
      pt_address: 'Bekasi',
      students: [{ nama: 'Ani & Budi', nis: '242510001', nisn: '001', kelas: 'XII TKJ 1' }],
    },
    appSettings: { schoolProfile: { nama_sekolah: 'SMK Karya Guna 2 Bekasi' } },
    pklSettings: { startDate: '2026-07-01', endDate: '2026-12-31' },
  });
  assert.match(suratHtml, /001\/HUBIN\/PKL\/2026/);
  assert.match(suratHtml, /SMK Karya Guna 2 Bekasi/);
  assert.match(suratHtml, /Ani &amp; Budi/);
  assert.doesNotMatch(suratHtml, /<script>alert\(1\)<\/script>/);

  const certHtml = buildSertifikatPklHtml({
    student: { nama: 'Raka <img src=x>', nis: '242510001', kelas: 'XII TKJ 1', jurusan: 'TKJ', perusahaan: 'PT Telkom' },
    grade: { sikap: 90, teknis: 92, laporan: 88, nomorSertifikat: 'SERT/2026/001' },
    appSettings: { schoolProfile: { nama_sekolah: 'SMK Karya Guna 2 Bekasi' } },
    pklSettings: { startDate: '2026-07-01', endDate: '2026-12-31' },
  });
  assert.match(certHtml, /SERTIFIKAT PRAKTIK KERJA LAPANGAN/);
  assert.match(certHtml, /SERT\/2026\/001/);
  assert.match(certHtml, /A \(Sangat Baik\)/);
  assert.doesNotMatch(certHtml, /<img src=x>/);
});

test('cetak surat PKL menyertakan QR arsip dan tempat tanda tangan setelah ACC Hubin', async (t) => {
  const writes = [];
  const popup = {
    document: { open() {}, write: (html) => writes.push(html), close() {}, images: [] },
    focus() {},
    print: t.mock.fn(),
  };
  globalThis.window = {
    location: { origin: 'https://sekolah.example' },
    open: t.mock.fn(() => popup),
  };
  t.after(() => { delete globalThis.window; });

  const surat = {
    status: 'acc_hubin', nomor_surat: '001/PKL/2026', nama_perusahaan: 'Mitra QA',
    qr_code: '523ab922-05d2-4b50-84bf-abb9489f8364',
  };
  const appSettings = { schoolProfile: { kepala_sekolah: 'Kepala Sekolah QA' } };
  const printing = printSuratPengantar({ surat, appSettings });
  assert.equal(globalThis.window.open.mock.callCount(), 1);
  await printing;
  const url = 'https://sekolah.example/validasi-siswa?kodeSurat=523ab922-05d2-4b50-84bf-abb9489f8364';
  assert.ok(writes[0].includes(`href="${url}"`));
  assert.ok(writes[0].includes(await QRCode.toDataURL(url, { margin: 4, width: 480 })));
  assert.match(writes[0], /class="signature-space"[\s\S]*Kepala Sekolah QA/);
  assert.match(writes[0], /Hubungan Industri/);

  await printSuratPengantar({ surat: { ...surat, status: 'ditolak' }, appSettings });
  assert.doesNotMatch(writes[1], /<div class="verification-box">/);
  assert.equal(popup.print.mock.callCount(), 2);
});

test('Stage 4 UI components wire Cetak Surat, Tolak Surat, Kunjungan DUDI, and Nilai & Sertifikat cleanly', () => {
  const adminPkl = readFileSync(new URL('../src/pages/admin/pkl/KelolaAdministrasiPKL.jsx', import.meta.url), 'utf8');
  assert.match(adminPkl, /handlePrintSurat/);
  assert.match(adminPkl, /rejectSurat/);
  assert.match(adminPkl, /\/api\/pkl\/surat-pengantar\/\$\{id\}\/reject/);

  const laporan = readFileSync(new URL('../src/pages/admin/pkl/LaporanAdmin.jsx', import.meta.url), 'utf8');
  assert.match(laporan, /key:\s*"kunjungan"/);
  assert.match(laporan, /key:\s*"nilai"/);
  assert.match(laporan, /\/api\/pkl\/kunjungan-guru/);
  assert.match(laporan, /\/api\/pkl\/grades/);
  assert.match(laporan, /handlePrintSertifikat/);
});
