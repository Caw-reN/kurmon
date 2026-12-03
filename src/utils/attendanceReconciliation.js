import { formatAttendanceTime } from './adminHelpers.js';

export function findIncompleteFingerprintDays(students, days, period, today) {
  const cases = [];
  const completedDays = [...new Set(days)].sort((a, b) => b - a)
    .map(day => ({ day, date: `${period}-${String(day).padStart(2, '0')}` }))
    .filter(({ date }) => date < today);

  for (const { day, date } of completedDays) {
    for (const student of students) {
      const record = student.days?.[day];
      if (!record?.taps?.length || record.isPkl || record.isHoliday || record.isWeekendHoliday || record.isMutasi) continue;
      const status = String(record.status || '').trim().toLowerCase();
      if (/^(pkl|prapkl|libur|izin|sakit|dinas|alpa|mutasi)/.test(status)) continue;
      const timeIn = formatAttendanceTime(record.in);
      const timeOut = formatAttendanceTime(record.out);
      if (Boolean(timeIn) === Boolean(timeOut)) continue;
      cases.push({ student, day, date, timeIn, timeOut });
    }
  }
  return cases;
}
