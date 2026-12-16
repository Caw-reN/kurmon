import { printLetterhead, printPageStyle, waitForPrintImages } from './letterhead.js';
import { getHolidayInfoForDate } from './adminHelpers.js';
import { useDataStore } from '../store/useDataStore.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function monthsInRange(startDate, endDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) return [];
  const months = [];
  const cursor = new Date(`${startDate.slice(0, 7)}-01T00:00:00Z`);
  const last = endDate.slice(0, 7);
  while (cursor.toISOString().slice(0, 7) <= last && months.length < 12) {
    months.push({ year: cursor.getUTCFullYear(), month: cursor.getUTCMonth() + 1 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

export function summarizeAttendanceReports(reports, startDate, endDate, academicCalendar = [], calendarCategories = []) {
  const people = new Map();
  for (const report of reports) {
    for (const person of report.data || []) {
      const key = String(person.nis || person.id || person.name || '').trim();
      if (!key) continue;
      const summary = people.get(key) || {
        id: key, name: person.name || key, className: person.class_name || '', hadir: 0,
        terlambat: 0, izin: 0, sakit: 0, alpa: 0, pkl: 0, details: []
      };
      for (const [day, record] of Object.entries(person.days || {})) {
        const dateStr = `${report.year}-${String(report.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (dateStr < startDate || dateStr > endDate || !record) continue;
        const hasScan = (Array.isArray(record.taps) && record.taps.length > 0) ||
          /^\d{1,2}:\d{2}/.test(String(record.in || '')) || /^\d{1,2}:\d{2}/.test(String(record.out || ''));
        const weekday = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
        const scheduledHoliday = weekday === 0 || weekday === 6 ||
          Boolean(getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, summary.className));
        if ((record.isHoliday || record.status === 'Libur' || scheduledHoliday) && !hasScan) continue;
        if (record.isMutasi || record.status === 'Mutasi') continue;
        const status = String(record.status || '').trim();
        const stLow = status.toLowerCase();
        if (status || hasScan) summary.details.push({ date: dateStr, status: status || 'Hadir', in: record.in || '', out: record.out || '', note: record.note || '' });
        if (stLow === 'sakit') summary.sakit++;
        else if (['izin', 'dispensasi', 'dinas luar', 'cuti'].includes(stLow)) summary.izin++;
        else if (stLow === 'alpa') summary.alpa++;
        else if (stLow.startsWith('pkl') || stLow === 'prapkl' || stLow === 'pra-pkl') {
          summary.pkl++;
          summary.hadir++;
        } else if (stLow === 'hadir' || stLow === 'terlambat' || hasScan) {
          summary.hadir++;
          if (record.isLate || stLow === 'terlambat') summary.terlambat++;
        } else if (record.isManual && status) {
          summary.izin++;
        }
      }
      people.set(key, summary);
    }
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export async function printAttendanceQuickSummary({ type, authToken, className = 'all', search = '', startDate, endDate, academicCalendar, calendarCategories, format = 'summary', paperSize = 'A4' }) {
  if (!['summary', 'detail'].includes(format)) throw new Error('Jenis rekap tidak valid.');
  if (!['A4', 'F4'].includes(paperSize)) throw new Error('Ukuran kertas tidak valid.');
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  const spanDays = (end - start) / 86400000 + 1;
  if (!Number.isFinite(spanDays) || spanDays < 1 || spanDays > 184) throw new Error('Pilih rentang tanggal antara 1 hari dan 6 bulan.');
  const months = monthsInRange(startDate, endDate);
  if (!months.length) throw new Error('Rentang tanggal tidak valid.');
  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('Izinkan pop-up browser untuk mencetak laporan.');
  try {
    printWindow.document.write('<p style="font:14px Arial;padding:24px">Menyiapkan rekap kehadiran...</p>');
    const reports = [];
    for (const { year, month } of months) {
      const response = await fetch('/api/hikvision/report/matrix', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
        body: JSON.stringify({ year, month, class_name: className, type, force: true })
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || `Gagal memuat rekap ${month}/${year}.`);
      reports.push({ year, month, data: payload.data || [] });
    }
    const query = search.trim().toLocaleLowerCase('id');
    const rows = summarizeAttendanceReports(reports, startDate, endDate, academicCalendar, calendarCategories)
      .filter(person => !query || `${person.id} ${person.name} ${person.className}`.toLocaleLowerCase('id').includes(query));
    if (!rows.length) throw new Error('Tidak ada data untuk periode dan filter ini.');
    const store = useDataStore.getState();
    const settings = { ...(store.appSettings || {}), schoolProfile: store.schoolProfile || store.appSettings?.schoolProfile };
    const label = type === 'siswa' ? 'SISWA' : type === 'guru' ? 'GURU' : 'KARYAWAN';
    const dateLabel = date => new Date(`${date}T12:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const totals = rows.reduce((sum, row) => {
      for (const field of ['hadir', 'terlambat', 'izin', 'sakit', 'alpa', 'pkl']) sum[field] += row[field];
      return sum;
    }, { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0, pkl: 0 });
    const percent = row => {
      const assessed = row.hadir + row.izin + row.sakit + row.alpa;
      return assessed ? `${Math.round(row.hadir / assessed * 100)}%` : '-';
    };
    const detail = format === 'detail';
    const detailRows = detail ? rows.flatMap(person => person.details.sort((a, b) => a.date.localeCompare(b.date)).map(entry => ({ ...entry, person }))) : [];
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Rekap Kehadiran ${label}</title><style>
      ${printPageStyle(settings, detail ? 'landscape' : 'portrait', paperSize)}
      body{font-family:Arial,sans-serif;color:#0f172a;background:#fff;font-size:10px;margin:12mm}
      h1{text-align:center;font-size:14px;margin:0 0 3mm;break-after:avoid}
      .meta{display:flex;justify-content:space-between;gap:6mm;margin-bottom:5mm;font-size:10px;break-after:avoid}
      table{width:100%;border-collapse:collapse;table-layout:fixed}
      th,td{border:1px solid #94a3b8;padding:2mm 1mm;overflow-wrap:anywhere}
      th{background:#e2e8f0;text-align:center}td.num{text-align:center}td.name{text-align:left}
      thead{display:table-header-group}tfoot{display:table-row-group}tr{break-inside:avoid}
      .note{margin-top:4mm;color:#475569;font-size:9px}
      .signatures{display:flex;justify-content:space-between;gap:12mm;margin-top:10mm;break-inside:avoid}
      .signature{text-align:center;width:50%;font-size:10px}.signature .space{height:18mm}
    </style></head><body>
      ${printLetterhead(settings, detail ? 'landscape' : 'portrait')}
      <h1>REKAP KEHADIRAN ${label} ${detail ? 'DETAIL' : 'RINGKAS'}</h1>
      <div class="meta"><span>Periode: ${dateLabel(startDate)} – ${dateLabel(endDate)}</span><span>${type === 'siswa' ? `Kelas: ${escapeHtml(className === 'all' ? 'Semua Kelas' : className)}` : `${rows.length} orang`}</span></div>
      ${detail ? `<table><thead><tr><th style="width:8mm">No</th><th style="width:22mm">${type === 'siswa' ? 'NIS' : 'ID'}</th><th>Nama</th>${type === 'siswa' ? '<th style="width:24mm">Kelas</th>' : ''}<th style="width:25mm">Tanggal</th><th style="width:21mm">Status</th><th style="width:17mm">Masuk</th><th style="width:17mm">Pulang</th><th>Keterangan</th></tr></thead><tbody>${detailRows.map((row, index) => `<tr><td class="num">${index + 1}</td><td>${escapeHtml(row.person.id)}</td><td>${escapeHtml(row.person.name)}</td>${type === 'siswa' ? `<td>${escapeHtml(row.person.className)}</td>` : ''}<td class="num">${escapeHtml(dateLabel(row.date))}</td><td class="num">${escapeHtml(row.status)}</td><td class="num">${escapeHtml(row.in || '-')}</td><td class="num">${escapeHtml(row.out || '-')}</td><td>${escapeHtml(row.note)}</td></tr>`).join('')}</tbody></table>` : `<table><thead><tr><th style="width:7mm">No</th><th style="width:21mm">${type === 'siswa' ? 'NIS' : 'ID'}</th><th>Nama</th>${type === 'siswa' ? '<th style="width:22mm">Kelas</th>' : ''}<th style="width:9mm">H</th><th style="width:9mm">T</th><th style="width:9mm">I</th><th style="width:9mm">S</th><th style="width:9mm">A</th><th style="width:10mm">%</th></tr></thead><tbody>
      ${rows.map((row, index) => `<tr><td class="num">${index + 1}</td><td>${escapeHtml(row.id)}</td><td class="name">${escapeHtml(row.name)}</td>${type === 'siswa' ? `<td>${escapeHtml(row.className)}</td>` : ''}<td class="num">${row.hadir}</td><td class="num">${row.terlambat}</td><td class="num">${row.izin}</td><td class="num">${row.sakit}</td><td class="num">${row.alpa}</td><td class="num">${percent(row)}</td></tr>`).join('')}
      </tbody><tfoot><tr><th colspan="${type === 'siswa' ? 4 : 3}">Jumlah</th><th>${totals.hadir}</th><th>${totals.terlambat}</th><th>${totals.izin}</th><th>${totals.sakit}</th><th>${totals.alpa}</th><th>${percent(totals)}</th></tr></tfoot></table>`}
      <div class="note">${detail ? 'Jam masuk dan pulang ditampilkan jika tercatat. Tanda - berarti belum ada jam. Libur tanpa scan tidak ditampilkan.' : 'H = hadir (termasuk PKL), T = terlambat (bagian dari H), I = izin, S = sakit, A = alpa. Libur tanpa scan tidak dihitung.'}</div>
      <div class="signatures"><div class="signature">Mengetahui,<br>${type === 'siswa' ? 'Wali Kelas' : 'Kepala Sekolah'}<div class="space"></div>( ________________________ )</div><div class="signature">Dicetak oleh,<br>Pengelola Absensi<div class="space"></div>( ________________________ )</div></div>
      </body></html>`);
    printWindow.document.close();
    await waitForPrintImages(printWindow.document);
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    printWindow.close();
    throw error;
  }
}
