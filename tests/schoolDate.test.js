import test from 'node:test';
import assert from 'node:assert/strict';
import { getSchoolDate } from '../src/utils/schoolDate.js';
import { getJurnalSubmissionStatus } from '../src/utils/jurnalHelpers.js';

test('school dates change at midnight WIB, including month and year boundaries', () => {
  for (const [timestamp, date] of [
    ['2026-12-02T16:59:59Z', '2026-12-02'],
    ['2026-12-02T17:00:00Z', '2026-12-03'],
    ['2026-12-31T17:00:00Z', '2027-01-01'],
    ['2028-02-28T17:00:00Z', '2028-02-29'],
  ]) assert.equal(getSchoolDate(new Date(timestamp)), date);
});

test('yesterday journal is overdue even before 07:00 WIB', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-02T23:00:00Z') });
  assert.equal(getSchoolDate(), '2026-12-03');
  assert.equal(getJurnalSubmissionStatus('2026-12-02', null).status, 'unsubmitted_past');
  assert.equal(getJurnalSubmissionStatus('2026-12-03', null).status, 'unsubmitted');
});
