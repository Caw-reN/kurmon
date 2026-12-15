import { monthlyAttendanceTotals } from './monthlyAttendanceCell.js';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const time = value => /^\d{1,2}:\d{2}/.test(String(value || '')) ? String(value).slice(0, 5) : '';

const STATUS_LEGEND_ITEMS = [
  [[220, 252, 231], 'Hadir / Tepat Waktu (H)'],
  [[255, 237, 213], 'Terlambat (T)'],
  [[219, 234, 254], 'Izin / Dinas (I)'],
  [[254, 249, 195], 'Sakit (S)'],
  [[254, 226, 226], 'Alpa (A)'],
  [[243, 232, 255], 'Libur'],
  [[223, 244, 255], 'PKL'],
];

const VIOLATION_LEGEND_ITEMS = [
  [[254, 240, 138], 'Kuning: Peringatan (>= 3x)'],
  [[253, 186, 116], 'Oranye: Sedang (>= 5x)'],
  [[248, 113, 113], 'Merah: Berat (>= 7x)'],
  [[136, 19, 55], 'Merah Gelap: SP (>= 10x)'],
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
  const status = String(record.status || '');
  const incoming = time(record.in);
  const outgoing = time(record.out);
  const hasScan = Boolean(incoming || outgoing || (Array.isArray(record.taps) && record.taps.length));
  if ((record.isHoliday || status === 'Libur') && !hasScan) return 'libur';
  if (status === 'Sakit') return 'sakit';
  if (['Izin', 'Dinas Luar', 'Dispensasi', 'Cuti'].includes(status)) return 'izin';
  if (['Alpa', 'Alpa (Tanpa Keterangan)', 'Belum Scan'].includes(status)) return 'alpa';
  if (status.startsWith('PKL') || ['PraPKL', 'Pra-PKL', 'Pra PKL'].includes(status)) return 'pkl';
  if (record.isLate || status === 'Terlambat') return 'terlambat';
  if (status === 'Hadir' || hasScan) return 'hadir';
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

export function monthlyPdfCell(record, { detailMode = 'time' } = {}) {
  if (!record) return { content: '-' };
  const status = String(record.status || '');
  const incoming = time(record.in);
  const outgoing = time(record.out);
  const hasScan = Boolean(incoming || outgoing || (Array.isArray(record.taps) && record.taps.length));
  if ((record.isHoliday || status === 'Libur') && !hasScan) {
    return { content: 'LIBUR', styles: { fillColor: [243, 232, 255], textColor: [107, 33, 168] } };
  }
  if (status === 'Sakit') return { content: 'S', styles: { fillColor: [254, 249, 195], textColor: [133, 77, 14] } };
  if (['Izin', 'Dinas Luar', 'Dispensasi', 'Cuti'].includes(status)) {
    return { content: 'I', styles: { fillColor: [219, 234, 254], textColor: [30, 64, 175] } };
  }
  if (['Alpa', 'Alpa (Tanpa Keterangan)', 'Belum Scan'].includes(status)) {
    return { content: 'A', styles: { fillColor: [254, 226, 226], textColor: [153, 27, 27] } };
  }
  if (status.startsWith('PKL') || ['PraPKL', 'Pra-PKL', 'Pra PKL'].includes(status)) {
    return { content: 'PKL', styles: { fillColor: [223, 244, 255], textColor: [3, 105, 161] } };
  }
  if (detailMode === 'code') {
    if (record.isLate || status === 'Terlambat') return { content: 'T', styles: { fillColor: [255, 237, 213], textColor: [154, 52, 18] } };
    if (status === 'Hadir' || hasScan) return { content: 'H', styles: { fillColor: [220, 252, 231], textColor: [22, 101, 52] } };
    return { content: '-' };
  }
  if (incoming || outgoing) {
    const isLate = record.isLate || status === 'Terlambat';
    return {
      content: `${incoming || '-'}\n${outgoing || '-'}`,
      styles: {
        fillColor: isLate ? [255, 237, 213] : [220, 252, 231],
        textColor: isLate ? [154, 52, 18] : [22, 101, 52],
      },
    };
  }
  if (record.isLate || status === 'Terlambat') return { content: 'T', styles: { fillColor: [255, 237, 213], textColor: [154, 52, 18] } };
  if (status === 'Hadir' || hasScan) return { content: 'H', styles: { fillColor: [220, 252, 231], textColor: [22, 101, 52] } };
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

export function monthlyPdfTable(data, year, month, search = '', { detailMode = 'time', sortBy = '', sortDir = 'asc' } = {}) {
  const days = Array.from({ length: new Date(Date.UTC(year, month, 0)).getUTCDate() }, (_, index) => index + 1);
  const query = search.trim().toLocaleLowerCase('id');
  const filtered = (data || []).filter(person => !query || `${person.nis || person.id || ''} ${person.name || ''} ${person.class_name || ''}`.toLocaleLowerCase('id').includes(query));
  const people = sortPdfPeople(filtered, sortBy, sortDir);
  const totals = monthlyAttendanceTotals(people, days);
  const head = ['No', 'Nama / ID', 'H', 'T', 'I', 'S', 'A', ...days.map(String)];
  const violationLevels = people.map(person => getViolationLevel(person.total_alpa, person.total_terlambat));
  const body = people.map((person, index) => [
    String(index + 1),
    `${person.name || '-'}\n${person.nis || person.id || ''}`,
    ...[person.total_hadir, person.total_terlambat, person.total_izin, person.total_sakit, person.total_alpa].map(value => String(value || 0)),
    ...days.map(day => monthlyPdfCell(person.days?.[day], { detailMode })),
  ]);
  for (const [label, field] of [['TOTAL HADIR', 'hadir'], ['TOTAL TELAT', 'terlambat'], ['TOTAL IZIN', 'izin'], ['TOTAL SAKIT', 'sakit'], ['TOTAL ALPA', 'alpa']]) {
    const rowTone = TOTAL_ROW_STYLES[field];
    body.push([
      { content: label, colSpan: 2, styles: { fontStyle: 'bold', halign: 'left', ...rowTone } },
      ...['hadir', 'terlambat', 'izin', 'sakit', 'alpa'].map(column => ({
        content: column === field ? String(days.reduce((sum, day) => sum + totals[field][day], 0)) : '',
        styles: { fontStyle: 'bold', ...rowTone },
      })),
      ...days.map(day => ({ content: String(totals[field][day]), styles: { fontStyle: 'bold', ...rowTone } })),
    ]);
  }
  return { head, body, count: people.length, days, violationLevels };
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

  const violationLevels = [];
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
      return monthlyPdfCell(rec, { detailMode });
    });
    violationLevels.push(getViolationLevel(person.total_alpa, person.total_terlambat));
    return [
      String(index + 1),
      `${person.name}\n${person.nis}`,
      String(person.total_hadir),
      String(person.total_terlambat),
      String(person.total_izin),
      String(person.total_sakit),
      String(person.total_alpa),
      ...cells,
    ];
  });

  for (const [label, field] of [['TOTAL HADIR', 'hadir'], ['TOTAL TELAT', 'terlambat'], ['TOTAL IZIN', 'izin'], ['TOTAL SAKIT', 'sakit'], ['TOTAL ALPA', 'alpa']]) {
    const rowTone = TOTAL_ROW_STYLES[field];
    body.push([
      { content: label, colSpan: 2, styles: { fontStyle: 'bold', halign: 'left', ...rowTone } },
      ...['hadir', 'terlambat', 'izin', 'sakit', 'alpa'].map(column => ({
        content: column === field ? String(dailyTotals[field].reduce((sum, n) => sum + n, 0)) : '',
        styles: { fontStyle: 'bold', ...rowTone },
      })),
      ...dailyTotals[field].map(val => ({ content: String(val), styles: { fontStyle: 'bold', ...rowTone } })),
    ]);
  }

  return {
    head: ['No', 'Nama / ID', 'H', 'T', 'I', 'S', 'A', ...dates.map(d => d.label)],
    body,
    count: people.length,
    days: dates.map(d => d.label),
    violationLevels,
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
    const response = await fetch('/api/hikvision/report/matrix', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ year, month, class_name: className, type }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || `Gagal memuat ${MONTHS[month - 1]} ${year}.`);
    fetchedMonths.push({
      year,
      month,
      ymKey: `${year}-${String(month).padStart(2, '0')}`,
      data: result.data || [],
    });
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
  const school = String(settings.kopSuratBaris3 || profile.nama_sekolah || profile.schoolName || profile.name || settings.schoolName || 'SEKOLAH').toUpperCase();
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(30, 41, 59);
    const warnPrefix = 'Sorotan Baris:';
    doc.text(warnPrefix, marginLeft + 2.0, yPos + 3.5);
    let curX = marginLeft + 2.0 + doc.getTextWidth(warnPrefix) + 2.8;

    doc.setFont('helvetica', 'normal');
    for (const [rgb, label] of VIOLATION_LEGEND_ITEMS) {
      const itemW = doc.getTextWidth(label) + 7.2;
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

  for (const [index, report] of reports.entries()) {
    const dayCount = Math.max(1, report.table.days.length);
    const noWidth = orientation === 'portrait' ? 5.6 : 6.4;
    const nameWidth = orientation === 'portrait' ? 28 : (usableWidth >= 300 ? 39 : 34);
    const statWidth = orientation === 'portrait' ? 5.2 : 6.0;
    const fixedWidth = noWidth + nameWidth + 5 * statWidth;
    const dayColWidth = Number(((usableWidth - fixedWidth) / dayCount).toFixed(3));

    const widths = {
      0: { cellWidth: noWidth },
      1: { cellWidth: nameWidth, halign: 'left' },
    };
    for (let column = 2; column <= 6; column++) widths[column] = { cellWidth: statWidth };
    for (let d = 0; d < dayCount; d++) widths[7 + d] = { cellWidth: dayColWidth };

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

  const filename = isDateRange
    ? `rekap-absensi-${type}-${startDate}-sampai-${endDate}.pdf`
    : `rekap-absensi-${type}-${startMonth}-sampai-${endMonth}.pdf`;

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
