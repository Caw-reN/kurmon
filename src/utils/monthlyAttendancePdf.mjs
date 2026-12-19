import { monthlyAttendanceTotals } from './monthlyAttendanceCell.js';
import { getSchoolName, resolveSchoolName } from './schoolIdentity.js';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const time = value => /^\d{1,2}:\d{2}/.test(String(value || '')) ? String(value).slice(0, 5) : '';

const STATUS_LEGEND_ITEMS = [
  [[220, 252, 231], 'Hadir / Tepat Waktu (H)'],
  [[255, 237, 213], 'Terlambat (T)'],
  [[219, 234, 254], 'Izin / Dinas (I)'],
  [[254, 249, 195], 'Sakit (S)'],
  [[254, 226, 226], 'Alpa (A)'],
  [[220, 38, 38], 'Tanggal Merah / Libur'],
  [[223, 244, 255], 'PKL'],
];

const STUDENT_VIOLATION_LEGEND_ITEMS = [
  [[254, 240, 138], 'Kuning: Peringatan (3–4x)'],
  [[253, 186, 116], 'Oranye: Sedang (5–6x)'],
  [[248, 113, 113], 'Merah: Berat (7–9x)'],
  [[136, 19, 55], 'Merah Gelap: SP (>= 10x)'],
];

const STAFF_VIOLATION_LEGEND_ITEMS = [
  [[254, 240, 138], 'Kuning: Perlu Perhatian (3–4x)'],
  [[253, 186, 116], 'Oranye: Sering Telat/Alpa (5–6x)'],
  [[248, 113, 113], 'Merah: Telat/Alpa Berulang (7–9x)'],
  [[136, 19, 55], 'Marun: Sangat Sering Telat/Tidak Masuk (>= 10x)'],
];

export const PAPER_FORMATS = {
  F4: [330, 215],
  A4: [297, 210],
  Legal: [355.6, 215.9],
};

export function normalizePdfMargins(margins = {}) {
  const clamp = (val, fallback = 6) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(30, Math.max(4, Math.round(n * 10) / 10));
  };
  return {
    top: clamp(margins.top, 6),
    right: clamp(margins.right, 6),
    bottom: clamp(margins.bottom, 6),
    left: clamp(margins.left, 6),
  };
}

export function selectedMonths(startMonth, endMonth) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth)) {
    throw new Error('Pilih bulan awal dan akhir yang valid.');
  }
  const start = Number(startMonth.slice(0, 4)) * 12 + Number(startMonth.slice(5)) - 1;
  const end = Number(endMonth.slice(0, 4)) * 12 + Number(endMonth.slice(5)) - 1;
  if (end < start || end - start >= 6) throw new Error('Pilih 1 sampai 6 bulan berurutan.');
  return Array.from({ length: end - start + 1 }, (_, index) => {
    const value = start + index;
    return { year: Math.floor(value / 12), month: value % 12 + 1 };
  });
}

export function selectedDateRange(startDate, endDate) {
  const isoPattern = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  if (!isoPattern.test(String(startDate || '')) || !isoPattern.test(String(endDate || ''))) {
    throw new Error('Pilih tanggal awal dan akhir yang valid.');
  }
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start.toISOString().slice(0, 10) !== startDate || end.toISOString().slice(0, 10) !== endDate) {
    throw new Error('Tanggal tidak valid pada kalender.');
  }
  if (end < start) throw new Error('Tanggal akhir harus sama atau setelah tanggal awal.');
  const totalDays = Math.floor((end - start) / 86400000) + 1;
  if (totalDays > 186) throw new Error('Rentang tanggal maksimal 186 hari (6 bulan).');

  const dates = [];
  const monthMap = new Map();
  for (let i = 0; i < totalDays; i++) {
    const cur = new Date(start.getTime() + i * 86400000);
    const year = cur.getUTCFullYear();
    const month = cur.getUTCMonth() + 1;
    const day = cur.getUTCDate();
    const ymKey = `${year}-${String(month).padStart(2, '0')}`;
    if (!monthMap.has(ymKey)) monthMap.set(ymKey, { year, month });
    dates.push({
      year,
      month,
      day,
      ymKey,
      iso: cur.toISOString().slice(0, 10),
    });
  }
  const isCrossMonth = monthMap.size > 1;
  return {
    months: Array.from(monthMap.values()),
    dates: dates.map((d) => ({
      ...d,
      label: isCrossMonth ? `${d.day}/${d.month}` : String(d.day),
    })),
    isCrossMonth,
    singleTable: totalDays <= 31,
  };
}

function classifyRecordBucket(record) {
  if (!record) return null;
  const status = String(record.status || '').trim();
  const stLow = status.toLowerCase();
  const incoming = time(record.in);
  const outgoing = time(record.out);
  const hasScan = Boolean(incoming || outgoing || (Array.isArray(record.taps) && record.taps.length));
  if ((record.isHoliday || stLow === 'libur') && !hasScan) return 'libur';
  if (stLow === 'mutasi' || record.isMutasi) return null;
  if (stLow === 'sakit') return 'sakit';
  if (['izin', 'dinas luar', 'dispensasi', 'cuti'].includes(stLow)) return 'izin';
  if (['alpa', 'alpa (tanpa keterangan)', 'belum scan'].includes(stLow)) return 'alpa';
  if (stLow.startsWith('pkl') || ['prapkl', 'pra-pkl', 'pra pkl'].includes(stLow)) return 'pkl';
  if (record.isLate || stLow === 'terlambat') return 'terlambat';
  if (stLow === 'hadir' || hasScan) return 'hadir';
  if (record.isManual && status) return 'izin';
  return null;
}

function getViolationLevel(totalAlpa, totalTerlambat) {
  const score = Number(totalAlpa || 0) + Number(totalTerlambat || 0);
  if (score >= 10) return 4;
  if (score >= 7) return 3;
  if (score >= 5) return 2;
  if (score >= 3) return 1;
  return 0;
}

export function monthlyPdfCell(record, { detailMode = 'time', isWeekend = false } = {}) {
  if (!record) {
    if (isWeekend) {
      return { content: '-', styles: { fillColor: [220, 38, 38], textColor: [255, 255, 255], fontStyle: 'bold' } };
    }
    return { content: '-' };
  }
  const status = String(record.status || '').trim();
  const stLow = status.toLowerCase();
  const incoming = time(record.in);
  const outgoing = time(record.out);
  const hasScan = Boolean(incoming || outgoing || (Array.isArray(record.taps) && record.taps.length));
  if ((record.isHoliday || stLow === 'libur') && !hasScan) {
    return { content: 'LIBUR', styles: { fillColor: [220, 38, 38], textColor: [255, 255, 255], fontStyle: 'bold' } };
  }
  if (stLow === 'sakit') return { content: 'S', styles: { fillColor: [254, 249, 195], textColor: [133, 77, 14] } };
  if (['izin', 'dinas luar', 'dispensasi', 'cuti'].includes(stLow)) {
    return { content: 'I', styles: { fillColor: [219, 234, 254], textColor: [30, 64, 175] } };
  }
  if (['alpa', 'alpa (tanpa keterangan)', 'belum scan'].includes(stLow)) {
    return { content: 'A', styles: { fillColor: [254, 226, 226], textColor: [153, 27, 27] } };
  }
  if (stLow.startsWith('pkl') || ['prapkl', 'pra-pkl', 'pra pkl'].includes(stLow)) {
    return { content: 'PKL', styles: { fillColor: [223, 244, 255], textColor: [3, 105, 161] } };
  }
  if (record.isManual && status && !['hadir', 'terlambat', 'mutasi'].includes(stLow)) {
    return { content: 'I', styles: { fillColor: [219, 234, 254], textColor: [30, 64, 175] } };
  }
  if (detailMode === 'code') {
    if (record.isLate || stLow === 'terlambat') return { content: 'T', styles: { fillColor: [255, 237, 213], textColor: [154, 52, 18] } };
    if (stLow === 'hadir' || hasScan) return { content: 'H', styles: { fillColor: [220, 252, 231], textColor: [22, 101, 52] } };
    return { content: '-' };
  }
  if (incoming || outgoing) {
    const isLate = record.isLate || stLow === 'terlambat';
    return {
      content: `${incoming || '-'}\n${outgoing || '-'}`,
      styles: {
        fillColor: isLate ? [255, 237, 213] : [220, 252, 231],
        textColor: isLate ? [154, 52, 18] : [22, 101, 52],
      },
    };
  }
  if (record.isLate || stLow === 'terlambat') return { content: 'T', styles: { fillColor: [255, 237, 213], textColor: [154, 52, 18] } };
  if (stLow === 'hadir' || hasScan) return { content: 'H', styles: { fillColor: [220, 252, 231], textColor: [22, 101, 52] } };
  return { content: '-' };
}

const TOTAL_ROW_STYLES = {
  hadir: { fillColor: [220, 252, 231], textColor: [22, 101, 52] },
  terlambat: { fillColor: [255, 237, 213], textColor: [154, 52, 18] },
  izin: { fillColor: [219, 234, 254], textColor: [30, 64, 175] },
  sakit: { fillColor: [254, 249, 195], textColor: [133, 77, 14] },
  alpa: { fillColor: [254, 226, 226], textColor: [153, 27, 27] },
};

function compareNatural(a, b, dir = 'asc') {
  const factor = dir === 'desc' ? -1 : 1;
  const av = a == null ? '' : a;
  const bv = b == null ? '' : b;
  if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * factor;
  const aNum = Number(av);
  const bNum = Number(bv);
  if (!Number.isNaN(aNum) && !Number.isNaN(bNum) && String(av).trim() !== '' && String(bv).trim() !== '') {
    return (aNum - bNum) * factor;
  }
  return String(av).toLowerCase().localeCompare(String(bv).toLowerCase(), 'id', {
    numeric: true,
    sensitivity: 'base',
  }) * factor;
}

