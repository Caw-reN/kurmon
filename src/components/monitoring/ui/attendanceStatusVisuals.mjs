const VISUALS = {
  hadir: { label: 'Hadir', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200', surface: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800' },
  terlambat: { label: 'Terlambat', badge: 'bg-amber-50 text-amber-800 border-amber-200', surface: 'bg-amber-50 border-amber-200', text: 'text-amber-800' },
  izin: { label: 'Izin', badge: 'bg-sky-50 text-sky-800 border-sky-200', surface: 'bg-sky-50 border-sky-200', text: 'text-sky-800' },
  sakit: { label: 'Sakit', badge: 'bg-violet-50 text-violet-800 border-violet-200', surface: 'bg-violet-50 border-violet-200', text: 'text-violet-800' },
  alpa: { label: 'Alpa', badge: 'bg-rose-50 text-rose-800 border-rose-200', surface: 'bg-rose-50 border-rose-200', text: 'text-rose-800' },
  libur: { label: 'Libur', badge: 'bg-slate-100 text-slate-700 border-slate-200', surface: 'bg-slate-50 border-slate-200', text: 'text-slate-700' },
  khusus: { label: 'Kegiatan khusus', badge: 'bg-indigo-50 text-indigo-800 border-indigo-200', surface: 'bg-indigo-50 border-indigo-200', text: 'text-indigo-800' },
  dinas: { label: 'Dinas Luar', badge: 'bg-amber-50 text-amber-800 border-amber-200', surface: 'bg-amber-50 border-amber-200', text: 'text-amber-800' },
  cuti: { label: 'Cuti', badge: 'bg-violet-50 text-violet-800 border-violet-200', surface: 'bg-violet-50 border-violet-200', text: 'text-violet-800' },
  pending: { label: 'Menunggu', badge: 'bg-sky-50 text-sky-800 border-sky-200', surface: 'bg-sky-50 border-sky-200', text: 'text-sky-800' },
  approved: { label: 'Disetujui', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200', surface: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800' },
  rejected: { label: 'Ditolak', badge: 'bg-rose-50 text-rose-800 border-rose-200', surface: 'bg-rose-50 border-rose-200', text: 'text-rose-800' },
  unknown: { label: 'Belum tercatat', badge: 'bg-slate-100 text-slate-700 border-slate-200', surface: 'bg-slate-50 border-slate-200', text: 'text-slate-700' },
};

export function attendanceStatusKey(status) {
  const text = String(status ?? '').toLowerCase().trim();
  if (/sakit/.test(text)) return 'sakit';
  if (/izin|ijin|dispensasi/.test(text)) return 'izin';
  if (/terlambat|telat/.test(text)) return 'terlambat';
  if (/alpa|alpha|tanpa keterangan|absen/.test(text)) return 'alpa';
  if (/libur|hari merah/.test(text)) return 'libur';
  if (/dinas/.test(text)) return 'dinas';
  if (/cuti/.test(text)) return 'cuti';
  if (/menunggu|pending/.test(text)) return 'pending';
  if (/disetujui|approved/.test(text)) return 'approved';
  if (/ditolak|rejected/.test(text)) return 'rejected';
  if (/khusus|ujian|asesmen|assessment|pkl/.test(text)) return 'khusus';
  if (/hadir|tepat waktu/.test(text)) return 'hadir';
  return 'unknown';
}

export function getAttendanceStatusVisual(status) {
  return VISUALS[attendanceStatusKey(status)];
}

export function getAttendanceRecordVisualStatus(record, isClosed = false) {
  if (!record) return isClosed ? 'libur' : null;
  const recordedKey = attendanceStatusKey(record.status);
  if (isClosed || record.isLibur) return 'libur';
  if (record.isIzin) return recordedKey === 'sakit' ? record.status : 'izin';
  if (recordedKey === 'izin' || recordedKey === 'sakit') return record.status;
  if (record.isLate) return 'terlambat';
  if (record.isHadir && /^hadir\b/i.test(String(record.status || ''))) return 'hadir';
  if (recordedKey === 'libur') return 'libur';
  if (recordedKey === 'terlambat') return 'terlambat';
  if (record.isHadir) return 'hadir';
  if (record.isAlpa) return 'alpa';
  if (record.isExempt) return 'khusus';
  return record.status || null;
}
