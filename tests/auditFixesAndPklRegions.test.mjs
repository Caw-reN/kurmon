import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  classifyPklRegion,
  resolveLocationMapCoords,
  buildPklRegionBreakdown,
  hasExactLocationCoords,
} from '../src/utils/pklRegionBreakdown.js';

function collectFiles(dir, result = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) collectFiles(full, result);
    else if (/\.(js|jsx|mjs)$/.test(entry)) result.push(full);
  }
  return result;
}

test('No synchronous unawaited window.confirm(...) calls remain in src/', () => {
  const files = collectFiles(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const violations = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const lines = src.split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (!line.includes('window.confirm(')) return;
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
      const isAwaitedOrWrapped =
        trimmed.includes('Promise.resolve(window.confirm(') ||
        trimmed.includes('await window.confirm(');
      if (!isAwaitedOrWrapped) {
        violations.push(`${file}:${idx + 1}: ${trimmed}`);
      }
    });
  }
  assert.deepEqual(violations, [], `Found raw synchronous window.confirm calls:\n${violations.join('\n')}`);
});

test('GlobalDialogProvider has dark mode text contrast classes', () => {
  const src = readFileSync(new URL('../src/components/GlobalDialogProvider.jsx', import.meta.url), 'utf8');
  assert.match(src, /text-slate-700 dark:text-slate-200/);
});

test('Server push scheduler respects Academic Calendar holidays/exemptions and SQL limits exist', () => {
  const pushSrc = readFileSync(new URL('../server/routes/push.mjs', import.meta.url), 'utf8');
  assert.match(pushSrc, /getHolidayInfoForDate/);
  assert.match(pushSrc, /getAcademicDayStatus/);
  assert.match(pushSrc, /isSchoolWideAcademicHoliday/);
  assert.match(pushSrc, /todayName === 'Sabtu'/);
  assert.match(pushSrc, /FROM push_subscriptions LIMIT 5000/);

  const pklSrc = readFileSync(new URL('../server/routes/pkl.mjs', import.meta.url), 'utf8');
  assert.match(pklSrc, /FROM pkl_submissions ORDER BY created_at DESC LIMIT 1000/);

  const kedisiplinanSrc = readFileSync(new URL('../server/routes/kedisiplinan.mjs', import.meta.url), 'utf8');
  assert.match(kedisiplinanSrc, /FROM kesiswaan_prestasi ORDER BY tanggal_prestasi DESC, id DESC LIMIT 1000/);
});

