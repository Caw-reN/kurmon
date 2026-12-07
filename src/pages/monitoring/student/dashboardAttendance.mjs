export function getStudentDashboardAttendance(record, { loading = false, error = false, isPklActive = false } = {}) {
  if (loading) return {
    headline: 'Memuat kehadiran...', label: 'Memuat', detail: 'Menyiapkan catatan absensi hari ini.',
    mascot: 'kara-penasaran.svg', tone: 'neutral',
  };
  if (error) return {
    headline: 'Absensi Belum Tersedia', label: 'Periksa kembali', detail: 'Catatan kehadiran belum dapat dimuat.',
    mascot: 'kara-penasaran.svg', tone: 'neutral',
  };
  if (!record) return isPklActive ? {
    headline: 'Jangan Lupa Check-in PKL', label: 'Belum check-in', detail: 'Catat kehadiran di lokasi PKL hari ini.',
    mascot: 'kara-penasaran.svg', tone: 'neutral',
  } : {
    headline: 'Jangan Lupa Absen', label: 'Belum tercatat', detail: 'Scan fingerprint atau Face ID saat tiba di sekolah.',
    mascot: 'kara-penasaran.svg', tone: 'neutral',
  };

  const status = String(record.status || '').toLowerCase();
  if (record.isIzin || /izin|sakit/.test(status)) return {
    headline: status.includes('sakit') ? 'Semoga Lekas Membaik' : 'Keterangan Sudah Tercatat',
    label: record.status || 'Izin / Sakit', detail: 'Keterangan kehadiran hari ini sudah tercatat.',
    mascot: 'kara-sedih.svg', tone: 'neutral',
  };
  if (record.isHadir && status.includes('libur')) return {
    headline: 'Hadir di Hari Libur', label: record.status || 'Hadir',
    detail: 'Scan kehadiran di sekolah sudah tercatat.',
    mascot: 'kara-gembira.svg', tone: 'present',
  };
  if (record.isHadir && !record.timeIn) return {
    headline: 'Kehadiran Tercatat', label: record.status || 'Hadir',
    detail: 'Jam masuk belum tercatat; periksa rincian absensi.',
    mascot: 'kara-senyum.svg', tone: 'neutral',
  };
  if (record.isLibur || status.includes('libur')) return {
    headline: 'Hari Ini Libur', label: 'Libur', detail: 'Tidak ada kewajiban absen sekolah hari ini.',
    mascot: 'kara-senyum.svg', tone: 'neutral',
  };
  if (record.isLate || /terlambat|telat/.test(status)) return {
    headline: 'Yuk, Datang Lebih Awal', label: 'Terlambat', detail: 'Jam masuk hari ini sudah tercatat.',
    mascot: 'kara-kaget.svg', tone: 'late',
  };
  if (record.isAlpa || /alpa|tanpa keterangan/.test(status)) return {
    headline: 'Kehadiran Belum Tercatat', label: record.status || 'Alpa',
    detail: 'Periksa rincian absensi atau hubungi wali kelas jika ada kekeliruan.',
    mascot: 'kara-sedih.svg', tone: 'late',
  };
  if (record.isHadir || /tepat waktu|hadir/.test(status)) return {
    headline: 'Hebat, Sudah Hadir!', label: record.status || 'Hadir',
    detail: 'Kehadiran hari ini sudah tercatat.',
    mascot: 'kara-gembira.svg', tone: 'present',
  };
  if (record.isExempt) return {
    headline: 'Kegiatan Sudah Tercatat', label: record.status || 'Kegiatan',
    detail: 'Lihat rincian kehadiran hari ini.',
    mascot: 'kara-senyum.svg', tone: 'neutral',
  };
  return {
    headline: 'Cek Kehadiran Hari Ini', label: record.status || 'Belum diketahui',
    detail: 'Lihat rincian absensi untuk memastikan status hari ini.',
    mascot: 'kara-penasaran.svg', tone: 'neutral',
  };
}
