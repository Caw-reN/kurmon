import { createNisResolver } from '../utils/studentNis.mjs';
import { getRoleTimeConfig, isSecurityStaff } from '../utils/attendanceTimeConfig.mjs';
import { hasConfirmedPklParticipation } from '../utils/studentAttendanceSource.mjs';
import { encryptPassword, decryptPassword, HikvisionAPI } from '../hikvision-api.mjs';
import { createHash, timingSafeEqual } from 'node:crypto';
import {
  describeTcpProbeError,
  findTrackerEntryForDevice,
  loadDeviceHealthTracker,
  probeDeviceTcp,
  resolveRelayDeviceHealth,
  saveDeviceHealthTracker,
  updateDeviceHealthEntry
} from '../device-health.mjs';
import {
  expandPermitDateRange,
  isStrictAdminSession,
  loadPermitAdminNotes,
  loadPermitCustomCategories,
  normalizeCustomCategoryLabel,
  normalizePermitPersonType,
  resolvePermitPersonType,
  savePermitAdminNotes,
  savePermitCustomCategories
} from '../utils/guruPermitRange.mjs';

const sanitizePermitAttachment = (rawAttachment) => {
  if (rawAttachment === undefined || rawAttachment === null) return { ok: true, value: null };
  if (typeof rawAttachment !== 'string') {
    return { ok: false, error: "Lampiran tidak valid. Gunakan gambar (JPG/PNG/WebP) atau tautan resmi Google Drive." };
  }
  const trimmed = rawAttachment.trim();
  if (!trimmed) return { ok: true, value: null };
  const isValidDrive = /^https:\/\/(?:drive|docs)\.google\.com\//i.test(trimmed);
  const isValidRaster = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmed) && trimmed.length <= 3_000_000;
  if (!isValidDrive && !isValidRaster) {
    return { ok: false, error: "Lampiran tidak valid. Gunakan gambar (JPG/PNG/WebP) atau tautan resmi Google Drive." };
  }
  return { ok: true, value: trimmed };
};

export async function autoLinkHikvisionStudents(dbPool) {
  if (!dbPool) return;
  try {
    const studentsRes = await dbPool.query("SELECT payload FROM mst_students");
    const students = studentsRes.rows.map(r => r.payload);
    if (students.length === 0) return;

    const hikStudentsRes = await dbPool.query(`
      SELECT * FROM hikvision_students 
      WHERE class_name NOT IN ('guru', 'karyawan', 'staff') OR class_name IS NULL OR class_name = 'siswa'
    `);

    const byNis = new Map(students.map(s => [String(s.nis || s.code || s.id || '').trim().toLowerCase(), s]));
    const resolveStudent = createNisResolver(byNis.keys());
    for (const h of hikStudentsRes.rows) {
      const hNis = String(h.nis || '').trim().toLowerCase();
      const matched = byNis.get(resolveStudent(hNis));

      if (matched) {
        const fullNis = matched.nis || matched.code || matched.id;
        const className = matched.kelas || matched.class_name || h.class_name;

        if (h.nis !== fullNis || h.class_name !== className) {
          const existing = await dbPool.query(
            "SELECT id FROM hikvision_students WHERE LOWER(nis) = LOWER($1) AND id != $2",
            [fullNis, h.id]
          );
          if (existing.rows.length > 0) {
            // Transfer log reference to full canonical NIS and delete orphan duplicate record
            await dbPool.query(
              "DELETE FROM hikvision_logs l1 USING hikvision_logs l2 WHERE l1.employee_id = $2 AND l2.employee_id = $1 AND l1.device_id = l2.device_id AND l1.timestamp = l2.timestamp",
              [fullNis, h.nis]
            );
            await dbPool.query(
              "UPDATE hikvision_logs SET employee_id = $1 WHERE employee_id = $2",
              [fullNis, h.nis]
            );
            await dbPool.query("DELETE FROM hikvision_students WHERE id = $1", [h.id]);
          } else {
            await dbPool.query(
              "UPDATE hikvision_students SET nis = $1, class_name = $2 WHERE id = $3",
              [fullNis, className, h.id]
            );
            await dbPool.query(
              "DELETE FROM hikvision_logs l1 USING hikvision_logs l2 WHERE l1.employee_id = $2 AND l2.employee_id = $1 AND l1.device_id = l2.device_id AND l1.timestamp = l2.timestamp",
              [fullNis, h.nis]
            );
            await dbPool.query(
              "UPDATE hikvision_logs SET employee_id = $1 WHERE employee_id = $2",
              [fullNis, h.nis]
            );
          }
        }
      }
    }
  } catch (e) {
    console.warn("autoLinkHikvisionStudents warning:", e.message);
  }
}


export async function autoLinkHikvisionTeachersAndStaffs(dbPool) {
  if (!dbPool) return;
  try {
    const resT = await dbPool.query("SELECT payload FROM mst_teachers");
    const teachers = resT.rows.map(r => r.payload);
    
    const resS = await dbPool.query("SELECT payload FROM mst_staffs");
    const staffs = resS.rows.map(r => r.payload);
    
    const allEmployees = [...teachers, ...staffs];
    if (allEmployees.length === 0) return;

    const hikRes = await dbPool.query(`
      SELECT * FROM hikvision_students 
      WHERE class_name IN ('guru', 'karyawan', 'staff') OR class_name IS NULL
    `);

    for (const h of hikRes.rows) {
      const hNis = String(h.nis || '').trim().toLowerCase();
      const hName = String(h.name || '').trim().toLowerCase();
      
      // JANGAN PERNAH SYNC ADMIN MACHINE!
      if (hName === 'ngadmin' || hName.includes('admin')) {
        continue;
      }

      const matched = allEmployees.find(e => {
        const eNis = String(e.code || e.nip || e.staff_code || '').trim().toLowerCase();
        const eName = String(e.name || e.nama || '').trim().toLowerCase();
        
        return (
          (eNis && hNis && eNis === hNis) ||
          (eName && hName && eName === hName)
        );
      });

      if (matched) {
        const fullNis = matched.code || matched.nip || matched.staff_code;
        const className = matched.role === 'waka' || matched.role === 'kepsek' || matched.role === 'guru' ? 'guru' : 'karyawan';

        if (h.nis !== fullNis || h.class_name !== className) {
          const existing = await dbPool.query(
            "SELECT id FROM hikvision_students WHERE LOWER(nis) = LOWER($1) AND id != $2",
            [fullNis, h.id]
          );
          if (existing.rows.length > 0) {
            await dbPool.query(
              "UPDATE hikvision_logs SET employee_id = $1 WHERE employee_id = $2",
              [fullNis, h.nis]
            );
            await dbPool.query("DELETE FROM hikvision_students WHERE id = $1", [h.id]);
          } else {
            await dbPool.query(
              "UPDATE hikvision_students SET nis = $1, class_name = $2 WHERE id = $3",
              [fullNis, className, h.id]
            );
            await dbPool.query(
              "UPDATE hikvision_logs SET employee_id = $1 WHERE employee_id = $2",
              [fullNis, h.nis]
            );
          }
        }
      }
    }
  } catch (e) {
    console.warn("autoLinkHikvisionTeachersAndStaffs warning:", e.message);
  }
}

