import test from 'node:test';
import assert from 'node:assert/strict';
import { rankDiligentStudents, rankDiligentClasses } from '../src/utils/studentDiligenceRanking.mjs';

test('class ranking compares verified attendance per student-day across different class sizes', () => {
  const present = { status: 'Hadir', in: '06:30', taps: ['06:30:10'] };
  const absent = { status: 'Alpa' };
  const students = [
    { class_name: 'X A', days: { 2: present, 3: present } },
    { class_name: 'X A', days: { 2: present, 3: absent } },
    { class_name: 'X B', days: { 2: present, 3: present } },
    { class_name: 'X B', days: { 2: present, 3: present } },
    { class_name: 'X B', days: { 2: present, 3: absent } },
    { class_name: 'X C', days: { 2: { status: 'PKL', isPkl: true } } },
  ];
  const result = rankDiligentClasses(students, 2026, 11);
  assert.deepEqual(result.map(group => group.class_name), ['X B', 'X A']);
  assert.equal(result[0].studentCount, 3);
  assert.equal(result[0].eligibleDays, 6);
  assert.equal(result[0].attendancePct, 83.3);
  assert.equal(result[1].studentCount, 2);
  assert.equal(result[1].attendancePct, 75);
});

test('class ranking excludes holiday and PKL days and gives approved absence precedence over scans', () => {
  const result = rankDiligentClasses([{
    class_name: 'XI A', days: {
      2: { status: 'Hadir', in: '06:30', taps: ['06:30:00'] },
      3: { status: 'Izin', in: '06:30', taps: ['06:30:00'] },
      4: { status: 'Hadir', in: '06:30', taps: ['06:30:00'], isHoliday: true },
      5: { status: 'PKL', isPkl: true },
      6: { status: 'Hadir', in: '06:30' },
    },
  }], 2026, 11);
  assert.equal(result[0].eligibleDays, 3);
  assert.equal(result[0].hadir, 1);
  assert.equal(result[0].izin, 1);
  assert.equal(result[0].tanpaScan, 1);
  assert.equal(result[0].attendancePct, 33.3);
});

test('class arrival time weights every verified check-in and punctuality breaks attendance ties', () => {
  const result = rankDiligentClasses([
    { class_name: 'X A', days: { 2: { status: 'Hadir', in: '06:00', taps: ['06:00:00'] }, 3: { status: 'Terlambat', in: '08:00', taps: ['08:00:00'], isLate: true } } },
    { class_name: 'X B', days: { 2: { status: 'Hadir', in: '06:30', taps: ['06:30:00'] }, 3: { status: 'Hadir', in: '06:30', taps: ['06:30:00'] } } },
  ], 2026, 11);
  assert.deepEqual(result.map(group => group.class_name), ['X B', 'X A']);
  assert.equal(result[0].onTimePct, 100);
  assert.equal(result[0].avgArrivalTime, '06:30');
  assert.equal(result[1].onTimePct, 50);
  assert.equal(result[1].avgArrivalTime, '07:00');
});

test('PKL and hadir without a matching biometric check-in do not earn diligent ranking points', () => {
  const pklDays = Object.fromEntries(Array.from({ length: 31 }, (_, index) => [index + 1, {
    status: 'PKL (Hadir)', in: 'PKL (Hadir)', isPkl: true,
  }]));
  const students = [
    { name: 'PKL sebulan', days: pklDays },
    { name: 'Hadir manual', days: { 2: { status: 'Hadir', in: '07:00', isManual: true } } },
    { name: 'Scan masuk sah', days: { 2: { status: 'Hadir', in: '06:25', taps: ['06:25:30', '15:05:00'] } } },
  ];
  const result = rankDiligentStudents(students, 2026, 11);
  assert.deepEqual(result.map(student => student.name), ['Scan masuk sah']);
  assert.equal(result[0].tepatWaktu, 1);
  assert.equal(result[0].avgArrivalTime, '06:26');
});

test('ranking ignores holidays and afternoon-only taps, and exposes unverified present days in percentage', () => {
  const result = rankDiligentStudents([{
    name: 'Siswa A',
    days: {
      2: { status: 'Hadir', in: '06:30', taps: ['06:30:00'] },
      3: { status: 'Hadir', in: '07:00' },
      4: { status: 'Hadir', out: '15:00', taps: ['15:00:00'] },
      5: { status: 'Terlambat', in: '07:30', taps: ['07:30:00'] },
      6: { status: 'Hadir', in: '06:00', taps: ['06:00:00'], isHoliday: true },
      7: { status: 'Hadir', in: '06:00', taps: ['06:00:00'] },
      9: { status: 'Izin', in: '06:15', taps: ['06:15:00'] },
      10: { status: 'PKL', isPkl: true },
    },
  }], 2026, 11);
  assert.equal(result[0].hadir, 2);
  assert.equal(result[0].tepatWaktu, 1);
  assert.equal(result[0].terlambat, 1);
  assert.equal(result[0].tanpaScan, 2);
  assert.equal(result[0].izin, 1);
  assert.equal(result[0].attendancePct, 40);
});
