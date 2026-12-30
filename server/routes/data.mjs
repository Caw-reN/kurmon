import { collectAccountsRequiringRevocation, preserveMasterAccountAccess } from '../utils/masterAccountAccess.mjs';
import { normalizeSchoolBranding, normalizeSchoolProfile } from '../../src/utils/schoolIdentity.js';
import { isDeepStrictEqual } from 'node:util';
import { parseStoredData, saveKbmScheduleVersion } from '../utils/kbmScheduleHistory.mjs';
import { generateStudentCardToken } from '../utils/studentCardSecurity.mjs';
import { compactPublicSettings, getPublicHeroAsset, hasCompactBrandImageUrls, optimizePublicImage, publicBrandImageUrl, publicHeroUrl, readPublicBrandImage, restoreCompactBrandSettings } from '../utils/publicHeroAsset.mjs';
import { detectAdminRoleEscalation, detectMassDeleteAnomaly } from '../utils/securityAlertMonitor.mjs';

const SYSTEM_EDIT_ROLES = new Set([
  'admin', 'superadmin', 'tu', 'tata_usaha', 'kepala_tu', 'staf_tu',
  'waka', 'kepsek', 'sekretaris_tu', 'bendahara',
  'kesiswaan', 'kurikulum', 'hubin', 'sarpras', 'humas',
]);

const sessionRole = (session) => String(session?.role || '').trim().toLowerCase();

function canSaveSystemData(session, normalizedRole) {
  const rawRole = sessionRole(session);
  const subrole = String(session?.subrole || '').trim().toLowerCase();
  return SYSTEM_EDIT_ROLES.has(normalizedRole) || rawRole.startsWith('waka') ||
    subrole.startsWith('waka') || normalizedRole.startsWith('custom_') || rawRole.startsWith('custom_');
}

// Bel sekolah di landing hanya butuh label jam & status istirahat per hari.
function compactPublicTimeSlots(timeSlots) {
  if (!timeSlots || typeof timeSlots !== 'object') return {};
  const out = {};
  for (const [day, slots] of Object.entries(timeSlots)) {
    if (!Array.isArray(slots)) continue;
    out[day] = slots.slice(0, 24).map((slot) => ({
      label: String(slot?.label || '').slice(0, 20),
      isBreak: Boolean(slot?.isBreak),
      jpCount: Math.max(0, Math.min(12, Number(slot?.jpCount) || 0)),
      labelBreak: String(slot?.labelBreak || '').slice(0, 40),
    }));
  }
  return out;
}

