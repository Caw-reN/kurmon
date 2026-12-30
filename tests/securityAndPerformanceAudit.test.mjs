import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleDataRoutes } from '../server/routes/data.mjs';
import { handleStudentRoutes } from '../server/routes/students.mjs';
import { handleHikvisionRoutes } from '../server/routes/hikvision.mjs';
import { handleKedisiplinanRoutes } from '../server/routes/kedisiplinan.mjs';
import { handleJurnalRoutes } from '../server/routes/jurnal.mjs';
import { handleAuthRoutes } from '../server/routes/auth.mjs';
import { verifyPassword } from '../src/utils/auth.js';
import { compactPublicSettings, restoreCompactBrandSettings } from '../server/utils/publicHeroAsset.mjs';

process.env.CARD_SECRET_KEY ||= 'audit-only-test-key';

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_PNG_2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

test('admin dashboard load compacts all brand data URLs and save restores untouched images', async () => {
  const originalSettings = {
    heroImage: TINY_PNG,
    logoUrl: TINY_PNG,
    logoWebUrl: TINY_PNG,
    faviconImage: TINY_PNG_2,
    kopSuratLogo: TINY_PNG_2,
    mitraKerjasama: [{ name: 'PT Uji', image: TINY_PNG }],
    schoolProfile: { logo_url: TINY_PNG },
  };

  let loaded;
  await handleDataRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/data/load?view=dashboard'), {
    requireAuthenticated: () => ({ role: 'admin' }),
    normalizeServerRole: (r) => r,
    readMainPayload: async () => ({ appSettings: structuredClone(originalSettings) }),
    sanitizePayload: (v) => v,
    send: (_req, _res, status, body) => { assert.equal(status, 200); loaded = body.payload; },
    dbPool: { query: async () => ({ rows: [] }) },
  });

  assert.match(loaded.appSettings.heroImage, /^\/api\/data\/public-hero\?v=[a-f0-9]{16}$/);
  assert.match(loaded.appSettings.logoUrl, /^\/api\/data\/public-brand-image\?field=logoUrl&v=[a-f0-9]{16}$/);
  assert.match(loaded.appSettings.faviconImage, /^\/api\/data\/public-brand-image\?field=faviconImage&v=[a-f0-9]{16}$/);
  assert.match(loaded.appSettings.kopSuratLogo, /^\/api\/data\/public-brand-image\?field=kopSuratLogo&v=[a-f0-9]{16}$/);
  assert.match(loaded.appSettings.mitraKerjasama[0].image, /^\/api\/data\/public-brand-image\?field=partner\.0&v=[a-f0-9]{16}$/);

  // Saving untouched compacted URLs + 1 newly uploaded image restores originals and saves the new upload
  const incoming = structuredClone(loaded.appSettings);
  incoming.faviconImage = TINY_PNG; // newly uploaded
  const restored = restoreCompactBrandSettings(incoming, originalSettings);
  assert.equal(restored.heroImage, TINY_PNG);
  assert.equal(restored.logoUrl, TINY_PNG);
  assert.equal(restored.logoWebUrl, TINY_PNG);
  assert.equal(restored.kopSuratLogo, TINY_PNG_2);
  assert.equal(restored.mitraKerjasama[0].image, TINY_PNG);
  assert.equal(restored.schoolProfile.logo_url, TINY_PNG);
  assert.equal(restored.faviconImage, TINY_PNG);
});

test('POST /api/students/photo blocks siswa from overwriting another student photo and validates payload', async () => {
  // 1. Cross-student IDOR blocked
  let status;
  await handleStudentRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/students/photo'), {
    requireAuthenticated: () => ({ role: 'siswa', id: '252610001', username: '252610001' }),
    readJsonBody: async () => ({ nis: '252610002', photo: TINY_PNG }),
    send: (_req, _res, code) => { status = code; },
    dbPool: { query: () => assert.fail('Must not update DB on cross-student IDOR') },
  });
  assert.equal(status, 403);

  // 2. Invalid photo format rejected
  status = 0;
  await handleStudentRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/students/photo'), {
    requireAuthenticated: () => ({ role: 'siswa', id: '252610001', username: '252610001' }),
    readJsonBody: async () => ({ nis: '252610001', photo: 'javascript:alert(1)' }),
    send: (_req, _res, code) => { status = code; },
    dbPool: { query: () => assert.fail('Must not save invalid photo URL') },
  });
  assert.equal(status, 400);

  // 3. Self update succeeds
  status = 0;
  await handleStudentRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/students/photo'), {
    requireAuthenticated: () => ({ role: 'siswa', id: '252610001', username: '252610001' }),
    readJsonBody: async () => ({ nis: '252610001', photo: TINY_PNG }),
    send: (_req, _res, code) => { status = code; },
    dbPool: { query: async () => ({ rows: [{ payload: { nis: '252610001' } }] }) },
  });
  assert.equal(status, 200);
});

