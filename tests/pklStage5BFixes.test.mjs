import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Stage 5B Admin/Hubin RBAC, DataSiswa, PenugasanGuru, AbsensiSettings, fiturStore, DashboardPKL fixes remain intact', () => {
  const dataSiswa = readFileSync(new URL('../src/pages/admin/master_data/DataSiswa.jsx', import.meta.url), 'utf8');
  assert.match(dataSiswa, /handleTingkatChange\s*=\s*async\s*\(newTingkat\)\s*=>\s*\{\s*if\s*\(readOnly\)\s*return;/);
  assert.match(dataSiswa, /s\.is_mutasi/);
  assert.match(dataSiswa, /durasiBulan/);

  const adminApp = readFileSync(new URL('../src/AdminApp.jsx', import.meta.url), 'utf8');
  assert.match(adminApp, /sekretaris_hubin:[\s\S]*?"pkl_penugasan"/);
  assert.match(adminApp, /anggota_hubin:[\s\S]*?"pkl_absensi_setting"/);

  const router = readFileSync(new URL('../src/components/admin/AdminContentRouter.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(router, /case"pkl_lokasi":[\s\S]{0,80}setActiveTab\("pkl_data_perusahaan"\)/);
  assert.match(router, /readOnly=\{isTabReadOnly\("pkl_import"\)\}/);

  const penugasan = readFileSync(new URL('../src/pages/admin/pkl/PenugasanGuru.jsx', import.meta.url), 'utf8');
  assert.match(penugasan, /t\.preferredMajor/);
  assert.match(penugasan, /bulkTeacherSelectOptions/);

  const absensiSettings = readFileSync(new URL('../src/pages/admin/hikvision/AbsensiSettings.jsx', import.meta.url), 'utf8');
  assert.match(absensiSettings, /draftMetode/);
  assert.doesNotMatch(absensiSettings, /382 data siswa/);

  const fiturStore = readFileSync(new URL('../src/store/monitoring/fiturStore.js', import.meta.url), 'utf8');
  assert.match(fiturStore, /setDatabaseSnapshot/);
  assert.match(fiturStore, /attendance:\s*boolVal/);

  const dashboardPkl = readFileSync(new URL('../src/pages/admin/pkl/DashboardPKL.jsx', import.meta.url), 'utf8');
  assert.match(dashboardPkl, /j\.status === 'revision'/);
  assert.doesNotMatch(dashboardPkl, /100% Kelas XII/);
});

test('Stage 5B Student, Teacher, and Public PKL fixes remain intact', () => {
  const profil = readFileSync(new URL('../src/pages/monitoring/student/ProfilSiswa.jsx', import.meta.url), 'utf8');
  assert.match(profil, /data\.message \|\| data\.error/);

  const studentLayout = readFileSync(new URL('../src/components/monitoring/layout/StudentLayout.jsx', import.meta.url), 'utf8');
  assert.match(studentLayout, /navigate\('\/student\/profil'\)/);
  assert.match(studentLayout, /Password Lama/);

  const kartu = readFileSync(new URL('../src/pages/monitoring/student/KartuPelajar.jsx', import.meta.url), 'utf8');
  assert.match(kartu, /#high-res-card-export/);

  const riwayat = readFileSync(new URL('../src/pages/monitoring/student/RiwayatAbsensi.jsx', import.meta.url), 'utf8');
  assert.match(riwayat, /MONTH_OPTIONS/);
  assert.match(riwayat, /date <= todayJkt/);

  const logbook = readFileSync(new URL('../src/pages/monitoring/student/Logbook.jsx', import.meta.url), 'utf8');
  assert.match(logbook, /handleDeleteLogbook/);

  const adminSiswa = readFileSync(new URL('../src/pages/monitoring/student/AdministrasiSiswa.jsx', import.meta.url), 'utf8');
  assert.match(adminSiswa, /handlePrintSurat/);
  assert.match(adminSiswa, /handlePrintSertifikat/);
  assert.match(adminSiswa, /'nilai', 'Nilai & Sertifikat'/);

  const appJsx = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.match(appJsx, /strict=\{true\}/);

  const kunjungan = readFileSync(new URL('../src/pages/monitoring/teacher/KunjunganPKL.jsx', import.meta.url), 'utf8');
  assert.match(kunjungan, /allowedRadius/);

  const validasi = readFileSync(new URL('../src/pages/monitoring/teacher/ValidasiJurnal.jsx', import.meta.url), 'utf8');
  assert.match(validasi, /\/api\/pkl\/logbooks\?limit=1000/);
  assert.match(validasi, /onRetry=\{fetchLogbooks\}/);

  const publicPkl = readFileSync(new URL('../src/pages/monitoring/public/PklLocationsPage.jsx', import.meta.url), 'utf8');
  const publicMap = readFileSync(new URL('../src/pages/monitoring/public/PklLocationsMap.jsx', import.meta.url), 'utf8');
  assert.match(publicPkl, /lazy\(\(\) => import\('\.\/PklLocationsMap\.jsx'\)\)/);
  assert.match(publicMap, /map\.invalidateSize\(\)/);
  assert.doesNotMatch(publicPkl, /uniqueJurusans\.slice\(0,\s*6\)/);
  assert.match(publicPkl, /loadError/);
});