export async function handleDataRoutes(req, res, url, ctx) {
  const {
    dbPool,
    send,
    sendDatabaseError,
    requireAuthenticated,
    getSession,
    readJsonBody,
    readMainPayload,
    createDatabaseUnavailableError,
    syncAllUsersToModules,
    toPublicPayload,
    sanitizePayload,
    normalizeServerRole,
    logAudit
  } = ctx;

  const isPublicHero = url.pathname === "/api/data/public-hero";
  if (req.method === "GET" && (isPublicHero || url.pathname === "/api/data/public-brand-image")) {
    try {
      const field = url.searchParams.get('field') ?? '';
      let image;
      if (!isPublicHero && field === 'schoolLogo') {
        const { rows } = await dbPool.query("SELECT value FROM school_profile WHERE key = 'logo_url'");
        image = rows[0]?.value;
      } else {
        const { appSettings = {} } = (await readMainPayload()) || {};
        image = isPublicHero ? appSettings.heroImage
          : field === 'settingsSchoolLogo' ? appSettings.schoolProfile?.logo_url
          : readPublicBrandImage(appSettings, field);
      }
      const requestedWidth = Number(url.searchParams.get('w'));
      const width = isPublicHero
        ? ([640, 960, 1440].includes(requestedWidth) ? requestedWidth : 0)
        : field.startsWith('kopSurat') ? 0
        : field === 'faviconImage' ? 96
        : /^(logo(?:Url|WebUrl|MobileUrl)|schoolLogo|settingsSchoolLogo)$/.test(field) ? 128
        : 256;
      let asset = getPublicHeroAsset(image);
      if (!asset) {
        send(req, res, 404, { ok: false, error: "Gambar tidak tersedia." });
        return true;
      }
      if (url.searchParams.get('v') !== asset.version) {
        const location = isPublicHero
          ? `${publicHeroUrl(image)}${width ? `&w=${width}` : ''}`
          : publicBrandImageUrl(image, field);
        res.writeHead(302, {
          Location: location,
          'Cache-Control': 'no-store',
        });
        res.end();
        return true;
      }
      asset = await optimizePublicImage(asset, width);
      res.writeHead(200, {
        'Content-Type': asset.contentType,
        'Content-Length': asset.bytes.length,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        ...(asset.contentType === 'image/svg+xml'
          ? { 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:" }
          : {}),
      });
      res.end(asset.bytes);
    } catch (err) {
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/data/public") {
    try {
      const view = url.searchParams.get('view');
      const compact = view === 'shell' || view === 'full';
      const payload = { ...(await readMainPayload()) };
      let schoolProfile;
      if (compact) {
        const { rows } = await dbPool.query("SELECT key, value FROM school_profile");
        schoolProfile = normalizeSchoolProfile(Object.fromEntries(rows.map(({ key, value }) => [key, value])));
        if (schoolProfile.logo_url) schoolProfile.logo_url = publicBrandImageUrl(schoolProfile.logo_url, 'schoolLogo');
      }
      if (view === 'shell') {
        const safe = toPublicPayload({ appSettings: payload.appSettings, featureSettings: payload.featureSettings });
        send(req, res, 200, {
          ok: true,
          payload: { appSettings: compactPublicSettings(safe.appSettings), featureSettings: safe.featureSettings, schoolProfile, timeSlots: compactPublicTimeSlots(payload.timeSlots) },
        });
        return true;
      }
      
      // Merge with relational tables (all master data sources)
      try {
        const [majors, classes, rooms, subjects, teachers] = await Promise.all([
          dbPool.query('SELECT payload FROM mst_majors ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_classes ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_rooms ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_subjects ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_teachers ORDER BY id ASC')
        ]);
        // Always set from DB (even if empty) so public payload is in sync
        payload.majors = majors.rows.map(r => r.payload);
        payload.classes = classes.rows.map(r => r.payload);
        payload.rooms = rooms.rows.map(r => r.payload);
        payload.subjects = subjects.rows.map(r => r.payload);
        // Expose safe public teacher info (name, code, id, walasClass, type) for schedule & piket displays without sensitive data
        payload.teachers = teachers.rows.map(r => {
          const p = r.payload || {};
          return {
            id: p.id || r.id,
            code: p.code || p.id || r.id,
            name: p.name || '',
            type: p.type || '',
            walasClass: p.walasClass || ''
          };
        });
        payload.students = [];
      } catch (e) {
        throw e;
      }

      const publicPayload = payload ? toPublicPayload(payload) : null;
      if (compact && publicPayload) {
        publicPayload.appSettings = compactPublicSettings(publicPayload.appSettings);
        publicPayload.schoolProfile = schoolProfile;
      } else if (publicPayload?.appSettings?.heroImage) {
        publicPayload.appSettings = {
          ...publicPayload.appSettings,
          heroImage: publicHeroUrl(publicPayload.appSettings.heroImage),
        };
      }
      send(req, res, 200, { ok: true, payload: publicPayload });
    } catch (err) {
      console.error("Load Data Error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/data/load") {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    const role = sessionRole(session);
    if (role === 'siswa') {
      send(req, res, 403, { ok: false, error: 'Data internal sekolah hanya tersedia untuk petugas.' });
      return true;
    }
    try {
      const payload = { ...(await readMainPayload()) };
      if (!['admin', 'superadmin', 'super_admin'].includes(role)) {
        delete payload.passwordResetRequests;
      }
      if (url.searchParams.get('view') === 'dashboard') {
        payload.appSettings = compactPublicSettings(payload.appSettings);
      }
      if (payload) {
        if (!payload.syllabuses && Array.isArray(payload.teacher_syllabus)) {
          payload.syllabuses = payload.teacher_syllabus;
        } else if (!payload.syllabuses && Array.isArray(payload.modul_ajar)) {
          payload.syllabuses = payload.modul_ajar;
        }
      }

      // Merge with relational tables (all master data sources)
      try {
        const [majors, classes, rooms, subjects, teachers, students, staffs, exitedStudents] = await Promise.all([
          dbPool.query('SELECT payload FROM mst_majors ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_classes ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_rooms ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_subjects ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_teachers ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_students ORDER BY id ASC'),
          dbPool.query('SELECT payload FROM mst_staffs ORDER BY id ASC'),
          dbPool.query('SELECT nis, alasan, TO_CHAR(tanggal_keluar, \'YYYY-MM-DD\') as tanggal_keluar FROM siswa_keluar WHERE deleted_at IS NULL').catch(() => ({ rows: [] }))
        ]);
        const exitedMap = new Map();
        (exitedStudents.rows || []).forEach(r => {
          if (r.nis) exitedMap.set(String(r.nis).trim().toLowerCase(), r);
        });

        // Always set from DB (even if empty) so store is in sync with database
        payload.majors = majors.rows.map(r => r.payload);
        payload.classes = classes.rows.map(r => r.payload);
        payload.rooms = rooms.rows.map(r => r.payload);
        payload.subjects = subjects.rows.map(r => r.payload);
        // Deduplicate and remove passwords from teachers/staffs/students before sending to client
        const seenTeacherCodes = new Set();
        payload.teachers = [];
        for (const r of teachers.rows) {
          const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
          if (!p) continue;
          const c = String(p.code || p.nip || p.id || r.id || '').toLowerCase().trim();
          if (!c || seenTeacherCodes.has(c)) continue;
          seenTeacherCodes.add(c);
          if (p.password) delete p.password;
          payload.teachers.push(p);
        }

        const seenStaffCodes = new Set();
        payload.staffs = [];
        for (const r of staffs.rows) {
          const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
          if (!p) continue;
          const c = String(p.code || p.staff_code || p.nip || p.id || r.id || '').toLowerCase().trim();
          if (!c || seenStaffCodes.has(c)) continue;
          seenStaffCodes.add(c);
          if (p.password) delete p.password;
          payload.staffs.push(p);
        }

        payload.students = students.rows.map(r => { 
          const p = r.payload; 
          if (p && p.password) delete p.password; 
          if (p && p.nis) {
            p.card_token = generateStudentCardToken(p.nis);
            const ex = exitedMap.get(String(p.nis).trim().toLowerCase());
            if (ex) {
              p.is_mutasi = true;
              p.status_mutasi = 'Mutasi Keluar';
              p.alasan_keluar = ex.alasan;
              p.tanggal_keluar = ex.tanggal_keluar;
            }
          }
          return p; 
        });
      } catch (e) {
        throw e;
      }

      send(req, res, 200, { ok: true, payload: payload ? sanitizePayload(payload) : null });
    } catch (err) {
      console.error("Load Data Error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // T-02 FIX: Endpoint paginasi khusus untuk data siswa agar /api/data/load lebih ringan
  // Mendukung: ?page=1&limit=100&search=keyword&kelas=XII-RPL-1
  if (req.method === "GET" && url.pathname === "/api/data/students") {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    if (sessionRole(session) === 'siswa') {
      send(req, res, 403, { ok: false, error: 'Daftar siswa hanya tersedia untuk petugas.' });
      return true;
    }
    try {
      const page = Number(url.searchParams.get('page') || 1);
      const limit = Number(url.searchParams.get('limit') || 100);
      if (!Number.isSafeInteger(page) || page < 1 ||
          !Number.isSafeInteger(limit) || limit < 1 || limit > 500 ||
          !Number.isSafeInteger((page - 1) * limit)) {
        send(req, res, 400, { ok: false, error: 'Page harus bilangan bulat positif dan limit antara 1–500.' });
        return true;
      }
      const offset = (page - 1) * limit;
      const search = (url.searchParams.get('search') || '').trim();
      const kelasFilter = (url.searchParams.get('kelas') || '').trim();

      let whereClause = '';
      const params = [];

      if (search) {
        params.push(`%${search}%`);
        whereClause += (whereClause ? ' AND ' : 'WHERE ') +
          `(payload->>'name' ILIKE $${params.length} OR payload->>'nis' ILIKE $${params.length} OR payload->>'nisn' ILIKE $${params.length})`;
      }
      if (kelasFilter) {
        params.push(`%${kelasFilter}%`);
        whereClause += (whereClause ? ' AND ' : 'WHERE ') +
          `(payload->>'class_name' ILIKE $${params.length} OR payload->>'kelas' ILIKE $${params.length})`;
      }

      const countRes = await dbPool.query(
        `SELECT COUNT(*) as total FROM mst_students ${whereClause}`,
        params
      );
      const total = parseInt(countRes.rows[0]?.total || 0, 10);

      params.push(limit, offset);
      const studentsRes = await dbPool.query(
        `SELECT payload FROM mst_students ${whereClause} ORDER BY id ASC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      const students = studentsRes.rows.map(r => {
        const p = r.payload;
        if (p && p.password) delete p.password;
        if (p && p.nis) {
          try { p.card_token = generateStudentCardToken(p.nis); } catch {}
        }
        return p;
      });

      send(req, res, 200, {
        ok: true,
        data: students,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
      });
    } catch (err) {
      console.error("Students paginated load error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/data/save") {
    if (!requireAuthenticated(req, res)) return true;

    // B4-SEC-A FIX: Endpoint ini menyimpan data global sistem (jadwal, appSettings,
    // rolePermissions, featureSettings, dll). Hanya admin/waka/TU yang boleh mengakses.
    // Sebelumnya hanya ada requireAuthenticated → guru biasa bisa privilege escalation.
    const _session = getSession(req);
    const _rawRole = sessionRole(_session);
    const _role = normalizeServerRole ? normalizeServerRole(_rawRole) : _rawRole;
    if (!canSaveSystemData(_session, _role)) {
      send(req, res, 403, {
        ok: false,
        error: 'Hanya admin, waka, atau TU yang dapat menyimpan data sistem.'
      });
      return true;
    }

    try {
      if (!dbPool) throw createDatabaseUnavailableError();
      const body = await readJsonBody(req);
      if (!body?.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
        send(req, res, 400, { ok: false, error: 'Payload data harus berupa objek.' });
        return true;
      }
      const payload = { ...body.payload };
      if (payload.appSettings) payload.appSettings = normalizeSchoolBranding(payload.appSettings, payload.schoolProfile ?? payload.appSettings.schoolProfile);
      // Reject malformed snapshots before any upsert/delete can discard valid rows.
      const masterKeys = {
        majors: ['name'], classes: ['name'], rooms: ['id'], subjects: ['name'],
        teachers: ['code', 'nip', 'id'], staffs: ['code', 'staff_code', 'nip', 'id'],
        students: ['nis', 'code', 'id'],
      };
      for (const [key, identifiers] of Object.entries(masterKeys)) {
        if (!Object.hasOwn(payload, key)) continue;
        const allowsString = ['majors', 'classes', 'rooms', 'subjects'].includes(key);
        const valid = Array.isArray(payload[key]) && payload[key].every(item => {
          if (allowsString && typeof item === 'string') return Boolean(item.trim());
          if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
          const id = identifiers.map(field => item[field]).find(value => value);
          return ['string', 'number'].includes(typeof id) && Boolean(String(id).trim());
        });
        if (!valid) {
          send(req, res, 400, { ok: false, error: `Data ${key} harus berupa daftar dengan identitas yang valid.` });
          return true;
        }
      }
      
      // Preserve passwords and check if payload has actually changed
      let fullExistingPayload = null;
      try {
        const existingPayload = await readMainPayload();
        if (existingPayload) {
          if (hasCompactBrandImageUrls(payload.appSettings) && existingPayload.appSettings) {
            restoreCompactBrandSettings(payload.appSettings, existingPayload.appSettings);
          }
          if (!['admin', 'superadmin'].includes(_role)) {
            payload.adminUser = existingPayload.adminUser;
            payload.rolePermissions = existingPayload.rolePermissions;
            payload.featureSettings = existingPayload.featureSettings;
            if (payload.appSettings && existingPayload.appSettings) {
              payload.appSettings.maintenance = existingPayload.appSettings.maintenance;
              payload.appSettings.broadcastAlert = existingPayload.appSettings.broadcastAlert;
              payload.appSettings.forceChangeDefaultPassword = existingPayload.appSettings.forceChangeDefaultPassword;
            }
          }
          // Sandi dan status sandi admin dikelola hanya oleh endpoint perubahan sandi.
          if (payload.adminUser) {
            payload.adminUser.password = existingPayload.adminUser?.password;
            payload.adminUser.hasChangedPassword = existingPayload.adminUser?.hasChangedPassword;
            payload.adminUser.passwordChangedAt = existingPayload.adminUser?.passwordChangedAt;
          } else if (existingPayload.adminUser) {
            payload.adminUser = existingPayload.adminUser;
          }
        }

        // Fetch passwords and current tables to get up-to-date snapshot for password restore and change detection
        const [dbTeachers, dbStaffs, dbStudents, dbMajors, dbClasses, dbRooms, dbSubjects] = await Promise.all([
          dbPool.query("SELECT id, payload FROM mst_teachers"),
          dbPool.query("SELECT id, payload FROM mst_staffs"),
          dbPool.query("SELECT id, payload FROM mst_students"),
          dbPool.query("SELECT payload FROM mst_majors"),
          dbPool.query("SELECT payload FROM mst_classes"),
          dbPool.query("SELECT payload FROM mst_rooms"),
          dbPool.query("SELECT payload FROM mst_subjects")
        ]);

        if (existingPayload) {
          fullExistingPayload = {
            ...existingPayload,
            majors: dbMajors.rows.map(r => r.payload),
            classes: dbClasses.rows.map(r => r.payload),
            rooms: dbRooms.rows.map(r => r.payload),
            teachers: dbTeachers.rows.map(r => r.payload),
            subjects: dbSubjects.rows.map(r => r.payload),
            students: dbStudents.rows.map(r => r.payload),
            staffs: dbStaffs.rows.map(r => r.payload)
          };
        }

        const dbTeacherMap = new Map();
        for (const r of dbTeachers.rows) {
          const pl = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
          if (pl && pl.password) {
            dbTeacherMap.set(String(pl.code || r.id).toLowerCase().trim(), pl.password);
          }
        }

        const dbStaffMap = new Map();
        for (const r of dbStaffs.rows) {
          const pl = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
          if (pl && pl.password) {
            dbStaffMap.set(String(pl.code || pl.staff_code || r.id).toLowerCase().trim(), pl.password);
          }
        }

        const dbStudentMap = new Map();
        for (const r of dbStudents.rows) {
          const pl = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
          if (pl && pl.password) {
            dbStudentMap.set(String(pl.nis || pl.code || r.id).toLowerCase().trim(), pl.password);
          }
        }

        // Restore teacher passwords
        if (Array.isArray(payload.teachers)) {
          payload.teachers = payload.teachers.map(t => {
            if (!t.password) {
              const codeKey = String(t.code || "").toLowerCase().trim();
              const oldPassword = dbTeacherMap.get(codeKey);
              if (oldPassword) t.password = oldPassword;
            }
            return t;
          });
        }

        // Restore staff passwords
        if (Array.isArray(payload.staffs)) {
          payload.staffs = payload.staffs.map(s => {
            if (!s.password) {
              const codeKey = String(s.code || s.staff_code || "").toLowerCase().trim();
              const oldPassword = dbStaffMap.get(codeKey);
              if (oldPassword) s.password = oldPassword;
            }
            return s;
          });
        }

        // Restore student passwords
        if (Array.isArray(payload.students)) {
          payload.students = payload.students.map(s => {
            if (!s.password) {
              const codeKey = String(s.nis || s.code || "").toLowerCase().trim();
              const oldPassword = dbStudentMap.get(codeKey);
              if (oldPassword) s.password = oldPassword;
            }
            return s;
          });
        }
      } catch (e) {
        throw e;
      }

      // Check if payload is identical to existing database state
      if (fullExistingPayload) {
        if (Object.keys(payload).every(key => isDeepStrictEqual(payload[key], fullExistingPayload[key]))) {
          console.log("[SAVE] No changes detected. Skipping DB update.");
          // No changes detected, skip DB queries and logging
          send(req, res, 200, { ok: true, noChanges: true });
          return true;
        }
      }

      // --- RELATIONAL NORMALIZATION ---
      // Extract master data arrays and save them into individual tables
      // NOTE: students, teachers, and staffs are no longer managed by this global save endpoint
      const { majors, classes, rooms, subjects, teachers, students, staffs, ...restPayload } = payload;
      
      const client = await dbPool.connect();
      try {
        await client.query('BEGIN');
        const saveToTable = async (tableName, items, idKey = 'id') => {
          if (!Array.isArray(items)) return;

          const uniqueItems = [];
          const seenIds = new Set();
          const incomingIds = [];
          for (const item of items) {
            let rowId;
            let val;
            if (typeof item === 'object' && item !== null) {
              // BUG-C FIX: Skip item tanpa ID valid daripada buat ID random tidak deterministik
              // Math.random() menyebabkan setiap save = duplicate rows baru untuk item yang sama
              rowId = String(item[idKey] || '').trim();
              if (!rowId) continue;
              val = item;
            } else {
              rowId = String(item || '').trim();
              val = rowId;
            }
            const normalizedId = rowId.toLowerCase().trim();
            if (!normalizedId || seenIds.has(normalizedId)) continue;
            seenIds.add(normalizedId);
            incomingIds.push(rowId);
            uniqueItems.push({ rowId, val });
          }

          // Batch UPSERT in chunks of 500 rows (tabel tidak pernah kosong sesaat)
          const chunkSize = 500;
          for (let i = 0; i < uniqueItems.length; i += chunkSize) {
            const chunk = uniqueItems.slice(i, i + chunkSize);
            const values = [];
            const params = [];
            let paramIdx = 1;
            chunk.forEach(({ rowId, val }) => {
              values.push(`($${paramIdx}, $${paramIdx + 1})`);
              params.push(rowId, JSON.stringify(val));
              paramIdx += 2;
            });
            if (values.length > 0) {
              await client.query(
                `INSERT INTO ${tableName} (id, payload) VALUES ${values.join(', ')}
                 ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
                params
              );
            }
          }

          // Hapus selektif hanya record yang sudah tidak ada di payload baru
          if (incomingIds.length > 0) {
            const placeholders = incomingIds.map((_, i) => `$${i + 1}`).join(', ');
            await client.query(`DELETE FROM ${tableName} WHERE id NOT IN (${placeholders})`, incomingIds);
          } else {
            await client.query(`DELETE FROM ${tableName}`);
          }
        };

        const preserveNewerPassword = (incoming, existing) => {
          if (!existing) return;
          const existingAt = Date.parse(existing.passwordChangedAt || '') || 0;
          const incomingAt = Date.parse(incoming.passwordChangedAt || '') || 0;
          if (existingAt > incomingAt) {
            incoming.password = existing.password;
            incoming.hasChangedPassword = existing.hasChangedPassword;
            incoming.passwordChangedAt = existing.passwordChangedAt;
            incoming.mustChangePassword = existing.mustChangePassword;
          } else if (!incoming.password && existing.password) {
            incoming.password = existing.password;
          }
        };

        // Data lama bisa menyimpan satu akun dua kali ("K20" dan "k20"). Ambil sandi yang terbaru;
        // baris kembarnya dibersihkan DELETE di bawah karena semua id baru ditulis huruf kecil.
        const newestRowById = (rows) => {
          const map = new Map();
          for (const r of rows) {
            const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
            const key = String(r.id).toLowerCase();
            const kept = map.get(key);
            const age = (item) => Date.parse(item?.passwordChangedAt || '') || (item?.password ? 1 : 0);
            if (!kept || age(p) > age(kept)) map.set(key, p);
          }
          return map;
        };

        const pendingSessionRevocations = new Set();

        const saveTeachers = async (items) => {
          if (!Array.isArray(items) || items.length === 0) return;
          const existingRes = await client.query("SELECT id, payload FROM mst_teachers");
          const dbMap = newestRowById(existingRes.rows);
          const incomingIds = [];
          for (const item of items) {
            if (!item) continue;
            const code = String(item.code || item.nip || item.id || '').trim();
            const normalizedId = code.toLowerCase();
            if (!normalizedId) continue;
            incomingIds.push(normalizedId);
            if (['admin', 'superadmin'].includes(_role)) preserveNewerPassword(item, dbMap.get(normalizedId));
            else preserveMasterAccountAccess(item, dbMap.get(normalizedId));
            await client.query(
              `INSERT INTO mst_teachers (id, payload) VALUES ($1, $2)
               ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
              [normalizedId, JSON.stringify(item)]
            );
          }
          if (incomingIds.length > 0) {
            const placeholders = incomingIds.map((_, i) => `$${i + 1}`).join(', ');
            await client.query(`DELETE FROM mst_teachers WHERE id NOT IN (${placeholders})`, incomingIds);
          }
          for (const target of collectAccountsRequiringRevocation(
            dbMap,
            items,
            (item) => String(item.code || item.nip || item.id || '').trim().toLowerCase()
          )) {
            pendingSessionRevocations.add(target);
          }
        };

        const saveStaffs = async (items) => {
          if (!Array.isArray(items) || items.length === 0) return;
          const existingRes = await client.query("SELECT id, payload FROM mst_staffs");
          const dbMap = newestRowById(existingRes.rows);
          const incomingIds = [];
          for (const item of items) {
            if (!item) continue;
            const code = String(item.code || item.staff_code || item.nip || item.id || '').trim();
            const normalizedId = code.toLowerCase();
            if (!normalizedId) continue;
            incomingIds.push(normalizedId);
            if (['admin', 'superadmin'].includes(_role)) preserveNewerPassword(item, dbMap.get(normalizedId));
            else preserveMasterAccountAccess(item, dbMap.get(normalizedId));
            await client.query(
              `INSERT INTO mst_staffs (id, payload) VALUES ($1, $2)
               ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
              [normalizedId, JSON.stringify(item)]
            );
          }
          if (incomingIds.length > 0) {
            const placeholders = incomingIds.map((_, i) => `$${i + 1}`).join(', ');
            await client.query(`DELETE FROM mst_staffs WHERE id NOT IN (${placeholders})`, incomingIds);
          }
          for (const target of collectAccountsRequiringRevocation(
            dbMap,
            items,
            (item) => String(item.code || item.staff_code || item.nip || item.id || '').trim().toLowerCase()
          )) {
            pendingSessionRevocations.add(target);
          }
        };

        const saveStudents = async (items) => {
          if (!Array.isArray(items) || items.length === 0) return;
          // Fetch exited students to avoid resurrecting them
          const exitedRes = await client.query("SELECT nis FROM siswa_keluar WHERE deleted_at IS NULL");
          const exitedNisSet = new Set((exitedRes.rows || []).map(r => String(r.nis || '').trim().toLowerCase()));

          const existingRes = await client.query("SELECT id, payload FROM mst_students");
          const dbMap = new Map(existingRes.rows.map(r => {
            const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
            return [String(r.id).toLowerCase(), p];
          }));
          for (const item of items) {
            if (!item) continue;
            const nis = String(item.nis || item.code || item.id || '').trim();
            const normalizedId = nis.toLowerCase();
            if (!normalizedId) continue;
            if (exitedNisSet.has(normalizedId)) continue; // Skip mutated out students!
            const existingPayload = dbMap.get(normalizedId);
            if (!['admin', 'superadmin'].includes(_role)) {
              if (existingPayload) {
                item.password = existingPayload.password;
                item.hasChangedPassword = existingPayload.hasChangedPassword;
                item.passwordChangedAt = existingPayload.passwordChangedAt;
                item.mustChangePassword = existingPayload.mustChangePassword;
              } else {
                delete item.password;
                delete item.hasChangedPassword;
                delete item.passwordChangedAt;
                delete item.mustChangePassword;
              }
            } else {
              preserveNewerPassword(item, existingPayload);
            }
            if (!item.photo && existingPayload?.photo) {
              item.photo = existingPayload.photo;
            }
            await client.query(
              `INSERT INTO mst_students (id, payload) VALUES ($1, $2)
               ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
              [normalizedId, JSON.stringify(item)]
            );
          }
          for (const target of collectAccountsRequiringRevocation(
            dbMap,
            items,
            (item) => String(item.nis || item.code || item.id || '').trim().toLowerCase(),
            { revokeMissing: false }
          )) {
            pendingSessionRevocations.add(target);
          }
        };

        if (majors !== undefined) await saveToTable('mst_majors', majors, 'name');
        if (classes !== undefined) await saveToTable('mst_classes', classes, 'name');
        if (rooms !== undefined) await saveToTable('mst_rooms', rooms, 'id');
        if (subjects !== undefined) await saveToTable('mst_subjects', subjects, 'name');
        if (teachers !== undefined) await saveTeachers(teachers);
        if (staffs !== undefined) await saveStaffs(staffs);
        if (students !== undefined) await saveStudents(students);

        // Save the rest of the config back to app_data
        // Partial saves (such as teacher imports) must preserve unrelated settings.
        if (!Object.hasOwn(body.payload ?? {}, 'adminUser') || !['admin', 'superadmin'].includes(_role)) delete restPayload.adminUser;
        if (!['admin', 'superadmin'].includes(_role)) {
          delete restPayload.rolePermissions;
          delete restPayload.passwordResetRequests;
          delete restPayload.featureSettings;
          if (restPayload.appSettings && fullExistingPayload?.appSettings) {
            restPayload.appSettings.maintenance = fullExistingPayload.appSettings.maintenance;
            restPayload.appSettings.broadcastAlert = fullExistingPayload.appSettings.broadcastAlert;
            restPayload.appSettings.forceChangeDefaultPassword = fullExistingPayload.appSettings.forceChangeDefaultPassword;
          }
        }
        const savesSchedule = Object.hasOwn(restPayload, 'schedule') || Object.hasOwn(restPayload, 'timeSlots');
        const keepsCompactAssets = hasCompactBrandImageUrls(restPayload.appSettings);
        if (savesSchedule) {
          await client.query("SELECT pg_advisory_xact_lock(hashtext('kurmon-kbm-schedule'))");
        }
        if (savesSchedule || keepsCompactAssets) {
          const previous = await client.query("SELECT data FROM app_data WHERE store_key = 'main_store' FOR UPDATE");
          const stored = parseStoredData(previous.rows[0]?.data);
          if (keepsCompactAssets && stored?.appSettings) {
            // Dashboard URLs refer to the existing image. A new upload or an empty value is saved normally.
            restoreCompactBrandSettings(restPayload.appSettings, stored.appSettings);
          }
          if (savesSchedule) await saveKbmScheduleVersion(client, stored, restPayload);
        }
        await client.query(`
          INSERT INTO app_data (store_key, data) VALUES ('main_store', $1)
          ON CONFLICT (store_key) DO UPDATE SET data = (
            (app_data.data::jsonb - ARRAY['majors','classes','rooms','subjects','teachers','students','staffs'])
            || EXCLUDED.data::jsonb
          )::text, updated_at = CURRENT_TIMESTAMP
        `, [JSON.stringify(restPayload)]);
        await client.query('COMMIT');
        if (typeof ctx.revokeSessionsByTarget === 'function' && pendingSessionRevocations.size > 0) {
          for (const target of pendingSessionRevocations) {
            await ctx.revokeSessionsByTarget({ username: target }).catch(() => {});
          }
        }
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

      // Deteksi anomali penghapusan data massal & eskalasi role ke Admin sebelum/sesudah simpan
      if (typeof ctx.dispatchSecurityAlert === 'function' && fullExistingPayload) {
        // Hitung akun unik: baris kembar beda huruf besar/kecil bukan penghapusan massal.
        const countUnique = (items, keys) => (Array.isArray(items)
          ? new Set(items.map(item => String(keys.map(key => item?.[key]).find(Boolean) || '').trim().toLowerCase()).filter(Boolean)).size
          : undefined);
        const massEntities = [
          ['siswa', fullExistingPayload.students?.length, payload.students?.length],
          ['guru', countUnique(fullExistingPayload.teachers, ['code', 'nip', 'id']), countUnique(payload.teachers, ['code', 'nip', 'id'])],
          ['karyawan', countUnique(fullExistingPayload.staffs, ['code', 'staff_code', 'nip', 'id']), countUnique(payload.staffs, ['code', 'staff_code', 'nip', 'id'])],
          ['kelas', fullExistingPayload.classes?.length, payload.classes?.length],
          ['mapel', fullExistingPayload.subjects?.length, payload.subjects?.length],
        ];
        for (const [entity, beforeCount, afterCount] of massEntities) {
          if (afterCount === undefined) continue;
          const anomaly = detectMassDeleteAnomaly({ entity, beforeCount, afterCount });
          if (anomaly) {
            ctx.dispatchSecurityAlert({
              type: 'dataAnomaly',
              action: 'SECURITY_MASS_DELETE',
              level: 'critical',
              message: `Penghapusan massal data ${entity} terdeteksi!\nJumlah turun drastis dari ${anomaly.beforeCount} menjadi ${anomaly.afterCount} (-${anomaly.dropped} / -${anomaly.percent}%).`,
              req,
              session: _session,
              detail: `Mass delete ${entity}: ${anomaly.beforeCount} -> ${anomaly.afterCount} (-${anomaly.dropped})`,
              dedupeKey: `mass_delete:${entity}`,
            });
          }
        }
        const existingTeacherMap = new Map((fullExistingPayload.teachers || []).map(t => [String(t?.code || t?.nip || t?.id || '').trim().toLowerCase(), t]));
        const existingStaffMap = new Map((fullExistingPayload.staffs || []).map(s => [String(s?.code || s?.staff_code || s?.nip || s?.id || '').trim().toLowerCase(), s]));
        const escalated = [
          ...detectAdminRoleEscalation({ incomingList: payload.teachers, existingMap: existingTeacherMap }),
          ...detectAdminRoleEscalation({ incomingList: payload.staffs, existingMap: existingStaffMap }),
        ];
        if (escalated.length > 0) {
          const summary = escalated.slice(0, 5).map(e => `${e.name} (${e.previousRole} -> ${e.newRole})`).join(', ');
          ctx.dispatchSecurityAlert({
            type: 'dataAnomaly',
            action: 'SECURITY_ROLE_ESCALATION',
            level: 'critical',
            message: `Perubahan hak akses akun menjadi Admin/SuperAdmin terdeteksi!\nAkun: ${summary}`,
            req,
            session: _session,
            detail: `Role escalation to admin: ${summary}`,
            dedupeKey: `role_escalation:${escalated.map(e => e.id).join(',')}`,
          });
        }
      }

      // Trigger background sync for modules
      syncAllUsersToModules().catch(console.error);
      const session = getSession(req);
      if (session) {
        await logAudit(dbPool, session, req, "UPDATE", "system_data", "Menyimpan pembaruan data sistem (jadwal, guru, siswa, kelas, dll)");
      }
      
      send(req, res, 200, { ok: true });
    } catch (err) {
      console.error("Save Data Error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  return false;
}
