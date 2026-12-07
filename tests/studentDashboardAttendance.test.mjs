import test from 'node:test';
import assert from 'node:assert/strict';
import { getStudentDashboardAttendance } from '../src/pages/monitoring/student/dashboardAttendance.mjs';

test('dashboard siswa membedakan terlambat, hari libur, dan hadir tanpa scan masuk', () => {
  const late = getStudentDashboardAttendance({ status: 'Terlambat', isLate: true, timeIn: '07:30' });
  assert.equal(late.mascot, 'kara-kaget.svg');
  assert.equal(late.label, 'Terlambat');

  const holiday = getStudentDashboardAttendance({ status: 'Libur', isLibur: true });
  assert.equal(holiday.label, 'Libur');
  assert.equal(holiday.mascot, 'kara-senyum.svg');

  const presentOnHoliday = getStudentDashboardAttendance({ status: 'Hadir (Hari Libur)', isHadir: true, timeIn: '06:30' });
  assert.equal(presentOnHoliday.headline, 'Hadir di Hari Libur');

  const missingCheckIn = getStudentDashboardAttendance({ status: 'Hadir (Tanpa Scan Masuk)', isHadir: true, timeOut: '15:00' });
  assert.match(missingCheckIn.detail, /Jam masuk belum tercatat/);
});

test('dashboard siswa tidak menyamakan gagal memuat dengan belum absen', () => {
  assert.equal(getStudentDashboardAttendance(null, { error: true }).label, 'Periksa kembali');
  assert.equal(getStudentDashboardAttendance(null, { loading: true }).label, 'Memuat');
  assert.equal(getStudentDashboardAttendance(null, { isPklActive: true }).label, 'Belum check-in');
});
