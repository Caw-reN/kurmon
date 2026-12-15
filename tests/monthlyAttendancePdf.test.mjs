import test from 'node:test';
import assert from 'node:assert/strict';
import { selectedMonths, monthlyPdfCell, monthlyPdfTable, downloadMonthlyAttendancePdf } from '../src/utils/monthlyAttendancePdf.mjs';

test('PDF month selection supports consecutive months across years and caps at six', () => {
  assert.deepEqual(selectedMonths('2026-11', '2027-01'), [
    { year: 2026, month: 11 }, { year: 2026, month: 12 }, { year: 2027, month: 1 },
  ]);
  assert.throws(() => selectedMonths('2026-01', '2026-07'), /1 sampai 6/);
  assert.throws(() => selectedMonths('2026-12', '2026-11'), /1 sampai 6/);
});

test('PDF matrix prints hours, holidays and accurate daily totals', () => {
  assert.equal(monthlyPdfCell({ status: 'Hadir', in: '06:45', out: '14:00' }).content, '06:45\n14:00');
  assert.equal(monthlyPdfCell({ status: 'Libur', isHoliday: true, in: 'Libur' }).content, 'LIBUR');
  const table = monthlyPdfTable([{ name: 'Guru A', days: { 1: { status: 'Hadir', in: '06:45' }, 2: { status: 'Libur', isHoliday: true } } }], 2026, 12);
  assert.equal(table.head.length, 38);
  assert.equal(table.body[0][7].content, '06:45\n-');
  assert.equal(table.body[1][6], '1');
  assert.equal(table.body[1][7], '0');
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
    const doc = await downloadMonthlyAttendancePdf({ type: 'guru', authToken: 'test', startMonth: '2026-11', endMonth: '2027-01', settings: { kopSuratBaris3: 'Sekolah' }, save: false });
    assert.deepEqual(requests, ['2026-11', '2026-12', '2027-1']);
    assert.equal(doc.internal.getNumberOfPages(), 3);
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
    const doc = await downloadMonthlyAttendancePdf({ type: 'guru', authToken: 'test', startMonth: '2026-12', endMonth: '2026-12', save: false });
    assert.ok(doc.internal.getNumberOfPages() > 1);
    for (let page = 1; page <= doc.internal.getNumberOfPages(); page++) {
      doc.setPage(page);
      assert.equal(doc.internal.pageSize.getWidth(), 330);
      assert.ok(Math.abs(doc.internal.pageSize.getHeight() - 215) < 0.01);
    }
  } finally {
    globalThis.fetch = priorFetch;
  }
});
