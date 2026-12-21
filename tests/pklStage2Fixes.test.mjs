import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePklRoutes } from '../server/routes/pkl.mjs';
import { handleSettingsRoutes } from '../server/routes/settings.mjs';

function createMockCtx({ session, body = {}, queryImpl, clientQueryImpl, transactionStatements }) {
  const responses = [];
  const defaultQuery = async () => ({ rows: [], rowCount: 0 });
  const qFn = queryImpl || defaultQuery;
  const ctx = {
    dbPool: {
      query: async (sql, params) => {
        if (String(sql).includes('CREATE TABLE IF NOT EXISTS pkl_kunjungan_guru')) {
          return { rows: [], rowCount: 0 };
        }
        return qFn(sql, params);
      },
      connect: async () => ({
        query: async (sql, params) => {
          if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(String(sql).trim())) {
            transactionStatements?.push(sql);
            return { rows: [], rowCount: 0 };
          }
          return (clientQueryImpl || qFn)(sql, params);
        },
        release: () => {},
      }),
    },
    send: (_req, _res, status, payload) => {
      responses.push({ status, payload });
      return payload;
    },
    sendDatabaseError: (_req, _res, err) => {
      responses.push({ status: 500, payload: { ok: false, error: err.message } });
    },
    requireAuthenticated: () => session,
    getSession: () => session,
    readJsonBody: async () => body,
    readMainPayload: async () => ({}),
    isMonitoringAdmin: (role) => ['admin', 'hubin', 'waka', 'kaprog'].includes(String(role || '').toLowerCase()),
    isAdminRole: (role) => ['admin', 'superadmin'].includes(String(role || '').toLowerCase()),
  };
  return { ctx, responses };
}

test('PKL write routes block kepsek, kaprog, anggota_hubin, and non-Hubin waka while allowing sekretaris_hubin', async () => {
  const blockedSessions = [
    { role: 'kepsek', username: 'kepsek' },
    { role: 'kaprog', username: 'kaprog_tkj' },
    { role: 'guru', division: 'hubin', subrole: 'anggota_hubin', isHubin: true },
    { role: 'waka', division: 'kurikulum', subrole: 'waka_kurikulum' },
  ];

  for (const session of blockedSessions) {
    const { ctx, responses } = createMockCtx({
      session,
      body: { nama_perusahaan: 'PT Test Blocked' },
    });
    await handlePklRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/pkl/locations'), ctx);
    assert.equal(responses[0].status, 403, `Expected 403 for ${JSON.stringify(session)}`);
  }

  // sekretaris_hubin is allowed
  const sek = createMockCtx({
    session: { role: 'guru', division: 'hubin', subrole: 'sekretaris_hubin', isHubin: true },
    body: { nama_perusahaan: 'PT Mitra Hubin', alamat: 'Bekasi', kuota: 10 },
    queryImpl: async () => ({ rows: [{ id: 1, nama_perusahaan: 'PT Mitra Hubin' }], rowCount: 1 }),
  });
  await handlePklRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/pkl/locations'), sek.ctx);
  assert.equal(sek.responses[0].status, 201);
});