export function sortPdfPeople(people, sortBy = '', sortDir = 'asc') {
  if (!Array.isArray(people) || people.length <= 1 || !sortBy) return people || [];
  return [...people].sort((a, b) => {
    if (sortBy === 'class_nis') {
      const classComp = compareNatural(a.class_name, b.class_name, sortDir);
      if (classComp !== 0) return classComp;
      return compareNatural(a.nis || a.code || a.id, b.nis || b.code || b.id, sortDir);
    }
    if (sortBy === 'code' || sortBy === 'nis') {
      return compareNatural(a.nis || a.code || a.id, b.nis || b.code || b.id, sortDir);
    }
    if (sortBy === 'name') return compareNatural(a.name, b.name, sortDir);
    if (sortBy === 'division') return compareNatural(a.division, b.division, sortDir);
    if (sortBy === 'class_name') return compareNatural(a.class_name, b.class_name, sortDir);
    if (sortBy === 'hadir') return compareNatural(Number(a.total_hadir || 0), Number(b.total_hadir || 0), sortDir);
    if (sortBy === 'terlambat') return compareNatural(Number(a.total_terlambat || 0), Number(b.total_terlambat || 0), sortDir);
    if (sortBy === 'alpa') return compareNatural(Number(a.total_alpa || 0), Number(b.total_alpa || 0), sortDir);
    return compareNatural(a.nis || a.code || a.id, b.nis || b.code || b.id, sortDir);
  });
}

function isWeekendYmd(year, month, day) {
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dow === 0 || dow === 6;
}

function calcPct(part, total) {
  const t = Number(total || 0);
  if (t <= 0) return null;
  return Math.round((Number(part || 0) / t) * 1000) / 10;
}

function formatPct(pct) {
  if (pct == null || !Number.isFinite(pct)) return '-';
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

function pctCellStyle(pct) {
  if (pct == null) return { fontStyle: 'bold', textColor: [100, 116, 139] };
  if (pct >= 95) return { fontStyle: 'bold', fillColor: [220, 252, 231], textColor: [22, 101, 52] };
  if (pct >= 80) return { fontStyle: 'bold', fillColor: [255, 237, 213], textColor: [154, 52, 18] };
  return { fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [153, 27, 27] };
}

export function buildAttendanceAnalytics(reports) {
  const personMap = new Map();
  for (const report of (reports || [])) {
    const metrics = report?.table?.peopleMetrics || report?.peopleMetrics || [];
    for (const m of metrics) {
      const key = String(m.nis || m.name || '').trim().toLowerCase();
      if (!key) continue;
      if (!personMap.has(key)) {
        personMap.set(key, {
          name: m.name || '-',
          nis: m.nis || '',
          class_name: m.class_name || '',
          hadir: 0,
          terlambat: 0,
          izin: 0,
          sakit: 0,
          alpa: 0,
        });
      }
      const acc = personMap.get(key);
      acc.hadir += Number(m.hadir || 0);
      acc.terlambat += Number(m.terlambat || 0);
      acc.izin += Number(m.izin || 0);
      acc.sakit += Number(m.sakit || 0);
      acc.alpa += Number(m.alpa || 0);
    }
  }

  const all = Array.from(personMap.values()).map((p) => {
    const tepatWaktu = Math.max(0, p.hadir - p.terlambat);
    const effectiveDays = p.hadir + p.izin + p.sakit + p.alpa;
    const attendancePct = calcPct(p.hadir, effectiveDays);
    const onTimePct = calcPct(tepatWaktu, p.hadir);
    const latePct = calcPct(p.terlambat, p.hadir);
    return {
      ...p,
      tepatWaktu,
      effectiveDays,
      attendancePct: attendancePct ?? 0,
      onTimePct: onTimePct ?? 0,
      latePct: latePct ?? 0,
    };
  });

  const totalHadir = all.reduce((s, p) => s + p.hadir, 0);
  const totalTepatWaktu = all.reduce((s, p) => s + p.tepatWaktu, 0);
  const totalTerlambat = all.reduce((s, p) => s + p.terlambat, 0);
  const totalIzin = all.reduce((s, p) => s + p.izin, 0);
  const totalSakit = all.reduce((s, p) => s + p.sakit, 0);
  const totalAlpa = all.reduce((s, p) => s + p.alpa, 0);
  const totalEffective = totalHadir + totalIzin + totalSakit + totalAlpa;

  const perfectBest = all
    .filter((p) => p.hadir > 0 && p.terlambat === 0 && p.alpa === 0)
    .sort((a, b) => b.attendancePct - a.attendancePct || b.hadir - a.hadir || a.name.localeCompare(b.name, 'id'));

  const bestAttendance = (perfectBest.length > 0
    ? perfectBest
    : all.filter((p) => p.hadir > 0).sort((a, b) => b.attendancePct - a.attendancePct || (a.terlambat + a.alpa) - (b.terlambat + b.alpa) || a.name.localeCompare(b.name, 'id')).slice(0, 10)
  );

  const frequentLate = all
    .filter((p) => p.terlambat >= 1)
    .sort((a, b) => b.terlambat - a.terlambat || b.latePct - a.latePct || a.name.localeCompare(b.name, 'id'));

  const frequentAbsent = all
    .filter((p) => p.alpa >= 1)
    .sort((a, b) => b.alpa - a.alpa || a.attendancePct - b.attendancePct || a.name.localeCompare(b.name, 'id'));

  const topIssues = all
    .filter((p) => (p.terlambat + p.alpa) >= 1)
    .sort((a, b) => (b.terlambat + b.alpa) - (a.terlambat + a.alpa) || b.alpa - a.alpa || b.terlambat - a.terlambat || a.name.localeCompare(b.name, 'id'))
    .slice(0, 6);

  const dailySeries = [];
  for (const report of (reports || [])) {
    const dm = report?.table?.dailyMetrics || report?.dailyMetrics || [];
    for (const d of dm) dailySeries.push(d);
  }
  // Ambil maksimal 31 hari terakhir agar grafik tren harian tetap tajam dan terbaca
  const chartDailySeries = dailySeries.slice(-31);

  return {
    totalPeople: all.length,
    totalEffective,
    totalHadir,
    totalTepatWaktu,
    totalTerlambat,
    totalIzin,
    totalSakit,
    totalAlpa,
    overallAttendancePct: calcPct(totalHadir, totalEffective) ?? 0,
    overallOnTimePct: calcPct(totalTepatWaktu, totalHadir) ?? 0,
    overallLatePct: calcPct(totalTerlambat, totalHadir) ?? 0,
    overallIzinSakitPct: calcPct(totalIzin + totalSakit, totalEffective) ?? 0,
    overallAlpaPct: calcPct(totalAlpa, totalEffective) ?? 0,
    bestAttendance,
    frequentLate,
    frequentAbsent,
    topIssues,
    dailySeries: chartDailySeries,
  };
}

function shortenReportCaption(caption = '', index = 0) {
  const raw = String(caption || '').trim();
  if (!raw) return `Bln ${index + 1}`;
  for (let m = 0; m < MONTHS.length; m++) {
    const regex = new RegExp(`^${MONTHS[m]}\\s+(\\d{4})`, 'i');
    const match = raw.match(regex);
    if (match) {
      return `${SHORT_MONTHS[m]} ${match[1].slice(-2)}`;
    }
  }
  return raw.length > 14 ? `${raw.slice(0, 12)}..` : raw;
}

export function buildPeriodRecapTable(reports, { type = 'siswa', sortBy = '', sortDir = 'asc', highlightViolations = true } = {}) {
  const safeReports = Array.isArray(reports) ? reports : [];
  const sectionLabels = safeReports.map((r, idx) => shortenReportCaption(r?.caption, idx));
  const personMap = new Map();

  safeReports.forEach((report, sectionIdx) => {
    const metrics = report?.table?.peopleMetrics || report?.peopleMetrics || [];
    for (const m of metrics) {
      const key = String(m.nis || m.name || '').trim().toLowerCase();
      if (!key) continue;
      if (!personMap.has(key)) {
        personMap.set(key, {
          name: m.name || '-',
          nis: m.nis || '',
          code: m.nis || '',
          class_name: m.class_name || '',
          total_hadir: 0,
          total_terlambat: 0,
          total_izin: 0,
          total_sakit: 0,
          total_alpa: 0,
          bySection: Array.from({ length: safeReports.length }, () => ({
            hadir: 0,
            terlambat: 0,
            izin: 0,
            sakit: 0,
            alpa: 0,
          })),
        });
      }
      const acc = personMap.get(key);
      if (!acc.class_name && m.class_name) acc.class_name = m.class_name;
      const h = Number(m.hadir || 0);
      const t = Number(m.terlambat || 0);
      const iz = Number(m.izin || 0);
      const sk = Number(m.sakit || 0);
      const al = Number(m.alpa || 0);
      acc.total_hadir += h;
      acc.total_terlambat += t;
      acc.total_izin += iz;
      acc.total_sakit += sk;
      acc.total_alpa += al;
      acc.bySection[sectionIdx].hadir += h;
      acc.bySection[sectionIdx].terlambat += t;
      acc.bySection[sectionIdx].izin += iz;
      acc.bySection[sectionIdx].sakit += sk;
      acc.bySection[sectionIdx].alpa += al;
    }
  });

  const sortedPeople = sortPdfPeople(Array.from(personMap.values()), sortBy, sortDir);
  const isStudent = type === 'siswa';
  const hasMultiPeriod = safeReports.length > 1;
  const idHeader = isStudent ? 'NIS' : 'Kode / NIP';

  const head = hasMultiPeriod
    ? [
        'No',
        idHeader,
        'Nama',
        ...(isStudent ? ['Kelas'] : []),
        ...sectionLabels.map((lbl) => `${lbl}\nH/T/I/S/A`),
        'Eff',
        'H',
        'T',
        'I',
        'S',
        'A',
        '% Hadir',
        '% Telat',
      ]
    : [
        'No',
        idHeader,
        'Nama',
        ...(isStudent ? ['Kelas'] : []),
        'Hari Efektif',
        'Hadir',
        'Tepat Waktu',
        'Terlambat',
        'Izin',
        'Sakit',
        'Alpa',
        '% Hadir',
        '% Telat',
      ];

  const violationNameStyles = {
    1: { fillColor: [254, 249, 195], textColor: [113, 63, 18], fontStyle: 'bold' },
    2: { fillColor: [255, 237, 213], textColor: [124, 45, 18], fontStyle: 'bold' },
    3: { fillColor: [254, 226, 226], textColor: [153, 27, 27], fontStyle: 'bold' },
    4: { fillColor: [136, 19, 55], textColor: [255, 255, 255], fontStyle: 'bold' },
  };

  let grandEff = 0;
  let grandH = 0;
  let grandTW = 0;
  let grandT = 0;
  let grandI = 0;
  let grandS = 0;
  let grandA = 0;
  const sectionTotals = Array.from({ length: safeReports.length }, () => ({
    hadir: 0,
    terlambat: 0,
    izin: 0,
    sakit: 0,
    alpa: 0,
  }));

  const people = sortedPeople.map((p) => {
    const tepatWaktu = Math.max(0, p.total_hadir - p.total_terlambat);
    const effectiveDays = p.total_hadir + p.total_izin + p.total_sakit + p.total_alpa;
    const attendancePct = calcPct(p.total_hadir, effectiveDays);
    const latePct = calcPct(p.total_terlambat, p.total_hadir);
    const violationLevel = getViolationLevel(p.total_alpa, p.total_terlambat);
    return {
      ...p,
      hadir: p.total_hadir,
      terlambat: p.total_terlambat,
      izin: p.total_izin,
      sakit: p.total_sakit,
      alpa: p.total_alpa,
      tepatWaktu,
      effectiveDays,
      attendancePct,
      latePct,
      violationLevel,
    };
  });

  const body = people.map((p, idx) => {
    grandEff += p.effectiveDays;
    grandH += p.hadir;
    grandTW += p.tepatWaktu;
    grandT += p.terlambat;
    grandI += p.izin;
    grandS += p.sakit;
    grandA += p.alpa;

    p.bySection.forEach((sec, sIdx) => {
      sectionTotals[sIdx].hadir += sec.hadir;
      sectionTotals[sIdx].terlambat += sec.terlambat;
      sectionTotals[sIdx].izin += sec.izin;
      sectionTotals[sIdx].sakit += sec.sakit;
      sectionTotals[sIdx].alpa += sec.alpa;
    });

    const nameCell = (highlightViolations && p.violationLevel > 0)
      ? { content: p.name, styles: { halign: 'left', ...violationNameStyles[p.violationLevel] } }
      : { content: p.name, styles: { halign: 'left', fontStyle: 'bold', textColor: [15, 23, 42] } };

    const lateCell = p.terlambat > 0
      ? { content: String(p.terlambat), styles: { fontStyle: 'bold', fillColor: [255, 237, 213], textColor: [154, 52, 18] } }
      : '0';

    const alpaCell = p.alpa > 0
      ? { content: String(p.alpa), styles: { fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [153, 27, 27] } }
      : '0';

    const latePctCell = (p.latePct != null && p.latePct >= 15)
      ? { content: formatPct(p.latePct), styles: { fontStyle: 'bold', fillColor: [255, 237, 213], textColor: [154, 52, 18] } }
      : formatPct(p.latePct);

    if (hasMultiPeriod) {
      return [
        String(idx + 1),
        p.nis || '-',
        nameCell,
        ...(isStudent ? [p.class_name || '-'] : []),
        ...p.bySection.map((sec) => `${sec.hadir}/${sec.terlambat}/${sec.izin}/${sec.sakit}/${sec.alpa}`),
        String(p.effectiveDays),
        { content: String(p.hadir), styles: { fontStyle: 'bold', fillColor: [220, 252, 231], textColor: [22, 101, 52] } },
        lateCell,
        String(p.izin),
        String(p.sakit),
        alpaCell,
        { content: formatPct(p.attendancePct), styles: pctCellStyle(p.attendancePct) },
        latePctCell,
      ];
    }

    return [
      String(idx + 1),
      p.nis || '-',
      nameCell,
      ...(isStudent ? [p.class_name || '-'] : []),
      String(p.effectiveDays),
      { content: String(p.hadir), styles: { fontStyle: 'bold', fillColor: [220, 252, 231], textColor: [22, 101, 52] } },
      String(p.tepatWaktu),
      lateCell,
      String(p.izin),
      String(p.sakit),
      alpaCell,
      { content: formatPct(p.attendancePct), styles: pctCellStyle(p.attendancePct) },
      latePctCell,
    ];
  });

  if (people.length > 0) {
    const labelSpan = isStudent ? 4 : 3;
    const grandPct = calcPct(grandH, grandEff);
    const grandLatePct = calcPct(grandT, grandH);
    const totalStyle = { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [15, 23, 42] };
    if (hasMultiPeriod) {
      body.push([
        { content: `TOTAL KESELURUHAN (${people.length} ORANG)`, colSpan: labelSpan, styles: { ...totalStyle, halign: 'left' } },
        ...sectionTotals.map((sec) => ({ content: `${sec.hadir}/${sec.terlambat}/${sec.izin}/${sec.sakit}/${sec.alpa}`, styles: totalStyle })),
        { content: String(grandEff), styles: totalStyle },
        { content: String(grandH), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.hadir } },
        { content: String(grandT), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.terlambat } },
        { content: String(grandI), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.izin } },
        { content: String(grandS), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.sakit } },
        { content: String(grandA), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.alpa } },
        { content: formatPct(grandPct), styles: pctCellStyle(grandPct) },
        { content: formatPct(grandLatePct), styles: totalStyle },
      ]);
    } else {
      body.push([
        { content: `TOTAL KESELURUHAN (${people.length} ORANG)`, colSpan: labelSpan, styles: { ...totalStyle, halign: 'left' } },
        { content: String(grandEff), styles: totalStyle },
        { content: String(grandH), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.hadir } },
        { content: String(grandTW), styles: totalStyle },
        { content: String(grandT), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.terlambat } },
        { content: String(grandI), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.izin } },
        { content: String(grandS), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.sakit } },
        { content: String(grandA), styles: { fontStyle: 'bold', ...TOTAL_ROW_STYLES.alpa } },
        { content: formatPct(grandPct), styles: pctCellStyle(grandPct) },
        { content: formatPct(grandLatePct), styles: totalStyle },
      ]);
    }
  }

  return {
    head,
    body,
    people,
    count: people.length,
    sectionLabels,
    hasMultiPeriod,
    totals: {
      effectiveDays: grandEff,
      hadir: grandH,
      tepatWaktu: grandTW,
      terlambat: grandT,
      izin: grandI,
      sakit: grandS,
      alpa: grandA,
      attendancePct: calcPct(grandH, grandEff) ?? 0,
      latePct: calcPct(grandT, grandH) ?? 0,
    },
  };
}

