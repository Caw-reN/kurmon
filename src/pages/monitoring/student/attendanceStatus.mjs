export function attendanceStatus(record) {
  const status = String(record.status || '').toLowerCase();
  if (record.isLibur || status.includes('libur')) return 'libur';
  if (status.includes('terlambat') || status.includes('late')) return 'terlambat';
  if (status.includes('izin') || status.includes('sakit')) return 'izin';
  if (status.includes('alpa') || status.includes('absen')) return 'absen';
  if (record.isExempt || /tka|ujian|khusus|kegiatan/.test(status)) return 'khusus';
  if (/tepat|hadir/.test(status)) return 'hadir';
  return 'unknown';
}
