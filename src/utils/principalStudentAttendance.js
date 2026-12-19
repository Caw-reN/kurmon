import { getHolidayInfoForDate } from './adminHelpers.js';
import { getSchoolDate } from './schoolDate.js';
import { getStudentTodayAttendanceSummary } from './studentAttendanceSummary.mjs';

const normalize = value => String(value ?? '').trim().toLowerCase();

function attendanceDate(value) {
  if (/^\d{4}-\d{2}-\d{2}(?:$| )/.test(String(value))) return String(value).slice(0, 10);
  const parsed = new Date(value);
  return value && Number.isFinite(parsed.getTime()) ? getSchoolDate(parsed) : '';
}

export function buildPrincipalStudentAttendance({ students, dashLogs, today, cutoffPassed, academicCalendar, calendarCategories }) {
  const identities = new Map();
  for (const student of students) {
    const id = normalize(student.nis || student.code || student.employee_id);
    const keys = [id, normalize(student.id)];
    if (/^\d{9}$/.test(id)) keys.push(id.slice(1));
    for (const key of new Set(keys.filter(Boolean))) {
      identities.set(key, identities.has(key) ? null : student);
    }
  }
  const findStudent = row => [row.canonical_nis, row.siswa_nis, row.nis, row.employee_id, row.username]
    .map(id => identities.get(normalize(id))).find(Boolean);
  const logs = dashLogs?.hikvisionStudentToday?.length
    ? dashLogs.hikvisionStudentToday
    : dashLogs?.recentLogs || [];
  const scans = new Map();
  for (const row of logs) {
    if (!['siswa', 'student'].includes(normalize(row.true_person_type || row.person_type || 'siswa'))) continue;
    if (row.minor != null && ![38, 75, 104].includes(Number(row.minor))) continue;
    const time = row.timestamp || row.created_at || row.date;
    if (attendanceDate(time) !== today) continue;
    const student = findStudent(row);
    if (student && (!scans.has(student) || time < scans.get(student).time)) {
      const status = normalize(row.status);
      scans.set(student, { time, status: status === 'late' ? 'terlambat' : status || 'hadir' });
    }
  }
  const absences = new Map();
  for (const row of dashLogs?.studentAbsenceLogs || []) {
    if (attendanceDate(row.tanggal || row.date || row.created_at) !== today) continue;
    const student = findStudent(row);
    if (student && normalize(row.status)) absences.set(student, normalize(row.status));
  }
  const statuses = new Map();
  const totals = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0, Belum: 0, Libur: 0 };
  const holidays = new Map();
  for (const student of students) {
    const className = student.class_name || student.kelas || '';
    if (!holidays.has(className)) {
      holidays.set(className, Boolean(getHolidayInfoForDate(academicCalendar, calendarCategories, today, className)));
    }
    const manual = absences.get(student);
    const scan = scans.get(student);
    const status = manual === 'alpa' && scan ? scan.status : manual || scan?.status;
    const summary = getStudentTodayAttendanceSummary(status ? { status, in: scan && status === scan.status ? String(scan.time).slice(11, 16) : null } : null, { isHoliday: holidays.get(className) });
    const bucket = {
      hadir: 'Hadir', terlambat: 'Terlambat', izin: 'Izin', sakit: 'Sakit', dispensasi: 'Izin',
      pkl: 'Libur', mutasi: 'Libur', holiday: 'Libur',
    }[summary.type] || (cutoffPassed ? 'Alpa' : 'Belum');
    statuses.set(student, bucket);
    totals[bucket]++;
  }
  if (!students.length) totals.Belum = Number(dashLogs?.totalStudents || 0);
  return { ...totals, statuses };
}