export function monthlyPdfTable(data, year, month, search = '', { detailMode = 'time', sortBy = '', sortDir = 'asc' } = {}) {
  const days = Array.from({ length: new Date(Date.UTC(year, month, 0)).getUTCDate() }, (_, index) => index + 1);
  const query = search.trim().toLocaleLowerCase('id');
  const filtered = (data || []).filter(person => !query || `${person.nis || person.id || ''} ${person.name || ''} ${person.class_name || ''}`.toLocaleLowerCase('id').includes(query));
  const people = sortPdfPeople(filtered, sortBy, sortDir);
  const totals = monthlyAttendanceTotals(people, days);
  const head = ['No', 'Nama / ID', 'H', 'T', 'I', 'S', 'A', '%H', ...days.map(String)];
  const redDateFlags = days.map((day) => {
    if (isWeekendYmd(year, month, day)) return true;
    return people.length > 0 && people.some((p) => p.days?.[day]?.isHoliday || p.days?.[day]?.status === 'Libur');
  });
  const violationLevels = people.map(person => getViolationLevel(person.total_alpa, person.total_terlambat));
  const peopleMetrics = people.map((person) => ({
    name: person.name || '-',
    nis: person.nis || person.code || person.id || '',
    class_name: person.class_name || '',
    hadir: Number(person.total_hadir || 0),
    terlambat: Number(person.total_terlambat || 0),
    izin: Number(person.total_izin || 0),
    sakit: Number(person.total_sakit || 0),
    alpa: Number(person.total_alpa || 0),
  }));

  const body = people.map((person, index) => {
    const m = peopleMetrics[index];
    const eff = m.hadir + m.izin + m.sakit + m.alpa;
    const pct = calcPct(m.hadir, eff);
    return [
      String(index + 1),
      `${person.name || '-'}\n${person.nis || person.id || ''}`,
      ...[m.hadir, m.terlambat, m.izin, m.sakit, m.alpa].map(String),
      { content: formatPct(pct), styles: pctCellStyle(pct) },
      ...days.map((day, dIdx) => monthlyPdfCell(person.days?.[day], { detailMode, isWeekend: redDateFlags[dIdx] && isWeekendYmd(year, month, day) })),
    ];
  });

  const sumField = (field) => days.reduce((sum, day) => sum + totals[field][day], 0);
  const sumH = sumField('hadir');
  const sumEff = sumH + sumField('izin') + sumField('sakit') + sumField('alpa');
  const overallPctStr = formatPct(calcPct(sumH, sumEff));

  for (const [label, field] of [['TOTAL HADIR', 'hadir'], ['TOTAL TELAT', 'terlambat'], ['TOTAL IZIN', 'izin'], ['TOTAL SAKIT', 'sakit'], ['TOTAL ALPA', 'alpa']]) {
    const rowTone = TOTAL_ROW_STYLES[field];
    body.push([
      { content: label, colSpan: 2, styles: { fontStyle: 'bold', halign: 'left', ...rowTone } },
      ...['hadir', 'terlambat', 'izin', 'sakit', 'alpa'].map(column => ({
        content: column === field ? String(sumField(field)) : '',
        styles: { fontStyle: 'bold', ...rowTone },
      })),
      { content: field === 'hadir' ? overallPctStr : '', styles: { fontStyle: 'bold', ...rowTone } },
      ...days.map(day => ({ content: String(totals[field][day]), styles: { fontStyle: 'bold', ...rowTone } })),
    ]);
  }
  const dailyMetrics = days.map((day, dIdx) => {
    const hadir = Number(totals.hadir[day] || 0);
    const terlambat = Number(totals.terlambat[day] || 0);
    const izin = Number(totals.izin[day] || 0);
    const sakit = Number(totals.sakit[day] || 0);
    const alpa = Number(totals.alpa[day] || 0);
    return {
      label: String(day),
      hadir,
      terlambat,
      tepatWaktu: Math.max(0, hadir - terlambat),
      izin,
      sakit,
      alpa,
      isRedDate: Boolean(redDateFlags[dIdx]),
    };
  });

  return { head, body, count: people.length, days, violationLevels, redDateFlags, peopleMetrics, dailyMetrics };
}

