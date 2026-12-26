import { handleAdministrasiRoutes } from '../server/routes/administrasi.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAuthRoutes } from '../server/routes/auth.mjs';
import { handlePklRoutes } from '../server/routes/pkl.mjs';
import { handleBkRoutes } from '../server/routes/bk.mjs';
import { handleJurnalRoutes } from '../server/routes/jurnal.mjs';
import { handleSettingsRoutes } from '../server/routes/settings.mjs';

process.env.CARD_SECRET_KEY ||= 'audit-only-test-key';
const { handleDataRoutes } = await import('../server/routes/data.mjs');
const { handleStudentRoutes } = await import('../server/routes/students.mjs');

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
    subjects: { name: 'Matematika' }, teachers: { code: 'G1' }, staffs: { code: 'K1' }, students: { nis: '123456789' },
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

test('subject catalog saves by name, matching the client data model', async () => {
  const subjects = [{ name: 'Matematika', grade: 'Semua', major: 'Umum' }];
  let inserted;
  let status;
  await handleDataRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/data/save'), {
    requireAuthenticated: () => ({ role: 'admin' }),
    getSession: () => ({ role: 'admin' }),
    normalizeServerRole: value => value,
    readMainPayload: async () => ({}),
    readJsonBody: async () => ({ payload: { subjects } }),
    send: (_req, _res, code) => { status = code; },
    sendDatabaseError: (_req, _res, error) => { throw error; },
    syncAllUsersToModules: async () => {},
    logAudit: async () => {},
    dbPool: {
      query: async () => ({ rows: [] }),
      connect: async () => ({
        query: async (sql, params) => {
          if (sql.includes('INSERT INTO mst_subjects')) inserted = params;
          return { rows: [] };
        },
        release() {},
      }),
    },
  });
  assert.equal(status, 200);
  assert.deepEqual(inserted, ['Matematika', JSON.stringify(subjects[0])]);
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
    readJsonBody: async () => ({ payload: { rooms: [{ id: 'R1' }], subjects: [{ name: 'Matematika' }] } }),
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


test('master table read failures never return a successful stale snapshot', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const endpoint of ['/api/data/load', '/api/data/public']) {
    const failure = new Error('table unavailable');
    let reported;
    await handleDataRoutes({ method: 'GET' }, {}, new URL('http://localhost' + endpoint), {
      requireAuthenticated: () => ({ role: 'admin' }),
      readMainPayload: async () => ({ students: [{ nis: 'old', password: 'private' }] }),
      dbPool: { query: async () => { throw failure; } },
      send: () => assert.fail('Must not return a successful partial snapshot'),
      sendDatabaseError: (_req, _res, error) => { reported = error; },
    });
    assert.equal(reported, failure);
  }
});

test('empty config still loads relational master tables', async () => {
  let result;
  await handleDataRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/data/load'), {
    requireAuthenticated: () => ({ role: 'admin' }),
    readMainPayload: async () => null,
    dbPool: { query: async (sql) => ({ rows: sql.includes('mst_classes') ? [{ payload: 'X RPL' }] : [] }) },
    sanitizePayload: (payload) => payload,
    send: (_req, _res, status, body) => { assert.equal(status, 200); result = body; },
    sendDatabaseError: () => assert.fail('Valid empty configuration is supported'),
  });
  assert.deepEqual(result.payload.classes, ['X RPL']);
});

test('invalid student pagination is rejected before querying the database', async () => {
  for (const query of ['page=abc', 'limit=Infinity', 'page=0', 'limit=-1', 'page=1.5', 'limit=501', 'page=9007199254740991&limit=500']) {
    let status;
    await handleDataRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/data/students?' + query), {
      requireAuthenticated: () => ({ role: 'admin' }),
      dbPool: { query: () => assert.fail('Invalid pagination must not reach SQL') },
      send: (_req, _res, code) => { status = code; },
    });
    assert.equal(status, 400, query);
  }
});

test('student sessions cannot load internal master snapshots or student directories', async () => {
  for (const [path, handle] of [
    ['/api/data/load', handleDataRoutes],
    ['/api/data/students', handleDataRoutes],
    ['/api/students', handleStudentRoutes],
  ]) {
    let status;
    await handle({ method: 'GET' }, {}, new URL(`http://localhost${path}`), {
      requireAuthenticated: () => ({ role: 'siswa' }),
      readMainPayload: () => assert.fail('Student request must not load the main snapshot'),
      dbPool: { query: () => assert.fail('Student request must not query the student directory') },
      send: (_req, _res, code) => { status = code; },
    });
    assert.equal(status, 403);
  }
});