test('guru-permits blocks siswa GET and enforces per-row authorization on multi-ID POST actions', async () => {
  // 1. Siswa blocked from GET /api/hikvision/guru-permits
  let status;
  await handleHikvisionRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/hikvision/guru-permits'), {
    requireAuthenticated: () => ({ role: 'siswa', id: '252610001' }),
    send: (_req, _res, code) => { status = code; },
    dbPool: { query: () => assert.fail('Siswa must not query guru permits') },
  });
  assert.equal(status, 403);

  // 2. Guru cannot batch-update own permit + another teacher's permit
  status = 0;
  await handleHikvisionRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/hikvision/guru-permits'), {
    requireAuthenticated: () => ({ role: 'guru', code: 'G01', id: 'G01' }),
    readJsonBody: async () => ({ action: 'update', recordIds: ['rec-own', 'rec-other'], status: 'Sakit', note: 'hack' }),
    send: (_req, _res, code) => { status = code; },
    dbPool: {
      query: async (sql) => {
        if (sql.includes('SELECT * FROM guru_attendance_records')) {
          return {
            rows: [
              { record_id: 'rec-own', person_type: 'guru', teacher_code: 'G01', status: 'Izin' },
              { record_id: 'rec-other', person_type: 'guru', teacher_code: 'G99', status: 'Alpa' },
            ],
          };
        }
        assert.fail(`Must not execute UPDATE when batch contains unauthorized row: ${sql}`);
      },
    },
  });
  assert.equal(status, 403);

  // 3. Kurikulum approver cannot batch-approve mixed guru + karyawan records
  status = 0;
  await handleHikvisionRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/hikvision/guru-permits'), {
    requireAuthenticated: () => ({ role: 'waka_kurikulum', subrole: 'waka_kurikulum', code: 'WK1' }),
    readJsonBody: async () => ({ action: 'approve', recordIds: ['rec-guru', 'rec-staff'] }),
    send: (_req, _res, code) => { status = code; },
    dbPool: {
      query: async (sql) => {
        if (sql.includes('SELECT * FROM guru_attendance_records')) {
          return {
            rows: [
              { record_id: 'rec-guru', person_type: 'guru', teacher_code: 'G01' },
              { record_id: 'rec-staff', person_type: 'karyawan', teacher_code: 'K01' },
            ],
          };
        }
        assert.fail(`Must not approve karyawan permit as Kurikulum: ${sql}`);
      },
    },
  });
  assert.equal(status, 403);
});

test('kedisiplinan absensi scopes siswa GET to own NIS and prevents arbitrary status or approved overwrite on POST', async () => {
  // 1. GET scopes siswa to own NIS and caps limit <= 200
  let capturedSql = '';
  let capturedParams = [];
  let status;
  await handleKedisiplinanRoutes(
    { method: 'GET', url: '/api/kedisiplinan/absensi?limit=50000', headers: { host: 'localhost' } },
    {},
    new URL('http://localhost/api/kedisiplinan/absensi?limit=50000'),
    {
      requireAuthenticated: () => ({ role: 'siswa', id: '252610001' }),
      getSession: () => ({ role: 'siswa', id: '252610001' }),
      send: (_req, _res, code) => { status = code; },
      sendDatabaseError: (_req, _res, err) => { throw err; },
      dbPool: {
        query: async (sql, params) => {
          if (sql.includes('WITH filtered_absensi')) {
            capturedSql = sql;
            capturedParams = params;
            return { rows: [] };
          }
          return { rows: [] };
        },
      },
    }
  );
  assert.equal(status, 200);
  assert.match(capturedSql, /k\.siswa_nis = \$1/);
  assert.equal(capturedParams[0], '252610001');
  assert.ok(capturedParams[capturedParams.length - 2] <= 200, 'siswa limit must be capped <= 200');

  // 2. POST rejects non-Sakit/Izin status from siswa
  status = 0;
  await handleKedisiplinanRoutes(
    { method: 'POST', url: '/api/kedisiplinan/absensi', headers: { host: 'localhost' } },
    {},
    new URL('http://localhost/api/kedisiplinan/absensi'),
    {
      requireAuthenticated: () => ({ role: 'siswa', id: '252610001' }),
      getSession: () => ({ role: 'siswa', id: '252610001' }),
      readJsonBody: async () => ({ siswa_nis: '252610001', tanggal: '2026-12-25', status: 'Hadir' }),
      send: (_req, _res, code) => { status = code; },
      sendDatabaseError: (_req, _res, err) => { throw err; },
      dbPool: { query: () => assert.fail('Must not insert Hadir from siswa') },
    }
  );
  assert.equal(status, 400);

  // 3. POST returns 409 when ON CONFLICT WHERE rejects overwriting an already-approved record
  status = 0;
  await handleKedisiplinanRoutes(
    { method: 'POST', url: '/api/kedisiplinan/absensi', headers: { host: 'localhost' } },
    {},
    new URL('http://localhost/api/kedisiplinan/absensi'),
    {
      requireAuthenticated: () => ({ role: 'siswa', id: '252610001' }),
      getSession: () => ({ role: 'siswa', id: '252610001' }),
      readJsonBody: async () => ({ siswa_nis: '252610001', tanggal: '2026-12-25', status: 'Sakit', keterangan: 'Demam' }),
      send: (_req, _res, code) => { status = code; },
      sendDatabaseError: (_req, _res, err) => { throw err; },
      dbPool: {
        query: async (sql) => {
          assert.match(sql, /COALESCE\(kedisiplinan_absensi\.approval_status, 'approved'\) != 'approved'/);
          return { rows: [] };
        },
      },
    }
  );
  assert.equal(status, 409);
});

