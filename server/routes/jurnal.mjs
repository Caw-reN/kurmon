import { getSchoolDate } from '../../src/utils/schoolDate.js';
import { loadNisResolver } from '../utils/studentNis.mjs';
import { getAcademicDayStatus } from '../../src/utils/academicCalendar.js';
import { buildKbmTeacherSchedule, getKbmPeriodDates, getKbmSlots, getKbmWeekday, selectKbmScheduleVersion } from '../../src/utils/principalKbmJournals.js';
import { loadKbmScheduleVersions, parseStoredData } from '../utils/kbmScheduleHistory.mjs';
import { randomUUID } from 'node:crypto';

function validLateEntry(body) {
  if (!body || typeof body !== 'object') return false;
  const date = String(body.tanggal || '');
  const material = String(body.materi || '').trim();
  const activity = String(body.kegiatan || '').trim();
  return getKbmPeriodDates(date, date).length > 0 && date < getSchoolDate() && material && activity
    && material.length <= 4000 && activity.length <= 8000
    && typeof body.kelas === 'string' && typeof body.mapel === 'string' && body.kelas.trim() && body.mapel.trim();
}

async function loadLateJournalContext(db, start, end) {
  const [raw, versions, teacherRows] = await Promise.all([
    db.query("SELECT data FROM app_data WHERE store_key = 'main_store'"),
    loadKbmScheduleVersions(db, start, end),
    db.query('SELECT id, payload FROM mst_teachers'),
  ]);
  return {
    current: parseStoredData(raw.rows[0]?.data),
    versions,
    teachers: teacherRows.rows.map(row => ({ id: row.id, ...parseStoredData(row.payload) })),
  };
}

const normalizeTeacherCode = value => String(value ?? '').trim().toLowerCase();
function isOwnScheduledTeacher(teacher, session) {
  const code = normalizeTeacherCode(session?.code);
  const id = normalizeTeacherCode(session?.id);
  return code ? normalizeTeacherCode(teacher.code) === code
    : Boolean(id && [teacher.id, teacher.code].some(value => normalizeTeacherCode(value) === id));
}

