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
  assert.equal(result[0].eligibleDays, 2);
  assert.equal(result[0].hadir, 1);
  assert.equal(result[0].izin, 1);
  assert.equal(result[0].tanpaScan, 1);
  assert.equal(result[0].attendancePct, 50);
});

test('class ranking waits for five completed school days without penalizing a small class', () => {
  const present = { status: 'Hadir', in: '06:30', taps: ['06:30:00'] };
  const absent = { status: 'Alpa' };
  const makeDays = values => Object.fromEntries([2, 3, 4, 5, 6].map((day, index) => [day, values[index]]));
  const students = [
    { class_name: 'Kecil', days: makeDays([present, present, present, present, present]) },
    { class_name: 'Kecil', days: makeDays([present, present, present, present, present]) },
    { class_name: 'Besar', days: makeDays([present, present, present, present, present]) },
    { class_name: 'Besar', days: makeDays([present, present, present, present, present]) },
    { class_name: 'Besar', days: makeDays([present, present, present, present, absent]) },
  ];
  const beforeDayEnds = rankDiligentClasses(students, 2026, 11, '2026-11-06');
  assert.equal(beforeDayEnds[0].completedSchoolDays, 4);
  assert.equal(beforeDayEnds[0].rank, null);
  const final = rankDiligentClasses(students, 2026, 11, '2026-11-07');
  assert.deepEqual(final.map(group => [group.class_name, group.rank]), [['Kecil', 1], ['Besar', 2]]);
  assert.equal(final[0].studentCount, 2);
  assert.equal(final[0].attendancePct, 100);
  assert.equal(final[1].attendancePct, 93.3);
});

test('mutated student contributes only before exit date and score ties have unique ranks', () => {
  const present = { status: 'Hadir', in: '06:30', taps: ['06:30:00'] };
  const students = [
    { class_name: 'XI A', is_mutasi: true, tanggal_keluar: '2026-11-06', days: { 2: present, 3: present, 4: present, 5: present, 6: present } },
    { class_name: 'XI B', days: { 2: present, 3: present, 4: present, 5: present, 6: { status: 'Libur', isHoliday: true } } },
  ];
  const result = rankDiligentClasses(students, 2026, 11, '2026-11-07');
  assert.equal(result[0].hadir, 4);
  assert.equal(result[0].eligibleDays, 4);
  assert.equal(result[0].rank, null);
  assert.equal(result[1].rank, null);
  const tied = rankDiligentClasses([
    { class_name: 'XI A', days: { 2: present, 3: present, 4: present, 5: present, 6: present } },
    { class_name: 'XI B', days: { 2: present, 3: present, 4: present, 5: present, 6: present } },
  ], 2026, 11, '2026-11-07');
  assert.deepEqual(tied.map(group => [group.class_name, group.rank]), [['XI A', 1], ['XI B', 2]]);
});

test('extra completed school day breaks equal attendance and punctuality rates', () => {
  const present = { status: 'Hadir', in: '06:30', taps: ['06:30:00'] };
  const fiveDays = { 2: present, 3: present, 4: present, 5: present, 6: present };
  const result = rankDiligentClasses([
    { class_name: 'X MP 1', days: fiveDays },
    { class_name: 'X MP 2', days: { ...fiveDays, 9: present } },
  ], 2026, 11, '2026-11-11');
  assert.deepEqual(result.map(group => [group.class_name, group.rank]), [['X MP 2', 1], ['X MP 1', 2]]);
});

test('when both classes reach 100 percent, earlier average arrival beats more completed days', () => {
  const early = { status: 'Hadir', in: '06:20', taps: ['06:20:00'] };
  const later = { status: 'Hadir', in: '06:40', taps: ['06:40:00'] };
  const result = rankDiligentClasses([
    { class_name: 'X MP 1', days: { 2: early, 3: early, 4: early, 5: early, 6: early } },
    { class_name: 'X MP 2', days: { 2: later, 3: later, 4: later, 5: later, 6: later, 9: later } },
  ], 2026, 11, '2026-11-11');
  assert.deepEqual(result.map(group => [group.class_name, group.rank, group.avgArrivalTime]), [
    ['X MP 1', 1, '06:20'], ['X MP 2', 2, '06:40'],
  ]);
});

test('class with only one of five pupils evaluated stays unranked even after five days', () => {
  const present = { status: 'Hadir', in: '06:30', taps: ['06:30:00'] };
  const pkl = { status: 'PKL', isPkl: true };
  const days = [2, 3, 4, 5, 6];
  const students = [
    { class_name: 'X TKJ 1', days: Object.fromEntries(days.map(day => [day, present])) },
    ...Array.from({ length: 4 }, () => ({ class_name: 'X  TKJ 1', days: Object.fromEntries(days.map(day => [day, pkl])) })),
  ];
  const [group] = rankDiligentClasses(students, 2026, 11, '2026-11-07');
  assert.equal(group.studentCount, 5);
  assert.equal(group.activeStudents, 1);
  assert.equal(group.attendancePct, 100);
  assert.equal(group.canRank, false);
  assert.equal(group.rank, null);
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
