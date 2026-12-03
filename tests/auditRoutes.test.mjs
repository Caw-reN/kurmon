import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAuthRoutes } from '../server/routes/auth.mjs';
import { handlePklRoutes } from '../server/routes/pkl.mjs';
import { handleBkRoutes } from '../server/routes/bk.mjs';
import { handleJurnalRoutes } from '../server/routes/jurnal.mjs';
import { handleSettingsRoutes } from '../server/routes/settings.mjs';

process.env.CARD_SECRET_KEY ||= 'audit-only-test-key';
const { handleDataRoutes } = await import('../server/routes/data.mjs');

test('ordinary staff cannot synchronize credentials of other accounts', async () => {
  for (const role of ['karyawan', 'staff', 'guru', 'siswa']) {
    let status;
    await handleAuthRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/auth/sync'), {
      requireAuthenticated: () => ({ role }),
      normalizeServerRole: (value) => value,
      send: (_req, _res, code) => { status = code; },
      readJsonBody: () => assert.fail('Unauthorized request must not read a payload'),
    });
    assert.equal(status, 403, role);
  }
});

test('TU account synchronization preserves administrator credentials', async () => {
  let saved;
  let status;
  await handleAuthRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/auth/sync'), {
    requireAuthenticated: () => ({ role: 'tu' }),
    normalizeServerRole: (value) => value,
    send: (_req, _res, code) => { status = code; },
    readJsonBody: async () => ({ adminUser: { password: 'replacement' } }),
    readMainPayload: async () => ({ adminUser: { password: 'original' } }),
    dbPool: { query: async (_sql, args) => { saved = JSON.parse(args[0]); } },
  });
  assert.equal(status, 200);
  assert.equal(saved.adminUser.password, 'original');
});

test('data load keeps normalized, deduplicated staff without passwords', async () => {
  let response;
  await handleDataRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/data/load'), {
    requireAuthenticated: () => ({ role: 'admin' }),
    readMainPayload: async () => ({}),
    sanitizePayload: (value) => value,
    send: (_req, _res, status, body) => { assert.equal(status, 200); response = body; },
    dbPool: { query: async (sql) => ({ rows: sql.includes('mst_staffs') ? [
      { payload: { code: 'S001', name: 'Staff', password: 'secret' } },
      { payload: { code: 's001', name: 'Duplicate', password: 'secret' } },
      { payload: JSON.stringify({ code: 'S002', name: 'Legacy', password: 'secret' }) },
    ] : [] }) },
  });
  assert.deepEqual(response.payload.staffs, [{ code: 'S001', name: 'Staff' }, { code: 'S002', name: 'Legacy' }]);
});

test('failed relational saves roll back and return an error instead of success', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  for (const [key, record] of Object.entries({
    majors: { name: 'RPL' }, classes: { name: 'X RPL' }, rooms: { id: 'R1' },
    subjects: { id: 'S1' }, teachers: { code: 'G1' }, staffs: { code: 'K1' }, students: { nis: '123456789' },
  })) {
    let rolledBack = false;
    let released = false;
    let reportedError;
    const failure = new Error('test database failure');
    await handleDataRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/data/save'), {
      requireAuthenticated: () => ({ role: 'admin' }),
      getSession: () => ({ role: 'admin' }),
      normalizeServerRole: (value) => value,
      readMainPayload: async () => ({}),
      readJsonBody: async () => ({ payload: { [key]: [record] } }),
      send: () => assert.fail('Failed writes must not report success'),
      sendDatabaseError: (_req, _res, error) => { reportedError = error; },
      dbPool: {
        query: async (sql) => {
          assert.ok(!sql.includes('INSERT INTO app_data'), 'Do not persist config after relational failure');
          return { rows: [] };
        },
        connect: async () => ({
          query: async (sql) => {
            if (sql.includes('INSERT INTO')) throw failure;
            if (sql === 'ROLLBACK') rolledBack = true;
            return { rows: [] };
          },
          release: () => { released = true; },
        }),
      },
    });
    assert.equal(reportedError, failure, key);
    assert.equal(rolledBack, true, key);
    assert.equal(released, true, key);
  }
});

