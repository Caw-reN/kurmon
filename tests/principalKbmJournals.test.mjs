import assert from 'node:assert/strict';
import test from 'node:test';
import { buildKbmTeacherSchedule, getKbmPeriodDates, getKbmSlots, selectKbmScheduleVersion } from '../src/utils/principalKbmJournals.js';
import { handleJurnalRoutes } from '../server/routes/jurnal.mjs';

test('rekap jurnal membedakan guru dan rombel, serta menggabungkan slot mapel blok', () => {
  const date = '2026-11-30';
  const slots = getKbmSlots([{ id: 1 }, { id: 2, isBreak: true }, { id: 3 }]);
  const lesson = { day: 'Senin', subject: 'MTK', teacherCode: '1, 11' };
  const [first, second] = buildKbmTeacherSchedule({
    teachers: [{ code: '1', name: 'Guru A' }, { code: '11', name: 'Guru B' }],
    schedule: [
      { ...lesson, className: 'X TKJ 1', slotId: 1 },
      { ...lesson, className: 'X TKJ 1', slotId: 3 },
      { ...lesson, className: 'X TKJ 2', slotId: 1 },
      { ...lesson, className: 'X TKJ 3', slotId: 1 },
    ],
    slots,
    kbmDate: date,
    academicCalendar: [{ dateStart: date, isHoliday: true, applicableClasses: 'daily_rotation', dailyClassSchedule: { [date]: ['X TKJ 3'] } }],
    calendarCategories: [],
    journals: [{ teacher_code: '1', kelas: 'X TKJ 1', mapel: 'MTK', jam_ke: 2, submitted_at: '2026-11-30T10:00:00' }],
  });
  const [filled, missing] = first.journalGroups.values();
  assert.deepEqual([...filled.periods], [1, 2]);
  assert.equal(filled.journal.submitted_at, '2026-11-30T10:00:00');
  assert.equal(missing.journal, null);
  assert.equal(first.journalGroups.size, 2);
  assert.equal(first.isJurnalFilled, false);
  assert.ok([...second.journalGroups.values()].every(group => !group.journal));
});

test('rentang tanggal jurnal inklusif, lintas bulan, dan dibatasi 31 hari', () => {
  assert.deepEqual(getKbmPeriodDates('2026-11-30', '2026-12-01'), ['2026-11-30', '2026-12-01']);
  assert.deepEqual(getKbmPeriodDates('2026-12-01', '2026-11-30'), []);
  assert.deepEqual(getKbmPeriodDates('2026-10-01', '2026-11-01'), []);
});

test('rekap lama menggunakan versi yang telah berlaku pada tanggal tersebut', () => {
  const first = { effectiveDate: '2026-11-25', schedule: ['lama'] };
  const later = { effectiveDate: '2026-12-02', schedule: ['baru'] };
  assert.equal(selectKbmScheduleVersion([later, first], '2026-11-30'), first);
  assert.equal(selectKbmScheduleVersion([later, first], '2026-12-02'), later);
  assert.equal(selectKbmScheduleVersion([first, later], '2026-11-24'), null);
});

test('isi cepat memakai guru terjadwal, mencatat pengelola, dan menolak duplikasi', async () => {
  const req = { method: 'POST' };
  const url = new URL('https://example.test/api/jurnal/isi-cepat');
  const body = {
    tanggal: '2025-12-01', kode: '11', kelas: 'X TKJ 1', mapel: 'MTK', materi: 'Pecahan', kegiatan: 'Latihan',
  };
  const current = {
    schedule: [{ day: 'Senin', className: body.kelas, subject: body.mapel, teacherCode: '11', slotId: 'p1' }],
    timeSlots: { Senin: [{ id: 'p1' }] },
  };
  const session = { role: 'kepsek', name: 'Pengelola Uji' };
  let insertParams, response, audited;
  let written = false;
  const client = {
    async query(sql, params) {
      if (!sql.includes('INSERT INTO jurnal_harian_guru')) return {};
      insertParams = params;
      assert.match(sql, /WHERE NOT EXISTS/);
      if (written) return { rowCount: 0, rows: [] };
      written = true;
      return { rowCount: 1, rows: [{ id: 9 }] };
    },
    release() {},
  };
  const ctx = {
    dbPool: {
      async query(sql) {
        if (sql.includes('main_store')) return { rows: [{ data: JSON.stringify(current) }] };
        if (sql.includes('mst_teachers')) return { rows: [{ payload: { code: '11', name: 'Guru Uji' } }] };
        return { rows: [] };
      },
      async connect() { return client; },
    },
    requireAuthenticated: () => true,
    getSession: () => session,
    readJsonBody: async () => body,
    send: (_req, _res, code) => { response = code; },
    sendDatabaseError: (_req, _res, error) => { throw error; },
    logAudit: async (_db, actor) => { audited = actor.name; },
  };
  await handleJurnalRoutes(req, {}, url, ctx);
  assert.equal(response, 200);
  assert.deepEqual(insertParams.slice(0, 2), ['11', 'Guru Uji']);
  assert.match(insertParams[9], /Pengelola Uji/);
  assert.equal(audited, 'Pengelola Uji');
  await handleJurnalRoutes(req, {}, url, ctx);
  assert.equal(response, 409);
  session.role = 'guru';
  await handleJurnalRoutes(req, {}, url, ctx);
  assert.equal(response, 403);

  const bulkUrl = new URL('https://example.test/api/jurnal/isi-massal');
  const ownedEntry = { ...body, kode: '99' };
  const foreignEntry = { ...body, kelas: 'X TKJ 2', kode: '99' };
  session.code = '11';
  ctx.readJsonBody = async () => ({ entries: [ownedEntry, foreignEntry] });
  let bulkResults;
  ctx.send = (_req, _res, code, payload) => { response = code; bulkResults = payload.data; };
  written = false;
  await handleJurnalRoutes(req, {}, bulkUrl, ctx);
  assert.equal(response, 200);
  assert.deepEqual(bulkResults.map(result => result.status), ['saved', 'invalid']);
  assert.equal(insertParams[0], '11');
  await handleJurnalRoutes(req, {}, bulkUrl, ctx);
  assert.deepEqual(bulkResults.map(result => result.status), ['duplicate', 'invalid']);
  session.role = 'kepsek';
  await handleJurnalRoutes(req, {}, bulkUrl, ctx);
  assert.equal(response, 403);
});
