import test from 'node:test';
import assert from 'node:assert/strict';
import { attendanceStatusKey, getAttendanceStatusVisual, getAttendanceRecordVisualStatus } from './attendanceStatusVisuals.mjs';

test('label status absensi memiliki arti dan warna yang konsisten', () => {
  assert.equal(attendanceStatusKey('Sakit'), 'sakit');
  assert.equal(attendanceStatusKey('Izin'), 'izin');
  assert.equal(attendanceStatusKey('Alpha'), 'alpa');
  assert.equal(attendanceStatusKey('Libur Asesmen'), 'libur');
  assert.equal(attendanceStatusKey('Terlambat'), 'terlambat');
  assert.equal(attendanceStatusKey('Menunggu'), 'pending');
  assert.equal(attendanceStatusKey('Ditolak'), 'rejected');
  assert.equal(getAttendanceStatusVisual('Sakit').label, 'Sakit');
  assert.equal(getAttendanceStatusVisual('Libur Asesmen').label, 'Libur');
  assert.notEqual(getAttendanceStatusVisual('Alpa').badge, getAttendanceStatusVisual('Sakit').badge);
});

test('tampilan hari libur dan izin resmi mendahului scan hadir', () => {
  assert.equal(getAttendanceRecordVisualStatus({ isLibur: true, isHadir: true, status: 'Asesmen Sumatif' }), 'libur');
  assert.equal(getAttendanceRecordVisualStatus({ isIzin: true, isHadir: true, status: 'Sakit' }), 'Sakit');
  assert.equal(getAttendanceRecordVisualStatus({ isIzin: true, isHadir: true, status: 'Hadir' }), 'izin');
  assert.equal(getAttendanceRecordVisualStatus({ isLate: true, isHadir: true }), 'terlambat');
  assert.equal(getAttendanceRecordVisualStatus({ isHadir: true, status: 'Hadir (Hari Libur)' }), 'hadir');
  assert.equal(getAttendanceRecordVisualStatus(null, true), 'libur');
});