export async function handleHikvisionRoutes(req, res, url, ctx) {
  const { dbPool, send, sendDatabaseError, requireAuthenticated, requireAdmin, getSession, readJsonBody, readMainPayload, isMonitoringAdmin, isAdminRole } = ctx;

  const isDeviceAdmin = (session) => {
    const role = String(session?.role || '').toLowerCase();
    return (typeof isAdminRole === 'function' && isAdminRole(role)) ||
      ['admin', 'superadmin', 'super_admin', 'tu', 'tata_usaha', 'waka', 'kepsek'].includes(role) ||
      Boolean(session?.isSuperAdmin) ||
      Boolean(session?.isAdmin);
  };


  async function getHikvisionConfig() {
    const defaultSchedules = {
      kampus_a: {
        siswa: {
          regular: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "16:30" },
          jumat: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "11:20", pulang_close: "16:30" },
          sabtu: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "12:00", pulang_close: "15:00" }
        },
        guru: {
          regular: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "17:00" },
          jumat: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "11:20", pulang_close: "17:00" },
          sabtu: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "12:00", pulang_close: "15:00" }
        },
        karyawan: {
          regular: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:00", pulang_close: "17:30" },
          jumat: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:00", pulang_close: "17:30" },
          sabtu: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "12:00", pulang_close: "15:00" }
        }
      },
      kampus_b: {
        siswa: {
          regular: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "16:30" },
          jumat: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:30", pulang_close: "17:30" },
          sabtu: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "12:00", pulang_close: "15:00" }
        },
        guru: {
          regular: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "17:00" },
          jumat: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:30", pulang_close: "17:00" },
          sabtu: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "12:00", pulang_close: "15:00" }
        },
        karyawan: {
          regular: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:00", pulang_close: "17:30" },
          jumat: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:30", pulang_close: "17:30" },
          sabtu: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "12:00", pulang_close: "15:00" }
        }
      }
    };

    const defaultConf = {
      masuk_open: "05:30",
      masuk_late: "07:01",
      masuk_close: "11:00",
      pulang_open: "14:00",
      pulang_close: "16:30",
      siswa: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "16:30" },
      guru: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "17:00" },
      karyawan: { masuk_open: "05:30", masuk_late: "07:01", masuk_close: "11:00", pulang_open: "15:00", pulang_close: "17:30" },
      schedules: defaultSchedules,
      notify_role: "none",
      notify_custom_phone: ""
    };
    try {
      const res = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config'");
      if (res.rowCount > 0 && res.rows[0].data) {
        const parsed = typeof res.rows[0].data === 'string' ? JSON.parse(res.rows[0].data) : res.rows[0].data;
        return {
          ...defaultConf,
          ...parsed,
          schedules: {
            kampus_a: { ...(defaultSchedules.kampus_a), ...(parsed.schedules?.kampus_a || {}) },
            kampus_b: { ...(defaultSchedules.kampus_b), ...(parsed.schedules?.kampus_b || {}) }
          }
        };
      }
    } catch (e) {
      console.error("Error getHikvisionConfig:", e);
    }
    return defaultConf;
  }


    if (req.method === 'POST' && url.pathname === '/api/hikvision/relay/logs') {
      const secret = process.env.ATTENDANCE_RELAY_TOKEN || '';
      const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const expectedHash = createHash('sha256').update(secret).digest();
      const suppliedHash = createHash('sha256').update(supplied).digest();
      if (secret.length < 32 || !timingSafeEqual(expectedHash, suppliedHash)) {
        return send(req, res, 403, { ok: false, error: 'Relay absensi tidak diizinkan.' });
      }
      let logs;
      try {
        const body = await readJsonBody(req, 256 * 1024);
        logs = body?.logs;
      } catch {
        return send(req, res, 400, { ok: false, error: 'Payload relay tidak valid atau terlalu besar.' });
      }
      if (!Array.isArray(logs) || logs.length === 0 || logs.length > 500 || logs.some(l =>
        !l || typeof l.ip_address !== 'string' || !/^[a-zA-Z0-9.:-]{1,100}$/.test(l.ip_address) ||
        typeof l.employee_id !== 'string' || !/^[a-zA-Z0-9._-]{1,50}$/.test(l.employee_id) ||
        typeof l.timestamp !== 'string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(l.timestamp) ||
        !['siswa', 'guru', 'karyawan'].includes(l.person_type) ||
        !['siswa', 'guru', 'karyawan', 'staff'].includes(l.device_type) ||
        typeof l.event_type !== 'string' || !/^\d+-(38|75|104|1)$/.test(l.event_type) ||
        (l.person_type === 'siswa' && l.event_type.endsWith('-1')) ||
        (l.location != null && (typeof l.location !== 'string' || l.location.length > 255))
      )) {
        return send(req, res, 400, { ok: false, error: 'Format log relay tidak valid.' });
      }
      try {
        if (logs.some(l => l.person_type === 'siswa')) {
          const master = await dbPool.query('SELECT EXISTS (SELECT 1 FROM mst_students LIMIT 1) AS has_students');
          if (!master.rows[0]?.has_students) {
            return send(req, res, 409, { ok: false, error: 'Data master siswa di server kosong; sinkronkan data master sebelum mengirim absensi.' });
          }
        }
        for (const [ip, device] of new Map(logs.map(l => [l.ip_address, l])).entries()) {
          const existing = await dbPool.query('SELECT id FROM hikvision_devices WHERE ip_address = $1 ORDER BY id LIMIT 1', [ip]);
          if (!existing.rows.length) {
            await dbPool.query(`INSERT INTO hikvision_devices (ip_address, location, username, encrypted_password, iv_vector, device_type, relay_only)
              VALUES ($1, $2, 'relay', '', '', $3, true)`, [ip, device.location || ip, device.device_type]);
          }
        }
        const inserted = await dbPool.query(`
          INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type, person_type, created_at)
          SELECT d.id, x.employee_id, x."timestamp"::timestamp, x.event_type, x.person_type, CURRENT_TIMESTAMP
          FROM jsonb_to_recordset($1::jsonb) AS x(ip_address text, employee_id text, "timestamp" text, event_type text, person_type text)
          JOIN LATERAL (SELECT id FROM hikvision_devices WHERE ip_address = x.ip_address AND relay_only = true ORDER BY id LIMIT 1) d ON true
          ON CONFLICT (device_id, employee_id, timestamp) DO NOTHING
        `, [JSON.stringify(logs)]);
        global._hikvDashCache = null;
        global._matrixCache = {};
        return send(req, res, 200, { ok: true, received: logs.length, inserted: inserted.rowCount || 0 });
      } catch (error) {
        return sendDatabaseError(req, res, error);
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/hikvision/relay/heartbeat') {
      const secret = process.env.ATTENDANCE_RELAY_TOKEN || '';
      const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const expectedHash = createHash('sha256').update(secret).digest();
      const suppliedHash = createHash('sha256').update(supplied).digest();
      if (secret.length < 32 || !timingSafeEqual(expectedHash, suppliedHash)) {
        return send(req, res, 403, { ok: false, error: 'Heartbeat relay absensi tidak diizinkan.' });
      }
      let devices;
      try {
        const body = await readJsonBody(req, 128 * 1024);
        devices = body?.devices;
      } catch {
        return send(req, res, 400, { ok: false, error: 'Payload heartbeat relay tidak valid atau terlalu besar.' });
      }
      if (!Array.isArray(devices) || devices.length === 0 || devices.length > 100 || devices.some(d =>
        !d || typeof d.ip_address !== 'string' || !/^[a-zA-Z0-9.:-]{1,100}$/.test(d.ip_address) ||
        typeof d.is_online !== 'boolean' ||
        (d.device_type != null && !['siswa', 'guru', 'karyawan', 'staff'].includes(d.device_type)) ||
        (d.location != null && (typeof d.location !== 'string' || d.location.length > 255))
      )) {
        return send(req, res, 400, { ok: false, error: 'Format heartbeat perangkat tidak valid.' });
      }
      try {
        const tracker = await loadDeviceHealthTracker(dbPool);
        const now = Date.now();
        global._deviceOnlineStatus = global._deviceOnlineStatus || {};
        global._deviceOfflineSince = global._deviceOfflineSince || {};
        let updated = 0;

        for (const item of devices) {
          const existing = await dbPool.query(
            'SELECT id, location, device_type, relay_only FROM hikvision_devices WHERE ip_address = $1 ORDER BY id LIMIT 1',
            [item.ip_address]
          );
          let deviceId;
          let loc = item.location || item.ip_address;
          let dtype = item.device_type || 'siswa';
          if (existing.rows.length) {
            if (!existing.rows[0].relay_only) continue;
            deviceId = existing.rows[0].id;
            loc = existing.rows[0].location || loc;
            dtype = existing.rows[0].device_type || dtype;
          } else {
            const ins = await dbPool.query(
              `INSERT INTO hikvision_devices (ip_address, location, username, encrypted_password, iv_vector, device_type, relay_only)
               VALUES ($1, $2, 'relay', '', '', $3, true) RETURNING id`,
              [item.ip_address, loc, dtype]
            );
            deviceId = ins.rows[0]?.id;
          }

          const checkedAtMs = item.checked_at ? Date.parse(item.checked_at) : now;
          const offlineSinceMs = item.offline_since ? Date.parse(item.offline_since) : null;
          const entry = updateDeviceHealthEntry(tracker, {
            deviceId,
            ip: item.ip_address,
            isOnline: item.is_online,
            errorMsg: typeof item.error === 'string' ? item.error.slice(0, 200) : '',
            latency: item.latency != null && Number.isFinite(Number(item.latency)) ? Number(item.latency) : null,
            loc,
            type: dtype,
            source: 'relay_heartbeat',
            checkedAt: Number.isFinite(checkedAtMs) ? checkedAtMs : now,
            offlineSinceOverride: Number.isFinite(offlineSinceMs) ? offlineSinceMs : null
          }, now);
          updated++;

          global._deviceOnlineStatus[item.ip_address] = Boolean(entry.isOnline);
          if (entry.isOnline) {
            delete global._deviceOfflineSince[item.ip_address];
          } else if (entry.offlineSince) {
            global._deviceOfflineSince[item.ip_address] = new Date(entry.offlineSince).toISOString();
          }
        }

        if (updated) {
          await saveDeviceHealthTracker(dbPool, tracker);
          global._hikvDashCache = null;
        }
        return send(req, res, 200, { ok: true, updated });
      } catch (error) {
        return sendDatabaseError(req, res, error);
      }
    }

    if (req.method === "GET" && url.pathname === "/api/hikvision/dashboard") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').trim().toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Akses dashboard mesin absensi ditolak untuk akun siswa." });
      }
      try {
        const todayJkt = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
        global._hikvDashCache = global._hikvDashCache || { time: 0, data: null, date: null };
        if (global._hikvDashCache.date === todayJkt && Date.now() - global._hikvDashCache.time < 60000 && global._hikvDashCache.data) {
          return send(req, res, 200, global._hikvDashCache.data);
        }

        // Run devices query + attendance config + all log queries + health tracker IN PARALLEL
        const [devicesResult, hConfig, recentLogsRes, staffLogsRes, teacherLogsRes, lastSeenRes, deviceTracker] = await Promise.all([
          dbPool.query(`SELECT d.* FROM hikvision_devices d ORDER BY d.device_type, d.location`),
          getHikvisionConfig(),
          // Siswa logs: use precomputed first-scan via subquery in SQL (avoid full table scan in JS)
          dbPool.query(`
            SELECT DISTINCT ON (COALESCE(ms.payload->>'nis', hs.nis, l.employee_id))
              l.*, d.ip_address, d.device_type,
              COALESCE(ms.payload->>'nis', hs.nis, l.employee_id) as canonical_nis,
              COALESCE(
                COALESCE(mst.payload->>'name', mst.payload->>'nama'),
                COALESCE(msf.payload->>'name', msf.payload->>'nama'),
                ms.payload->>'name', ms.payload->>'nama', hs.name, l.employee_id
              ) as student_name,
              COALESCE(
                COALESCE(mst.payload->>'name', mst.payload->>'nama'),
                COALESCE(msf.payload->>'name', msf.payload->>'nama'),
                ms.payload->>'name', ms.payload->>'nama', hs.name, l.employee_id
              ) as name,
              COALESCE(
                NULLIF(NULLIF(ms.payload->>'class_name','siswa'),'-'),
                NULLIF(NULLIF(ms.payload->>'kelas','siswa'),'-'),
                NULLIF(NULLIF(hs.class_name,'siswa'),'-'),'-'
              ) as class_name,
              CASE
                WHEN msf.id IS NOT NULL THEN 'karyawan'
                WHEN mst.id IS NOT NULL THEN 'guru'
                WHEN l.employee_id ~* '^k[0-9]+' THEN 'karyawan'
                WHEN (l.employee_id ~* '^[0-9]{1,3}$' AND ms.id IS NULL) THEN 'guru'
                WHEN ms.id IS NOT NULL OR (hs.id IS NOT NULL AND hs.class_name NOT IN ('guru','karyawan','staff')) THEN 'siswa'
                WHEN d.device_type IN ('karyawan','staff') THEN 'karyawan'
                WHEN d.device_type = 'guru' THEN 'guru'
                ELSE 'siswa'
              END as true_person_type
            FROM hikvision_logs l
            JOIN hikvision_devices d ON l.device_id = d.id
            LEFT JOIN mst_students ms ON ms.payload->>'nis' = l.employee_id OR ms.payload->>'code' = l.employee_id OR (CHAR_LENGTH(l.employee_id) >= 6 AND (ms.payload->>'nis' LIKE ('%' || l.employee_id) OR l.employee_id LIKE ('%' || (ms.payload->>'nis'))))
            LEFT JOIN hikvision_students hs ON hs.nis = l.employee_id OR (CHAR_LENGTH(l.employee_id) >= 6 AND (hs.nis LIKE '%' || l.employee_id OR l.employee_id LIKE '%' || hs.nis))
            LEFT JOIN mst_teachers mst ON (mst.payload->>'code' = l.employee_id OR mst.payload->>'nip' = l.employee_id) AND l.employee_id !~* '^[0-9]{7,}'
              AND NOT EXISTS (SELECT 1 FROM hikvision_students h_chk WHERE h_chk.nis = l.employee_id AND (h_chk.name ILIKE '%admin%' OR h_chk.name = 'NGADMIN'))
            LEFT JOIN mst_staffs msf ON (msf.payload->>'staff_code' = l.employee_id OR msf.payload->>'code' = l.employee_id) AND l.employee_id !~* '^[0-9]{7,}'
              AND NOT EXISTS (SELECT 1 FROM hikvision_students h_chk WHERE h_chk.nis = l.employee_id AND (h_chk.name ILIKE '%admin%' OR h_chk.name = 'NGADMIN'))
            WHERE CAST(l.timestamp AS DATE) = $1
              AND (ms.id IS NOT NULL OR mst.id IS NOT NULL OR msf.id IS NOT NULL)
              AND (mst.id IS NOT NULL OR msf.id IS NOT NULL OR l.event_type ~ '^[0-9]+-(38|75|104)$')
            ORDER BY COALESCE(ms.payload->>'nis', hs.nis, l.employee_id), l.timestamp ASC
          `, [todayJkt]),
          // Staff logs: dedicated query
          dbPool.query(`
            SELECT DISTINCT ON (l.employee_id)
              l.*, d.ip_address, d.device_type,
              COALESCE(msf.payload->>'name', msf.payload->>'nama', l.employee_id) as student_name,
              COALESCE(msf.payload->>'name', msf.payload->>'nama', l.employee_id) as name,
              '-' as class_name, 'karyawan' as true_person_type
            FROM hikvision_logs l
            JOIN hikvision_devices d ON l.device_id = d.id
            LEFT JOIN mst_staffs msf ON (msf.payload->>'staff_code' = l.employee_id OR msf.payload->>'code' = l.employee_id)
              AND NOT EXISTS (SELECT 1 FROM hikvision_students h_chk WHERE h_chk.nis = l.employee_id AND (h_chk.name ILIKE '%admin%' OR h_chk.name = 'NGADMIN'))
            WHERE CAST(l.timestamp AS DATE) = $1 AND msf.id IS NOT NULL
            ORDER BY l.employee_id, l.timestamp ASC
          `, [todayJkt]),
          // Teacher logs: dedicated query
          dbPool.query(`
            SELECT DISTINCT ON (l.employee_id)
              l.*, d.ip_address, d.device_type,
              COALESCE(mst.payload->>'name', mst.payload->>'nama', l.employee_id) as student_name,
              COALESCE(mst.payload->>'name', mst.payload->>'nama', l.employee_id) as name,
              '-' as class_name, 'guru' as true_person_type
            FROM hikvision_logs l
            JOIN hikvision_devices d ON l.device_id = d.id
            LEFT JOIN mst_teachers mst ON (mst.payload->>'code' = l.employee_id OR mst.payload->>'nip' = l.employee_id)
              AND NOT EXISTS (SELECT 1 FROM hikvision_students h_chk WHERE h_chk.nis = l.employee_id AND (h_chk.name ILIKE '%admin%' OR h_chk.name = 'NGADMIN'))
            WHERE CAST(l.timestamp AS DATE) = $1 AND mst.id IS NOT NULL
            ORDER BY l.employee_id, l.timestamp ASC
          `, [todayJkt]),
          // Last seen per device from logs
          dbPool.query(`
            SELECT device_id, MAX(timestamp) as last_seen
            FROM hikvision_logs
            GROUP BY device_id
          `).catch(() => ({ rows: [] })),
          // Unified device health tracker (shared with Telegram Bot & Relay Heartbeat)
          loadDeviceHealthTracker(dbPool)
        ]);

        const devicesRows = devicesResult.rows;

        const lastSeenMap = {};
        for (const r of (lastSeenRes?.rows || [])) {
          if (r.device_id && r.last_seen) {
            lastSeenMap[String(r.device_id)] = r.last_seen;
          }
        }

        global._deviceOnlineStatus = global._deviceOnlineStatus || {};
        global._deviceOfflineSince = global._deviceOfflineSince || {};

        // Check device online status IN PARALLEL using unified TCP probe (direct) or Relay Heartbeat (relay_only)
        const nowMs = Date.now();
        let trackerMutated = false;
        await Promise.all(devicesRows.map(async (dev) => {
          const devLastSeen = lastSeenMap[String(dev.id)] || null;
          const existingTrack = findTrackerEntryForDevice(deviceTracker, dev);

          if (dev.relay_only) {
            const relayHealth = resolveRelayDeviceHealth(existingTrack, nowMs);
            dev.is_online = relayHealth.isOnline;
            dev.offline_since = relayHealth.offlineSince;
            dev.latency = relayHealth.latency;
            dev.health_source = relayHealth.healthSource;
            dev.health_error = relayHealth.healthError;
            dev.heartbeat_at = relayHealth.heartbeatAt;
          } else {
            const probeRes = await probeDeviceTcp(dev.ip_address, 80, 2500);
            const errMsg = probeRes.ok ? '' : describeTcpProbeError(probeRes);
            const updatedEntry = updateDeviceHealthEntry(deviceTracker, {
              deviceId: dev.id,
              ip: dev.ip_address,
              isOnline: probeRes.ok,
              errorMsg: errMsg,
              latency: probeRes.latency,
              loc: dev.location,
              type: dev.device_type,
              source: 'direct_tcp',
              checkedAt: nowMs
            }, nowMs);
            trackerMutated = true;

            dev.is_online = Boolean(updatedEntry.isOnline);
            dev.offline_since = updatedEntry.isOnline
              ? null
              : (updatedEntry.offlineSince ? new Date(updatedEntry.offlineSince).toISOString() : null);
            dev.latency = updatedEntry.latency ?? null;
            dev.health_source = 'direct_tcp';
            dev.health_error = updatedEntry.lastError || '';
            dev.heartbeat_at = new Date(nowMs).toISOString();
          }

          dev.last_seen = devLastSeen;
          global._deviceOnlineStatus[dev.ip_address] = Boolean(dev.is_online);
          if (dev.is_online) {
            delete global._deviceOfflineSince[dev.ip_address];
          } else if (dev.offline_since) {
            global._deviceOfflineSince[dev.ip_address] = dev.offline_since;
          } else {
            delete global._deviceOfflineSince[dev.ip_address];
          }
        }));
        if (trackerMutated) {
          saveDeviceHealthTracker(dbPool, deviceTracker).catch(() => {});
        }

        const siswaMasukLate = (hConfig?.siswa?.masuk_late || "07:15") + ":00";
        const siswaMasukClose = (hConfig?.siswa?.masuk_end || hConfig?.siswa?.masuk_close || hConfig?.masuk_close || "11:00") + ":00";
        const guruMasukLate = (hConfig?.guru?.masuk_late || hConfig?.masuk_late || "07:00") + ":00";
        const guruMasukClose = (hConfig?.guru?.masuk_end || hConfig?.guru?.masuk_close || hConfig?.masuk_close || "11:00") + ":00";
        const karyawanMasukLate = (hConfig?.karyawan?.masuk_late || hConfig?.masuk_late || "07:00") + ":00";
        const karyawanMasukClose = (hConfig?.karyawan?.masuk_end || hConfig?.karyawan?.masuk_close || hConfig?.masuk_close || "11:00") + ":00";

        let academicCalendar = [];
        try {
          const mainRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store' LIMIT 1");
          if (mainRes.rows.length > 0 && mainRes.rows[0].data) {
            const m = typeof mainRes.rows[0].data === 'string' ? JSON.parse(mainRes.rows[0].data) : mainRes.rows[0].data;
            academicCalendar = m?.academicCalendar || [];
          }
        } catch {}

        const isHolidayDate = (dateStr) => {
          if (!dateStr) return false;
          const d = new Date(dateStr + 'T12:00:00Z');
          const day = d.getUTCDay();
          if (day === 0 || day === 6) return true;
          return academicCalendar.some(evt => {
            const s = evt.dateStart || evt.date;
            const e = evt.dateEnd || s;
            if (dateStr >= s && dateStr <= e) {
              return evt.isHoliday === true || evt.isHoliday === 'true' || String(evt.title || '').toLowerCase().includes('libur');
            }
            return false;
          });
        };

        // Since we use DISTINCT ON (employee_id) ORDER BY employee_id, timestamp ASC,
        // each row is already the FIRST scan — no JS dedup loop needed
        const mapLogStatus = (r) => {
          let scanTime = "";
          let scanDate = "";
          if (r.timestamp instanceof Date) {
            scanDate = r.timestamp.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
            scanTime = r.timestamp.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
          } else {
            const tsStr = String(r.timestamp || '');
            scanDate = tsStr.substring(0, 10);
            if (tsStr.includes('T')) scanTime = tsStr.split('T')[1].substring(0, 8);
            else if (tsStr.match(/\d{2}:\d{2}:\d{2}/)) scanTime = tsStr.match(/\d{2}:\d{2}:\d{2}/)[0];
            else scanTime = tsStr.substring(11, 19);
          }
          const personType = String(r.true_person_type).toLowerCase();
          let lateLimit = siswaMasukLate, closeLimit = siswaMasukClose;
          if (personType === 'karyawan') { lateLimit = karyawanMasukLate; closeLimit = karyawanMasukClose; }
          else if (personType === 'guru') { lateLimit = guruMasukLate; closeLimit = guruMasukClose; }
          
          const isHoliday = isHolidayDate(scanDate);
          const status = (!isHoliday && lateLimit && scanTime > lateLimit) ? 'terlambat' : 'hadir';
          return { ...r, status, role_type: personType === 'karyawan' ? 'KARYAWAN' : (personType === 'guru' ? 'GURU' : 'SISWA') };
        };

        const responseData = {
          ok: true,
          devices: devicesRows.map(({ encrypted_password, iv_vector, ...device }) => ({ ...device, has_password: Boolean(encrypted_password && iv_vector) })),
          recentLogs: recentLogsRes.rows.map(mapLogStatus),
          staffLogs: staffLogsRes.rows.map(mapLogStatus),
          teacherLogs: teacherLogsRes.rows.map(mapLogStatus),
          attendanceConfig: hConfig
        };
        global._hikvDashCache = { date: todayJkt, time: Date.now(), data: responseData };
        send(req, res, 200, responseData);
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/hikvision/devices") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isDeviceAdmin(session) && String(session.role || '').trim().toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Akses daftar perangkat absensi ditolak." });
      }
      if (!isDeviceAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya Administrator yang dapat melihat konfigurasi perangkat." });
      }
      try {
        const [{ rows }, deviceTracker] = await Promise.all([
          dbPool.query("SELECT * FROM hikvision_devices ORDER BY device_type, location, id"),
          loadDeviceHealthTracker(dbPool)
        ]);
        const nowMs = Date.now();
        global._deviceOnlineStatus = global._deviceOnlineStatus || {};
        global._deviceOfflineSince = global._deviceOfflineSince || {};
        for (const dev of rows) {
          const track = findTrackerEntryForDevice(deviceTracker, dev);
          if (dev.relay_only) {
            const relayHealth = resolveRelayDeviceHealth(track, nowMs);
            dev.is_online = relayHealth.isOnline;
            dev.offline_since = relayHealth.offlineSince;
            dev.health_source = relayHealth.healthSource;
            dev.health_error = relayHealth.healthError;
          } else if (track) {
            dev.is_online = Boolean(track.isOnline);
            dev.offline_since = track.isOnline ? null : (track.offlineSince ? new Date(track.offlineSince).toISOString() : null);
            dev.health_source = track.source || 'direct_tcp';
            dev.health_error = track.lastError || '';
          } else {
            dev.is_online = global._deviceOnlineStatus[dev.ip_address] || false;
            dev.offline_since = global._deviceOfflineSince[dev.ip_address] || null;
          }
        }
        const safeRows = rows.map(({ encrypted_password, iv_vector, ...device }) => ({ ...device, has_password: Boolean(encrypted_password && iv_vector) }));
        send(req, res, 200, { ok: true, data: safeRows, devices: safeRows });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/hikvision/devices") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isDeviceAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya Administrator yang dapat menambahkan perangkat." });
      }
      try {
        const body = await readJsonBody(req);
        const { ip_address, location, username, encrypted_password, class_id, device_type, relay_only } = body;
        if (relay_only !== true && (!username || username === 'relay' || !encrypted_password)) {
          return send(req, res, 400, { ok: false, error: 'Koneksi langsung memerlukan username dan password ISAPI mesin.' });
        }
        const { encrypted, iv } = encryptPassword(encrypted_password);
        await dbPool.query(
          "INSERT INTO hikvision_devices (ip_address, location, username, encrypted_password, iv_vector, class_id, device_type, relay_only, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)",
          [ip_address, location, username, encrypted, iv, class_id || null, device_type || 'siswa', relay_only === true]
        );
        global._hikvDashCache = null;
        send(req, res, 200, { ok: true, message: "Perangkat berhasil ditambahkan" });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "PUT" && url.pathname.startsWith("/api/hikvision/devices/")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isDeviceAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya Administrator yang dapat mengubah data perangkat." });
      }
      try {
        const id = url.pathname.split("/").pop();
        const body = await readJsonBody(req);
        const { ip_address, location, username, encrypted_password, class_id, device_type, relay_only } = body;
        if (relay_only !== undefined && typeof relay_only !== 'boolean') {
          return send(req, res, 400, { ok: false, error: 'Mode koneksi perangkat tidak valid.' });
        }
        
        // Fetch existing to check if password changed
        const existingRes = await dbPool.query("SELECT encrypted_password, iv_vector, username, relay_only FROM hikvision_devices WHERE id = $1", [id]);
        const existing = existingRes.rows[0];
        if (!existing) return send(req, res, 404, { ok: false, error: 'Perangkat tidak ditemukan.' });
        if (relay_only === false && (!username || username === 'relay' || (!encrypted_password && !existing.encrypted_password))) {
          return send(req, res, 400, { ok: false, error: 'Koneksi langsung memerlukan username dan password ISAPI mesin.' });
        }
        let finalPass = existing.encrypted_password;
        let finalIv = existing.iv_vector;
        if (encrypted_password) {
          const { encrypted, iv } = encryptPassword(encrypted_password);
          finalPass = encrypted;
          finalIv = iv;
        }

        await dbPool.query(
          "UPDATE hikvision_devices SET ip_address = $1, location = $2, username = $3, encrypted_password = $4, iv_vector = $5, class_id = $6, device_type = $7, relay_only = COALESCE($8, relay_only) WHERE id = $9",
          [ip_address, location, username, finalPass, finalIv, class_id || null, device_type || 'siswa', relay_only ?? null, id]
        );
        global._hikvDashCache = null;
        send(req, res, 200, { ok: true, message: "Perangkat berhasil diupdate" });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/hikvision/devices/")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isDeviceAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya Administrator yang dapat menghapus perangkat." });
      }
      try {
        const id = url.pathname.split("/").pop();
        await dbPool.query("DELETE FROM hikvision_devices WHERE id = $1", [id]);
        global._hikvDashCache = null;
        send(req, res, 200, { ok: true, message: "Perangkat berhasil dihapus" });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/hikvision/report") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').trim().toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Akses laporan absensi ditolak untuk akun siswa." });
      }
      try {
        const startDate = url.searchParams.get("startDate");
        const endDate = url.searchParams.get("endDate");
        const deviceId = url.searchParams.get("deviceId");
        const reportType = url.searchParams.get("type") || 'siswa'; // siswa | guru | karyawan

        const nameCoalesce = `COALESCE(
           (SELECT COALESCE(payload->>'name', payload->>'nama') FROM mst_teachers WHERE payload->>'code' = l.employee_id OR id = l.employee_id OR payload->>'nip' = l.employee_id OR payload->>'id' = l.employee_id LIMIT 1),
           (SELECT COALESCE(payload->>'name', payload->>'nama') FROM mst_staffs WHERE payload->>'staff_code' = l.employee_id OR payload->>'code' = l.employee_id OR id = l.employee_id LIMIT 1),
           s.name,
           l.employee_id
         ) as student_name, l.employee_id as nis`;

        let typeCondition = "";
        if (reportType === 'siswa') {
          typeCondition = "d.device_type = 'siswa'";
        } else if (reportType === 'karyawan') {
          typeCondition = "(EXISTS(SELECT 1 FROM mst_staffs WHERE payload->>'staff_code' = l.employee_id OR payload->>'code' = l.employee_id OR id = l.employee_id) OR d.device_type = 'karyawan')";
        } else if (reportType === 'guru') {
          typeCondition = "(EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = l.employee_id OR id = l.employee_id OR payload->>'nip' = l.employee_id OR payload->>'id' = l.employee_id) OR (d.device_type = 'guru' AND NOT EXISTS(SELECT 1 FROM mst_staffs WHERE payload->>'staff_code' = l.employee_id OR payload->>'code' = l.employee_id OR id = l.employee_id)))";
        } else {
          typeCondition = "d.device_type IN ('guru', 'karyawan')";
        }

        let query = `
          SELECT l.id, l.timestamp, l.event_type, d.ip_address, d.location, d.device_type,
                 ${nameCoalesce}
          FROM hikvision_logs l
          JOIN hikvision_devices d ON l.device_id = d.id
          LEFT JOIN hikvision_students s ON l.employee_id = s.nis
          WHERE ${typeCondition}
        `;
        const params = [];
        let paramCount = 1;
        
        if (startDate) {
          query += ` AND l.timestamp >= $${paramCount++}`;
          params.push(startDate + ' 00:00:00');
        }
        if (endDate) {
          query += ` AND l.timestamp <= $${paramCount++}`;
          params.push(endDate + ' 23:59:59');
        }
        if (deviceId && deviceId !== "all") {
          query += ` AND l.device_id = $${paramCount++}`;
          params.push(deviceId);
        }
        
        query += " ORDER BY l.timestamp DESC LIMIT 10000";
        
        const { rows } = await dbPool.query(query, params);
        send(req, res, 200, { ok: true, logs: rows });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/hikvision/clear-test-logs") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin) return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya admin." });
      try {
        await dbPool.query("DELETE FROM hikvision_logs");
        await dbPool.query("DELETE FROM guru_attendance_records");
        send(req, res, 200, { ok: true, message: "Seluruh log presensi uji coba berhasil dibersihkan!" });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/hikvision/sync-all") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isDeviceAdmin(session)) {
        return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya Administrator yang dapat menjalankan sinkronisasi mesin." });
      }
      try {
        const conf = await getHikvisionConfig();
        const { rows: devices } = await dbPool.query("SELECT * FROM hikvision_devices");
        
        let usersSynced = 0;
        let logsSynced = 0;
        let attendanceProcessed = 0;
        const unmatchedIds = [];
        const syncResults = [];
        
        // 1. Ambil mst_teachers & mst_students (untuk cross check NIP/NIS)
        const teachersRes = await dbPool.query("SELECT id, payload FROM mst_teachers");
        const nipToCode = {};
        teachersRes.rows.forEach(r => {
          const t = r.payload;
          const code = t.code || r.id;
          if (r.id) nipToCode[String(r.id).trim().toLowerCase()] = code;
          if (t.code) nipToCode[String(t.code).trim().toLowerCase()] = code;
          if (t.nip) nipToCode[String(t.nip).trim().toLowerCase()] = code;
          if (t.id) nipToCode[String(t.id).trim().toLowerCase()] = code;
        });

        const staffsRes = await dbPool.query("SELECT id, payload FROM mst_staffs");
        const staffToCode = {};
        const securityStaffCodes = new Set();
        staffsRes.rows.forEach(r => {
          const s = r.payload;
          const code = s.staff_code || s.code || r.id;
          if (isSecurityStaff(s)) securityStaffCodes.add(String(code).trim().toLowerCase());
          if (r.id) staffToCode[String(r.id).trim().toLowerCase()] = code;
          if (s.staff_code) staffToCode[String(s.staff_code).trim().toLowerCase()] = code;
          if (s.code) staffToCode[String(s.code).trim().toLowerCase()] = code;
        });

        const studentsRes = await dbPool.query("SELECT payload FROM mst_students");
        const allNisList = studentsRes.rows.map(r => String(r.payload.nis || "").trim().toLowerCase());
        const resolveNis = createNisResolver(allNisList);

        const allPulledNis = new Set();
        let allDevicesSuccessful = true;
        const relayTracker = devices.some(device => device.relay_only)
          ? await loadDeviceHealthTracker(dbPool)
          : null;

        // 2. Loop Semua Perangkat (Sync Wajah & Sync Log Mentah)
        for (const device of devices) {
          const dtype = device.device_type || 'siswa';
          if (device.relay_only) {
            allDevicesSuccessful = false;
            const health = resolveRelayDeviceHealth(findTrackerEntryForDevice(relayTracker, device));
            syncResults.push({
              ip: device.ip_address,
              type: dtype,
              status: health.healthSource === 'relay_stale'
                ? `Relay lokal terputus. ${health.healthError}; tarik langsung dilewati.`
                : `Mesin dikelola relay lokal; tarik langsung dilewati. ${health.isOnline ? 'Heartbeat aktif.' : health.healthError}`,
              is_online: health.isOnline,
              skipped: true,
              health_source: health.healthSource,
              heartbeat_at: health.heartbeatAt
            });
            continue;
          }
          try {
            const plainPassword = decryptPassword(device.encrypted_password, device.iv_vector);
            if (!plainPassword && device.encrypted_password) {
              throw new Error(`Gagal mendekripsi password perangkat. Pastikan nilai APP_KEY di file .env server ini sama persis dengan server lokal/asal.`);
            }
            const api = new HikvisionAPI(device.ip_address, device.username, plainPassword);
            
            // Auto-sync jam mesin ke waktu server (WIB) agar tidak ada pergeseran waktu
            try {
              const nowUtc = new Date();
              const jktTime = new Date(nowUtc.getTime() + (7 * 60 * 60 * 1000));
              const isoJkt = jktTime.toISOString().replace(/\.\d{3}Z$/, '+07:00');
              const timeXml = `<Time version="2.0" xmlns="http://www.hikvision.com/ver20/XMLSchema"><timeMode>manual</timeMode><localTime>${isoJkt}</localTime><timeZone>CST-7:00:00</timeZone></Time>`;
              await api.request('/ISAPI/System/time', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/xml' },
                body: timeXml
              });
            } catch { /* abaikan error waktu agar sync log tetap lanjut */ }
            
            // Kegagalan daftar pengguna tidak boleh menghentikan penarikan log absensi.
            let users = [];
            let userSyncError = null;
            try {
              users = await api.getUsers();
            if (users && users.length > 0) {
              for (const u of users) {
                const empNo = String(u.employeeNo || "").trim();
                const name = u.name;
                
                let dbGrpId = null;
                if (dtype === 'siswa' && u.groupId) {
                  const checkGrp = await dbPool.query("SELECT id FROM hikvision_groups WHERE device_id = $1 AND group_id = $2", [device.id, u.groupId]);
                  if (checkGrp.rows.length > 0) {
                    dbGrpId = checkGrp.rows[0].id;
                    await dbPool.query("UPDATE hikvision_groups SET group_name = $1 WHERE id = $2", [`Group ${u.groupId}`, dbGrpId]);
                  } else {
                    const insGrp = await dbPool.query("INSERT INTO hikvision_groups (device_id, group_id, group_name) VALUES ($1, $2, $3) RETURNING id", [device.id, u.groupId, `Group ${u.groupId}`]);
                    dbGrpId = insGrp.rows[0].id;
                  }
                }
                
                // Check mismatch & only sync into hikvision_students if registered in master data
                const isGuru = Boolean(nipToCode[empNo.toLowerCase()]);
                const isStaff = Boolean(staffToCode[empNo.toLowerCase()]);
                const isSiswa = Boolean(resolveNis(empNo));

                if (!isGuru && !isStaff && !isSiswa) {
                  unmatchedIds.push({ device: device.location, type: dtype, id: empNo, name });
                  continue; // Abaikan akun mesin yang tidak terdaftar di master data
                }

                const checkStu = await dbPool.query("SELECT id FROM hikvision_students WHERE nis = $1", [empNo]);
                if (checkStu.rows.length > 0) {
                  await dbPool.query("UPDATE hikvision_students SET name = $1, device_group_id = $2, class_name = $3 WHERE nis = $4", [name, dbGrpId, dtype, empNo]);
                } else {
                  await dbPool.query("INSERT INTO hikvision_students (nis, name, device_group_id, class_name) VALUES ($1, $2, $3, $4)", [empNo, name, dbGrpId, dtype]);
                }
                
                allPulledNis.add(resolveNis(empNo) || empNo);
                usersSynced++;
              }
            }
            } catch (error) {
              allDevicesSuccessful = false;
              userSyncError = error.message || 'Gagal mengambil pengguna';
              console.error(`Gagal mengambil pengguna ${device.ip_address}:`, userSyncError);
            }

            // Sync Log
            const lastLogRes = await dbPool.query('SELECT MAX(timestamp) as last_ts FROM hikvision_logs WHERE device_id = $1', [device.id]);
            let startTime = new Date();
            if (lastLogRes.rows[0]?.last_ts) {
              const lastTsDate = new Date(lastLogRes.rows[0].last_ts);
              if (lastTsDate.getTime() > Date.now() + 2 * 60 * 60 * 1000) {
                startTime = new Date(Date.now() - 48 * 60 * 60 * 1000);
              } else {
                startTime = new Date(lastTsDate.getTime() - 24 * 60 * 60 * 1000);
              }
            } else {
              startTime = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            }
            // Tambahkan 24 jam ke endTime untuk mengantisipasi jika jam mesin lebih cepat (fast clock skew)
            const endTime = new Date(Date.now() + 24 * 60 * 60 * 1000);
            const logs = await api.searchEvents(startTime, endTime);
            
            if (logs && logs.length > 0) {
              const isStudentDevice = device.device_type === 'siswa' || String(device.name || '').toLowerCase().includes('siswa');
              const validLogs = logs.filter(l => {
                if (!l.employeeNoString && !l.employeeNo) return false;
                // STRICT BIOMETRIC ENFORCEMENT: Mesin siswa menerima 38 (fingerprint) dan 75 / 104 (face ID)
                if (isStudentDevice) {
                  return l.minor === 38 || l.minor === 75 || l.minor === 104;
                }
                return l.minor === 38 || l.minor === 75 || l.minor === 104 || l.minor === 1;
              });
              const query = `INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type, person_type, created_at) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP) ON CONFLICT (device_id, employee_id, timestamp) DO NOTHING`;
              for (const l of validLogs) {
                let empRaw = String(l.employeeNoString || l.employeeNo || '').trim();
                const empStr = empRaw.toLowerCase();
                let personType = null;
                if (nipToCode[empStr]) {
                  personType = 'guru';
                  empRaw = nipToCode[empStr] || empRaw;
                } else if (staffToCode[empStr]) {
                  personType = 'karyawan';
                  empRaw = staffToCode[empStr] || empRaw;
                } else {
                  // Resolve canonical student NIS if available in mst_students
                  const resolvedNis = resolveNis(empRaw);
                  if (resolvedNis) {
                    empRaw = resolvedNis;
                    personType = 'siswa';
                  }
                }

                // ATURAN KETAT: Jika tidak terdaftar di data master (siswa/guru/karyawan), JANGAN DICATAT!
                if (!personType) {
                  continue;
                }
                // STRICT BIOMETRIC ENFORCEMENT: Siswa DILARANG menggunakan kartu RFID (minor: 1) di mesin mana pun
                if (personType === 'siswa' && l.minor === 1) {
                  continue;
                }

                const tsStr = (l.time || '').replace('T', ' ').substring(0, 19);
                const inserted = await dbPool.query(query, [device.id, empRaw, tsStr, `${l.major}-${l.minor}`, personType]);
                logsSynced += inserted.rowCount || 0;
              }
            }
            global._deviceOnlineStatus = global._deviceOnlineStatus || {};
            global._deviceOnlineStatus[device.ip_address] = true;
            if (global._deviceOfflineSince) delete global._deviceOfflineSince[device.ip_address];
            syncResults.push({
              ip: device.ip_address,
              type: dtype,
              status: userSyncError
                ? `Log ditarik (${logs?.length || 0}); pengguna gagal: ${userSyncError}`
                : `Sukses (${users?.length || 0} pengguna, ${logs?.length || 0} log ditarik)`,
              is_online: true,
              user_sync_error: userSyncError,
              logs_pulled: logs?.length || 0
            });
          } catch (deviceError) {
            allDevicesSuccessful = false;
            console.error(`Gagal sinkronisasi ${device.ip_address}:`, deviceError.message);
            syncResults.push({
              ip: device.ip_address,
              type: dtype,
              status: `Error: ${deviceError.message}`,
              sync_failed: true
            });
          }
        }

        // 3. Ghost Data Cleanup (Only if all devices successfully returned users)
        if (allDevicesSuccessful && allPulledNis.size > 0) {
           const { rows: allDbUsers } = await dbPool.query("SELECT nis FROM hikvision_students");
           for (const dbUser of allDbUsers) {
             if (!allPulledNis.has(dbUser.nis)) {
               await dbPool.query("DELETE FROM hikvision_students WHERE nis = $1", [dbUser.nis]);
             }
           }
        }

        // 4. Proses Log Mentah H-3 ke Data Rekap Absensi
        const logsRes = await dbPool.query(`
          SELECT l.employee_id, l.timestamp, d.ip_address, d.location, d.device_type, l.person_type
          FROM hikvision_logs l
          JOIN hikvision_devices d ON l.device_id = d.id
          WHERE l.timestamp >= NOW() - INTERVAL '3 days'
          ORDER BY l.timestamp ASC
        `);
        
        // Fetch existing kedisiplinan_absensi to avoid duplicate daily attendance
        const existingAbsensiRes = await dbPool.query(`
          SELECT siswa_nis, TO_CHAR(tanggal, 'YYYY-MM-DD') as date_str 
          FROM kedisiplinan_absensi 
          WHERE tanggal >= NOW() - INTERVAL '4 days'
        `);
        const existingStudentAbsensi = new Set();
        existingAbsensiRes.rows.forEach(r => {
          existingStudentAbsensi.add(`${r.siswa_nis}_${r.date_str}`);
        });

        // Arrays for tracking
        const recentTeacherAbsensiRes = await dbPool.query(`SELECT record_id FROM guru_attendance_records WHERE tanggal >= NOW() - INTERVAL '4 days'`);
        const existingTeacherIds = new Set(recentTeacherAbsensiRes.rows.map(r => r.record_id));
        const newTeacherRecords = [];
        const newStudentRecords = [];

        let syncAcademicCalendar = [];
        try {
          const mainRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store' LIMIT 1");
          if (mainRes.rows.length > 0 && mainRes.rows[0].data) {
            const m = typeof mainRes.rows[0].data === 'string' ? JSON.parse(mainRes.rows[0].data) : mainRes.rows[0].data;
            syncAcademicCalendar = m?.academicCalendar || [];
          }
        } catch {}

        const isHolidayDateSync = (dateStr) => {
          if (!dateStr) return false;
          const d = new Date(dateStr + 'T12:00:00Z');
          const day = d.getUTCDay();
          if (day === 0 || day === 6) return true;
          return syncAcademicCalendar.some(evt => {
            const s = evt.dateStart || evt.date;
            const e = evt.dateEnd || s;
            if (dateStr >= s && dateStr <= e) {
              return evt.isHoliday === true || evt.isHoliday === 'true' || String(evt.title || '').toLowerCase().includes('libur');
            }
            return false;
          });
        };

        logsRes.rows.forEach(log => {
          const empId = String(log.employee_id || "").trim();
          let date = "";
          let time = "";
          if (log.timestamp instanceof Date) {
            date = log.timestamp.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
            time = log.timestamp.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false });
          } else {
            const tsStr = String(log.timestamp || '');
            date = tsStr.substring(0, 10);
            if (tsStr.includes('T')) {
              time = tsStr.split('T')[1].substring(0, 5);
            } else if (tsStr.match(/\d{2}:\d{2}/)) {
              time = tsStr.match(/\d{2}:\d{2}/)[0];
            } else {
              time = tsStr.substring(11, 16);
            }
          }
          
          let personType = log.person_type || log.device_type || 'siswa';
          const empKey = empId.toLowerCase();
          if (nipToCode[empKey]) personType = 'guru';
          else if (staffToCode[empKey]) personType = 'karyawan';

          const roleConf = getRoleTimeConfig(conf, personType, date, log.location);

          let sessionName = "";
          let status = "";

          const isWeekendHoliday = isHolidayDateSync(date);
          if (securityStaffCodes.has(String(nipToCode[empKey] || staffToCode[empKey] || '').trim().toLowerCase())) {
            sessionName = "Masuk Shift";
            status = "Hadir";
          } else if (isWeekendHoliday) {
            sessionName = time < "12:00" ? "Masuk Pagi" : "Kegiatan / Hadir";
            status = "Hadir";
          } else if (time >= roleConf.masuk_open && time <= (roleConf.masuk_close || roleConf.pulang_open)) {
            sessionName = "Masuk Pagi";
            status = time > roleConf.masuk_late ? "Terlambat" : "Hadir";
          } else if (time >= roleConf.pulang_open && time <= roleConf.pulang_close) {
            sessionName = "Pulang Sore";
            status = "Hadir";
          } else {
            return; // Di luar jam absensi
          }

          if (personType === 'guru' || personType === 'karyawan') {
            const teacherCode = nipToCode[empKey] || staffToCode[empKey] || empId;
            if (!teacherCode) return;
            const recordId = `hik-${teacherCode}-${date}-${sessionName}`;
            if (existingTeacherIds.has(recordId)) return;
            
            newTeacherRecords.push({
              id: recordId, teacherCode, date, time, sessionName, status, mode: "hikvision", note: `Mesin: ${log.location}`
            });
            existingTeacherIds.add(recordId);
            attendanceProcessed++;
          } else if (personType === 'siswa') {
            // Proteksi: Hanya sesi Masuk Pagi pada hari sekolah aktif yang dicatat ke kedisiplinan_absensi
            // Jangan memasukkan sesi Pulang Sore atau Hari Libur sebagai 'Hadir' resmi jika siswa tidak absen pagi
            if (sessionName !== "Masuk Pagi" || isWeekendHoliday) return;
            const actualNis = resolveNis(empId);
            if (!actualNis) return;
            const recordKey = `${actualNis}_${date}`;
            if (existingStudentAbsensi.has(recordKey)) return;

            newStudentRecords.push({
              siswa_nis: actualNis, 
              tanggal: date, 
              status, 
              keterangan: `Mesin: ${log.location} (${time})`,
              pelapor_nama: "Mesin Hikvision",
              approval_status: "otomatis"
            });
            existingStudentAbsensi.add(recordKey);
            attendanceProcessed++;
          }
        });

        // Simpan Data Rekap Guru ke guru_attendance_records
        if (newTeacherRecords.length > 0) {
          const values = [];
          const params = [];
          newTeacherRecords.forEach((rec, i) => {
            const offset = i * 8;
            values.push(`($${offset+1}, $${offset+2}, $${offset+3}, $${offset+4}, $${offset+5}, $${offset+6}, $${offset+7}, $${offset+8})`);
            params.push(rec.id, rec.teacherCode, rec.date, rec.time, rec.sessionName, rec.status, rec.mode, rec.note);
          });
          await dbPool.query(
            `INSERT INTO guru_attendance_records (record_id, teacher_code, tanggal, waktu, session_name, status, mode, note) VALUES ${values.join(', ')} ON CONFLICT (record_id) DO NOTHING`,
            params
          );
        }

        // Simpan Data Siswa ke kedisiplinan_absensi
        if (newStudentRecords.length > 0) {
          const values = [];
          const params = [];
          newStudentRecords.forEach((rec, i) => {
            const offset = i * 6;
            values.push(`($${offset+1}, $${offset+2}, $${offset+3}, $${offset+4}, $${offset+5}, $${offset+6})`);
            params.push(rec.siswa_nis, rec.tanggal, rec.status, rec.keterangan, rec.pelapor_nama, rec.approval_status);
          });
          const insertQuery = `
            INSERT INTO kedisiplinan_absensi 
            (siswa_nis, tanggal, status, keterangan, pelapor_nama, approval_status) 
            VALUES ${values.join(', ')}
            ON CONFLICT (siswa_nis, tanggal) DO UPDATE
            SET status = CASE 
                  WHEN kedisiplinan_absensi.status IN ('Izin', 'Sakit', 'Dispensasi') THEN kedisiplinan_absensi.status
                  ELSE EXCLUDED.status
                END,
                keterangan = CASE
                  WHEN kedisiplinan_absensi.status IN ('Izin', 'Sakit', 'Dispensasi') THEN kedisiplinan_absensi.keterangan
                  ELSE EXCLUDED.keterangan
                END
          `;
          await dbPool.query(insertQuery, params);
        }

        // Invalidate dashboard cache, matrix cache, and update device online status cache
        global._hikvDashCache = null;
        global._matrixCache = {};
        global._deviceOnlineStatus = global._deviceOnlineStatus || {};
        for (const r of syncResults) {
          if (typeof r.is_online === 'boolean') global._deviceOnlineStatus[r.ip] = r.is_online;
        }

        // Update central device health tracker in telegram-bot.mjs (reported at 05:00 & 20:00)
        import('../telegram-bot.mjs').then(({ updateDeviceHealthStatus }) => {
          for (const r of syncResults) {
            if (r.skipped || r.sync_failed) continue;
            const isFail = !r.is_online;
            const matchedDev = devices.find(d => d.ip_address === r.ip || d.id === r.deviceId);
            updateDeviceHealthStatus(
              matchedDev?.id || r.deviceId || r.ip,
              r.ip,
              !isFail,
              isFail ? String(r.status).replace(/^Error:\s*/i, '') : null,
              null,
              { name: matchedDev?.name || matchedDev?.nama || r.ip, type: matchedDev?.type || r.type }
            );
          }
        }).catch(() => {});

        const failedDevices = syncResults.filter(r => r.sync_failed || !r.is_online);
        const disconnectedRelays = syncResults.filter(r => r.skipped && r.health_source === 'relay_stale');
        const offlineRelayDevices = syncResults.filter(r => r.skipped && !r.is_online && r.health_source !== 'relay_stale');
        const partialDevices = syncResults.filter(r => r.user_sync_error);
        const attemptedDevices = syncResults.filter(r => !r.skipped);
        const allFailed = devices.length === 0 || (attemptedDevices.length > 0 && attemptedDevices.every(r => r.sync_failed || !r.is_online));
        const message = devices.length === 0
          ? 'Belum ada mesin absensi terdaftar.'
          : allFailed
            ? 'Semua mesin gagal disinkronkan. Data absensi belum berhasil ditarik.'
            : attemptedDevices.length === 0
              ? disconnectedRelays.length
                ? `${disconnectedRelays.length} mesin relay tidak melaporkan status aktif. Periksa backend dan koneksi relay lokal.`
                : offlineRelayDevices.length
                  ? `${offlineRelayDevices.length} mesin dilaporkan offline oleh relay lokal. Periksa jaringan atau daya mesin.`
                : 'Mesin dikelola relay lokal. Heartbeat aktif; tarik langsung dari server dilewati.'
            : failedDevices.length || partialDevices.length
              ? `Penarikan selesai sebagian: ${failedDevices.length} mesin gagal, ${partialDevices.length} daftar pengguna gagal.`
              : 'Penarikan data absensi selesai.';
        send(req, res, 200, {
          ok: !allFailed,
          message,
          error: allFailed ? message : undefined,
          partial: failedDevices.length > 0 || partialDevices.length > 0,
          stats: { usersSynced, logsPulled: logsSynced, attendanceProcessed },
          unmatched: unmatchedIds.slice(0, 20),
          unmatchedCount: unmatchedIds.length,
          syncResults
        });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/hikvision/sync-time") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin) return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya admin." });

      try {
        const { rows: devices } = await dbPool.query("SELECT * FROM hikvision_devices ORDER BY id");
        const results = [];

        const nowUtc = new Date();
        const jktTime = new Date(nowUtc.getTime() + (7 * 60 * 60 * 1000));
        const isoJkt = jktTime.toISOString().replace(/\.\d{3}Z$/, '+07:00');
        const xmlBody = `<Time version="2.0" xmlns="http://www.hikvision.com/ver20/XMLSchema"><timeMode>manual</timeMode><localTime>${isoJkt}</localTime><timeZone>CST-7:00:00</timeZone></Time>`;

        for (const dev of devices) {
          try {
            const plainPass = decryptPassword(dev.encrypted_password, dev.iv_vector);
            if (!plainPass && dev.encrypted_password) {
              throw new Error(`Gagal mendekripsi password perangkat. Periksa kesamaan APP_KEY di .env.`);
            }
            const api = new HikvisionAPI(dev.ip_address, dev.username, plainPass);
            const putRes = await api.request('/ISAPI/System/time', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/xml' },
              body: xmlBody
            });
            if (putRes.ok) {
              results.push({ id: dev.id, ip: dev.ip_address, location: dev.location, status: 'success', syncedTime: isoJkt });
            } else {
              results.push({ id: dev.id, ip: dev.ip_address, location: dev.location, status: 'error', message: `HTTP ${putRes.status}` });
            }
          } catch (e) {
            results.push({ id: dev.id, ip: dev.ip_address, location: dev.location, status: 'error', message: e.message });
          }
        }

        return send(req, res, 200, { ok: true, message: "Sinkronisasi waktu seluruh mesin berhasil.", results });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }

    if (req.method === "GET" && url.pathname === "/api/hikvision/config") {
      if (!requireAuthenticated(req, res)) return;
      try {
        const conf = await getHikvisionConfig();
        send(req, res, 200, { ok: true, config: conf });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/hikvision/config") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const roleStr = String(session?.role || '').toLowerCase();
      const isAllowed = isAdminRole(session?.role) || ['tu', 'tata_usaha', 'waka', 'waka_kurikulum', 'waka_kesiswaan', 'kesiswaan'].includes(roleStr);
      if (!isAllowed) return send(req, res, 403, { ok: false, error: "Akses ditolak. Memerlukan hak akses admin atau tata usaha." });
      try {
        const body = await readJsonBody(req);
        // Ensure we accept both legacy flat configs and new nested schedules
        const { masuk_open, masuk_late, masuk_close, pulang_open, pulang_close, notify_role, notify_custom_phone, siswa, guru, karyawan, schedules } = body;
        
        // Merge with existing config or default to prevent losing data if only one is updated
        const existingConf = await getHikvisionConfig();
        const newConf = { 
          ...existingConf,
          masuk_open: masuk_open !== undefined ? masuk_open : existingConf.masuk_open,
          masuk_late: masuk_late !== undefined ? masuk_late : existingConf.masuk_late,
          masuk_close: masuk_close !== undefined ? masuk_close : existingConf.masuk_close,
          pulang_open: pulang_open !== undefined ? pulang_open : existingConf.pulang_open,
          pulang_close: pulang_close !== undefined ? pulang_close : existingConf.pulang_close,
          notify_role: notify_role !== undefined ? notify_role : existingConf.notify_role,
          notify_custom_phone: notify_custom_phone !== undefined ? notify_custom_phone : existingConf.notify_custom_phone,
          siswa: siswa ? { ...(existingConf.siswa || {}), ...siswa } : existingConf.siswa,
          guru: guru ? { ...(existingConf.guru || {}), ...guru } : existingConf.guru,
          karyawan: karyawan ? { ...(existingConf.karyawan || {}), ...karyawan } : existingConf.karyawan,
          schedules: schedules ? {
            ...(existingConf.schedules || {}),
            ...schedules,
            kampus_a: { ...(existingConf.schedules?.kampus_a || {}), ...(schedules.kampus_a || {}) },
            kampus_b: { ...(existingConf.schedules?.kampus_b || {}), ...(schedules.kampus_b || {}) }
          } : existingConf.schedules
        };

        await dbPool.query(
          "INSERT INTO app_data (store_key, data) VALUES ('hikvision_attendance_config', $1) ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP",
          [JSON.stringify(newConf)]
        );
        send(req, res, 200, { ok: true, message: "Pengaturan batas waktu absensi berhasil disimpan.", config: newConf });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/hikvision/manual-attendance") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const body = await readJsonBody(req);
        const { teacherCode, status, note } = body; // status: Izin, Sakit, Dinas Luar, Alpa, Hadir
        const date = body.date || body.startDate;
        
        if (!teacherCode || !date || !status) {
          send(req, res, 400, { ok: false, error: "Data tidak lengkap" });
          return;
        }

        const roleStr = String(session.role || '').toLowerCase().trim();
        const subrole = String(session.subrole || '').toLowerCase().trim();
        const division = String(session.division || '').toLowerCase().trim();
        const jabatan = String(session.jabatan || '').toLowerCase().trim();

        if (roleStr === 'siswa') {
          return send(req, res, 403, { ok: false, error: "Akses ditolak. Siswa tidak diizinkan mengakses fitur ini." });
        }

        const isSuperAdmin = ['admin', 'superadmin', 'super_admin', 'kepsek'].includes(roleStr) || session.username === 'admin' || Boolean(session.isSuperAdmin) || Boolean(session.isAdmin);

        // Otorisasi Guru: Hanya Kurikulum atau Admin/Superadmin/Kepsek yang berwenang
        const canManageGuru = isSuperAdmin || 
          roleStr.includes('kurikulum') || 
          subrole.includes('kurikulum') || 
          division.includes('kurikulum') || 
          jabatan.includes('kurikulum') ||
          (roleStr === 'waka' && (division.includes('kurikulum') || !division));

        // Otorisasi Karyawan: Hanya Tata Usaha (TU) atau Admin/Superadmin/Kepsek yang berwenang
        const canManageKaryawan = isSuperAdmin || 
          ['tu', 'tata_usaha', 'tata usaha', 'kepala_tu', 'staf_tu'].includes(roleStr) || 
          subrole.includes('tu') || subrole.includes('tata_usaha') || subrole.includes('tata usaha') ||
          division.includes('tu') || division.includes('tata_usaha') || division.includes('tata usaha') ||
          jabatan.includes('tu') || jabatan.includes('tata_usaha') || jabatan.includes('tata usaha');

        const personType = normalizePermitPersonType(body.personType);
        const userSelfCode = String(session.code || session.id || session.username || '').toLowerCase();
        const isSelf = userSelfCode === String(teacherCode).toLowerCase();

        if (personType === 'karyawan') {
          if (!canManageKaryawan && !isSelf) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak: Hanya Staf Tata Usaha (TU) atau Administrator yang berhak menginput perizinan karyawan." });
          }
        } else {
          // Guru
          if (!canManageGuru && !isSelf) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak: Hanya Tim Kurikulum atau Administrator yang berhak menginput perizinan guru lain." });
          }
        }

        const isApproverForThisType = personType === 'karyawan' ? canManageKaryawan : canManageGuru;
        const approvalStatus = isApproverForThisType ? 'approved' : 'pending';
        const roleTag = personType === 'karyawan' ? 'Tata Usaha' : 'Kurikulum';
        const approvedById = isApproverForThisType ? (session.id || 'admin') : null;
        const approvedByName = isApproverForThisType ? `${session.name || session.username || 'Admin'} (${roleTag})` : null;
        const attachmentCheck = sanitizePermitAttachment(body.gdrive_url || body.fileData || null);
        if (!attachmentCheck.ok) {
          return send(req, res, 400, { ok: false, error: attachmentCheck.error });
        }
        const gdriveUrl = attachmentCheck.value;

        // 1. Lindungi record yang sudah disetujui agar non-approver tidak bisa menghapusnya
        if (!isApproverForThisType) {
          const approvedCheck = await dbPool.query(
            "SELECT record_id FROM guru_attendance_records WHERE teacher_code = $1 AND tanggal = $2 AND COALESCE(approval_status, 'approved') = 'approved' LIMIT 1",
            [teacherCode, date]
          );
          if (approvedCheck.rowCount > 0) {
            return send(req, res, 409, { ok: false, error: "Presensi tanggal tersebut sudah disetujui dan tidak dapat ditimpa mandiri." });
          }
          await dbPool.query(
            "DELETE FROM guru_attendance_records WHERE teacher_code = $1 AND tanggal = $2 AND COALESCE(approval_status, 'approved') <> 'approved'",
            [teacherCode, date]
          );
        } else {
          await dbPool.query("DELETE FROM guru_attendance_records WHERE teacher_code = $1 AND tanggal = $2", [teacherCode, date]);
        }

        // Buat record ID unik
        const recordId = `hik-manual-${teacherCode}-${date}`;
        
        await dbPool.query(
          `INSERT INTO guru_attendance_records 
           (record_id, teacher_code, tanggal, waktu, session_name, status, mode, note, approval_status, approved_by_id, approved_by_name, gdrive_url, person_type) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [recordId, teacherCode, date, new Date().toTimeString().substring(0, 5), 'Manual', status, 'manual', note || `Pengajuan ${status} oleh ${session.name || 'Guru'}`, approvalStatus, approvedById, approvedByName, gdriveUrl, personType]
        );
        global._matrixCache = {};
        global._hikvDashCache = null;

        // 2. WHATSAPP NOTIFIKASI
        // Ambil data guru atau karyawan yang bersangkutan
        const targetTable = personType === 'karyawan' ? 'mst_staffs' : 'mst_teachers';
        let teacherRes = await dbPool.query(`SELECT payload FROM ${targetTable} WHERE id = $1`, [teacherCode]);
        if (teacherRes.rowCount === 0) {
          const fallbackTable = personType === 'karyawan' ? 'mst_teachers' : 'mst_staffs';
          teacherRes = await dbPool.query(`SELECT payload FROM ${fallbackTable} WHERE id = $1`, [teacherCode]);
        }
        const teacher = teacherRes.rowCount > 0 ? teacherRes.rows[0].payload : null;
        
        if (teacher && (status === "Izin" || status === "Sakit")) {
          // Cari no WA tujuan
          let recipientPhone = String(teacher.notify_phone || "").replace(/\D/g, "");
          let recipientName = "Pengawas Absensi";

          if (!recipientPhone) {
            // Jika kosong, cari dari config global
            const conf = await getHikvisionConfig();
            const notifyRole = conf.notify_role || "none";
            
            if (notifyRole === "custom" && conf.notify_custom_phone) {
              recipientPhone = String(conf.notify_custom_phone).replace(/\D/g, "");
            } else if (notifyRole !== "none") {
              // Cari dari user list / teacher list
              let roleQuery = "";
              if (notifyRole === "kepsek") {
                roleQuery = "SELECT payload FROM mst_teachers WHERE payload->>'role' = 'kepsek' LIMIT 1";
              } else if (notifyRole === "waka_kurikulum") {
                roleQuery = "SELECT payload FROM mst_teachers WHERE payload->>'role' = 'waka' AND payload->>'division' = 'kurikulum' LIMIT 1";
              } else if (notifyRole === "waka_kesiswaan") {
                roleQuery = "SELECT payload FROM mst_teachers WHERE payload->>'role' = 'waka' AND payload->>'division' = 'kesiswaan' LIMIT 1";
              }

              if (roleQuery) {
                const roleRes = await dbPool.query(roleQuery);
                if (roleRes.rowCount > 0) {
                  const targetTeacher = roleRes.rows[0].payload;
                  recipientPhone = String(targetTeacher.phone || "").replace(/\D/g, "");
                  recipientName = targetTeacher.name || "Pihak Sekolah";
                }
              }
            }
          }

          // Format nomor penerima ke standar 62
          if (recipientPhone) {
            const phone = recipientPhone.startsWith("0") ? "62" + recipientPhone.slice(1) : recipientPhone;
            
            // Format isi pesan
            const message = `Pemberitahuan Kehadiran Guru:\n\nNama: ${teacher.name}\nKode Guru: ${teacherCode}\nStatus: ${status}\nTanggal: ${date}\nKeterangan: ${note || '-'}\n\nNotifikasi otomatis dari Sistem Absensi Sekolah.`;

            // Cari Fonnte API Key
            const keyRes = await dbPool.query("SELECT api_key FROM api_keys WHERE service_name = 'whatsapp_fonnte' AND is_active = true");
            if (keyRes.rowCount > 0) {
              const token = keyRes.rows[0].api_key;
              try {
                const fonnteRes = await fetch("https://api.fonnte.com/send", {
                  method: "POST",
                  headers: { "Authorization": token, "Content-Type": "application/json" },
                  body: JSON.stringify({ target: phone, message: message, countryCode: "62" })
                });
                const resData = await fonnteRes.json();
                
                // Simpan log WA
                const waStatus = (fonnteRes.ok && resData.status !== false) ? "sent" : "failed";
                await dbPool.query(
                  "INSERT INTO whatsapp_logs (phone, recipient_name, message, status, trigger_type, response_data) VALUES ($1,$2,$3,$4,$5,$6)",
                  [phone, recipientName, message, waStatus, "guru_izin_sakit", JSON.stringify(resData)]
                );
              } catch (e) {
                console.error("Gagal mengirim WA notifikasi guru:", e.message);
              }
            }
          }
        }

        send(req, res, 200, { ok: true, message: `Berhasil mencatat status ${status} guru ${teacherCode}.` });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    // ── MANAJEMEN SURAT IZIN / SAKIT GURU & KARYAWAN ──
    if (req.method === "GET" && url.pathname === "/api/hikvision/guru-permits") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session?.role || '').trim().toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Data perizinan guru dan karyawan hanya tersedia untuk petugas sekolah." });
      }
      try {
        const personType = url.searchParams.get("person_type") || "all"; // guru | karyawan | all
        const month = url.searchParams.get("month");
        const year = url.searchParams.get("year");
        const status = url.searchParams.get("status");
        const approvalStatus = url.searchParams.get("approval_status");
        const search = (url.searchParams.get("search") || "").trim().toLowerCase();

        let query = `
          SELECT 
            gar.record_id,
            gar.teacher_code,
            TO_CHAR(gar.tanggal, 'YYYY-MM-DD') as tanggal,
            gar.waktu::text as waktu,
            gar.session_name,
            gar.status,
            gar.mode,
            gar.note,
            COALESCE(gar.approval_status, 'approved') as approval_status,
            gar.approved_by_id,
            gar.approved_by_name,
            gar.gdrive_url,
            COALESCE(gar.person_type, 'guru') as person_type,
            gar.created_at
          FROM guru_attendance_records gar
          WHERE (
            LOWER(gar.status) IN ('izin', 'sakit', 'dinas luar', 'dinas', 'cuti', 'alpa', 'alpha', 'dispensasi') 
            OR gar.approval_status = 'pending' 
            OR (gar.gdrive_url IS NOT NULL AND gar.gdrive_url != '')
            OR (gar.mode = 'manual' AND LOWER(gar.status) NOT IN ('hadir', 'terlambat'))
            OR (gar.note IS NOT NULL AND (
                LOWER(gar.note) LIKE '%izin%' 
                OR LOWER(gar.note) LIKE '%sakit%' 
                OR LOWER(gar.note) LIKE '%cuti%' 
                OR LOWER(gar.note) LIKE '%dinas luar%'
            ))
          )
        `;
        const conditions = [];
        const params = [];

        if (month && month !== "all") {
          params.push(parseInt(month));
          conditions.push(`EXTRACT(MONTH FROM gar.tanggal) = $${params.length}`);
        }
        if (year && year !== "all") {
          params.push(parseInt(year));
          conditions.push(`EXTRACT(YEAR FROM gar.tanggal) = $${params.length}`);
        }
        if (status && status !== "all") {
          params.push(status);
          conditions.push(`gar.status = $${params.length}`);
        }
        if (approvalStatus && approvalStatus !== "all") {
          params.push(approvalStatus);
          conditions.push(`gar.approval_status = $${params.length}`);
        }

        if (conditions.length > 0) {
          query += " AND " + conditions.join(" AND ");
        }
        query += " ORDER BY gar.tanggal DESC, gar.created_at DESC LIMIT 2000";

        const { rows } = await dbPool.query(query, params);
        const canReadAdminNotes = isStrictAdminSession(session);
        const adminNotesMap = canReadAdminNotes ? await loadPermitAdminNotes(dbPool) : {};
        const customCategories = await loadPermitCustomCategories(dbPool);

        // Map nama & NIP dari mst_teachers dan mst_staffs
        const teachersRes = await dbPool.query("SELECT id, payload FROM mst_teachers");
        const staffsRes = await dbPool.query("SELECT id, payload FROM mst_staffs");
        
        const teacherMap = {};
        teachersRes.rows.forEach(t => {
          const p = t.payload || {};
          const code = String(p.code || t.id).trim().toLowerCase();
          teacherMap[code] = p;
          if (t.id) teacherMap[String(t.id).trim().toLowerCase()] = p;
          if (p.nip) teacherMap[String(p.nip).trim().toLowerCase()] = p;
        });

        const staffMap = {};
        staffsRes.rows.forEach(s => {
          const p = s.payload || {};
          const code = String(p.code || s.id).trim().toLowerCase();
          staffMap[code] = p;
          if (s.id) staffMap[String(s.id).trim().toLowerCase()] = p;
          if (p.nip) staffMap[String(p.nip).trim().toLowerCase()] = p;
        });

        let enriched = rows.map(r => {
          const codeKey = String(r.teacher_code || '').trim().toLowerCase();
          const effectivePersonType = resolvePermitPersonType(r.teacher_code, r.person_type, teacherMap, staffMap);
          const isStaff = effectivePersonType === 'karyawan';
          const personData = isStaff ? (staffMap[codeKey] || teacherMap[codeKey]) : (teacherMap[codeKey] || staffMap[codeKey]);
          const adminNoteEntry = canReadAdminNotes ? adminNotesMap[r.record_id] : null;
          
          return {
            ...r,
            person_type: effectivePersonType,
            name: personData?.name || personData?.nama || r.teacher_code,
            nip: personData?.nip || personData?.code || r.teacher_code,
            division: personData?.division || personData?.type || (isStaff ? 'Tenaga Kependidikan' : 'Guru Pendidik'),
            phone: personData?.phone || personData?.notify_phone || '',
            ...(canReadAdminNotes ? {
              admin_note: adminNoteEntry?.note || '',
              admin_note_by: adminNoteEntry?.updatedBy || '',
              admin_note_at: adminNoteEntry?.updatedAt || ''
            } : {})
          };
        });

        if (personType && personType !== "all") {
          const wantedType = normalizePermitPersonType(personType);
          enriched = enriched.filter(item => item.person_type === wantedType);
        }

        if (search) {
          enriched = enriched.filter(item => 
            String(item.name || '').toLowerCase().includes(search) ||
            String(item.nip || '').toLowerCase().includes(search) ||
            String(item.teacher_code || '').toLowerCase().includes(search) ||
            String(item.note || '').toLowerCase().includes(search) ||
            (canReadAdminNotes && String(item.admin_note || '').toLowerCase().includes(search))
          );
        }

        send(req, res, 200, { ok: true, data: enriched, customCategories });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/hikvision/guru-permits") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').trim().toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Akses perizinan guru/karyawan ditolak untuk akun siswa." });
      }
      try {
        const body = await readJsonBody(req);
        const userRole = String(session.role || '').toLowerCase().trim();
        const userSubrole = String(session.subrole || '').toLowerCase().trim();
        const userDivision = String(session.division || '').toLowerCase().trim();
        const userJabatan = String(session.jabatan || '').toLowerCase().trim();

        const isStrictAdmin = isStrictAdminSession(session);
        const isSuperAdmin = isStrictAdmin || ['kepsek'].includes(userRole);

        // Wewenang persetujuan (ACC):
        // Guru -> Wewenang Bagian Kurikulum
        const canApproveGuru = isSuperAdmin || 
          userRole.includes('kurikulum') || 
          userSubrole.includes('kurikulum') || 
          userDivision.includes('kurikulum') ||
          userJabatan.includes('kurikulum') ||
          (userRole === 'waka' && (userDivision.includes('kurikulum') || !userDivision));

        // Karyawan -> Wewenang Bagian Tata Usaha (TU)
        const canApproveKaryawan = isSuperAdmin || 
          ['tu', 'tata_usaha', 'tata usaha', 'kepala_tu', 'staf_tu'].includes(userRole) || 
          userSubrole.includes('tu') || userSubrole.includes('tata_usaha') || userSubrole.includes('tata usaha') ||
          userDivision.includes('tu') || userDivision.includes('tata_usaha') || userDivision.includes('tata usaha') ||
          userJabatan.includes('tu') || userJabatan.includes('tata_usaha') || userJabatan.includes('tata usaha');

        if (body.action === 'add_category') {
          if (!isStrictAdmin) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak: Hanya role Admin yang dapat menambah kategori status." });
          }
          let label = '';
          try {
            label = normalizeCustomCategoryLabel(body.label || body.category);
          } catch (catErr) {
            return send(req, res, 400, { ok: false, error: catErr.message });
          }
          const existing = await loadPermitCustomCategories(dbPool);
          if (existing.some((c) => c.toLowerCase() === label.toLowerCase())) {
            return send(req, res, 400, { ok: false, error: `Kategori "${label}" sudah ada.` });
          }
          const nextCategories = [...existing, label];
          await savePermitCustomCategories(dbPool, nextCategories);
          send(req, res, 200, { ok: true, added: label, customCategories: nextCategories, message: `Kategori "${label}" berhasil ditambahkan.` });
          return;
        }

        if (body.action === 'delete_category') {
          if (!isStrictAdmin) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak: Hanya role Admin yang dapat menghapus kategori status." });
          }
          const target = String(body.label || body.category || '').trim().toLowerCase();
          const existing = await loadPermitCustomCategories(dbPool);
          const nextCategories = existing.filter((c) => c.toLowerCase() !== target);
          await savePermitCustomCategories(dbPool, nextCategories);
          send(req, res, 200, { ok: true, customCategories: nextCategories, message: 'Kategori status berhasil dihapus.' });
          return;
        }

        if (body.action === 'approve') {
          const targetIds = (Array.isArray(body.recordIds) && body.recordIds.length > 0 ? body.recordIds : [body.recordId || body.id]).filter(Boolean);
          const recRes = await dbPool.query("SELECT * FROM guru_attendance_records WHERE record_id = ANY($1::text[])", [targetIds]);
          if (recRes.rows.length === 0) {
            return send(req, res, 404, { ok: false, error: "Data perizinan tidak ditemukan." });
          }
          for (const rec of recRes.rows) {
            const pType = String(rec.person_type || 'guru').toLowerCase();
            if (pType === 'karyawan') {
              if (!canApproveKaryawan) {
                return send(req, res, 403, { ok: false, error: "Akses ditolak: Persetujuan (ACC) surat izin/sakit karyawan adalah wewenang Bagian Tata Usaha (TU)." });
              }
            } else {
              if (!canApproveGuru) {
                return send(req, res, 403, { ok: false, error: "Akses ditolak: Persetujuan (ACC) surat izin/sakit guru adalah wewenang Bagian Kurikulum." });
              }
            }
          }
          const hasKaryawan = recRes.rows.some(r => String(r.person_type || 'guru').toLowerCase() === 'karyawan');
          const hasGuru = recRes.rows.some(r => String(r.person_type || 'guru').toLowerCase() !== 'karyawan');
          const pType = hasKaryawan && !hasGuru ? 'karyawan' : 'guru';

          const roleTag = hasKaryawan && hasGuru ? 'Admin' : (pType === 'karyawan' ? 'Tata Usaha' : 'Kurikulum');
          const approverName = `${session.name || session.username || 'Petugas'} (${roleTag})`;

          await dbPool.query(
            "UPDATE guru_attendance_records SET approval_status = 'approved', approved_by_id = $1, approved_by_name = $2 WHERE record_id = ANY($3::text[])",
            [session.id || 'admin', approverName, targetIds]
          );
          global._matrixCache = {};
          global._hikvDashCache = null;
          send(req, res, 200, { ok: true, message: `Surat izin/sakit ${pType === 'karyawan' ? 'karyawan' : 'guru'} (${targetIds.length} hari) berhasil disetujui (ACC).` });
          return;
        }

        if (body.action === 'reject') {
          const targetIds = (Array.isArray(body.recordIds) && body.recordIds.length > 0 ? body.recordIds : [body.recordId || body.id]).filter(Boolean);
          const recRes = await dbPool.query("SELECT * FROM guru_attendance_records WHERE record_id = ANY($1::text[])", [targetIds]);
          if (recRes.rows.length === 0) {
            return send(req, res, 404, { ok: false, error: "Data perizinan tidak ditemukan." });
          }
          for (const rec of recRes.rows) {
            const pType = String(rec.person_type || 'guru').toLowerCase();
            if (pType === 'karyawan') {
              if (!canApproveKaryawan) {
                return send(req, res, 403, { ok: false, error: "Akses ditolak: Penolakan surat izin/sakit karyawan adalah wewenang Bagian Tata Usaha (TU)." });
              }
            } else {
              if (!canApproveGuru) {
                return send(req, res, 403, { ok: false, error: "Akses ditolak: Penolakan surat izin/sakit guru adalah wewenang Bagian Kurikulum." });
              }
            }
          }
          const hasKaryawan = recRes.rows.some(r => String(r.person_type || 'guru').toLowerCase() === 'karyawan');
          const hasGuru = recRes.rows.some(r => String(r.person_type || 'guru').toLowerCase() !== 'karyawan');
          const pType = hasKaryawan && !hasGuru ? 'karyawan' : 'guru';

          const roleTag = hasKaryawan && hasGuru ? 'Admin' : (pType === 'karyawan' ? 'Tata Usaha' : 'Kurikulum');
          const approverName = `${session.name || session.username || 'Petugas'} (${roleTag})`;

          await dbPool.query(
            "UPDATE guru_attendance_records SET approval_status = 'rejected', approved_by_id = $1, approved_by_name = $2 WHERE record_id = ANY($3::text[])",
            [session.id || 'admin', approverName, targetIds]
          );
          global._matrixCache = {};
          global._hikvDashCache = null;
          send(req, res, 200, { ok: true, message: `Surat izin/sakit ${pType === 'karyawan' ? 'karyawan' : 'guru'} (${targetIds.length} hari) telah ditolak.` });
          return;
        }

        if (body.action === 'update') {
          const targetIds = (Array.isArray(body.recordIds) && body.recordIds.length > 0 ? body.recordIds : [body.recordId || body.id]).filter(Boolean);
          const recRes = await dbPool.query("SELECT * FROM guru_attendance_records WHERE record_id = ANY($1::text[])", [targetIds]);
          if (recRes.rows.length === 0) {
            return send(req, res, 404, { ok: false, error: "Data perizinan tidak ditemukan." });
          }
          for (const rec of recRes.rows) {
            const pType = String(rec.person_type || 'guru').toLowerCase();
            const hasPerm = pType === 'karyawan' ? canApproveKaryawan : canApproveGuru;
            const isOwn = String(rec.teacher_code) === String(session.code || session.id);
            if (!hasPerm && !isOwn) {
              return send(req, res, 403, { ok: false, error: "Akses ditolak untuk mengedit data ini." });
            }
          }
          const rec = recRes.rows[0];

          const newStatus = body.status || rec.status;
          const newNote = body.note !== undefined ? body.note : rec.note;
          let newGdrive = rec.gdrive_url;
          if (body.gdrive_url || body.fileData) {
            const attachmentCheck = sanitizePermitAttachment(body.gdrive_url || body.fileData);
            if (!attachmentCheck.ok) {
              return send(req, res, 400, { ok: false, error: attachmentCheck.error });
            }
            newGdrive = attachmentCheck.value || rec.gdrive_url;
          }

          await dbPool.query(
            `UPDATE guru_attendance_records 
             SET status = $1, note = $2, gdrive_url = $3 
             WHERE record_id = ANY($4::text[])`,
            [newStatus, newNote, newGdrive, targetIds]
          );
          if (isStrictAdmin && body.adminNote !== undefined) {
            const notesMap = await loadPermitAdminNotes(dbPool);
            const cleanedAdminNote = String(body.adminNote || '').trim();
            for (const tid of targetIds) {
              const targetId = String(tid);
              if (cleanedAdminNote) {
                notesMap[targetId] = {
                  note: cleanedAdminNote,
                  updatedBy: session.name || session.username || 'Admin',
                  updatedAt: new Date().toISOString()
                };
              } else {
                delete notesMap[targetId];
              }
            }
            await savePermitAdminNotes(dbPool, notesMap);
          }
          global._matrixCache = {};
          global._hikvDashCache = null;
          send(req, res, 200, { ok: true, message: targetIds.length > 1 ? `Data surat izin/sakit (${targetIds.length} hari) berhasil diperbarui.` : "Data surat izin/sakit berhasil diperbarui." });
          return;
        }

        if (body.action === 'bulk_delete') {
          const rawIds = Array.isArray(body.recordIds) ? body.recordIds : (Array.isArray(body.ids) ? body.ids : (body.recordId ? [body.recordId] : []));
          const ids = rawIds.filter(Boolean);
          if (ids.length === 0) {
            return send(req, res, 400, { ok: false, error: "Tidak ada data yang dipilih." });
          }
          if (!canApproveGuru && !canApproveKaryawan && !isSuperAdmin) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak untuk menghapus data izin/sakit." });
          }
          const recRes = await dbPool.query("SELECT record_id, person_type FROM guru_attendance_records WHERE record_id = ANY($1::text[])", [ids]);
          for (const rec of recRes.rows) {
            const pType = String(rec.person_type || 'guru').toLowerCase();
            if (pType === 'karyawan' && !canApproveKaryawan && !isSuperAdmin) {
              return send(req, res, 403, { ok: false, error: "Akses ditolak: Penghapusan data izin karyawan adalah wewenang Bagian Tata Usaha (TU)." });
            }
            if (pType !== 'karyawan' && !canApproveGuru && !isSuperAdmin) {
              return send(req, res, 403, { ok: false, error: "Akses ditolak: Penghapusan data izin guru adalah wewenang Bagian Kurikulum." });
            }
          }
          await dbPool.query("DELETE FROM guru_attendance_records WHERE record_id = ANY($1::text[])", [ids]);
          try {
            const notesMap = await loadPermitAdminNotes(dbPool);
            let changed = false;
            for (const id of ids) {
              if (notesMap[id]) { delete notesMap[id]; changed = true; }
            }
            if (changed) await savePermitAdminNotes(dbPool, notesMap);
          } catch {}
          global._matrixCache = {};
          global._hikvDashCache = null;
          send(req, res, 200, { ok: true, deletedCount: ids.length, message: `${ids.length} data izin/sakit berhasil dihapus.` });
          return;
        }

        if (body.action === 'bulk_update') {
          const rawIds = Array.isArray(body.recordIds) ? body.recordIds : (Array.isArray(body.ids) ? body.ids : (body.recordId ? [body.recordId] : []));
          const ids = rawIds.filter(Boolean);
          if (ids.length === 0) {
            return send(req, res, 400, { ok: false, error: "Tidak ada data yang dipilih." });
          }
          if (!canApproveGuru && !canApproveKaryawan && !isSuperAdmin) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak untuk mengubah data izin/sakit." });
          }
          const recRows = await dbPool.query("SELECT record_id, person_type FROM guru_attendance_records WHERE record_id = ANY($1::text[])", [ids]);
          for (const rec of recRows.rows) {
            const pType = String(rec.person_type || 'guru').toLowerCase();
            const hasPerm = pType === 'karyawan' ? canApproveKaryawan : canApproveGuru;
            if (!hasPerm) {
              return send(req, res, 403, { ok: false, error: `Akses ditolak untuk mengubah data izin/sakit kategori ${pType}.` });
            }
          }
          const updates = [];
          const params = [ids];
          let pIdx = 2;
          if (body.status && body.status !== "KEEP") {
            updates.push(`status = $${pIdx++}`);
            params.push(body.status);
          }
          if (typeof body.note === 'string' && body.note.trim()) {
            updates.push(`note = $${pIdx++}`);
            params.push(body.note.trim());
          }
          if (body.approval_status && body.approval_status !== "KEEP") {
            updates.push(`approval_status = $${pIdx++}`);
            params.push(body.approval_status);
            if (body.approval_status === 'approved' || body.approval_status === 'rejected') {
              updates.push(`approved_by_id = $${pIdx++}`);
              params.push(session.id || 'admin');
              updates.push(`approved_by_name = $${pIdx++}`);
              params.push(session.name || 'Petugas');
            }
          }
          if (updates.length > 0) {
            await dbPool.query(`UPDATE guru_attendance_records SET ${updates.join(', ')} WHERE record_id = ANY($1::text[])`, params);
          }
          global._matrixCache = {};
          global._hikvDashCache = null;
          send(req, res, 200, { ok: true, updatedCount: ids.length, message: `${ids.length} data izin/sakit berhasil diperbarui.` });
          return;
        }

        if (body.action === 'delete') {
          const recRes = await dbPool.query("SELECT * FROM guru_attendance_records WHERE record_id = $1", [body.recordId || body.id]);
          if (recRes.rows.length > 0) {
            const pType = String(recRes.rows[0].person_type || 'guru').toLowerCase();
            const hasPerm = pType === 'karyawan' ? canApproveKaryawan : canApproveGuru;
            if (!hasPerm) {
              return send(req, res, 403, { ok: false, error: "Akses ditolak untuk menghapus data izin/sakit." });
            }
          }
          await dbPool.query("DELETE FROM guru_attendance_records WHERE record_id = $1", [body.recordId || body.id]);
          try {
            const targetId = String(body.recordId || body.id);
            const notesMap = await loadPermitAdminNotes(dbPool);
            if (notesMap[targetId]) {
              delete notesMap[targetId];
              await savePermitAdminNotes(dbPool, notesMap);
            }
          } catch {}
          global._matrixCache = {};
          global._hikvDashCache = null;
          send(req, res, 200, { ok: true, message: "Data izin/sakit berhasil dihapus." });
          return;
        }

        // FITUR INPUT SURAT IZIN / SAKIT (OLEH ADMIN, KURIKULUM, TU MAUPUN PEGAWAI SENDIRI)
        const { teacherCode, startDate, endDate, status, note, fileData, gdrive_url } = body;
        const personType = normalizePermitPersonType(body.personType);
        if (!teacherCode || !startDate || !status) {
          return send(req, res, 400, { ok: false, error: "Pilih person/pegawai, tanggal, dan status terlebih dahulu." });
        }

        // VALIDASI KEAMANAN HAK AKSES INPUT:
        // 1. Karyawan: Hanya Staf Tata Usaha (TU) atau Admin/Superadmin yang berhak menginput surat izin/sakit karyawan
        if (personType === 'karyawan') {
          if (!canApproveKaryawan && !isSuperAdmin) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak: Hanya Staf Tata Usaha (TU) atau Admin yang berhak menginput surat izin/sakit karyawan." });
          }
        }

        // 2. Guru: Hanya Tim Kurikulum atau Admin/Superadmin yang berhak menginput untuk guru lain
        if (personType === 'guru') {
          const isSelf = String(teacherCode) === String(session.code || session.id);
          if (!canApproveGuru && !isSuperAdmin && !isSelf) {
            return send(req, res, 403, { ok: false, error: "Akses ditolak: Hanya Tim Kurikulum atau Admin yang berhak menginput surat izin/sakit untuk guru lain." });
          }
        }

        const isApproverForThisType = personType === 'karyawan' ? canApproveKaryawan : canApproveGuru;
        const attachmentCheck = sanitizePermitAttachment(gdrive_url || fileData || null);
        if (!attachmentCheck.ok) {
          return send(req, res, 400, { ok: false, error: attachmentCheck.error });
        }
        const gdriveUrl = attachmentCheck.value;
        const approvalStatus = isApproverForThisType ? 'approved' : 'pending';
        const roleTag = personType === 'karyawan' ? 'Tata Usaha' : 'Kurikulum';
        const approvedById = isApproverForThisType ? (session.id || 'admin') : null;
        const approvedByName = isApproverForThisType ? `${session.name || session.username || 'Admin'} (${roleTag})` : null;

        let permitDates = [];
        try {
          permitDates = expandPermitDateRange(startDate, endDate || startDate);
        } catch (rangeErr) {
          return send(req, res, 400, { ok: false, error: rangeErr.message });
        }

        const savedRecordIds = permitDates.map((dateStr) => `hik-manual-${teacherCode}-${dateStr}`);
        const finalNote = note || `Input ${status} oleh ${session.name || 'Admin'}`;

        // Bulk upsert dalam batch 500 hari per query agar rentang ratusan/ribuan hari tetap cepat & aman
        for (let offset = 0; offset < permitDates.length; offset += 500) {
          const chunkDates = permitDates.slice(offset, offset + 500);
          const chunkIds = savedRecordIds.slice(offset, offset + 500);
          await dbPool.query(
            `INSERT INTO guru_attendance_records 
             (record_id, teacher_code, tanggal, waktu, session_name, status, mode, note, approval_status, approved_by_id, approved_by_name, gdrive_url, person_type)
             SELECT rec_id, $3, dt::date, '07:00:00', 'Manual', $4, 'manual', $5, $6, $7, $8, $9, $10
             FROM UNNEST($1::text[], $2::text[]) AS t(rec_id, dt)
             ON CONFLICT (record_id) DO UPDATE SET 
               status = EXCLUDED.status,
               note = EXCLUDED.note,
               approval_status = EXCLUDED.approval_status,
               approved_by_id = EXCLUDED.approved_by_id,
               approved_by_name = EXCLUDED.approved_by_name,
               gdrive_url = COALESCE(EXCLUDED.gdrive_url, guru_attendance_records.gdrive_url),
               person_type = EXCLUDED.person_type`,
            [chunkIds, chunkDates, teacherCode, status, finalNote, approvalStatus, approvedById, approvedByName, gdriveUrl, personType]
          );
        }

        if (isStrictAdmin && typeof body.adminNote === 'string' && body.adminNote.trim()) {
          const notesMap = await loadPermitAdminNotes(dbPool);
          const cleanedAdminNote = body.adminNote.trim();
          const nowIso = new Date().toISOString();
          const authorName = session.name || session.username || 'Admin';
          for (const recId of savedRecordIds) {
            notesMap[recId] = { note: cleanedAdminNote, updatedBy: authorName, updatedAt: nowIso };
          }
          await savePermitAdminNotes(dbPool, notesMap);
        }

        global._matrixCache = {};
        global._hikvDashCache = null;

        send(req, res, 200, { 
          ok: true, 
          savedCount: permitDates.length,
          dates: permitDates,
          message: isApproverForThisType 
            ? `Surat ${status} untuk ${teacherCode} (${permitDates.length} hari) berhasil dicatat dan disetujui.` 
            : `Pengajuan surat ${status} untuk ${teacherCode} (${permitDates.length} hari) berhasil dikirim. Menunggu persetujuan ${roleTag}.`
        });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }

    // ── SUPER ADMIN EXCLUSIVE: OVERRIDE / KOREKSI JAM ABSENSI ──
    if (req.method === "POST" && url.pathname === "/api/hikvision/super-admin-override") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      
      const userRole = String(session.role || '').toLowerCase().trim();
      const userName = String(session.username || '').toLowerCase().trim();
      const isSuperAdmin = ['admin', 'superadmin', 'super_admin'].includes(userRole) || userName === 'admin' || Boolean(session.isSuperAdmin);

      if (!isSuperAdmin) {
        send(req, res, 403, { ok: false, error: "Akses ditolak: Fitur ini khusus Admin / Super Admin" });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const { personType, personId, personName, date, time, outTime, status, note } = body;
        
        if (!personId || !date) {
          send(req, res, 400, { ok: false, error: "Data personId dan tanggal wajib diisi" });
          return;
        }

        const validTime = (time && time.trim()) ? (time.length === 5 ? `${time}:00` : time) : '06:45:00';
        const formattedTimestamp = `${date} ${validTime}`;
        const finalStatus = status || 'Hadir';

        let deviceId = null;
        try {
          const devRes = await dbPool.query("SELECT id FROM hikvision_devices ORDER BY id ASC LIMIT 1");
          if (devRes.rowCount > 0) {
            deviceId = devRes.rows[0].id;
          }
        } catch(e) {}

        if (!deviceId) {
          try {
            const devInsert = await dbPool.query("INSERT INTO hikvision_devices (ip_address, location, username, encrypted_password, iv_vector, device_type) VALUES ('127.0.0.1', 'Main Gate (Virtual)', 'admin', 'admin', 'iv', 'all') RETURNING id");
            deviceId = devInsert.rows[0].id;
          } catch(e) {}
        }

        if (personType === 'guru' || personType === 'karyawan') {
          await dbPool.query("DELETE FROM guru_attendance_records WHERE teacher_code = $1 AND tanggal = $2", [personId, date]);
          
          const recId = `override-${personId}-${date}`;
          const normalizedType = normalizePermitPersonType(personType);
          await dbPool.query(
            `INSERT INTO guru_attendance_records
             (record_id, teacher_code, tanggal, waktu, session_name, status, mode, note, approval_status, person_type)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'approved', $9)
             ON CONFLICT (record_id) DO UPDATE SET
               waktu = EXCLUDED.waktu,
               status = EXCLUDED.status,
               note = EXCLUDED.note,
               approval_status = 'approved',
               person_type = EXCLUDED.person_type`,
            [recId, personId, date, validTime.substring(0, 5), 'Reguler', finalStatus, 'override', (note && note.trim()) ? note.trim() : null, normalizedType]
          );
          global._matrixCache = {};
          global._hikvDashCache = null;

          if (deviceId) {
            try {
              await dbPool.query(
                `INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type) 
                 VALUES ($1, $2, $3, $4) 
                 ON CONFLICT (device_id, employee_id, timestamp) DO UPDATE SET event_type = EXCLUDED.event_type`,
                [deviceId, personId, formattedTimestamp, finalStatus]
              );

              if (outTime && outTime.trim()) {
                const validOutTime = outTime.length === 5 ? `${outTime}:00` : outTime;
                const outTimestamp = `${date} ${validOutTime}`;
                await dbPool.query(
                  `INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type) 
                   VALUES ($1, $2, $3, $4) 
                   ON CONFLICT (device_id, employee_id, timestamp) DO UPDATE SET event_type = EXCLUDED.event_type`,
                  [deviceId, personId, outTimestamp, 'Pulang']
                );
              }
            } catch(e) {}
          }
        } else {
          // Siswa
          if (deviceId) {
            try {
              await dbPool.query(
                `INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type) 
                 VALUES ($1, $2, $3, $4) 
                 ON CONFLICT (device_id, employee_id, timestamp) DO UPDATE SET event_type = EXCLUDED.event_type`,
                [deviceId, personId, formattedTimestamp, finalStatus]
              );

              if (outTime && outTime.trim()) {
                const validOutTime = outTime.length === 5 ? `${outTime}:00` : outTime;
                const outTimestamp = `${date} ${validOutTime}`;
                await dbPool.query(
                  `INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type) 
                   VALUES ($1, $2, $3, $4) 
                   ON CONFLICT (device_id, employee_id, timestamp) DO UPDATE SET event_type = EXCLUDED.event_type`,
                  [deviceId, personId, outTimestamp, 'Pulang']
                );
              }
            } catch(e) {}
          }

          try {
            await dbPool.query(
              `INSERT INTO attendance_manual (user_type, user_id, date, status, reason, created_by) 
               VALUES ('siswa', $1, $2, $3, $4, $5)`,
              [personId, date, finalStatus, (note && note.trim()) ? note.trim() : null, session.username || 'admin']
            );
          } catch(e) {}

          // Sinkronkan catatan/koreksi ke tabel kedisiplinan_absensi (Manajemen Surat Izin/Sakit) agar terdata lengkap
          try {
            await dbPool.query(`
              INSERT INTO kedisiplinan_absensi (siswa_nis, tanggal, status, keterangan, pelapor_id, pelapor_nama, approval_status, approved_by_id, approved_by_name)
              VALUES ($1, $2, $3, $4, $5, $6, 'approved', $5, $6)
              ON CONFLICT (siswa_nis, tanggal) 
              DO UPDATE SET 
                status = EXCLUDED.status, 
                keterangan = EXCLUDED.keterangan, 
                pelapor_id = EXCLUDED.pelapor_id, 
                pelapor_nama = EXCLUDED.pelapor_nama, 
                approval_status = 'approved', 
                approved_by_id = EXCLUDED.approved_by_id, 
                approved_by_name = EXCLUDED.approved_by_name
            `, [personId, date, finalStatus, (note && note.trim()) ? note.trim() : null, session.id || 'admin', session.name || session.username || 'Super Admin']);
          } catch(e) {
            console.error('[Override] Gagal sync ke kedisiplinan_absensi:', e.message);
          }
        }

        // Invalidate matrix report cache immediately on override
        global._matrixCache = {};

        global._dashLogsCache = { time: 0, data: null };
        global._matrixCache = {};

        send(req, res, 200, { ok: true, message: `Koreksi jam absensi untuk ${personName || personId} berhasil disimpan.` });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/hikvision/students") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').trim().toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Akses daftar pengguna mesin ditolak untuk akun siswa." });
      }
      try {
        const personType = url.searchParams.get("type") || "siswa"; // siswa | guru | karyawan | staff(guru+karyawan)
        
        let rows;
        if (personType === "siswa") {
          // Siswa: Gabungan data dari Mesin Hikvision & Master Data Siswa
          const result = await dbPool.query(`
            WITH hk_siswa AS (
              SELECT s.id::text as id, s.nis::text as nis, s.name as device_name,
                COALESCE(
                  (SELECT COALESCE(payload->>'nama', payload->>'name') FROM mst_students 
                   WHERE payload->>'nis' = s.nis OR payload->>'code' = s.nis OR payload->>'nisn' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) LIMIT 1),
                  s.name
                ) as name,
                s.device_group_id::text as device_group_id, s.created_at::text as created_at,
                COALESCE(
                  NULLIF(NULLIF(s.class_name, 'siswa'), ''),
                  (SELECT COALESCE(payload->>'class_name', payload->>'kelas') FROM mst_students 
                   WHERE payload->>'nis' = s.nis OR payload->>'code' = s.nis OR payload->>'nisn' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) LIMIT 1)
                ) as class_name,
                (SELECT COALESCE(payload->>'class_name', payload->>'kelas') FROM mst_students 
                 WHERE payload->>'nis' = s.nis OR payload->>'code' = s.nis OR payload->>'nisn' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) LIMIT 1) as master_class_name,
                g.group_name, d.ip_address as device_ip,
                'siswa'::text as person_type,
                true as is_on_device,
                EXISTS(
                  SELECT 1 FROM mst_students 
                  WHERE payload->>'nis' = s.nis OR payload->>'code' = s.nis OR payload->>'nisn' = s.nis OR id = s.nis 
                     OR (LENGTH(s.nis) >= 5 AND (payload->>'nis' LIKE '%' || s.nis OR payload->>'code' LIKE '%' || s.nis))
                     OR (LENGTH(payload->>'nis') >= 5 AND s.nis LIKE '%' || (payload->>'nis'))
                     OR (LENGTH(payload->>'code') >= 5 AND s.nis LIKE '%' || (payload->>'code'))
                     OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name))
                ) as is_connected
              FROM hikvision_students s
              LEFT JOIN hikvision_groups g ON s.device_group_id = g.id
              LEFT JOIN hikvision_devices d ON g.device_id = d.id
              WHERE LOWER(COALESCE(s.class_name, '')) NOT IN ('guru', 'karyawan', 'staff', 'employee')
                AND NOT EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)))
                AND NOT EXISTS(SELECT 1 FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)))
            ),
            master_siswa_missing AS (
              SELECT 
                null::text as id,
                COALESCE(st.payload->>'nis', st.payload->>'code', st.id)::text as nis,
                null as device_name,
                COALESCE(st.payload->>'nama', st.payload->>'name')::text as name,
                null::text as device_group_id,
                null::text as created_at,
                COALESCE(st.payload->>'class_name', st.payload->>'kelas')::text as class_name,
                COALESCE(st.payload->>'class_name', st.payload->>'kelas')::text as master_class_name,
                null as group_name,
                null as device_ip,
                'siswa'::text as person_type,
                false as is_on_device,
                false as is_connected
              FROM mst_students st
              WHERE NOT EXISTS(
                SELECT 1 FROM hk_siswa hs 
                WHERE hs.nis = st.id OR hs.nis = st.payload->>'nis' OR hs.nis = st.payload->>'code' OR hs.nis = st.payload->>'nisn' 
                   OR (LENGTH(hs.nis) >= 5 AND (st.payload->>'nis' LIKE '%' || hs.nis OR st.payload->>'code' LIKE '%' || hs.nis))
                   OR (LENGTH(st.payload->>'nis') >= 5 AND hs.nis LIKE '%' || (st.payload->>'nis'))
                   OR (LENGTH(st.payload->>'code') >= 5 AND hs.nis LIKE '%' || (st.payload->>'code'))
                   OR LOWER(TRIM(hs.name)) = LOWER(TRIM(COALESCE(st.payload->>'nama', st.payload->>'name')))
              )
            )
            SELECT * FROM hk_siswa
            UNION ALL
            SELECT * FROM master_siswa_missing
            ORDER BY class_name NULLS LAST, name ASC
          `);
          rows = result.rows;
        } else if (personType === "guru") {
          // Guru: Gabungan data dari Mesin Hikvision & Master Data Guru
          const result = await dbPool.query(`
            WITH hk_guru AS (
              SELECT s.nis, s.name as device_name,
                COALESCE(
                  (SELECT COALESCE(payload->>'name', payload->>'nama') FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1),
                  s.name
                ) as name,
                (SELECT payload->>'mapel' FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1) as mapel,
                (SELECT payload->>'nip' FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1) as nip,
                (SELECT payload->>'code' FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1) as code,
                'guru' as person_type,
                true as is_on_device,
                EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis 
                   OR (LENGTH(s.nis) >= 5 AND payload->>'code' LIKE '%' || s.nis)
                   OR (LENGTH(payload->>'code') >= 5 AND s.nis LIKE '%' || (payload->>'code'))
                   OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name))
                ) as is_connected
              FROM hikvision_students s
              WHERE (LOWER(COALESCE(s.class_name, '')) = 'guru' OR EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name))))
            ),
            master_guru_missing AS (
              SELECT 
                COALESCE(t.payload->>'code', t.id) as nis,
                null as device_name,
                COALESCE(t.payload->>'name', t.payload->>'nama') as name,
                t.payload->>'mapel' as mapel,
                t.payload->>'nip' as nip,
                t.payload->>'code' as code,
                'guru' as person_type,
                false as is_on_device,
                false as is_connected
              FROM mst_teachers t
              WHERE NOT EXISTS(
                SELECT 1 FROM hk_guru h WHERE h.nis = t.id OR h.nis = t.payload->>'code' 
                   OR (LENGTH(h.nis) >= 5 AND t.payload->>'code' LIKE '%' || h.nis)
                   OR (LENGTH(t.payload->>'code') >= 5 AND h.nis LIKE '%' || (t.payload->>'code'))
                   OR LOWER(TRIM(h.name)) = LOWER(TRIM(COALESCE(t.payload->>'name', t.payload->>'nama')))
              )
            )
            SELECT * FROM hk_guru
            UNION ALL
            SELECT * FROM master_guru_missing
            ORDER BY name ASC
          `);
          rows = result.rows;
        } else if (personType === "karyawan") {
          // Karyawan: Gabungan data dari Mesin Hikvision & Master Data Staf (eksklusif non-guru)
          const result = await dbPool.query(`
            WITH hk_karyawan AS (
              SELECT s.nis, s.name as device_name,
                COALESCE(
                  (SELECT COALESCE(payload->>'name', payload->>'nama') FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1),
                  NULLIF(s.name, ''),
                  'ID Mesin ' || s.nis || ' (Tanpa Nama)'
                ) as name,
                (SELECT COALESCE(payload->>'division', payload->>'divisi', payload->>'role') FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1) as mapel,
                (SELECT payload->>'nip' FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1) as nip,
                (SELECT payload->>'code' FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)) LIMIT 1) as code,
                'karyawan' as person_type,
                true as is_on_device,
                EXISTS(SELECT 1 FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis 
                   OR (LENGTH(s.nis) >= 5 AND (payload->>'staff_code' LIKE '%' || s.nis OR payload->>'code' LIKE '%' || s.nis))
                   OR (LENGTH(payload->>'staff_code') >= 5 AND s.nis LIKE '%' || (payload->>'staff_code'))
                   OR (LENGTH(payload->>'code') >= 5 AND s.nis LIKE '%' || (payload->>'code'))
                   OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name))
                ) as is_connected
              FROM hikvision_students s
              WHERE (
                LOWER(COALESCE(s.class_name, '')) IN ('karyawan', 'employee')
                OR EXISTS(SELECT 1 FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)))
                OR (LOWER(COALESCE(s.class_name, '')) = 'staff' AND NOT EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name))))
              )
              AND NOT EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR LOWER(TRIM(payload->>'name')) = LOWER(TRIM(s.name)) OR LOWER(TRIM(payload->>'nama')) = LOWER(TRIM(s.name)))
            ),
            master_karyawan_missing AS (
              SELECT 
                COALESCE(s.payload->>'staff_code', s.payload->>'code', s.id) as nis,
                null as device_name,
                COALESCE(s.payload->>'name', s.payload->>'nama') as name,
                COALESCE(s.payload->>'division', s.payload->>'divisi', s.payload->>'role') as mapel,
                s.payload->>'nip' as nip,
                s.payload->>'code' as code,
                'karyawan' as person_type,
                false as is_on_device,
                false as is_connected
              FROM mst_staffs s
              WHERE NOT EXISTS(
                SELECT 1 FROM hk_karyawan h WHERE h.nis = s.id OR h.nis = s.payload->>'staff_code' OR h.nis = s.payload->>'code' 
                   OR (LENGTH(h.nis) >= 5 AND (s.payload->>'staff_code' LIKE '%' || h.nis OR s.payload->>'code' LIKE '%' || h.nis))
                   OR (LENGTH(s.payload->>'staff_code') >= 5 AND h.nis LIKE '%' || (s.payload->>'staff_code'))
                   OR (LENGTH(s.payload->>'code') >= 5 AND h.nis LIKE '%' || (s.payload->>'code'))
                   OR LOWER(TRIM(h.name)) = LOWER(TRIM(COALESCE(s.payload->>'name', s.payload->>'nama')))
              )
            )
            SELECT * FROM hk_karyawan
            UNION ALL
            SELECT * FROM master_karyawan_missing
            ORDER BY name ASC
          `);
          rows = result.rows;
        } else if (personType === "staff") {
          // Staff: Gabungan Guru + Karyawan
          const result = await dbPool.query(`
            SELECT s.nis, s.name as device_name,
              COALESCE(
                (SELECT COALESCE(payload->>'name', payload->>'nama') FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name) LIMIT 1),
                (SELECT COALESCE(payload->>'name', payload->>'nama') FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name) LIMIT 1),
                s.name
              ) as name,
              (SELECT payload->>'mapel' FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name) LIMIT 1) as mapel,
              (SELECT payload->>'nip' FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name) LIMIT 1) as nip,
              (SELECT payload->>'code' FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name) LIMIT 1) as code,
              CASE 
                WHEN EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name)) THEN 'guru'
                ELSE 'karyawan'
              END as person_type,
              true as is_on_device,
              (
                EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis 
                   OR (LENGTH(s.nis) >= 5 AND payload->>'code' LIKE '%' || s.nis)
                   OR (LENGTH(payload->>'code') >= 5 AND s.nis LIKE '%' || (payload->>'code'))
                   OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name)
                ) OR
                EXISTS(SELECT 1 FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis 
                   OR (LENGTH(s.nis) >= 5 AND (payload->>'staff_code' LIKE '%' || s.nis OR payload->>'code' LIKE '%' || s.nis))
                   OR (LENGTH(payload->>'staff_code') >= 5 AND s.nis LIKE '%' || (payload->>'staff_code'))
                   OR (LENGTH(payload->>'code') >= 5 AND s.nis LIKE '%' || (payload->>'code'))
                   OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name)
                )
              ) as is_connected
            FROM hikvision_students s
            WHERE LOWER(COALESCE(s.class_name, '')) IN ('guru', 'karyawan', 'staff', 'employee')
               OR EXISTS(SELECT 1 FROM mst_teachers WHERE payload->>'code' = s.nis OR id = s.nis OR payload->>'nip' = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name))
               OR EXISTS(SELECT 1 FROM mst_staffs WHERE payload->>'staff_code' = s.nis OR payload->>'code' = s.nis OR id = s.nis OR LOWER(payload->>'name') = LOWER(s.name) OR LOWER(payload->>'nama') = LOWER(s.name))
            ORDER BY s.class_name NULLS LAST, s.name ASC
          `);
          rows = result.rows;
        } else {
          rows = [];
        }
        if (personType === 'guru' && rows.length) {
          const ids = [...new Set(rows.flatMap(row => [row.nis, row.code, row.nip]).map(value => String(value || '').trim()).filter(Boolean))];
          const scanRows = ids.length
            ? await dbPool.query('SELECT DISTINCT employee_id FROM hikvision_logs WHERE employee_id = ANY($1::text[])', [ids])
            : { rows: [] };
          const scannedIds = new Set(scanRows.rows.map(row => String(row.employee_id).trim()));
          rows = rows.map(row => ({
            ...row,
            has_scan_log: [row.nis, row.code, row.nip].some(value => value && scannedIds.has(String(value).trim()))
          }));
        }
        send(req, res, 200, { ok: true, data: rows });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/hikvision/sync-classes-from-master") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin) return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya admin." });
      try {
        const updateResult = await dbPool.query(`
          UPDATE hikvision_students s
          SET class_name = sub.master_class
          FROM (
            SELECT s2.id, COALESCE(payload->>'class_name', payload->>'kelas') as master_class
            FROM hikvision_students s2
            JOIN mst_students m ON (m.payload->>'nis' = s2.nis OR m.payload->>'code' = s2.nis OR m.payload->>'nisn' = s2.nis OR m.id = s2.nis OR LOWER(m.payload->>'nama') = LOWER(s2.name) OR LOWER(m.payload->>'name') = LOWER(s2.name))
            WHERE LOWER(COALESCE(s2.class_name, '')) NOT IN ('guru', 'karyawan', 'staff', 'employee')
          ) sub
          WHERE s.id = sub.id AND sub.master_class IS NOT NULL;
        `);
        send(req, res, 200, { ok: true, message: `Berhasil menyinkronkan ${updateResult.rowCount} kelas siswa dari Master Data!`, count: updateResult.rowCount });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    if (req.method === "PUT" && url.pathname === "/api/hikvision/students/bulk") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin) return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya admin." });
      try {
        const body = await readJsonBody(req);
        const updates = body.updates || [];
        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');
          for (const update of updates) {
            await client.query(
              "UPDATE hikvision_students SET class_name = $1 WHERE nis = $2",
              [update.class_name, update.nis]
            );
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }

        // 2. Push to physical Hikvision devices (best-effort, non-blocking)
        // Fitur dimatikan sesuai request user.
        
        const deviceMsg = '';

        send(req, res, 200, {
          ok: true,
          message: `Berhasil memperbarui pemetaan ${updates.length} siswa secara massal${deviceMsg}.`
        });
      } catch (err) {
        sendDatabaseError(req, res, err);
      }
      return;
    }
    if (req.method === "PUT" && url.pathname.startsWith("/api/hikvision/students/") && url.pathname !== "/api/hikvision/students/bulk") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin) return send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya admin." });
      try {
        const nis = url.pathname.split("/").pop();
        const body = await readJsonBody(req);
        const className = body.class_name || null;
        await dbPool.query(
          "UPDATE hikvision_students SET class_name = $1 WHERE nis = $2",
          [className, nis]
        );
        send(req, res, 200, { ok: true, message: "Berhasil memperbarui pemetaan kelas." });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "DELETE" && url.pathname.startsWith("/api/hikvision/students/") && url.pathname !== "/api/hikvision/students/bulk") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const roleStr = String(session?.role || '').toLowerCase();
      const subrole = String(session?.subrole || '').toLowerCase();
      const division = String(session?.division || '').toLowerCase();
      const isKesiswaanStaff = Boolean(session?.isKesiswaan) ||
        ['kesiswaan', 'waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis'].includes(subrole) ||
        subrole.includes('kesiswaan') || division === 'kesiswaan';
      const isAllowed = isAdminRole(session?.role) || ['tu', 'tata_usaha', 'waka', 'waka_kesiswaan', 'kesiswaan'].includes(roleStr) || isKesiswaanStaff || Boolean(session?.isSuperAdmin) || Boolean(session?.isAdmin);
      if (!isAllowed) return send(req, res, 403, { ok: false, error: "Akses ditolak. Memerlukan hak akses admin atau tata usaha." });
      try {
        const nis = url.pathname.split("/").pop();
        const delRes = await dbPool.query(
          "DELETE FROM hikvision_students WHERE nis = $1 RETURNING id",
          [nis]
        );
        await dbPool.query("DELETE FROM hikvision_user_devices WHERE employee_no = $1", [nis]).catch(() => {});
        if (url.searchParams.get('delete_master') === 'true') {
          await dbPool.query("DELETE FROM mst_students WHERE id = $1 OR payload->>'nis' = $1", [nis]);
        }
        send(req, res, 200, { ok: true, message: "Berhasil menghapus data siswa dari mesin absensi dan laporan." });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/hikvision/report/matrix") {
      if (!requireAuthenticated(req, res)) return;
      try {
        const body = await readJsonBody(req);
        const month = parseInt(body.month) || new Date().getMonth() + 1;
        const year = parseInt(body.year) || new Date().getFullYear();
        const className = body.class_name || 'all';
        const reportType = body.type || 'siswa'; // siswa | guru | karyawan | staff
        const isForceRefresh = Boolean(body.force || body.refresh || req.headers['cache-control']?.includes('no-cache'));

        const session = getSession(req);
        const roleStr = String(session?.role || '').toLowerCase();
        if (roleStr === 'siswa') {
          return send(req, res, 403, { ok: false, error: "Akses matriks laporan kehadiran ditolak untuk akun siswa." });
        }
        const subroleStr = String(session?.subrole || '').toLowerCase();
        const divisionStr = String(session?.division || '').toLowerCase();

        // Semua peran staf sekolah berhak melihat matriks kehadiran siswa di Laporan Kehadiran
        const isSuperAdminUser = ['admin', 'superadmin', 'super_admin'].includes(roleStr) || (session?.username && String(session.username).toLowerCase() === 'admin') || Boolean(session?.isSuperAdmin);
        const isFullAccess = 
          ['admin', 'superadmin', 'tu', 'tata_usaha', 'kepsek', 'guru', 'teacher', 'karyawan', 'staff', 'piket', 'kurikulum', 'kaprog', 'hubin', 'sarpras'].includes(roleStr) ||
          roleStr.startsWith('waka') ||
          roleStr.includes('kesiswaan') || roleStr.includes('bk') || roleStr.includes('bpbk') ||
          subroleStr.includes('kesiswaan') || subroleStr.includes('bk') || subroleStr.includes('bpbk') ||
          divisionStr.includes('kesiswaan') || divisionStr.includes('bk') || divisionStr.includes('bpbk') ||
          Boolean(session?.isBK || session?.isBPBK || session?.isKesiswaan) ||
          roleStr !== 'siswa';

        let targetClassName = className;
        if (!targetClassName || targetClassName === 'none') {
          targetClassName = (session?.isWalas && session?.walasClass) ? session.walasClass : 'all';
        }
        if (reportType === 'siswa' && !isFullAccess) {
          if (session?.isWalas && session?.walasClass) {
            targetClassName = session.walasClass;
          } else if (roleStr === 'siswa') {
            return send(req, res, 200, { ok: true, data: [], daysInMonth: 31 });
          } else {
            targetClassName = 'all';
          }
        }

        // === SERVER-SIDE CACHE ===
        // Bulan berjalan: TTL 10 detik saat jam aktif agar tap mesin terkini langsung tampil. Bulan lalu: 15 menit. (Bypass jika isForceRefresh)
        const nowTs = Date.now();
        const todayJkt = new Date(nowTs + 7 * 3600000);
        const isCurrentMonth = (month === todayJkt.getUTCMonth() + 1 && year === todayJkt.getUTCFullYear());
        const currentHour = todayJkt.getUTCHours();
        const isSchoolHours = currentHour >= 5 && currentHour <= 18;
        const cacheTtl = isCurrentMonth ? (isSchoolHours ? 10 * 1000 : 60 * 1000) : 15 * 60 * 1000;
        global._matrixCache = global._matrixCache || {};
        const cacheKey = `${reportType}_${year}_${month}_${targetClassName}_${isSuperAdminUser ? 'sa' : 'std'}`;
        if (isForceRefresh) {
          delete global._matrixCache[cacheKey];
        } else {
          const cached = global._matrixCache[cacheKey];
          if (cached && (nowTs - cached.time) < cacheTtl) {
            try { res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate'); } catch {}
            return send(req, res, 200, cached.data);
          }
        }

        let studentsQueryStr = "";
        let queryParams = [month, year];
        let classFilter = "";

        if (reportType === 'siswa') {
          studentsQueryStr = `
            WITH all_students AS (
              SELECT 
                COALESCE(payload->>'nis', payload->>'code', id) as nis,
                COALESCE(payload->>'name', payload->>'nama', id) as name,
                COALESCE(payload->>'nis', payload->>'code', id) as canon_nis,
                COALESCE(payload->>'kelas', payload->>'class_name') as class_name
              FROM mst_students
            )
            SELECT * FROM all_students
          `;

        } else {
          // Guru / Karyawan / Staff
          if (reportType === 'guru') {
            studentsQueryStr = `
              WITH all_guru AS (
                SELECT COALESCE(payload->>'code', payload->>'nip', id) as nis, 'guru' as class_name, COALESCE(payload->>'name', payload->>'nama', id) as name FROM mst_teachers
              )
              SELECT * FROM all_guru
            `;
          } else if (reportType === 'karyawan') {
            studentsQueryStr = `
              WITH all_karyawan AS (
                SELECT 
                  COALESCE(payload->>'staff_code', payload->>'code', payload->>'nip', id) as nis, 
                  'karyawan' as class_name, 
                  COALESCE(payload->>'name', payload->>'nama', id) as name,
                  payload->>'division' as division
                FROM mst_staffs
              )
              SELECT * FROM all_karyawan
            `;
          } else {
            studentsQueryStr = `
              SELECT COALESCE(payload->>'code', payload->>'nip', id) as nis, 'guru' as class_name, COALESCE(payload->>'name', payload->>'nama', id) as name, NULL as division FROM mst_teachers
              UNION ALL
              SELECT COALESCE(payload->>'staff_code', id) as nis, 'karyawan' as class_name, COALESCE(payload->>'name', payload->>'nama', id) as name, payload->>'division' as division FROM mst_staffs
            `;
          }
        }

        // === OPTIMASI: range-based timestamp filter (3.5x faster, uses idx_hikvision_logs_timestamp_desc)
        const rangeStart = `${year}-${String(month).padStart(2,'0')}-01`;
        const rangeEnd = month === 12
          ? `${year + 1}-01-01`
          : `${year}-${String(month + 1).padStart(2,'0')}-01`;

        const logsQueryStr = `
          SELECT l.employee_id, TO_CHAR(l.timestamp, 'YYYY-MM-DD HH24:MI:SS') as time_str, l.event_type,
                 d.location as device_location, d.ip_address as device_ip
          FROM hikvision_logs l
          LEFT JOIN hikvision_devices d ON d.id = l.device_id
          WHERE l.timestamp >= $1 AND l.timestamp < $2
          ORDER BY l.timestamp ASC
        `;

        // Parallelkan query agar tidak sequential
        const [studentsQuery, logsQuery, msR, brR] = await Promise.all([
          dbPool.query(studentsQueryStr),
          dbPool.query(logsQueryStr, [rangeStart, rangeEnd]),
          dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store'").catch(() => ({ rows: [] })),
          dbPool.query("SELECT data FROM app_data WHERE store_key = 'bulk_attendance_remarks'").catch(() => ({ rows: [] }))
        ]);

        const mainData = msR.rows.length > 0 ? JSON.parse(msR.rows[0].data || '{}') : {};
        const academicCalendar = mainData.academicCalendar || [];
        const calendarCategories = mainData.calendarCategories || [];

        let bulkRemarks = [];
        if (brR.rows?.length > 0 && brR.rows[0].data) {
          try {
            bulkRemarks = typeof brR.rows[0].data === 'string' ? JSON.parse(brR.rows[0].data) : (brR.rows[0].data || []);
          } catch {}
        }

        // Function to check if YYYY-MM-DD is holiday or weekend (supports specific classes & academic remarks)
        const isHolidayOrWeekend = (dateStr, personItem) => {
          const d = new Date(dateStr + 'T12:00:00Z');
          const day = d.getUTCDay();
          if (day === 0 || day === 6) return true; // Saturday & Sunday are weekends
          
          let personGrade = "";
          let personRole = "siswa";
          let personClassClean = "";
          
          if (personItem) {
            const cn = String(personItem.class_name || "").toUpperCase().trim();
            personClassClean = cn;
            if (cn === "GURU") { personRole = "guru"; }
            else if (cn === "KARYAWAN" || cn === "STAFF") { personRole = "karyawan"; }
            else {
              if (cn.startsWith("X ") || cn.startsWith("10 ")) personGrade = "X";
              else if (cn.startsWith("XI ") || cn.startsWith("11 ")) personGrade = "XI";
              else if (cn.startsWith("XII ") || cn.startsWith("12 ")) personGrade = "XII";
            }
          }
          
          // Check bulk attendance remarks (e.g. from KeteranganMasalAbsensi)
          if (Array.isArray(bulkRemarks) && bulkRemarks.length > 0 && personItem) {
            const matchedBulk = bulkRemarks.find(br => {
              const rStart = br.date;
              const rEnd = br.dateEnd || br.date;
              if (dateStr < rStart || dateStr > rEnd) return false;
              if (!br.targetClasses || br.targetClasses.length === 0) return true;
              return br.targetClasses.some(tc => {
                const tcClean = String(tc).trim().toUpperCase();
                if (!tcClean || tcClean === 'SEMUA' || tcClean === 'ALL' || !personClassClean) return true;
                if (personClassClean === tcClean) return true;
                if (personGrade && (tcClean === personGrade || tcClean === (personGrade === 'X' ? '10' : personGrade === 'XI' ? '11' : '12'))) return true;
                if (tcClean === 'XII' || tcClean === '12') return personClassClean.startsWith('XII ') || personClassClean.startsWith('12 ') || personClassClean === 'XII' || personClassClean === '12';
                if (tcClean === 'XI' || tcClean === '11') return personClassClean.startsWith('XI ') || personClassClean.startsWith('11 ') || personClassClean === 'XI' || personClassClean === '11';
                if (tcClean === 'X' || tcClean === '10') return personClassClean.startsWith('X ') || personClassClean.startsWith('10 ') || personClassClean === 'X' || personClassClean === '10';
                if (personClassClean.startsWith(tcClean + ' ') || personClassClean.startsWith(tcClean + '-')) return true;
                const normStr = (s) => s.replace(/^10(?=\s|[A-Z]|$)/i, 'X').replace(/^11(?=\s|[A-Z]|$)/i, 'XI').replace(/^12(?=\s|[A-Z]|$)/i, 'XII').replace(/[\s\-_]/g, '');
                const cNorm = normStr(personClassClean);
                const tcNorm = normStr(tcClean);
                if (cNorm === tcNorm || cNorm.startsWith(tcNorm)) return true;
                return personClassClean.split(/\s+/).includes(tcClean);
              });
            });
            if (matchedBulk) return true;
          }
          
          const matchedEvent = academicCalendar.find(evt => {
            const start = evt.dateStart;
            const end = evt.dateEnd || evt.dateStart;
            if (dateStr >= start && dateStr <= end) {
              const isEventHoliday = evt.isHoliday === true || evt.isHoliday === "true";
              
              if (isEventHoliday) {
                const hasDaily = evt.dailyClassSchedule && typeof evt.dailyClassSchedule === 'object' && Object.keys(evt.dailyClassSchedule).length > 0;
                let targetClasses = "";
                if (hasDaily) {
                  const dayTarget = evt.dailyClassSchedule[dateStr];
                  if (!dayTarget) return false; // Tanggal ini tidak diliburkan pada jadwal rotasi
                  targetClasses = (Array.isArray(dayTarget) ? dayTarget.join(',') : String(dayTarget)).toUpperCase();
                } else {
                  targetClasses = String(evt.applicableClasses || "Semua").toUpperCase();
                }

                if (targetClasses === "SEMUA" || targetClasses === "ALL") return true;
                if (personGrade && targetClasses.split(',').map(g=>g.trim()).includes(personGrade)) return true;
                if (personClassClean) {
                  const targetList = targetClasses.split(',').map(c => c.trim());
                  if (targetList.includes(personClassClean)) return true;
                }
                return false;
              }
              
              // Fallback to legacy check if isHoliday is not set
              if (evt.isHoliday === undefined) {
                const cat = calendarCategories.find(c => c.id === evt.categoryId);
                const catName = cat ? String(cat.name).toLowerCase() : "";
                const title = String(evt.title).toLowerCase();
                return catName.includes("libur") || title.includes("libur");
              }
            }
            return false;
          });
          return !!matchedEvent;
        };

        // Process matrix in memory
        const daysInMonth = new Date(year, month, 0).getDate();
        const matrix = {};
        const securityStaffIds = new Set(studentsQuery.rows.filter(isSecurityStaff).map(s => String(s.nis).trim().toLowerCase()));
        
        // Fetch mutasi keluar students to mark indicator and avoid artificial Alpa
        const mutasiMap = new Map();
        if (reportType === 'siswa') {
          try {
            const mutasiRes = await dbPool.query(
              "SELECT nis, nama, kelas_terakhir, TO_CHAR(tanggal_keluar, 'YYYY-MM-DD') as tanggal_keluar, alasan, keterangan FROM siswa_keluar WHERE deleted_at IS NULL"
            );
            mutasiRes.rows.forEach(r => {
              if (r.nis) mutasiMap.set(String(r.nis).trim().toLowerCase(), r);
            });
          } catch (e) {
            console.warn("Failed to fetch siswa_keluar in matrix:", e.message);
          }
        }

        // Initialize with all students/teachers
        const resolveReportNis = createNisResolver([...studentsQuery.rows.map(s => s.nis), ...mutasiMap.keys()]);
        studentsQuery.rows.forEach(s => {
            if (reportType === 'siswa' && targetClassName !== 'all' && s.class_name !== targetClassName) return;
            const sNisKey = String(s.nis || '').trim().toLowerCase();
            const sCanonKey = String(s.canon_nis || '').trim().toLowerCase();
            const mutasiInfo = mutasiMap.get(sNisKey) || mutasiMap.get(sCanonKey);
            matrix[s.nis] = {
                nis: s.canon_nis || s.nis,
                name: s.name,
                class_name: s.class_name,
                total_hadir: 0,
                total_terlambat: 0,
                total_izin: 0,
                total_sakit: 0,
                total_alpa: 0,
                total_mutasi: 0,
                is_mutasi: Boolean(mutasiInfo),
                tanggal_keluar: mutasiInfo?.tanggal_keluar || null,
                alasan_keluar: mutasiInfo?.alasan || null,
                keterangan_keluar: mutasiInfo?.keterangan || null,
                days: {}
            };

        });

        // Also include mutated students from siswa_keluar if not already in matrix
        if (reportType === 'siswa') {
          mutasiMap.forEach((mStud) => {
            if (!matrix[mStud.nis]) {
              if (targetClassName === 'all' || targetClassName === mStud.kelas_terakhir) {
                matrix[mStud.nis] = {
                  nis: mStud.nis,
                  name: mStud.nama,
                  class_name: mStud.kelas_terakhir,
                  total_hadir: 0,
                  total_terlambat: 0,
                  total_izin: 0,
                  total_sakit: 0,
                  total_alpa: 0,
                  total_mutasi: 0,
                  is_mutasi: true,
                  tanggal_keluar: mStud.tanggal_keluar,
                  alasan_keluar: mStud.alasan,
                  keterangan_keluar: mStud.keterangan,
                  days: {}
                };
              }
            }
          });
        }

        const conf = await getHikvisionConfig();

        logsQuery.rows.forEach(log => {
            const rawEmpId = String(log.employee_id || '').trim().toLowerCase();
            const nis = resolveReportNis(rawEmpId);
            if (!matrix[nis]) return;
            
            // Resolve timing config dynamically based on true user type from our masters
            let logRole = "siswa";
            if (matrix[nis].class_name === "guru" || matrix[nis].class_name === "teacher") {
              logRole = "guru";
            } else if (matrix[nis].class_name === "karyawan" || matrix[nis].class_name === "staff") {
              logRole = "karyawan";
            } else if (reportType === "guru") {
              logRole = "guru";
            } else if (reportType === "karyawan" || reportType === "staff") {
              logRole = "karyawan";
            }

            // Matriks siswa hanya menerima fingerprint atau Face ID, termasuk log lama.
            // Event kartu dan tipe tidak dikenal tidak boleh menjadi bukti hadir.
            if (logRole === 'siswa' && !/^\d+-(38|75|104)$/.test(String(log.event_type || ''))) {
              return;
            }

            const day = parseInt(log.time_str.substring(8, 10), 10);
            const timeStr = log.time_str.substring(11, 19); // "HH:MM:SS"
            const logDateStr = log.time_str.substring(0, 10);
            const campusHint = log.device_location || matrix[nis]?.class_name || "";

            const roleConf = getRoleTimeConfig(conf, logRole, logDateStr, campusHint);
            const masukLate = roleConf.masuk_late + ":00";
            const pulangOpen = roleConf.pulang_open + ":00";
            
            if (!matrix[nis].days[day]) {
                 matrix[nis].days[day] = { in: null, out: null, isLate: false };
            }
            
            if (!matrix[nis].days[day].taps) matrix[nis].days[day].taps = [];
            if (!matrix[nis].days[day].taps.includes(timeStr)) {
                matrix[nis].days[day].taps.push(timeStr);
                matrix[nis].days[day].taps.sort();
            }

            const isWeekendHoliday = isHolidayOrWeekend(logDateStr, matrix[nis]);

            // Categorize taps into morning (Masuk) and afternoon/evening (Pulang)
            // Cutoff is dynamically based on pulangOpen (e.g. 11:50 on Friday for Kampus A, 15:30 for Kampus B)
            const cutoff = (pulangOpen && pulangOpen < "12:00:00") ? pulangOpen : "12:00:00";
            const morningTaps = matrix[nis].days[day].taps.filter(t => t < cutoff);
            const afternoonTaps = matrix[nis].days[day].taps.filter(t => t >= cutoff);

            if (isWeekendHoliday) {
                // USER REQUIREMENT: Walau libur/weekend dan mereka absen, TETAP TERBACA SEBAGAI TANDA MEREKA ADA DI SEKOLAH!
                // Jangan diberi sanksi terlambat karena hari libur/kegiatan bebas.
                const rawIn = morningTaps.length > 0 ? morningTaps[0] : (afternoonTaps.length > 0 ? afternoonTaps[0] : null);
                const rawOut = (morningTaps.length > 0 && afternoonTaps.length > 0) ? afternoonTaps[afternoonTaps.length - 1] : (afternoonTaps.length > 1 ? afternoonTaps[afternoonTaps.length - 1] : null);
                matrix[nis].days[day].in = rawIn ? rawIn.substring(0, 5) : null;
                matrix[nis].days[day].out = rawOut ? rawOut.substring(0, 5) : null;
                matrix[nis].days[day].isLate = false;
                matrix[nis].days[day].status = "Hadir";
                matrix[nis].days[day].isWeekendHoliday = true;
                if (!matrix[nis].days[day].note) {
                    matrix[nis].days[day].note = "Hadir (Hari Libur / Weekend)";
                }
            } else if (securityStaffIds.has(String(nis).trim().toLowerCase())) {
                const shiftTaps = matrix[nis].days[day].taps;
                matrix[nis].days[day].in = shiftTaps[0].substring(0, 5);
                matrix[nis].days[day].out = shiftTaps.length > 1 ? shiftTaps[shiftTaps.length - 1].substring(0, 5) : null;
                matrix[nis].days[day].isLate = false;
            } else {
                matrix[nis].days[day].in = morningTaps.length > 0 ? morningTaps[0].substring(0, 5) : null;
                if (morningTaps.length > 0) {
                    matrix[nis].days[day].isLate = morningTaps[0] > masukLate;
                }
                matrix[nis].days[day].out = afternoonTaps.length > 0 ? afternoonTaps[afternoonTaps.length - 1].substring(0, 5) : null;
            }
        });

        // Ambil guru_attendance_records + teacher/staff maps — PARALLELKAN semuanya
        const [attendanceRes, teachersRes, staffsRes] = await Promise.all([
          dbPool.query(`
            SELECT teacher_code as "teacherCode", TO_CHAR(tanggal, 'YYYY-MM-DD') as "date", waktu::text as "time", session_name as "sessionName", status, note, COALESCE(approval_status, 'approved') as "approvalStatus", gdrive_url as "gdriveUrl" 
            FROM guru_attendance_records 
            WHERE tanggal >= $1 AND tanggal < $2
          `, [rangeStart, rangeEnd]),
          dbPool.query("SELECT id, payload FROM mst_teachers").catch(() => ({ rows: [] })),
          dbPool.query("SELECT id, payload FROM mst_staffs").catch(() => ({ rows: [] })),
        ]);
        const attendanceRecords = attendanceRes.rows;
        const codeToNis = {};
        const matrixKeyByLower = {};
        Object.keys(matrix).forEach((k) => {
          matrixKeyByLower[String(k).trim().toLowerCase()] = k;
        });
        [...teachersRes.rows, ...staffsRes.rows].forEach(r => {
          const t = r.payload || {};
          const code = String(t.code || t.staff_code || r.id).trim().toLowerCase();
          const altIds = [
            code,
            t.nip && String(t.nip).trim().toLowerCase(),
            t.hikvision_id && String(t.hikvision_id).trim().toLowerCase(),
            t.employee_no && String(t.employee_no).trim().toLowerCase(),
            t.user_id && String(t.user_id).trim().toLowerCase(),
            String(r.id).trim().toLowerCase(),
          ].filter(Boolean);
          const matched = studentsQuery.rows.find(s => altIds.includes(String(s.nis || '').trim().toLowerCase()));
          if (matched) {
            altIds.forEach((aid) => { codeToNis[aid] = matched.nis; });
          }
        });

        // Overlay manual attendance records
        attendanceRecords.forEach(rec => {
          const dateParts = String(rec.date || '').split('-').map(Number);
          if (dateParts.length !== 3 || dateParts.some(isNaN)) return;
          const [recYear, recMonth, day] = dateParts;
          if (recMonth !== month || recYear !== year) return;

          const recCode = String(rec.teacherCode || '').trim().toLowerCase();
          const matchedNis = codeToNis[recCode] || resolveReportNis(recCode) || matrixKeyByLower[recCode] || rec.teacherCode;
          if (matrix[matchedNis]) {
            if (securityStaffIds.has(String(matchedNis).trim().toLowerCase()) &&
                /^(Dari mesin|Mesin)/.test(String(rec.note || '')) &&
                matrix[matchedNis].days[day]?.taps?.length > 0) return;
            const rawStatus = String(rec.status || '').trim();
            const statusLower = rawStatus.toLowerCase();
            const status = securityStaffIds.has(String(matchedNis).trim().toLowerCase()) && statusLower === 'terlambat' ? 'Hadir' : rawStatus;
            const normalizedLower = status.toLowerCase();
            
            if (rec.approvalStatus === 'pending') {
              if (!matrix[matchedNis].days[day]) matrix[matchedNis].days[day] = {};
              matrix[matchedNis].days[day].pending_permission = {
                status: rec.status,
                note: rec.note,
                gdrive_url: rec.gdriveUrl,
                approval_status: rec.approvalStatus
              };
            } else if (rec.approvalStatus !== 'rejected') {
              if (["hadir", "terlambat"].includes(normalizedLower)) {
                if (!matrix[matchedNis].days[day] || typeof matrix[matchedNis].days[day] !== 'object') {
                  matrix[matchedNis].days[day] = { in: null, out: null, isLate: false };
                }
                const rawTime = String(rec.time || '').trim();
                const isValidTime = /^\d{1,2}:\d{2}/.test(rawTime);
                const recTime = isValidTime ? rawTime.substring(0, 5) : "07:00";
                const isShiftCheckIn = securityStaffIds.has(String(matchedNis).trim().toLowerCase()) && rec.sessionName === 'Masuk Shift';
                const isPulang = (rec.sessionName && rec.sessionName.toLowerCase().includes('pulang')) || (!isShiftCheckIn && isValidTime && rawTime >= "12:00");
                
                if (isPulang) {
                  matrix[matchedNis].days[day].out = recTime;
                } else {
                  matrix[matchedNis].days[day].in = recTime;
                  if (normalizedLower === "terlambat") matrix[matchedNis].days[day].isLate = true;
                }
                if (rec.note && !rec.note.startsWith("Dari mesin") && !rec.note.startsWith("Mesin")) {
                  const isCorrectionNote = /koreksi|override|super\s*admin/i.test(rec.note);
                  if (isSuperAdminUser || !isCorrectionNote) {
                    matrix[matchedNis].days[day].note = rec.note;
                  }
                }
              } else if (status) {
                // Izin, Sakit, Dinas Luar, Cuti, Dispensasi, Alpa, atau kategori kustom Admin
                const isCorrectionNote = rec.note && /koreksi|override|super\s*admin/i.test(rec.note);
                matrix[matchedNis].days[day] = {
                  in: status,
                  out: status,
                  isLate: false,
                  isManual: true,
                  status: status,
                  note: (isSuperAdminUser || !isCorrectionNote) ? rec.note : null,
                  approval_status: rec.approvalStatus
                };
              }
            }
          }
        });

        if (reportType === 'siswa') {
          const sAbsRes = await dbPool.query(`
            SELECT id, siswa_nis, TO_CHAR(tanggal, 'YYYY-MM-DD') as tanggal_str, status, keterangan, gdrive_url, approval_status, pelapor_nama
            FROM kedisiplinan_absensi 
            WHERE tanggal >= $1 AND tanggal < $2
            AND (approval_status = 'approved' OR approval_status = 'otomatis' OR approval_status IS NULL OR approval_status = 'pending')
          `, [rangeStart, rangeEnd]);

          sAbsRes.rows.forEach(rec => {
            const recNis = String(rec.siswa_nis || '').trim().toLowerCase();
            const targetKey = resolveReportNis(recNis);
            if (targetKey && matrix[targetKey]) {
              const day = rec.tanggal_str ? parseInt(rec.tanggal_str.substring(8, 10), 10) : new Date(rec.tanggal).getDate();
              const status = rec.status;
              const isLate = status === "Terlambat";
              
              if (rec.approval_status === 'pending') {
                 if (!matrix[targetKey].days[day]) matrix[targetKey].days[day] = {};
                 matrix[targetKey].days[day].pending_permission = {
                    id: rec.id,
                    status: rec.status,
                    keterangan: rec.keterangan,
                    gdrive_url: rec.gdrive_url,
                    approval_status: rec.approval_status
                 };
              } else {
                 const existingPending = matrix[targetKey].days[day]?.pending_permission;
                 const prevDayData = matrix[targetKey].days[day] || {};
                 
                 const isOtomatis = rec.approval_status === 'otomatis' || (rec.pelapor_nama && String(rec.pelapor_nama).toLowerCase().includes('mesin'));

                 // STRICT BIOMETRIC ENFORCEMENT PADA SINKRONISASI OTOMATIS:
                 // Jika record di kedisiplinan_absensi berstatus Hadir/Terlambat dan berasal dari mesin otomatis (isOtomatis),
                 // tetapi siswa TIDAK MEMILIKI scan biometrik valid pada hari tersebut,
                 // maka record ini dipicu oleh tap kartu (titip kartu) dan WAJIB DIABAIKAN agar siswa tidak hadir tidak berubah jadi Hadir!
                 const hasBiometricTap = Array.isArray(prevDayData.taps) && prevDayData.taps.length > 0;
                 if (isOtomatis && (status === "Hadir" || status === "Terlambat") && !hasBiometricTap) {
                   return;
                 }

                 // Ambil jam scan mesin asli jika ada, atau jam dari keterangan (contoh "07:06")
                 const timeMatch = String(rec.keterangan || '').match(/(\d{1,2}[:.]\d{2})/);
                 const parsedTime = timeMatch ? timeMatch[1].replace('.', ':') : null;
                 const isPermit = ["Izin", "Sakit", "Alpa", "Cuti", "Dinas Luar", "PraPKL", "Pra-PKL", "PKL", "Libur", "Dispensasi"].includes(status) || String(status || '').startsWith("PKL");
                 const actualIn = prevDayData.in || (parsedTime && parsedTime < "12:00" ? parsedTime : null) || (isPermit ? status : null);
                 const dayOfWeek = rec.tanggal_str ? new Date(rec.tanggal_str + 'T12:00:00Z').getUTCDay() : 0;
                 const cutoffTime = dayOfWeek === 5 ? "11:20" : "12:00";
                 const isAfternoonTime = parsedTime && parsedTime >= cutoffTime;
                 const actualOut = prevDayData.out || (isAfternoonTime ? parsedTime : null) || (isPermit ? status : null);

                 let finalIsLate = isLate;
                 let finalStatus = status;

                 // Proteksi cerdas: Jika record berasal dari sinkronisasi otomatis mesin (bukan manual admin/guru),
                 // lindungi data kehadiran fisik siswa dari override status otomatis yang salah
                 if (isOtomatis && hasBiometricTap) {
                   if (status === "Alpa") {
                     finalStatus = prevDayData.isLate ? "Terlambat" : "Hadir";
                     finalIsLate = !!prevDayData.isLate;
                   } else if (!prevDayData.isLate && status === "Terlambat") {
                     finalIsLate = false;
                     finalStatus = "Hadir";
                   }
                 }

                 const rawKet = rec.keterangan || '';
                 const isCorrectionKet = /koreksi|override|super\s*admin/i.test(rawKet);
                 const cleanKet = (isCorrectionKet && !isSuperAdminUser) ? null : ((rawKet && !rawKet.toLowerCase().includes("mesin") && !rawKet.startsWith("Dari mesin") && !rawKet.startsWith("Alpa Otomatis")) ? rawKet : (finalStatus === "Libur" ? (prevDayData.note || "Libur") : null));

                 matrix[targetKey].days[day] = {
                   ...prevDayData,
                   in: actualIn,
                   out: actualOut,
                   isLate: finalIsLate,
                   isManual: !isOtomatis,
                   status: finalStatus,
                   isHoliday: finalStatus === "Libur" || prevDayData.isHoliday,
                   note: cleanKet,
                   gdrive_url: rec.gdrive_url,
                   id: rec.id,
                   approval_status: rec.approval_status
                 };
                 if (existingPending) {
                     matrix[targetKey].days[day].pending_permission = existingPending;
                 }
              }
            }
          });
        }

        // academicCalendar dan isHolidayOrWeekend sudah dimuat dan didefinisikan di awal query di atas

        // Determine current date in Jakarta/WIB timezone
        const todayStr = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const currentTime = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(11, 19);

        const systemStartDate = conf.system_start_date || mainData.system_start_date || "";

        // Fetch PKL eligible class setting, PKL logbooks, and PKL placement data
        const pklRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings'").catch(() => ({ rows: [] }));
        const pklSettings = pklRes.rows?.length > 0 ? JSON.parse(pklRes.rows[0].data) : { eligibleClass: "XII" };
        const eligiblePklClass = String(pklSettings.eligibleClass || "XII").toUpperCase();

        const pklPlacedRes = await dbPool.query(`
          SELECT nis, TO_CHAR(start_date, 'YYYY-MM-DD') as start_date_str, TO_CHAR(end_date, 'YYYY-MM-DD') as end_date_str, status FROM pkl_students 
          WHERE location_id IS NOT NULL OR teacher_code IS NOT NULL
        `).catch(() => ({ rows: [] }));
        const pklPlacedMap = new Map();
        pklPlacedRes.rows.forEach(r => {
          pklPlacedMap.set(String(r.nis).trim().toLowerCase(), {
            startDate: r.start_date_str || null,
            endDate: r.end_date_str || null,
            status: r.status
          });
        });
        const pklLogbooksRes = await dbPool.query(`
          SELECT student_nis, TO_CHAR(tanggal, 'YYYY-MM-DD') as date_str, status, kegiatan as activity
          FROM pkl_logbooks
          WHERE tanggal >= $1 AND tanggal < $2
        `, [rangeStart, rangeEnd]).catch(() => ({ rows: [] }));

        const pklLogbookMap = {};
        const pklLogbookStudentsSet = new Set();
        pklLogbooksRes.rows.forEach(r => {
          const nisKey = String(r.student_nis || '').trim();
          const dayNum = parseInt(r.date_str.substring(8, 10), 10);
          pklLogbookMap[`${nisKey}_${dayNum}`] = r.status || 'Hadir';
          pklLogbookStudentsSet.add(nisKey.toLowerCase());
        });

        // Auto-generate Alpa or PKL status for past/expired active days
        Object.values(matrix).forEach(item => {
          const isEligibleClass = reportType === 'siswa' && 
            Boolean(eligiblePklClass) &&
            String(item.class_name || '').trim().toUpperCase().split(/\s+/)[0] === eligiblePklClass;

          const nisKey = String(item.nis || '').trim().toLowerCase();
          const canonKey = String(item.canon_nis || '').trim().toLowerCase();
          const pklInfo = pklPlacedMap.get(nisKey) || pklPlacedMap.get(canonKey);
          const hasPklLogbook = pklLogbookStudentsSet.has(nisKey) || pklLogbookStudentsSet.has(canonKey);
          const isPklStudent = hasConfirmedPklParticipation(isEligibleClass, pklInfo, hasPklLogbook);

          // Cari tanggal hari pertama siswa mulai absen tap di sekolah pada bulan ini
          let firstSchoolTapDay = null;
          for (let d = 1; d <= daysInMonth; d++) {
            const dData = item.days[d];
            if (dData && (Array.isArray(dData.taps) && dData.taps.length > 0)) {
              firstSchoolTapDay = d;
              break;
            }
          }

          for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            
            // Skip dates prior to official system start date (e.g. testing phase)
            if (systemStartDate && dateStr < systemStartDate) continue;

            // Skip future days
            if (dateStr > todayStr) continue;

            // If it is today, only mark Alpa/PKL if we are past the late/close time limit (default: masukClose)
            if (dateStr === todayStr) {
              let logRole = reportType || "siswa";
              if (item.class_name === "guru" || item.class_name === "teacher") {
                logRole = "guru";
              } else if (item.class_name === "karyawan" || item.class_name === "staff") {
                logRole = "karyawan";
              }
              const roleConf = getRoleTimeConfig(conf, logRole, dateStr, item.class_name);
              const limit = (roleConf.masuk_close || "11:00") + ":00";
              if (currentTime <= limit) continue; // Still within check-in window
            }

            const dayData = item.days[day];
            const hasRecord = dayData && (dayData.in || dayData.out || dayData.status || (Array.isArray(dayData.taps) && dayData.taps.length > 0));

            // Skip weekends & academic calendar holidays (auto remark if class is exempted / holiday)
            if (isHolidayOrWeekend(dateStr, item)) {
              if (!hasRecord) {
                let pGrade = "";
                const cClean = String(item.class_name || "").trim().toUpperCase();
                if (cClean.startsWith("X ") || cClean.startsWith("10 ")) pGrade = "X";
                else if (cClean.startsWith("XI ") || cClean.startsWith("11 ")) pGrade = "XI";
                else if (cClean.startsWith("XII ") || cClean.startsWith("12 ")) pGrade = "XII";

                const holidayEvt = academicCalendar.find(evt => {
                  const start = evt.dateStart;
                  const end = evt.dateEnd || evt.dateStart;
                  if (dateStr >= start && dateStr <= end) {
                    const isEventHoliday = evt.isHoliday === true || evt.isHoliday === "true";
                    if (isEventHoliday) {
                      const hasDaily = evt.dailyClassSchedule && typeof evt.dailyClassSchedule === 'object' && Object.keys(evt.dailyClassSchedule).length > 0;
                      let targetClasses = "";
                      if (hasDaily) {
                        const dayTarget = evt.dailyClassSchedule[dateStr];
                        if (!dayTarget) return false;
                        targetClasses = (Array.isArray(dayTarget) ? dayTarget.join(',') : String(dayTarget)).toUpperCase();
                      } else {
                        targetClasses = String(evt.applicableClasses || "Semua").toUpperCase();
                      }

                      if (targetClasses === "SEMUA" || targetClasses === "ALL") return true;
                      if (pGrade && targetClasses.split(',').map(g=>g.trim()).includes(pGrade)) return true;
                      if (cClean && targetClasses.split(',').map(c => c.trim()).includes(cClean)) return true;
                      return false;
                    }
                    if (evt.isHoliday === undefined) {
                      const cat = calendarCategories.find(c => c.id === evt.categoryId);
                      const catName = cat ? String(cat.name).toLowerCase() : "";
                      const title = String(evt.title || "").toLowerCase();
                      if (catName.includes("libur") || title.includes("libur")) return true;
                    }
                  }
                  return false;
                });

                let matchedBulkRemark = null;
                if (Array.isArray(bulkRemarks) && bulkRemarks.length > 0) {
                  matchedBulkRemark = bulkRemarks.find(br => {
                    const rStart = br.date;
                    const rEnd = br.dateEnd || br.date;
                    if (dateStr < rStart || dateStr > rEnd) return false;
                    if (!br.targetClasses || br.targetClasses.length === 0) return true;
                    return br.targetClasses.some(tc => {
                      const tcClean = String(tc).trim().toUpperCase();
                      if (!tcClean || tcClean === 'SEMUA' || tcClean === 'ALL' || !cClean) return true;
                      if (cClean === tcClean) return true;
                      if (pGrade && (tcClean === pGrade || tcClean === (pGrade === 'X' ? '10' : pGrade === 'XI' ? '11' : '12'))) return true;
                      if (tcClean === 'XII' || tcClean === '12') return cClean.startsWith('XII ') || cClean.startsWith('12 ') || cClean === 'XII' || cClean === '12';
                      if (tcClean === 'XI' || tcClean === '11') return cClean.startsWith('XI ') || cClean.startsWith('11 ') || cClean === 'XI' || cClean === '11';
                      if (tcClean === 'X' || tcClean === '10') return cClean.startsWith('X ') || cClean.startsWith('10 ') || cClean === 'X' || cClean === '10';
                      if (cClean.startsWith(tcClean + ' ') || cClean.startsWith(tcClean + '-')) return true;
                      const normStr = (s) => s.replace(/^10(?=\s|[A-Z]|$)/i, 'X').replace(/^11(?=\s|[A-Z]|$)/i, 'XI').replace(/^12(?=\s|[A-Z]|$)/i, 'XII').replace(/[\s\-_]/g, '');
                      const cNorm = normStr(cClean);
                      const tcNorm = normStr(tcClean);
                      if (cNorm === tcNorm || cNorm.startsWith(tcNorm)) return true;
                      return cClean.split(/\s+/).includes(tcClean);
                    });
                  });
                }

                let reasonText = "";
                if (matchedBulkRemark) {
                  reasonText = matchedBulkRemark.keterangan || matchedBulkRemark.label || "Keterangan Massal";
                } else if (holidayEvt) {
                  if (holidayEvt.attendanceRemark && holidayEvt.attendanceRemark.trim() && holidayEvt.attendanceRemark.trim() !== "-") {
                    reasonText = holidayEvt.attendanceRemark.trim();
                  } else if (holidayEvt.title && holidayEvt.title.trim() && holidayEvt.title.trim() !== "-") {
                    const t = holidayEvt.title.trim();
                    reasonText = t.toLowerCase().includes("libur") ? t : `Diliburkan karena ${t}`;
                  } else if (holidayEvt.description && holidayEvt.description.trim()) {
                    reasonText = `Diliburkan karena ${holidayEvt.description.trim()}`;
                  } else {
                    reasonText = "Libur Kalender Akademik";
                  }
                }

                if (holidayEvt || matchedBulkRemark) {
                  item.days[day] = {
                    in: "Libur",
                    out: "Libur",
                    isLate: false,
                    isHoliday: true,
                    status: "Libur",
                    note: reasonText
                  };
                }
              }
              continue;
            }

            // CRITICAL CHECK: If student has mutated out on or before this date, do NOT mark Alpa or let automated record override!
            if (item.is_mutasi && item.tanggal_keluar && dateStr >= item.tanggal_keluar) {
              const isAutoRec = dayData?.isManual === false || dayData?.approval_status === 'otomatis';
              if (!hasRecord || isAutoRec) {
                item.days[day] = {
                  in: "Mutasi",
                  out: "Mutasi",
                  isLate: false,
                  isMutasi: true,
                  status: "Mutasi",
                  note: `Mutasi Keluar: ${item.alasan_keluar || 'Pindah Sekolah'}`
                };
              }
              continue;
            }

            // If no fingerprint record exists for this day:
            if (!hasRecord) {
              // Tentukan apakah hari ini dalam masa PKL:
              // 1. Jika ada tanggal mulai/selesai terdefinisi (di pkl_students atau pkl_settings)
              // 2. ATAU jika siswa kembali masuk sekolah di hari berikutnya (firstSchoolTapDay), maka hari-hari aktif sebelumnya diakui sebagai masa PKL
              // 3. ATAU jika peserta PKL tanpa tanggal akhir
              let isDayInPkl = false;
              if (isPklStudent) {
                const sDate = pklInfo?.startDate || pklSettings?.startDate;
                const eDate = pklInfo?.endDate || pklSettings?.endDate;
                if (pklSettings?.autoExemptFingerprint === false) {
                  isDayInPkl = false;
                } else if (sDate && dateStr < sDate) {
                  isDayInPkl = false;
                } else if (eDate && dateStr > eDate) {
                  isDayInPkl = false;
                } else if (!eDate && firstSchoolTapDay && day >= firstSchoolTapDay) {
                  // Setelah siswa kembali ke sekolah dan mulai tap absensi, ketidakhadiran tanpa tap dianggap Alpa
                  isDayInPkl = false;
                } else {
                  isDayInPkl = true;
                }
              }

              if (isDayInPkl) {
                const pklLogStatus = pklLogbookMap[`${item.nis}_${day}`] || pklLogbookMap[`${String(item.nis).trim()}_${day}`];
                const finalPklStatus = pklLogStatus === 'approved' || pklLogStatus === 'Hadir' ? 'PKL (Hadir)' : (pklLogStatus || 'PKL');
                item.days[day] = {
                  in: finalPklStatus,
                  out: finalPklStatus,
                  isLate: false,
                  isPkl: true,
                  status: finalPklStatus,
                  note: "Peserta PKL (Bebas Absen Fingerprint)"
                };
              } else {
                item.days[day] = {
                  in: "Alpa",
                  out: "Alpa",
                  isLate: false,
                  isManual: true,
                  status: "Alpa",
                  note: "Alpa Otomatis (Tidak Absen)"
                };
              }
            }
          }
        });

        // Recount lates and presence properly
        Object.values(matrix).forEach(item => {
            if (securityStaffIds.has(String(item.nis).trim().toLowerCase())) {
              Object.values(item.days).forEach(dayData => {
                dayData.isLate = false;
                if (dayData.status === 'Terlambat') dayData.status = 'Hadir';
              });
            }
            let totalHadir = 0;
            let totalTerlambat = 0;
            let totalIzin = 0;
            let totalSakit = 0;
            let totalAlpa = 0;
            let totalPkl = 0;
            let totalMutasi = 0;

            Object.entries(item.days).forEach(([day, dayData]) => {
                const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const hasRealTaps = (Array.isArray(dayData.taps) && dayData.taps.length > 0) ||
                  /^\d{1,2}:\d{2}/.test(String(dayData.in || '')) ||
                  /^\d{1,2}:\d{2}/.test(String(dayData.out || ''));
                // Sel matriks menampilkan Libur untuk kelas yang diliburkan tanpa scan.
                // Total IZN harus memakai status efektif yang sama dengan sel tersebut.
                if ((dayData.status === 'Libur' || dayData.isHoliday || isHolidayOrWeekend(dateStr, item)) && !hasRealTaps) return;
                if (dayData.status) {
                  const stLow = String(dayData.status).trim().toLowerCase();
                  if (stLow === "mutasi" || dayData.isMutasi) {
                    totalMutasi++;
                  } else if (stLow === "sakit") totalSakit++;
                  else if (["izin", "dispensasi", "dinas luar", "cuti"].includes(stLow)) totalIzin++;
                  else if (["alpa", "alpa (tanpa keterangan)", "belum scan"].includes(stLow)) totalAlpa++;
                  else if (stLow === "pkl" || stLow.startsWith("pkl") || stLow === "prapkl" || stLow === "pra-pkl") {
                    totalPkl++;
                    totalHadir++;
                  } else if (stLow === "hadir" || stLow === "terlambat") {
                    totalHadir++;
                    if (stLow === "terlambat") totalTerlambat++;
                  } else if (dayData.isManual) {
                    // Kategori perizinan kustom Admin dihitung sebagai Izin
                    totalIzin++;
                  }
                } else if (dayData.in || dayData.out) {
                    totalHadir++;
                    if (dayData.isLate) {
                        totalTerlambat++;
                    }
                }
            });

            item.total_hadir = totalHadir;
            item.total_terlambat = totalTerlambat;
            item.total_izin = totalIzin;
            item.total_sakit = totalSakit;
            item.total_alpa = totalAlpa;
            item.total_pkl = totalPkl;
            item.total_mutasi = totalMutasi;
        });

        const responseData = { 
            ok: true, 
            month, 
            year, 
            daysInMonth,
            data: Object.values(matrix).sort((a,b) => a.name.localeCompare(b.name))
        };

        // Simpan ke cache
        global._matrixCache[cacheKey] = { time: Date.now(), data: responseData };
        // Bersihkan cache entry lama (> 30 menit) agar tidak bocor memori
        const staleLimit = Date.now() - 30 * 60 * 1000;
        for (const k of Object.keys(global._matrixCache)) {
          if (global._matrixCache[k].time < staleLimit) delete global._matrixCache[k];
        }

        try { res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate'); } catch {}
        send(req, res, 200, responseData);
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

  return false;
}
