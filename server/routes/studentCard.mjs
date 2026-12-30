import crypto from 'node:crypto';
import { CARD_KIND, LIVE_TOKEN_SECONDS, generateStudentCardToken, verifyStudentCardToken } from '../utils/studentCardSecurity.mjs';

// Peran yang punya menu Kartu Pelajar dan boleh membuat QR untuk kartu fisik.
const CARD_PRINT_ROLES = new Set([
  'admin', 'superadmin', 'super_admin', 'tu', 'tata_usaha', 'sekretaris_tu', 'kepsek',
  'kesiswaan', 'waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis',
]);

const clean = (value) => String(value ?? '').trim();
const lower = (value) => clean(value).toLowerCase();
const isActiveCardStudent = (student) => Boolean(student && student.isActive !== false &&
  student.is_active !== false && !['nonaktif', 'keluar', 'lulus'].includes(lower(student.status)));

export function canPrintStudentCards(session) {
  if (!session) return false;
  if (session.isSuperAdmin || session.isAdmin) return true;
  const roles = [session.role, session.subrole, session.division].map(lower);
  if (roles[0] === 'siswa') return false;
  return roles[0].startsWith('custom_') || roles.some((role) => CARD_PRINT_ROLES.has(role));
}

/** NIS adalah username siswa, jadi pemindai hanya melihat dua angka terakhir. */
export function maskNis(nis) {
  const text = clean(nis);
  return text.length <= 2 ? text : `${'•'.repeat(text.length - 2)}${text.slice(-2)}`;
}

/** Pemilik melihat data lengkap; pemindai kartu hanya yang perlu untuk mencocokkan orangnya. */
export function studentCardView(student, isOwner) {
  const view = {
    name: student.name || student.namaSiswa || student.nama || '',
    kelas: student.class_name || student.kelas || '',
    jurusan: student.major || student.jurusan || '',
    photo: student.photo || student.foto || '',
    nis: isOwner ? clean(student.nis) : maskNis(student.nis),
  };
  if (isOwner) view.ttl = student.ttl || '';
  return view;
}

async function findStudent(dbPool, nis) {
  const { rows } = await dbPool.query(
    "SELECT payload FROM mst_students WHERE id = $1 OR id = $2 OR LOWER(payload->>'nis') = $2 LIMIT 1",
    [clean(nis), lower(nis)],
  );
  const raw = rows[0]?.payload;
  return typeof raw === 'string' ? JSON.parse(raw) : raw || null;
}

async function hasLeftSchool(dbPool, nis) {
  const { rows } = await dbPool.query(
    'SELECT 1 FROM siswa_keluar WHERE LOWER(TRIM(nis::text)) = $1 AND deleted_at IS NULL LIMIT 1',
    [lower(nis)],
  );
  return rows.length > 0;
}

