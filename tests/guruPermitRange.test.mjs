import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expandPermitDateRange,
  GURU_PERMIT_ADMIN_NOTES_KEY,
  GURU_PERMIT_CUSTOM_CATEGORIES_KEY,
  isStrictAdminSession,
  normalizeCustomCategoryLabel,
  normalizePermitPersonType,
  resolvePermitPersonType,
} from '../server/utils/guruPermitRange.mjs';
import { handleHikvisionRoutes } from '../server/routes/hikvision.mjs';
import { groupConsecutivePermits, formatPermitDateRange } from '../src/utils/guruPermitGrouping.mjs';

test('expandPermitDateRange expands cross-month ranges safely in UTC and rejects reversed or invalid ranges', () => {
  assert.deepEqual(expandPermitDateRange('2026-11-29', '2026-12-02'), [
    '2026-11-29',
    '2026-11-30',
    '2026-12-01',
    '2026-12-02',
  ]);
  assert.deepEqual(expandPermitDateRange('2026-12-16', ''), ['2026-12-16']);
  assert.throws(() => expandPermitDateRange('2026-12-20', '2026-12-16'), /lebih awal/);
  assert.throws(() => expandPermitDateRange('2026-02-30', '2026-03-01'), /tidak ditemukan/);
  // Tanpa batas maksimal hari: rentang 1 tahun penuh (365 hari) harus diizinkan
  const fullYear = expandPermitDateRange('2026-01-01', '2026-12-31');
  assert.equal(fullYear.length, 365);
  assert.equal(fullYear[0], '2026-01-01');
  assert.equal(fullYear.at(-1), '2026-12-31');
});

test('isStrictAdminSession grants access only to admin/superadmin roles', () => {
  assert.equal(isStrictAdminSession({ role: 'admin' }), true);
  assert.equal(isStrictAdminSession({ role: 'super_admin' }), true);
  assert.equal(isStrictAdminSession({ role: 'guru', username: 'admin' }), true);
  assert.equal(isStrictAdminSession({ role: 'kurikulum' }), false);
  assert.equal(isStrictAdminSession({ role: 'tu' }), false);
  assert.equal(isStrictAdminSession({ role: 'kepsek' }), false);
});

test('normalizePermitPersonType and resolvePermitPersonType prevent karyawan permits from disappearing', () => {
  assert.equal(normalizePermitPersonType('karyawan'), 'karyawan');
  assert.equal(normalizePermitPersonType('all'), 'guru');
  assert.equal(normalizePermitPersonType(''), 'guru');

  const teacherMap = { g1: { name: 'Guru 1' } };
  const staffMap = { k13: { name: 'Sunarto' } };

  // Record karyawan dengan person_type NULL atau salah 'guru' tetap dikenali sebagai 'karyawan'
  assert.equal(resolvePermitPersonType('K13', null, teacherMap, staffMap), 'karyawan');
  assert.equal(resolvePermitPersonType('K13', 'guru', teacherMap, staffMap), 'karyawan');
  assert.equal(resolvePermitPersonType('G1', 'karyawan', teacherMap, staffMap), 'guru');
  assert.equal(resolvePermitPersonType('UNKNOWN', 'karyawan', teacherMap, staffMap), 'karyawan');
});

