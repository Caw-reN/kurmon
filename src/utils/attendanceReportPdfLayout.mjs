/**
 * Helper tata letak PDF matriks absensi yang padat, rapi, dan bermargin simetris
 * untuk Laporan Kehadiran Karyawan, Guru, dan Siswa (A4 & F4 Landscape).
 */

export function computeCompactAttendancePdfLayout({
  pageWidth = 297,
  pageHeight = 210,
  dayCount = 31,
  hasClassColumn = false,
  marginX = 8,
  marginTop = 8,
  marginBottom = 9,
} = {}) {
  const safeDays = Math.max(1, Number(dayCount) || 31);
  const usableWidth = Math.max(120, pageWidth - marginX * 2);
  const isWidePaper = pageWidth >= 315; // F4 landscape (330mm) vs A4 landscape (297mm)

  const idWidth = hasClassColumn ? (isWidePaper ? 16 : 14.5) : (isWidePaper ? 17 : 15.5);
  const nameWidth = hasClassColumn ? (isWidePaper ? 38 : 32) : (isWidePaper ? 42 : 35);
  const classWidth = hasClassColumn ? (isWidePaper ? 13 : 11.5) : 0;
  const statWidth = isWidePaper ? 7 : 6.2;

  const fixedWidth = idWidth + nameWidth + classWidth + statWidth * 2;
  const dayColWidth = Number(((usableWidth - fixedWidth) / safeDays).toFixed(3));
  const labelColSpan = hasClassColumn ? 3 : 2;
  const dayStartCol = hasClassColumn ? 5 : 4;

  const columnStyles = hasClassColumn
    ? {
        0: { halign: 'left', cellWidth: idWidth },
        1: { halign: 'left', cellWidth: nameWidth },
        2: { halign: 'center', cellWidth: classWidth },
        3: { halign: 'center', cellWidth: statWidth },
        4: { halign: 'center', cellWidth: statWidth },
      }
    : {
        0: { halign: 'left', cellWidth: idWidth },
        1: { halign: 'left', cellWidth: nameWidth },
        2: { halign: 'center', cellWidth: statWidth },
        3: { halign: 'center', cellWidth: statWidth },
      };

  for (let i = 0; i < safeDays; i++) {
    columnStyles[dayStartCol + i] = { halign: 'center', cellWidth: dayColWidth };
  }

  return {
    margin: { top: marginTop, right: marginX, bottom: marginBottom, left: marginX },
    marginX,
    marginTop,
    marginBottom,
    pageWidth,
    pageHeight,
    usableWidth,
    fixedWidth,
    dayColWidth,
    labelColSpan,
    dayStartCol,
    columnStyles,
    styles: {
      font: 'helvetica',
      fontSize: 5.5,
      cellPadding: { top: 0.55, right: 0.45, bottom: 0.55, left: 0.45 },
      minCellHeight: 4.4,
      halign: 'center',
      valign: 'middle',
      lineColor: [190, 200, 215],
      lineWidth: 0.12,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [235, 240, 247],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 5.6,
      cellPadding: { top: 0.85, right: 0.45, bottom: 0.85, left: 0.45 },
      minCellHeight: 5.2,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 5.2,
      cellPadding: { top: 0.65, right: 0.45, bottom: 0.65, left: 0.45 },
      minCellHeight: 4.5,
    },
    timeCellStyles: {
      fontSize: 4.5,
      cellPadding: { top: 0.35, right: 0.2, bottom: 0.35, left: 0.2 },
    },
  };
}

export function buildCompactPdfFooters({ totalHadir, totalTerlambat, dailyTotals, exportDays, labelColSpan = 2 }) {
  const days = Array.isArray(exportDays) ? exportDays : [];
  const row = (label, colH, colT, bucket) => [
    { content: label, colSpan: labelColSpan, styles: { halign: 'left' } },
    colH,
    colT,
    ...days.map((day) => String(dailyTotals?.[bucket]?.[day] || 0)),
  ];

  return [
    row('TOTAL HADIR (HDR)', String(totalHadir ?? 0), String(totalTerlambat ?? 0), 'hadir'),
    row('TOTAL TERLAMBAT (TLT)', '-', '-', 'terlambat'),
    row('TOTAL IZIN (IZN)', '-', '-', 'izin'),
    row('TOTAL SAKIT (SKT)', '-', '-', 'sakit'),
    row('TOTAL ALPA (ALP)', '-', '-', 'alpa'),
  ];
}

