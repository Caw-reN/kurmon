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

function summarizeStudent(student, year, month) {
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpa = 0;
    let tanpaScan = 0;
    let sumSeconds = 0;

    Object.entries(student.days || {}).forEach(([dayKey, dayData]) => {
      const day = Number(dayKey);
      if (!isWeekdayInMonth(year, month, day) || !dayData) return;
      const status = String(dayData.status || '').trim();
      if (dayData.isHoliday || dayData.isWeekendHoliday || status === 'Libur' || dayData.isMutasi || status === 'Mutasi') return;
      if (status === 'Izin' || status === 'Dispensasi' || status === 'Dinas Luar' || status === 'Cuti') { izin++; return; }
      if (status === 'Sakit') { sakit++; return; }
      if (status === 'Alpa') { alpa++; return; }
      if (dayData.isPkl || /^(?:Pra[- ]?PKL|PKL)/i.test(status)) return;

      const looksPresent = status === 'Hadir' || status === 'Terlambat' ||
        parseCheckInSeconds(dayData.in) !== null || parseCheckInSeconds(dayData.out) !== null;
      if (!looksPresent) return;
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
      ...student, hadir, terlambat, izin, sakit, alpa, tanpaScan, tepatWaktu,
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

export function rankDiligentClasses(students, year, month) {
  const classes = new Map();
  students.forEach(student => {
    if (student.is_mutasi) return;
    const className = String(student.class_name || '').trim();
    if (!className) return;
    const key = className.toLocaleLowerCase('id');
    if (!classes.has(key)) classes.set(key, {
      class_name: className, studentCount: 0, activeStudents: 0,
      eligibleDays: 0, hadir: 0, tepatWaktu: 0, terlambat: 0,
      izin: 0, sakit: 0, alpa: 0, tanpaScan: 0, sumArrivalSeconds: 0,
    });
    const group = classes.get(key);
    group.studentCount++;
    const summary = summarizeStudent(student, year, month);
    const eligibleDays = summary.hadir + summary.izin + summary.sakit + summary.alpa + summary.tanpaScan;
    if (eligibleDays > 0) group.activeStudents++;
    group.eligibleDays += eligibleDays;
    group.sumArrivalSeconds += summary.hadir * (summary.avgArrivalSeconds || 0);
    for (const field of ['hadir', 'tepatWaktu', 'terlambat', 'izin', 'sakit', 'alpa', 'tanpaScan']) {
      group[field] += summary[field];
    }
  });

  return [...classes.values()]
    .filter(group => group.eligibleDays > 0)
    .map(group => ({
      ...group,
      attendancePct: Math.round(group.hadir / group.eligibleDays * 1000) / 10,
      onTimePct: Math.round(group.tepatWaktu / group.eligibleDays * 1000) / 10,
      avgArrivalTime: formatAverageTime(group.sumArrivalSeconds, group.hadir),
    }))
    .sort((a, b) =>
      b.hadir / b.eligibleDays - a.hadir / a.eligibleDays ||
      b.tepatWaktu / b.eligibleDays - a.tepatWaktu / a.eligibleDays ||
      a.alpa / a.eligibleDays - b.alpa / b.eligibleDays ||
      String(a.class_name).localeCompare(String(b.class_name), 'id')
    )
    .map((group, index) => ({ ...group, rank: index + 1 }));
}