test('normalizeCustomCategoryLabel validates custom status labels and admin-only add/delete category actions', async () => {
  assert.equal(normalizeCustomCategoryLabel('  Dispensasi   Resmi '), 'Dispensasi Resmi');
  assert.throws(() => normalizeCustomCategoryLabel(''), /kosong/);
  assert.throws(() => normalizeCustomCategoryLabel('Izin'), /bawaan/);
  assert.throws(() => normalizeCustomCategoryLabel('Sakit'), /bawaan/);

  let storedCategories = [];
  const runAction = async (session, body) => {
    const responses = [];
    await handleHikvisionRoutes(
      { method: 'POST' },
      {},
      { pathname: '/api/hikvision/guru-permits' },
      {
        requireAuthenticated: () => session,
        readJsonBody: async () => body,
        send: (_req, _res, status, payload) => responses.push({ status, body: payload }),
        sendDatabaseError: (_req, _res, err) => { throw err; },
        dbPool: {
          query: async (sql, params = []) => {
            if (sql.includes('SELECT data FROM app_data') && params[0] === GURU_PERMIT_CUSTOM_CATEGORIES_KEY) {
              return { rows: [{ data: storedCategories }] };
            }
            if (sql.includes('INSERT INTO app_data') && params[0] === GURU_PERMIT_CUSTOM_CATEGORIES_KEY) {
              storedCategories = JSON.parse(params[1]);
              return { rows: [], rowCount: 1 };
            }
            return { rows: [], rowCount: 0 };
          },
        },
      }
    );
    return responses[0];
  };

  // Non-admin ditolak (403)
  const nonAdminRes = await runAction({ id: '2', role: 'kurikulum' }, { action: 'add_category', label: 'Diklat' });
  assert.equal(nonAdminRes.status, 403);

  // Admin berhasil menambah & menghapus kategori
  const adminAdd = await runAction({ id: '1', role: 'admin' }, { action: 'add_category', label: 'Diklat' });
  assert.equal(adminAdd.status, 200);
  assert.deepEqual(adminAdd.body.customCategories, ['Diklat']);

  const adminDel = await runAction({ id: '1', role: 'admin' }, { action: 'delete_category', label: 'Diklat' });
  assert.equal(adminDel.status, 200);
  assert.deepEqual(adminDel.body.customCategories, []);
});

test('POST & GET /api/hikvision/guru-permits saves full date range and restricts adminNote strictly to admin role', async () => {
  const insertedRecords = [];
  let savedAdminNotes = {};

  const makeCtx = (session, body = {}) => {
    const responses = [];
    return {
      responses,
      ctx: {
        requireAuthenticated: () => session,
        readJsonBody: async () => body,
        send: (_req, _res, status, payload) => { responses.push({ status, body: payload }); },
        sendDatabaseError: (_req, _res, err) => { throw err; },
        dbPool: {
          query: async (sql, params = []) => {
            if (sql.includes('INSERT INTO guru_attendance_records')) {
              const ids = params[0];
              const dates = params[1];
              for (let i = 0; i < ids.length; i++) {
                insertedRecords.push({ record_id: ids[i], teacher_code: params[2], tanggal: dates[i], status: params[3], note: params[4], person_type: params[9] });
              }
              return { rows: [], rowCount: ids.length };
            }
            if (sql.includes('DELETE FROM guru_attendance_records WHERE record_id = ANY')) {
              const delSet = new Set(params[0]);
              for (let i = insertedRecords.length - 1; i >= 0; i--) {
                if (delSet.has(insertedRecords[i].record_id)) insertedRecords.splice(i, 1);
              }
              return { rows: [], rowCount: delSet.size };
            }
            if (sql.includes('SELECT data FROM app_data') && params[0] === GURU_PERMIT_ADMIN_NOTES_KEY) {
              return { rows: [{ data: savedAdminNotes }] };
            }
            if (sql.includes('INSERT INTO app_data') && params[0] === GURU_PERMIT_ADMIN_NOTES_KEY) {
              savedAdminNotes = JSON.parse(params[1]);
              return { rows: [], rowCount: 1 };
            }
            if (sql.includes('FROM guru_attendance_records gar')) {
              return { rows: insertedRecords.map(r => ({ ...r, approval_status: 'approved', gdrive_url: null })) };
            }
            if (sql.includes('FROM mst_teachers') || sql.includes('FROM mst_staffs')) {
              return { rows: [] };
            }
            return { rows: [], rowCount: 0 };
          },
        },
      },
    };
  };

  // 1. Reversed range must return 400 (not silent 200 with 0 inserts)
  const badRange = makeCtx(
    { id: '1', role: 'admin', name: 'Super Admin' },
    { personType: 'guru', teacherCode: 'G1', startDate: '2026-12-20', endDate: '2026-12-16', status: 'Sakit' }
  );
  await handleHikvisionRoutes({ method: 'POST' }, {}, { pathname: '/api/hikvision/guru-permits' }, badRange.ctx);
  assert.equal(badRange.responses[0].status, 400);
  assert.equal(insertedRecords.length, 0);

  // 2. Valid 3-day range by Admin saves all 3 dates + adminNote
  const adminPost = makeCtx(
    { id: '1', role: 'admin', name: 'Super Admin' },
    { personType: 'guru', teacherCode: 'G1', startDate: '2026-12-16', endDate: '2026-12-18', status: 'Sakit', note: 'Sakit demam', adminNote: 'Verifikasi surat RS selesai' }
  );
  await handleHikvisionRoutes({ method: 'POST' }, {}, { pathname: '/api/hikvision/guru-permits' }, adminPost.ctx);
  assert.equal(adminPost.responses[0].status, 200);
  assert.equal(adminPost.responses[0].body.savedCount, 3);
  assert.equal(insertedRecords.length, 3);
  assert.equal(savedAdminNotes['hik-manual-G1-2026-12-16'].note, 'Verifikasi surat RS selesai');
  assert.equal(savedAdminNotes['hik-manual-G1-2026-12-18'].note, 'Verifikasi surat RS selesai');

  // 3. GET as Admin receives admin_note
  const adminGet = makeCtx({ id: '1', role: 'admin', name: 'Super Admin' });
  await handleHikvisionRoutes({ method: 'GET' }, {}, { pathname: '/api/hikvision/guru-permits', searchParams: new URLSearchParams('person_type=guru') }, adminGet.ctx);
  assert.equal(adminGet.responses[0].status, 200);
  assert.equal(adminGet.responses[0].body.data[0].admin_note, 'Verifikasi surat RS selesai');

  // 4. GET as non-admin (kurikulum) does NOT receive admin_note
  const nonAdminGet = makeCtx({ id: '2', role: 'kurikulum', name: 'Waka Kurikulum' });
  await handleHikvisionRoutes({ method: 'GET' }, {}, { pathname: '/api/hikvision/guru-permits', searchParams: new URLSearchParams('person_type=guru') }, nonAdminGet.ctx);
  assert.equal(nonAdminGet.responses[0].status, 200);
  assert.equal(nonAdminGet.responses[0].body.data[0].admin_note, undefined);

  // 5. bulk_delete removes all selected records and cleans up their admin notes
  const bulkDel = makeCtx(
    { id: '1', role: 'admin', name: 'Super Admin' },
    { action: 'bulk_delete', recordIds: ['hik-manual-G1-2026-12-16', 'hik-manual-G1-2026-12-17', 'hik-manual-G1-2026-12-18'] }
  );
  await handleHikvisionRoutes({ method: 'POST' }, {}, { pathname: '/api/hikvision/guru-permits' }, bulkDel.ctx);
  assert.equal(bulkDel.responses[0].status, 200);
  assert.equal(bulkDel.responses[0].body.deletedCount, 3);
  assert.equal(insertedRecords.length, 0);
  assert.equal(Object.keys(savedAdminNotes).length, 0);
});

