import { CARD_KIND, generateStudentCardToken, verifyStudentCardToken } from '../utils/studentCardSecurity.mjs';

// Peran yang punya menu Kartu Pelajar dan boleh membuat QR untuk kartu fisik.
const CARD_PRINT_ROLES = new Set([
  'admin', 'superadmin', 'super_admin', 'tu', 'tata_usaha', 'sekretaris_tu', 'kepsek',
  'kesiswaan', 'waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis',
]);

const clean = (value) => String(value ?? '').trim();
const lower = (value) => clean(value).toLowerCase();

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
      let kind = CARD_KIND.DIGITAL;
      if (token) {
        const checked = verifyStudentCardToken(token);
        if (!checked.valid) {
          // 403 hanya untuk kode palsu; penolakan wajar memakai 200 agar tidak dihitung sebagai percobaan pembobolan.
          send(req, res, checked.expired ? 200 : 403, { ok: false, code: checked.expired ? 'EXPIRED' : 'INVALID', message: checked.expired ? checked.error : 'Kode kartu ini tidak dikenali.' });
          return true;
        }
        targetNis = checked.nis;
        kind = checked.kind;
      }
      if (!targetNis) {
        send(req, res, 400, { ok: false, code: 'SCAN_REQUIRED', message: 'Scan QR di kartu fisik, atau login sebagai siswa pemilik kartu.' });
        return true;
      }

      const isOwner = Boolean(ownNis) && ownNis === lower(targetNis);
      if (kind === CARD_KIND.DIGITAL && !isOwner) {
        send(req, res, 200, { ok: false, code: 'OWNER_ONLY', message: 'Kartu digital hanya bisa dibuka oleh siswa pemiliknya. Untuk pemeriksaan, scan QR di kartu fisik.' });
        return true;
      }

      const student = await findStudent(dbPool, targetNis);
      const inactive = student && (student.isActive === false || ['nonaktif', 'keluar', 'lulus'].includes(lower(student.status)));
      if (!student || inactive || await hasLeftSchool(dbPool, targetNis)) {
        send(req, res, 404, { ok: false, code: 'INACTIVE', message: 'Kartu ini sudah tidak aktif.' });
        return true;
      }
      send(req, res, 200, { ok: true, access: isOwner ? 'owner' : 'scan', student: studentCardView(student, isOwner) });
    } catch (err) {
      console.error('Verify Error:', err);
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
