import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPrincipalStudentAttendance } from '../src/utils/principalStudentAttendance.js';

test('ringkasan siswa memakai presensi resmi, hari libur kelas, dan batas jam masuk', () => {
  const students = [
    { nis: '102345678', class_name: 'X TKJ 1' },
    { nis: '102345679', class_name: 'X TKJ 1' },
    { nis: '102345680', class_name: 'X TKJ 2' },
    { nis: '102345681', class_name: 'X TKJ 2' },
    { nis: '102345682', class_name: 'X TKJ 2' },
  ];
  const today = '2026-12-18';
  const input = {
    students, today, calendarCategories: [],
    academicCalendar: [{ dateStart: today, isHoliday: true, dailyClassSchedule: { [today]: ['X TKJ 1'] } }],
    dashLogs: {
      hikvisionStudentToday: [
        { employee_id: '02345678', minor: 75, status: 'hadir', timestamp: `${today} 08:00:00` },
        { employee_id: '02345680', minor: 1, status: 'hadir', timestamp: `${today} 08:00:00` },
        { employee_id: '02345681', minor: 104, status: 'terlambat', timestamp: '2026-12-18T00:15:00Z' },
        { employee_id: '02345682', minor: 38, status: 'hadir', timestamp: '2026-12-17T00:15:00Z' },
      ],
      studentAbsenceLogs: [{ siswa_nis: '102345678', status: 'Izin', tanggal: today }],
    },
  };
  const before = buildPrincipalStudentAttendance({ ...input, cutoffPassed: false });
  assert.deepEqual([...before.statuses.values()], ['Izin', 'Libur', 'Belum', 'Terlambat', 'Belum']);
  const after = buildPrincipalStudentAttendance({ ...input, cutoffPassed: true });
  assert.deepEqual([...after.statuses.values()], ['Izin', 'Libur', 'Alpa', 'Terlambat', 'Alpa']);
  assert.equal(after.Alpa, 2);
});
