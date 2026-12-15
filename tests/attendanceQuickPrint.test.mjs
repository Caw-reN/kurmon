import test from 'node:test';
import assert from 'node:assert/strict';
import { monthsInRange, printAttendanceQuickSummary, summarizeAttendanceReports } from '../src/utils/attendanceQuickPrint.mjs';

test('quick recap selects only months within the chosen range', () => {
  assert.deepEqual(monthsInRange('2026-11-23', '2027-01-08'), [
    { year: 2026, month: 11 }, { year: 2026, month: 12 }, { year: 2027, month: 1 }
  ]);
  assert.deepEqual(monthsInRange('2026-11-01', '2027-01-31'), [
    { year: 2026, month: 11 }, { year: 2026, month: 12 }, { year: 2027, month: 1 }
  ]);
});

test('quick recap combines months, respects week boundaries, and excludes holidays without scans', () => {
  const reports = [
    { year: 2026, month: 11, data: [{ nis: '123', name: 'Siswa A', class_name: 'X TKJ 1', days: {
      29: { status: 'Izin', isHoliday: true },
      30: { status: 'Terlambat', in: '07:15', isLate: true }
    } }] },
    { year: 2026, month: 12, data: [{ nis: '123', name: 'Siswa A', class_name: 'X TKJ 1', days: {
      1: { status: 'Sakit' }, 2: { status: 'Hadir', in: '06:45' }, 10: { status: 'Alpa' }
    } }] }
  ];
  const rows = summarizeAttendanceReports(reports, '2026-11-30', '2026-12-02');
  assert.equal(rows.length, 1);
  assert.deepEqual(
    (({ hadir, terlambat, izin, sakit, alpa }) => ({ hadir, terlambat, izin, sakit, alpa }))(rows[0]),
    { hadir: 2, terlambat: 1, izin: 0, sakit: 1, alpa: 0 }
  );
});

test('three month print fetches only selected months and uses portrait letterhead', async () => {
  const priorWindow = globalThis.window;
  const priorFetch = globalThis.fetch;
  const requests = [];
  let html = '';
  let printed = false;
  const document = {
    images: [],
    open() { html = ''; },
    write(chunk) { html += chunk; },
    close() {}
  };
  globalThis.window = { open: () => ({ document, focus() {}, print() { printed = true; }, close() {} }) };
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    requests.push(`${body.year}-${body.month}`);
    return { ok: true, json: async () => ({ ok: true, data: [{ nis: '123', name: '<Siswa A>', class_name: 'X TKJ 1', days: { 1: { status: 'Hadir', in: '07:00' } } }] }) };
  };
  try {
    await printAttendanceQuickSummary({ type: 'siswa', authToken: 'test', startDate: '2026-11-01', endDate: '2027-01-31' });
    assert.deepEqual(requests, ['2026-11', '2026-12', '2027-1']);
    assert.match(html, /A4 portrait/);
    assert.match(html, /&lt;Siswa A&gt;/);
    assert.equal(printed, true);
  } finally {
    globalThis.window = priorWindow;
    globalThis.fetch = priorFetch;
  }
});

test('detail print shows daily hours and escaped notes on landscape paper', async () => {
  const priorWindow = globalThis.window;
  const priorFetch = globalThis.fetch;
  let html = '';
  const document = { images: [], open() { html = ''; }, write(chunk) { html += chunk; }, close() {} };
  globalThis.window = { open: () => ({ document, focus() {}, print() {}, close() {} }) };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, data: [{ nis: '123', name: 'A', days: { 1: { status: 'Hadir', in: '06:45', out: '14:10', note: '<catatan>' } } }] }) });
  try {
    await printAttendanceQuickSummary({ type: 'siswa', authToken: 'test', startDate: '2026-12-01', endDate: '2026-12-01', format: 'detail', paperSize: 'F4' });
    assert.match(html, /330mm 215mm/);
    assert.match(html, /06:45/);
    assert.match(html, /14:10/);
    assert.match(html, /&lt;catatan&gt;/);
    assert.match(html, /DETAIL/);
  } finally {
    globalThis.window = priorWindow;
    globalThis.fetch = priorFetch;
  }
});