test('catatan-walikelas blocks siswa on GET and POST', async () => {
  for (const method of ['GET', 'POST']) {
    let status;
    await handleJurnalRoutes({ method }, {}, new URL('http://localhost/api/kesiswaan/catatan-walikelas'), {
      requireAuthenticated: () => ({ role: 'siswa', id: '252610001' }),
      getSession: () => ({ role: 'siswa', id: '252610001' }),
      readJsonBody: () => assert.fail('Siswa request must be blocked before reading body'),
      send: (_req, _res, code) => { status = code; },
      dbPool: { query: () => assert.fail('Siswa must not query catatan_walikelas') },
    });
    assert.equal(status, 403, method);
  }
});

test('frontend UI bug fixes remain intact', () => {
  const adminHeader = fs.readFileSync('src/components/admin/AdminHeader.jsx', 'utf8');
  assert.ok(!adminHeader.includes("window.__setActiveTab('fitur')"), 'Maintenance banner must route to pesan, not fitur');

  const globalUi = fs.readFileSync('src/components/admin/layout/GlobalAdminUI.jsx', 'utf8');
  assert.match(globalUi, /<DialogContent[\s\S]*?onClose=/, 'Confirm DialogContent must pass onClose');

  const studentReport = fs.readFileSync('src/pages/admin/hikvision/HikvisionStudentReport.jsx', 'utf8');
  const previewMatches = studentReport.match(/\{showPermissionPreviewModal && \(/g) || [];
  assert.equal(previewMatches.length, 1, 'Permission preview modal must not be rendered twice');

  const broadcastBanner = fs.readFileSync('src/components/notifications/GlobalBroadcastAlert.jsx', 'utf8');
  const broadcastModal = fs.readFileSync('src/components/notifications/GlobalAlertModal.jsx', 'utf8');
  assert.match(broadcastBanner, /superadmin/);
  assert.match(broadcastModal, /superadmin/);
});

test('teacher and staff default passwords are recognised but held, and never bypass custom passwords', async () => {
  const attemptLogin = async (username, password, { teachers = [], staffs = [] }) => {
    let status = 0;
    let body = null;
    await handleAuthRoutes(
      { method: 'POST', headers: {}, socket: { remoteAddress: '127.0.0.1' } },
      { setHeader() {} },
      new URL('http://localhost/api/auth/login'),
      {
        readJsonBody: async () => ({ username, password }),
        readMainPayload: async () => ({ adminUser: { username: 'admin', password: 'secret' }, teachers, staffs, classes: [] }),
        dbPool: { query: async () => ({ rows: [] }) },
        verifyPassword,
        ensureDatabaseReadable: async () => true,
        normalizeServerRole: (role, fallback) => role || fallback,
        createSession: async () => 'test-token',
        sessions: new Map([['test-token', { sessionId: 'sid-1' }]]),
        logAudit: async () => {},
        send: (_req, _res, code, data) => { status = code; body = data; },
        sendDatabaseError: (_req, _res, err) => { throw err; },
      }
    );
    return { status, body };
  };

  // 1. Sandi bawaan dikenali, tetapi tidak membuka sesi
  const emptyStaffByCode = await attemptLogin('K20', 'K20', {
    staffs: [{ code: 'K20', name: 'Staf Uji', role: 'karyawan', password: '' }],
  });
  assert.equal(emptyStaffByCode.status, 200);
  assert.equal(emptyStaffByCode.body.code, 'DEFAULT_PASSWORD');
  assert.equal(emptyStaffByCode.body.user, undefined);

  const emptyKepsekBy123 = await attemptLogin('1', '123', {
    teachers: [{ code: '1', name: 'Kepala Sekolah', role: 'kepsek', password: '' }],
  });
  assert.equal(emptyKepsekBy123.body.code, 'DEFAULT_PASSWORD');

  // 2. Akun lama bersandi '123' yang masuk dengan kodenya sendiri juga ditahan
  const legacyTeacherByCode = await attemptLogin('19', '19', {
    teachers: [{ code: '19', name: 'Guru Uji', role: 'guru', password: '123' }],
  });
  assert.equal(legacyTeacherByCode.body.code, 'DEFAULT_PASSWORD');

  // 3. Teacher with custom password CANNOT be bypassed with '123' or own code
  const customBlocked = await attemptLogin('43', '123', {
    teachers: [{ code: '43', name: 'Guru Aman', role: 'guru', password: 'MyStrongPassword!99' }],
  });
  assert.equal(customBlocked.status, 401);

  const customChangedBlocked = await attemptLogin('44', '44', {
    teachers: [{ code: '44', name: 'Guru Changed', role: 'guru', password: '123', hasChangedPassword: true }],
  });
  assert.equal(customChangedBlocked.status, 401);
});
