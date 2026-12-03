import test from 'node:test';
import assert from 'node:assert/strict';
import { isActivePklAttendanceDate, usesPklAttendanceOnDate } from '../server/utils/studentAttendanceSource.mjs';

test('completed PKL preserves historical attendance and returns current attendance to fingerprint', () => {
  const placement = { status: 'Selesai', start_date: '2026-11-02', end_date: '2026-11-27' };
  const today = '2026-12-03';
  assert.equal(isActivePklAttendanceDate(today, placement), false);
  assert.equal(usesPklAttendanceOnDate({ date: '2026-11-27', today, placement }), true);
  assert.equal(usesPklAttendanceOnDate({ date: '2026-11-30', today, placement }), false);
  assert.equal(usesPklAttendanceOnDate({ date: today, today, placement, hasPklCheckin: true }), false);
  assert.equal(usesPklAttendanceOnDate({ date: '2026-11-10', today, hasPklCheckin: true }), true);
  assert.equal(usesPklAttendanceOnDate({ date: '2026-11-10', today, placement: { status: 'nonaktif' } }), false);
  assert.equal(isActivePklAttendanceDate(today, { ...placement, status: 'aktif' }), false);
  assert.equal(isActivePklAttendanceDate('2026-11-27', { ...placement, status: 'aktif' }), true);
});
