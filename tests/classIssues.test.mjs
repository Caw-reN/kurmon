import test from 'node:test';
import assert from 'node:assert/strict';
import { buildClassIssues } from '../src/utils/classIssues.mjs';
const student = { nis: '001', name: 'Siswa A', nisn: '123', class_name: 'X TKJ 1' };
const options = { month: '2026-12', today: '2026-12-03' };
const row = (tanggal, status = 'Terlambat', approval_status = 'otomatis', siswa_nis = '001') => ({ siswa_nis, tanggal, status, approval_status });

test('counts distinct dates and only scoped students', () => {
  const records = [row('2026-12-01'), row('2026-12-01'), row('2026-12-02'), row('2026-12-03'), row('2026-12-03', 'Alpa', 'approved', '002')];
  const result = buildClassIssues([student], records, options);
  assert.equal(result.length, 1);
  assert.equal(result[0].issues[0].label, 'Terlambat 3 hari');
  assert.equal(result[0].issues.length, 1);
});
test('excludes future dates, other months, holidays and unapproved absence', () => {
  const records = [row('2026-12-04', 'Alpa', 'approved'), row('2026-11-03', 'Alpa', 'approved'), row('2026-12-02', 'Alpa', 'rejected'), row('2026-12-03', 'Belum Scan', 'otomatis'), { ...row('2026-12-01', 'Alpa', 'approved'), isLibur: true }];
  assert.deepEqual(buildClassIssues([student], records, options), []);
});
test('pending permits are separate from approved absence', () => {
  const result = buildClassIssues([student], [row('2026-12-01', 'Izin', 'pending'), row('2026-12-02', 'Sakit', 'rejected'), row('2026-12-03', 'Alpa', 'approved')], options);
  assert.deepEqual(result[0].issues.map(issue => issue.type), ['absent', 'pending']);
  assert.equal(result[0].issues[1].dates.length, 1);
});
test('never generates absence for students without attendance records', () => {
  assert.deepEqual(buildClassIssues([student], [], options), []);
  assert.deepEqual(buildClassIssues([{ ...student, nisn: '' }], [], options)[0].issues.map(issue => issue.type), ['identity']);
});
