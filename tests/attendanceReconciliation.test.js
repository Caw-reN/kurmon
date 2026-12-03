import test from 'node:test';
import assert from 'node:assert/strict';
import { findIncompleteFingerprintDays } from '../src/utils/attendanceReconciliation.js';

test('reconciliation finds only incomplete fingerprint pairs on completed school days', () => {
  const tap = { taps: ['07:01:00'], in: '07:01', out: null };
  const student = { nis: '123', days: {
    1: tap,
    2: { ...tap, in: null, out: '14:00' },
    3: { ...tap, out: '14:00' },
    4: { ...tap, isWeekendHoliday: true },
    5: { ...tap, isPkl: true },
    6: { ...tap, taps: [] },
    7: tap,
  } };
  const result = findIncompleteFingerprintDays([student], [1, 2, 3, 4, 5, 6, 7, 8], '2026-12', '2026-12-07');
  assert.deepEqual(result.map(({ day, timeIn, timeOut }) => [day, timeIn, timeOut]), [
    [2, null, '14:00'],
    [1, '07:01', null],
  ]);
});