async function saveLateEntry(dbPool, { current, versions, teachers }, body, session, ownOnly = false) {
  const date = String(body.tanggal || '');
  const material = String(body.materi || '').trim();
  const activity = String(body.kegiatan || '').trim();
  const snapshot = selectKbmScheduleVersion(versions, date) || current;
  const code = String(body.kode || '').trim().toLowerCase();
  const teacher = buildKbmTeacherSchedule({
    teachers,
    schedule: snapshot.schedule || [], slots: getKbmSlots(snapshot.timeSlots?.[getKbmWeekday(date)]),
    kbmDate: date, academicCalendar: current.academicCalendar || [], calendarCategories: current.calendarCategories || [],
  }).find(item => ownOnly ? isOwnScheduledTeacher(item, session)
    : [item.code, item.id].some(identifier => normalizeTeacherCode(identifier) === code));
  const group = [...(teacher?.journalGroups.values() || [])].find(item => item.className === body.kelas && item.subject === body.mapel);
  if (!group) return { status: 'invalid', message: 'Sesi tidak cocok dengan jadwal dan kalender.' };
  const storedCode = ownOnly ? String(body.kode).trim() : String(teacher.code);
  const aliases = [storedCode, teacher.code, teacher.id].filter(Boolean).map(value => String(value).trim().toLowerCase());
  const periods = [...group.periods].sort((a, b) => a - b);
  const client = await dbPool.connect();
  let inserted;
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE jurnal_harian_guru IN SHARE ROW EXCLUSIVE MODE');
    inserted = await client.query(`
      INSERT INTO jurnal_harian_guru (teacher_code, teacher_name, tanggal, kelas, mapel, jam_ke, slot_label,
        materi_pokok, kegiatan_pembelajaran, catatan, submitted_at)
      SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta'
      WHERE NOT EXISTS (
        SELECT 1 FROM jurnal_harian_guru
        WHERE LOWER(TRIM(teacher_code)) = ANY($12::text[]) AND tanggal = $3
          AND LOWER(TRIM(kelas)) = LOWER(TRIM($4)) AND LOWER(TRIM(mapel)) = LOWER(TRIM($5)) AND jam_ke = ANY($11::int[])
      ) RETURNING id
    `, [storedCode, teacher.name, date, group.className, group.subject, periods[0], `Jam ${periods.join(', ')}`,
      material, activity, ownOnly ? 'Entri susulan melalui isi massal.' : `Entri susulan oleh ${session.name || session.username || 'pengelola'}.`, periods, aliases]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  if (!inserted.rowCount) return { status: 'duplicate', message: 'Jurnal sesi ini sudah tercatat.' };
  return { status: 'saved', id: inserted.rows[0].id };
}

const findJournalExemption = (date, className, payload = {}) => {
  const events = Array.isArray(payload.academicCalendar) ? payload.academicCalendar : [];
  const categories = Array.isArray(payload.calendarCategories) ? payload.calendarCategories : [];
  const status = getAcademicDayStatus(date, events, categories, className);
  return status?.exemptJournal ? status.event : null;
};
/**
 * server/routes/jurnal.mjs
 * 
 * API routes untuk:
 * 1. Jurnal Harian Guru (KBM) — /api/jurnal/harian
 * 2. Catatan Wali Kelas — /api/kesiswaan/catatan-walikelas
 * 3. Absensi Kelas KBM (read-only preview) — /api/kedisiplinan/absensi-kelas
 */

export async function handleJurnalRoutes(req, res, url, ctx) {
  const { dbPool, send, sendDatabaseError, requireAuthenticated, getSession, readJsonBody, logAudit } = ctx;

  // === JURNAL HARIAN GURU ===
  if (url.pathname.startsWith('/api/jurnal/')) {
    if (!requireAuthenticated(req, res)) return;
    const session = getSession(req);
    const sessionRole = String(session?.role || '').toLowerCase();
    const sessionSubrole = String(session?.subrole || '').toLowerCase();
    const sessionDivision = String(session?.division || '').toLowerCase();
    const isCurriculumManager = ['admin', 'superadmin', 'super_admin', 'waka', 'waka_kurikulum', 'kurikulum', 'kepsek'].includes(sessionRole) ||
      sessionRole.includes('admin') ||
      sessionSubrole.includes('kurikulum') ||
      sessionDivision.includes('kurikulum') ||
      Boolean(session?.isSuperAdmin) ||
      Boolean(session?.isAdmin);
    const isTeacher = ['guru', 'teacher', 'walas', 'walikelas'].includes(sessionRole) || sessionRole.includes('guru');
    if (!isCurriculumManager && !isTeacher) {
      send(req, res, 403, { ok: false, error: 'Akses jurnal mengajar hanya untuk guru dan pengelola kurikulum.' });
      return true;
    }

    try {
      if (url.pathname === '/api/jurnal/isi-massal' && req.method === 'GET') {
        const identity = String(session?.code || session?.id || '').trim().toLowerCase();
        if (!isTeacher || !identity) return send(req, res, 403, { ok: false, error: 'Isi massal tersedia untuk akun guru terjadwal.' });
        const start = url.searchParams.get('start') || '';
        const end = url.searchParams.get('end') || '';
        const dates = getKbmPeriodDates(start, end);
        if (!dates.length || end >= getSchoolDate()) return send(req, res, 400, { ok: false, error: 'Pilih rentang tanggal lampau yang valid.' });
        const { current, versions, teachers } = await loadLateJournalContext(dbPool, start, end);
        const teacher = teachers.find(item => isOwnScheduledTeacher(item, session));
        const codes = [identity, teacher?.code, teacher?.id].filter(Boolean).map(value => String(value).trim().toLowerCase());
        const result = await dbPool.query(`
          SELECT id, teacher_code, kelas, mapel, jam_ke, TO_CHAR(tanggal,'YYYY-MM-DD') AS tanggal,
            TO_CHAR(submitted_at,'YYYY-MM-DD"T"HH24:MI:SS') AS submitted_at
          FROM jurnal_harian_guru WHERE LOWER(TRIM(teacher_code)) = ANY($1::text[])
            AND tanggal BETWEEN $2 AND $3 ORDER BY tanggal DESC, jam_ke, id
        `, [codes, start, end]);
        const journals = result.rows;
        const candidates = dates.slice().reverse().flatMap(date => {
          const snapshot = selectKbmScheduleVersion(versions, date) || current;
          const items = buildKbmTeacherSchedule({
            teachers, schedule: snapshot.schedule || [], slots: getKbmSlots(snapshot.timeSlots?.[getKbmWeekday(date)]),
            kbmDate: date, academicCalendar: current.academicCalendar || [], calendarCategories: current.calendarCategories || [],
            journals: journals.filter(row => row.tanggal === date),
          }).find(item => isOwnScheduledTeacher(item, session));
          return [...(items?.journalGroups.values() || [])].filter(group => !group.journal).map(group => ({
            tanggal: date, kelas: group.className, mapel: group.subject, jam: [...group.periods].sort((a, b) => a - b),
          }));
        });
        return send(req, res, 200, { ok: true, data: {
          candidates,
          late: journals.filter(row => row.submitted_at && row.submitted_at.slice(0, 10) > row.tanggal),
        } });
      }
      if (url.pathname === '/api/jurnal/isi-massal' && req.method === 'POST') {
        const code = String(session?.code || session?.id || '').trim();
        if (!isTeacher || !code) return send(req, res, 403, { ok: false, error: 'Isi massal tersedia untuk akun guru terjadwal.' });
        const body = await readJsonBody(req);
        const entries = body?.entries;
        if (!Array.isArray(entries) || !entries.length || entries.length > 20 ||
            entries.some(entry => !validLateEntry(entry)) || new Set(entries.map(entry => entry.mapel.trim().toLowerCase())).size !== 1) {
          return send(req, res, 400, { ok: false, error: 'Pilih 1?20 sesi lampau untuk mapel yang sama dan lengkapi setiap isian.' });
        }
        const dates = entries.map(entry => entry.tanggal).sort();
        if (!getKbmPeriodDates(dates[0], dates.at(-1)).length) return send(req, res, 400, { ok: false, error: 'Rentang sesi maksimal 31 hari.' });
        const context = await loadLateJournalContext(dbPool, dates[0], dates.at(-1));
        const results = [];
        for (const entry of entries) {
          try {
            results.push(await saveLateEntry(dbPool, context, { ...entry, kode: code }, session, true));
          } catch (error) {
            console.error('Gagal menyimpan jurnal susulan:', error.message);
            results.push({ status: 'error', message: 'Sesi gagal disimpan. Coba lagi.' });
          }
        }
        const saved = results.filter(result => result.status === 'saved').length;
        if (saved) await logAudit?.(dbPool, session, req, 'INSERT', 'jurnal_harian_guru', `Isi massal ${saved} jurnal susulan milik sendiri`);
        return send(req, res, 200, { ok: true, data: results });
      }
      if (['/api/jurnal/versi-jadwal', '/api/jurnal/tindak-lanjut', '/api/jurnal/isi-cepat'].includes(url.pathname)) {
        const manager = ['kepsek', 'admin', 'superadmin', 'super_admin', 'kurikulum', 'waka_kurikulum'].includes(sessionRole)
          || (sessionRole === 'waka' && sessionDivision === 'kurikulum');
        if (!manager) return send(req, res, 403, { ok: false, error: 'Akses pengelola diperlukan.' });
        if (url.pathname === '/api/jurnal/versi-jadwal' && req.method === 'GET') {
          const start = url.searchParams.get('start') || '';
          const end = url.searchParams.get('end') || '';
          if (!getKbmPeriodDates(start, end).length) return send(req, res, 400, { ok: false, error: 'Rentang tanggal tidak valid.' });
          return send(req, res, 200, { ok: true, data: await loadKbmScheduleVersions(dbPool, start, end) });
        }
        if (url.pathname === '/api/jurnal/tindak-lanjut' && req.method === 'GET') {
          const { rows } = await dbPool.query("SELECT data FROM app_data WHERE store_key LIKE 'kbm_task:%' ORDER BY updated_at DESC");
          return send(req, res, 200, { ok: true, data: rows.map(row => parseStoredData(row.data)) });
        }
        if (url.pathname === '/api/jurnal/tindak-lanjut' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const title = String(body.title || '').trim();
          const owner = String(body.owner || '').trim();
          const due = String(body.due || '');
          if (!title || title.length > 240 || !owner || owner.length > 120 || !getKbmPeriodDates(due, due).length ||
              (body.id && !/^[a-f0-9-]{36}$/.test(body.id))) {
            return send(req, res, 400, { ok: false, error: 'Isi judul, penanggung jawab, dan tenggat yang valid.' });
          }
          const task = { id: body.id || randomUUID(), title, owner, due, done: body.done === true, updatedAt: new Date().toISOString() };
          const key = 'kbm_task:' + task.id;
          const write = body.id
            ? await dbPool.query("UPDATE app_data SET data = $2, updated_at = CURRENT_TIMESTAMP WHERE store_key = $1 AND data::jsonb->>'updatedAt' = $3", [key, JSON.stringify(task), body.updatedAt || ''])
            : await dbPool.query("INSERT INTO app_data (store_key, data) VALUES ($1, $2)", [key, JSON.stringify(task)]);
          if (!write.rowCount) return send(req, res, 409, { ok: false, error: 'Tugas telah berubah. Muat ulang daftar tugas.' });
          await logAudit?.(dbPool, session, req, 'UPDATE', 'kbm_follow_up', 'Menyimpan tindak lanjut akademik', task.id);
          return send(req, res, 200, { ok: true, data: task });
        }
        if (url.pathname === '/api/jurnal/isi-cepat' && req.method === 'POST') {
          const body = await readJsonBody(req);
          if (!validLateEntry(body)) return send(req, res, 400, { ok: false, error: 'Pilih sesi lampau dan isi materi serta kegiatan.' });
          const context = await loadLateJournalContext(dbPool, body.tanggal, body.tanggal);
          const result = await saveLateEntry(dbPool, context, { ...body, kode: body.kode }, session);
          if (result.status !== 'saved') return send(req, res, 409, { ok: false, error: result.message });
          await logAudit?.(dbPool, session, req, 'INSERT', 'jurnal_harian_guru', 'Mengisi jurnal KBM susulan', String(result.id));
          return send(req, res, 200, { ok: true });
        }
        return send(req, res, 405, { ok: false, error: 'Metode tidak didukung.' });
      }
      // GET /api/jurnal/harian — daftar jurnal (guru: milik sendiri; kurikulum/admin: semua)
      if (req.method === 'GET' && url.pathname === '/api/jurnal/harian') {
        const isKurikulum = isCurriculumManager;
        const filterDate = url.searchParams.get('tanggal') || '';
        const filterTeacher = url.searchParams.get('teacher_code') || '';
        const filterKelas = url.searchParams.get('kelas') || '';
        const filterMonth = url.searchParams.get('bulan') || '';
        const startDate = url.searchParams.get('start_date') || '';
        const endDate = url.searchParams.get('end_date') || '';
        const filterSemester = (url.searchParams.get('semester') || '').toLowerCase(); // 'ganjil' | 'genap' | '1' | '2'
        const filterYear = parseInt(url.searchParams.get('tahun') || new Date().getFullYear(), 10);

        let query = `
          SELECT 
            j.*,
            TO_CHAR(j.tanggal, 'YYYY-MM-DD') as tanggal,
            CASE WHEN j.submitted_at IS NOT NULL THEN TO_CHAR(j.submitted_at, 'YYYY-MM-DD"T"HH24:MI:SS') ELSE NULL END as submitted_at,
            CASE WHEN j.created_at IS NOT NULL THEN TO_CHAR(j.created_at, 'YYYY-MM-DD"T"HH24:MI:SS') ELSE NULL END as created_at
          FROM jurnal_harian_guru j 
          WHERE 1=1
        `;
        const params = [];

        const isRekapKelas = url.searchParams.get('mode') === 'rekap_kelas' || 
                             url.searchParams.get('scope') === 'kelas' || 
                             url.searchParams.get('rekap_kelas') === 'true';

        if (isRekapKelas && filterKelas && isKurikulum) {
          // Rekapan Jurnal Kelas: Boleh melihat seluruh guru di kelas tersebut
          if (filterTeacher) {
            params.push(filterTeacher);
            query += ` AND j.teacher_code = $${params.length}`;
          }
        } else if (!isKurikulum) {
          // Guru hanya lihat milik sendiri dalam tampilan jurnal pribadinya
          params.push(session?.code || session?.id || '');
          query += ` AND j.teacher_code = $${params.length}`;
        } else if (filterTeacher) {
          params.push(filterTeacher);
          query += ` AND j.teacher_code = $${params.length}`;
        }

        if (filterDate) {
          params.push(filterDate);
          query += ` AND j.tanggal = $${params.length}`;
        } else if (startDate && endDate) {
          params.push(startDate, endDate);
          query += ` AND j.tanggal >= $${params.length - 1} AND j.tanggal <= $${params.length}`;
        } else if (filterSemester === 'ganjil' || filterSemester === '1') {
          params.push(`${filterYear}-07-01`, `${filterYear}-12-31`);
          query += ` AND j.tanggal >= $${params.length - 1} AND j.tanggal <= $${params.length}`;
        } else if (filterSemester === 'genap' || filterSemester === '2') {
          // Semester Genap: Jan - Jun tahun BERIKUTNYA dari TA (TA 2025/2026 → Genap = 2026)
          const genapYear = filterYear + 1;
          params.push(`${genapYear}-01-01`, `${genapYear}-06-30`);
          query += ` AND j.tanggal >= $${params.length - 1} AND j.tanggal <= $${params.length}`;
        }

        if (filterMonth) {
          // BUG-06 FIX: Hanya terapkan filterMonth jika TIDAK ada filterSemester yang aktif
          // Keduanya tidak boleh diterapkan bersamaan karena akan menghasilkan kondisi tanggal bertentangan
          const semesterActive = filterSemester === 'ganjil' || filterSemester === '1' ||
                                  filterSemester === 'genap' || filterSemester === '2';
          if (!semesterActive && !startDate && !endDate) {
            // format: YYYY-MM
            params.push(filterMonth + '%');
            query += ` AND j.tanggal::text LIKE $${params.length}`;
          }
        }
        if (filterKelas) {
          params.push(filterKelas.trim());
          query += ` AND (LOWER(TRIM(j.kelas)) = LOWER(TRIM($${params.length})) OR j.kelas = $${params.length})`;
        }

        const sortDir = (url.searchParams.get('sort') || (isRekapKelas ? 'asc' : 'desc')).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        query += ` ORDER BY j.tanggal ${sortDir}, j.jam_ke ASC, j.id ASC`;

        // Limit di-cap maksimum 2000 baris untuk keamanan performa server dan kelengkapan 1 semester
        const rawLimit = url.searchParams.get('limit');
        const maxLimit = isRekapKelas ? 2000 : 500;
        const limit = rawLimit === 'all' ? maxLimit : Math.min(parseInt(rawLimit || (isRekapKelas ? '500' : '50'), 10), maxLimit);
        // SEC-D FIX: Cap offset untuk cegah DoS via huge offset (e.g. ?offset=999999999)
        const offset = Math.min(Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10)), 50000);
        query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(limit, offset);

        const { rows } = await dbPool.query(query, params);
        send(req, res, 200, { ok: true, data: rows, total: rows.length });
        return;
      }

      // GET /api/jurnal/classes-summary — ringkasan keaktifan jurnal per kelas
      if (req.method === 'GET' && url.pathname === '/api/jurnal/classes-summary') {
        if (!isCurriculumManager) {
          send(req, res, 403, { ok: false, error: 'Ringkasan lintas kelas hanya untuk pengelola kurikulum.' });
          return true;
        }
        const { rows } = await dbPool.query(`
          SELECT 
            TRIM(kelas) AS kelas,
            COUNT(*) AS total_jurnal,
            COUNT(DISTINCT teacher_code) AS total_guru,
            COUNT(DISTINCT mapel) AS total_mapel,
            TO_CHAR(MAX(tanggal), 'YYYY-MM-DD') AS jurnal_terakhir,
            TO_CHAR(MIN(tanggal), 'YYYY-MM-DD') AS jurnal_pertama
          FROM jurnal_harian_guru
          WHERE kelas IS NOT NULL AND TRIM(kelas) != ''
          GROUP BY TRIM(kelas)
          ORDER BY total_jurnal DESC, kelas ASC
        `);
        send(req, res, 200, { ok: true, data: rows });
        return;
      }

      // GET /api/jurnal/rekap — rekap statistik jurnal per guru (untuk kurikulum)
      if (req.method === 'GET' && url.pathname === '/api/jurnal/rekap') {
        if (!isCurriculumManager) {
          send(req, res, 403, { ok: false, error: 'Rekap lintas guru hanya untuk pengelola kurikulum.' });
          return true;
        }
        const filterMonth = url.searchParams.get('bulan') || new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 7);
        const { rows } = await dbPool.query(`
          SELECT 
            teacher_code,
            teacher_name,
            COUNT(*) AS total_jurnal,
            COUNT(CASE WHEN submitted_at IS NOT NULL THEN 1 END) AS total_submitted,
            COUNT(CASE WHEN submitted_at::date > tanggal THEN 1 END) AS total_terlambat,
            MAX(tanggal) AS jurnal_terakhir
          FROM jurnal_harian_guru
          WHERE tanggal::text LIKE $1
          GROUP BY teacher_code, teacher_name
          ORDER BY teacher_name ASC
        `, [filterMonth + '%']);
        send(req, res, 200, { ok: true, data: rows });
        return;
      }

      // POST /api/jurnal/harian — tambah / update / delete
      if (req.method === 'POST' && url.pathname === '/api/jurnal/harian') {
        const body = await readJsonBody(req);
        const teacherCode = session?.code || session?.id || '';
        const teacherName = session?.name || '';
        const role = session?.role || '';
        const roleStr = String(role || '').toLowerCase();
        const isAdmin = ['admin', 'superadmin', 'super_admin', 'waka', 'waka_kurikulum', 'kurikulum', 'kepsek'].includes(roleStr) ||
          roleStr.includes('admin') ||
          Boolean(session?.isSuperAdmin) ||
          Boolean(session?.isAdmin);

        if (body.action !== 'delete') {
          const journalDate = String(body.tanggal || '').slice(0, 10);
          if (journalDate && body.kelas) {
            const storeResult = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store' LIMIT 1").catch(() => ({ rows: [] }));
            const rawStore = storeResult.rows?.[0]?.data;
            let mainStore = {};
            try {
              mainStore = typeof rawStore === 'string' ? JSON.parse(rawStore) : (rawStore || {});
            } catch {
              mainStore = {};
            }
            const exemption = findJournalExemption(journalDate, body.kelas, mainStore);
            if (exemption) {
              send(req, res, 409, {
                ok: false,
                code: 'JOURNAL_EXEMPT_DATE',
                error: `Jurnal tidak diperlukan karena ${exemption.title || 'tanggal tersebut ditetapkan sebagai libur/ujian'}.`,
                calendarEvent: { id: exemption.id, title: exemption.title, dateStart: exemption.dateStart, dateEnd: exemption.dateEnd }
              });
              return true;
            }
          }
        }

        // NOTE: ALTER TABLE sudah dipindahkan ke startup migration di auth-server.mjs
        // Tidak perlu dijalankan lagi di sini.

        const rincianJson = body.rincian_absensi ? JSON.stringify(body.rincian_absensi) : '[]';
        
        // Accurate Jakarta timestamp (WIB, UTC+7)
        const jakartaNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
        const currentJakartaTs = jakartaNow.toISOString().slice(0, 19).replace('T', ' ');

        if (body.action === 'delete') {
          // Guru hanya bisa hapus milik sendiri, admin bisa semua
          if (isAdmin) {
            await dbPool.query('DELETE FROM jurnal_harian_guru WHERE id = $1', [body.id]);
          } else {
            await dbPool.query('DELETE FROM jurnal_harian_guru WHERE id = $1 AND teacher_code = $2', [body.id, teacherCode]);
          }
        } else if (body.id) {
          // Update jurnal
          const submittedAt = body.status === 'submitted' ? currentJakartaTs : null;
          const updateQuery = isAdmin 
            ? `UPDATE jurnal_harian_guru 
               SET kelas = $1, mapel = $2, jam_ke = $3, slot_label = $4,
                   materi_pokok = $5, kegiatan_pembelajaran = $6,
                   metode_pembelajaran = $7, catatan = $8, jumlah_hadir = $9,
                   rincian_absensi = $10::jsonb,
                   submitted_at = COALESCE(submitted_at, CASE WHEN $11::text IS NOT NULL THEN $11::timestamp ELSE NULL END),
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = $12`
            : `UPDATE jurnal_harian_guru 
               SET kelas = $1, mapel = $2, jam_ke = $3, slot_label = $4,
                   materi_pokok = $5, kegiatan_pembelajaran = $6,
                   metode_pembelajaran = $7, catatan = $8, jumlah_hadir = $9,
                   rincian_absensi = $10::jsonb,
                   submitted_at = COALESCE(submitted_at, CASE WHEN $11::text IS NOT NULL THEN $11::timestamp ELSE NULL END),
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = $12 AND teacher_code = $13`;
          
          const params = [
            body.kelas, body.mapel, body.jam_ke || 1, body.slot_label || '',
            body.materi_pokok, body.kegiatan_pembelajaran,
            body.metode_pembelajaran || 'Ceramah & Diskusi',
            body.catatan, body.jumlah_hadir || 0,
            rincianJson,
            submittedAt, body.id
          ];
          
          if (!isAdmin) {
            params.push(teacherCode);
          }
          
          await dbPool.query(updateQuery, params);
        } else {
          // Insert jurnal baru
          const submittedAt = body.status === 'submitted' ? currentJakartaTs : null;
          await dbPool.query(`
            INSERT INTO jurnal_harian_guru 
            (teacher_code, teacher_name, tanggal, kelas, mapel, jam_ke, slot_label,
             materi_pokok, kegiatan_pembelajaran, metode_pembelajaran, catatan, jumlah_hadir, rincian_absensi, submitted_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14)
          `, [
            teacherCode, teacherName,
            body.tanggal || getSchoolDate(),
            body.kelas, body.mapel, body.jam_ke || 1, body.slot_label || '',
            body.materi_pokok, body.kegiatan_pembelajaran,
            body.metode_pembelajaran || 'Ceramah & Diskusi',
            body.catatan, body.jumlah_hadir || 0,
            rincianJson,
            submittedAt
          ]);
        }
        send(req, res, 200, { ok: true });
        return;
      }

    } catch (err) {
      console.error('Jurnal API Error:', err);
      sendDatabaseError(req, res, err);
    }
    return;
  }

  // === CATATAN WALI KELAS ===
  // Siapa yang bisa melihat semua data catatan (Admin, Kepala Sekolah, Waka, Tim Kesiswaan, Sekretaris, dan BK)
  const checkCanViewAllCatatan = (session) => {
    if (!session) return false;
    const role = String(session.role || '').toLowerCase();
    const subrole = String(session.subrole || '').toLowerCase();
    const division = String(session.division || '').toLowerCase();

    return ['admin', 'superadmin', 'super_admin', 'kepsek', 'kepala_sekolah', 'kepala', 'headmaster', 'principal'].includes(role) ||
      role.includes('admin') ||
      role.includes('kepala') || subrole.includes('kepala') ||
      role.includes('waka') || subrole.includes('waka') ||
      role.includes('kesiswaan') || subrole.includes('kesiswaan') || division.includes('kesiswaan') ||
      role.includes('osis') || subrole.includes('osis') || division.includes('osis') ||
      role.includes('sekretaris') || subrole.includes('sekretaris') || division.includes('sekretaris') ||
      role === 'bk' || role === 'bpbk' || role.includes('bk') || subrole.includes('bk') || subrole.includes('bpbk') || division === 'bk' || division === 'bpbk' ||
      Boolean(session.isBK) || Boolean(session.isBPBK) || Boolean(session.isKesiswaan) ||
      Boolean(session.isSuperAdmin) || Boolean(session.isAdmin);
  };

  const checkIsKesiswaanStaff = checkCanViewAllCatatan;

  if (url.pathname.startsWith('/api/kesiswaan/catatan-walikelas')) {
    if (!requireAuthenticated(req, res)) return;
    const session = getSession(req);
    if (String(session?.role || '').trim().toLowerCase() === 'siswa') {
      send(req, res, 403, { ok: false, error: 'Catatan wali kelas hanya tersedia untuk guru dan petugas sekolah.' });
      return;
    }

    try {
      // GET — ambil catatan (filter by siswa, kelas, teacher)
      if (req.method === 'GET') {
        const canViewAll = checkCanViewAllCatatan(session);
        const filterSiswa = url.searchParams.get('siswa_nis') || '';
        const filterKelas = url.searchParams.get('kelas') || '';
        const filterTeacher = url.searchParams.get('teacher_code') || '';
        const filterJenis = url.searchParams.get('jenis') || '';

        const walasClass = session?.walasClass || '';
        const isWalas = Boolean(session?.isWalas || walasClass);
        const teacherCode = String(session?.code || session?.username || session?.id || '').trim();

        let query = 'SELECT cw.*, krp.poin, krp.jenis AS poin_jenis, krp.tindakan_nama FROM catatan_walikelas cw LEFT JOIN kedisiplinan_riwayat_poin krp ON cw.poin_pelanggaran_id = krp.id WHERE 1=1';
        const params = [];

        if (canViewAll) {
          // Kesiswaan dan timnya (termasuk kepala, sekretaris, dan BK) bisa melihat semuanya
          if (filterKelas && filterKelas !== 'all') {
            params.push(filterKelas);
            query += ` AND LOWER(TRIM(cw.kelas)) = LOWER(TRIM($${params.length}))`;
          }
          if (filterTeacher) {
            params.push(filterTeacher);
            query += ` AND (cw.teacher_code = $${params.length} OR cw.teacher_code = '' OR cw.teacher_code IS NULL)`;
          }
        } else if (isWalas && walasClass) {
          // Wali kelas melihat data perwaliannya masing-masing ATAU catatan yang dibuatnya sendiri
          params.push(walasClass);
          const pWalas = `$${params.length}`;
          params.push(teacherCode);
          const pCode = `$${params.length}`;
          query += ` AND (LOWER(TRIM(cw.kelas)) = LOWER(TRIM(${pWalas})) OR cw.teacher_code = ${pCode} OR cw.teacher_code = '' OR cw.teacher_code IS NULL)`;
        } else {
          // Guru biasa non-walas hanya lihat catatan miliknya
          params.push(teacherCode);
          query += ` AND cw.teacher_code = $${params.length}`;
        }

        if (filterSiswa) {
          params.push(filterSiswa);
          query += ` AND cw.siswa_nis = $${params.length}`;
        }
        if (filterJenis && filterJenis !== 'all') {
          params.push(filterJenis);
          query += ` AND cw.jenis_catatan = $${params.length}`;
        }

        const limit = Math.min(parseInt(url.searchParams.get('limit') || '500', 10), 2000);
        const offset = parseInt(url.searchParams.get('offset') || '0', 10);
        
        query += ` ORDER BY cw.tanggal DESC, cw.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(limit, offset);

        const { rows } = await dbPool.query(query, params);
        send(req, res, 200, { ok: true, data: rows });
        return;
      }

      // POST — tambah / update / delete catatan
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const teacherCode = String(session?.code || session?.username || session?.id || 'admin').trim();
        const teacherName = session?.name || session?.username || 'Wali Kelas / Guru';
        const walasClass = session?.walasClass || '';
        const canManageAll = checkCanViewAllCatatan(session);

        if (body.action === 'delete') {
          if (canManageAll) {
            await dbPool.query('DELETE FROM catatan_walikelas WHERE id = $1', [body.id]);
          } else {
            // Walas bisa hapus catatan di kelas perwaliannya atau yang dibuat sendiri
            await dbPool.query(
              'DELETE FROM catatan_walikelas WHERE id = $1 AND (teacher_code = $2 OR LOWER(TRIM(kelas)) = LOWER(TRIM($3)))',
              [body.id, teacherCode, walasClass]
            );
          }
        } else if (body.id) {
          // Update
          const updateResult = await dbPool.query(`
            UPDATE catatan_walikelas
            SET siswa_nis = $1, siswa_name = $2, tanggal = $3, jenis_catatan = $4,
                isi_catatan = $5, tindak_lanjut = $6, poin_pelanggaran_id = $7,
                kelas = COALESCE($8, kelas),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $9 AND ($10::boolean OR teacher_code = $11 OR LOWER(TRIM(kelas)) = LOWER(TRIM($12)))
          `, [
            body.siswa_nis, body.siswa_name || '', body.tanggal || getSchoolDate(),
            body.jenis_catatan || 'umum', body.isi_catatan, body.tindak_lanjut || null,
            body.poin_pelanggaran_id || null, body.kelas || null,
            body.id, canManageAll, teacherCode, walasClass
          ]);
          if (updateResult.rowCount === 0 && !canManageAll) {
            send(req, res, 403, { ok: false, error: 'Anda tidak memiliki izin untuk mengedit catatan ini.' });
            return;
          }
        } else {
          // Insert baru
          // Utamakan kelas siswa dari body, jika tidak ada fallback ke walasClass
          const kelasCatatan = body.kelas || walasClass || '';
          await dbPool.query(`
            INSERT INTO catatan_walikelas
            (teacher_code, teacher_name, kelas, siswa_nis, siswa_name, tanggal,
             jenis_catatan, isi_catatan, tindak_lanjut, poin_pelanggaran_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          `, [
            teacherCode, teacherName, kelasCatatan,
            body.siswa_nis, body.siswa_name || '', 
            body.tanggal || getSchoolDate(),
            body.jenis_catatan || 'umum', body.isi_catatan,
            body.tindak_lanjut || null, body.poin_pelanggaran_id || null
          ]);
        }
        send(req, res, 200, { ok: true });
        return;
      }

    } catch (err) {
      console.error('Catatan Walikelas API Error:', err);
      sendDatabaseError(req, res, err);
    }
    return;
  }

  // === ABSENSI KELAS KBM (Sinkronisasi Otomatis Mesin Absensi Hikvision & Izin/Sakit/Alpa) ===
  if (req.method === 'GET' && url.pathname === '/api/kedisiplinan/absensi-kelas') {
    const session = requireAuthenticated(req, res);
    if (!session) return;
    if (String(session.role || '').trim().toLowerCase() === 'siswa') {
      send(req, res, 403, { ok: false, error: 'Akses absensi kelas ditolak untuk akun siswa.' });
      return;
    }
    try {
      const filterKelas = url.searchParams.get('kelas') || '';
      const filterDate = url.searchParams.get('tanggal') || getSchoolDate();

      if (!filterKelas) {
        send(req, res, 400, { ok: false, error: 'Parameter kelas diperlukan' });
        return;
      }

      // 1. Ambil daftar siswa di kelas dengan pencocokan nama kelas yang fleksibel
      const cleanKelas = filterKelas.replace(/[\s\-_.]/g, '').toLowerCase();
      const { rows: siswaPaged } = await dbPool.query(
        `SELECT payload FROM mst_students 
         WHERE LOWER(REGEXP_REPLACE(COALESCE(payload->>'class_name', payload->>'kelas', payload->>'rombel', ''), '[\\s\\-_.]', '', 'g')) = $1
            OR LOWER(TRIM(COALESCE(payload->>'class_name', payload->>'kelas', payload->>'rombel', ''))) = LOWER(TRIM($2))
         ORDER BY payload->>'name' ASC`,
        [cleanKelas, filterKelas]
      );
      const siswaList = siswaPaged.map(r => typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload);

      // 2. Petakan mapping employee_id / NIS dengan mst_students dan hikvision_students
      const resolveSchoolNis = await loadNisResolver(dbPool);
      const employeeToNisMap = {};
      // Pre-index siswa dengan Map untuk O(1) lookup (mengganti O(n*m) nested loop)
      const siswaByNis = new Map();
      const siswaByName = new Map();
      siswaList.forEach(s => {
        const nis = String(s.nis || s.code || s.id || '').trim();
        if (nis) {
          employeeToNisMap[nis.toLowerCase()] = nis;
          siswaByNis.set(nis.toLowerCase(), nis);
          if (nis.length === 9 && resolveSchoolNis(nis.slice(1)) === nis) {
            const eight = nis.slice(1).toLowerCase();
            employeeToNisMap[eight] = nis;
            siswaByNis.set(eight, nis);
          }
        }
        const name = String(s.name || s.nama || '').trim().toLowerCase();
        if (name) {
          siswaByName.set(name, nis);
        }
      });

      try {
        const { rows: hikStudents } = await dbPool.query("SELECT nis, name FROM hikvision_students");
        hikStudents.forEach(h => {
          const hNis = String(h.nis || '').trim().toLowerCase();
          const hName = String(h.name || '').trim().toLowerCase();
          // O(1) Map lookup — tidak lagi O(n) per item
          // Hanya mapping jika hNis benar-benar terdaftar di siswa kelas ini
          const canonNis = siswaByNis.get(hNis);
          if (canonNis) {
            employeeToNisMap[hNis] = canonNis;
          }
        });
      } catch (e) {
        console.warn("Hikvision students mapping warning:", e.message);
      }

      // Suffix matching lookup for machine IDs that might be 8 digits instead of 9 digits (e.g. missing leading '2')
      const resolveEmpToNis = (rawEmp) => {
        if (!rawEmp) return null;
        const lower = String(rawEmp).trim().toLowerCase();
        if (employeeToNisMap[lower]) return employeeToNisMap[lower];
        return siswaByNis.get(lower) || null;
      };

      // 3. Ambil data absensi manual resmi (hanya approved/otomatis yang menimpa scan fisik)
      const { rows: absensiManual } = await dbPool.query(
        `SELECT siswa_nis, status, keterangan FROM kedisiplinan_absensi 
         WHERE tanggal::date = $1::date AND COALESCE(approval_status, 'approved') IN ('approved', 'otomatis')`,
        [filterDate]
      );
      const absensiMap = {};
      absensiManual.forEach(a => { 
        absensiMap[String(a.siswa_nis).trim().toLowerCase()] = { status: a.status, keterangan: a.keterangan }; 
      });

      // 4. Ambil log Hikvision hari tersebut (hanya biometrik resmi siswa: 38, 75, 104 — tolak RFID minor 1)
      const { rows: logsOnDate } = await dbPool.query(
        `SELECT l.employee_id, TO_CHAR(l.timestamp, 'YYYY-MM-DD HH24:MI:SS') as time_str
         FROM hikvision_logs l
         WHERE l.timestamp::date = $1::date
           AND l.event_type ~ '^[0-9]+-(38|75|104)$'
         ORDER BY l.timestamp ASC`,
        [filterDate]
      );

      const studentLogs = {};
      logsOnDate.forEach(l => {
        const rawEmp = String(l.employee_id || '').trim().toLowerCase();
        const nis = resolveEmpToNis(rawEmp);
        if (nis) {
          const timePart = l.time_str.substring(11, 19); // "HH:MM:SS"
          if (!studentLogs[nis]) studentLogs[nis] = [];
          studentLogs[nis].push(timePart);
        }
      });

      // 5. Ambil aturan waktu batas keterlambatan, tutup masuk, dan status hari libur kalender akademik
      let masukLate = "07:15:00";
      let masukClose = "09:30:00";
      let isHolidayForClass = false;
      let holidayLabel = "Hari Libur";
      try {
        const [confRes, mainRes] = await Promise.all([
          dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config'"),
          dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store'")
        ]);
        if (confRes.rowCount > 0 && confRes.rows[0].data) {
          const conf = typeof confRes.rows[0].data === 'string' ? JSON.parse(confRes.rows[0].data) : confRes.rows[0].data;
          const sLate = conf.siswa?.masuk_late || conf.masuk_late || "07:15";
          const sClose = conf.siswa?.masuk_end || conf.siswa?.terlambat_end || conf.masuk_close || "09:30";
          masukLate = (sLate.length === 5 ? sLate + ":00" : sLate);
          masukClose = (sClose.length === 5 ? sClose + ":00" : sClose);
        }
        if (mainRes.rowCount > 0 && mainRes.rows[0].data) {
          const mainStore = parseStoredData(mainRes.rows[0].data);
          const dayStatus = getAcademicDayStatus(
            filterDate,
            mainStore?.academicCalendar || [],
            mainStore?.calendarCategories || [],
            { className: filterKelas }
          );
          if (dayStatus?.isHoliday) {
            isHolidayForClass = true;
            holidayLabel = dayStatus.holidayTitle || dayStatus.label || "Hari Libur";
          }
        }
      } catch (_) {}

      const todayWibDate = getSchoolDate();
      const nowWibTime = new Date().toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
      });
      const beforeMasukClose = filterDate === todayWibDate && nowWibTime <= masukClose;

      // 6. Bangun status per siswa
      const result = siswaList.map(siswa => {
        const nis = String(siswa.nis || siswa.code || siswa.id || '').trim();
        const manual = absensiMap[nis.toLowerCase()];
        const logs = studentLogs[nis] || [];
        
        let statusKehadiran = isHolidayForClass ? 'Libur' : (beforeMasukClose ? 'Belum Absen' : 'Alpa');
        let keterangan = isHolidayForClass ? holidayLabel : (beforeMasukClose ? 'Menunggu batas waktu presensi masuk' : 'Tidak ada rekaman absensi');
        let isLate = false;
        let scanTime = '';

        if (manual) {
          statusKehadiran = manual.status; // Sakit / Izin / Alpa / Dispen / Terlambat
          keterangan = manual.keterangan || '';
          if (statusKehadiran.toLowerCase() === 'terlambat') isLate = true;
        } else if (logs.length > 0) {
          const morningTaps = logs.filter(t => t < "12:00:00");
          const firstTap = morningTaps.length > 0 ? morningTaps[0] : logs[0];
          scanTime = firstTap.substring(0, 5);
          isLate = firstTap > masukLate;
          statusKehadiran = isLate ? 'Terlambat' : 'Hadir';
          keterangan = `Scan masuk ${scanTime}${isLate ? ' (Terlambat)' : ''}`;
        }

        return {
          nis,
          name: siswa.name || siswa.namaSiswa || siswa.nama || nis,
          class_name: siswa.class_name || siswa.kelas || filterKelas,
          status: statusKehadiran,
          keterangan,
          hadir_scan: logs.length > 0,
          scan_time: scanTime,
          is_late: isLate
        };
      });

      send(req, res, 200, { ok: true, data: result, total: result.length, tanggal: filterDate, kelas: filterKelas });
      return;

    } catch (err) {
      console.error('Absensi Kelas KBM API Error:', err);
      sendDatabaseError(req, res, err);
    }
    return;
  }

  return false;
}