test('reset queue is only returned in administrator snapshots', async () => {
  const heroImage = 'data:image/png;base64,YQ==';
  const fixture = { passwordResetRequests: [{ id: 'qa' }], appSettings: { heroImage } };
  for (const role of ['admin', 'guru', 'hubin']) {
    let payload;
    await handleDataRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/data/load?view=dashboard'), {
      requireAuthenticated: () => ({ role }),
      readMainPayload: async () => fixture,
      dbPool: { query: async () => ({ rows: [] }) },
      sanitizePayload: (value) => value,
      send: (_req, _res, status, body) => { assert.equal(status, 200); payload = body.payload; },
      sendDatabaseError: () => assert.fail('Snapshot must load'),
    });
    assert.equal(Object.hasOwn(payload, 'passwordResetRequests'), role === 'admin');
    assert.match(payload.appSettings.heroImage, /^\/api\/data\/public-hero\?v=/);
  }
});

test('malformed master snapshots are rejected before existing records can be deleted', async () => {
  for (const payload of [null, [], 'bad', { classes: [null] }, { classes: [{}] }, { rooms: [''] }, { teachers: [{ name: 'No identifier' }] }, { students: {} }]) {
    let status;
    await handleDataRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/data/save'), {
      requireAuthenticated: () => ({ role: 'admin' }),
      getSession: () => ({ role: 'admin' }),
      readJsonBody: async () => ({ payload }),
      dbPool: { query: () => assert.fail('Malformed snapshot must not reach SQL') },
      readMainPayload: () => assert.fail('Reject before reading or writing data'),
      send: (_req, _res, code) => { status = code; },
    });
    assert.equal(status, 400);
  }
});


test('teacher document files enforce ownership on both route aliases', async () => {
  for (const route of ['/api/administrasi-guru/file/12', '/api/modul-ajar-guru/file/12']) {
    let status;
    await handleAdministrasiRoutes({ method: 'GET' }, {}, new URL('http://localhost' + route), {
      requireAuthenticated: () => ({ role: 'guru', code: 'G1' }),
      getSession: () => ({ role: 'guru', code: 'G1' }),
      dbPool: { query: async (sql, params) => {
        assert.match(sql, /AND teacher_code = \$2/);
        assert.deepEqual(params, [12, 'G1']);
        return { rows: [] };
      } },
      send: (_req, _res, code) => { status = code; },
      sendDatabaseError: (_req, _res, err) => { throw err; },
    });
    assert.equal(status, 404);
  }
});

test('curriculum manager can retrieve teacher document files', async () => {
  let result;
  await handleAdministrasiRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/administrasi-guru/file/12'), {
    requireAuthenticated: () => ({ role: 'waka_kurikulum' }),
    getSession: () => ({ role: 'waka_kurikulum' }),
    dbPool: { query: async (_sql, params) => {
      assert.deepEqual(params, [12]);
      return { rows: [{ file_url: 'document.pdf' }] };
    } },
    send: (_req, _res, code, body) => { assert.equal(code, 200); result = body; },
    sendDatabaseError: (_req, _res, err) => { throw err; },
  });
  assert.equal(result.file_url, 'document.pdf');
});

test('stale master snapshots preserve a newer reset password', async () => {
  const newer = '2026-12-06T09:00:00.000Z';
  const older = '2026-12-05T09:00:00.000Z';
  for (const [key, table, identifier] of [
    ['teachers', 'mst_teachers', { code: 'G1' }],
    ['staffs', 'mst_staffs', { code: 'K1' }],
    ['students', 'mst_students', { nis: '123456789' }],
  ]) {
    let saved;
    await handleDataRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/data/save'), {
      requireAuthenticated: () => ({ role: 'admin' }),
      getSession: () => ({ role: 'admin' }),
      normalizeServerRole: role => role,
      readMainPayload: async () => ({}),
      readJsonBody: async () => ({ payload: { [key]: [{ ...identifier, password: 'old-hash', passwordChangedAt: older, hasChangedPassword: true }] } }),
      send: (_req, _res, status) => assert.equal(status, 200),
      sendDatabaseError: (_req, _res, error) => { throw error; },
      syncAllUsersToModules: async () => {},
      logAudit: async () => {},
      dbPool: {
        query: async () => ({ rows: [] }),
        connect: async () => ({
          query: async (sql, values) => {
            if (sql === `SELECT id, payload FROM ${table}`) return { rows: [{ id: Object.values(identifier)[0].toLowerCase(), payload: { password: 'new-hash', passwordChangedAt: newer, hasChangedPassword: false } }] };
            if (sql.includes(`INSERT INTO ${table}`)) saved = JSON.parse(values[1]);
            return { rows: [] };
          },
          release() {},
        }),
      },
    });
    assert.equal(saved.password, 'new-hash', key);
    assert.equal(saved.hasChangedPassword, false, key);
    assert.equal(saved.passwordChangedAt, newer, key);
  }
});
