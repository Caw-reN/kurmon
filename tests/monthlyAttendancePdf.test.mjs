import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectedMonths,
  selectedDateRange,
  normalizePdfMargins,
  monthlyPdfCell,
  monthlyPdfTable,
  dateRangePdfTable,
  buildAttendanceAnalytics,
  buildPeriodRecapTable,
  monthlyPageChunks,
  downloadMonthlyAttendancePdf,
} from '../src/utils/monthlyAttendancePdf.mjs';

test('PDF month selection supports consecutive months across years and caps at six', () => {
  assert.deepEqual(selectedMonths('2026-11', '2027-01'), [
    { year: 2026, month: 11 }, { year: 2026, month: 12 }, { year: 2027, month: 1 },
  ]);
  assert.throws(() => selectedMonths('2026-01', '2026-07'), /1 sampai 6/);
  assert.throws(() => selectedMonths('2026-12', '2026-11'), /1 sampai 6/);
});

test('PDF matrix prints hours, holidays and accurate daily totals', () => {
  assert.equal(monthlyPdfCell({ status: 'Hadir', in: '06:45', out: '14:00' }).content, '06:45\n14:00');
  const holidayCell = monthlyPdfCell({ status: 'Libur', isHoliday: true, in: 'Libur' });
  const weekendCell = monthlyPdfCell(undefined, { isWeekend: true });
  const alpaCell = monthlyPdfCell({ status: 'Alpa' });
  assert.equal(holidayCell.content, 'LIBUR');
  assert.deepEqual(holidayCell.styles.fillColor, [220, 38, 38]);
  assert.deepEqual(holidayCell.styles.textColor, [255, 255, 255]);
  assert.deepEqual(weekendCell.styles.fillColor, [220, 38, 38]);
  assert.notDeepEqual(holidayCell.styles.fillColor, alpaCell.styles.fillColor);
  const table = monthlyPdfTable([{ name: 'Guru A', total_hadir: 1, days: { 1: { status: 'Hadir', in: '06:45' }, 2: { status: 'Libur', isHoliday: true } } }], 2026, 12);
  assert.equal(table.head.length, 39);
  assert.equal(table.head[7], '%H');
  assert.equal(table.body[0][7].content, '100%');
  assert.equal(table.body[0][8].content, '06:45\n-');
  assert.equal(table.body[1][7].content, '1');
  assert.equal(table.body[1][8].content, '0');
});

test('page planning keeps monthly totals with people on the final page', () => {
  assert.deepEqual(monthlyPageChunks(52), [18, 17, 17]);
  assert.deepEqual(monthlyPageChunks(55), [19, 18, 18]);
  assert.deepEqual(monthlyPageChunks(0), []);
});

test('several months are fetched in sequence and saved as one PDF', async () => {
  const priorFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (_url, options) => {
    const { year, month } = JSON.parse(options.body);
    requests.push(`${year}-${month}`);
    return { ok: true, json: async () => ({ ok: true, data: [{ name: 'Guru A', nis: '1', total_hadir: 1, days: { 1: { status: 'Hadir', in: '06:45' } } }] }) };
  };
  try {
    const doc = await downloadMonthlyAttendancePdf({ type: 'guru', authToken: 'test', startMonth: '2026-11', endMonth: '2027-01', settings: { kopSuratBaris3: 'Sekolah' }, includePeriodRecap: false, includeSummary: false, save: false });
    assert.deepEqual(requests, ['2026-11', '2026-12', '2027-1']);
    assert.equal(doc.internal.getNumberOfPages(), 1);
    assert.ok(doc.output('arraybuffer').byteLength > 1000);
  } finally {
    globalThis.fetch = priorFetch;
  }
});

