import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStudentPresentAtSchool,
  getStudentTodayAttendanceSummary,
} from '../src/utils/studentAttendanceSummary.mjs';

test('on-campus count excludes PKL, permits and holidays but includes verified weekend visits', () => {
  assert.equal(isStudentPresentAtSchool({ status: 'PKL (Hadir)', in: 'PKL (Hadir)', isPkl: true }), false);
  assert.equal(isStudentPresentAtSchool({ status: 'Libur', in: 'Libur' }), false);
  assert.equal(isStudentPresentAtSchool({ status: 'Izin', in: '07:00', taps: ['07:00:00'] }), false);
  assert.equal(isStudentPresentAtSchool({ status: 'Hadir', in: '06:30', isWeekendHoliday: true }), true);
  assert.equal(isStudentPresentAtSchool({ status: 'Hadir', isManual: true }), true);
  assert.equal(isStudentPresentAtSchool({ status: 'Hadir (Mesin Error)', isManual: true }), true);
  assert.equal(isStudentPresentAtSchool({ out: '15:00' }), true);
});

test('mobile today summary matches desktop for present scans, manual notes, stale Alpa, and pre-scan state', () => {
  // Stale Alpa status when student actually scanned in must still resolve as Hadir (not Alpa)
  const scannedWithStaleAlpa = getStudentTodayAttendanceSummary({ status: 'Alpa', in: '06:45' });
  assert.equal(scannedWithStaleAlpa.type, 'hadir');
  assert.equal(scannedWithStaleAlpa.badgeStatus, 'hadir');
  assert.equal(scannedWithStaleAlpa.inTime, '06:45');

  // Variant Hadir status (e.g., Mesin Error / Tepat Waktu) without inTime must resolve as Hadir, never Alpa
  const mesinError = getStudentTodayAttendanceSummary({ status: 'Hadir (Mesin Error)', note: 'Mesin error' });
  assert.equal(mesinError.type, 'hadir');
  assert.equal(mesinError.badgeStatus, 'hadir');

  const tepatWaktu = getStudentTodayAttendanceSummary({ status: 'Tepat Waktu' });
  assert.equal(tepatWaktu.type, 'hadir');

  // No scan yet today must be neutral "belum_masuk" (unknown), NOT Alpa
  const notYetScanned = getStudentTodayAttendanceSummary(null, { isHoliday: false });
  assert.equal(notYetScanned.type, 'belum_masuk');
  assert.equal(notYetScanned.badgeStatus, 'unknown');
  assert.equal(notYetScanned.badgeText, 'Belum Masuk');

  // Explicit Alpa with no scan resolves as Alpa
  const explicitAlpa = getStudentTodayAttendanceSummary({ status: 'Alpa', in: 'Alpa' });
  assert.equal(explicitAlpa.type, 'alpa');
  assert.equal(explicitAlpa.badgeStatus, 'alpa');

  // Official permit still takes precedence over a scan
  const officialIzin = getStudentTodayAttendanceSummary({ status: 'Izin', in: '06:50', note: 'Keperluan keluarga' });
  assert.equal(officialIzin.type, 'izin');
  assert.equal(officialIzin.badgeStatus, 'izin');
});
