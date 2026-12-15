import { monthlyAttendanceTotals } from './monthlyAttendanceCell.js';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const time = value => /^\d{1,2}:\d{2}/.test(String(value || '')) ? String(value).slice(0, 5) : '';
const asLogoData = async source => {
  if (typeof source !== 'string') return null;
  if (/^data:image\/(png|jpeg|webp);base64,/i.test(source)) return source;
  try {
    const response = await fetch(source);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!/^image\/(png|jpeg|webp)$/i.test(blob.type)) return null;
    return await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch { return null; }
};

export function selectedMonths(startMonth, endMonth) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth)) throw new Error('Pilih bulan awal dan akhir yang valid.');
  const start = Number(startMonth.slice(0, 4)) * 12 + Number(startMonth.slice(5)) - 1;
  const end = Number(endMonth.slice(0, 4)) * 12 + Number(endMonth.slice(5)) - 1;
  if (end < start || end - start >= 6) throw new Error('Pilih 1 sampai 6 bulan berurutan.');
  return Array.from({ length: end - start + 1 }, (_, index) => {
    const value = start + index;
    return { year: Math.floor(value / 12), month: value % 12 + 1 };
  });
}

export function monthlyPdfCell(record) {
  if (!record) return { content: '-' };
  const status = String(record.status || '');
  const incoming = time(record.in);
  const outgoing = time(record.out);
  const hasScan = Boolean(incoming || outgoing || (Array.isArray(record.taps) && record.taps.length));
  if ((record.isHoliday || status === 'Libur') && !hasScan) return { content: 'LIBUR', styles: { fillColor: [243, 232, 255], textColor: [107, 33, 168] } };
  if (status === 'Sakit') return { content: 'S', styles: { fillColor: [254, 249, 195] } };
  if (['Izin', 'Dinas Luar', 'Dispensasi', 'Cuti'].includes(status)) return { content: 'I', styles: { fillColor: [219, 234, 254] } };
  if (['Alpa', 'Alpa (Tanpa Keterangan)', 'Belum Scan'].includes(status)) return { content: 'A', styles: { fillColor: [254, 226, 226], textColor: [153, 27, 27] } };
  if (status.startsWith('PKL') || ['PraPKL', 'Pra-PKL', 'Pra PKL'].includes(status)) return { content: 'PKL', styles: { fillColor: [223, 244, 255] } };
  if (incoming || outgoing) return { content: `${incoming || '-'}\n${outgoing || '-'}`, styles: { fillColor: record.isLate || status === 'Terlambat' ? [255, 237, 213] : [220, 252, 231] } };
  if (record.isLate || status === 'Terlambat') return { content: 'T', styles: { fillColor: [255, 237, 213] } };
  if (status === 'Hadir' || hasScan) return { content: 'H', styles: { fillColor: [220, 252, 231] } };
  return { content: '-' };
}

export function monthlyPdfTable(data, year, month, search = '') {
  const days = Array.from({ length: new Date(Date.UTC(year, month, 0)).getUTCDate() }, (_, index) => index + 1);
  const query = search.trim().toLocaleLowerCase('id');
  const people = (data || []).filter(person => !query || `${person.nis || person.id || ''} ${person.name || ''} ${person.class_name || ''}`.toLocaleLowerCase('id').includes(query));
  const totals = monthlyAttendanceTotals(people, days);
  const head = ['No', 'Nama', 'H', 'T', 'I', 'S', 'A', ...days.map(String)];
  const body = people.map((person, index) => [String(index + 1), `${person.name || '-'}\n${person.nis || person.id || ''}`, ...[
    person.total_hadir, person.total_terlambat, person.total_izin, person.total_sakit, person.total_alpa
  ].map(value => String(value || 0)), ...days.map(day => monthlyPdfCell(person.days?.[day]))]);
  for (const [label, field] of [['TOTAL HADIR', 'hadir'], ['TOTAL TELAT', 'terlambat'], ['TOTAL IZIN', 'izin'], ['TOTAL SAKIT', 'sakit'], ['TOTAL ALPA', 'alpa']]) {
    body.push([{ content: label, colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249] } }, ...['hadir', 'terlambat', 'izin', 'sakit', 'alpa'].map(column => column === field ? String(days.reduce((sum, day) => sum + totals[field][day], 0)) : ''), ...days.map(day => String(totals[field][day]))]);
  }
  return { head, body, count: people.length, days };
}