test('large monthly matrix continues on another F4 page without changing paper size', async () => {
  const priorFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, data: Array.from({ length: 55 }, (_, index) => ({
    name: `Guru ${index + 1}`, nis: String(index + 1), total_hadir: 22,
    days: Object.fromEntries(Array.from({ length: 22 }, (_, day) => [day + 1, { status: 'Hadir', in: '06:45', out: '14:00' }])),
  })) }) });
  try {
    const doc = await downloadMonthlyAttendancePdf({ type: 'guru', authToken: 'test', startMonth: '2026-12', endMonth: '2026-12', includePeriodRecap: false, includeSummary: false, save: false });
    assert.equal(doc.internal.getNumberOfPages(), 2);
    for (let page = 1; page <= doc.internal.getNumberOfPages(); page++) {
      doc.setPage(page);
      assert.equal(doc.internal.pageSize.getWidth(), 330);
      assert.ok(Math.abs(doc.internal.pageSize.getHeight() - 215) < 0.01);
    }
  } finally {
    globalThis.fetch = priorFetch;
  }
});

test('selectedDateRange supports cross-month ranges and rejects invalid dates', () => {
  const cross = selectedDateRange('2026-11-28', '2026-12-03');
  assert.equal(cross.isCrossMonth, true);
  assert.equal(cross.singleTable, true);
  assert.equal(cross.dates.length, 6);
  assert.deepEqual(cross.months, [{ year: 2026, month: 11 }, { year: 2026, month: 12 }]);
  assert.equal(cross.dates[0].label, '28/11');
  assert.equal(cross.dates[5].label, '3/12');

  const longRange = selectedDateRange('2026-10-01', '2026-11-15');
  assert.equal(longRange.singleTable, false);
  assert.throws(() => selectedDateRange('2026-12-10', '2026-12-01'), /setelah tanggal awal/);
  assert.throws(() => selectedDateRange('2026-02-30', '2026-03-01'), /tidak valid/);
});

test('normalizePdfMargins clamps values safely between 4mm and 30mm', () => {
  assert.deepEqual(normalizePdfMargins({ top: 2, right: 50, bottom: 10, left: 'abc' }), {
    top: 4,
    right: 30,
    bottom: 10,
    left: 6,
  });
});

test('dateRangePdfTable merges cross-month data and supports compact code mode', async () => {
  const priorFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    const { month } = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        ok: true,
        data: [
          {
            name: 'Karyawan A',
            nis: 'K1',
            days: month === 11
              ? { 30: { status: 'Hadir', in: '06:45', out: '16:00' } }
              : { 1: { status: 'Terlambat', isLate: true, in: '07:20', out: '16:00' }, 2: { status: 'Alpa' } },
          },
        ],
      }),
    };
  };

  try {
    const range = selectedDateRange('2026-11-30', '2026-12-02');
    const table = dateRangePdfTable(
      [
        { ymKey: '2026-11', data: [{ name: 'Karyawan A', nis: 'K1', days: { 30: { status: 'Hadir', in: '06:45', out: '16:00' } } }] },
        { ymKey: '2026-12', data: [{ name: 'Karyawan A', nis: 'K1', days: { 1: { status: 'Terlambat', isLate: true, in: '07:20', out: '16:00' }, 2: { status: 'Alpa' } } }] },
      ],
      range.dates,
      '',
      { detailMode: 'code' }
    );
    assert.equal(table.body[0][2], '2'); // H (Hadir + Terlambat)
    assert.equal(table.body[0][3], '1'); // T
    assert.equal(table.body[0][6], '1'); // A
    assert.equal(table.body[0][7].content, '66.7%'); // %H = 2 / 3
    assert.equal(table.body[0][8].content, 'H');
    assert.equal(table.body[0][9].content, 'T');
    assert.equal(table.body[0][10].content, 'A');

    const doc = await downloadMonthlyAttendancePdf({
      type: 'karyawan',
      authToken: 'test',
      periodMode: 'date_range',
      startDate: '2026-11-30',
      endDate: '2026-12-02',
      paperSize: 'Legal',
      orientation: 'portrait',
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
      detailMode: 'code',
      showLegend: true,
      highlightViolations: true,
      includeSummary: true,
      save: false,
    });
    assert.ok(doc.internal.getNumberOfPages() >= 1);
    assert.ok(Math.abs(doc.internal.pageSize.getWidth() - 215.9) < 0.2);
    assert.ok(Math.abs(doc.internal.pageSize.getHeight() - 355.6) < 0.2);
  } finally {
    globalThis.fetch = priorFetch;
  }
});

