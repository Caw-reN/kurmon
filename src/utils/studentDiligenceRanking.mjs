import { getSchoolDate } from './schoolDate.js';

function parseCheckInSeconds(rawTime) {
  const match = String(rawTime || '').trim().match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  if (hours > 23 || minutes > 59 || seconds > 59 || (hours === 0 && minutes === 0 && seconds === 0)) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

function isWeekdayInMonth(year, month, day) {
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return false;
  return date.getDay() >= 1 && date.getDay() <= 5;
}

function verifiedCheckInSeconds(dayData) {
  const inSeconds = parseCheckInSeconds(dayData.in);
  if (inSeconds === null || !Array.isArray(dayData.taps)) return null;
  const matchingTap = dayData.taps
    .map(parseCheckInSeconds)
    .find(seconds => seconds !== null && Math.floor(seconds / 60) === Math.floor(inSeconds / 60));
  return matchingTap ?? null;
}

function formatAverageTime(totalSeconds, count) {
  if (!count) return '--:--';
  const roundedMinutes = Math.round(totalSeconds / count / 60);
  return `${String(Math.floor(roundedMinutes / 60)).padStart(2, '0')}:${String(roundedMinutes % 60).padStart(2, '0')}`;
}

function summarizeStudent(student, year, month, completedThroughDate = null) {
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpa = 0;
    let tanpaScan = 0;
    let sumSeconds = 0;
    const evaluatedDates = [];

    Object.entries(student.days || {}).forEach(([dayKey, dayData]) => {
      const day = Number(dayKey);
      if (!isWeekdayInMonth(year, month, day) || !dayData) return;
      const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (completedThroughDate && dateKey > completedThroughDate) return;
      if (student.is_mutasi && student.tanggal_keluar && dateKey >= student.tanggal_keluar) return;
      const status = String(dayData.status || '').trim();
      if (dayData.isHoliday || dayData.isWeekendHoliday || status === 'Libur' || dayData.isMutasi || status === 'Mutasi') return;
      if (status === 'Izin' || status === 'Dispensasi' || status === 'Dinas Luar' || status === 'Cuti') { izin++; evaluatedDates.push(dateKey); return; }
      if (status === 'Sakit') { sakit++; evaluatedDates.push(dateKey); return; }
      if (status === 'Alpa') { alpa++; evaluatedDates.push(dateKey); return; }
      if (dayData.isPkl || /^(?:Pra[- ]?PKL|PKL)/i.test(status)) return;

      const looksPresent = status === 'Hadir' || status === 'Terlambat' ||
        parseCheckInSeconds(dayData.in) !== null || parseCheckInSeconds(dayData.out) !== null;
      if (!looksPresent) return;
      evaluatedDates.push(dateKey);
      const checkInSeconds = verifiedCheckInSeconds(dayData);
      if (checkInSeconds === null) { tanpaScan++; return; }
      hadir++;
      sumSeconds += checkInSeconds;
      if (status === 'Terlambat' || dayData.isLate) terlambat++;
    });

    const tepatWaktu = hadir - terlambat;
    const scoredDays = hadir + izin + sakit + alpa + tanpaScan;
    const averageSeconds = hadir ? sumSeconds / hadir : null;
    return {
      ...student, hadir, terlambat, izin, sakit, alpa, tanpaScan, tepatWaktu, evaluatedDates,
      attendancePct: scoredDays ? Math.round(hadir / scoredDays * 100) : 0,
      onTimePct: hadir ? Math.round(tepatWaktu / hadir * 100) : 0,
      avgArrivalSeconds: averageSeconds,
      avgArrivalTime: formatAverageTime(sumSeconds, hadir),
    };
}

export function rankDiligentStudents(students, year, month) {
  return students.map(student => summarizeStudent(student, year, month)).filter(student => student.hadir > 0).sort((a, b) =>
    b.tepatWaktu - a.tepatWaktu ||
    a.alpa - b.alpa ||
    a.terlambat - b.terlambat ||
    a.tanpaScan - b.tanpaScan ||
    a.izin + a.sakit - b.izin - b.sakit ||
    a.avgArrivalSeconds - b.avgArrivalSeconds ||
    String(a.name || '').localeCompare(String(b.name || ''), 'id')
  ).map((student, index) => ({ ...student, rank: index + 1 }));
}

export function rankDiligentClasses(students, year, month, schoolDate = getSchoolDate()) {
  const completedThroughDate = new Date(Date.parse(`${schoolDate}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const classes = new Map();
  students.forEach(student => {
    if (student.is_mutasi && !student.tanggal_keluar) return;
    if (student.is_mutasi && student.tanggal_keluar <= monthStart) return;
    const className = String(student.class_name || '').trim().replace(/\s+/g, ' ');
    if (!className) return;
    const key = className.toLocaleLowerCase('id');
    if (!classes.has(key)) classes.set(key, {
      class_name: className, studentCount: 0, activeStudents: 0,
      eligibleDays: 0, hadir: 0, tepatWaktu: 0, terlambat: 0,
      izin: 0, sakit: 0, alpa: 0, tanpaScan: 0, sumArrivalSeconds: 0,
      evaluatedDates: new Set(),
    });
    const group = classes.get(key);
    group.studentCount++;
    const summary = summarizeStudent(student, year, month, completedThroughDate);
    const eligibleDays = summary.hadir + summary.alpa + summary.tanpaScan;
    if (eligibleDays > 0) group.activeStudents++;
    group.eligibleDays += eligibleDays;
    summary.evaluatedDates.forEach(date => group.evaluatedDates.add(date));
    group.sumArrivalSeconds += summary.hadir * (summary.avgArrivalSeconds || 0);
    for (const field of ['hadir', 'tepatWaktu', 'terlambat', 'izin', 'sakit', 'alpa', 'tanpaScan']) {
      group[field] += summary[field];
    }
  });

  const rate = (count, denominator) => denominator ? count / denominator : -1;
  const ranked = [...classes.values()]
    .filter(group => group.evaluatedDates.size > 0)
    .map(({ evaluatedDates, ...group }) => ({
      ...group,
      completedSchoolDays: evaluatedDates.size,
      canRank: evaluatedDates.size >= 5 && group.activeStudents / group.studentCount >= 0.8 && group.eligibleDays > 0,
      attendancePct: group.eligibleDays ? Math.round(group.hadir / group.eligibleDays * 1000) / 10 : 0,
      onTimePct: group.eligibleDays ? Math.round(group.tepatWaktu / group.eligibleDays * 1000) / 10 : 0,
      avgArrivalTime: formatAverageTime(group.sumArrivalSeconds, group.hadir),
    }))
    .sort((a, b) =>
      Number(b.canRank) - Number(a.canRank) ||
      rate(b.hadir, b.eligibleDays) - rate(a.hadir, a.eligibleDays) ||
      rate(b.tepatWaktu, b.eligibleDays) - rate(a.tepatWaktu, a.eligibleDays) ||
      rate(a.alpa, a.eligibleDays) - rate(b.alpa, b.eligibleDays) ||
      String(a.class_name).localeCompare(String(b.class_name), 'id')
    );
  let lastRank = 0;
  return ranked.map((group, index) => {
    if (!group.canRank) return { ...group, rank: null };
    const previous = ranked[index - 1];
    const tied = previous?.canRank &&
      group.hadir * previous.eligibleDays === previous.hadir * group.eligibleDays &&
      group.tepatWaktu * previous.eligibleDays === previous.tepatWaktu * group.eligibleDays &&
      group.alpa * previous.eligibleDays === previous.alpa * group.eligibleDays;
    if (!tied) lastRank = index + 1;
    return { ...group, rank: lastRank };
  });
}