export async function downloadMonthlyAttendancePdf({ type, authToken, className = 'all', search = '', startMonth, endMonth, paperSize = 'F4', settings = {}, save = true }) {
  if (!['A4', 'F4'].includes(paperSize)) throw new Error('Ukuran kertas tidak valid.');
  const months = selectedMonths(startMonth, endMonth);
  const reports = [];
  for (const { year, month } of months) {
    const response = await fetch('/api/hikvision/report/matrix', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ year, month, class_name: className, type }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || `Gagal memuat ${MONTHS[month - 1]} ${year}.`);
    reports.push({ year, month, table: monthlyPdfTable(result.data, year, month, search) });
  }
  if (reports.every(report => report.table.count === 0)) throw new Error('Tidak ada data untuk periode dan filter ini.');
  const [jspdfModule, tableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const JsPDF = jspdfModule.jsPDF || jspdfModule.default?.jsPDF || jspdfModule.default;
  const autoTable = tableModule.autoTable || tableModule.default;
  const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: paperSize === 'F4' ? [330, 215] : 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const profile = settings.schoolProfile || {};
  const school = settings.kopSuratBaris3 || profile.nama_sekolah || profile.schoolName || profile.name || settings.schoolName || 'SEKOLAH';
  const headerLines = [settings.kopSuratBaris1, settings.kopSuratBaris2, school, settings.kopSuratAlamat || profile.alamat || profile.address, settings.kopSuratKontak || [profile.telepon, profile.website, profile.email].filter(Boolean).join(' | ')].filter(Boolean).map(String);
  const title = type === 'siswa' ? 'LAPORAN KEHADIRAN SISWA' : type === 'guru' ? 'LAPORAN KINERJA & KEHADIRAN GURU' : 'LAPORAN KINERJA & KEHADIRAN KARYAWAN';
  const logoData = await asLogoData(settings.kopSuratLogo || profile.logo_url || settings.logoUrl) || await asLogoData('/logo-kg2.png');
  const headerHeight = Math.min(23, Math.max(13, headerLines.length * 3.2 + 2));
  const tableTop = headerHeight + 18;
  for (const [index, report] of reports.entries()) {
    if (index) doc.addPage();
    const caption = `${MONTHS[report.month - 1]} ${report.year}`;
    const drawHeader = () => {
      if (logoData) { try { doc.addImage(logoData, undefined, 9, 8, 17, 17); } catch { /* Text letterhead remains available. */ } }
      let y = 8;
      const centerX = pageWidth / 2;
      for (const [lineIndex, line] of headerLines.entries()) {
        doc.setFont('helvetica', lineIndex < 3 ? 'bold' : 'normal');
        doc.setFontSize(lineIndex === 2 ? 10 : lineIndex < 2 ? 8 : 7);
        const clipped = doc.splitTextToSize(line, pageWidth - 65)[0] || '';
        doc.text(clipped, centerX, y, { align: 'center' });
        y += lineIndex === 2 ? 4 : 3.2;
      }
      const ruleY = Math.max(y + 1, headerHeight + 5);
      doc.setDrawColor(20, 30, 45);
      doc.setLineWidth(0.5);
      doc.line(8, ruleY, pageWidth - 8, ruleY);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
      doc.text(title, pageWidth / 2, ruleY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
      doc.text(`Periode: ${caption}${type === 'siswa' && className !== 'all' ? ` | Kelas: ${className}` : ''}`, 8, ruleY + 9);
      doc.text(`Halaman ${doc.internal.getCurrentPageInfo().pageNumber}`, pageWidth - 8, pageHeight - 5, { align: 'right' });
      doc.text('H hadir  |  T terlambat  |  I izin  |  S sakit  |  A alpa  |  - tidak ada jam', 8, pageHeight - 5);
    };
    const widths = { 0: { cellWidth: 7 }, 1: { cellWidth: 42 } };
    for (let column = 2; column <= 6; column++) widths[column] = { cellWidth: 7 };
    autoTable(doc, {
      head: [report.table.head], body: report.table.body,
      startY: tableTop + 7, margin: { top: tableTop + 7, bottom: 10, left: 8, right: 8 },
      tableWidth: 'auto', columnStyles: widths, theme: 'grid',
      styles: { font: 'helvetica', fontSize: 5.4, cellPadding: 0.7, halign: 'center', valign: 'middle', lineWidth: 0.1, lineColor: [190, 200, 215], overflow: 'linebreak' },
      headStyles: { fillColor: [235, 240, 247], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 5.5 },
      didDrawPage: drawHeader,
    });
  }
  if (save) doc.save(`rekap-absensi-${type}-${startMonth}-sampai-${endMonth}.pdf`);
  return doc;
}