test('PDF tables respect sortBy=code (natural numeric) and sortDir instead of alphabetical order', () => {
  const sample = [
    { name: 'Ahmad', nis: '10', total_hadir: 20, days: {} },
    { name: 'Zainal', nis: '2', total_hadir: 18, days: {} },
    { name: 'Budi', nis: '1', total_hadir: 22, days: {} },
  ];

  const byCodeAsc = monthlyPdfTable(sample, 2026, 12, '', { sortBy: 'code', sortDir: 'asc' });
  assert.deepEqual(
    [byCodeAsc.body[0][1], byCodeAsc.body[1][1], byCodeAsc.body[2][1]],
    ['Budi\n1', 'Zainal\n2', 'Ahmad\n10']
  );

  const byCodeDesc = monthlyPdfTable(sample, 2026, 12, '', { sortBy: 'code', sortDir: 'desc' });
  assert.deepEqual(
    [byCodeDesc.body[0][1], byCodeDesc.body[1][1], byCodeDesc.body[2][1]],
    ['Ahmad\n10', 'Zainal\n2', 'Budi\n1']
  );

  const range = selectedDateRange('2026-12-01', '2026-12-02');
  const rangeByCode = dateRangePdfTable(
    [{ ymKey: '2026-12', data: sample }],
    range.dates,
    '',
    { sortBy: 'code', sortDir: 'asc' }
  );
  assert.deepEqual(
    [rangeByCode.body[0][1], rangeByCode.body[1][1], rangeByCode.body[2][1]],
    ['Budi\n1', 'Zainal\n2', 'Ahmad\n10']
  );
});

test('buildAttendanceAnalytics computes accurate percentages and separates best, late, and absent rankings', () => {
  const analytics = buildAttendanceAnalytics([
    {
      table: {
        peopleMetrics: [
          { name: 'Guru Rajin', nis: '1', hadir: 20, terlambat: 0, izin: 0, sakit: 0, alpa: 0 },
          { name: 'Guru Telat', nis: '2', hadir: 20, terlambat: 5, izin: 0, sakit: 0, alpa: 0 },
          { name: 'Guru Alpa', nis: '3', hadir: 15, terlambat: 1, izin: 1, sakit: 0, alpa: 4 },
        ],
      },
    },
  ]);

  assert.equal(analytics.totalPeople, 3);
  assert.equal(analytics.totalEffective, 60);
  assert.equal(analytics.totalHadir, 55);
  assert.equal(analytics.overallAttendancePct, 91.7);
  assert.equal(analytics.overallLatePct, 10.9); // 6 / 55
  assert.equal(analytics.bestAttendance.length, 1);
  assert.equal(analytics.bestAttendance[0].name, 'Guru Rajin');
  assert.equal(analytics.frequentLate.map((p) => p.name).join(','), 'Guru Telat,Guru Alpa');
  assert.equal(analytics.frequentLate[0].latePct, 25); // 5 / 20
  assert.equal(analytics.frequentAbsent.length, 1);
  assert.equal(analytics.frequentAbsent[0].name, 'Guru Alpa');
  assert.equal(analytics.frequentAbsent[0].attendancePct, 75); // 15 / 20
  assert.equal(analytics.topIssues.length, 2);
  assert.equal(analytics.topIssues[0].name, 'Guru Alpa'); // 5 total (1T + 4A) beats 5T via higher Alpa
  assert.equal(analytics.topIssues[1].name, 'Guru Telat');
});

