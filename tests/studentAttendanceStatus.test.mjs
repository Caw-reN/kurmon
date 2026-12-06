import test from 'node:test';
import assert from 'node:assert/strict';
import { attendanceStatus } from '../src/pages/monitoring/student/attendanceStatus.mjs';

test('holidays and missing statuses never default to present', () => {
  assert.equal(attendanceStatus({ isLibur: true }), 'libur');
  assert.equal(attendanceStatus({ isLibur: true, status: 'hadir' }), 'libur');
  assert.equal(attendanceStatus({ isHadir: true, status: 'Hadir (Hari Libur)' }), 'hadir');
  assert.equal(attendanceStatus({ status: 'Libur Nasional' }), 'libur');
  assert.equal(attendanceStatus({}), 'unknown');
  assert.equal(attendanceStatus({ status: 'status baru' }), 'unknown');
});
test('explicit attendance remains valid including weekend work', () => {
  assert.equal(attendanceStatus({ date: '2026-12-05', status: 'Tepat Waktu' }), 'hadir');
  assert.equal(attendanceStatus({ status: 'terlambat' }), 'terlambat');
  assert.equal(attendanceStatus({ status: 'sakit' }), 'izin');
  assert.equal(attendanceStatus({ status: 'alpa' }), 'absen');
  assert.equal(attendanceStatus({ isExempt: true }), 'khusus');
});