test('non-admin global save cannot overwrite administrator or role permissions', async () => {
  let saved;
  const existing = { adminUser: { username: 'admin', password: 'original' }, rolePermissions: { guru: {} } };
  await handleDataRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/data/save'), {
    requireAuthenticated: () => ({ role: 'tu' }),
    getSession: () => ({ role: 'tu' }),
    normalizeServerRole: (value) => value,
    readMainPayload: async () => existing,
    readJsonBody: async () => ({ payload: { appSettings: { appName: 'School' }, adminUser: { password: 'replacement' }, rolePermissions: { guru: { admin: 'edit' } } } }),
    send: (_req, _res, status) => assert.equal(status, 200),
    sendDatabaseError: (_req, _res, error) => { throw error; },
    syncAllUsersToModules: async () => {},
    logAudit: async () => {},
    dbPool: { query: async () => ({ rows: [] }), connect: async () => ({ release() {}, query: async (sql, params) => {
      if (sql.includes('INSERT INTO app_data')) saved = JSON.parse(params[0]);
      return { rows: [] };
    } }) },
  });
  assert.equal(Object.hasOwn(saved, 'adminUser'), false);
  assert.equal(Object.hasOwn(saved, 'rolePermissions'), false);
  assert.deepEqual(saved.appSettings, { appName: 'School' });
});
test('a later table failure rolls back earlier inserts on the same connection', async (t) => {
  t.mock.method(console, 'error', () => {});
  const events = [];
  let failure;
  const client = {
    async query(sql) {
      if (sql.includes('INSERT INTO mst_subjects')) throw new Error('subject failure');
      if (sql.includes('INSERT INTO mst_rooms')) events.push('rooms');
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) events.push(sql);
      return { rows: [] };
    },
    release() { events.push('release'); },
  };
  await handleDataRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/data/save'), {
    requireAuthenticated: () => ({ role: 'admin' }), getSession: () => ({ role: 'admin' }),
    readMainPayload: async () => ({}),
    readJsonBody: async () => ({ payload: { rooms: [{ id: 'R1' }], subjects: [{ id: 'S1' }] } }),
    dbPool: { query: async () => ({ rows: [] }), connect: async () => client },
    sendDatabaseError: (_req, _res, err) => { failure = err; },
  });
  assert.equal(failure.message, 'subject failure');
  assert.deepEqual(events, ['BEGIN', 'rooms', 'ROLLBACK', 'release']);
});
test('a change only to attendance corrections reaches the configuration write', async () => {
  let written;
  const corrections = [{ id: 'C1', status: 'approved' }];
  await handleDataRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/data/save'), {
    requireAuthenticated: () => ({ role: 'admin' }), getSession: () => ({ role: 'admin' }),
    readMainPayload: async () => ({ schedule: ['existing'], attendanceCorrections: [] }),
    readJsonBody: async () => ({ payload: { attendanceCorrections: corrections } }),
    dbPool: { query: async () => ({ rows: [] }), connect: async () => ({
      release() {}, query: async (sql, params) => {
        if (sql.includes('INSERT INTO app_data')) written = JSON.parse(params[0]);
        return { rows: [] };
      },
    }) },
    syncAllUsersToModules: async () => {}, logAudit: async () => {},
    send: (_req, _res, status) => assert.equal(status, 200),
    sendDatabaseError: (_req, _res, error) => { throw error; },
  });
  assert.deepEqual(written, { attendanceCorrections: corrections });
});