test('executive summary with charts and 3 tables stays compact within max 2 pages even for 100 people', async () => {
  const priorFetch = globalThis.fetch;
  const bigData = Array.from({ length: 100 }, (_, i) => ({
    name: `Guru ${i + 1}`,
    nis: String(i + 1),
    total_hadir: 18,
    total_terlambat: i % 3 === 0 ? 0 : (i % 7) + 1,
    total_izin: 1,
    total_sakit: 0,
    total_alpa: i % 3 === 0 ? 0 : (i % 5) + 1,
    days: {
      1: { status: 'Hadir', in: '06:45', out: '14:00' },
      2: { status: i % 3 === 0 ? 'Hadir' : 'Terlambat', isLate: i % 3 !== 0, in: '07:20', out: '14:00' },
      3: { status: i % 3 === 0 ? 'Hadir' : 'Alpa' },
    },
  }));
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, data: bigData }) });
  try {
    const withoutSummary = await downloadMonthlyAttendancePdf({
      type: 'guru',
      authToken: 'test',
      startMonth: '2026-12',
      endMonth: '2026-12',
      paperSize: 'A4',
      includeSummary: false,
      save: false,
    });
    const withSummary = await downloadMonthlyAttendancePdf({
      type: 'guru',
      authToken: 'test',
      startMonth: '2026-12',
      endMonth: '2026-12',
      paperSize: 'A4',
      includeSummary: true,
      save: false,
    });
    const addedPages = withSummary.internal.getNumberOfPages() - withoutSummary.internal.getNumberOfPages();
    assert.ok(addedPages >= 1 && addedPages <= 2, `Expected summary to add 1-2 pages, got ${addedPages}`);
  } finally {
    globalThis.fetch = priorFetch;
  }
});

test('monthlyPdfCell and monthlyPdfTable recognize guru Sakit, Izin, Cuti, and custom Admin permit categories', () => {
  assert.equal(monthlyPdfCell({ status: 'Sakit', isManual: true }).content, 'S');
  assert.equal(monthlyPdfCell({ status: 'sakit', isManual: true }).content, 'S');
  assert.equal(monthlyPdfCell({ status: 'Izin', isManual: true }).content, 'I');
  assert.equal(monthlyPdfCell({ status: 'Cuti', isManual: true }).content, 'I');
  assert.equal(monthlyPdfCell({ status: 'Tugas Pelatihan', isManual: true }).content, 'I');

  const table = monthlyPdfTable(
    [
      {
        name: 'Guru A',
        nis: 'G01',
        total_hadir: 1,
        total_terlambat: 0,
        total_izin: 2,
        total_sakit: 1,
        total_alpa: 0,
        days: {
          1: { status: 'Hadir', in: '06:50', out: '14:00' },
          2: { status: 'Sakit', isManual: true },
          3: { status: 'Cuti', isManual: true },
          4: { status: 'Tugas Pelatihan', isManual: true },
        },
      },
    ],
    2026,
    12
  );
  // Row 0 = Guru A, columns: [No, Nama, H, T, I, S, A, %H, day1, day2, day3, day4...]
  assert.equal(table.body[0][4], '2'); // I
  assert.equal(table.body[0][5], '1'); // S
  assert.equal(table.body[0][9].content, 'S'); // day 2
  assert.equal(table.body[0][10].content, 'I'); // day 3
  assert.equal(table.body[0][11].content, 'I'); // day 4 (custom category)
  // Footer rows: TOTAL IZIN & TOTAL SAKIT
  const izinFooter = table.body.find((r) => r[0]?.content === 'TOTAL IZIN');
  const sakitFooter = table.body.find((r) => r[0]?.content === 'TOTAL SAKIT');
  assert.equal(izinFooter[3].content, '2');
  assert.equal(sakitFooter[4].content, '1');
});

