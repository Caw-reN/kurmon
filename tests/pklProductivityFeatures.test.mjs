import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { handlePklRoutes } from '../server/routes/pkl.mjs';

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function createMutasiMockHandler({ studentRow, pendingRows = [], targetLocation = null }) {
  const inserted = [];
  const client = {
    async query(sql, params) {
      const normalized = String(sql).trim().toUpperCase();
      if (normalized === 'BEGIN' || normalized === 'COMMIT' || normalized === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (normalized.includes('FROM PKL_LOCATIONS L') && normalized.includes('WHERE L.ID = $1')) {
        return { rows: targetLocation ? [targetLocation] : [], rowCount: targetLocation ? 1 : 0 };
      }
      if (normalized.startsWith('INSERT INTO PKL_MUTASI')) {
        inserted.push(params);
        return { rows: [{ id: 99 }], rowCount: 1 };
      }
      throw new Error(`Unexpected client query: ${sql}`);
    },
    release() {},
  };

  const dbPool = {
    async query(sql) {
      const normalized = String(sql).trim().toUpperCase();
      if (normalized.includes('FROM PKL_STUDENTS WHERE NIS = $1')) {
        return { rows: studentRow ? [studentRow] : [], rowCount: studentRow ? 1 : 0 };
      }
      if (normalized.includes('FROM PKL_MUTASI WHERE NIS = $1')) {
        return { rows: pendingRows, rowCount: pendingRows.length };
      }
      throw new Error(`Unexpected pool query: ${sql}`);
    },
    async connect() {
      return client;
    },
  };

  let response = null;
  const ctx = {
    dbPool,
    send(_req, _res, status, payload) {
      response = { status, payload };
    },
    sendDatabaseError(_req, _res, err) {
      response = { status: 500, payload: { ok: false, error: err?.message || 'db error' } };
    },
    readJsonBody: async (req) => req.body,
    requireAuthenticated: () => ({ role: 'siswa', nis: '2025001', username: '2025001' }),
    getSession: () => ({ role: 'siswa', nis: '2025001', username: '2025001' }),
    readMainPayload: async () => ({}),
    isMonitoringAdmin: () => false,
    isAdminRole: () => false,
  };

  return {
    inserted,
    async invoke(body) {
      response = null;
      await handlePklRoutes(
        { method: 'POST', body },
        {},
        new URL('http://localhost/api/pkl/mutasi'),
        ctx
      );
      return response;
    },
  };
}

test('POST /api/pkl/mutasi accepts verified active new_location_id with available quota', async () => {
  const { invoke, inserted } = createMutasiMockHandler({
    studentRow: { location_id: 10 },
    targetLocation: { id: 25, nama_perusahaan: 'PT Mitra Jaya', verified: true, status: 'aktif', kuota: 5, placed_count: 2 },
  });
  const res = await invoke({ new_location_id: 25, alasan: 'Lokasi terlalu jauh dari tempat tinggal siswa' });
  assert.equal(res.status, 200);
  assert.equal(res.payload.ok, true);
  assert.equal(inserted.length, 1);
  assert.deepEqual(inserted[0], ['2025001', 10, 25, 'PT Mitra Jaya', 'Lokasi terlalu jauh dari tempat tinggal siswa']);
});

test('POST /api/pkl/mutasi rejects same new_location_id as current placement', async () => {
  const { invoke, inserted } = createMutasiMockHandler({
    studentRow: { location_id: 10 },
  });
  const res = await invoke({ new_location_id: 10, alasan: 'Ingin pindah tempat karena kendala transportasi' });
  assert.equal(res.status, 400);
  assert.equal(res.payload.ok, false);
  assert.equal(inserted.length, 0);
});

test('POST /api/pkl/mutasi rejects unverified or inactive new_location_id', async () => {
  const { invoke, inserted } = createMutasiMockHandler({
    studentRow: { location_id: 10 },
    targetLocation: { id: 26, nama_perusahaan: 'PT Pending', verified: false, status: 'pending', kuota: 5, placed_count: 0 },
  });
  const res = await invoke({ new_location_id: 26, alasan: 'Ingin pindah ke perusahaan mitra lain yang lebih dekat' });
  assert.equal(res.status, 400);
  assert.equal(res.payload.ok, false);
  assert.equal(inserted.length, 0);
});

test('POST /api/pkl/mutasi rejects verified location when quota is full', async () => {
  const { invoke, inserted } = createMutasiMockHandler({
    studentRow: { location_id: 10 },
    targetLocation: { id: 27, nama_perusahaan: 'PT Penuh', verified: true, status: 'aktif', kuota: 3, placed_count: 3 },
  });
  const res = await invoke({ new_location_id: 27, alasan: 'Ingin pindah ke perusahaan mitra lain yang lebih dekat' });
  assert.equal(res.status, 409);
  assert.equal(res.payload.ok, false);
  assert.equal(inserted.length, 0);
});

test('PKL productivity UI features are wired with CustomSelect and no raw emojis', () => {
  const jurnalAdmin = readSrc('src/pages/admin/pkl/JurnalAdmin.jsx');
  assert.match(jurnalAdmin, /handleBulkApprove/);
  assert.match(jurnalAdmin, /Setujui Terpilih/);
  assert.match(jurnalAdmin, /confirmAsync/);

  const validasiJurnal = readSrc('src/pages/monitoring/teacher/ValidasiJurnal.jsx');
  assert.match(validasiJurnal, /handleBulkApprove/);
  assert.match(validasiJurnal, /Setujui Terpilih/);
  assert.match(validasiJurnal, /confirmAsync/);

  const adminSiswa = readSrc('src/pages/monitoring/student/AdministrasiSiswa.jsx');
  assert.match(adminSiswa, /CustomSelect/);
  assert.match(adminSiswa, /new_location_id/);
  assert.match(adminSiswa, /Mitra Terverifikasi/);

  const dataPerusahaan = readSrc('src/pages/admin/master_data/DataPerusahaan.jsx');
  assert.match(dataPerusahaan, /ModalPinPickerMap/);
  assert.match(dataPerusahaan, /useMapEvents/);
  assert.match(dataPerusahaan, /draggable=\{true\}/);

  const kunjungan = readSrc('src/pages/monitoring/teacher/KunjunganPKL.jsx');
  assert.match(kunjungan, /photoPreview/);
  assert.match(kunjungan, /Lihat Foto/);
});

test('Prayer schedule is integrated into existing headers only and displays today only', () => {
  const schoolPrayer = readSrc('src/components/common/SchoolPrayerSchedule.jsx');
  assert.match(schoolPrayer, /day=today/);
  assert.doesNotMatch(schoolPrayer, /day=week|day=tomorrow|7 Hari|Besok/);

  const dashboardPrayer = readSrc('src/components/common/DashboardPrayerSchedule.jsx');
  assert.match(dashboardPrayer, /createPortal/);
  assert.doesNotMatch(dashboardPrayer, /showModal|Jangan Tampilkan/);

  // No standalone container stacked above dashboards
  assert.doesNotMatch(readSrc('src/components/admin/AdminContentRouter.jsx'), /DashboardPrayerSchedule/);
  assert.doesNotMatch(readSrc('src/pages/monitoring/student/Dashboard.jsx'), /DashboardPrayerSchedule/);
  assert.doesNotMatch(readSrc('src/pages/monitoring/teacher/Dashboard.jsx'), /DashboardPrayerSchedule/);

  // Integrated cleanly in existing headers
  assert.match(readSrc('src/components/admin/AdminHeader.jsx'), /DashboardPrayerSchedule/);
  assert.match(readSrc('src/pages/DashboardPage.jsx'), /DashboardPrayerSchedule/);
  assert.match(readSrc('src/components/monitoring/layout/StudentLayout.jsx'), /DashboardPrayerSchedule/);
  assert.match(readSrc('src/components/monitoring/layout/TeacherLayout.jsx'), /DashboardPrayerSchedule/);
  // Dark mode support on prayer popover
  assert.match(dashboardPrayer, /dark:bg-\[#121216\]/);
  assert.match(schoolPrayer, /dark:text-white/);
});

test('Teacher dashboard stats, PKL filters, Google Maps links, and Kepsek bundle split are wired cleanly', () => {
  const dashboardPage = readSrc('src/pages/DashboardPage.jsx');
  assert.match(dashboardPage, /s\.class_name,\s*s\.kelas/);
  assert.match(dashboardPage, /todayTotalJp/);
  assert.match(dashboardPage, /JP \(\$\{todayClasses\.length\} Sesi\)/);

  const jurnalAdmin = readSrc('src/pages/admin/pkl/JurnalAdmin.jsx');
  assert.match(jurnalAdmin, /filterClass/);
  assert.match(jurnalAdmin, /filterCompany/);
  assert.match(jurnalAdmin, /filterDateFrom/);

  const validasiJurnal = readSrc('src/pages/monitoring/teacher/ValidasiJurnal.jsx');
  assert.match(validasiJurnal, /filterCompany/);
  assert.match(validasiJurnal, /filterDateFrom/);

  const dataPerusahaan = readSrc('src/pages/admin/master_data/DataPerusahaan.jsx');
  assert.match(dataPerusahaan, /buildGoogleMapsUrl/);
  assert.match(dataPerusahaan, /Google Maps/);

  const kunjungan = readSrc('src/pages/monitoring/teacher/KunjunganPKL.jsx');
  assert.match(kunjungan, /Buka di Google Maps/);
  assert.doesNotMatch(kunjungan, /storeAuthToken/);

  const pushUtils = readSrc('src/utils/pushUtils.js');
  assert.match(pushUtils, /getStoredSessionId/);
  assert.doesNotMatch(pushUtils, /getStoredAuthToken/);

  const kepsek = readSrc('src/components/admin/KepsekExecutiveDashboard.jsx');
  assert.doesNotMatch(kepsek, /from ['"]recharts['"]/);
  assert.match(kepsek, /MiniDonutRing/);
  assert.match(kepsek, /lazy\(\(\) => import\('\.\/AttendanceTrendChartCard\.jsx'\)\)/);

  const sidebar = readSrc('src/components/admin/AdminSidebar.jsx');
  assert.doesNotMatch(sidebar, /href="\/pkl-teacher"/);
  assert.match(sidebar, /pklMentorCount > 0/);
  assert.match(sidebar, /setActiveTab\?\.\('pkl_bimbingan'\)/);

  const router = readSrc('src/components/admin/AdminContentRouter.jsx');
  assert.match(router, /case"pkl_bimbingan"/);
  assert.match(router, /BimbinganPKLGuru/);
});