test('groupConsecutivePermits collapses 10 consecutive permit days into 1 entry with dayCount=10', () => {
  const tenDays = Array.from({ length: 10 }, (_, idx) => ({
    record_id: `rec-${idx + 1}`,
    teacher_code: 'G01',
    name: 'Budi Santoso',
    person_type: 'guru',
    tanggal: `2026-12-${String(idx + 1).padStart(2, '0')}`,
    status: 'Sakit',
    approval_status: 'approved',
    note: 'Rawat inap',
  }));
  const separateDay = {
    record_id: 'rec-20',
    teacher_code: 'G01',
    name: 'Budi Santoso',
    person_type: 'guru',
    tanggal: '2026-12-20',
    status: 'Izin',
    approval_status: 'approved',
    note: 'Keperluan keluarga',
  };

  const grouped = groupConsecutivePermits([...tenDays, separateDay]);
  assert.equal(grouped.length, 2);
  // Sorted newest first: 20 Des first, then 1–10 Des
  assert.equal(grouped[0].dayCount, 1);
  assert.equal(grouped[0].isRange, false);
  assert.equal(grouped[1].dayCount, 10);
  assert.equal(grouped[1].isRange, true);
  assert.equal(grouped[1].startDate, '2026-12-01');
  assert.equal(grouped[1].endDate, '2026-12-10');
  assert.equal(grouped[1].recordIds.length, 10);
  assert.equal(formatPermitDateRange('2026-12-01', '2026-12-10'), '1 – 10 Des 2026');
  assert.equal(formatPermitDateRange('2026-11-28', '2026-12-05'), '28 Nov – 5 Des 2026');
});
