import test from 'node:test';
import assert from 'node:assert/strict';
import { isStudentPresentAtSchool } from '../src/utils/studentAttendanceSummary.mjs';

test('on-campus count excludes PKL, permits and holidays but includes verified weekend visits', () => {
  assert.equal(isStudentPresentAtSchool({ status: 'PKL (Hadir)', in: 'PKL (Hadir)', isPkl: true }), false);
  assert.equal(isStudentPresentAtSchool({ status: 'Libur', in: 'Libur' }), false);
  assert.equal(isStudentPresentAtSchool({ status: 'Izin', in: '07:00', taps: ['07:00:00'] }), false);
  assert.equal(isStudentPresentAtSchool({ status: 'Hadir', in: '06:30', isWeekendHoliday: true }), true);
  assert.equal(isStudentPresentAtSchool({ status: 'Hadir', isManual: true }), true);
  assert.equal(isStudentPresentAtSchool({ out: '15:00' }), true);
});