test('student PKL confirmation cannot create or activate an unverified placement', async () => {
  const queries = [];
  let response;
  await handlePklRoutes(
    { method: 'POST' },
    {},
    new URL('http://localhost/api/pkl/konfirmasi'),
    {
      requireAuthenticated: () => ({ role: 'siswa', username: '242510241' }),
      getSession: () => ({ role: 'siswa', username: '242510241' }),
      readJsonBody: async () => ({}),
      isAdminRole: () => false,
      isMonitoringAdmin: () => false,
      dbPool: { query: async (sql) => {
        queries.push(sql);
        return { rows: [], rowCount: 0 };
      } },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 400);
  assert.match(response.body.error, /diverifikasi Hubin/);
  assert.equal(queries.some(sql => /INSERT INTO pkl_students|UPDATE pkl_students/.test(sql)), false);
});

test('student role cannot process a PKL transfer approval', async () => {
  let response;
  await handlePklRoutes(
    { method: 'PUT' },
    {},
    new URL('http://localhost/api/pkl/mutasi/12/acc'),
    {
      requireAuthenticated: () => ({ role: 'siswa', username: '242510241' }),
      getSession: () => ({ role: 'siswa', username: '242510241' }),
      readJsonBody: async () => ({ status: 'acc' }),
      isAdminRole: () => false,
      isMonitoringAdmin: () => false,
      dbPool: { query: async (sql) => {
        if (sql.includes('CREATE TABLE')) return { rows: [], rowCount: 0 };
        assert.fail('Unauthorized role must be rejected before reading mutation records');
      } },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 403);
});

test('teacher cannot approve a PKL transfer outside their assigned students', async () => {
  let response;
  await handlePklRoutes(
    { method: 'PUT' },
    {},
    new URL('http://localhost/api/pkl/mutasi/12/acc'),
    {
      requireAuthenticated: () => ({ role: 'guru', username: 'G001' }),
      getSession: () => ({ role: 'guru', username: 'G001' }),
      readJsonBody: async () => ({ status: 'acc' }),
      isAdminRole: () => false,
      isMonitoringAdmin: () => false,
      dbPool: {
        query: async (sql) => {
          if (sql.includes('CREATE TABLE')) return { rows: [], rowCount: 0 };
          if (sql.includes('SELECT * FROM pkl_mutasi')) {
            return { rows: [{ id: 12, nis: '242510241', final_status: 'pending' }], rowCount: 1 };
          }
          if (sql.includes('SELECT 1 FROM pkl_students')) return { rows: [], rowCount: 0 };
          assert.fail(`Unexpected query: ${sql}`);
        },
        connect: async () => assert.fail('Unauthorized approval must not start a transaction'),
      },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 403);
  assert.match(response.body.error, /siswa bimbingannya/);
});

test('student PKL letter request must include the authenticated student identity', async () => {
  let response;
  await handlePklRoutes(
    { method: 'POST' },
    {},
    new URL('http://localhost/api/pkl/surat-pengantar'),
    {
      requireAuthenticated: () => ({ role: 'siswa', username: '242510241' }),
      getSession: () => ({ role: 'siswa', username: '242510241' }),
      readJsonBody: async () => ({
        pt_name: 'PT Industri Valid',
        pt_address: 'Jalan Industri Nomor 1',
        students: [{ nis: '242510999', nama: 'Nama Rekayasa', kelas: 'XII TKJ 3' }],
      }),
      isAdminRole: () => false,
      isMonitoringAdmin: () => false,
      dbPool: {
        query: async (sql) => {
          if (sql.includes('CREATE TABLE')) return { rows: [], rowCount: 0 };
          if (sql.includes('FROM mst_students')) {
            return { rows: [{ nis: '242510999', nama: 'Siswa Lain', kelas: 'XII TKJ 3', nisn: '' }], rowCount: 1 };
          }
          assert.fail(`Unexpected query: ${sql}`);
        },
        connect: async () => assert.fail('Spoofed student request must not start a transaction'),
      },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 403);
  assert.match(response.body.error, /siswa yang sedang login/);
});

test('ordinary teacher cannot read restricted BK counseling data', async () => {
  let response;
  await handleBkRoutes(
    { method: 'GET' },
    {},
    new URL('http://localhost/api/kedisiplinan/bk/sessions'),
    {
      getSession: () => ({ role: 'guru', username: 'G001' }),
      isAdminRole: () => false,
      dbPool: { query: async sql => {
        if (sql.includes('CREATE TABLE IF NOT EXISTS bk_sessions')) return { rows: [] };
        assert.fail('Restricted BK records must not be queried');
      } },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 403);
  assert.match(response.body.error, /tidak memiliki izin/);
});

test('student cannot access teacher journal APIs', async () => {
  let response;
  await handleJurnalRoutes(
    { method: 'GET' },
    {},
    new URL('http://localhost/api/jurnal/harian'),
    {
      requireAuthenticated: () => ({ role: 'siswa' }),
      getSession: () => ({ role: 'siswa', username: '242510241' }),
      dbPool: { query: async () => assert.fail('Student request must not query teacher journals') },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 403);
  assert.match(response.body.error, /hanya untuk guru/);
});

test('ordinary teacher cannot access cross-teacher journal summaries', async () => {
  let response;
  await handleJurnalRoutes(
    { method: 'GET' },
    {},
    new URL('http://localhost/api/jurnal/classes-summary'),
    {
      requireAuthenticated: () => ({ role: 'guru' }),
      getSession: () => ({ role: 'guru', code: 'G001' }),
      dbPool: { query: async () => assert.fail('Teacher request must not query cross-class summary') },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 403);
  assert.match(response.body.error, /pengelola kurikulum/);
});

test('teacher cannot submit a journal on an exam or holiday date', async () => {
  let response;
  let mutationReached = false;
  await handleJurnalRoutes(
    { method: 'POST' },
    {},
    new URL('http://localhost/api/jurnal/harian'),
    {
      requireAuthenticated: () => ({ role: 'guru', code: 'G001' }),
      getSession: () => ({ role: 'guru', code: 'G001', name: 'Guru Satu' }),
      readJsonBody: async () => ({ tanggal: '2026-12-03', kelas: 'XII TKJ 3', mapel: 'Produktif', status: 'submitted' }),
      dbPool: { query: async (sql) => {
        if (sql.includes("store_key = 'main_store'")) {
          return { rows: [{ data: { academicCalendar: [{ title: 'Ujian Akhir Semester', dateStart: '2026-12-01', dateEnd: '2026-12-05', eventType: 'exam', applicableClasses: 'XII' }] } }] };
        }
        mutationReached = true;
        return { rows: [] };
      } },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 409);
  assert.equal(response.body.code, 'JOURNAL_EXEMPT_DATE');
  assert.equal(mutationReached, false);
});

test('curriculum manager can normalize national holidays from the external source', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ data: [{ date: '2026-08-17', name: 'Hari Kemerdekaan Republik Indonesia', type: 'national_holiday' }] })
  }));
  let response;
  await handleSettingsRoutes(
    { method: 'GET' },
    {},
    new URL('http://localhost/api/settings/national-holidays?year=2026'),
    {
      requireAuthenticated: () => ({ role: 'waka_kurikulum' }),
      isAdminRole: () => false,
      send: (_req, _res, status, body) => { response = { status, body }; },
    }
  );
  assert.equal(response.status, 200);
  assert.equal(response.body.data.length, 1);
  assert.equal(response.body.data[0].isHoliday, true);
  assert.equal(response.body.data[0].exemptJournal, true);
  assert.equal(response.body.data[0].dateStart, '2026-08-17');
});

test('ordinary teacher cannot delete student PKL logbooks', async () => {
  let response;
  await handlePklRoutes(
    { method: 'DELETE' },
    {},
    new URL('http://localhost/api/pkl/logbooks/44'),
    {
      requireAuthenticated: () => ({ role: 'guru', code: 'G001' }),
      getSession: () => ({ role: 'guru', code: 'G001' }),
      isAdminRole: () => false,
      isMonitoringAdmin: () => false,
      dbPool: { query: async sql => {
        if (sql.includes('CREATE TABLE')) return { rows: [], rowCount: 0 };
        assert.fail('Unauthorized deletion must not reach the database');
      } },
      send: (_req, _res, status, body) => { response = { status, body }; },
      sendDatabaseError: (_req, _res, error) => { throw error; },
    }
  );
  assert.equal(response.status, 403);
  assert.match(response.body.error, /pengelola PKL/);
});