test('buildPeriodRecapTable aggregates 3-month range per person with monthly breakdown and preserves sort order', () => {
  const reports3Months = [
    {
      caption: 'Oktober 2026',
      table: {
        peopleMetrics: [
          { name: 'Siswa B', nis: '2026002', class_name: 'XI TKJ 1', hadir: 20, terlambat: 1, izin: 0, sakit: 1, alpa: 0 },
          { name: 'Siswa A', nis: '2026001', class_name: 'XI TKJ 1', hadir: 22, terlambat: 0, izin: 0, sakit: 0, alpa: 0 },
        ],
      },
    },
    {
      caption: 'November 2026',
      table: {
        peopleMetrics: [
          { name: 'Siswa B', nis: '2026002', class_name: 'XI TKJ 1', hadir: 18, terlambat: 2, izin: 1, sakit: 0, alpa: 1 },
          { name: 'Siswa A', nis: '2026001', class_name: 'XI TKJ 1', hadir: 20, terlambat: 0, izin: 0, sakit: 0, alpa: 0 },
        ],
      },
    },
    {
      caption: 'Desember 2026',
      table: {
        peopleMetrics: [
          { name: 'Siswa B', nis: '2026002', class_name: 'XI TKJ 1', hadir: 19, terlambat: 0, izin: 0, sakit: 0, alpa: 1 },
          { name: 'Siswa A', nis: '2026001', class_name: 'XI TKJ 1', hadir: 20, terlambat: 0, izin: 0, sakit: 0, alpa: 0 },
        ],
      },
    },
  ];

  const recap = buildPeriodRecapTable(reports3Months, { type: 'siswa', sortBy: 'nis', sortDir: 'asc' });
  assert.equal(recap.count, 2);
  assert.equal(recap.hasMultiPeriod, true);
  assert.deepEqual(recap.sectionLabels, ['Okt 26', 'Nov 26', 'Des 26']);
  // Urut NIS: Siswa A (2026001) dulu, lalu Siswa B (2026002)
  assert.equal(recap.people[0].name, 'Siswa A');
  assert.equal(recap.people[0].hadir, 62);
  assert.equal(recap.people[0].attendancePct, 100);
  assert.equal(recap.people[1].name, 'Siswa B');
  assert.equal(recap.people[1].hadir, 57);
  assert.equal(recap.people[1].terlambat, 3);
  assert.equal(recap.people[1].izin, 1);
  assert.equal(recap.people[1].sakit, 1);
  assert.equal(recap.people[1].alpa, 2);
  // Kolom per-bulan pada baris Siswa B (index 1): [No, NIS, Nama, Kelas, Okt, Nov, Des, ...]
  assert.equal(recap.body[1][4], '20/1/0/1/0');
  assert.equal(recap.body[1][5], '18/2/1/0/1');
  assert.equal(recap.body[1][6], '19/0/0/0/1');
  // Grand total row
  assert.equal(recap.totals.hadir, 119);
  assert.equal(recap.totals.terlambat, 3);
  assert.equal(recap.totals.alpa, 2);
});

test('downloadMonthlyAttendancePdf supports recapOnly mode for compact multi-month print', async () => {
  const priorFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init?.body || '{}');
    return {
      ok: true,
      json: async () => ({
        ok: true,
        data: [
          {
            name: 'Guru Satu',
            nis: '1',
            total_hadir: 20,
            total_terlambat: body.month === 11 ? 2 : 0,
            total_izin: 1,
            total_sakit: 0,
            total_alpa: 0,
            days: { 1: { status: 'Hadir', in: '06:50', out: '14:00' } },
          },
        ],
      }),
    };
  };
  try {
    const recapOnlyResult = await downloadMonthlyAttendancePdf({
      type: 'guru',
      authToken: 'test',
      startMonth: '2026-10',
      endMonth: '2026-12',
      recapOnly: true,
      includeSummary: false,
      save: false,
      outputMode: 'doc',
    });
    assert.equal(recapOnlyResult.internal.getNumberOfPages(), 1);
  } finally {
    globalThis.fetch = priorFetch;
  }
});