export function dateRangePdfTable(monthDatasets, dates, search = '', { detailMode = 'time', sortBy = '', sortDir = 'asc' } = {}) {
  const query = search.trim().toLocaleLowerCase('id');
  const peopleMap = new Map();

  for (const { ymKey, data } of monthDatasets) {
    for (const person of (data || [])) {
      const key = String(person.nis || person.id || person.name || '').trim().toLowerCase();
      if (!key) continue;
      if (!peopleMap.has(key)) {
        peopleMap.set(key, {
          name: person.name || '-',
          nis: person.nis || person.code || person.id || '',
          code: person.code || person.nis || '',
          class_name: person.class_name || '',
          division: person.division || '',
          byDate: {},
        });
      }
      const target = peopleMap.get(key);
      for (const [dayKey, rec] of Object.entries(person.days || {})) {
        target.byDate[`${ymKey}-${String(dayKey).padStart(2, '0')}`] = rec;
      }
    }
  }

  const filtered = Array.from(peopleMap.values()).filter(
    person => !query || `${person.nis} ${person.name} ${person.class_name}`.toLocaleLowerCase('id').includes(query)
  );

  // Hitung ringkasan per orang pada rentang tanggal dulu agar sortBy hadir/terlambat/alpa juga akurat
  const enriched = filtered.map((person) => {
    const counts = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 };
    const buckets = dates.map((d) => {
      const rec = person.byDate[d.iso];
      const bucket = classifyRecordBucket(rec);
      if (bucket === 'hadir') counts.hadir++;
      else if (bucket === 'terlambat') { counts.hadir++; counts.terlambat++; }
      else if (bucket === 'izin') counts.izin++;
      else if (bucket === 'sakit') counts.sakit++;
      else if (bucket === 'alpa') counts.alpa++;
      return { rec, bucket };
    });
    return {
      ...person,
      total_hadir: counts.hadir,
      total_terlambat: counts.terlambat,
      total_izin: counts.izin,
      total_sakit: counts.sakit,
      total_alpa: counts.alpa,
      _buckets: buckets,
    };
  });

  const people = sortPdfPeople(enriched, sortBy, sortDir);

  const dailyTotals = {
    hadir: dates.map(() => 0),
    terlambat: dates.map(() => 0),
    izin: dates.map(() => 0),
    sakit: dates.map(() => 0),
    alpa: dates.map(() => 0),
  };

  const redDateFlags = dates.map((d) => {
    if (isWeekendYmd(d.year, d.month, d.day)) return true;
    return people.length > 0 && people.some((p) => p.byDate?.[d.iso]?.isHoliday || p.byDate?.[d.iso]?.status === 'Libur');
  });

  const violationLevels = [];
  const peopleMetrics = people.map((person) => ({
    name: person.name || '-',
    nis: person.nis || '',
    class_name: person.class_name || '',
    hadir: Number(person.total_hadir || 0),
    terlambat: Number(person.total_terlambat || 0),
    izin: Number(person.total_izin || 0),
    sakit: Number(person.total_sakit || 0),
    alpa: Number(person.total_alpa || 0),
  }));

  const body = people.map((person, index) => {
    const cells = person._buckets.map(({ rec, bucket }, dIdx) => {
      if (bucket === 'hadir') {
        dailyTotals.hadir[dIdx]++;
      } else if (bucket === 'terlambat') {
        dailyTotals.hadir[dIdx]++;
        dailyTotals.terlambat[dIdx]++;
      } else if (bucket === 'izin') {
        dailyTotals.izin[dIdx]++;
      } else if (bucket === 'sakit') {
        dailyTotals.sakit[dIdx]++;
      } else if (bucket === 'alpa') {
        dailyTotals.alpa[dIdx]++;
      }
      const d = dates[dIdx];
      return monthlyPdfCell(rec, { detailMode, isWeekend: isWeekendYmd(d.year, d.month, d.day) });
    });
    violationLevels.push(getViolationLevel(person.total_alpa, person.total_terlambat));
    const eff = person.total_hadir + person.total_izin + person.total_sakit + person.total_alpa;
    const pct = calcPct(person.total_hadir, eff);
    return [
      String(index + 1),
      `${person.name}\n${person.nis}`,
      String(person.total_hadir),
      String(person.total_terlambat),
      String(person.total_izin),
      String(person.total_sakit),
      String(person.total_alpa),
      { content: formatPct(pct), styles: pctCellStyle(pct) },
      ...cells,
    ];
  });

  const sumRange = (field) => dailyTotals[field].reduce((sum, n) => sum + n, 0);
  const sumH = sumRange('hadir');
  const sumEff = sumH + sumRange('izin') + sumRange('sakit') + sumRange('alpa');
  const overallPctStr = formatPct(calcPct(sumH, sumEff));

  for (const [label, field] of [['TOTAL HADIR', 'hadir'], ['TOTAL TELAT', 'terlambat'], ['TOTAL IZIN', 'izin'], ['TOTAL SAKIT', 'sakit'], ['TOTAL ALPA', 'alpa']]) {
    const rowTone = TOTAL_ROW_STYLES[field];
    body.push([
      { content: label, colSpan: 2, styles: { fontStyle: 'bold', halign: 'left', ...rowTone } },
      ...['hadir', 'terlambat', 'izin', 'sakit', 'alpa'].map(column => ({
        content: column === field ? String(sumRange(field)) : '',
        styles: { fontStyle: 'bold', ...rowTone },
      })),
      { content: field === 'hadir' ? overallPctStr : '', styles: { fontStyle: 'bold', ...rowTone } },
      ...dailyTotals[field].map(val => ({ content: String(val), styles: { fontStyle: 'bold', ...rowTone } })),
    ]);
  }

  const dailyMetrics = dates.map((d, dIdx) => {
    const hadir = Number(dailyTotals.hadir[dIdx] || 0);
    const terlambat = Number(dailyTotals.terlambat[dIdx] || 0);
    const izin = Number(dailyTotals.izin[dIdx] || 0);
    const sakit = Number(dailyTotals.sakit[dIdx] || 0);
    const alpa = Number(dailyTotals.alpa[dIdx] || 0);
    return {
      label: d.label,
      hadir,
      terlambat,
      tepatWaktu: Math.max(0, hadir - terlambat),
      izin,
      sakit,
      alpa,
      isRedDate: Boolean(redDateFlags[dIdx]),
    };
  });

  return {
    head: ['No', 'Nama / ID', 'H', 'T', 'I', 'S', 'A', '%H', ...dates.map(d => d.label)],
    body,
    count: people.length,
    days: dates.map(d => d.label),
    violationLevels,
    redDateFlags,
    peopleMetrics,
    dailyMetrics,
  };
}

export function monthlyPageChunks(peopleCount, maxRows = 24, totalRows = 5) {
  if (peopleCount <= 0) return [];
  const pageCount = Math.ceil((peopleCount + totalRows) / maxRows);
  const sizes = Array.from({ length: pageCount }, (_, index) => Math.floor(peopleCount / pageCount) + (index < peopleCount % pageCount ? 1 : 0));
  for (let index = 0; sizes.at(-1) > maxRows - totalRows && index < sizes.length - 1; index++) {
    const movable = Math.min(maxRows - sizes[index], sizes.at(-1) - (maxRows - totalRows));
    sizes[index] += movable;
    sizes[sizes.length - 1] -= movable;
  }
  return sizes;
}

function formatIsoShort(iso) {
  if (!iso || iso.length < 10) return iso;
  const y = iso.slice(0, 4);
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  return `${d} ${SHORT_MONTHS[m - 1] || m} ${y}`;
}

export async function fetchAttendanceMatrix({ year, month, type, authToken, className = 'all', force = false, signal }) {
  const response = await fetch('/api/hikvision/report/matrix', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
      ...(force ? { 'Cache-Control': 'no-cache' } : {}),
    },
    body: JSON.stringify({ year, month, class_name: className, type, force }),
    signal,
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error || `Gagal memuat ${MONTHS[month - 1]} ${year}.`);
  return {
    year,
    month,
    ymKey: `${year}-${String(month).padStart(2, '0')}`,
    data: result.data || [],
  };
}