test('Telegram bot FAQ does not leak default admin credentials', () => {
  const botSrc = readFileSync(new URL('../server/telegram-bot.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(botSrc, /Password Default:\s*<code>admin123<\/code>/i);
  assert.doesNotMatch(botSrc, /Username:\s*<code>admin<\/code>\s*atau\s*<code>masadmin<\/code>/i);
});

test('Hubin KelolaAdministrasiPKL has Excel and Print recap export controls', () => {
  const src = readFileSync(new URL('../src/pages/admin/pkl/KelolaAdministrasiPKL.jsx', import.meta.url), 'utf8');
  assert.match(src, /handleExportExcel/);
  assert.match(src, /handlePrintRecap/);
  assert.match(src, /Rekap-Administrasi-PKL-/);
  assert.match(src, /Ekspor Excel/);
  assert.match(src, /Cetak Rekap/);
});

test('Superadmin system health & backup strip is wired into DashboardPage', () => {
  const dashSrc = readFileSync(new URL('../src/pages/DashboardPage.jsx', import.meta.url), 'utf8');
  assert.match(dashSrc, /SuperadminSystemHealthStrip/);
  const stripSrc = readFileSync(new URL('../src/components/admin/SuperadminSystemHealthStrip.jsx', import.meta.url), 'utf8');
  assert.match(stripSrc, /\/api\/health/);
  assert.match(stripSrc, /\/api\/backup\/list/);
  assert.doesNotMatch(stripSrc, /border-t-[24]/);
});

test('PKL region classifier breaks down Bekasi and Jakarta into detailed sub-regions', () => {
  assert.deepEqual(
    classifyPklRegion({ kota: 'Bekasi', alamat: 'Jl. R.A. Kartini No. 12, Margahayu, Bekasi Timur' }).parentRegion,
    'Bekasi'
  );
  assert.equal(
    classifyPklRegion({ kota: 'Bekasi', alamat: 'Jl. R.A. Kartini No. 12, Margahayu, Bekasi Timur' }).subRegion,
    'Bekasi Timur'
  );
  assert.equal(
    classifyPklRegion({ kota: 'Bekasi', alamat: 'Kawasan Industri MM2100, Cikarang Barat' }).subRegion,
    'Cikarang Barat'
  );
  assert.equal(
    classifyPklRegion({ kota: 'Jakarta Timur', alamat: 'Jl. Raya Cakung Cilincing Km 4, Jakarta Timur' }).parentRegion,
    'Jakarta'
  );
  assert.equal(
    classifyPklRegion({ kota: 'Jakarta Timur', alamat: 'Jl. Raya Cakung Cilincing Km 4, Jakarta Timur' }).subRegion,
    'Jakarta Timur'
  );
  assert.equal(
    classifyPklRegion({ kota: 'Jakarta', alamat: 'Jl. Daan Mogot, Cengkareng, Jakarta Barat' }).subRegion,
    'Jakarta Barat'
  );
  assert.equal(
    classifyPklRegion({ kota: 'Jakarta Utara', alamat: 'Kawasan Sunter, Tanjung Priok' }).subRegion,
    'Jakarta Utara'
  );
  // Jalan lintas daerah (Jl. Raya Narogong di Cileungsi Kab. Bogor tidak boleh tertukar ke Bantargebang Bekasi)
  const bogorCrossBorder = classifyPklRegion({ kota: 'Bogor', alamat: 'Jl. Raya Narogong, Cileungsi, Kab. Bogor' });
  assert.equal(bogorCrossBorder.parentRegion, 'Bogor');
  assert.equal(bogorCrossBorder.subRegion, 'Cileungsi / Gunung Putri');
  const jakartaCrossBorder = classifyPklRegion({ kota: 'Jakarta Timur', alamat: 'Jl. Raya Bekasi Km 22, Cakung, Jakarta Timur' });
  assert.equal(jakartaCrossBorder.parentRegion, 'Jakarta');
  assert.equal(jakartaCrossBorder.subRegion, 'Jakarta Timur');
});

test('resolveLocationMapCoords preserves exact GPS and provides regional fallback when missing', () => {
  const exact = resolveLocationMapCoords({ id: 1, lat: -6.245, lng: 107.015, kota: 'Bekasi' });
  assert.equal(exact.isEstimated, false);
  assert.equal(exact.lat, -6.245);
  assert.equal(exact.lng, 107.015);
  assert.equal(hasExactLocationCoords({ lat: -6.245, lng: 107.015 }), true);

  const missing = resolveLocationMapCoords({ id: 2, lat: null, lng: null, kota: 'Jakarta Barat', alamat: 'Kebon Jeruk' });
  assert.equal(missing.isEstimated, true);
  assert.ok(Number.isFinite(missing.lat) && Number.isFinite(missing.lng));
  assert.ok(missing.lat < -6.0 && missing.lat > -6.4);
  assert.equal(hasExactLocationCoords({ lat: 0, lng: 0 }), false);
});

test('buildPklRegionBreakdown aggregates parent regions and nested sub-regions accurately', () => {
  const sample = [
    { id: 1, kota: 'Bekasi', alamat: 'Margahayu, Bekasi Timur', lat: -6.24, lng: 107.01, placed_count: 10 },
    { id: 2, kota: 'Bekasi', alamat: 'MM2100, Cikarang Barat', lat: -6.28, lng: 107.10, placed_count: 25 },
    { id: 3, kota: 'Bekasi', alamat: 'EJIP, Cikarang Selatan', lat: null, lng: null, placed_count: 5 },
    { id: 4, kota: 'Jakarta Timur', alamat: 'Cakung, Jakarta Timur', lat: -6.20, lng: 106.93, placed_count: 8 },
    { id: 5, kota: 'Jakarta Barat', alamat: 'Grogol, Jakarta Barat', lat: null, lng: null, placed_count: 4 },
    { id: 6, kota: 'Jakarta Utara', alamat: 'Sunter, Jakarta Utara', lat: -6.14, lng: 106.87, placed_count: 3 },
  ];

  const breakdown = buildPklRegionBreakdown(sample);
  assert.equal(breakdown.length, 2);

  const bekasi = breakdown.find((r) => r.region === 'Bekasi');
  const jakarta = breakdown.find((r) => r.region === 'Jakarta');
  assert.equal(bekasi.locationCount, 3);
  assert.equal(bekasi.studentCount, 40);
  assert.equal(bekasi.exactGpsCount, 2);
  assert.equal(bekasi.estimatedGpsCount, 1);
  assert.deepEqual(
    bekasi.subRegions.map((s) => s.subRegion).sort(),
    ['Bekasi Timur', 'Cikarang Barat', 'Cikarang Selatan']
  );

  assert.equal(jakarta.locationCount, 3);
  assert.equal(jakarta.studentCount, 15);
  assert.deepEqual(
    jakarta.subRegions.map((s) => s.subRegion).sort(),
    ['Jakarta Barat', 'Jakarta Timur', 'Jakarta Utara']
  );
});

test('Public PKL endpoint includes all student-placed locations without exposing student PII', () => {
  const serverSrc = readFileSync(new URL('../server/auth-server.mjs', import.meta.url), 'utf8');
  const start = serverSrc.indexOf('url.pathname === "/api/monitoring/lokasi-pkl/public"');
  assert.ok(start > 0);
  const snippet = serverSrc.slice(start, start + 1200);
  assert.match(snippet, /OR COALESCE\(occ\.placed_count, 0\) > 0/);
  assert.doesNotMatch(snippet, /AS placed_count\s+FROM pkl_locations/);
  assert.doesNotMatch(snippet, /mst_students/);

  const publicPageSrc = readFileSync(new URL('../src/pages/monitoring/public/PklLocationsPage.jsx', import.meta.url), 'utf8');
  assert.match(publicPageSrc, /PklRegionBreakdownPanel/);
  assert.match(publicPageSrc, /isPublic=\{true\}/);
  assert.doesNotMatch(publicPageSrc, /placed_count/);
  assert.match(publicPageSrc, /setSelectedKota\('ALL'\)/);
});

test('Second-pass audit fixes: push arg order, backup strip payload & caching, WIB dates, forgot-password rate limit, prayer dedupe, and Hubin enhancements', () => {
  const pushSrc = readFileSync(new URL('../server/routes/push.mjs', import.meta.url), 'utf8');
  assert.match(pushSrc, /getHolidayInfoForDate\(academicCalendar,\s*calendarCategories,\s*todayDateStr,\s*className\)/);

  const stripSrc = readFileSync(new URL('../src/components/admin/SuperadminSystemHealthStrip.jsx', import.meta.url), 'utf8');
  assert.match(stripSrc, /\/api\/backup\/list\?lite=1/);
  assert.match(stripSrc, /backupRes\?\.data/);
  assert.match(stripSrc, /latestBackup\.createdAt/);
  assert.match(stripSrc, /health\?\.checks\?\.database === 'ok'/);

  const backupSrc = readFileSync(new URL('../server/routes/backup.mjs', import.meta.url), 'utf8');
  assert.match(backupSrc, /checksumCache/);
  assert.match(backupSrc, /lite/);

  const authRoutesSrc = readFileSync(new URL('../server/routes/auth.mjs', import.meta.url), 'utf8');
  assert.match(authRoutesSrc, /checkForgotPasswordRateLimit/);
  assert.match(authRoutesSrc, /429/);

  const serverSrc = readFileSync(new URL('../server/auth-server.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(serverSrc, /new Date\(\)\.toISOString\(\)\.split\('T'\)\[0\]/);
  assert.doesNotMatch(serverSrc, /kurmon_db_backup_\$\{new Date\(\)\.toISOString\(\)\.slice\(0,10\)\}/);
  assert.match(serverSrc, /FROM attendances WHERE student_nis = \$1 ORDER BY created_at DESC LIMIT 500/);
  assert.match(serverSrc, /FROM student_card_requests ORDER BY created_at DESC LIMIT 1000/);
  assert.match(serverSrc, /FROM siswa_keluar WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 2000/);
  assert.match(serverSrc, /FROM modul_ajar_guru ORDER BY uploaded_at DESC LIMIT 2000/);

  const prayerSrc = readFileSync(new URL('../src/components/common/SchoolPrayerSchedule.jsx', import.meta.url), 'utf8');
  assert.match(prayerSrc, /\{\s*enabled:\s*!externalState\s*\}/);

  const dashboardPklSrc = readFileSync(new URL('../src/pages/admin/pkl/DashboardPKL.jsx', import.meta.url), 'utf8');
  assert.match(dashboardPklSrc, /\{exactGpsCount\} Titik GPS/);
  assert.match(dashboardPklSrc, /handleExportRegionalExcel/);
  assert.match(dashboardPklSrc, /handlePrintRegionalRecap/);

  const perusahaanSrc = readFileSync(new URL('../src/pages/admin/master_data/DataPerusahaan.jsx', import.meta.url), 'utf8');
  assert.match(perusahaanSrc, /Belum Ada GPS/);
  assert.match(perusahaanSrc, /Deteksi Wilayah Peta/);

  const importSrc = readFileSync(new URL('../src/pages/admin/master_data/ImportData.jsx', import.meta.url), 'utf8');
  assert.match(importSrc, /classifyPklRegion/);
  assert.match(importSrc, /Deteksi Wilayah/);
});
