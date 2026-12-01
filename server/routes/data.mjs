import { generateStudentCardToken } from '../utils/studentCardSecurity.mjs';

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

  if (req.method === "GET" && url.pathname === "/api/data/public") {
    try {
      const payload = await readMainPayload();
      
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
        console.warn("Failed to merge relational tables on load", e);
      }

      send(req, res, 200, { ok: true, payload: payload ? toPublicPayload(payload) : null });
    } catch (err) {
      console.error("Load Data Error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/data/load") {
    if (!requireAuthenticated(req, res)) return true;
    try {
      const payload = await readMainPayload();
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
        payload.staffs = staffs.rows.map(r => { const p = r.payload; if (p && p.password) delete p.password; return p; });
      } catch (e) {
        console.warn("Failed to merge relational tables on load", e);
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
    if (!requireAuthenticated(req, res)) return true;
    try {
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
      const limit = Math.min(500, Math.max(1, parseInt(url.searchParams.get('limit') || '100', 10)));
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
    const _rawRole = String(_session?.role || '').toLowerCase().trim();
    const _rawSubrole = String(_session?.subrole || '').toLowerCase().trim();
    const _rawDivision = String(_session?.division || '').toLowerCase().trim();
    const _role = normalizeServerRole ? normalizeServerRole(_rawRole) : _rawRole;
    const isWaka =
      _role === 'waka' ||
      _rawRole.startsWith('waka') ||
      _rawSubrole.startsWith('waka') ||
      ['kesiswaan', 'kurikulum', 'hubin', 'sarpras', 'humas'].includes(_role);
    const isCustom = _role.startsWith('custom_') || _rawRole.startsWith('custom_');
    const DATA_SAVE_ALLOWED_ROLES = [
      'admin', 'superadmin', 'tu', 'tata_usaha', 'kepala_tu', 'staf_tu',
      'waka', 'kepsek', 'sekretaris_tu', 'bendahara',
      'kesiswaan', 'kurikulum', 'hubin', 'sarpras', 'humas'
    ];
    if (!DATA_SAVE_ALLOWED_ROLES.includes(_role) && !isWaka && !isCustom) {
      send(req, res, 403, {
        ok: false,
        error: 'Hanya admin, waka, atau TU yang dapat menyimpan data sistem.'
      });
      return true;
    }

    try {
      if (!dbPool) throw createDatabaseUnavailableError();
      const body = await readJsonBody(req);
      const payload = body.payload || {};
      
      // Preserve passwords and check if payload has actually changed
      let fullExistingPayload = null;
      try {
        const existingPayload = await readMainPayload();
        if (existingPayload) {
          // Restore admin password if not updated
          if (payload.adminUser) {
            payload.adminUser.password = payload.adminUser.password || existingPayload.adminUser?.password;
          } else if (existingPayload.adminUser) {
            payload.adminUser = existingPayload.adminUser;
          }
        }

        // Fetch passwords and current tables to get up-to-date snapshot for password restore and change detection
        const [dbTeachers, dbStaffs, dbStudents, dbMajors, dbClasses, dbRooms, dbSubjects] = await Promise.all([
          dbPool.query("SELECT id, payload FROM mst_teachers").catch(() => ({ rows: [] })),
          dbPool.query("SELECT id, payload FROM mst_staffs").catch(() => ({ rows: [] })),
          dbPool.query("SELECT id, payload FROM mst_students").catch(() => ({ rows: [] })),
          dbPool.query("SELECT payload FROM mst_majors").catch(() => ({ rows: [] })),
          dbPool.query("SELECT payload FROM mst_classes").catch(() => ({ rows: [] })),
          dbPool.query("SELECT payload FROM mst_rooms").catch(() => ({ rows: [] })),
          dbPool.query("SELECT payload FROM mst_subjects").catch(() => ({ rows: [] }))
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
        console.warn("Could not merge passwords on save:", e);
      }

      // Check if payload is identical to existing database state
      if (fullExistingPayload) {
        const isPayloadEqual = (a, b) => {
          if (!a || !b) return false;
          
          const keysToCompare = [
            'schedule', 'isGenerated', 'days', 'timeSlots', 'teachingLoads', 
            'teacherAvailability', 'classes', 'rooms', 'teachers', 'staffs', 
            'students', 'subjects', 'appSettings', 'customThemePresets', 
            'jpDurationMinutes', 'majors', 'rememberMe', 'layoutSettings', 
            'roomLayout', 'layoutDay', 'layoutByDay', 'layoutPreset', 
            'layoutBlockLabels', 'deletedHistory', 'advancedRules', 
            'expandedGroups', 'isSidebarCollapsed', 'attendanceSettings', 
            'featureSettings', 'syllabuses', 'syllabusCategories', 
            'dashboardMessages', 'academicCalendar', 'calendarCategories', 
            'rolePermissions', 'kedisiplinanSettings'
          ];

          const cleanObjectForCompare = (obj) => {
            if (obj === null || obj === undefined) return null;
            if (Array.isArray(obj)) {
              return obj.map(item => cleanObjectForCompare(item));
            }
            if (typeof obj === 'object') {
              const cleaned = {};
              const sortedKeys = Object.keys(obj).sort();
              for (const k of sortedKeys) {
                cleaned[k] = cleanObjectForCompare(obj[k]);
              }
              return cleaned;
            }
            return obj;
          };

          for (const key of keysToCompare) {
            const valA = cleanObjectForCompare(a[key]);
            const valB = cleanObjectForCompare(b[key]);
            const strA = JSON.stringify(valA);
            const strB = JSON.stringify(valB);
            if (strA !== strB) {
              console.log(`[SAVE] Payload diff found on key: ${key}`);
              // Uncomment to see exact diff: console.log(`A: ${strA}\nB: ${strB}`);
              return false;
            }
          }
          return true;
        };

        if (isPayloadEqual(payload, fullExistingPayload)) {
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
      
      const saveToTable = async (tableName, items, idKey = 'id') => {
        if (!Array.isArray(items)) return;
        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          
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

          await client.query('COMMIT');
        } catch (e) {
          await client.query('ROLLBACK');
          console.error(`Failed to save ${tableName}:`, e);
        } finally {
          client.release();
        }
      };

      const saveTeachers = async (items) => {
        if (!Array.isArray(items) || items.length === 0) return;
        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          const existingRes = await client.query("SELECT id, payload FROM mst_teachers");
          const dbMap = new Map(existingRes.rows.map(r => {
            const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
            return [String(r.id).toLowerCase(), p?.password];
          }));
          const incomingIds = [];
          for (const item of items) {
            if (!item) continue;
            const code = String(item.code || item.nip || item.id || '').trim();
            const normalizedId = code.toLowerCase();
            if (!normalizedId) continue;
            incomingIds.push(normalizedId);
            if (!item.password && dbMap.has(normalizedId)) {
              item.password = dbMap.get(normalizedId);
            }
            await client.query(
              `INSERT INTO mst_teachers (id, payload) VALUES ($1, $2)
               ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
              [normalizedId, JSON.stringify(item)]
            );
          }
          if (incomingIds.length > 0) {
            const placeholders = incomingIds.map((_, i) => `$${i + 1}`).join(', ');
            await client.query(`DELETE FROM mst_teachers WHERE LOWER(id) NOT IN (${placeholders})`, incomingIds);
          }
          await client.query('COMMIT');
        } catch (e) {
          await client.query('ROLLBACK');
          console.error("Failed to save teachers from /api/data/save:", e);
        } finally {
          client.release();
        }
      };

      const saveStaffs = async (items) => {
        if (!Array.isArray(items) || items.length === 0) return;
        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          const existingRes = await client.query("SELECT id, payload FROM mst_staffs");
          const dbMap = new Map(existingRes.rows.map(r => {
            const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
            return [String(r.id).toLowerCase(), p?.password];
          }));
          const incomingIds = [];
          for (const item of items) {
            if (!item) continue;
            const code = String(item.code || item.staff_code || item.nip || item.id || '').trim();
            const normalizedId = code.toLowerCase();
            if (!normalizedId) continue;
            incomingIds.push(normalizedId);
            if (!item.password && dbMap.has(normalizedId)) {
              item.password = dbMap.get(normalizedId);
            }
            await client.query(
              `INSERT INTO mst_staffs (id, payload) VALUES ($1, $2)
               ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
              [normalizedId, JSON.stringify(item)]
            );
          }
          if (incomingIds.length > 0) {
            const placeholders = incomingIds.map((_, i) => `$${i + 1}`).join(', ');
            await client.query(`DELETE FROM mst_staffs WHERE LOWER(id) NOT IN (${placeholders})`, incomingIds);
          }
          await client.query('COMMIT');
        } catch (e) {
          await client.query('ROLLBACK');
          console.error("Failed to save staffs from /api/data/save:", e);
        } finally {
          client.release();
        }
      };

      const saveStudents = async (items) => {
        if (!Array.isArray(items) || items.length === 0) return;
        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          // Fetch exited students to avoid resurrecting them
          const exitedRes = await client.query("SELECT nis FROM siswa_keluar WHERE deleted_at IS NULL").catch(() => ({ rows: [] }));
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
            if (!item.password && existingPayload?.password) {
              item.password = existingPayload.password;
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
          await client.query('COMMIT');
        } catch (e) {
          await client.query('ROLLBACK');
          console.error("Failed to save students from /api/data/save:", e);
        } finally {
          client.release();
        }
      };

      if (majors !== undefined) await saveToTable('mst_majors', majors, 'name');
      if (classes !== undefined) await saveToTable('mst_classes', classes, 'name');
      if (rooms !== undefined) await saveToTable('mst_rooms', rooms, 'id');
      if (subjects !== undefined) await saveToTable('mst_subjects', subjects, 'id');
      if (teachers !== undefined) await saveTeachers(teachers);
      if (staffs !== undefined) await saveStaffs(staffs);
      if (students !== undefined) await saveStudents(students);

      // Save the rest of the config back to app_data
      const dataString = JSON.stringify(restPayload);
      await dbPool.query(`
        INSERT INTO app_data (store_key, data) VALUES ('main_store', $1)
        ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP
      `, [dataString]);
      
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
