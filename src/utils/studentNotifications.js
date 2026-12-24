import { calendarEventAppliesToClass, classifyAcademicEvent } from './academicCalendar.js';

/**
 * Filter pengumuman sekolah yang ditujukan untuk siswa (target: all/semua/siswa atau kosong).
 */
export function filterStudentAnnouncements(messages = []) {
  if (!Array.isArray(messages)) return [];
  return messages.filter((msg) => {
    if (!msg || (!msg.title && !msg.content && !msg.body)) return false;
    const target = String(msg.target || msg.targetRole || msg.audience || 'all').trim().toLowerCase();
    return (
      !target ||
      target === 'all' ||
      target === 'semua' ||
      target.includes('siswa') ||
      target.includes('student')
    );
  });
}

/**
 * Ambil agenda kalender akademik terdekat setelah tanggal hari ini yang relevan untuk kelas siswa.
 */
export function getUpcomingStudentEvents({
  todayStr,
  academicCalendar = [],
  calendarCategories = [],
  studentClass = '',
  limit = 3,
} = {}) {
  const cleanToday = String(todayStr || '').slice(0, 10);
  if (!cleanToday || !Array.isArray(academicCalendar)) return [];

  const targetClass = studentClass && studentClass !== '-' ? studentClass : '';
  return academicCalendar
    .map((raw) => {
      const dateStart = String(raw?.dateStart || raw?.date || raw?.startDate || '').slice(0, 10);
      const dateEnd = String(raw?.dateEnd || raw?.endDate || dateStart).slice(0, 10);
      if (!dateStart || dateStart <= cleanToday) return null;
      const evt = { ...raw, _matchDate: dateStart };
      if (targetClass && !calendarEventAppliesToClass(evt, targetClass)) return null;
      const cls = classifyAcademicEvent(evt, calendarCategories);
      return {
        id: raw.id || `${dateStart}-${raw.title}`,
        title: String(raw.title || cls.label || 'Agenda Sekolah').trim(),
        description: String(raw.description || '').trim(),
        dateStart,
        dateEnd,
        type: cls.type,
        isHoliday: cls.isHoliday,
        isExam: cls.isExam,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.dateStart.localeCompare(b.dateStart))
    .slice(0, limit);
}

/**
 * Membangun daftar notifikasi siswa dari data nyata:
 * revisi jurnal PKL, status surat/mutasi PKL, pengumuman sekolah, dan status kalender hari ini.
 */
export function buildStudentNotifications({
  dashboardMessages = [],
  logbooks = [],
  suratList = [],
  mutasiList = [],
  calendarNote = null,
} = {}) {
  const items = [];

  // 1. Jurnal PKL perlu revisi (prioritas tertinggi)
  const revisionLogs = (Array.isArray(logbooks) ? logbooks : []).filter(
    (l) => String(l?.status || '').toLowerCase() === 'revision'
  );
  if (revisionLogs.length > 0) {
    items.push({
      id: `logbook-rev-${revisionLogs.length}-${revisionLogs[0]?.id || ''}`,
      category: 'logbook',
      tone: 'danger',
      title: `${revisionLogs.length} Jurnal PKL Perlu Revisi`,
      body: 'Pembimbing meminta perbaikan pada jurnal kegiatan Anda. Ketuk untuk memperbaiki.',
      to: '/student/logbook',
    });
  }

  // 2. Status Surat Pengantar PKL terbaru
  const recentSurat = (Array.isArray(suratList) ? suratList : []).slice(0, 2);
  for (const s of recentSurat) {
    const st = String(s?.status || '').toLowerCase();
    const pt = s?.nama_perusahaan || s?.pt_name_temp || 'Mitra PKL';
    if (st === 'stempel_selesai') {
      items.push({
        id: `surat-sah-${s.id}`,
        category: 'administrasi',
        tone: 'success',
        title: 'Surat Pengantar Sah & Siap Cetak',
        body: `${pt}${s.nomor_surat ? ` (${s.nomor_surat})` : ''}`,
        to: '/student/administrasi',
      });
    } else if (st === 'acc_hubin') {
      items.push({
        id: `surat-acc-${s.id}`,
        category: 'administrasi',
        tone: 'info',
        title: 'Surat Pengantar Disetujui Hubin',
        body: `${pt} — menunggu validasi cap/stempel.`,
        to: '/student/administrasi',
      });
    } else if (st === 'ditolak' || st === 'rejected') {
      items.push({
        id: `surat-rej-${s.id}`,
        category: 'administrasi',
        tone: 'danger',
        title: 'Pengajuan Surat Pengantar Ditolak',
        body: `${pt} — periksa keterangan di menu Administrasi.`,
        to: '/student/administrasi',
      });
    }
  }

  // 3. Status Mutasi PKL terbaru
  const recentMutasi = (Array.isArray(mutasiList) ? mutasiList : []).slice(0, 1);
  for (const m of recentMutasi) {
    const st = String(m?.final_status || '').toLowerCase();
    const targetPt = m?.new_pt_name || m?.new_pt_name_temp || 'Lokasi Baru';
    if (st === 'acc' || st === 'approved') {
      items.push({
        id: `mutasi-acc-${m.id}`,
        category: 'administrasi',
        tone: 'success',
        title: 'Permohonan Mutasi PKL Disetujui',
        body: `Penempatan diperbarui ke ${targetPt}.`,
        to: '/student/administrasi',
      });
    } else if (st === 'rejected' || st === 'ditolak') {
      items.push({
        id: `mutasi-rej-${m.id}`,
        category: 'administrasi',
        tone: 'danger',
        title: 'Permohonan Mutasi PKL Ditolak',
        body: `Pengajuan pindah ke ${targetPt} belum disetujui.`,
        to: '/student/administrasi',
      });
    }
  }

  // 4. Pengumuman sekolah untuk siswa
  const announcements = filterStudentAnnouncements(dashboardMessages).slice(0, 3);
  for (const msg of announcements) {
    items.push({
      id: `msg-${msg.id || msg.title}`,
      category: 'announcement',
      tone: msg.priority === 'high' ? 'warning' : 'info',
      title: msg.title || 'Pengumuman Sekolah',
      body: String(msg.content || msg.body || '').slice(0, 110),
      to: '/student',
    });
  }

  // 5. Status kalender hari ini (libur / ujian)
  if (calendarNote?.title) {
    items.push({
      id: `cal-${calendarNote.title}`,
      category: 'calendar',
      tone: calendarNote.isHoliday ? 'info' : 'warning',
      title: `${calendarNote.badgeLabel || 'Agenda'}: ${calendarNote.title}`,
      body: calendarNote.note || '',
      to: '/student',
    });
  }

  return items;
}
