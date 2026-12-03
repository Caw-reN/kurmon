const text = value => String(value ?? '').trim();
export const studentIssueNis = student => text(student.nis || student.NIS || student.code || student.id);
export const studentIssueClass = student => text(student.class_name || student.kelas || student.className);

export function buildClassIssues(students, attendance, { month, today, threshold = 3 }) {
  const rows = new Map(students.map(student => [studentIssueNis(student), { student, late: new Set(), absent: new Set(), pending: new Set() }]));
  for (const record of attendance) {
    const row = rows.get(text(record.siswa_nis));
    const date = text(record.tanggal).slice(0, 10);
    if (!row || !date.startsWith(`${month}-`) || date > today || record.isLibur) continue;
    const status = text(record.status).toLowerCase();
    const approval = text(record.approval_status).toLowerCase();
    if (approval === 'pending' && ['izin', 'sakit', 'dispensasi'].includes(status)) row.pending.add(date);
    if (!['approved', 'otomatis'].includes(approval)) continue;
    if (status.includes('terlambat') || status === 'late') row.late.add(date);
    if (['alpa', 'alpha'].includes(status)) row.absent.add(date);
  }
  return [...rows.values()].map(row => {
    const issues = [];
    if (row.late.size >= threshold) issues.push({ type: 'late', label: `Terlambat ${row.late.size} hari`, dates: [...row.late].sort() });
    if (row.absent.size) issues.push({ type: 'absent', label: `Alpa ${row.absent.size} hari`, dates: [...row.absent].sort() });
    if (row.pending.size) issues.push({ type: 'pending', label: `${row.pending.size} hari pengajuan menunggu`, dates: [...row.pending].sort() });
    const nisn = text(row.student.nisn || row.student.NISN);
    if (!nisn || nisn === '-') issues.push({ type: 'identity', label: 'NISN belum lengkap', dates: [] });
    return { student: row.student, issues };
  }).filter(row => row.issues.length).sort((a, b) => b.issues.length - a.issues.length || studentIssueNis(a.student).localeCompare(studentIssueNis(b.student)));
}
