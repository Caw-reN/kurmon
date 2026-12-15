import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expandPermitDateRange,
  GURU_PERMIT_ADMIN_NOTES_KEY,
  isStrictAdminSession,
} from '../server/utils/guruPermitRange.mjs';
import { handleHikvisionRoutes } from '../server/routes/hikvision.mjs';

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
  assert.throws(() => expandPermitDateRange('2026-01-01', '2026-06-01'), /maksimal 62 hari/);
});

test('isStrictAdminSession grants access only to admin/superadmin roles', () => {
  assert.equal(isStrictAdminSession({ role: 'admin' }), true);
  assert.equal(isStrictAdminSession({ role: 'super_admin' }), true);
  assert.equal(isStrictAdminSession({ role: 'guru', username: 'admin' }), true);
  assert.equal(isStrictAdminSession({ role: 'kurikulum' }), false);
  assert.equal(isStrictAdminSession({ role: 'tu' }), false);
  assert.equal(isStrictAdminSession({ role: 'kepsek' }), false);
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
              insertedRecords.push({ record_id: params[0], teacher_code: params[1], tanggal: params[2], status: params[3], note: params[4], person_type: params[9] });
              return { rows: [], rowCount: 1 };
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
});