export async function downloadMonthlyAttendancePdf({
  type,
  authToken,
  className = 'all',
  search = '',
  periodMode = 'month_range',
  startMonth,
  endMonth,
  startDate,
  endDate,
  paperSize = 'F4',
  orientation = 'landscape',
  margins = {},
  detailMode = 'time',
  showLegend = true,
  highlightViolations = true,
  includePeriodRecap = true,
  recapOnly = false,
  includeSummary = true,
  sortBy = '',
  sortDir = 'asc',
  settings = {},
  save = true,
  outputMode = null,
}) {
  if (!PAPER_FORMATS[paperSize]) throw new Error('Ukuran kertas tidak valid.');
  if (!['landscape', 'portrait'].includes(orientation)) throw new Error('Orientasi kertas tidak valid.');

  const resolvedMargins = normalizePdfMargins(margins);
  const isDateRange = periodMode === 'date_range';
  let monthsToFetch = [];
  let dateRangeInfo = null;

  if (isDateRange) {
    dateRangeInfo = selectedDateRange(startDate, endDate);
    monthsToFetch = dateRangeInfo.months;
  } else {
    monthsToFetch = selectedMonths(startMonth, endMonth);
  }

  const fetchedMonths = [];
  for (const { year, month } of monthsToFetch) {
    fetchedMonths.push(await fetchAttendanceMatrix({ year, month, type, authToken, className, force: true }));
  }

  const reports = [];
  if (isDateRange && dateRangeInfo.singleTable) {
    reports.push({
      caption: `${formatIsoShort(startDate)} – ${formatIsoShort(endDate)} (${dateRangeInfo.dates.length} hari)`,
      table: dateRangePdfTable(fetchedMonths, dateRangeInfo.dates, search, { detailMode, sortBy, sortDir }),
    });
  } else if (isDateRange) {
    for (const fm of fetchedMonths) {
      const monthDates = dateRangeInfo.dates.filter(d => d.ymKey === fm.ymKey);
      reports.push({
        caption: `${MONTHS[fm.month - 1]} ${fm.year} (${formatIsoShort(monthDates[0].iso)} – ${formatIsoShort(monthDates.at(-1).iso)})`,
        table: dateRangePdfTable([fm], monthDates, search, { detailMode, sortBy, sortDir }),
      });
    }
  } else {
    for (const fm of fetchedMonths) {
      reports.push({
        caption: `${MONTHS[fm.month - 1]} ${fm.year}`,
        table: monthlyPdfTable(fm.data, fm.year, fm.month, search, { detailMode, sortBy, sortDir }),
      });
    }
  }

  if (reports.every(report => report.table.count === 0)) {
    throw new Error('Tidak ada data untuk periode dan filter ini.');
  }

  const [jspdfModule, tableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const JsPDF = jspdfModule.jsPDF || jspdfModule.default?.jsPDF || jspdfModule.default;
  const autoTable = tableModule.autoTable || tableModule.default;

  const [longSide, shortSide] = PAPER_FORMATS[paperSize];
  const format = orientation === 'landscape' ? [longSide, shortSide] : [shortSide, longSide];
  const doc = new JsPDF({ orientation, unit: 'mm', format, compress: true });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const profile = settings.schoolProfile || {};
  const school = resolveSchoolName(settings.kopSuratBaris3, getSchoolName(settings, profile)).toUpperCase();
  const title = type === 'siswa' ? 'LAPORAN KEHADIRAN SISWA' : type === 'guru' ? 'LAPORAN KINERJA & KEHADIRAN GURU' : 'LAPORAN KINERJA & KEHADIRAN KARYAWAN';

  const { top: marginTop, right: marginRight, bottom: marginBottom, left: marginLeft } = resolvedMargins;
  const usableWidth = Math.max(100, pageWidth - marginLeft - marginRight);
  const nowDate = new Date();
  const printedDate = nowDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  const printedTime = nowDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
  const printedStamp = `${printedDate}, ${printedTime} WIB`;
  const legendItems = type === 'siswa' ? STATUS_LEGEND_ITEMS : STATUS_LEGEND_ITEMS.slice(0, 6);

  // Header ekstra ramping agar hemat kertas (~16.5mm dengan legenda, ~10.5mm tanpa legenda)
  const headerBlockHeight = showLegend ? 16.5 : 10.5;
  const tableTop = marginTop + headerBlockHeight;
  const footerReserve = Math.max(marginBottom, 7);
  const availTableHeight = Math.max(90, pageHeight - tableTop - footerReserve - (highlightViolations ? 7.5 : 1.5));
  const estimatedRowHeight = detailMode === 'code' ? 4.0 : 4.9;
  const maxRowsPerPage = Math.max(20, Math.floor((availTableHeight - 5.2) / estimatedRowHeight));

  const overallCaption = isDateRange
    ? `${formatIsoShort(startDate)} – ${formatIsoShort(endDate)}`
    : reports.length === 1
      ? reports[0].caption
      : `${reports[0].caption} – ${reports.at(-1).caption}`;

  const isMultiSection = reports.length > 1;
  const drawPageHeader = () => {
    const y0 = marginTop;
    // Baris 1: Judul (kiri) & Pill Tanggal Cetak (kanan)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(orientation === 'portrait' ? 9.2 : 10.2);
    doc.setTextColor(15, 23, 42);
    doc.text(title, marginLeft, y0 + 3.4);

    const orientLabel = orientation === 'portrait' ? 'Portrait' : 'Landscape';
    const metaText = `${paperSize} ${orientLabel}  •  Dicetak: ${printedStamp}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.1);
    const pillW = doc.getTextWidth(metaText) + 4.8;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.roundedRect(pageWidth - marginRight - pillW, y0 - 0.3, pillW, 4.4, 1.0, 1.0, 'FD');
    doc.setTextColor(51, 65, 85);
    doc.text(metaText, pageWidth - marginRight - 2.4, y0 + 2.7, { align: 'right' });

    // Baris 2: Sekolah + Periode (kiri) & Format Sel (kanan)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${school}  •  Periode: ${overallCaption}${type === 'siswa' && className !== 'all' ? `  •  Kelas: ${className}` : ''}`,
      marginLeft,
      y0 + 7.6
    );

    if (orientation === 'landscape') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.0);
      doc.setTextColor(71, 85, 105);
      const guideText = detailMode === 'code'
        ? 'Mode Ringkas: H = Hadir  •  T = Terlambat  •  I = Izin  •  S = Sakit  •  A = Alpa'
        : 'Format sel: Atas = Jam Masuk (datang)  •  Bawah = Jam Pulang  •  (-) = Belum tercatat';
      doc.text(guideText, pageWidth - marginRight, y0 + 7.6, { align: 'right' });
    }

    if (showLegend) {
      const boxY = y0 + 9.4;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.roundedRect(marginLeft, boxY, usableWidth, 5.2, 1.0, 1.0, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.9);
      doc.setTextColor(30, 41, 59);
      const prefixLabel = 'Warna:';
      doc.text(prefixLabel, marginLeft + 2.0, boxY + 3.4);
      let curX = marginLeft + 2.0 + doc.getTextWidth(prefixLabel) + 2.6;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(orientation === 'portrait' ? 5.5 : 5.9);
      for (const [rgb, label] of legendItems) {
        const itemW = doc.getTextWidth(label) + 6.8;
        if (curX + itemW > pageWidth - marginRight - 1.2) break;
        doc.setFillColor(rgb[0], rgb[1], rgb[2]);
        doc.setDrawColor(180, 192, 208);
        doc.setLineWidth(0.15);
        doc.roundedRect(curX, boxY + 1.4, 2.3, 2.3, 0.45, 0.45, 'FD');
        doc.setTextColor(51, 65, 85);
        doc.text(label, curX + 3.1, boxY + 3.4);
        curX += itemW;
      }
    }

    const footerY = pageHeight - Math.max(3.4, marginBottom * 0.45);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginLeft, footerY - 2.6, pageWidth - marginRight, footerY - 2.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      detailMode === 'code'
        ? 'Kode: H = Hadir | T = Terlambat | I = Izin | S = Sakit | A = Alpa | LIBUR = Tidak dihitung'
        : 'Panduan: Jam atas = Masuk (datang) | Jam bawah = Pulang | H = Hadir | T = Terlambat | I = Izin | S = Sakit | A = Alpa',
      marginLeft,
      footerY
    );
    doc.text(`Dicetak: ${printedStamp}  •  Hal. ${doc.internal.getCurrentPageInfo().pageNumber}`, pageWidth - marginRight, footerY, { align: 'right' });
  };

  const drawMonthDivider = (yPos, caption, personCount, dayCount) => {
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(30, 41, 59);
    doc.roundedRect(marginLeft, yPos, usableWidth, 5.2, 0.9, 0.9, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    doc.text(`PERIODE BULAN: ${String(caption || '').toUpperCase()}`, marginLeft + 2.5, yPos + 3.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(226, 232, 240);
    doc.text(`${personCount} data  •  ${dayCount} hari`, pageWidth - marginRight - 2.5, yPos + 3.5, { align: 'right' });
    return yPos + 6.0;
  };

  const drawViolationBanner = (yPos) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.roundedRect(marginLeft, yPos, usableWidth, 5.4, 1.0, 1.0, 'FD');

    const isStudent = type === 'siswa';
    const items = isStudent ? STUDENT_VIOLATION_LEGEND_ITEMS : STAFF_VIOLATION_LEGEND_ITEMS;
    const warnPrefix = isStudent ? 'Sorotan Baris (Telat+Alpa):' : 'Sorotan Telat/Tidak Masuk:';

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(30, 41, 59);
    doc.text(warnPrefix, marginLeft + 2.0, yPos + 3.5);
    let curX = marginLeft + 2.0 + doc.getTextWidth(warnPrefix) + 2.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(orientation === 'portrait' ? 5.2 : 5.7);
    for (const [rgb, label] of items) {
      const itemW = doc.getTextWidth(label) + 6.5;
      if (curX + itemW > pageWidth - marginRight - 1.2) break;
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.setDrawColor(180, 192, 208);
      doc.setLineWidth(0.15);
      doc.roundedRect(curX, yPos + 1.5, 2.4, 2.4, 0.45, 0.45, 'FD');
      doc.setTextColor(51, 65, 85);
      doc.text(label, curX + 3.2, yPos + 3.5);
      curX += itemW;
    }
    return yPos + 6.2;
  };

  let cursorY = tableTop;
  let hasDrawnAnyPage = false;

  if (!recapOnly) {
  for (const [index, report] of reports.entries()) {
    const dayCount = Math.max(1, report.table.days.length);
    const noWidth = orientation === 'portrait' ? 5.2 : 6.0;
    const nameWidth = orientation === 'portrait' ? 26 : (usableWidth >= 300 ? 37 : 32);
    const statWidth = orientation === 'portrait' ? 4.8 : 5.6;
    const pctWidth = orientation === 'portrait' ? 7.0 : 8.4;
    const fixedWidth = noWidth + nameWidth + 5 * statWidth + pctWidth;
    const dayColWidth = Number(((usableWidth - fixedWidth) / dayCount).toFixed(3));

    const widths = {
      0: { cellWidth: noWidth },
      1: { cellWidth: nameWidth, halign: 'left' },
    };
    for (let column = 2; column <= 6; column++) widths[column] = { cellWidth: statWidth };
    widths[7] = { cellWidth: pctWidth };
    for (let d = 0; d < dayCount; d++) widths[8 + d] = { cellWidth: dayColWidth };

    const baseTableOpts = {
      margin: { top: tableTop, bottom: footerReserve, left: marginLeft, right: marginRight },
      tableWidth: usableWidth,
      columnStyles: widths,
      theme: 'grid',
      showHead: 'everyPage',
      styles: {
        font: 'helvetica',
        fontSize: dayColWidth < 5.2 ? 4.6 : (detailMode === 'code' ? 5.6 : 5.2),
        cellPadding: dayColWidth < 5.2
          ? { top: 0.25, right: 0.15, bottom: 0.25, left: 0.15 }
          : { top: 0.35, right: 0.25, bottom: 0.35, left: 0.25 },
        minCellHeight: detailMode === 'code' ? 3.8 : 4.2,
        halign: 'center',
        valign: 'middle',
        lineWidth: 0.1,
        lineColor: [190, 200, 215],
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [235, 240, 247],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: dayColWidth < 5.2 ? 4.9 : 5.5,
        minCellHeight: 4.8,
      },
      didDrawPage: drawPageHeader,
    };

    if (!isMultiSection) {
      // Single-month / single-table: seimbangkan baris per halaman agar total selalu menyatu
      const peopleRows = report.table.body.slice(0, report.table.count);
      const totalRows = report.table.body.slice(report.table.count);
      const sizes = monthlyPageChunks(report.table.count, maxRowsPerPage);
      let offset = 0;
      for (const [pageIndex, size] of sizes.entries()) {
        if (pageIndex) doc.addPage();
        hasDrawnAnyPage = true;
        const pageStartOffset = offset;
        const rows = peopleRows.slice(offset, offset + size);
        offset += size;
        const isLastPageOfReport = pageIndex === sizes.length - 1;
        if (isLastPageOfReport) rows.push(...totalRows);

        autoTable(doc, {
          ...baseTableOpts,
          head: [report.table.head],
          body: rows,
          startY: tableTop,
          didParseCell: (data) => {
            if (data.section === 'head' && data.column.index >= 8) {
              if (report.table.redDateFlags?.[data.column.index - 8]) {
                data.cell.styles.fillColor = [220, 38, 38];
                data.cell.styles.textColor = [255, 255, 255];
              }
              return;
            }
            if (data.section !== 'body') return;
            const isPersonRow = data.row.index < size;
            if (highlightViolations && isPersonRow && data.column.index <= 6) {
              const level = report.table.violationLevels?.[pageStartOffset + data.row.index] || 0;
              if (level === 4) {
                data.cell.styles.fillColor = [136, 19, 55];
                data.cell.styles.textColor = [255, 255, 255];
                data.cell.styles.fontStyle = 'bold';
              } else if (level === 3) {
                data.cell.styles.fillColor = [248, 113, 113];
                data.cell.styles.textColor = [255, 255, 255];
                data.cell.styles.fontStyle = 'bold';
              } else if (level === 2) {
                data.cell.styles.fillColor = [253, 186, 116];
                data.cell.styles.textColor = [124, 45, 18];
              } else if (level === 1) {
                data.cell.styles.fillColor = [254, 240, 138];
                data.cell.styles.textColor = [113, 63, 18];
              }
            }
          },
        });

        if (highlightViolations && isLastPageOfReport) {
          const boxY = (doc.lastAutoTable?.finalY || tableTop + 40) + 2.5;
          if (boxY + 6 <= pageHeight - footerReserve) {
            drawViolationBanner(boxY);
          }
        }
      }
      continue;
    }

    // Multi-bulan hemat kertas: padatkan mengalir di halaman yang sama sampai penuh baru pindah kertas,
    // dengan banner pembatas bulan yang jelas di setiap pergantian bulan.
    if (!hasDrawnAnyPage) {
      drawPageHeader();
      hasDrawnAnyPage = true;
      cursorY = tableTop;
    } else {
      // Butuh minimal ~22mm (banner 6mm + header 5mm + 2 baris) agar bulan baru mulai rapi di halaman ini
      const minRoomForNextMonth = 22;
      if (cursorY + 3.5 + minRoomForNextMonth > pageHeight - footerReserve) {
        doc.addPage();
        drawPageHeader();
        cursorY = tableTop;
      } else {
        cursorY += 3.5;
      }
    }

    const sectionStartY = drawMonthDivider(cursorY, report.caption, report.table.count, dayCount);

    if (!report.table.count) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text('Tidak ada data absensi pada bulan ini.', marginLeft + 1, sectionStartY + 4);
      cursorY = sectionStartY + 7;
      continue;
    }

    autoTable(doc, {
      ...baseTableOpts,
      head: [report.table.head],
      body: report.table.body,
      startY: sectionStartY,
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= 8) {
          if (report.table.redDateFlags?.[data.column.index - 8]) {
            data.cell.styles.fillColor = [220, 38, 38];
            data.cell.styles.textColor = [255, 255, 255];
          }
          return;
        }
        if (data.section !== 'body') return;
        const isPersonRow = data.row.index < report.table.count;
        if (highlightViolations && isPersonRow && data.column.index <= 6) {
          const level = report.table.violationLevels?.[data.row.index] || 0;
          if (level === 4) {
            data.cell.styles.fillColor = [136, 19, 55];
            data.cell.styles.textColor = [255, 255, 255];
            data.cell.styles.fontStyle = 'bold';
          } else if (level === 3) {
            data.cell.styles.fillColor = [248, 113, 113];
            data.cell.styles.textColor = [255, 255, 255];
            data.cell.styles.fontStyle = 'bold';
          } else if (level === 2) {
            data.cell.styles.fillColor = [253, 186, 116];
            data.cell.styles.textColor = [124, 45, 18];
          } else if (level === 1) {
            data.cell.styles.fillColor = [254, 240, 138];
            data.cell.styles.textColor = [113, 63, 18];
          }
        }
      },
    });

    cursorY = doc.lastAutoTable?.finalY || sectionStartY + 12;

    if (highlightViolations && index === reports.length - 1) {
      const boxY = cursorY + 2.5;
      if (boxY + 6 <= pageHeight - footerReserve) {
        cursorY = drawViolationBanner(boxY);
      }
    }
  }
  }

  // Halaman Rekap Akumulasi Periode Terpilih per Siswa / Guru / Karyawan
  if (includePeriodRecap || recapOnly) {
    const recap = buildPeriodRecapTable(reports, { type, sortBy, sortDir, highlightViolations });
    if (recap.count > 0) {
      if (hasDrawnAnyPage) {
        doc.addPage();
      }
      drawPageHeader();
      hasDrawnAnyPage = true;
      cursorY = tableTop;

      const entityTitle = type === 'siswa' ? 'SISWA' : type === 'guru' ? 'GURU' : 'KARYAWAN';
      doc.setFillColor(22, 101, 52);
      doc.setDrawColor(22, 101, 52);
      doc.roundedRect(marginLeft, cursorY, usableWidth, 5.2, 0.9, 0.9, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(255, 255, 255);
      doc.text(`REKAP AKUMULASI PERIODE PER ${entityTitle}`, marginLeft + 2.5, cursorY + 3.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.8);
      doc.setTextColor(220, 252, 231);
      doc.text(
        `Periode: ${overallCaption}  •  Total ${recap.count} Orang${recap.hasMultiPeriod ? `  •  Rincian ${recap.sectionLabels.length} Bulan (H/T/I/S/A)` : ''}`,
        pageWidth - marginRight - 2.5,
        cursorY + 3.5,
        { align: 'right' }
      );
      cursorY += 6.6;

      const isStudent = type === 'siswa';
      const recapColStyles = {
        0: { cellWidth: 7.5 },
        1: { cellWidth: isStudent ? 20 : 18 },
        2: { halign: 'left' },
        ...(isStudent ? { 3: { cellWidth: 18 } } : {}),
      };

      autoTable(doc, {
        head: [recap.head],
        body: recap.body,
        startY: cursorY,
        margin: { top: tableTop, bottom: footerReserve, left: marginLeft, right: marginRight },
        tableWidth: usableWidth,
        columnStyles: recapColStyles,
        theme: 'grid',
        showHead: 'everyPage',
        styles: {
          font: 'helvetica',
          fontSize: recap.hasMultiPeriod && recap.sectionLabels.length >= 5 ? 5.1 : 5.7,
          cellPadding: { top: 0.45, right: 0.5, bottom: 0.45, left: 0.5 },
          minCellHeight: 4.1,
          halign: 'center',
          valign: 'middle',
          lineWidth: 0.1,
          lineColor: [203, 213, 225],
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: [235, 240, 247],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          fontSize: recap.hasMultiPeriod && recap.sectionLabels.length >= 5 ? 5.1 : 5.7,
          minCellHeight: recap.hasMultiPeriod ? 6.2 : 4.8,
        },
        didDrawPage: drawPageHeader,
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 12) + 4;
    }
  }

  // Halaman / Bagian Ringkasan Analitik & Persentase (3 Tabel Terpisah)
  if (includeSummary) {
    const analytics = buildAttendanceAnalytics(reports);
    const ensureSpace = (neededHeight) => {
      if (cursorY + neededHeight > pageHeight - footerReserve) {
        doc.addPage();
        drawPageHeader();
        cursorY = tableTop;
      }
    };

    // Mulai ringkasan di halaman baru (kecuali masih sangat lega >= 80mm di halaman aktif)
    const lastTableBottom = doc.lastAutoTable?.finalY || cursorY;
    const summaryStartCandidate = Math.max(cursorY, lastTableBottom) + 4;
    if (summaryStartCandidate + 80 <= pageHeight - footerReserve) {
      cursorY = summaryStartCandidate;
    } else {
      doc.addPage();
      drawPageHeader();
      cursorY = tableTop;
    }

    // Banner Ringkasan Analitik (compact)
    doc.setFillColor(15, 23, 42);
    doc.setDrawColor(15, 23, 42);
    doc.roundedRect(marginLeft, cursorY, usableWidth, 4.8, 0.9, 0.9, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
    doc.text('RINGKASAN ANALITIK & PERSENTASE KEHADIRAN', marginLeft + 2.5, cursorY + 3.3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Periode: ${overallCaption}  •  Hari Efektif: ${analytics.totalEffective} hari-orang (tanpa libur)`,
      pageWidth - marginRight - 2.5,
      cursorY + 3.3,
      { align: 'right' }
    );
    cursorY += 6.2;

    // 6 Kartu KPI Persentase (compact 10.2mm)
    const kpiCards = [
      { label: 'TOTAL DATA', value: `${analytics.totalPeople} Orang`, sub: `${analytics.totalHadir} hadir total`, bg: [248, 250, 252], border: [203, 213, 225], text: [15, 23, 42] },
      { label: '% KEHADIRAN', value: formatPct(analytics.overallAttendancePct), sub: `${analytics.totalHadir} / ${analytics.totalEffective} hari`, bg: [236, 253, 245], border: [167, 243, 208], text: [6, 95, 70] },
      { label: '% TEPAT WAKTU', value: formatPct(analytics.overallOnTimePct), sub: `${analytics.totalTepatWaktu} hari tepat`, bg: [240, 253, 250], border: [153, 246, 228], text: [17, 94, 89] },
      { label: '% TERLAMBAT', value: formatPct(analytics.overallLatePct), sub: `${analytics.totalTerlambat}x telat (${analytics.frequentLate.length} org)`, bg: [255, 247, 237], border: [254, 215, 170], text: [154, 52, 18] },
      { label: '% IZIN / SAKIT', value: formatPct(analytics.overallIzinSakitPct), sub: `${analytics.totalIzin} izin • ${analytics.totalSakit} sakit`, bg: [239, 246, 255], border: [191, 219, 254], text: [30, 64, 175] },
      { label: '% TIDAK MASUK (ALPA)', value: formatPct(analytics.overallAlpaPct), sub: `${analytics.totalAlpa}x alpa (${analytics.frequentAbsent.length} org)`, bg: [254, 242, 242], border: [254, 202, 202], text: [153, 27, 27] },
    ];
    const gap = 2.0;
    const cardW = (usableWidth - gap * (kpiCards.length - 1)) / kpiCards.length;
    const cardH = 10.2;
    kpiCards.forEach((card, idx) => {
      const cx = marginLeft + idx * (cardW + gap);
      doc.setFillColor(...card.bg);
      doc.setDrawColor(...card.border);
      doc.setLineWidth(0.2);
      doc.roundedRect(cx, cursorY, cardW, cardH, 1.1, 1.1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.9);
      doc.setTextColor(100, 116, 139);
      doc.text(card.label, cx + 2.0, cursorY + 2.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...card.text);
      doc.text(card.value, cx + 2.0, cursorY + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(4.9);
      doc.setTextColor(71, 85, 105);
      doc.text(card.sub, cx + 2.0, cursorY + 9.1);
    });
    cursorY += cardH + 2.6;

    // ── BAGAN VISUAL 1 & 2 (Side-by-Side, compact 30mm) ──
    const chartRowH = 30;
    ensureSpace(chartRowH + 2);
    const chartGap = 2.5;
    const halfW = (usableWidth - chartGap) / 2;

    // Card Kiri: Bagan Komposisi Kehadiran
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.roundedRect(marginLeft, cursorY, halfW, chartRowH, 1.3, 1.3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(15, 23, 42);
    doc.text('Bagan Komposisi Kehadiran', marginLeft + 2.6, cursorY + 3.8);

    const effTotal = Math.max(1, analytics.totalEffective);
    const compItems = [
      { label: 'Tepat Waktu', count: analytics.totalTepatWaktu, color: [16, 185, 129], text: [6, 95, 70] },
      { label: 'Terlambat', count: analytics.totalTerlambat, color: [245, 158, 11], text: [154, 52, 18] },
      { label: 'Izin / Dinas', count: analytics.totalIzin, color: [59, 130, 246], text: [30, 64, 175] },
      { label: 'Sakit', count: analytics.totalSakit, color: [234, 179, 8], text: [133, 77, 14] },
      { label: 'Alpa', count: analytics.totalAlpa, color: [239, 68, 68], text: [153, 27, 27] },
    ];

    const stackX = marginLeft + 2.6;
    const stackY = cursorY + 5.4;
    const stackW = halfW - 5.2;
    const stackH = 3.2;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(stackX, stackY, stackW, stackH, 0.7, 0.7, 'F');
    let segX = stackX;
    compItems.forEach((item) => {
      const segW = (item.count / effTotal) * stackW;
      if (segW > 0.3) {
        doc.setFillColor(...item.color);
        doc.rect(segX, stackY, Math.min(segW, stackX + stackW - segX), stackH, 'F');
        segX += segW;
      }
    });

    let barY = stackY + 5.2;
    const labelColW = 24;
    const valColW = 22;
    const trackW = Math.max(18, stackW - labelColW - valColW);
    compItems.forEach((item) => {
      const pct = calcPct(item.count, analytics.totalEffective) ?? 0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.3);
      doc.setTextColor(...item.text);
      doc.text(item.label, stackX, barY + 2.1);

      const tx = stackX + labelColW;
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(tx, barY, trackW, 2.3, 0.6, 0.6, 'F');
      const fillW = Math.max(item.count > 0 ? 1.0 : 0, (pct / 100) * trackW);
      if (fillW > 0) {
        doc.setFillColor(...item.color);
        doc.roundedRect(tx, barY, Math.min(fillW, trackW), 2.3, 0.6, 0.6, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.2);
      doc.setTextColor(51, 65, 85);
      doc.text(`${item.count} (${formatPct(pct)})`, stackX + stackW, barY + 2.0, { align: 'right' });
      barY += 3.7;
    });

    // Card Kanan: Grafik Top 6 Sering Terlambat & Tidak Masuk
    const rightX = marginLeft + halfW + chartGap;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.roundedRect(rightX, cursorY, halfW, chartRowH, 1.3, 1.3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(15, 23, 42);
    doc.text('Top 6 Terlambat & Tidak Masuk (Alpa)', rightX + 2.6, cursorY + 3.8);

    doc.setFillColor(245, 158, 11);
    doc.roundedRect(rightX + halfW - 26, cursorY + 1.8, 2.0, 2.0, 0.35, 0.35, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.1);
    doc.setTextColor(71, 85, 105);
    doc.text('Telat', rightX + halfW - 23.3, cursorY + 3.5);
    doc.setFillColor(225, 29, 72);
    doc.roundedRect(rightX + halfW - 14, cursorY + 1.8, 2.0, 2.0, 0.35, 0.35, 'F');
    doc.text('Alpa', rightX + halfW - 11.3, cursorY + 3.5);

    if (!analytics.topIssues.length) {
      doc.setFillColor(236, 253, 245);
      doc.roundedRect(rightX + 2.6, cursorY + 11, halfW - 5.2, 8.5, 1.0, 1.0, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.1);
      doc.setTextColor(6, 95, 70);
      doc.text('Seluruh data disiplin: 0 telat & 0 alpa.', rightX + halfW / 2, cursorY + 16.3, { align: 'center' });
    } else {
      const maxIssue = Math.max(1, ...analytics.topIssues.map((p) => p.terlambat + p.alpa));
      const iLabelW = 34;
      const iValW = 22;
      const iTrackW = Math.max(18, halfW - 5.2 - iLabelW - iValW);
      let iy = cursorY + 6.4;
      analytics.topIssues.forEach((p, idx) => {
        const shortName = `${idx + 1}. ${String(p.name || '-').slice(0, 18)}`;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.2);
        doc.setTextColor(30, 41, 59);
        doc.text(shortName, rightX + 2.6, iy + 2.1);

        const tx = rightX + 2.6 + iLabelW;
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(tx, iy, iTrackW, 2.4, 0.6, 0.6, 'F');

        const lateW = (p.terlambat / maxIssue) * iTrackW;
        const alpaW = (p.alpa / maxIssue) * iTrackW;
        if (lateW > 0) {
          doc.setFillColor(245, 158, 11);
          doc.rect(tx, iy, lateW, 2.4, 'F');
        }
        if (alpaW > 0) {
          doc.setFillColor(225, 29, 72);
          doc.rect(tx + lateW, iy, Math.min(alpaW, iTrackW - lateW), 2.4, 'F');
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.1);
        doc.setTextColor(71, 85, 105);
        doc.text(`${p.terlambat}T + ${p.alpa}A (${p.terlambat + p.alpa}x)`, rightX + halfW - 2.6, iy + 2.0, { align: 'right' });
        iy += 3.8;
      });
    }
    cursorY += chartRowH + 2.5;

    // ── BAGAN VISUAL 3 (Full Width, compact 24mm): Grafik Tren Kehadiran Harian ──
    if (analytics.dailySeries.length > 0) {
      const trendH = 24;
      ensureSpace(trendH + 2);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.roundedRect(marginLeft, cursorY, usableWidth, trendH, 1.3, 1.3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(15, 23, 42);
      doc.text(`Grafik Distribusi Kehadiran Harian (${analytics.dailySeries.length} Hari)`, marginLeft + 2.6, cursorY + 3.8);

      const tLegend = [
        [[16, 185, 129], 'Tepat'],
        [[245, 158, 11], 'Telat'],
        [[59, 130, 246], 'Izin/Sakit'],
        [[239, 68, 68], 'Alpa'],
        [[220, 38, 38], 'Libur'],
      ];
      let lx = pageWidth - marginRight - 2.6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.0);
      for (let i = tLegend.length - 1; i >= 0; i--) {
        const [rgb, lbl] = tLegend[i];
        const w = doc.getTextWidth(lbl) + 5.0;
        lx -= w;
        doc.setFillColor(...rgb);
        doc.roundedRect(lx, cursorY + 1.8, 1.8, 1.8, 0.3, 0.3, 'F');
        doc.setTextColor(71, 85, 105);
        doc.text(lbl, lx + 2.4, cursorY + 3.4);
      }

      const plotX = marginLeft + 9;
      const plotY = cursorY + 6.0;
      const plotW = usableWidth - 11.5;
      const plotH = 12.6;

      [0, 0.5, 1].forEach((ratio) => {
        const gy = plotY + plotH * (1 - ratio);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.14);
        doc.line(plotX, gy, plotX + plotW, gy);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(4.6);
        doc.setTextColor(148, 163, 184);
        doc.text(`${Math.round(ratio * 100)}%`, plotX - 1.3, gy + 1.1, { align: 'right' });
      });

      const slotW = plotW / analytics.dailySeries.length;
      const barW = Math.min(5.0, Math.max(1.8, slotW * 0.62));
      analytics.dailySeries.forEach((d, idx) => {
        const bx = plotX + idx * slotW + (slotW - barW) / 2;
        const dayTotal = d.tepatWaktu + d.terlambat + d.izin + d.sakit + d.alpa;

        if (d.isRedDate && dayTotal === 0) {
          doc.setFillColor(254, 226, 226);
          doc.rect(bx, plotY + plotH - 1.3, barW, 1.3, 'F');
        } else if (dayTotal > 0) {
          let curBottom = plotY + plotH;
          const segments = [
            { val: d.tepatWaktu, color: [16, 185, 129] },
            { val: d.terlambat, color: [245, 158, 11] },
            { val: d.izin + d.sakit, color: [59, 130, 246] },
            { val: d.alpa, color: [239, 68, 68] },
          ];
          segments.forEach((seg) => {
            const h = (seg.val / dayTotal) * plotH;
            if (h > 0.2) {
              doc.setFillColor(...seg.color);
              doc.rect(bx, curBottom - h, barW, h, 'F');
              curBottom -= h;
            }
          });
        }

        doc.setFont('helvetica', d.isRedDate ? 'bold' : 'normal');
        doc.setFontSize(analytics.dailySeries.length > 24 ? 4.5 : 5.0);
        doc.setTextColor(d.isRedDate ? 220 : 100, d.isRedDate ? 38 : 116, d.isRedDate ? 38 : 139);
        doc.text(String(d.label), bx + barW / 2, plotY + plotH + 3.2, { align: 'center' });
      });

      cursorY += trendH + 3.0;
    }

    const lateCategory = (n) => {
      if (n >= 10) return 'Sangat Sering (>=10x)';
      if (n >= 7) return 'Berulang (7–9x)';
      if (n >= 5) return 'Sering (5–6x)';
      if (n >= 3) return 'Perhatian (3–4x)';
      return 'Ringan (1–2x)';
    };

    // Hitung anggaran baris ketat agar seluruh Ringkasan Analitik MAKSIMAL 2 lembar
    const singlePageUsableH = Math.max(100, pageHeight - tableTop - footerReserve);
    const remainingOnFirstSummaryPage = Math.max(0, (pageHeight - footerReserve) - cursorY);
    const totalBudgetHeight = remainingOnFirstSummaryPage + singlePageUsableH;
    const overheadFor3Tables = 34; // 3 judul + 3 header tabel + spasi antar tabel
    const compactRowH = 4.0;
    const maxTotalRows = Math.max(15, Math.min(48, Math.floor((totalBudgetHeight - overheadFor3Tables) / compactRowH)));

    // Alokasi dinamis antar 3 tabel (prioritaskan Telat & Alpa, sisa ke Kehadiran Terbaik)
    const allocateCaps = (bestLen, lateLen, absentLen, budget) => {
      const counts = [bestLen, lateLen, absentLen];
      const baseCaps = [Math.floor(budget * 0.28), Math.floor(budget * 0.38), budget - Math.floor(budget * 0.28) - Math.floor(budget * 0.38)];
      const caps = [0, 0, 0];
      let spare = 0;
      for (let i = 0; i < 3; i++) {
        if (counts[i] <= baseCaps[i]) {
          caps[i] = counts[i];
          spare += baseCaps[i] - counts[i];
        } else {
          caps[i] = baseCaps[i];
        }
      }
      // Distribusikan sisa slot ke tabel yang masih punya data lebih (prioritas Telat -> Alpa -> Terbaik)
      for (const idx of [1, 2, 0]) {
        if (spare <= 0) break;
        const need = Math.max(0, counts[idx] - caps[idx]);
        const add = Math.min(spare, need);
        caps[idx] += add;
        spare -= add;
      }
      return caps;
    };

    const [capBest, capLate, capAbsent] = allocateCaps(
      analytics.bestAttendance.length,
      analytics.frequentLate.length,
      analytics.frequentAbsent.length,
      maxTotalRows
    );

    const trimWithNote = (rows, cap, colCount) => {
      if (rows.length <= cap) return rows;
      const keep = Math.max(1, cap - 1);
      const hidden = rows.length - keep;
      return [
        ...rows.slice(0, keep),
        [{
          content: `... dan ${hidden} orang lainnya (rincian lengkap tersedia pada tabel matriks utama)`,
          colSpan: colCount,
          styles: { fontStyle: 'italic', fillColor: [248, 250, 252], textColor: [100, 116, 139], halign: 'left' },
        }],
      ];
    };

    const drawSummarySection = (heading, headFill, headText, emptyMsg, headCols, rowsData, colStyles) => {
      ensureSpace(14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...headText);
      doc.text(heading, marginLeft, cursorY + 2.5);
      cursorY += 3.6;

      if (!rowsData.length) {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.roundedRect(marginLeft, cursorY, usableWidth, 4.8, 0.9, 0.9, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.8);
        doc.setTextColor(71, 85, 105);
        doc.text(emptyMsg, marginLeft + 2.2, cursorY + 3.2);
        cursorY += 6.8;
        return;
      }

      autoTable(doc, {
        head: [headCols],
        body: rowsData,
        startY: cursorY,
        margin: { top: tableTop, bottom: footerReserve, left: marginLeft, right: marginRight },
        tableWidth: usableWidth,
        columnStyles: colStyles,
        theme: 'grid',
        showHead: 'everyPage',
        styles: {
          font: 'helvetica',
          fontSize: 5.5,
          cellPadding: { top: 0.4, right: 0.55, bottom: 0.4, left: 0.55 },
          minCellHeight: 3.7,
          halign: 'center',
          valign: 'middle',
          lineWidth: 0.1,
          lineColor: [203, 213, 225],
        },
        headStyles: {
          fillColor: headFill,
          textColor: headText,
          fontStyle: 'bold',
          fontSize: 5.6,
          minCellHeight: 4.4,
        },
        didDrawPage: drawPageHeader,
      });
      cursorY = (doc.lastAutoTable?.finalY || cursorY + 10) + 3.0;
    };

    // Tabel 1: Kehadiran Terbaik (Tepat Waktu)
    const bestRowsAll = analytics.bestAttendance.map((p, idx) => [
      String(idx + 1),
      p.name,
      p.nis || '-',
      String(p.hadir),
      String(p.tepatWaktu),
      `${p.izin}/${p.sakit}`,
      { content: formatPct(p.attendancePct), styles: { fontStyle: 'bold', fillColor: [220, 252, 231], textColor: [22, 101, 52] } },
      { content: formatPct(p.onTimePct), styles: { fontStyle: 'bold', textColor: [17, 94, 89] } },
    ]);
    drawSummarySection(
      `1. Kehadiran Terbaik / Tepat Waktu (${analytics.bestAttendance.length} Orang)`,
      [220, 252, 231],
      [22, 101, 52],
      'Belum ada data kehadiran sempurna pada periode ini.',
      ['No', 'Nama', 'NIP / ID', 'Hadir', 'Tepat Waktu', 'Izin / Sakit', '% Kehadiran', '% Tepat Waktu'],
      trimWithNote(bestRowsAll, capBest, 8),
      { 0: { cellWidth: 8 }, 1: { halign: 'left' }, 2: { cellWidth: 24 } }
    );

    // Tabel 2: Daftar Sering Terlambat
    const lateRowsAll = analytics.frequentLate.map((p, idx) => {
      const warnStyle = p.terlambat >= 5
        ? { fontStyle: 'bold', fillColor: [253, 186, 116], textColor: [124, 45, 18] }
        : p.terlambat >= 3
          ? { fontStyle: 'bold', fillColor: [254, 240, 138], textColor: [113, 63, 18] }
          : { fontStyle: 'bold', fillColor: [255, 237, 213], textColor: [154, 52, 18] };
      return [
        String(idx + 1),
        p.name,
        p.nis || '-',
        { content: `${p.terlambat}x`, styles: warnStyle },
        String(p.hadir),
        { content: formatPct(p.latePct), styles: warnStyle },
        formatPct(p.attendancePct),
        lateCategory(p.terlambat),
      ];
    });
    drawSummarySection(
      `2. Daftar Sering Terlambat (${analytics.frequentLate.length} Orang — urut terbanyak)`,
      [255, 237, 213],
      [154, 52, 18],
      'Tidak ada keterlambatan pada periode ini.',
      ['No', 'Nama', 'NIP / ID', 'Jumlah Telat', 'Total Hadir', '% Telat', '% Kehadiran', 'Kategori'],
      trimWithNote(lateRowsAll, capLate, 8),
      { 0: { cellWidth: 8 }, 1: { halign: 'left' }, 2: { cellWidth: 24 }, 7: { cellWidth: 32 } }
    );

    // Tabel 3: Daftar Sering Tidak Masuk (Alpa)
    const absentRowsAll = analytics.frequentAbsent.map((p, idx) => {
      const warnStyle = p.alpa >= 5
        ? { fontStyle: 'bold', fillColor: [248, 113, 113], textColor: [255, 255, 255] }
        : { fontStyle: 'bold', fillColor: [254, 226, 226], textColor: [153, 27, 27] };
      return [
        String(idx + 1),
        p.name,
        p.nis || '-',
        { content: `${p.alpa}x`, styles: warnStyle },
        String(p.izin),
        String(p.sakit),
        String(p.hadir),
        { content: formatPct(p.attendancePct), styles: pctCellStyle(p.attendancePct) },
        lateCategory(p.alpa),
      ];
    });
    drawSummarySection(
      `3. Daftar Sering Tidak Masuk / Alpa (${analytics.frequentAbsent.length} Orang — urut terbanyak)`,
      [254, 226, 226],
      [153, 27, 27],
      'Tidak ada catatan alpa (tanpa keterangan) pada periode ini.',
      ['No', 'Nama', 'NIP / ID', 'Jumlah Alpa', 'Izin', 'Sakit', 'Hadir', '% Kehadiran', 'Kategori'],
      trimWithNote(absentRowsAll, capAbsent, 9),
      { 0: { cellWidth: 8 }, 1: { halign: 'left' }, 2: { cellWidth: 24 }, 8: { cellWidth: 32 } }
    );
  }

  const filePrefix = recapOnly ? 'rekap-periode' : 'rekap-absensi';
  const filename = isDateRange
    ? `${filePrefix}-${type}-${startDate}-sampai-${endDate}.pdf`
    : `${filePrefix}-${type}-${startMonth}-sampai-${endMonth}.pdf`;

  const resolvedMode = outputMode || (save ? 'download' : 'doc');
  if (resolvedMode === 'download') {
    doc.save(filename);
    return doc;
  }
  if (resolvedMode === 'bloburl') {
    const blob = doc.output('blob');
    const blobUrl = URL.createObjectURL(blob);
    return { doc, blobUrl, filename };
  }
  return doc;
}
