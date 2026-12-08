const HAS_TIME_RE = /^\d{1,2}:\d{2}/;

function formatClock(value) {
  if (!value) return null;
  const s = String(value).trim();
  return HAS_TIME_RE.test(s) ? s.substring(0, 5) : null;
}

export function isStudentPresentAtSchool(dayData) {
  if (!dayData) return false;
  const status = String(dayData.status || '').trim();
  const statusLower = status.toLowerCase();
  if (
    dayData.isPkl ||
    ["sakit", "izin", "alpa", "mutasi", "libur", "dispensasi", "dinas luar", "cuti", "prapkl", "pra-pkl"].includes(statusLower) ||
    statusLower.startsWith("pkl")
  ) {
    return false;
  }
  return (
    /^hadir\b|tepat waktu/i.test(status) ||
    /^terlambat\b/i.test(status) ||
    HAS_TIME_RE.test(String(dayData.in || '').trim()) ||
    HAS_TIME_RE.test(String(dayData.out || '').trim())
  );
}

/**
 * Resolves a student's daily attendance summary for mobile cards using the same
 * precedence rules as the desktop matrix table:
 * 1. Official permits/exemptions (Sakit, Izin, Dispensasi, PKL/PraPKL, Mutasi)
 * 2. Holiday (only when no real tap exists)
 * 3. Verified/manual presence or late arrival (never overridden by stale Alpa)
 * 4. Afternoon-only tap (out without in)
 * 5. Explicit Alpa (only when no scan time exists)
 * 6. Belum Masuk (neutral state before scan/cutoff, distinct from Alpa)
 */
export function getStudentTodayAttendanceSummary(dayData, { isHoliday = false, holidayReason = '' } = {}) {
  if (!dayData) {
    if (isHoliday) {
      return {
        type: 'holiday',
        badgeStatus: 'libur',
        label: 'HARI LIBUR SEKOLAH',
        detail: holidayReason || 'Bebas KBM / Kalender Akademik',
        badgeText: 'Libur',
        inTime: null,
      };
    }
    return {
      type: 'belum_masuk',
      badgeStatus: 'unknown',
      label: 'BELUM MASUK',
      detail: 'Belum ada data scan masuk hari ini',
      badgeText: 'Belum Masuk',
      inTime: null,
    };
  }

  const inTime = formatClock(dayData.in);
  const outTime = formatClock(dayData.out);
  const status = String(dayData.status || '').trim();
  const statusLower = status.toLowerCase();
  const note = String(dayData.note || dayData.keterangan || '').trim();
  const noteLower = note.toLowerCase();

  // 1. Official permits & exemptions (highest precedence per ATTENDANCE INTEGRITY)
  if (statusLower === 'sakit' || dayData.in === 'Sakit') {
    return {
      type: 'sakit',
      badgeStatus: 'sakit',
      label: 'SAKIT HARI INI',
      detail: note ? `Ket: ${note}` : 'Surat / keterangan sakit tercatat',
      badgeText: 'Sakit',
      inTime: null,
    };
  }

  if (statusLower === 'izin' || dayData.in === 'Izin') {
    return {
      type: 'izin',
      badgeStatus: 'izin',
      label: 'IZIN HARI INI',
      detail: note ? `Ket: ${note}` : 'Izin resmi tercatat di sistem',
      badgeText: 'Izin',
      inTime: null,
    };
  }

  if (statusLower === 'dispensasi' || noteLower.includes('dispensasi')) {
    return {
      type: 'dispensasi',
      badgeStatus: 'khusus',
      label: 'DISPENSASI SEKOLAH',
      detail: note || 'Tugas / kegiatan perwakilan sekolah',
      badgeText: 'Dispensasi',
      inTime: inTime || null,
    };
  }

  if (statusLower === 'pkl' || statusLower.startsWith('pkl') || statusLower === 'prapkl' || statusLower === 'pra-pkl' || dayData.isPkl) {
    return {
      type: 'pkl',
      badgeStatus: 'khusus',
      label: statusLower.startsWith('pra') ? 'PRA-PKL' : 'PKL (PRAKTIK INDUSTRI)',
      detail: note || 'Praktik Kerja Lapangan di industri',
      badgeText: statusLower.startsWith('pra') ? 'PraPKL' : 'PKL',
      inTime: inTime || null,
    };
  }

  if (statusLower === 'mutasi' || dayData.isMutasi) {
    return {
      type: 'mutasi',
      badgeStatus: 'libur',
      label: 'MUTASI / KELUAR',
      detail: note || 'Siswa sudah mutasi',
      badgeText: 'Mutasi',
      inTime: null,
    };
  }

  // 2. Holiday (only when student did NOT scan at school)
  const isExplicitHoliday = statusLower === 'libur' || Boolean(dayData.isHoliday) || dayData.in === 'Libur';
  if ((isHoliday || isExplicitHoliday) && !inTime && !outTime) {
    return {
      type: 'holiday',
      badgeStatus: 'libur',
      label: 'HARI LIBUR SEKOLAH',
      detail: holidayReason || note || 'Bebas KBM / Kalender Akademik',
      badgeText: 'Libur',
      inTime: null,
    };
  }

  // 3. Late or Present (must be evaluated BEFORE Alpa so valid scans or manual Hadir notes never show Alpa)
  if (dayData.isLate || /^terlambat\b/i.test(status)) {
    return {
      type: 'terlambat',
      badgeStatus: 'terlambat',
      label: inTime ? `TERLAMBAT MASUK (${inTime} WIB)` : 'TERLAMBAT MASUK',
      detail: outTime ? `Scan Pulang: ${outTime} WIB` : 'Sudah tap masuk mesin biometrik',
      badgeText: 'Terlambat',
      inTime: inTime || null,
    };
  }

  const isPresentStatus = /^hadir\b|tepat waktu/i.test(status) || Boolean(dayData.isHadir);
  const hasManualPresenceNote = Boolean(note) && !/^alpa\b/i.test(status) && !noteLower.startsWith('alpa otomatis');

  if (inTime || isPresentStatus || hasManualPresenceNote) {
    return {
      type: 'hadir',
      badgeStatus: 'hadir',
      label: inTime ? `HADIR MASUK (${inTime} WIB)` : 'HADIR TEPAT WAKTU',
      detail: outTime ? `Scan Pulang: ${outTime} WIB` : (note || 'Tap masuk biometrik berhasil'),
      badgeText: 'Hadir',
      inTime: inTime || null,
    };
  }

  // 4. Afternoon-only tap
  if (!inTime && outTime) {
    return {
      type: 'terlambat',
      badgeStatus: 'terlambat',
      label: `TAP PULANG SAJA (${outTime} WIB)`,
      detail: 'Tidak ada data tap masuk pagi',
      badgeText: 'Tdk Absen Pagi',
      inTime: null,
    };
  }

  // 5. Explicit Alpa (no scan time)
  if (/^alpa\b/i.test(status) || dayData.in === 'Alpa') {
    return {
      type: 'alpa',
      badgeStatus: 'alpa',
      label: 'ALPA (TIDAK MASUK)',
      detail: note || 'Tidak hadir tanpa keterangan',
      badgeText: 'Alpa',
      inTime: null,
    };
  }

  // 6. Default: not yet scanned
  return {
    type: 'belum_masuk',
    badgeStatus: 'unknown',
    label: 'BELUM MASUK',
    detail: 'Belum ada data scan masuk hari ini',
    badgeText: 'Belum Masuk',
    inTime: null,
  };
}