export function drawCompactAttendanceHeader(doc, {
  title,
  subtitle,
  schoolName = 'SEKOLAH',
  paperLabel = 'A4 Landscape',
  includePkl = false,
  marginX = 8,
  pageWidth,
}) {
  const usableWidth = pageWidth - marginX * 2;
  const school = String(schoolName || 'SEKOLAH').toUpperCase();

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`${school}  •  REKAP PRESENSI BIOMETRIK`, marginX, 9.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, marginX, 14.2);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, marginX, 18.2);

  const printedAt = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const metaText = `${paperLabel}  •  Dicetak ${printedAt}`;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.4);
  const pillW = doc.getTextWidth(metaText) + 5;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.roundedRect(pageWidth - marginX - pillW, 7.2, pillW, 4.8, 1.2, 1.2, 'FD');
  doc.setTextColor(51, 65, 85);
  doc.text(metaText, pageWidth - marginX - 2.5, 10.4, { align: 'right' });

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Format sel tanggal: Baris atas = Jam Masuk (datang)  •  Baris bawah = Jam Pulang  •  (-) = Belum tercatat',
    pageWidth - marginX,
    18.2,
    { align: 'right' }
  );

  // Strip legenda warna status presensi di bawah header
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.roundedRect(marginX, 20.5, usableWidth, 6.2, 1.2, 1.2, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(30, 41, 59);
  const prefixLabel = 'Keterangan Warna:';
  doc.text(prefixLabel, marginX + 2.5, 24.4);
  let curX = marginX + 2.5 + doc.getTextWidth(prefixLabel) + 3.5;

  const items = [
    [[220, 252, 231], 'Hadir / Tepat Waktu (H)'],
    [[255, 237, 213], 'Terlambat (T)'],
    [[219, 234, 254], 'Izin / Dinas (I)'],
    [[254, 249, 195], 'Sakit (S)'],
    [[254, 226, 226], 'Alpa (A)'],
    [[220, 38, 38], 'Tanggal Merah / Libur'],
    [[234, 218, 203], 'Tanpa Scan Masuk'],
  ];
  if (includePkl) items.push([[223, 244, 255], 'PKL']);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.1);
  for (const [rgb, label] of items) {
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.setDrawColor(180, 192, 208);
    doc.setLineWidth(0.15);
    doc.roundedRect(curX, 22.3, 2.6, 2.6, 0.5, 0.5, 'FD');
    doc.setTextColor(51, 65, 85);
    doc.text(label, curX + 3.5, 24.4);
    curX += doc.getTextWidth(label) + 7.2;
  }

  return 29;
}

export function drawCompactAttendanceLegend(doc, { startY, marginX = 8, pageWidth, pageHeight }) {
  let finalY = (Number(startY) || 120) + 4;
  if (finalY + 9 > pageHeight - 7.5) {
    doc.addPage();
    finalY = 12;
  }

  const usableWidth = (pageWidth || doc.internal.pageSize.getWidth()) - marginX * 2;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.roundedRect(marginX, finalY, usableWidth, 6.4, 1.2, 1.2, 'FD');

  doc.setFontSize(6.2);
  doc.setFont('Helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  const labelText = 'Sorotan Peringatan Baris:';
  doc.text(labelText, marginX + 2.5, finalY + 4.1);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.2);
  let curX = marginX + 2.5 + doc.getTextWidth(labelText) + 3.5;
  const warningItems = [
    [[254, 240, 138], 'Kuning: Peringatan (>= 3x)'],
    [[253, 186, 116], 'Oranye: Pelanggaran Sedang (>= 5x)'],
    [[248, 113, 113], 'Merah: Pelanggaran Berat (>= 7x)'],
    [[136, 19, 55], 'Merah Gelap: SP (>= 10x)'],
  ];
  warningItems.forEach(([rgb, label]) => {
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.setDrawColor(180, 192, 208);
    doc.setLineWidth(0.15);
    doc.roundedRect(curX, finalY + 1.9, 2.7, 2.7, 0.5, 0.5, 'FD');
    doc.setTextColor(51, 65, 85);
    doc.text(label, curX + 3.6, finalY + 4.1);
    curX += doc.getTextWidth(label) + 9;
  });
}

export function drawCompactPageFooters(doc, { marginX = 8, pageWidth, pageHeight }) {
  const totalPages = typeof doc.getNumberOfPages === 'function' ? doc.getNumberOfPages() : 1;
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 7.5, pageWidth - marginX, pageHeight - 7.5);
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Panduan: Jam atas = Masuk (datang) | Jam bawah = Pulang | H = Hadir | T = Terlambat | I = Izin | S = Sakit | A = Alpa | LIBUR = Tidak dihitung',
      marginX,
      pageHeight - 4.2
    );
    doc.text(`Halaman ${p} / ${totalPages}`, pageWidth - marginX, pageHeight - 4.2, { align: 'right' });
  }
}