export async function ensureCardScanTable(dbPool) {
  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS student_card_scans (
      id BIGSERIAL PRIMARY KEY,
      nis VARCHAR(50) NOT NULL,
      kind VARCHAR(10) NOT NULL,
      code_id VARCHAR(200) UNIQUE NOT NULL,
      visit_id VARCHAR(64) NOT NULL DEFAULT '',
      device VARCHAR(40) NOT NULL DEFAULT '',
      ip VARCHAR(64) NOT NULL DEFAULT '',
      scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_student_card_scans_nis ON student_card_scans (nis, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_student_card_scans_time ON student_card_scans (scanned_at DESC);
    DELETE FROM student_card_scans WHERE scanned_at < NOW() - INTERVAL '1 year';
  `);
}

export function deviceLabel(userAgent) {
  const ua = String(userAgent || '');
  if (/iPhone|iPad/i.test(ua)) return 'iPhone atau iPad';
  if (/Android/i.test(ua)) return 'HP Android';
  if (/Windows/i.test(ua)) return 'Komputer Windows';
  if (/Macintosh/i.test(ua)) return 'Komputer Mac';
  return 'Perangkat lain';
}

/**
 * Catat satu scan. Kode live hanya bisa dicatat sekali (code_id unik), jadi dua orang yang memindai
 * bersamaan tetap hanya satu yang lolos. Permintaan ulang dari halaman yang sama (koneksi putus lalu
 * "Coba lagi") dikenali lewat visitId dan tidak dihitung dua kali.
 * @returns {Promise<number>} urutan scan untuk siswa ini, atau 0 bila kode sudah dipakai orang lain
 */
async function recordScan(dbPool, { nis, checked, visitId, device }) {
  const isLive = checked.kind === CARD_KIND.LIVE;
  const codeId = isLive
    ? `l:${checked.id}`
    : `f:${lower(nis)}:${visitId || crypto.randomUUID()}:${Math.floor(Date.now() / 600000)}`;
  const inserted = await dbPool.query(
    `INSERT INTO student_card_scans (nis, kind, code_id, visit_id, device)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT (code_id) DO NOTHING RETURNING id`,
    [lower(nis), checked.kind, codeId, visitId, device],
  );
  if (inserted.rows.length === 0 && isLive) {
    const same = await dbPool.query("SELECT 1 FROM student_card_scans WHERE code_id = $1 AND visit_id = $2 AND visit_id <> ''", [codeId, visitId]);
    if (same.rows.length === 0) return 0;
  }
  const { rows } = await dbPool.query("SELECT COUNT(*)::int AS total FROM student_card_scans WHERE nis = $1 AND scanned_at >= NOW() - INTERVAL '1 year'", [lower(nis)]);
  return Math.max(1, rows[0]?.total || 0);
}

// QR live terakhir tiap siswa. Cukup di memori: setelah server restart siswa langsung mendapat kode baru.
const liveCodes = new Map();
const LIVE_ROTATE_MS = LIVE_TOKEN_SECONDS * 1000;

async function currentLiveCode(dbPool, nis) {
  const now = Date.now();
  const key = lower(nis);
  const existing = liveCodes.get(key);
  if (existing && now - existing.at < LIVE_ROTATE_MS) {
    const used = await dbPool.query('SELECT 1 FROM student_card_scans WHERE code_id = $1', [`l:${existing.id}`]);
    if (liveCodes.get(key) !== existing) return liveCodes.get(key);
    if (used.rows.length === 0) return existing;
  }
  const token = generateStudentCardToken(nis, CARD_KIND.LIVE);
  const { id, iat } = verifyStudentCardToken(token);
  const code = { token, id, at: iat * 1000 };
  liveCodes.set(key, code);
  if (liveCodes.size > 2000) {
    for (const [item, value] of liveCodes) if (now - value.at > LIVE_TOKEN_SECONDS * 1000) liveCodes.delete(item);
  }
  return code;
}

export async function handleStudentCardRoutes(req, res, url, ctx) {
  const { dbPool, send, getSession, requireAuthenticated, normalizeServerRole, readJsonBody, sendDatabaseError } = ctx;

  // POST agar token tidak ikut tercatat di log akses maupun riwayat browser.
  if (url.pathname === '/api/student/verify') {
    if (req.method !== 'POST') {
      send(req, res, 405, { ok: false, code: 'METHOD', message: 'Versi halaman ini sudah lama. Muat ulang, lalu scan lagi kartunya.' });
      return true;
    }
    try {
      const body = await readJsonBody(req);
      const token = clean(body?.token).slice(0, 600);
      const session = getSession(req);
      const ownNis = session && normalizeServerRole(session.role) === 'siswa' ? lower(session.username || session.id) : '';

      let targetNis = ownNis;
      let checked = null;
      if (token) {
        checked = verifyStudentCardToken(token);
        if (!checked.valid) {
          // 403 hanya untuk kode palsu; penolakan wajar memakai 200 agar tidak dihitung sebagai percobaan pembobolan.
          send(req, res, checked.expired ? 200 : 403, { ok: false, code: !checked.expired ? 'INVALID' : checked.kind === CARD_KIND.LIVE ? 'USED' : 'EXPIRED', message: checked.kind === CARD_KIND.LIVE ? 'QR di HP siswa cepat berganti. Minta siswa menunjukkan QR yang sekarang, lalu scan lagi.' : checked.expired ? checked.error : 'Kode kartu ini tidak dikenali.' });
          return true;
        }
        targetNis = checked.nis;
      }
      if (!targetNis) {
        send(req, res, 400, { ok: false, code: 'SCAN_REQUIRED', message: 'Scan QR di kartu fisik, atau login sebagai siswa pemilik kartu.' });
        return true;
      }

      const isOwner = Boolean(ownNis) && ownNis === lower(targetNis);
      if (checked?.kind === CARD_KIND.DIGITAL && !isOwner) {
        send(req, res, 200, { ok: false, code: 'OWNER_ONLY', message: 'QR ini hanya untuk siswa pemilik kartu. Untuk memeriksa, minta siswa menekan "Tunjukkan QR" atau scan kartu fisiknya.' });
        return true;
      }

      const student = await findStudent(dbPool, targetNis);
      if (!isActiveCardStudent(student) || await hasLeftSchool(dbPool, targetNis)) {
        send(req, res, 404, { ok: false, code: 'INACTIVE', message: 'Kartu ini sudah tidak aktif.' });
        return true;
      }
      let scanCount;
      if (!isOwner || checked?.kind === CARD_KIND.LIVE) {
        scanCount = await recordScan(dbPool, {
          nis: targetNis,
          checked,
          visitId: clean(body?.visit).slice(0, 64),
          device: deviceLabel(req.headers?.['user-agent']),
        });
        if (!scanCount) {
          send(req, res, 200, { ok: false, code: 'USED', message: 'QR ini sudah dipakai sekali. Minta siswa menunjukkan QR yang baru, lalu scan lagi.' });
          return true;
        }
      }
      send(req, res, 200, { ok: true, scanCount, access: isOwner ? 'owner' : 'scan', student: studentCardView(student, isOwner) });
    } catch (err) {
      console.error('Verify Error:', err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // QR live + riwayat scan milik siswa yang sedang login. Dipanggil berkala selama QR ditampilkan.
  if (url.pathname === '/api/student/card-live' && req.method === 'GET') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    const nis = clean(session.username || session.id);
    if (normalizeServerRole(session.role) !== 'siswa' || !nis) {
      send(req, res, 403, { ok: false, error: 'QR kartu hanya untuk akun siswa.' });
      return true;
    }
    try {
      const wantsQr = url.searchParams.get('qr') === '1';
      if (wantsQr) {
        const student = await findStudent(dbPool, nis);
        if (!isActiveCardStudent(student) || await hasLeftSchool(dbPool, nis)) {
          send(req, res, 404, { ok: false, error: 'Kartu ini sudah tidak aktif.' });
          return true;
        }
      }
      const { rows } = await dbPool.query(
        "SELECT id, kind, device, scanned_at, COUNT(*) OVER()::int AS total FROM student_card_scans WHERE nis = $1 AND scanned_at >= NOW() - INTERVAL '1 year' ORDER BY scanned_at DESC, id DESC LIMIT 20",
        [lower(nis)],
      );
      const code = wantsQr ? await currentLiveCode(dbPool, nis) : null;
      send(req, res, 200, {
        ok: true,
        token: code?.token || '',
        expiresIn: code ? Math.max(1, Math.ceil((code.at + LIVE_ROTATE_MS - Date.now()) / 1000)) : 0,
        total: rows[0]?.total || 0,
        scans: rows.map(({ id, kind, device, scanned_at }) => ({ id, kind, device, at: scanned_at })),
      });
    } catch (err) {
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // Riwayat scan semua kartu untuk petugas kartu pelajar.
  if (url.pathname === '/api/student/card-scans' && req.method === 'GET') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    if (!canPrintStudentCards(session)) {
      send(req, res, 403, { ok: false, error: 'Akun ini tidak punya izin melihat riwayat scan.' });
      return true;
    }
    try {
      const search = clean(url.searchParams.get('q')).slice(0, 80);
      const [list, stats] = await Promise.all([
        dbPool.query(
          `SELECT s.id, s.nis, s.kind, s.device, s.scanned_at AS at, s.total,
                  COALESCE(m.payload->>'name', m.payload->>'namaSiswa', '') AS name,
                  COALESCE(m.payload->>'class_name', m.payload->>'kelas', '') AS kelas
             FROM (SELECT *, COUNT(*) OVER (PARTITION BY nis)::int AS total FROM student_card_scans
                    WHERE scanned_at >= NOW() - INTERVAL '1 year') s
             LEFT JOIN mst_students m ON m.id = s.nis
            WHERE $1 = '' OR s.nis ILIKE '%' || $1 || '%' OR m.payload->>'name' ILIKE '%' || $1 || '%'
            ORDER BY s.scanned_at DESC LIMIT 200`,
          [search],
        ),
        dbPool.query(
          `SELECT COUNT(*)::int AS total, COUNT(DISTINCT nis)::int AS students,
                  COUNT(*) FILTER (WHERE (scanned_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date)::int AS today
             FROM student_card_scans WHERE scanned_at >= NOW() - INTERVAL '1 year'`,
        ),
      ]);
      send(req, res, 200, { ok: true, scans: list.rows, stats: stats.rows[0] });
    } catch (err) {
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // Token QR untuk dicetak. Petugas: banyak siswa sekaligus. Siswa: hanya miliknya, setelah pengajuannya disetujui.
  if (url.pathname === '/api/student/card-tokens' && req.method === 'POST') {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    try {
      const body = await readJsonBody(req);
      const requested = [...new Set((Array.isArray(body?.nis) ? body.nis : []).map(clean).filter(Boolean))].slice(0, 500);
      if (requested.length === 0) {
        send(req, res, 400, { ok: false, error: 'NIS wajib diisi.' });
        return true;
      }
      if (normalizeServerRole(session.role) === 'siswa') {
        const ownNis = lower(session.username || session.id);
        if (requested.some((nis) => lower(nis) !== ownNis)) {
          send(req, res, 403, { ok: false, error: 'Siswa hanya bisa mencetak kartunya sendiri.' });
          return true;
        }
        const approved = await dbPool.query(
          "SELECT 1 FROM student_card_requests WHERE LOWER(nis) = $1 AND status IN ('disetujui', 'selesai') LIMIT 1",
          [ownNis],
        );
        if (approved.rows.length === 0) {
          send(req, res, 403, { ok: false, error: 'Kartu bisa dicetak setelah pengajuan disetujui Tata Usaha.' });
          return true;
        }
      } else if (!canPrintStudentCards(session)) {
        send(req, res, 403, { ok: false, error: 'Akun ini tidak punya izin mencetak kartu pelajar.' });
        return true;
      }
      const { rows } = await dbPool.query(
        "SELECT payload->>'nis' AS nis FROM mst_students WHERE LOWER(payload->>'nis') = ANY($1::text[])",
        [requested.map(lower)],
      );
      const known = new Set(rows.map((row) => lower(row.nis)));
      const tokens = {};
      for (const nis of requested) if (known.has(lower(nis))) tokens[nis] = generateStudentCardToken(nis, CARD_KIND.FISIK);
      send(req, res, 200, { ok: true, tokens });
    } catch (err) {
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  return false;
}
