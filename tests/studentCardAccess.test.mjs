import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { handleStudentCardRoutes, canPrintStudentCards, maskNis } from '../server/routes/studentCard.mjs';
import { generateStudentCardToken, verifyStudentCardToken } from '../server/utils/studentCardSecurity.mjs';
import { describeSegment } from '../src/components/landing/bellSegments.js';

process.env.CARD_SECRET_KEY = 'unit-test-card-access';

const STUDENT = { nis: '2324101', name: 'Budi', class_name: 'XI TKJ 1', jurusan: 'TKJ', ttl: 'Bekasi, 1 Mei 2009', photo: '/p.jpg', wa_ortu: '0812', nisn: '99', status: 'aktif' };

async function call(path, body, { session = null, student = STUDENT, left = false, approved = false, method = 'POST', scans = new Map() } = {}) {
  let out;
  const dbPool = {
    async query(sql, params) {
      if (sql.includes('INSERT INTO student_card_scans')) {
        if (scans.has(params[2])) return { rows: [] };
        scans.set(params[2], params[3]);
        return { rows: [{ id: scans.size }] };
      }
      if (sql.includes('visit_id =')) return { rows: params[1] && scans.get(params[0]) === params[1] ? [{}] : [] };
      if (sql.includes('WHERE code_id =')) return { rows: scans.has(params[0]) ? [{}] : [] };
      if (sql.includes('COUNT(*) OVER')) return { rows: scans.size ? [{ total: scans.size }] : [] };
      if (sql.includes('COUNT(*)::int AS total')) return { rows: [{ total: scans.size }] };
      if (sql.includes('siswa_keluar')) return { rows: left ? [{}] : [] };
      if (sql.includes('student_card_requests')) return { rows: approved ? [{}] : [] };
      if (sql.includes('ANY(')) return { rows: params[0].filter((n) => n === student?.nis).map((nis) => ({ nis })) };
      return { rows: student && params[1] === student.nis ? [{ payload: student }] : [] };
    },
  };
  const send = (_req, _res, status, data) => { out = { status, ...data }; };
  await handleStudentCardRoutes({ method }, {}, new URL(`http://x${path}`), {
    dbPool, send, getSession: () => session, normalizeServerRole: (r) => String(r || 'guru'),
    requireAuthenticated: () => session || (send(null, null, 403, { ok: false }), null),
    readJsonBody: async () => body, sendDatabaseError: (_a, _b, err) => { throw err; },
  });
  return out;
}
const verify = (token, options) => call('/api/student/verify', { token }, options);
const siswa = (username) => ({ role: 'siswa', username });

test('QR live menerima satu pemindaian, mengganti kode, dan menghitung scan', async () => {
  const scans = new Map();
  const options = { session: siswa(STUDENT.nis), method: 'GET', scans };
  const qr = await call('/api/student/card-live?qr=1', null, options);
  const scan = visit => call('/api/student/verify', { token: qr.token, visit }, { scans });
  const result = await Promise.all([scan('first'), scan('second')]);
  assert.equal(result.filter(item => item.ok).length, 1);
  assert.equal(result.filter(item => item.code === 'USED').length, 1);
  assert.equal(result.find(item => item.ok).student.ttl, undefined);
  const next = await call('/api/student/card-live?qr=1', null, options);
  assert.notEqual(next.token, qr.token);
  assert.equal(next.total, 1);
});

test('scan kartu fisik membuka data ringkas tanpa NIS lengkap, TTL, atau kontak', async () => {
  const res = await verify(generateStudentCardToken('2324101', 'fisik'));
  assert.equal(res.status, 200);
  assert.equal(res.access, 'scan');
  assert.deepEqual(res.student, { name: 'Budi', kelas: 'XI TKJ 1', jurusan: 'TKJ', photo: '/p.jpg', nis: '•••••01' });
});

test('link digital hanya bisa dibuka siswa pemiliknya', async () => {
  const token = generateStudentCardToken('2324101', 'digital');
  const guest = await verify(token);
  assert.equal(guest.code, 'OWNER_ONLY');
  assert.equal(guest.status, 200, 'penolakan wajar tidak boleh memicu alarm penyusupan');
  assert.equal(guest.student, undefined);
  assert.equal((await verify(token, { session: siswa('2324999') })).code, 'OWNER_ONLY');
  assert.equal((await verify(token, { session: { role: 'guru', username: '2324101' } })).code, 'OWNER_ONLY');
  const own = await verify(token, { session: siswa('2324101') });
  assert.equal(own.access, 'owner');
  assert.equal(own.student.nis, '2324101');
  assert.equal(own.student.ttl, STUDENT.ttl);
});

test('tanpa token: tamu ditolak, siswa login hanya melihat kartunya sendiri', async () => {
  assert.equal((await verify('')).code, 'SCAN_REQUIRED');
  assert.equal((await verify('', { session: { role: 'admin', username: 'admin' } })).code, 'SCAN_REQUIRED');
  assert.equal((await verify('', { session: siswa('2324101') })).student.name, 'Budi');
});

test('token rusak, siswa keluar, dan metode GET ditolak', async () => {
  const token = generateStudentCardToken('2324101', 'fisik');
  assert.equal((await verify(`${token.slice(0, -3)}AAA`)).code, 'INVALID');
  assert.equal((await verify(token, { left: true })).code, 'INACTIVE');
  assert.equal((await verify(token, { student: { ...STUDENT, status: 'Nonaktif' } })).code, 'INACTIVE');
  assert.equal((await call(`/api/student/verify?v=${token}`, null, { method: 'GET' })).status, 405);
});

test('kartu lama yang sudah tercetak tetap terbaca sampai satu tahun', () => {
  const legacy = (iat) => {
    const key = crypto.createHash('sha256').update(process.env.CARD_SECRET_KEY).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([cipher.update(JSON.stringify({ nis: '2324101', school: 'smkkg2', iat })), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
  };
  const now = Math.floor(Date.now() / 1000);
  assert.equal(verifyStudentCardToken(legacy(now - 86400)).kind, 'fisik');
  assert.equal(verifyStudentCardToken(legacy(now - 366 * 86400)).expired, true);
});

test('token cetak hanya untuk petugas berwenang atau siswa yang disetujui', async () => {
  const ask = (nis, options) => call('/api/student/card-tokens', { nis }, options);
  assert.equal((await ask(['2324101'])).status, 403);
  assert.equal((await ask(['2324101'], { session: { role: 'guru' } })).status, 403);
  assert.equal((await ask(['2324101'], { session: siswa('2324101') })).status, 403);
  assert.equal((await ask(['2324102'], { session: siswa('2324101'), approved: true })).status, 403);
  const own = await ask(['2324101'], { session: siswa('2324101'), approved: true });
  assert.equal(verifyStudentCardToken(own.tokens['2324101']).kind, 'fisik');
  const staff = await ask(['2324101', '000'], { session: { role: 'tu' } });
  assert.deepEqual(Object.keys(staff.tokens), ['2324101']);
  assert.equal(canPrintStudentCards({ role: 'guru', subrole: 'kesiswaan' }), true);
  assert.equal(canPrintStudentCards({ role: 'siswa', subrole: 'admin' }), false);
  assert.equal(maskNis('12'), '12');
});

test('keterangan jam pelajaran yang ditunjuk', () => {
  const segment = { start: 480, end: 540 };
  assert.equal(describeSegment(segment, 415), 'mulai 1 jam 5 menit lagi');
  assert.equal(describeSegment(segment, 500), 'sisa 40 menit');
  assert.equal(describeSegment(segment, 540), 'sudah selesai');
});
