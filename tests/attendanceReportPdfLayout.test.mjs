import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompactPdfFooters,
  computeCompactAttendancePdfLayout,
  drawCompactAttendanceHeader,
  drawCompactAttendanceLegend,
  drawCompactPageFooters,
} from '../src/utils/attendanceReportPdfLayout.mjs';

test('compact PDF layout keeps symmetric margins and fills exact usable width for A4 and F4', () => {
  for (const [pageWidth, pageHeight, hasClassColumn] of [
    [297, 210, false],
    [330, 215, false],
    [297, 210, true],
    [330, 215, true],
  ]) {
    const layout = computeCompactAttendancePdfLayout({
      pageWidth,
      pageHeight,
      dayCount: 31,
      hasClassColumn,
    });

    assert.equal(layout.margin.left, 8);
    assert.equal(layout.margin.right, 8);
    assert.equal(layout.usableWidth, pageWidth - 16);
    assert.equal(layout.labelColSpan, hasClassColumn ? 3 : 2);

    const totalColWidth = Object.values(layout.columnStyles).reduce(
      (sum, col) => sum + Number(col.cellWidth || 0),
      0
    );
    assert.ok(
      Math.abs(totalColWidth - layout.usableWidth) < 0.1,
      `Expected total column width ${totalColWidth} to match usableWidth ${layout.usableWidth}`
    );
    assert.ok(layout.dayColWidth >= 6.5, `Day column width ${layout.dayColWidth} should fit HH:MM cleanly`);
  }
});

test('compact PDF footers merge label columns with colSpan so long labels never wrap in ID column', () => {
  const days = [1, 2, 3];
  const dailyTotals = {
    hadir: { 1: 10, 2: 12, 3: 11 },
    terlambat: { 1: 1, 2: 0, 3: 2 },
    izin: { 1: 0, 2: 1, 3: 0 },
    sakit: { 1: 1, 2: 0, 3: 0 },
    alpa: { 1: 2, 2: 1, 3: 1 },
  };

  const staffFooters = buildCompactPdfFooters({
    totalHadir: 33,
    totalTerlambat: 3,
    dailyTotals,
    exportDays: days,
    labelColSpan: 2,
  });
  assert.equal(staffFooters.length, 5);
  assert.deepEqual(staffFooters[1][0], {
    content: 'TOTAL TERLAMBAT (TLT)',
    colSpan: 2,
    styles: { halign: 'left' },
  });
  assert.equal(staffFooters[0][1], '33');
  assert.equal(staffFooters[0][2], '3');
  assert.equal(staffFooters[0][3], '10');

  const studentFooters = buildCompactPdfFooters({
    totalHadir: 33,
    totalTerlambat: 3,
    dailyTotals,
    exportDays: days,
    labelColSpan: 3,
  });
  assert.equal(studentFooters[0][0].colSpan, 3);
});

test('compact PDF renders a 26-row 31-day attendance matrix cleanly on a single A4 landscape page', async () => {
  const [jspdfModule, tableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const JsPDF = jspdfModule.jsPDF || jspdfModule.default?.jsPDF || jspdfModule.default;
  const autoTable = tableModule.autoTable || tableModule.default;
  const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const layout = computeCompactAttendancePdfLayout({ pageWidth, pageHeight, dayCount: 31, hasClassColumn: false });

  const tableStartY = drawCompactAttendanceHeader(doc, {
    startY: 8,
    title: 'LAPORAN KINERJA & KEHADIRAN KARYAWAN',
    subtitle: 'Periode: Agustus 2026',
    marginX: layout.marginX,
    pageWidth,
  });

  const body = Array.from({ length: 26 }, (_, idx) => [
    `K${idx + 1}`,
    `KARYAWAN ${idx + 1}`,
    '22',
    '1',
    ...days.map(() => ({ content: '06:45\n17:00', styles: layout.timeCellStyles })),
  ]);

  const dailyTotals = {
    hadir: Object.fromEntries(days.map((d) => [d, 22])),
    terlambat: Object.fromEntries(days.map((d) => [d, 1])),
    izin: Object.fromEntries(days.map((d) => [d, 0])),
    sakit: Object.fromEntries(days.map((d) => [d, 0])),
    alpa: Object.fromEntries(days.map((d) => [d, 3])),
  };

  autoTable(doc, {
    startY: tableStartY,
    margin: layout.margin,
    tableWidth: layout.usableWidth,
    head: [['NIP / Kode', 'Nama Karyawan', 'H', 'T', ...days.map(String)]],
    body,
    foot: buildCompactPdfFooters({ totalHadir: 572, totalTerlambat: 26, dailyTotals, exportDays: days, labelColSpan: 2 }),
    showFoot: 'lastPage',
    theme: 'grid',
    styles: layout.styles,
    headStyles: layout.headStyles,
    footStyles: layout.footStyles,
    columnStyles: layout.columnStyles,
  });

  drawCompactAttendanceLegend(doc, {
    startY: doc.lastAutoTable?.finalY || 120,
    marginX: layout.marginX,
    pageHeight,
  });
  drawCompactPageFooters(doc, { marginX: layout.marginX, pageWidth, pageHeight });

  assert.equal(doc.getNumberOfPages(), 1);
});