test('PUT /api/pkl/mutasi/:id/acc for kaprog updates acc_kaprog instead of acc_hubin and propagates rejection', async () => {
  const updatedQueries = [];
  const { ctx, responses } = createMockCtx({
    session: { role: 'kaprog', jurusan: 'TKJ', username: 'kaprog_tkj' },
    body: { status: 'rejected' },
    queryImpl: async (sql) => {
      if (sql.includes('SELECT * FROM pkl_mutasi')) {
        return { rows: [{ id: 5, nis: '242510135', final_status: 'pending', new_location_id: 22 }], rowCount: 1 };
      }
      if (sql.includes('FROM mst_students')) {
        return { rows: [{ '?column?': 1 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    clientQueryImpl: async (sql, params) => {
      updatedQueries.push({ sql, params });
      return { rows: [], rowCount: 1 };
    },
  });

  await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/mutasi/5/acc'), ctx);
  assert.equal(responses[0].status, 200);
  assert.match(updatedQueries[0].sql, /SET acc_kaprog = \$1, final_status = \$2/i);
  assert.deepEqual(updatedQueries[0].params, ['rejected', 'rejected', 5]);
});

test('final mutasi rolls back unless the destination can be activated with valid GPS', async () => {
  for (const canPlace of [false, true]) {
    const transactionStatements = [];
    const { ctx, responses } = createMockCtx({
      session: { role: 'hubin' },
      body: { status: 'acc' },
      transactionStatements,
      queryImpl: async () => ({ rows: [{ nis: 'qa-siswa', final_status: 'pending', new_location_id: 22 }] }),
      clientQueryImpl: async (sql, params) => {
        if (sql.includes('UPDATE pkl_mutasi')) {
          assert.match(sql, /COALESCE\(final_status, 'pending'\) = 'pending'/);
          return { rowCount: 1 };
        }
        assert.match(sql, /lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180/);
        assert.match(sql, /lat <> 0 OR lng <> 0/);
        assert.deepEqual(params, ['qa-siswa', 22]);
        return { rowCount: Number(canPlace) };
      },
    });
    await handlePklRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/pkl/mutasi/5/acc'), ctx);
    assert.equal(responses[0].status, canPlace ? 200 : 409);
    assert.deepEqual(transactionStatements, ['BEGIN', canPlace ? 'COMMIT' : 'ROLLBACK']);
  }
});

test('POST /api/pkl/kunjungan-guru rejects companies with NULL coordinates instead of calculating distance to (0,0)', async () => {
  const { ctx, responses } = createMockCtx({
    session: { role: 'guru', code: '11', username: 'guru11' },
    body: { location_id: 21, lat: -6.26, lng: 107.0, notes: 'Kunjungan', photo: '' },
    queryImpl: async (sql) => {
      if (sql.includes('FROM pkl_students ps')) {
        return { rows: [{ nama_perusahaan: 'PT Tanpa Koordinat', lat: null, lng: null }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  });

  await handlePklRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/pkl/kunjungan-guru'), ctx);
  assert.equal(responses[0].status, 400);
  assert.match(responses[0].payload.error, /Koordinat perusahaan belum dikonfigurasi/i);
});

test('POST /api/pkl/konfirmasi accepts students inheriting global pkl_settings dates', async () => {
  let capturedSql = '';
  const { ctx, responses } = createMockCtx({
    session: { role: 'siswa', id: 42, username: '242510135' },
    queryImpl: async (sql, params) => {
      capturedSql = sql;
      assert.equal(params[0], '242510135');
      return { rows: [{ nis: '242510135' }], rowCount: 1 };
    },
  });

  await handlePklRoutes({ method: 'POST' }, {}, new URL('http://localhost/api/pkl/konfirmasi'), ctx);
  assert.equal(responses[0].status, 200);
  assert.match(capturedSql, /COALESCE\(ps\.start_date,\s*cfg\.start_date\)/i);
});

test('PUT /api/settings/pkl allows sekretaris_hubin and blocks anggota_hubin and kepsek', async () => {
  const sek = createMockCtx({
    session: { role: 'guru', division: 'hubin', subrole: 'sekretaris_hubin', isHubin: true },
    body: { radiusMeters: 200 },
    queryImpl: async (sql, params) => {
      if (sql.includes("RETURNING data")) {
        return { rows: [{ data: { eligibleClass: 'XII', ...JSON.parse(params[0]) } }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
  });
  await handleSettingsRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/settings/pkl'), sek.ctx);
  assert.equal(sek.responses[0].status, 200);
  assert.equal(sek.responses[0].payload.data.radiusMeters, 200);

  for (const session of [
    { role: 'guru', division: 'hubin', subrole: 'anggota_hubin', isHubin: true },
    { role: 'kepsek', username: 'kepsek' },
    { role: 'kaprog', isHubin: true },
  ]) {
    const blocked = createMockCtx({ session, body: { radiusMeters: 200 } });
    await handleSettingsRoutes({ method: 'PUT' }, {}, new URL('http://localhost/api/settings/pkl'), blocked.ctx);
    assert.equal(blocked.responses[0].status, 403);
  }
});

test('approval increments the stored surat index and rejects stale or duplicate numbers', async () => {
  let index = 7;
  const approved = new Set();
  const approve = async (id, suratIndex, nomor_surat) => {
    const { ctx, responses } = createMockCtx({
      session: { role: 'hubin' },
      body: { suratIndex, nomor_surat },
      clientQueryImpl: async (sql, params) => {
        if (sql.includes('FOR UPDATE')) return { rows: [{ data: JSON.stringify({ suratNextIndex: index }) }] };
        if (sql.startsWith('SELECT 1 FROM pkl_surat_pengantar')) return { rowCount: Number(approved.has(params[0])) };
        if (sql.startsWith('UPDATE pkl_surat_pengantar')) {
          approved.add(params[0]);
          return { rowCount: 1 };
        }
        if (sql.startsWith('UPDATE app_data')) index = JSON.parse(params[0]).suratNextIndex;
        return { rowCount: 0 };
      },
    });
    await handlePklRoutes({ method: 'PUT' }, {}, new URL(`http://localhost/api/pkl/surat-pengantar/${id}/acc`), ctx);
    return responses[0];
  };
  assert.equal((await approve(1, 7, '007/PKL')).payload.suratNextIndex, 8);
  const stale = await approve(2, 7, '008/PKL');
  assert.equal(stale.status, 409);
  assert.equal(stale.payload.suratNextIndex, 8);
  assert.equal((await approve(2, 8, '007/PKL')).status, 409);
  assert.equal(index, 8);
  assert.deepEqual([...approved], ['007/PKL']);
});
