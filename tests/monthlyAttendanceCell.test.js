import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyAttendanceCell, monthlyAttendanceTotals } from '../src/utils/monthlyAttendanceCell.js';

test('monthly matrix shows actual scan hours and attendance status', () => {
  assert.match(monthlyAttendanceCell({ status: 'Hadir', in: '06:53:00', out: '14:10' }), /06:53.*14:10/s);
  assert.match(monthlyAttendanceCell({ status: 'Terlambat', in: '07:15' }), /bg-terlambat/);
  assert.match(monthlyAttendanceCell({ status: 'Libur', isHoliday: true, in: 'Libur' }), /LIBUR/);
  assert.match(monthlyAttendanceCell({ status: 'Izin' }), />I</);
  assert.match(monthlyAttendanceCell({ status: 'PKL' }), />PKL</);
});

test('monthly matrix totals count only the selected days and exclude holidays', () => {
  const people = [{ days: {
    1: { status: 'Hadir', in: '06:53' },
    2: { status: 'Terlambat', isLate: true, in: '07:15' },
    3: { status: 'Libur', isHoliday: true },
    4: { status: 'Izin' },
  } }];
  const totals = monthlyAttendanceTotals(people, [1, 2, 3, 4]);
  assert.deepEqual(totals.hadir, { 1: 1, 2: 1, 3: 0, 4: 0 });
  assert.deepEqual(totals.terlambat, { 1: 0, 2: 1, 3: 0, 4: 0 });
  assert.deepEqual(totals.izin, { 1: 0, 2: 0, 3: 0, 4: 1 });
});
