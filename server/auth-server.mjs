import { includeBackupTable, redactBackupRow } from "./utils/backupRedaction.mjs";
import { getSchoolName, normalizeSchoolBranding, normalizeSchoolProfile } from '../src/utils/schoolIdentity.js';
import { SESSION_EXPIRY_MS, readAuthCookie, isCrossOriginCookieWrite } from './utils/authSessionCookie.mjs';
import { createNisResolver, loadNisResolver } from './utils/studentNis.mjs';
import { groupStudentBiometricLogs, isSecurityStaff } from './utils/attendanceTimeConfig.mjs';
import { formatEsuratNumber, parseEsuratIssueDate } from './utils/esuratNumbering.mjs';
import { isActivePklAttendanceDate, usesPklAttendanceOnDate } from './utils/studentAttendanceSource.mjs';
import { calendarEventAppliesToClass, classifyAcademicEvent, isAcademicWeekend } from '../src/utils/academicCalendar.js';
import { getSchoolDate } from '../src/utils/schoolDate.js';
import { getHolidayInfoForDate } from '../src/utils/adminHelpers.js';
import "./auto-backup.mjs";
import { safeLog, safeWarn, safeError, maskSensitiveData } from "./utils/logger.mjs";
import { handlePklRoutes } from "./routes/pkl.mjs";
import { handleBkRoutes, initBkTables } from "./routes/bk.mjs";
import { handleHikvisionRoutes, autoLinkHikvisionStudents, autoLinkHikvisionTeachersAndStaffs } from "./routes/hikvision.mjs";
import { handlePushRoutes, initializeWebPush, checkAndSendTeacherScheduleReminders, sendPushNotification } from "./routes/push.mjs";
import { handleKedisiplinanRoutes } from "./routes/kedisiplinan.mjs";
import { handleDataRoutes } from "./routes/data.mjs";
import { maskSecretsInMessage } from './utils/passwordResetOtp.mjs';
import { handleAuthRoutes } from "./routes/auth.mjs";
import { handleSettingsRoutes } from "./routes/settings.mjs";
import { handleJurnalRoutes } from "./routes/jurnal.mjs";
import { seedKbmScheduleVersion } from './utils/kbmScheduleHistory.mjs';
import { handleAdministrasiRoutes } from "./routes/administrasi.mjs";
import { handleBackupRoutes } from "./routes/backup.mjs";
import { handleStudentRoutes } from "./routes/students.mjs";
import { handleTeacherRoutes } from "./routes/teachers.mjs";
import { handleStaffRoutes } from "./routes/staffs.mjs";
import { initTelegramBot, handleTelegramBotRoutes, sendTelegramAlert, reloadTelegramBotConfig, registerFileIntegrityMonitor, registerSecurityIpController } from "./telegram-bot.mjs";
import {
  createFileIntegrityMonitor,
  detectPathOrScannerProbe,
  evaluateUnauthorizedAccess,
  getBannedIps,
  getRecentSecurityEvents,
  inspectBodyThreats,
  isIpBanned,
  loadBannedIpsFromDb,
  migratePlaintextPasswordsToPbkdf2,
  recordAttackStrike,
  recordSecurityEvent,
  saveBannedIpsToDb,
  shouldAlertUniqueBug,
  unbanIp,
} from "./utils/securityAlertMonitor.mjs";
import { getClientIp as getTrustedClientIp } from "./utils/clientIp.mjs";
import { generateStudentCardToken, verifyStudentCardToken } from "./utils/studentCardSecurity.mjs";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { getLastHeartbeatSentAt, pushAttendanceRelay, pushDeviceHealthRelay } from "./attendance-relay.mjs";
import { DEFAULT_RELAY_HEARTBEAT_STALE_MS, findTrackerEntryForDevice, loadDeviceHealthTracker, resolveRelayDeviceHealth } from './device-health.mjs';
import { readFileSync } from "node:fs";
import zlib from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import pg from "pg";
// Cegah Node-pg mengubah timestamp tanpa timezone ke UTC yang menyebabkan jam < 07:00 bergeser ke hari kemarin
pg.types.setTypeParser(1114, str => str);
import ExcelJS from "exceljs";
import cron from "node-cron";
import { google } from "googleapis";
import { getSharedDriveBackupTarget, uploadBackupToSharedDrive } from './utils/gdriveBackup.mjs';
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { buildAllowedOrigins, resolveCorsOrigin } from "./cors.mjs";
import { hashPassword, normalizeAdminUser, normalizeTeachers, verifyPassword } from "../src/utils/auth.js";
import { HikvisionAPI, decryptPassword, encryptPassword, hikDispatcher } from "./hikvision-api.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, "..");
const storeDir = resolve(rootDir, "data");

const loadEnvFile = () => {
  const envFile = resolve(rootDir, ".env");
  try {
    const raw = readFileSync(envFile, "utf8");
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const separatorIndex = trimmed.indexOf("=");
      if (separatorIndex <= 0) return;
      const key = trimmed.slice(0, separatorIndex).trim();
      let value = trimmed.slice(separatorIndex + 1).trim();
      if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
        process.env[key] = value;
      }
    });
  } catch {
    // .env is optional; defaults below still support the usual Laragon setup.
  }
};

loadEnvFile();

// Secrets are never generated from public constants. Hikvision operations fail explicitly if APP_KEY is absent.
if (!process.env.APP_KEY) {
  console.error('[ENV] APP_KEY belum dikonfigurasi; operasi enkripsi Hikvision dinonaktifkan.');
}
let dbStatus = {
  ok: false,
  code: "DB_NOT_INITIALIZED",
  message: "Database PostgreSQL belum tersambung.",
};
const DB_CONFIG = {
  host: process.env.PG_HOST || "127.0.0.1",
  port: parseInt(process.env.PG_PORT || "5432", 10),
  user: process.env.PG_USER || "postgres",
  password: process.env.PG_PASSWORD || "",
  database: process.env.PG_DATABASE || "school_system_db",
  options: "-c timezone=Asia/Jakarta",
};

// Deklarasi dbPool di scope file agar bisa diassign di dalam initDb()
// dan diakses oleh semua fungsi lain di file ini.
let dbPool = null;

async function syncAllUsersToModules() {
  if (!dbPool) return;
  try {
    const { rows: mstRows } = await dbPool.query('SELECT payload FROM mst_students');
    const students = mstRows.map(r => r.payload);
    
    // CATATAN: Siswa TIDAK di-sync otomatis ke pkl_students.
    // Pendaftaran PKL dilakukan manual via menu Penugasan Guru.
    // Sync otomatis sebelumnya menyebabkan SEMUA siswa terhitung sebagai peserta PKL.

    // Sync ke Hikvision DB Mapping (DIBERHENTIKAN - karena ini membuat semua siswa seolah-olah sudah ada di mesin)
    // for (const s of students) {
    //   if (!s.nis) continue;
    //   await dbPool.query(`
    //     INSERT INTO hikvision_students (nis, name, class_name)
    //     VALUES ($1, $2, $3)
    //     ON CONFLICT (nis) DO UPDATE SET name = EXCLUDED.name, class_name = EXCLUDED.class_name
    //   `, [s.nis, s.name, s.class_name]);
    // }

    // Guru Sync (DIBERHENTIKAN - karena ini membuat semua guru seolah-olah sudah ada di mesin)
    const { rows: tRows } = await dbPool.query('SELECT payload FROM mst_teachers');
    const teachers = tRows.map(r => r.payload);
    // for (const t of teachers) {
    //   if (!t.code) continue;
    //   await dbPool.query(`
    //     INSERT INTO hikvision_students (nis, name, class_name)
    //     VALUES ($1, $2, $3)
    //     ON CONFLICT (nis) DO UPDATE SET name = EXCLUDED.name, class_name = EXCLUDED.class_name
    //   `, [t.code, t.name, 'guru']);
    // }
    for (const t of teachers) {
      if (!t.code) continue;
      await dbPool.query(`
        INSERT INTO hikvision_teachers (teacher_code, name)
        VALUES ($1, $2)
        ON CONFLICT (teacher_code) DO UPDATE SET name = EXCLUDED.name
      `, [t.code, t.name]);
    }

    // Karyawan Sync (DIBERHENTIKAN - karena ini membuat semua karyawan seolah-olah sudah ada di mesin)
    const { rows: sfRows } = await dbPool.query('SELECT payload FROM mst_staffs');
    const staffs = sfRows.map(r => r.payload);
    // for (const sf of staffs) {
    //   if (!sf.code) continue;
    //   await dbPool.query(`
    //     INSERT INTO hikvision_students (nis, name, class_name)
    //     VALUES ($1, $2, $3)
    //     ON CONFLICT (nis) DO UPDATE SET name = EXCLUDED.name, class_name = EXCLUDED.class_name
    //   `, [sf.code, sf.name, 'karyawan']);
    // }
    for (const st of staffs) {
      if (!st.code) continue;
      await dbPool.query(`
        INSERT INTO hikvision_staffs (staff_code, name)
        VALUES ($1, $2)
        ON CONFLICT (staff_code) DO UPDATE SET name = EXCLUDED.name
      `, [st.code, st.name]);
    }
    
    // Sync to physical Hikvision Devices
    // Fitur push (createUser) ke mesin dimatikan sesuai request agar hanya mengambil log absensi (pull)
    // dan tidak membebani mesin dengan semua data web.
    console.log("Background sync to PKL and Hikvision finished successfully.");
  } catch (err) {
    console.error("Error in syncAllUsersToModules:", err);
  }
}

// Helper: konversi "HH:MM" ke menit (numerik) untuk perbandingan waktu yang aman
import { isRateLimited, isLoginRateLimited, setRateLimiterDbPool, ensureRateLimitTable } from './middlewares/rateLimiter.mjs';

function toMinutes(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export async function pullHikvisionLogs(force = false) {
  if (!dbPool) return { logs_found: 0, logs_saved: 0 };
  const config = await getHikvisionConfig();
  let totalSaved = 0;
  let totalFound = 0;
  try {
    // Robust Jakarta UTC+7 calculation (independen dari locale/ICU OS)
    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const jakartaDate = new Date(utc + (3600000 * 7));
    const nowMinutes = jakartaDate.getHours() * 60 + jakartaDate.getMinutes();

    // Active attendance sync window: 04:00 to 23:00 WIB
    const isWithinDailyWindow = nowMinutes >= toMinutes("04:00") && nowMinutes <= toMinutes("23:00");

    if (!isWithinDailyWindow && !force) {
      console.log(`[Hikvision] Cron job skipped outside active daily attendance window (04:00 - 23:00 WIB).`);
      return { logs_found: 0, logs_saved: 0 };
    }

    // ── Pre-load identity lookup tables ONCE before device loop ──
    const [hikStudentsRes, teachersRes, staffsRes, featureStoreRes, studentsRes, waKeyRes] = await Promise.all([
      dbPool.query("SELECT nis, name, class_name FROM hikvision_students"),
      dbPool.query("SELECT id, payload FROM mst_teachers"),
      dbPool.query("SELECT id, payload FROM mst_staffs"),
      dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store'"),
      dbPool.query("SELECT id, payload FROM mst_students"),
      dbPool.query("SELECT is_active, api_key FROM api_keys WHERE service_name = 'whatsapp_fonnte' LIMIT 1")
    ]);
    const isWaServiceActive = waKeyRes.rows[0]?.is_active === true && Boolean(waKeyRes.rows[0]?.api_key);

    // Build O(1) lookup maps
    const studentNisMap = new Map();
    for (const r of studentsRes.rows) {
      const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : (r.payload || {});
      const cNis = String(p.nis || p.code || r.id || '').trim();
      if (cNis) {
        studentNisMap.set(cNis.toLowerCase(), cNis);
        if (cNis.length >= 6) {
          studentNisMap.set(cNis.slice(-8).toLowerCase(), cNis);
        }
      }
    }
    const hikStudentMap = new Map(hikStudentsRes.rows.map(r => [String(r.nis || '').toLowerCase(), r]));
    const teacherMap    = new Map();
    for (const r of teachersRes.rows) {
      const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : (r.payload || {});
      const name = p.name || p.nama || r.id;
      if (r.id)         teacherMap.set(String(r.id).toLowerCase(), { name });
      if (p.code)       teacherMap.set(String(p.code).toLowerCase(), { name });
      if (p.nip)        teacherMap.set(String(p.nip).toLowerCase(), { name });
    }
    const staffMap = new Map();
    for (const r of staffsRes.rows) {
      const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : (r.payload || {});
      const name = p.name || p.nama || r.id;
      const sId = String(r.id || '').toLowerCase();
      const sCode = String(p.staff_code || p.code || '').toLowerCase();
      if (sId) staffMap.set(sId, { name });
      if (sCode) staffMap.set(sCode, { name });
    }
    // Feature settings (loaded once)
    let featureSettings = {};
    try {
      const raw = featureStoreRes.rows[0]?.data;
      featureSettings = (raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {}).featureSettings || {};
    } catch { /* ignore parse error */ }

    const { rows: devices } = await dbPool.query("SELECT * FROM hikvision_devices");
    const failedDevices = [];
    for (const device of devices) {
      if (device.relay_only) continue;
      const dtype = device.device_type || 'siswa';
      try {
        const plainPassword = decryptPassword(device.encrypted_password, device.iv_vector);
        if (!plainPassword && device.encrypted_password) {
          console.error(`[Hikvision Cron] Device ${device.ip_address}: Gagal mendekripsi password. Pastikan APP_KEY di file .env sama dengan server utama.`);
          failedDevices.push({ ip: device.ip_address, reason: 'Gagal mendekripsi password (APP_KEY tidak cocok)' });
          continue;
        }
        const api = new HikvisionAPI(device.ip_address, device.username, plainPassword);

        const lastLogRes = await dbPool.query('SELECT MAX(timestamp) as last_ts FROM hikvision_logs WHERE device_id = $1', [device.id]);
        let startTime = new Date();
        if (lastLogRes.rows[0]?.last_ts) {
          const lastTsDate = new Date(lastLogRes.rows[0].last_ts);
          const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;
          // Cegah rentang waktu terlalu lebar (misal > 3 hari) agar tidak timeout saat polling berkala
          if (lastTsDate.getTime() > Date.now() + 2 * 60 * 60 * 1000 || lastTsDate.getTime() < threeDaysAgo) {
            startTime = new Date(threeDaysAgo);
          } else {
            startTime = new Date(lastTsDate.getTime() - 24 * 60 * 60 * 1000);
          }
        } else {
          startTime = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
        }

        // Tambahkan toleransi 2 jam ke endTime untuk mengantisipasi clock skew minor pada mesin Hikvision
        // BUG-11 FIX: Kurangi dari +24 jam menjadi +2 jam — toleransi 24 jam terlalu besar dan
        // menyebabkan data absensi "masa depan" yang tidak akurat.
        const endTime = new Date(Date.now() + 2 * 60 * 60 * 1000);
        const logs = await api.searchEvents(startTime, endTime);
        totalFound += (logs ? logs.length : 0);

        if (logs && logs.length > 0) {
          for (const log of logs) {
            let employeeNo = String(log.employeeNoString || log.employeeNo || '').trim();
            if (!employeeNo) continue;
            
            // ── Identity lookup via pre-loaded Maps (O(1), no extra queries) ──
            const empKey = String(employeeNo).toLowerCase();
            let personType = null;
            let userName   = log.name || 'Unknown';

            // Resolve canonical student NIS if matching mst_students (e.g. 8-digit to 9-digit)
            if (studentNisMap.has(empKey)) {
              employeeNo = studentNisMap.get(empKey);
              personType = 'siswa';
            } else if (teacherMap.has(empKey)) {
              personType = 'guru';
              userName   = teacherMap.get(empKey).name || userName;
            } else if (staffMap.has(empKey)) {
              personType = 'karyawan';
              userName   = staffMap.get(empKey).name || userName;
            }

            // ATURAN KETAT: Jika employeeNo TIDAK TERDAFTAR di data siswa, guru, atau karyawan,
            // JANGAN DICATAT sama sekali ke dalam log absensi.
            if (!personType) {
              continue;
            }

            // STRICT BIOMETRIC ENFORCEMENT:
            // Sekolah HANYA menggunakan absensi Fingerprint (minor 38) dan Face ID (minor 75 / 104).
            // minor 1 (Kartu RFID) DILARANG untuk siswa agar siswa yang tidak hadir tidak dapat titip kartu.
            if (personType === 'siswa' || dtype === 'siswa') {
              if (log.minor !== 38 && log.minor !== 75 && log.minor !== 104) {
                continue;
              }
            } else {
              // Guru / Karyawan
              if (log.minor !== 38 && log.minor !== 75 && log.minor !== 104 && log.minor !== 1) {
                continue;
              }
            }

            const eventType = `${log.major}-${log.minor}`;
            const logTime = (log.time || '').replace('T', ' ').substring(0, 19);
            const logHhmm = logTime.substring(11, 16);
            const logMin  = toMinutes(logHhmm);

            // Insert raw attendance tap without dropping - all taps must be retained for report aggregation
            const insRes = await dbPool.query(
              "INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type, person_type, created_at) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP) ON CONFLICT (device_id, employee_id, timestamp) DO NOTHING",
              [device.id, employeeNo, logTime, eventType, personType]
            );
            if (insRes.rowCount > 0) totalSaved++;

            // ── Late notification (only for morning check-in taps AND newly inserted tap AND WhatsApp service is active) ──
            if (insRes.rowCount > 0 && isWaServiceActive && featureSettings.wa_auto_terlambat !== false) {
              let lateLimit  = null;
              let roleTarget = null;
              let targetPhone = null;

              if (personType === 'siswa') { 
                lateLimit = config.siswa?.masuk_late; 
                roleTarget = 'parent';
                const stu = studentsRes.rows.find(r => String(r.id).toLowerCase() === empKey || (r.payload && String(r.payload.nis).toLowerCase() === empKey));
                const p = stu ? (typeof stu.payload === 'string' ? JSON.parse(stu.payload) : stu.payload) : null;
                targetPhone = p?.wa_ortu || p?.phone_ortu || p?.telepon_ortu || p?.phone || null;
              } else if (personType === 'guru') { 
                lateLimit = config.guru?.masuk_late; 
                roleTarget = 'kurikulum';
                const tea = teachersRes.rows.find(r => String(r.id).toLowerCase() === empKey || (r.payload && (String(r.payload.code).toLowerCase() === empKey || String(r.payload.nip).toLowerCase() === empKey)));
                const p = tea ? (typeof tea.payload === 'string' ? JSON.parse(tea.payload) : tea.payload) : null;
                targetPhone = p?.phone || null;
              } else if (personType === 'karyawan') { 
                lateLimit = config.karyawan?.masuk_late; 
                roleTarget = 'tu';
                const sta = staffsRes.rows.find(r => String(r.id).toLowerCase() === empKey || (r.payload && (String(r.payload.code).toLowerCase() === empKey || String(r.payload.nip).toLowerCase() === empKey)));
                const p = sta ? (typeof sta.payload === 'string' ? JSON.parse(sta.payload) : sta.payload) : null;
                targetPhone = p?.phone || null;
              }

              if (lateLimit && (log.minor === 38 || log.minor === 75 || log.minor === 104)) {
                const closeLimit = toMinutes(
                  (personType === 'siswa' ? config.siswa?.masuk_close : (personType === 'guru' ? config.guru?.masuk_close : config.karyawan?.masuk_close)) || "12:00"
                );
                if (logMin > toMinutes(lateLimit) && logMin <= closeLimit) {
                  const cleanPhone = targetPhone ? String(targetPhone).replace(/\D/g, '') : '';
                  const finalPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
                  if (finalPhone && finalPhone.length >= 10) {
                    const message = `Pemberitahuan: ${personType.toUpperCase()} ${userName} (ID ${employeeNo}) absen masuk pada ${logHhmm} (terlambat, batas: ${lateLimit}).`;
                    await dbPool.query(
                      "INSERT INTO whatsapp_logs (phone, recipient_name, message, trigger_type, status) VALUES ($1, $2, $3, $4, 'pending')",
                      [finalPhone, userName, message, `late_${personType}`]
                    );
                  }
                }
              }
            }
          }
        }
        // Update status kesehatan mesin ke bot tracker (Online)
        import('./telegram-bot.mjs').then(({ updateDeviceHealthStatus }) => {
          updateDeviceHealthStatus(device.id, device.ip_address, true, '', null, { loc: device.location, type: dtype }).catch(() => {});
        }).catch(() => {});
      } catch (e) {
        const isTimeout = e.name === 'AbortError' || e.code === 'ECONNREFUSED' || e.code === 'ECONNRESET';
        const errLabel = isTimeout ? 'Timeout/Offline' : e.message;
        console.warn(`[Hikvision] Device ${device.ip_address} (${device.location || 'Mesin Absensi'}): ${errLabel}`);
        failedDevices.push({ ip: device.ip_address, loc: device.location || 'Mesin Absensi', error: errLabel, isTimeout });
        // Update status kesehatan mesin ke bot tracker (Offline - melacak kapan mulai mati tanpa spam)
        import('./telegram-bot.mjs').then(({ updateDeviceHealthStatus }) => {
          updateDeviceHealthStatus(device.id, device.ip_address, false, errLabel, null, { loc: device.location, type: dtype }).catch(() => {});
        }).catch(() => {});
      }
    }

    // Auto-link newly pulled logs to students, classes, and teachers
    try {
      await autoLinkHikvisionStudents(dbPool);
      await autoLinkHikvisionTeachersAndStaffs(dbPool);
    } catch (linkErr) {
      console.warn("[Hikvision] autoLink warning:", linkErr.message);
    }
    if (totalSaved > 0) {
      global._matrixCache = {};
    }
  } catch (err) {
    console.error("Error in pullHikvisionLogs:", err);
  }
  return { logs_found: totalFound, logs_saved: totalSaved };
}


async function autoSyncGuruAttendanceToAppData() {
  if (!dbPool) return;
  try {
    const teachersRes = await dbPool.query('SELECT id, payload FROM mst_teachers');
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

    // A2 FIX: Batasi 3 hari terakhir agar tidak menarik seluruh histori (cegah duplikat & boros)
    const { rows: logs } = await dbPool.query(`
      SELECT l.employee_id,
             TO_CHAR(l.timestamp, 'YYYY-MM-DD HH24:MI:SS') as time_str,
             l.event_type, d.ip_address, d.location, d.device_type, l.person_type
      FROM hikvision_logs l
      LEFT JOIN hikvision_devices d ON l.device_id = d.id
      WHERE (l.person_type IN ('guru', 'karyawan', 'unknown') OR d.device_type IN ('guru', 'karyawan') OR l.person_type IS NULL)
        AND l.timestamp >= NOW() - INTERVAL '3 days'
      ORDER BY l.timestamp ASC
    `);
    if (logs.length === 0) return;

      const conf = await getHikvisionConfig();
      let added = 0;

      const getRoleTimeConfigLocal = (conf, role) => {
        const defaults = {
          siswa: { masuk_open: "05:00", masuk_late: "07:15", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "18:00" },
          guru: { masuk_open: "05:00", masuk_late: "07:00", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "18:00" },
          karyawan: { masuk_open: "05:00", masuk_late: "07:00", masuk_close: "11:00", pulang_open: "15:00", pulang_close: "18:00" }
        };
        const roleDefault = defaults[role] || defaults.siswa;
        const roleConf = conf[role] || {};
        const formatTime = (timeStr) => {
          if (!timeStr) return "";
          return timeStr.substring(0, 5); // "HH:MM"
        };
        return {
          masuk_open: formatTime(roleConf.masuk_open) || roleDefault.masuk_open,
          masuk_late: formatTime(roleConf.masuk_late) || roleDefault.masuk_late,
          masuk_close: formatTime(roleConf.masuk_close) || roleDefault.masuk_close,
          pulang_open: formatTime(roleConf.pulang_open) || roleDefault.pulang_open,
          pulang_close: formatTime(roleConf.pulang_close) || roleDefault.pulang_close,
        };
      };

      for (const log of logs) {
        const empId = String(log.employee_id || '').trim();
        const empKey = empId.toLowerCase();
        const teacherCode = nipToCode[empKey] || staffToCode[empKey] || null;
        if (!teacherCode) continue;

        const date = log.time_str.substring(0, 10);
        const time = log.time_str.substring(11, 16);
        
        let roleType = log.person_type || log.device_type || 'guru';
        if (nipToCode[empKey]) roleType = 'guru';
        else if (staffToCode[empKey]) roleType = 'karyawan';
        
        const roleConf = getRoleTimeConfigLocal(conf, roleType);

        let sessionName = '';
        let status = '';
        // BUG-07 FIX: Gunakan toMinutes() untuk perbandingan numerik yang aman,
        // bukan string comparison yang bisa gagal untuk kasus edge-case format waktu.
        const timeMin = toMinutes(time);
        const dayOfWeek = new Date(date + "T12:00:00Z").getUTCDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

        if (securityStaffCodes.has(String(teacherCode).trim().toLowerCase())) {
          sessionName = 'Masuk Shift';
          status = 'Hadir';
        } else if (isWeekend) {
          // Pada hari libur / weekend, kehadiran guru dan staf selalu diakui Hadir (tanpa penalti terlambat)
          sessionName = timeMin < toMinutes('12:00') ? 'Masuk Pagi' : 'Kegiatan / Hadir';
          status = 'Hadir';
        } else if (timeMin >= toMinutes(roleConf.masuk_open) && timeMin <= toMinutes(roleConf.masuk_close)) {
          sessionName = 'Masuk Pagi';
          status = timeMin > toMinutes(roleConf.masuk_late) ? 'Terlambat' : 'Hadir';
        } else if (timeMin >= toMinutes(roleConf.pulang_open) && timeMin <= toMinutes(roleConf.pulang_close)) {
          sessionName = 'Pulang Sore';
          status = 'Hadir';
        } else {
          continue;
        }

        const recordId = `hik-${teacherCode}-${date}-${sessionName}`;
        
        try {
          const res = await dbPool.query(
            "INSERT INTO guru_attendance_records (record_id, teacher_code, tanggal, waktu, session_name, status, mode, note) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (record_id) DO NOTHING",
            [recordId, teacherCode, date, time, sessionName, status, 'hikvision', `Dari mesin Hikvision: ${log.location || log.ip_address}`]
          );
          if (res.rowCount > 0) added++;
        } catch (e) {
          console.error("Gagal insert ke guru_attendance_records:", e.message);
        }
      }

      if (added > 0) {
        console.log(`[CRON] Berhasil otomatis sinkronisasi ${added} data absensi guru/karyawan dari mesin ke tabel relasional.`);
      }
  } catch (err) {
    console.error('Error in autoSyncGuruAttendanceToAppData:', err);
  }
}

async function autoSyncStudentAttendanceToAppData() {
  if (!dbPool) return;
  try {
    const studentsRes = await dbPool.query("SELECT payload FROM mst_students");
    const allNisList = studentsRes.rows.map(r => String(r.payload?.nis || "").trim().toLowerCase());
    const resolveNis = createNisResolver(allNisList);

    // Ambil log siswa 3 hari terakhir
    const { rows: logs } = await dbPool.query(`
      SELECT l.employee_id,
             TO_CHAR(l.timestamp, 'YYYY-MM-DD HH24:MI:SS') as time_str,
             d.location, d.ip_address, l.person_type
      FROM hikvision_logs l
      LEFT JOIN hikvision_devices d ON l.device_id = d.id
      WHERE (l.person_type IN ('siswa', 'unknown') OR l.person_type IS NULL)
        AND l.employee_id !~* '^[a-z]'
        AND l.event_type IN ('5-38', '5-75', '5-104')
        AND l.timestamp >= NOW() - INTERVAL '3 days'
      ORDER BY l.timestamp ASC
    `);

    if (logs.length === 0) return;

    // Load academic calendar & config for holiday and time limit checking
    let academicCalendar = [];
    try {
      const mainRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store' LIMIT 1");
      if (mainRes.rows.length > 0 && mainRes.rows[0].data) {
        const m = typeof mainRes.rows[0].data === 'string' ? JSON.parse(mainRes.rows[0].data) : mainRes.rows[0].data;
        academicCalendar = m?.academicCalendar || [];
      }
    } catch {}

    const conf = await getHikvisionConfig();
    const siswaMasukLate = (conf?.siswa?.masuk_late || conf?.masuk_late || "07:15");

    const isHolidayDate = (dateStr) => {
      const d = new Date(dateStr + 'T12:00:00Z');
      const day = d.getUTCDay();
      if (day === 0 || day === 6) return true; // Akhir pekan (Sabtu / Minggu)
      return academicCalendar.some(evt => {
        const s = evt.dateStart || evt.date;
        const e = evt.dateEnd || s;
        if (dateStr >= s && dateStr <= e) {
          return evt.isHoliday === true || evt.isHoliday === 'true' || String(evt.title || '').toLowerCase().includes('libur');
        }
        return false;
      });
    };

    // Ambil log pertama setiap siswa per hari
    const firstLogMap = new Map();
    for (const log of logs) {
      const empId = String(log.employee_id || '').trim();
      const actualNis = resolveNis(empId);
      if (!actualNis) continue;

      const date = log.time_str.substring(0, 10);
      const key = `${actualNis}_${date}`;
      if (!firstLogMap.has(key)) {
        firstLogMap.set(key, { ...log, actualNis, date });
      }
    }

    let added = 0;
    for (const [key, item] of firstLogMap.entries()) {
      const time = item.time_str.substring(11, 16); // "HH:MM"
      const isHoliday = isHolidayDate(item.date);
      // Proteksi: Jangan masukkan tap akhir pekan/libur ke kedisiplinan_absensi resmi sekolah
      if (isHoliday) continue;

      // Proteksi: Jika tap pertama baru terjadi siang/sore (>= 12:00), siswa tidak tap pagi
      // Jangan otomatis dibuat Hadir penuh di kedisiplinan_absensi
      if (toMinutes(time) >= toMinutes("12:00")) continue;
      
      let status = 'Hadir';
      let ket = `Mesin: ${item.location || item.ip_address || 'Hikvision'} (${time} WIB)`;
      if (toMinutes(time) > toMinutes(siswaMasukLate)) {
        status = 'Terlambat';
      } else {
        status = 'Hadir';
      }

      try {
        const res = await dbPool.query(`
          INSERT INTO kedisiplinan_absensi 
          (siswa_nis, tanggal, status, keterangan, pelapor_nama, approval_status)
          VALUES ($1, $2, $3, $4, 'Mesin Hikvision', 'otomatis')
          ON CONFLICT (siswa_nis, tanggal) DO UPDATE
          SET status = CASE 
                WHEN kedisiplinan_absensi.status IN ('Izin', 'Sakit', 'Dispensasi', 'Alpa') THEN kedisiplinan_absensi.status
                ELSE EXCLUDED.status
              END,
              keterangan = CASE
                WHEN kedisiplinan_absensi.status IN ('Izin', 'Sakit', 'Dispensasi', 'Alpa') THEN kedisiplinan_absensi.keterangan
                ELSE EXCLUDED.keterangan
              END
        `, [item.actualNis, item.date, status, ket]);
        if (res.rowCount > 0) added++;
      } catch (e) {
        // Abaikan duplicate / conflict error
      }
    }

    if (added > 0) {
      console.log(`[CRON] Berhasil otomatis sinkronisasi ${added} data absensi siswa dari mesin ke kedisiplinan_absensi.`);
    }
  } catch (err) {
    console.error('Error in autoSyncStudentAttendanceToAppData:', err);
  }
}

async function sendDailyClassSummary() {
  if (!dbPool) return;
  try {
    // A1 FIX: Selalu gunakan timezone WIB agar hari tidak maju/mundur 7 jam di server UTC
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }); // YYYY-MM-DD WIB

    const { rows: mstRows } = await dbPool.query("SELECT payload FROM mst_classes");
    const classes = mstRows.map(r => r.payload);

    // Fetch teachers once outside the loop to avoid N+1 queries
    const { rows: tRows } = await dbPool.query("SELECT payload FROM mst_teachers");
    const teachers = tRows.map(r => r.payload);

    // Ambil token Fonnte jika dikonfigurasi
    const keyRes = await dbPool.query(
      "SELECT api_key FROM api_keys WHERE service_name = 'whatsapp_fonnte' AND is_active = true LIMIT 1"
    ).catch(() => ({ rowCount: 0, rows: [] }));
    const fonnteToken = keyRes.rowCount > 0 ? keyRes.rows[0].api_key : null;

    for (const cls of classes) {
      if (!cls.id || !cls.walas_id) continue;

      const walas = teachers.find(t => t.id === cls.walas_id || t.code === cls.walas_id);
      if (!walas || !walas.phone) continue;

      const phoneRaw = String(walas.phone || "").replace(/\D/g, "");
      const phone = phoneRaw.startsWith("0") ? "62" + phoneRaw.slice(1) : phoneRaw;
      if (!phone) continue;

      // Get all students in this class
      const { rows: sRows } = await dbPool.query(
        "SELECT nis, name FROM hikvision_students WHERE class_name = $1",
        [cls.id]
      );
      if (sRows.length === 0) continue;

      const nisList = sRows.map(s => s.nis);

      // ── FIX BUG-03: Batch-query BOTH tables for all students at once ──
      // Gunakan nama kolom yang benar: siswa_nis (bukan user_id), filter biometrik siswa (38/75/104, tolak RFID 1)
      const [hikRes, manualRes] = await Promise.all([
        dbPool.query(
          "SELECT DISTINCT employee_id FROM hikvision_logs WHERE employee_id = ANY($1) AND (timestamp AT TIME ZONE 'Asia/Jakarta')::date = $2::date AND event_type ~ '^[0-9]+-(38|75|104)$'",
          [nisList, today]
        ),
        dbPool.query(
          "SELECT siswa_nis, status FROM kedisiplinan_absensi WHERE siswa_nis = ANY($1) AND tanggal = $2 AND approval_status = 'approved'",
          [nisList, today]
        )
      ]);

      const hadirSet    = new Set(hikRes.rows.map(r => String(r.employee_id)));
      const manualMap   = new Map(manualRes.rows.map(r => [String(r.siswa_nis), r.status]));

      let hadir = 0;
      const tidakHadirNames = [];

      for (const s of sRows) {
        const nisStr = String(s.nis);
        if (manualMap.has(nisStr)) {
          const manualStatus = String(manualMap.get(nisStr) || '');
          if (['hadir', 'terlambat'].includes(manualStatus.toLowerCase())) {
            hadir++;
          } else {
            tidakHadirNames.push(`${s.name} (${manualStatus})`);
          }
        } else if (hadirSet.has(nisStr)) {
          hadir++;
        } else {
          tidakHadirNames.push(`${s.name} (Alpa)`);
        }
      }

      const tidakHadirCount = sRows.length - hadir;
      const message = `Halo Bapak/Ibu Wali Kelas ${cls.id},\nBerikut rekap absensi kelas hari ini (${today}):\n- Total Siswa: ${sRows.length}\n- Hadir: ${hadir}\n- Tidak Hadir: ${tidakHadirCount}\n\nDaftar Tidak Hadir:\n${tidakHadirNames.join('\n')}`;

      let waStatus = "pending";
      let responseData = null;
      if (fonnteToken) {
        try {
          const fonnteRes = await fetch("https://api.fonnte.com/send", {
            method: "POST",
            headers: { "Authorization": fonnteToken, "Content-Type": "application/json" },
            body: JSON.stringify({ target: phone, message, countryCode: "62" })
          });
          const resJson = await fonnteRes.json().catch(() => ({}));
          waStatus = (fonnteRes.ok && resJson.status !== false) ? "sent" : "failed";
          responseData = JSON.stringify(resJson);
        } catch (err) {
          waStatus = "failed";
          responseData = JSON.stringify({ error: err.message });
        }
      }

      await dbPool.query(
        "INSERT INTO whatsapp_logs (phone, recipient_name, message, status, trigger_type, response_data) VALUES ($1, $2, $3, $4, $5, $6)",
        [phone, walas.name || `Walas ${cls.id}`, message, waStatus, 'daily_recap_walas', responseData]
      );
    }
  } catch (e) {
    console.error("Error in sendDailyClassSummary:", e);
  }
}

const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || null;
const MAX_JSON_BODY_BYTES = 8_000_000;
const getDatabaseErrorMessage = (err) => {
  if (err?.code === "28P01") {
    return "Akses PostgreSQL ditolak. Periksa PG_USER dan PG_PASSWORD di file .env.";
  }
  if (err?.code === "ECONNREFUSED") {
    return "PostgreSQL belum aktif. Jalankan PostgreSQL, lalu restart auth server.";
  }
  if (err?.code === "3D000") {
    return "Database PostgreSQL tidak ditemukan dan gagal dibuat. Periksa izin user PostgreSQL di file .env.";
  }
  if (err?.code === "DB_PAYLOAD_INVALID") {
    return "Data utama di PostgreSQL rusak atau bukan JSON valid.";
  }
  return err?.message || "Database PostgreSQL gagal tersambung.";
};
const createDatabaseUnavailableError = () => {
  const error = new Error(dbStatus.message);
  error.code = dbStatus.code;
  error.statusCode = 503;
  return error;
};
const initDb = async () => {
  try {
    const adminPool = new pg.Pool({
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password,
      database: "postgres",
    });
    
    // S1: Validasi nama DB — hanya izinkan karakter alfanumerik + underscore (cegah SQL injection)
    if (!/^[a-zA-Z0-9_]+$/.test(DB_CONFIG.database)) {
      throw new Error(`Nama database tidak valid: "${DB_CONFIG.database}". Hanya huruf, angka, dan underscore diperbolehkan.`);
    }
    const dbCheck = await adminPool.query("SELECT 1 FROM pg_database WHERE datname = $1", [DB_CONFIG.database]);
    if (dbCheck.rowCount === 0) {
      // quote_ident sudah divalidasi di atas, aman untuk interpolasi
      await adminPool.query(`CREATE DATABASE "${DB_CONFIG.database}"`);
    }
    await adminPool.end();
    
    dbPool = new pg.Pool(DB_CONFIG);
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS app_data (
        id SERIAL PRIMARY KEY,
        store_key VARCHAR(50) UNIQUE,
        data TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await seedKbmScheduleVersion(dbPool);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS mst_majors (
        id VARCHAR(255) PRIMARY KEY,
        payload JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mst_classes (
        id VARCHAR(255) PRIMARY KEY,
        payload JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mst_rooms (
        id VARCHAR(255) PRIMARY KEY,
        payload JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mst_teachers (
        id VARCHAR(255) PRIMARY KEY,
        payload JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mst_subjects (
        id VARCHAR(255) PRIMARY KEY,
        payload JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mst_students (
        id VARCHAR(255) PRIMARY KEY,
        payload JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mst_staffs (
        id VARCHAR(255) PRIMARY KEY,
        payload JSONB NOT NULL
      );
    `);
    
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        name VARCHAR(255),
        role VARCHAR(50) NOT NULL DEFAULT 'siswa',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS attendances (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        latitude DECIMAL(10, 8),
        longitude DECIMAL(11, 8),
        status VARCHAR(50), student_nis VARCHAR(50), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS hikvision_devices (
        id SERIAL PRIMARY KEY,
        ip_address VARCHAR(100) NOT NULL,
        location VARCHAR(255),
        username VARCHAR(100) NOT NULL,
        encrypted_password TEXT NOT NULL,
        iv_vector VARCHAR(50) NOT NULL,
        class_id INT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS hikvision_groups (
        id SERIAL PRIMARY KEY,
        device_id INT NOT NULL REFERENCES hikvision_devices(id) ON DELETE CASCADE,
        group_id VARCHAR(50) NOT NULL,
        group_name VARCHAR(100) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(device_id, group_id)
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS hikvision_students (
        id SERIAL PRIMARY KEY,
        nis VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        device_group_id INT REFERENCES hikvision_groups(id) ON DELETE SET NULL,
        class_name VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Ensure class_name exists in devices as well if we want to map whole device to class
    await dbPool.query(`ALTER TABLE hikvision_devices ADD COLUMN IF NOT EXISTS class_name VARCHAR(100)`);
    await dbPool.query(`ALTER TABLE hikvision_students ADD COLUMN IF NOT EXISTS class_name VARCHAR(100)`);
    await dbPool.query(`ALTER TABLE hikvision_students ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS hikvision_teachers (
        id SERIAL PRIMARY KEY,
        teacher_code VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        device_group_id INT REFERENCES hikvision_groups(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS hikvision_staffs (
        id SERIAL PRIMARY KEY,
        staff_code VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        device_group_id INT REFERENCES hikvision_groups(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS attendance_manual (
        id SERIAL PRIMARY KEY,
        user_type VARCHAR(50) NOT NULL,
        user_id VARCHAR(50) NOT NULL,
        date DATE NOT NULL,
        status VARCHAR(50) NOT NULL,
        reason TEXT,
        created_by VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    // Tipe mesin: siswa, guru, karyawan
    await dbPool.query(`ALTER TABLE hikvision_devices ADD COLUMN IF NOT EXISTS device_type VARCHAR(50) DEFAULT 'siswa'`);
    await dbPool.query(`ALTER TABLE hikvision_devices ADD COLUMN IF NOT EXISTS relay_only BOOLEAN NOT NULL DEFAULT false`);

    // CREATE TABLE dulu sebelum ALTER
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS hikvision_logs (
        id SERIAL PRIMARY KEY,
        device_id INT NOT NULL REFERENCES hikvision_devices(id) ON DELETE CASCADE,
        employee_id VARCHAR(50) NOT NULL,
        timestamp TIMESTAMP NOT NULL,
        event_type VARCHAR(50) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(device_id, employee_id, timestamp)
      )
    `);

    // Tambahkan indeks untuk optimasi performa dashboard
    await dbPool.query(`CREATE INDEX IF NOT EXISTS idx_hikvision_logs_dash ON hikvision_logs (device_id, employee_id, (timestamp::date))`);

    // Kolom person_type di log untuk membedakan siswa/guru/karyawan
    await dbPool.query(`ALTER TABLE hikvision_logs ADD COLUMN IF NOT EXISTS person_type VARCHAR(50) DEFAULT 'siswa'`);

    // Auto-seed default Hikvision devices if table is empty in post-production
    // SEC-04 FIX: Hardcoded encrypted passwords telah DIHAPUS dari source code untuk keamanan.
    // Perangkat Hikvision harus didaftarkan secara manual melalui menu Pengaturan > Mesin Absensi
    // di Admin Panel setelah server pertama kali dijalankan.
    try {
      const devCountRes = await dbPool.query("SELECT COUNT(*) as count FROM hikvision_devices");
      if (parseInt(devCountRes.rows[0]?.count || 0) === 0) {
        console.info('[InitDB] Tabel hikvision_devices kosong. Silakan tambahkan mesin absensi melalui Admin Panel > Pengaturan > Mesin Absensi.');
      }
    } catch (devSeedErr) {
      console.warn("[InitDB] Gagal cek devices:", devSeedErr.message);
    }


    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_locations (
        id SERIAL PRIMARY KEY,
        nama_perusahaan VARCHAR(255) NOT NULL,
        bidang VARCHAR(100),
        alamat TEXT,
        kota VARCHAR(100),
        telepon VARCHAR(30),
        website VARCHAR(255),
        kuota INT DEFAULT 0,
        status VARCHAR(20) DEFAULT 'pending', student_nis VARCHAR(50), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add extra columns if they don't exist (untuk koordinat, jurusan, kompetensi, dan verified)
    await dbPool.query(`
      ALTER TABLE pkl_locations 
      ADD COLUMN IF NOT EXISTS lat NUMERIC(10, 8),
      ADD COLUMN IF NOT EXISTS lng NUMERIC(11, 8),
      ADD COLUMN IF NOT EXISTS jurusan VARCHAR(100),
      ADD COLUMN IF NOT EXISTS kompetensi JSONB DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS submitted_by VARCHAR(20) DEFAULT 'admin';
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_logbooks (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        tanggal DATE,
        kegiatan TEXT,
        catatan TEXT,
        status VARCHAR(20) DEFAULT 'pending', student_nis VARCHAR(50), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      ALTER TABLE pkl_logbooks 
      ADD COLUMN IF NOT EXISTS solusi TEXT,
      ADD COLUMN IF NOT EXISTS jam_masuk VARCHAR(10) DEFAULT '08:00',
      ADD COLUMN IF NOT EXISTS jam_keluar VARCHAR(10) DEFAULT '17:00',
      ADD COLUMN IF NOT EXISTS catatan_guru TEXT
    `);
    await dbPool.query(`
      ALTER TABLE pkl_logbooks
      ALTER COLUMN jam_masuk DROP DEFAULT,
      ALTER COLUMN jam_keluar DROP DEFAULT
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_submissions (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        location_id INT REFERENCES pkl_locations(id) ON DELETE SET NULL,
        status VARCHAR(20) DEFAULT 'pending',
        catatan TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_students (
        nis VARCHAR(50) PRIMARY KEY,
        location_id INT REFERENCES pkl_locations(id) ON DELETE SET NULL,
        teacher_code VARCHAR(100),
        status VARCHAR(50) DEFAULT 'aktif',
        start_date DATE,
        end_date DATE,
        location_update_count INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`ALTER TABLE pkl_students ADD COLUMN IF NOT EXISTS location_update_count INT DEFAULT 0`);
    await dbPool.query(`ALTER TABLE pkl_students ADD COLUMN IF NOT EXISTS start_date DATE`);
    await dbPool.query(`ALTER TABLE pkl_students ADD COLUMN IF NOT EXISTS end_date DATE`);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_surat_pengantar (
        id SERIAL PRIMARY KEY,
        location_id INT REFERENCES pkl_locations(id) ON DELETE SET NULL,
        pt_name_temp VARCHAR(255),
        nomor_surat VARCHAR(100),
        status VARCHAR(20) DEFAULT 'pending',
        created_by_nis VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_surat_pengantar_students (
        id SERIAL PRIMARY KEY,
        surat_id INT NOT NULL REFERENCES pkl_surat_pengantar(id) ON DELETE CASCADE,
        nis VARCHAR(50) NOT NULL,
        nama VARCHAR(255) NOT NULL,
        kelas VARCHAR(50),
        nisn VARCHAR(50)
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_mutasi (
        id SERIAL PRIMARY KEY,
        nis VARCHAR(50) NOT NULL,
        old_location_id INT REFERENCES pkl_locations(id) ON DELETE SET NULL,
        new_location_id INT REFERENCES pkl_locations(id) ON DELETE SET NULL,
        new_pt_name_temp VARCHAR(255),
        alasan TEXT,
        acc_walas VARCHAR(20) DEFAULT 'pending',
        acc_pembimbing VARCHAR(20) DEFAULT 'pending',
        acc_kaprog VARCHAR(20) DEFAULT 'pending',
        acc_hubin VARCHAR(20) DEFAULT 'pending',
        final_status VARCHAR(20) DEFAULT 'pending', student_nis VARCHAR(50), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS pkl_kunjungan_guru (
        id SERIAL PRIMARY KEY,
        teacher_code VARCHAR(100) NOT NULL,
        location_id INT,
        nama_perusahaan VARCHAR(255),
        lat DOUBLE PRECISION,
        lng DOUBLE PRECISION,
        distance_meters DOUBLE PRECISION,
        is_valid_radius BOOLEAN DEFAULT false,
        photo TEXT,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS kedisiplinan_master_poin (
        id SERIAL PRIMARY KEY,
        nama_tindakan VARCHAR(255) NOT NULL,
        jenis VARCHAR(50) NOT NULL,
        nilai_poin INT NOT NULL,
        is_deleted BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    try {
      await dbPool.query("ALTER TABLE kedisiplinan_master_poin ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false");
    } catch (e) {
      console.warn("Alter table for kedisiplinan_master_poin failed:", e.message);
    }

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS kedisiplinan_jadwal_mingguan (
        id SERIAL PRIMARY KEY,
        hari VARCHAR(20) NOT NULL,
        kampus VARCHAR(50) NOT NULL,
        guru_ids JSONB DEFAULT '[]'::jsonb,
        pj_code VARCHAR(50) DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(hari, kampus)
      )
    `);

    try {
      await dbPool.query("ALTER TABLE kedisiplinan_jadwal_mingguan ADD COLUMN IF NOT EXISTS pj_code VARCHAR(50) DEFAULT NULL");
    } catch (e) {
      console.warn("Alter table for pj_code failed:", e.message);
    }

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS kedisiplinan_riwayat_poin (
        id SERIAL PRIMARY KEY,
        siswa_nis VARCHAR(50) NOT NULL,
        tindakan_id INT REFERENCES kedisiplinan_master_poin(id) ON DELETE SET NULL,
        tindakan_nama VARCHAR(255),
        poin INT,
        jenis VARCHAR(50),
        pelapor_id VARCHAR(50),
        pelapor_nama VARCHAR(100),
        catatan TEXT,
        tanggal_kejadian TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS kedisiplinan_buku_konseling (
        id SERIAL PRIMARY KEY,
        siswa_nis VARCHAR(50) NOT NULL,
        guru_bk_id VARCHAR(50),
        guru_bk_nama VARCHAR(100),
        jenis_kasus VARCHAR(50),
        tindak_lanjut TEXT,
        catatan_konseling TEXT,
        status VARCHAR(50) DEFAULT 'Selesai',
        tanggal_konseling TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS kedisiplinan_absensi (
        id SERIAL PRIMARY KEY,
        siswa_nis VARCHAR(50) NOT NULL,
        tanggal DATE NOT NULL,
        status VARCHAR(50) NOT NULL,
        keterangan TEXT,
        pelapor_id VARCHAR(50),
        pelapor_nama VARCHAR(100),
        gdrive_url TEXT,
        approval_status VARCHAR(20) DEFAULT 'approved',
        approved_by_id VARCHAR(50),
        approved_by_name VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // === TABEL BARU: FITUR TAMBAHAN ===

    // Riwayat Prestasi Siswa
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS kesiswaan_prestasi (
        id SERIAL PRIMARY KEY,
        siswa_nis VARCHAR(50) NOT NULL,
        nama_prestasi VARCHAR(255) NOT NULL,
        peringkat VARCHAR(100),
        tingkat VARCHAR(100),
        penyelenggara VARCHAR(255),
        tanggal_prestasi DATE DEFAULT CURRENT_DATE,
        keterangan TEXT,
        created_by VARCHAR(50),
        created_by_name VARCHAR(100),
        updated_by VARCHAR(50),
        updated_by_name VARCHAR(100),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbPool.query(`
      ALTER TABLE kesiswaan_prestasi 
      ADD COLUMN IF NOT EXISTS created_by VARCHAR(50),
      ADD COLUMN IF NOT EXISTS created_by_name VARCHAR(100),
      ADD COLUMN IF NOT EXISTS updated_by VARCHAR(50),
      ADD COLUMN IF NOT EXISTS updated_by_name VARCHAR(100),
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    `);
    await dbPool.query(`UPDATE kesiswaan_prestasi SET created_by_name = 'Admin Kesiswaan' WHERE created_by_name IS NULL`);

    // Profil Sekolah
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS school_profile (
        id SERIAL PRIMARY KEY,
        key VARCHAR(100) UNIQUE NOT NULL,
        value TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Tahun Ajaran
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS academic_years (
        id SERIAL PRIMARY KEY,
        nama VARCHAR(100) NOT NULL,
        semester VARCHAR(20) NOT NULL DEFAULT 'Ganjil',
        tanggal_mulai DATE,
        tanggal_selesai DATE,
        is_active BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // API Keys / Integrasi
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS api_keys (
        id SERIAL PRIMARY KEY,
        service_name VARCHAR(100) UNIQUE NOT NULL,
        service_label VARCHAR(100),
        api_key TEXT,
        extra_config JSONB DEFAULT '{}'::jsonb,
        is_active BOOLEAN DEFAULT false,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Audit Log (Activity Trail)
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(100),
        user_name VARCHAR(255),
        user_role VARCHAR(50),
        action VARCHAR(100) NOT NULL,
        target_type VARCHAR(100),
        target_id VARCHAR(100),
        detail TEXT,
        ip_address VARCHAR(100),
        user_agent TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    // Add user_agent column to existing audit_logs tables (migration)
    try { await dbPool.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS user_agent TEXT`); } catch {}
    try { await dbPool.query(`ALTER TABLE audit_logs ALTER COLUMN ip_address TYPE VARCHAR(100)`); } catch {}

    // Kartu Pelajar (Student ID Card Templates)
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS student_card_templates (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        config JSONB DEFAULT '{}'::jsonb,
        is_default BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // WhatsApp Log
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS whatsapp_logs (
        id SERIAL PRIMARY KEY,
        phone VARCHAR(30) NOT NULL,
        recipient_name VARCHAR(255),
        message TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        trigger_type VARCHAR(50),
        response_data JSONB,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // E-Surat Templates
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS esurat_templates (
        id SERIAL PRIMARY KEY,
        jenis VARCHAR(50) NOT NULL,
        nama VARCHAR(100) NOT NULL,
        isi_template TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS esurat_number_counters (
        year INTEGER PRIMARY KEY,
        last_number INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS esurat_number_reservations (
        id BIGSERIAL PRIMARY KEY,
        year INTEGER NOT NULL,
        sequence_number INTEGER NOT NULL,
        month INTEGER NOT NULL,
        full_number VARCHAR(100) NOT NULL UNIQUE,
        reserved_by VARCHAR(255),
        reserved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (year, sequence_number)
      )
    `);

    // Kenaikan Kelas Arsip
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS kenaikan_kelas_log (
        id SERIAL PRIMARY KEY,
        tahun_ajaran VARCHAR(50) NOT NULL,
        tanggal_proses TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        jumlah_naik INT DEFAULT 0,
        jumlah_lulus INT DEFAULT 0,
        detail JSONB DEFAULT '[]'::jsonb,
        processed_by VARCHAR(100)
      )
    `);

    // student_card_requests
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS student_card_requests (
        id SERIAL PRIMARY KEY,
        nis VARCHAR(20) NOT NULL,
        nama VARCHAR(100) NOT NULL,
        kelas VARCHAR(50) NOT NULL,
        alasan TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        requested_by VARCHAR(50) DEFAULT 'admin',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        processed_at TIMESTAMP,
        request_type VARCHAR(50) DEFAULT 'cetak_kartu',
        proposed_data JSONB DEFAULT '{}'::jsonb,
        admin_note TEXT
      );
      ALTER TABLE student_card_requests ADD COLUMN IF NOT EXISTS request_type VARCHAR(50) DEFAULT 'cetak_kartu';
      ALTER TABLE student_card_requests ADD COLUMN IF NOT EXISTS proposed_data JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE student_card_requests ADD COLUMN IF NOT EXISTS admin_note TEXT;
    `);

    // siswa_keluar
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS siswa_keluar (
        id SERIAL PRIMARY KEY,
        nis VARCHAR(20) UNIQUE NOT NULL,
        nama VARCHAR(100) NOT NULL,
        kelas_terakhir VARCHAR(50) NOT NULL,
        tanggal_keluar DATE NOT NULL,
        alasan VARCHAR(100) NOT NULL,
        keterangan TEXT,
        student_payload JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP DEFAULT NULL
      )
    `);
    await dbPool.query(`
      ALTER TABLE siswa_keluar ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP DEFAULT NULL;
    `);

    // modul_ajar_guru
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS modul_ajar_guru (
        id SERIAL PRIMARY KEY,
        teacher_code VARCHAR(20) NOT NULL,
        teacher_name VARCHAR(100) NOT NULL,
        nama_dokumen VARCHAR(200) NOT NULL,
        file_url TEXT NOT NULL,
        tahun_ajaran VARCHAR(50) NOT NULL,
        uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add mapel, kelas, semester, kategori columns if not exist
    try {
      await dbPool.query("ALTER TABLE modul_ajar_guru ADD COLUMN IF NOT EXISTS mapel VARCHAR(100)");
      await dbPool.query("ALTER TABLE modul_ajar_guru ADD COLUMN IF NOT EXISTS kelas VARCHAR(50)");
      await dbPool.query("ALTER TABLE modul_ajar_guru ADD COLUMN IF NOT EXISTS semester VARCHAR(50)");
      await dbPool.query("ALTER TABLE modul_ajar_guru ADD COLUMN IF NOT EXISTS deskripsi TEXT");
      await dbPool.query("ALTER TABLE modul_ajar_guru ADD COLUMN IF NOT EXISTS kategori VARCHAR(100) DEFAULT 'Modul Ajar'");
      await dbPool.query("UPDATE modul_ajar_guru SET kategori = 'Modul Ajar' WHERE kategori IS NULL");
    } catch (e) {
      console.warn("Failed to alter modul_ajar_guru table columns:", e.message);
    }

    // Jurnal Harian Guru (KBM)
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS jurnal_harian_guru (
        id SERIAL PRIMARY KEY,
        teacher_code VARCHAR(50) NOT NULL,
        teacher_name VARCHAR(100),
        tanggal DATE NOT NULL,
        kelas VARCHAR(50),
        mapel VARCHAR(100),
        jam_ke INT DEFAULT 1,
        slot_label VARCHAR(50),
        materi_pokok TEXT,
        kegiatan_pembelajaran TEXT,
        metode_pembelajaran VARCHAR(100) DEFAULT 'Ceramah & Diskusi',
        catatan TEXT,
        jumlah_hadir INT DEFAULT 0,
        submitted_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Migration: Pastikan kolom rincian_absensi ada (dijalankan sekali saat startup, bukan per-request)
    try {
      await dbPool.query("ALTER TABLE jurnal_harian_guru ADD COLUMN IF NOT EXISTS rincian_absensi JSONB DEFAULT '[]'::jsonb");
    } catch (_) {}

    // Tabel Audit Log Aktivitas Pengguna
    // BUG-13 FIX: Hapus CREATE TABLE audit_logs yang duplikat (sudah ada di atas baris ~1140)
    // Hanya jalankan ALTER TABLE untuk memastikan kolom terbaru ada.
    try {
      await dbPool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_user_date ON audit_logs (user_id, created_at DESC)`);
      await dbPool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action, created_at DESC)`);
    } catch (_) {}

    // Catatan Wali Kelas
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS catatan_walikelas (
        id SERIAL PRIMARY KEY,
        teacher_code VARCHAR(50) NOT NULL,
        teacher_name VARCHAR(100),
        kelas VARCHAR(50),
        siswa_nis VARCHAR(50) NOT NULL,
        siswa_name VARCHAR(150),
        tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
        jenis_catatan VARCHAR(50) DEFAULT 'umum',
        isi_catatan TEXT NOT NULL,
        tindak_lanjut TEXT,
        poin_pelanggaran_id INT REFERENCES kedisiplinan_riwayat_poin(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Data Absensi Guru/Karyawan (Migrasi dari main_store)
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS guru_attendance_records (
        record_id VARCHAR(100) PRIMARY KEY,
        teacher_code VARCHAR(50) NOT NULL,
        tanggal DATE NOT NULL,
        waktu TIME NOT NULL,
        session_name VARCHAR(50) NOT NULL,
        status VARCHAR(20) NOT NULL,
        mode VARCHAR(20) DEFAULT 'hikvision',
        note TEXT,
        approval_status VARCHAR(20) DEFAULT 'approved',
        approved_by_id VARCHAR(50),
        approved_by_name VARCHAR(100),
        gdrive_url TEXT,
        person_type VARCHAR(20) DEFAULT 'guru',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    try {
      await dbPool.query(`
        ALTER TABLE guru_attendance_records 
        ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'approved',
        ADD COLUMN IF NOT EXISTS approved_by_id VARCHAR(50),
        ADD COLUMN IF NOT EXISTS approved_by_name VARCHAR(100),
        ADD COLUMN IF NOT EXISTS gdrive_url TEXT,
        ADD COLUMN IF NOT EXISTS person_type VARCHAR(20) DEFAULT 'guru'
      `);
    } catch(e) {}

    // Auto-align sequences to prevent duplicate key violations (hikvision_logs_pkey, etc.)
    try {
      const seqRows = await dbPool.query(`
        SELECT t.table_name, c.column_name
        FROM information_schema.tables t
        JOIN information_schema.columns c ON t.table_name = c.table_name
        WHERE t.table_schema = 'public' 
          AND c.column_default LIKE 'nextval%'
      `);
      for (const row of seqRows.rows) {
        const tableName = row.table_name;
        const columnName = row.column_name;
        const seqRes = await dbPool.query(
          "SELECT pg_get_serial_sequence($1, $2) AS seq",
          [tableName, columnName]
        );
        const seqName = seqRes.rows[0]?.seq;
        if (seqName) {
          const quotedTableRes = await dbPool.query("SELECT quote_ident($1) AS q", [tableName]);
          const quotedColRes = await dbPool.query("SELECT quote_ident($1) AS q", [columnName]);
          const qTable = quotedTableRes.rows[0].q;
          const qCol = quotedColRes.rows[0].q;

          await dbPool.query(
            `SELECT setval($1, COALESCE((SELECT MAX(${qCol}) FROM ${qTable}), 1), true)`,
            [seqName]
          );
        }
      }
      console.log("PostgreSQL Database sequences aligned successfully.");
    } catch (seqErr) {
      console.warn("Gagal menyelaraskan sequences:", seqErr.message);
    }

    try {
      const cleanRes = await dbPool.query(`
        DELETE FROM mst_majors
        WHERE id NOT IN (
          SELECT MIN(id)
          FROM mst_majors
          GROUP BY LOWER(TRIM(
            CASE 
              WHEN jsonb_typeof(payload) = 'object' THEN payload->>'name'
              ELSE payload#>>'{}'
            END
          ))
        )
      `);
      if (cleanRes.rowCount > 0) {
        console.log(`Cleaned up ${cleanRes.rowCount} duplicate majors from database.`);
      }
    } catch (cleanErr) {
      console.warn("Failed to clean duplicate majors:", cleanErr.message);
    }

    try {
      await dbPool.query(`
        CREATE INDEX IF NOT EXISTS idx_hikvision_logs_timestamp ON hikvision_logs (timestamp ASC);
        CREATE INDEX IF NOT EXISTS idx_hikvision_logs_emp_id ON hikvision_logs (employee_id);
        CREATE INDEX IF NOT EXISTS idx_hikvision_logs_emp_time ON hikvision_logs (employee_id, timestamp);
        CREATE INDEX IF NOT EXISTS idx_hikvision_logs_device_time ON hikvision_logs (device_id, timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_kedisiplinan_absensi_tanggal ON kedisiplinan_absensi (tanggal);
        CREATE INDEX IF NOT EXISTS idx_kedisiplinan_absensi_nis_tanggal ON kedisiplinan_absensi (siswa_nis, tanggal);
        CREATE INDEX IF NOT EXISTS idx_kedisiplinan_absensi_status ON kedisiplinan_absensi (tanggal, approval_status);
        CREATE INDEX IF NOT EXISTS idx_guru_attendance_teacher_date ON guru_attendance_records (teacher_code, tanggal DESC);
        CREATE INDEX IF NOT EXISTS idx_guru_attendance_tanggal ON guru_attendance_records (tanggal DESC);
        CREATE INDEX IF NOT EXISTS idx_jurnal_guru_code_date ON jurnal_harian_guru (teacher_code, tanggal DESC);
        CREATE INDEX IF NOT EXISTS idx_catatan_wk_teacher_date ON catatan_walikelas (teacher_code, tanggal DESC);
        CREATE INDEX IF NOT EXISTS idx_catatan_wk_siswa ON catatan_walikelas (siswa_nis);
        CREATE INDEX IF NOT EXISTS idx_catatan_wk_kelas ON catatan_walikelas (kelas);
        CREATE INDEX IF NOT EXISTS idx_pkl_logbooks_student_date ON pkl_logbooks (student_nis, tanggal DESC);
        CREATE INDEX IF NOT EXISTS idx_pkl_logbooks_status ON pkl_logbooks (status);
        CREATE INDEX IF NOT EXISTS idx_pkl_students_loc ON pkl_students (location_id);
        CREATE INDEX IF NOT EXISTS idx_pkl_students_teacher ON pkl_students (teacher_code);
        CREATE INDEX IF NOT EXISTS idx_pkl_kunjungan_teacher ON pkl_kunjungan_guru (teacher_code, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_hik_monthly_recap ON hikvision_logs (employee_id, timestamp, device_id);
        CREATE INDEX IF NOT EXISTS idx_app_sessions_user_token ON app_sessions (username, token);
        CREATE INDEX IF NOT EXISTS idx_app_sessions_user_id ON app_sessions (user_id);
      `);
      console.log("Database indexes verified/created.");
    } catch (idxErr) {
      console.warn("Failed to create database indexes:", idxErr.message);
    }

    // Auto-migrate unique constraint for kedisiplinan_absensi
    try {
      // 1. Bersihkan duplikat dulu sebelum pasang constraint
      await dbPool.query(`
        DELETE FROM kedisiplinan_absensi 
        WHERE id NOT IN (
          SELECT MAX(id) FROM kedisiplinan_absensi GROUP BY siswa_nis, tanggal
        );
      `);
      // 2. Tambahkan constraint (jika belum ada)
      await dbPool.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'unique_siswa_tanggal'
          ) THEN
            ALTER TABLE kedisiplinan_absensi ADD CONSTRAINT unique_siswa_tanggal UNIQUE (siswa_nis, tanggal);
          END IF;
        END $$;
      `);
      console.log("Database unique constraints verified/created.");
    } catch (uniqueErr) {
      console.warn("Failed to create unique constraints:", uniqueErr.message);
    }

    // MINOR-A FIX: Buat tabel 2FA saat startup agar GET /api/auth/2fa/status
    // tidak perlu menjalankan DDL di setiap request (overhead DDL per-request).
    try {
      await dbPool.query(`
        CREATE TABLE IF NOT EXISTS user_two_factor_auth (
          user_id VARCHAR(100) PRIMARY KEY,
          is_enabled BOOLEAN DEFAULT FALSE,
          method VARCHAR(20) DEFAULT 'whatsapp',
          phone_number VARCHAR(30),
          secret_key TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
    } catch (e2fa) {
      console.warn('[InitDB] Failed to create user_two_factor_auth table:', e2fa.message);
    }

    dbStatus = { ok: true, code: "DB_CONNECTED", message: "Database PostgreSQL tersambung." };
    console.log("PostgreSQL Database Initialized & Connected");
    autoLinkHikvisionStudents(dbPool).catch(() => {});
    autoLinkHikvisionTeachersAndStaffs(dbPool).catch(() => {});
    // SEC-09: Inisialisasi tabel rate limit dan inject DB pool ke rate limiter
    await ensureRateLimitTable(dbPool).catch(e => console.warn('[RateLimit] Init table error:', e.message));
    setRateLimiterDbPool(dbPool);
  } catch (err) {
    dbStatus = {
      ok: false,
      code: err?.code || "DB_CONNECT_ERROR",
      message: getDatabaseErrorMessage(err),
    };
    console.error(dbStatus.message, err);
  }
};
await initDb();

const FRONTEND_PORT = Number.parseInt(process.env.VITE_PORT || "6677", 10);
const AUTH_BIND_HOST = process.env.AUTH_BIND_HOST || "0.0.0.0";
const ALLOWED_ORIGINS = buildAllowedOrigins({ env: process.env, frontendPort: FRONTEND_PORT });
// BUG-03 FIX: Session disimpan di PostgreSQL, bukan file plaintext.
// In-memory Map digunakan sebagai cache cepat (L1), DB sebagai sumber kebenaran (L2).
let sessions = new Map();


// Pastikan tabel app_sessions ada (dipanggil setelah initDb)
async function ensureSessionTable() {
  if (!dbPool) return;
  try {
    await dbPool.query(`
      CREATE TABLE IF NOT EXISTS app_sessions (
        token VARCHAR(64) PRIMARY KEY,
        role VARCHAR(50) NOT NULL,
        user_id VARCHAR(100),
        username VARCHAR(100),
        name VARCHAR(255),
        extra_data JSONB DEFAULT '{}',
        created_at BIGINT NOT NULL,
        expires_at BIGINT NOT NULL
      )
    `);
    // SEC-05 FIX: Perpanjang kolom token agar cukup menampung randomBytes(32).toString('hex') (64 karakter)
    // Kolom sebelumnya VARCHAR(36) hanya cukup untuk UUID (36 karakter)
    await dbPool.query(`ALTER TABLE app_sessions ALTER COLUMN token TYPE VARCHAR(64)`);
    await dbPool.query(`CREATE INDEX IF NOT EXISTS idx_app_sessions_expires ON app_sessions (expires_at)`);
    console.info("[Sessions] Tabel app_sessions siap.");
  } catch (e) {
    console.warn("[Sessions] Gagal membuat tabel app_sessions:", e.message);
  }
}

// Simpan session ke DB
async function saveSessionToDb(token, sessionData) {
  if (!dbPool) return;
  try {
    const { role, createdAt, id, username, name, ...extra } = sessionData;
    const expiresAt = (createdAt || Date.now()) + SESSION_EXPIRY_MS;
    await dbPool.query(
      `INSERT INTO app_sessions (token, role, user_id, username, name, extra_data, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (token) DO UPDATE SET role=$2, user_id=$3, username=$4, name=$5, extra_data=$6, expires_at=$8`,
      [token, role || 'unknown', id || username || null, username || null, name || null, JSON.stringify(extra), createdAt || Date.now(), expiresAt]
    );
  } catch (e) {
    console.warn("[Sessions] Gagal menyimpan session ke DB:", e.message);
  }
}

// Hapus session dari DB
async function deleteSessionFromDb(token) {
  if (!dbPool) return;
  try {
    await dbPool.query("DELETE FROM app_sessions WHERE token = $1", [token]);
  } catch (e) {
    console.warn("[Sessions] Gagal menghapus session dari DB:", e.message);
  }
}

// BUG-05 FIX: Mutex sederhana untuk mencegah race condition pada loadSessionsFromDb.
// Harus dideklarasikan SEBELUM fungsi loadSessionsFromDb() yang menggunakannya.
let _loadingSessionsInProgress = false;

// Load semua session aktif dari DB ke cache saat startup
async function loadSessionsFromDb() {
  // BUG-05 FIX: Skip jika sedang loading untuk mencegah race condition
  if (_loadingSessionsInProgress) return;
  _loadingSessionsInProgress = true;
  if (!dbPool) { _loadingSessionsInProgress = false; return; }
  try {
    const now = Date.now();
    const { rows } = await dbPool.query(
      "SELECT token, role, user_id, username, name, extra_data, created_at FROM app_sessions WHERE expires_at > $1",
      [now]
    );
    // BUG-05 FIX: Merge ke existing sessions map, BUKAN replace total dengan Map baru.
    // Ini mencegah session yang baru dibuat selama loading hilang dari cache.
    for (const row of rows) {
      // Jangan overwrite session yang sudah ada di cache (bisa lebih baru)
      if (!sessions.has(row.token)) {
        const extra = (typeof row.extra_data === 'string' ? JSON.parse(row.extra_data) : row.extra_data) || {};
        sessions.set(row.token, {
          role: row.role,
          id: row.user_id,
          username: row.username,
          name: row.name,
          createdAt: Number(row.created_at),
          ...extra
        });
      }
    }
    console.info(`[Sessions] Memuat ${sessions.size} sesi aktif dari database.`);
  } catch (e) {
    console.warn("[Sessions] Gagal memuat sesi dari DB:", e.message);
    sessions = new Map();
  }
  _loadingSessionsInProgress = false;
}

// Bersihkan session kadaluarsa dari DB dan cache
const pruneOldSessions = async () => {
  const now = Date.now();
  // BUG-09 FIX: Hitung expiry dari createdAt + SESSION_EXPIRY_MS, konsisten dengan DB.
  // Sebelumnya menggunakan session.createdAt yang bisa menyebabkan session valid di DB
  // terhapus dari cache in-memory terlalu awal.
  for (const [token, session] of sessions.entries()) {
    if (!session || typeof session !== 'object') { sessions.delete(token); continue; }
    const createdAt = session.createdAt || 0;
    const expiresAt = createdAt + SESSION_EXPIRY_MS;
    if (!createdAt || expiresAt <= now) {
      sessions.delete(token);
    }
  }
  // Bersihkan DB
  if (dbPool) {
    try {
      const result = await dbPool.query("DELETE FROM app_sessions WHERE expires_at < $1", [now]);
      if (result.rowCount > 0) {
        console.info(`[Sessions] Menghapus ${result.rowCount} sesi kadaluarsa dari database.`);
      }
    } catch (e) {
      console.warn("[Sessions] Gagal membersihkan sesi kadaluarsa:", e.message);
    }
  }
};

// Stub saveSessions agar tidak ada error di referensi lama
const saveSessions = () => {};

// Inisialisasi session dari DB setelah initDb
await ensureSessionTable();
await loadSessionsFromDb();

setInterval(() => {
  pruneOldSessions();
}, 60 * 60 * 1000).unref(); // Setiap 1 jam

const getHeaders = (req) => {
  const origin = req.__corsOrigin || resolveCorsOrigin(req.headers.origin, ALLOWED_ORIGINS);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Session-Id",
    // FIX F-04: Tambah PUT dan DELETE agar route yang menggunakannya tidak
    // di-block preflight browser. OPTIONS sudah ditangani sebelum handler ini.
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
    // HTTP Security Headers Hardening
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-XSS-Protection": "1; mode=block",
    "Permissions-Policy": "camera=(self), geolocation=(self), microphone=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Cross-Origin-Resource-Policy": "same-origin",
    // SEC-10 FIX: Hapus Content-Security-Policy dan Strict-Transport-Security dari API JSON responses.
    // CSP hanya bermakna untuk HTML content, bukan JSON. HSTS sebaiknya diatur di Nginx/reverse proxy.
    // Hapus juga 'sandbox' yang menyebabkan masalah di beberapa browser/proxy untuk JSON responses.
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
};

const publicAdminUser = (adminUser) => ({
  username: adminUser?.username || "",
  name: adminUser?.name || "Administrator",
});

const getBearerToken = (req) => {
  const auth = String(req?.headers?.authorization || "");
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return readAuthCookie(req);
};

const getSession = (req) => {
  const credential = getBearerToken(req);
  const session = sessions.get(credential);
  if (!Number.isFinite(session?.createdAt) || session.createdAt + SESSION_EXPIRY_MS <= Date.now()) return undefined;
  if (session.cookieOnly && readAuthCookie(req) !== credential) return undefined;
  if (req.headers?.['x-session-id'] && req.headers['x-session-id'] !== session.sessionId) return undefined;
  return session;
};
const normalizeServerRole = (role, defaultRole = "guru") => {
  if (!role) return defaultRole;
  const normalized = String(role).toLowerCase().trim();
  if (normalized === "superadmin" || normalized === "super_admin" || normalized === "admin") return "admin";
  if (normalized === "kepsek" || normalized === "waka" || normalized === "kaprog" || normalized === "guru" || normalized === "tu" || normalized === "tata_usaha" || normalized === "karyawan" || normalized === "staff") {
    return (normalized === "tata_usaha" ? "tu" : (normalized === "staff" ? "karyawan" : normalized));
  }
  if (normalized.startsWith("custom_")) return normalized;
  if (normalized === "hubin" || normalized === "sarpras" || normalized === "kurikulum" || normalized === "bk" || normalized === "kesiswaan" || normalized === "piket") return normalized;
  if (normalized.startsWith("waka_")) return "waka";
  if (normalized === "siswa") return "siswa";
  if (normalized === "walas" || normalized === "walikelas") return "walas";
  if (normalized === "sekretaris_tu" || normalized === "bendahara") return "tu";
  if (["bpbk", "pembina_osis", "sekretaris_osis", "sekretaris_kesiswaan", "anggota_kesiswaan", "sekretaris_kurikulum", "anggota_kurikulum", "sekretaris_hubin", "anggota_hubin", "sekretaris_sarpras", "anggota_sarpras"].includes(normalized)) {
    return normalized;
  }
  return defaultRole;
};
const isAdminRole = (role) => normalizeServerRole(role) === "admin";
const isMonitoringAdmin = (role) => ["admin", "hubin", "waka", "kaprog"].includes(normalizeServerRole(role));

const requireAdmin = (req, res) => {
  const session = getSession(req);
  if (isAdminRole(session?.role) || Boolean(session?.isSuperAdmin) || Boolean(session?.isAdmin)) return session;
  send(req, res, 403, { ok: false, error: "Sesi admin diperlukan." });
  return null;
};

const requireAdminOrTu = (req, res) => {
  const session = getSession(req);
  const role = normalizeServerRole(session?.role);
  if (role === "admin" || role === "tu" || Boolean(session?.isSuperAdmin) || Boolean(session?.isAdmin)) return session;
  send(req, res, 403, { ok: false, error: "Sesi admin atau tata usaha diperlukan." });
  return null;
};

const requireAuthenticated = (req, res) => {
  const session = getSession(req);
  if (!session || !session.role) {
    send(req, res, 403, { ok: false, error: "Sesi login diperlukan." });
    return null;
  }
  const role = normalizeServerRole(session.role);
  const allowed = [
    "admin", "guru", "kepsek", "waka", "kaprog", "hubin", "sarpras", 
    "kurikulum", "siswa", "walas", "tu", "bk", "karyawan", "staff",
    "bpbk", "pembina_osis", "sekretaris_osis", "sekretaris_kesiswaan", 
    "anggota_kesiswaan", "sekretaris_kurikulum", "anggota_kurikulum", 
    "sekretaris_hubin", "anggota_hubin", "sekretaris_sarpras", 
    "anggota_sarpras", "sekretaris_tu", "bendahara", "kesiswaan", "piket"
  ];
  if (allowed.includes(role) || (typeof role === "string" && (role.startsWith("custom_") || role.startsWith("waka_")))) {
    return session;
  }
  send(req, res, 403, { ok: false, error: "Sesi login diperlukan." });
  return null;
};

const createSession = async (role, extra = {}) => {
  // SEC-05 FIX: Gunakan randomBytes(32) (256-bit CSPRNG) sebagai session token
  // alih-alih randomUUID() (122-bit). Ini memberikan entropy yang lebih kuat.
  const token = randomBytes(32).toString('hex');
  const sessionData = { role: normalizeServerRole(role), createdAt: Date.now(), ...extra, sessionId: randomBytes(16).toString('hex'), cookieOnly: true };
  sessions.set(token, sessionData);
  // Persist before returning the cookie so a subsequent logout can revoke it reliably.
  await saveSessionToDb(token, sessionData);
  return token;
};



const getRequestIp = (req) => getTrustedClientIp(req);

const _criticalPushCooldown = new Map();
const dispatchSecurityAlert = ({ type, action, level = 'critical', message, req = null, session = null, detail = '', dedupeKey = '', stack = null }) => {
  const ip = req ? getRequestIp(req) : 'server';
  const method = req?.method || 'SYSTEM';
  const pathname = req?.__pathname || req?.url || 'system';
  const userLabel = session ? `${session.username || session.id || 'user'} (${session.role || 'unknown'})` : 'Guest/Anonim';
  recordSecurityEvent({ type, action, level, ip, method, path: pathname, user: userLabel, detail: detail || message });
  if (dbPool && action) {
    logAudit(
      dbPool,
      session ? { id: session.id || session.username || 'unknown', name: session.name || session.username || 'User', role: session.role || 'unknown' } : { id: ip, name: `IP-${ip}`, role: 'security' },
      req,
      action,
      'security',
      `${detail || message} [IP: ${ip}] [${method} ${pathname}]`.slice(0, 500)
    ).catch(() => {});
  }
  const finalDedupeKey = dedupeKey || `${action}:${ip}:${pathname}`;
  sendTelegramAlert(type, message, level, {
    method,
    path: pathname,
    ip,
    user: userLabel,
    ...(stack ? { stack } : {}),
    dedupeKey: finalDedupeKey,
  }).catch(() => {});

  // Fallback Web Push ke SuperAdmin saat insiden kritis (cadangan jika Telegram belum aktif/gangguan)
  if (level === 'critical' && dbPool) {
    const now = Date.now();
    const lastPush = _criticalPushCooldown.get(finalDedupeKey) || 0;
    if (now - lastPush > 60_000) {
      _criticalPushCooldown.set(finalDedupeKey, now);
      if (_criticalPushCooldown.size > 150) {
        for (const [k, ts] of _criticalPushCooldown.entries()) {
          if (now - ts > 15 * 60_000) _criticalPushCooldown.delete(k);
        }
      }
      sendPushNotification(dbPool, 'role:admin', {
        title: `Peringatan Keamanan: ${action || type}`,
        body: `${String(message || detail).replace(/\s+/g, ' ').slice(0, 140)} (IP: ${ip})`,
        url: '/dashboard',
        tag: `sec-${action || type}`,
      }).catch(() => {});
    }
  }
};

const applyAttackStrikeAndMaybeBan = ({ ip, rule, pathname, req, session }) => {
  const strike = recordAttackStrike({
    ip,
    rule,
    pathname,
    allowLoopbackBan: process.env.ALLOW_LOOPBACK_AUTOBAN === '1',
  });
  if (strike.newlyBanned) {
    saveBannedIpsToDb(dbPool).catch(() => {});
    dispatchSecurityAlert({
      type: 'intrusionAlert',
      action: 'SECURITY_IP_AUTOBAN',
      level: 'critical',
      message: `IP Penyerang ${ip} DIBLOKIR OTOMATIS selama 45 menit setelah ${strike.strikes}x serangan beruntun (${strike.rules.join(', ')}).`,
      req,
      session,
      detail: `Auto-ban 45m (${strike.strikes} strikes): ${strike.rules.join(', ')}`,
      dedupeKey: `autoban:${ip}`,
    });
  }
  return strike;
};

const listActiveSessionsSummary = () => {
  const now = Date.now();
  const list = [];
  for (const [, session] of sessions.entries()) {
    if (!session || !Number.isFinite(session.createdAt) || session.createdAt + SESSION_EXPIRY_MS <= now) continue;
    list.push({
      sessionId: session.sessionId || '',
      username: session.username || session.id || '',
      name: session.name || session.username || 'Pengguna',
      role: session.role || 'unknown',
      createdAt: new Date(session.createdAt).toISOString(),
    });
  }
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};

const revokeSessionsByTarget = async ({ username = '', sessionId = '', allOthers = false, excludeToken = '' } = {}) => {
  const targetUser = String(username || '').trim().toLowerCase();
  const targetSid = String(sessionId || '').trim();
  const tokensToDelete = [];
  for (const [token, session] of sessions.entries()) {
    if (excludeToken && token === excludeToken) continue;
    if (allOthers) {
      tokensToDelete.push(token);
      continue;
    }
    if (targetSid && session?.sessionId === targetSid) {
      tokensToDelete.push(token);
      continue;
    }
    if (targetUser) {
      const sUser = String(session?.username || '').trim().toLowerCase();
      const sId = String(session?.id || '').trim().toLowerCase();
      if (sUser === targetUser || sId === targetUser) {
        tokensToDelete.push(token);
      }
    }
  }
  for (const token of tokensToDelete) {
    sessions.delete(token);
    await deleteSessionFromDb(token);
  }
  return { revokedCount: tokensToDelete.length };
};

const readJsonBody = (req, maxBytes = MAX_JSON_BODY_BYTES) => new Promise((resolveBody, rejectBody) => {
  const isGzip = (req.headers["content-encoding"] || "").toLowerCase().includes("gzip");
  let gunzip = null;
  let stream = req;
  let aborted = false;
  let rawCompressedBytes = 0;
  let totalBytes = 0;
  const chunks = [];

  const fail = (err) => {
    if (aborted) return;
    aborted = true;
    if (gunzip) {
      try { req.unpipe(gunzip); } catch {}
      try { gunzip.destroy(); } catch {}
    }
    try { req.destroy(); } catch {}
    rejectBody(err);
  };

  if (isGzip) {
    gunzip = zlib.createGunzip({ maxOutputLength: maxBytes + 1 });
    req.on("data", (compressedChunk) => {
      if (aborted) return;
      rawCompressedBytes += compressedChunk.length;
      if (rawCompressedBytes > maxBytes) {
        fail(new Error("Payload terkompresi terlalu besar."));
      }
    });
    req.pipe(gunzip);
    stream = gunzip;
  }

  stream.on("data", (chunk) => {
    if (aborted) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      fail(new Error("Payload terlalu besar."));
      return;
    }
    chunks.push(buf);
  });

  stream.on("end", () => {
    if (aborted) return;
    const raw = chunks.length > 0 ? Buffer.concat(chunks, totalBytes).toString("utf8") : "";
    if (!raw) return resolveBody({});
    try {
      const parsed = JSON.parse(raw);
      const pathname = req.__pathname || '';
      if (pathname !== '/api/monitoring/client-error') {
        const threat = inspectBodyThreats(parsed, pathname);
        if (threat) {
          const session = getSession(req);
          const action = threat.category === 'sqlInjection' ? 'SECURITY_SQLI_DETECTED' : 'SECURITY_FILE_INJECTION';
          const label = threat.category === 'sqlInjection' ? 'Percobaan SQL Injection di payload' : 'Sisipan file / payload berbahaya';
          dispatchSecurityAlert({
            type: threat.category,
            action,
            level: 'critical',
            message: `${label} terdeteksi & diblokir!\nRule: ${threat.rule}\nField: ${threat.field || 'body'}\nCuplikan: ${threat.snippet}`,
            req,
            session,
            detail: `${threat.rule} (${threat.field || 'body'}): ${threat.snippet}`,
            dedupeKey: `${threat.rule}:${getRequestIp(req)}:${pathname}`,
          });
          applyAttackStrikeAndMaybeBan({ ip: getRequestIp(req), rule: threat.rule, pathname, req, session });
          if (req.__res && !req.__res.headersSent && !req.__res.writableEnded) {
            send(req, req.__res, 403, {
              ok: false,
              error: "Permintaan ditolak karena terdeteksi pola keamanan berbahaya.",
              code: threat.rule,
            });
          }
          const secErr = new Error("Permintaan ditolak karena terdeteksi pola keamanan berbahaya.");
          secErr.statusCode = 403;
          secErr.isSecurityBlock = true;
          return rejectBody(secErr);
        }
      }
      resolveBody(parsed);
    } catch (error) {
      rejectBody(error);
    }
  });

  stream.on("error", (err) => {
    if (err?.code === "ERR_BUFFER_OUT_OF_BOUNDS" || /maxOutputLength/i.test(String(err?.message || ""))) {
      fail(new Error("Payload terlalu besar."));
      return;
    }
    fail(err);
  });
  req.on("error", fail);
});

const getRawBody = (req) => new Promise((resolveBody, rejectBody) => {
  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
    if (raw.length > MAX_JSON_BODY_BYTES) {
      rejectBody(new Error("Payload terlalu besar."));
      req.destroy();
    }
  });
  req.on("end", () => resolveBody(raw));
  req.on("error", rejectBody);
});

const send = (req, res, statusCode, payload) => {
  if (res.headersSent || res.writableEnded) return;
  try {
    const pathname = req?.__pathname || req?.url || '';
    if (statusCode === 401 || statusCode === 403) {
      const session = getSession(req);
      const alert = evaluateUnauthorizedAccess({
        ip: getRequestIp(req),
        pathname,
        method: req?.method || 'GET',
        statusCode,
        session,
      });
      if (alert) {
        dispatchSecurityAlert({
          type: alert.category,
          action: 'SECURITY_INTRUSION',
          level: alert.level,
          message: alert.message,
          req,
          session,
          detail: `${alert.rule}: ${alert.message}`,
          dedupeKey: `${alert.rule}:${getRequestIp(req)}:${pathname}`,
        });
      }
    } else if (statusCode >= 500 && !req?.__bugAlertSent) {
      req.__bugAlertSent = true;
      const errText = String(payload?.error || payload?.message || `HTTP ${statusCode}`);
      const sig = `be:${req?.method}:${pathname}:${errText.slice(0, 80)}`;
      if (shouldAlertUniqueBug(sig)) {
        const session = getSession(req);
        dispatchSecurityAlert({
          type: 'newBug',
          action: 'NEW_SERVER_BUG',
          level: 'warning',
          message: `Bug / Error Backend Baru (HTTP ${statusCode})\nPesan: ${errText.slice(0, 200)}`,
          req,
          session,
          detail: `HTTP ${statusCode}: ${errText}`,
          dedupeKey: sig,
        });
      }
    }
  } catch { /* Never block response */ }
  const headers = getHeaders(req);
  const existingSetCookie = res?.getHeader ? res.getHeader("Set-Cookie") : undefined;
  if (existingSetCookie) {
    headers["Set-Cookie"] = existingSetCookie;
  }
  const jsonStr = JSON.stringify(payload);
  const acceptEncoding = (req.headers["accept-encoding"] || "").toLowerCase();

  // PERF: Gunakan Brotli (br) jika didukung klien (> 15-25% lebih hemat dari Gzip)
  if (acceptEncoding.includes("br") && jsonStr.length > 512) {
    try {
      const compressed = zlib.brotliCompressSync(Buffer.from(jsonStr), {
        params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
          [zlib.constants.BROTLI_PARAM_SIZE_HINT]: jsonStr.length,
        }
      });
      headers["Content-Encoding"] = "br";
      headers["Vary"] = headers["Vary"] ? `${headers["Vary"]}, Accept-Encoding` : "Accept-Encoding";
      res.writeHead(statusCode, headers);
      res.end(compressed);
      return;
    } catch (err) {
      console.warn("Brotli compression failed:", err);
    }
  }

  // Fallback ke Gzip jika klien tidak mendukung Brotli
  if (acceptEncoding.includes("gzip") && jsonStr.length > 512) {
    try {
      const compressed = zlib.gzipSync(Buffer.from(jsonStr), { level: 6 });
      headers["Content-Encoding"] = "gzip";
      headers["Vary"] = headers["Vary"] ? `${headers["Vary"]}, Accept-Encoding` : "Accept-Encoding";
      res.writeHead(statusCode, headers);
      res.end(compressed);
      return;
    } catch (err) {
      console.warn("Gzip compression failed:", err);
    }
  }

  res.writeHead(statusCode, headers);
  res.end(jsonStr);
};

/**
 * logAudit — helper terpusat untuk mencatat audit log dengan IP & User-Agent otomatis.
 */
const logAudit = async (pool, session, req, action, targetType, detail, targetId = null) => {
  if (!pool) return;
  try {
    // Gunakan getClientIp agar tidak bisa di-spoof via x-forwarded-for tanpa TRUST_PROXY
    const ip = (process.env.TRUST_PROXY === 'true')
      ? String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || (req?.socket?.remoteAddress || '')
      : (req?.socket?.remoteAddress || req?.connection?.remoteAddress || '');
    const ua = req?.headers?.['user-agent'] || '';
    await pool.query(
      `INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, target_id, detail, ip_address, user_agent) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        session?.id || session?.username || 'system',
        session?.name || 'Sistem',
        session?.role || 'system',
        action,
        targetType,
        targetId ? String(targetId) : null,
        detail,
        ip,
        ua
      ]
    );
  } catch (e) {
    console.warn('[logAudit] Gagal mencatat audit log:', e.message);
  }
};

const sanitizePayload = (payload = {}) => {
  const safeTeachers = Array.isArray(payload.teachers)
    ? payload.teachers.map(({ password, ...teacher }) => teacher)
    : [];
  const safeAdminUser = payload.adminUser
    ? (({ password, ...admin }) => admin)(payload.adminUser)
    : null;
  const { currentUser, ...rest } = payload;
  return { ...rest, adminUser: safeAdminUser, teachers: safeTeachers, currentUser: null };
};

const toPublicPayload = (payload = {}) => {
  const safe = sanitizePayload(payload);
  return {
    advancedRules: safe.advancedRules,
    appSettings: safe.appSettings,
    classes: safe.classes,
    days: safe.days,
    isGenerated: safe.isGenerated,
    layoutBlockLabels: safe.layoutBlockLabels,
    layoutByDay: safe.layoutByDay,
    layoutPreset: safe.layoutPreset,
    majors: safe.majors,
    roomLayout: safe.roomLayout,
    rooms: safe.rooms,
    schedule: safe.schedule,
    subjects: safe.subjects,
    academicCalendar: safe.academicCalendar,
    calendarCategories: safe.calendarCategories,
    featureSettings: safe.featureSettings,
    rolePermissions: safe.rolePermissions,
    syllabuses: safe.syllabuses,
    teacherAvailability: safe.teacherAvailability,
    teachers: safe.teachers,
    // FE-SEC-A FIX: Hapus adminUser dari public payload — endpoint ini bisa diakses
    // tanpa login sehingga username admin sebelumnya bocor ke publik.
    // adminUser: safe.adminUser,  ← DIHAPUS
    teachingLoads: safe.teachingLoads,
    timeSlots: safe.timeSlots,
    strukturOrganisasi: safe.strukturOrganisasi,
    mitraKerjasama: safe.mitraKerjasama,
  };
};

const readMainPayload = async () => {
  if (!dbPool || !dbStatus?.ok) {
    await initDb().catch(() => {});
  }
  if (!dbPool || !dbStatus?.ok) throw createDatabaseUnavailableError();
  const { rows } = await dbPool.query(`SELECT data FROM app_data WHERE store_key = 'main_store'`);
  if (rows.length === 0 || !rows[0].data) return null;
  try {
    const payload = JSON.parse(rows[0].data);
    if (payload?.appSettings) payload.appSettings = normalizeSchoolBranding(payload.appSettings, payload.schoolProfile ?? payload.appSettings.schoolProfile);
    if (payload?.schoolProfile) payload.schoolProfile = normalizeSchoolProfile(payload.schoolProfile, getSchoolName(payload.appSettings, payload.schoolProfile));
    return payload;
  } catch (error) {
    const invalidPayloadError = new Error(getDatabaseErrorMessage({ code: "DB_PAYLOAD_INVALID" }));
    invalidPayloadError.code = "DB_PAYLOAD_INVALID";
    invalidPayloadError.statusCode = 500;
    throw invalidPayloadError;
  }
};

const getHikvisionConfig = async () => {
  const defaultConf = {
    masuk_open: "05:00",
    masuk_late: "07:15",
    masuk_close: "11:00",
    pulang_open: "14:00",
    pulang_close: "18:00",
    siswa: { masuk_open: "05:00", masuk_late: "07:15", masuk_close: "11:00", pulang_open: "14:00", pulang_close: "18:00" },
    guru: { masuk_open: "05:00", masuk_late: "07:00", masuk_close: "11:00", siang_open: "11:00", siang_close: "14:00", pulang_open: "14:00", pulang_close: "18:00" },
    karyawan: { masuk_open: "05:00", masuk_late: "07:00", masuk_close: "11:00", pulang_open: "15:00", pulang_close: "18:00" },
    notify_role: "none",
    notify_custom_phone: ""
  };
  try {
    if (!dbPool) return defaultConf;
    const res = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config'");
    if (res.rowCount > 0 && res.rows[0].data) {
      return { ...defaultConf, ...JSON.parse(res.rows[0].data) };
    }
  } catch (e) {
    console.error("Failed to load hikvision config:", e);
  }
  return defaultConf;
};

const sendDatabaseError = (req, res, err) => {
  if (err?.isSecurityBlock) {
    if (!res.headersSent && !res.writableEnded) {
      send(req, res, 403, { ok: false, error: err.message || "Permintaan ditolak karena terdeteksi pola keamanan berbahaya." });
    }
    return;
  }
  const statusCode = err?.statusCode || (!dbPool ? 503 : 500);
  const errMsg = getDatabaseErrorMessage(err);
  
  if (statusCode >= 500) {
    req.__bugAlertSent = true;
    const session = getSession(req);
    const sig = `be:${req.method}:${req.__pathname || req.url}:${String(err?.message || errMsg).slice(0, 80)}`;
    if (shouldAlertUniqueBug(sig)) {
      dispatchSecurityAlert({
        type: 'newBug',
        action: 'NEW_SERVER_BUG',
        level: 'warning',
        message: `Bug / Error Backend Baru (HTTP ${statusCode})\nPesan: ${String(err?.message || errMsg).slice(0, 220)}`,
        req,
        session,
        detail: `HTTP ${statusCode}: ${err?.message || errMsg}`,
        dedupeKey: sig,
        stack: err?.stack || String(err),
      });
    }
    // Pertahankan juga kompatibilitas toggle serverError
    sendTelegramAlert('serverError', `Terjadi kegagalan proses pada sisi backend.`, 'warning', {
      method: req.method,
      path: req.url,
      ip: getRequestIp(req),
      user: session ? `${session.username || session.id} (${session.role})` : 'Guest',
      stack: err?.stack || String(err),
      dedupeKey: sig,
    }).catch(() => {});
  }

  send(req, res, statusCode, {
    ok: false,
    error: errMsg,
    code: err?.code || dbStatus.code || "DATABASE_ERROR",
  });
};

const ensureDatabaseReadable = async (req, res) => {
  try {
    await readMainPayload();
    return true;
  } catch (err) {
    console.error("Database Readiness Error:", err);
    sendDatabaseError(req, res, err);
    return false;
  }
};





let globalRequestCount = 0;
let currentMinuteRequests = 0;
let lastTrafficCheck = Date.now();

const server = createServer(async (req, res) => {
  globalRequestCount++;
  currentMinuteRequests++;
  
  const now = Date.now();
  if (now - lastTrafficCheck > 60000) {
    if (currentMinuteRequests > 500) {
      import('./telegram-bot.mjs').then(({ sendTelegramAlert }) => {
         sendTelegramAlert('serverError', `🚦 Trafik sangat tinggi terdeteksi!\n\nJumlah request: ${currentMinuteRequests} req/menit\nServer berpotensi melambat atau mengalami DDoS.`, 'warning');
      }).catch(()=>{});
    }
    currentMinuteRequests = 0;
    lastTrafficCheck = now;
  }

  const corsOrigin = resolveCorsOrigin(req.headers.origin, ALLOWED_ORIGINS);
  req.__corsOrigin = corsOrigin;

  if (req.headers.origin && !corsOrigin) {
    res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: false, error: "Origin tidak diizinkan." }));
    return;
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204, getHeaders(req));
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  req.__res = res;
  req.__pathname = url.pathname;

  // Auto-Ban IP Check (kecuali SuperAdmin membuka /api/security/unban-ip)
  const clientReqIp = getRequestIp(req);
  const activeBan = isIpBanned(clientReqIp);
  if (activeBan && !(url.pathname === '/api/security/unban-ip' && isAdminRole(getSession(req)?.role))) {
    const remainingMin = Math.max(1, Math.ceil((activeBan.expiresAt - Date.now()) / 60_000));
    return send(req, res, 403, {
      ok: false,
      error: `Alamat IP Anda diblokir sementara (${remainingMin} menit tersisa) karena aktivitas serangan terdeteksi.`,
      code: 'IP_AUTO_BANNED',
    });
  }

  // Real-time URL/Query Threat Guard (SQLi, Path Traversal, Scanner / Webshell Probe)
  const urlThreat = detectPathOrScannerProbe(req.url || "/", url.pathname);
  if (urlThreat) {
    const session = getSession(req);
    const action = urlThreat.category === 'sqlInjection' ? 'SECURITY_SQLI_DETECTED' : 'SECURITY_PROBE_DETECTED';
    const label = urlThreat.category === 'sqlInjection'
      ? 'Serangan SQL Injection pada URL/Query terdeteksi & diblokir!'
      : 'Percobaan pemindaian celah / path traversal terdeteksi & diblokir!';
    dispatchSecurityAlert({
      type: urlThreat.category,
      action,
      level: 'critical',
      message: `${label}\nRule: ${urlThreat.rule}\nTarget: ${urlThreat.snippet}`,
      req,
      session,
      detail: `${urlThreat.rule}: ${urlThreat.snippet}`,
      dedupeKey: `${urlThreat.rule}:${clientReqIp}:${url.pathname}`,
    });
    applyAttackStrikeAndMaybeBan({ ip: clientReqIp, rule: urlThreat.rule, pathname: url.pathname, req, session });
    return send(req, res, 403, {
      ok: false,
      error: "Permintaan ditolak karena terdeteksi pola keamanan berbahaya.",
      code: urlThreat.rule,
    });
  }

  if (url.pathname.startsWith('/api/') && isCrossOriginCookieWrite(req)) {
    return send(req, res, 403, { ok: false, error: "Permintaan dengan sesi cookie harus berasal dari situs yang sama." });
  }

  if (url.pathname.startsWith('/api/') && req.headers['x-session-id'] && !getSession(req)) {
    return send(req, res, 401, { ok: false, error: "Sesi browser sudah berubah atau kedaluwarsa." });
  }

  // FIX: Global Rate Limiter Protection
  if (isRateLimited(req)) {
    res.writeHead(429, getHeaders(req));
    res.end(JSON.stringify({ ok: false, error: "Terlalu banyak permintaan. Silakan coba lagi nanti." }));
    return;
  }

  try {
      // ── Frontend Crash / New Bug Reporter (Rate-limited per IP & global) ──
      if (req.method === 'POST' && url.pathname === '/api/monitoring/client-error') {
        try {
          const nowMs = Date.now();
          const reporterIp = getRequestIp(req);
          global._clientErrorIpBuckets = global._clientErrorIpBuckets || new Map();
          global._clientErrorGlobalBucket = global._clientErrorGlobalBucket || { count: 0, windowStart: nowMs };
          const ipBucket = global._clientErrorIpBuckets.get(reporterIp) || { count: 0, windowStart: nowMs };
          if (nowMs - ipBucket.windowStart > 60_000) {
            ipBucket.count = 0;
            ipBucket.windowStart = nowMs;
          }
          if (nowMs - global._clientErrorGlobalBucket.windowStart > 3600_000) {
            global._clientErrorGlobalBucket.count = 0;
            global._clientErrorGlobalBucket.windowStart = nowMs;
          }
          if (ipBucket.count >= 5 || global._clientErrorGlobalBucket.count >= 30) {
            return send(req, res, 429, { ok: false, error: 'Batas pelaporan error tercapai.' });
          }
          ipBucket.count += 1;
          global._clientErrorIpBuckets.set(reporterIp, ipBucket);
          if (global._clientErrorIpBuckets.size > 1000) global._clientErrorIpBuckets.clear();
          global._clientErrorGlobalBucket.count += 1;

          const body = await readJsonBody(req, 16_000);
          const msg = String(body?.message || '').trim().slice(0, 300);
          if (!msg) return send(req, res, 400, { ok: false, error: 'Pesan error kosong.' });
          const route = String(body?.route || '/').trim().slice(0, 160);
          const stack = String(body?.stack || body?.componentStack || '').trim().slice(0, 600);
          const source = String(body?.source || 'ErrorBoundary').trim().slice(0, 40);
          const sig = `fe:${route}:${msg.slice(0, 100)}`;
          if (shouldAlertUniqueBug(sig)) {
            const session = getSession(req);
            dispatchSecurityAlert({
              type: 'newBug',
              action: 'FRONTEND_RUNTIME_BUG',
              level: 'warning',
              message: `Bug Frontend Baru (${source})\nHalaman: ${route}\nError: ${msg}`,
              req,
              session,
              detail: `${source} @ ${route}: ${msg}`,
              dedupeKey: sig,
              stack: stack || null,
            });
          }
          return send(req, res, 200, { ok: true });
        } catch (err) {
          if (err?.isSecurityBlock) return;
          return send(req, res, 400, { ok: false, error: 'Payload laporan error tidak valid.' });
        }
      }

      // ── Admin Security & File Integrity Summary ─────────────────────────
      if (req.method === 'GET' && url.pathname === '/api/security/alerts-summary') {
        if (!requireAdmin(req, res)) return;
        const forceScan = url.searchParams.get('scan') === '1';
        const fim = forceScan && global._kurmonFim ? global._kurmonFim.scan() : (global._kurmonFim?.getStatus?.() || null);
        let auditEvents = [];
        let incidentCount24h = 0;
        if (dbPool) {
          const [eventsRes, countRes] = await Promise.all([
            dbPool.query(
              `SELECT user_name, action, detail, created_at FROM audit_logs
               WHERE action IN (
                 'SECURITY_SQLI_DETECTED','SECURITY_PROBE_DETECTED','SECURITY_FILE_INJECTION',
                 'SECURITY_FILE_TAMPER','SECURITY_INTRUSION','SECURITY_IP_AUTOBAN',
                 'SECURITY_MASS_DELETE','SECURITY_ROLE_ESCALATION','ADMIN_NEW_IP_LOGIN',
                 'NEW_SERVER_BUG','FRONTEND_RUNTIME_BUG','ACCOUNT_LOCKED','IP_BANNED'
               )
               ORDER BY created_at DESC LIMIT 30`
            ).catch(() => ({ rows: [] })),
            dbPool.query(
              `SELECT COUNT(*)::int AS cnt FROM audit_logs
               WHERE created_at >= NOW() - INTERVAL '24 hours'
                 AND action IN (
                   'SECURITY_SQLI_DETECTED','SECURITY_PROBE_DETECTED','SECURITY_FILE_INJECTION',
                   'SECURITY_FILE_TAMPER','SECURITY_INTRUSION','SECURITY_IP_AUTOBAN',
                   'SECURITY_MASS_DELETE','SECURITY_ROLE_ESCALATION','ADMIN_NEW_IP_LOGIN',
                   'NEW_SERVER_BUG','FRONTEND_RUNTIME_BUG','ACCOUNT_LOCKED','IP_BANNED'
                 )`
            ).catch(() => ({ rows: [{ cnt: 0 }] })),
          ]);
          auditEvents = eventsRes.rows;
          incidentCount24h = countRes.rows[0]?.cnt || 0;
        }
        return send(req, res, 200, {
          ok: true,
          fim,
          bannedIps: getBannedIps(),
          activeSessions: listActiveSessionsSummary().slice(0, 50),
          incidentCount24h,
          recentMemoryEvents: getRecentSecurityEvents(20),
          auditEvents,
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/security/unban-ip') {
        const adminSession = requireAdmin(req, res);
        if (!adminSession) return;
        const body = await readJsonBody(req, 8_000);
        const targetIp = String(body?.ip || '').trim();
        if (!targetIp) return send(req, res, 400, { ok: false, error: 'Alamat IP wajib diisi.' });
        const removed = unbanIp(targetIp);
        if (removed) {
          saveBannedIpsToDb(dbPool).catch(() => {});
          if (dbPool) {
            logAudit(dbPool, adminSession, req, 'SECURITY_IP_UNBAN', 'security', `SuperAdmin membuka blokir IP ${targetIp}`).catch(() => {});
          }
        }
        return send(req, res, 200, { ok: true, removed, bannedIps: getBannedIps() });
      }

      if (req.method === 'POST' && url.pathname === '/api/security/revoke-sessions') {
        const adminSession = requireAdmin(req, res);
        if (!adminSession) return;
        const body = await readJsonBody(req, 8_000);
        const currentToken = getBearerToken(req);
        const targetUsername = String(body?.username || '').trim();
        const targetSessionId = String(body?.sessionId || '').trim();
        const allOthers = body?.allOthers === true;
        if (!allOthers && !targetUsername && !targetSessionId) {
          return send(req, res, 400, { ok: false, error: 'Target sesi (username, sessionId, atau allOthers) wajib ditentukan.' });
        }
        const result = await revokeSessionsByTarget({
          username: targetUsername,
          sessionId: targetSessionId,
          allOthers,
          excludeToken: allOthers ? currentToken : '',
        });
        if (dbPool && result.revokedCount > 0) {
          const targetDesc = allOthers ? 'semua sesi lain' : (targetUsername || targetSessionId);
          logAudit(dbPool, adminSession, req, 'SECURITY_SESSION_KICK', 'security', `SuperAdmin memutus paksa ${result.revokedCount} sesi (${targetDesc})`).catch(() => {});
        }
        return send(req, res, 200, {
          ok: true,
          revokedCount: result.revokedCount,
          activeSessions: listActiveSessionsSummary().slice(0, 50),
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/health') {
        try {
          if (!dbPool) throw new Error('Database belum terhubung');
          await dbPool.query('SELECT 1');
          const now = Date.now();
          const senderMode = Boolean(process.env.ATTENDANCE_RELAY_URL);
          let relay;
          if (senderMode) {
            const { rows } = await dbPool.query('SELECT COUNT(*)::int AS count FROM hikvision_devices WHERE relay_only = false');
            const lastSentAt = getLastHeartbeatSentAt();
            const fresh = rows[0].count === 0 || (lastSentAt && now - lastSentAt <= DEFAULT_RELAY_HEARTBEAT_STALE_MS);
            relay = {
              mode: 'sender', status: rows[0].count === 0 ? 'no_devices' : fresh ? 'ok' : 'stale',
              devices: rows[0].count, lastHeartbeatAt: lastSentAt ? new Date(lastSentAt).toISOString() : null
            };
          } else {
            const { rows } = await dbPool.query('SELECT id, ip_address FROM hikvision_devices WHERE relay_only = true');
            const tracker = rows.length ? await loadDeviceHealthTracker(dbPool) : null;
            const stale = rows.filter(device => resolveRelayDeviceHealth(findTrackerEntryForDevice(tracker, device), now).healthSource === 'relay_stale').length;
            relay = {
              mode: 'receiver', status: rows.length === 0 ? 'no_devices' : stale ? 'stale' : 'ok',
              devices: rows.length, staleDevices: stale
            };
          }
          const healthy = relay.status !== 'stale';
          return send(req, res, healthy ? 200 : 503, {
            ok: healthy, status: healthy ? 'healthy' : 'degraded',
            checks: { backend: 'ok', database: 'ok', relay: relay.status }, relay
          });
        } catch {
          return send(req, res, 503, {
            ok: false, status: 'unhealthy',
            checks: { backend: 'ok', database: 'error', relay: 'unknown' }
          });
        }
      }

      if (req.method === "GET" && url.pathname === "/api/version") {
        try {
          const { execSync } = await import("node:child_process");
          
          let version = "v2.1.0";
          try {
            const pkg = JSON.parse(readFileSync(resolve(rootDir, "package.json"), "utf8"));
            if (pkg.version) version = `v${pkg.version}`;
          } catch {}

          const session = getSession(req);
          if (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin) {
            return send(req, res, 200, { ok: true, version });
          }

          let commitHash = /^[0-9a-f]{7,40}$/i.test(process.env.DEPLOY_COMMIT || '')
            ? process.env.DEPLOY_COMMIT.slice(0, 12)
            : '';
          let dateStr = "";
          let timeStr = "";

          try {
            if (!commitHash) commitHash = execSync('git rev-parse --short HEAD', { cwd: rootDir, encoding: 'utf8' }).trim();
          } catch {}
          let commitDate = process.env.DEPLOY_COMMIT_DATE || '';
          if (!commitDate) {
            try { commitDate = execSync('git log -1 --format=%cd --date=iso', { cwd: rootDir, encoding: 'utf8' }).trim(); } catch {}
          }
          const d = new Date(commitDate);
          if (commitHash && !Number.isNaN(d.getTime())) {
            dateStr = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
            timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace('.', ':') + ' WIB';
          }

          return send(req, res, 200, {
            ok: true,
            version,
            commit: commitHash,
            date: dateStr,
            time: timeStr,
            detail: commitHash ? `Update ${dateStr || 'tanggal tidak tersedia'}${timeStr ? `, ${timeStr}` : ''} (${commitHash})` : 'Commit tidak tersedia'
          });
        } catch {
          return send(req, res, 200, { ok: true, version: 'v2.1.0' });
        }
      }

      // === API: VERIFIKASI KARTU PELAJAR (DENGAN ENKRIPSI AES-256-GCM) ===
      if (req.method === "GET" && url.pathname === "/api/student/verify") {
        try {
          const token = url.searchParams.get("v") || url.searchParams.get("token");
          const rawNis = url.searchParams.get("nis");
          
          let targetNis = null;
          let isEncrypted = false;

          if (token) {
            const verification = verifyStudentCardToken(token);
            if (!verification.valid) {
              return send(req, res, 403, { 
                ok: false, 
                tampered: true,
                message: "Tanda tangan digital kartu tidak sah atau telah dimodifikasi." 
              });
            }
            targetNis = verification.nis;
            isEncrypted = true;
          } else if (rawNis) {
            // Jika ada yang mencoba menebak / mengganti NIS langsung di URL tanpa token terenkripsi:
            // Tolak akses publik langsung tanpa token untuk mencegah scraping & pengintipan data siswa
            return send(req, res, 403, {
              ok: false,
              tampered: true,
              message: "Akses Ditolak: Validasi kartu pelajar wajib menggunakan kode verifikasi QR Code terenkripsi resmi."
            });
          } else {
            return send(req, res, 400, { ok: false, message: "Parameter verifikasi tidak lengkap." });
          }

          const payload = await readMainPayload();
          let students = payload?.students || [];
          try {
            const dbStudents = await dbPool.query('SELECT payload FROM mst_students');
            if (dbStudents.rows.length > 0) students = dbStudents.rows.map(r => r.payload);
          } catch(e) {}
          
          if (!students || students.length === 0) return send(req, res, 404, { ok: false, message: "Data siswa tidak ditemukan" });
          
          const student = students.find(s => String(s.nis) === String(targetNis));
          if (student) {
            if (student.isActive === false || String(student.status || '').trim().toLowerCase() === 'nonaktif') {
              return send(req, res, 404, { ok: false, message: "Kartu pelajar ini sudah tidak aktif." });
            }
            // Kembalikan hanya allowlist kolom publik kartu pelajar (tidak mengekspos wa_ortu/nik/nisn/alamat)
            const safeStudent = {
              nis: student.nis || '',
              name: student.name || student.namaSiswa || student.nama || '',
              namaSiswa: student.namaSiswa || student.name || student.nama || '',
              class_name: student.class_name || student.kelas || '',
              kelas: student.kelas || student.class_name || '',
              major: student.major || student.jurusan || '',
              jurusan: student.jurusan || student.major || '',
              ttl: student.ttl || '',
              photo: student.photo || '',
              status: student.status || 'aktif',
            };
            send(req, res, 200, { 
              ok: true, 
              student: safeStudent, 
              school: payload?.school || {},
              verified: true,
              isEncrypted
            });
          } else {
            send(req, res, 404, { ok: false, message: "Siswa tidak ditemukan dalam database resmi sekolah." });
          }
        } catch (err) {
          console.error("Verify Error:", err);
          sendDatabaseError(req, res, err);
        }
        return;
      }

      // === API: AMBIL TOKEN TERENKRIPSI KARTU SISWA ===
      // SEC-03 FIX: Tambahkan autentikasi wajib sebelum generate card token.
      // Tanpa ini, siapapun bisa generate token kartu pelajar dengan NIS sembarang.
      if (req.method === "GET" && url.pathname === "/api/student/card-token") {
        const session = requireAuthenticated(req, res);
        if (!session) return;
        const nis = url.searchParams.get("nis");
        if (!nis) return send(req, res, 400, { ok: false, error: "NIS wajib diisi" });
        const callerRole = normalizeServerRole(session.role);
        if (callerRole === 'siswa') {
          const ownNis = String(session.username || session.id || '').trim().toLowerCase();
          if (!ownNis || ownNis !== String(nis).trim().toLowerCase()) {
            return send(req, res, 403, { ok: false, error: "Siswa hanya dapat membuat token kartu pelajar miliknya sendiri." });
          }
        }
        // Verifikasi bahwa siswa dengan NIS ini benar-benar ada di database
        try {
          const exists = await dbPool.query(
            "SELECT 1 FROM mst_students WHERE id = $1 OR id = $2 OR payload->>'nis' = $1 LIMIT 1",
            [String(nis).trim(), String(nis).trim().toLowerCase()]
          );
          if (exists.rows.length === 0) {
            return send(req, res, 404, { ok: false, error: "Siswa dengan NIS tersebut tidak ditemukan." });
          }
        } catch (e) {
          return send(req, res, 500, { ok: false, error: "Gagal memverifikasi NIS." });
        }
        const token = generateStudentCardToken(String(nis).trim());
        return send(req, res, 200, { ok: true, nis, token });
      }

    /* /api/data routes removed */

    /* /api/auth routes removed */

    
    /* /api/settings routes removed */

    if (req.method === "GET" && url.pathname === "/api/monitoring/pkl-students") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!dbPool) { send(req, res, 503, { ok: false, error: dbStatus.message }); return; }
      try {
        const sRole = String(session.role || '').toLowerCase().trim();
        const sSubrole = String(session.subrole || '').toLowerCase().trim();
        const sDivision = String(session.division || '').toLowerCase().trim();
        const isStudentSession = sRole === 'siswa';
        const isPklGlobalReader = Boolean(session.isSuperAdmin || session.isAdmin || session.isHubin) ||
          isAdminRole(session.role) ||
          isMonitoringAdmin(session.role) ||
          ['kepsek', 'kaprog', 'waka', 'hubin', 'waka_hubin', 'sekretaris_hubin', 'anggota_hubin'].includes(sRole) ||
          sSubrole.includes('hubin') ||
          sDivision === 'hubin';
        const isTeacherOnly = ['guru', 'teacher', 'pembimbing'].includes(sRole) && !isPklGlobalReader;
        if (!isStudentSession && !isPklGlobalReader && !isTeacherOnly) {
          return send(req, res, 403, { ok: false, error: "Akses daftar siswa PKL ditolak." });
        }

        const sessionNis = String(session.username || session.id || '').trim();
        const teacherCode = String(session.code || session.id || session.username || '').trim();
        if (isStudentSession && !sessionNis) {
          return send(req, res, 400, { ok: false, error: "NIS tidak tersedia pada sesi siswa." });
        }

        const queryParams = isStudentSession
          ? [sessionNis]
          : (isTeacherOnly ? [teacherCode] : []);
        const studentScope = isStudentSession
          ? 'WHERE p.nis = $1'
          : (isTeacherOnly ? 'WHERE p.teacher_code = $1' : '');
        const { rows } = await dbPool.query(`
          SELECT 
            p.nis, p.location_id, p.teacher_code, p.status as raw_status,
            CASE
              WHEN LOWER(COALESCE(p.status, '')) IN ('aktif', 'active')
                AND (p.start_date IS NULL OR p.start_date <= CURRENT_DATE)
                AND (p.end_date IS NULL OR p.end_date >= CURRENT_DATE) THEN 'aktif'
              WHEN LOWER(COALESCE(p.status, '')) IN ('aktif', 'active')
                AND p.end_date < CURRENT_DATE THEN 'selesai'
              WHEN LOWER(COALESCE(p.status, '')) IN ('aktif', 'active')
                AND p.start_date > CURRENT_DATE THEN 'belum_mulai'
              ELSE p.status
            END as status,
            p.location_update_count,
            TO_CHAR(p.start_date, 'YYYY-MM-DD') as start_date,
            TO_CHAR(p.end_date, 'YYYY-MM-DD') as end_date,
            COALESCE(s.payload->>'name', s.payload->>'nama', '') as name,
            COALESCE(s.payload->>'class_name', s.payload->>'kelas', '') as class_name,
            COALESCE(s.payload->>'jurusan', s.payload->>'major', '') as major,
            COALESCE(s.payload->>'photo', s.payload->>'foto', '') as photo_url,
            COALESCE(s.payload->>'ttl', '') as ttl,
            COALESCE(s.payload->>'nisn', '') as nisn,
            loc.nama_perusahaan as company_name,
            loc.alamat as company_address,
            loc.bidang as company_field,
            loc.telepon as company_phone,
            loc.lat, loc.lng,
            COALESCE(t.payload->>'name', t.payload->>'nama', '') as teacher_name,
            COUNT(l.id) FILTER (WHERE l.status = 'approved') as total_hadir,
            0 as total_izin,
            0 as total_sakit,
            0 as total_absen
          FROM pkl_students p
          LEFT JOIN mst_students s ON (p.nis = s.id OR p.nis = s.payload->>'nis')
          LEFT JOIN pkl_locations loc ON p.location_id = loc.id
          LEFT JOIN mst_teachers t ON (p.teacher_code = t.id OR p.teacher_code = t.payload->>'code')
          LEFT JOIN pkl_logbooks l ON p.nis = l.student_nis
          ${studentScope}
          GROUP BY p.nis, p.location_id, p.teacher_code, p.status, p.location_update_count, p.start_date, p.end_date, s.payload, loc.nama_perusahaan, loc.alamat, loc.bidang, loc.telepon, loc.lat, loc.lng, t.payload
          ORDER BY class_name ASC, p.nis ASC
        `, queryParams);

        const settingsResult = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings' LIMIT 1").catch(() => ({ rows: [] }));
        const pklSettings = settingsResult.rows?.[0]?.data
          ? (typeof settingsResult.rows[0].data === 'string' ? JSON.parse(settingsResult.rows[0].data) : settingsResult.rows[0].data)
          : {};
        const todayJkt = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
        // Gabungkan statistik kehadiran real dari kedisiplinan_absensi (check-in PKL + izin/sakit/alpa)
        const nisList = rows.map(r => String(r.nis || '').trim()).filter(Boolean);
        const absMap = new Map();
        if (nisList.length > 0) {
          try {
            const absRes = await dbPool.query(
              `SELECT siswa_nis,
                      TO_CHAR(tanggal, 'YYYY-MM-DD') AS tanggal_str,
                      UPPER(COALESCE(status, '')) AS st
               FROM kedisiplinan_absensi
               WHERE siswa_nis = ANY($1::text[])
                 AND (approval_status = 'approved' OR approval_status IS NULL)`,
              [nisList]
            );
            for (const r of absRes.rows) {
              const key = String(r.siswa_nis || '').trim();
              const arr = absMap.get(key) || [];
              arr.push(r);
              absMap.set(key, arr);
            }
          } catch {}
        }

        for (const row of rows) {
          const effectiveStart = row.start_date || pklSettings.startDate || null;
          const effectiveEnd = row.end_date || pklSettings.endDate || null;

          const studentAbs = absMap.get(String(row.nis || '').trim()) || [];
          let checkinHadir = 0;
          let totalIzin = 0;
          let totalSakit = 0;
          let totalAbsen = 0;
          for (const entry of studentAbs) {
            if (effectiveStart && entry.tanggal_str < effectiveStart) continue;
            if (effectiveEnd && entry.tanggal_str > effectiveEnd) continue;
            if (entry.st.includes('HADIR') || entry.st.includes('TERLAMBAT')) checkinHadir += 1;
            else if (entry.st.includes('IZIN') || entry.st.includes('DISPENSASI')) totalIzin += 1;
            else if (entry.st.includes('SAKIT')) totalSakit += 1;
            else if (entry.st.includes('ALPA') || entry.st.includes('ALPHA')) totalAbsen += 1;
          }
          row.total_hadir = Math.max(Number(row.total_hadir || 0), checkinHadir);
          row.total_izin = totalIzin;
          row.total_sakit = totalSakit;
          row.total_absen = totalAbsen;

          if (!['aktif', 'active'].includes(String(row.raw_status || '').toLowerCase())) continue;
          if (effectiveStart && todayJkt < effectiveStart) row.status = 'belum_mulai';
          else if (effectiveEnd && todayJkt > effectiveEnd) row.status = 'selesai';
          else row.status = 'aktif';
        }
        
        send(req, res, 200, { ok: true, data: rows });
      } catch (err) {
        if (err.code === "42P01") send(req, res, 200, { ok: true, data: [] });
        else sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/monitoring/pkl-students/bulk") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const sRole = String(session.role || "").toLowerCase().trim();
      const sSubrole = String(session.subrole || "").toLowerCase().trim();
      const sDivision = String(session.division || "").toLowerCase().trim();
      const isHubinWriter = sRole !== "kepsek" && sRole !== "kaprog" && sRole !== "anggota_hubin" && sSubrole !== "anggota_hubin" && (
        Boolean(session.isSuperAdmin) || Boolean(session.isAdmin) ||
        isAdminRole(session.role) ||
        ["waka_hubin", "hubin", "sekretaris_hubin"].includes(sRole) ||
        ["waka_hubin", "sekretaris_hubin", "hubin"].includes(sSubrole) ||
        (sRole === "waka" && sDivision === "hubin") ||
        Boolean(session.isHubin)
      );
      if (!isHubinWriter) {
        return send(req, res, 403, { ok: false, error: "Hanya admin atau tim hubin berwenang yang diizinkan." });
      }
      if (!dbPool) { send(req, res, 503, { ok: false, error: dbStatus.message }); return; }
      const body = await readJsonBody(req);
      const updates = Array.isArray(body.updates) ? body.updates : [];
      const client = await dbPool.connect();
      try {
        await client.query("BEGIN");
        for (const u of updates) {
          const nis = String(u?.nis || "").trim();
          if (!nis) continue;
          const hasLoc = Object.prototype.hasOwnProperty.call(u, "location_id");
          const hasTeacher = Object.prototype.hasOwnProperty.call(u, "teacher_code");
          const hasStatus = Object.prototype.hasOwnProperty.call(u, "status") && Boolean(u.status);
          await client.query(`
            INSERT INTO pkl_students (nis, location_id, teacher_code, start_date, end_date, status)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (nis) DO UPDATE SET
              location_id = CASE WHEN $7::boolean THEN EXCLUDED.location_id ELSE pkl_students.location_id END,
              teacher_code = CASE WHEN $8::boolean THEN EXCLUDED.teacher_code ELSE pkl_students.teacher_code END,
              start_date = COALESCE(EXCLUDED.start_date, pkl_students.start_date),
              end_date = COALESCE(EXCLUDED.end_date, pkl_students.end_date),
              status = CASE WHEN $9::boolean THEN EXCLUDED.status ELSE pkl_students.status END,
              created_at = CURRENT_TIMESTAMP
          `, [
            nis,
            hasLoc ? (u.location_id || null) : null,
            hasTeacher ? (u.teacher_code || null) : null,
            u.start_date || null,
            u.end_date || null,
            hasStatus ? u.status : "aktif",
            hasLoc,
            hasTeacher,
            hasStatus
          ]);
        }
        await client.query("COMMIT");
        send(req, res, 200, { ok: true });
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        sendDatabaseError(req, res, err);
      } finally {
        client.release();
      }
      return;
    }

    // ── BUG-01 FIX: GET Absensi Kalender Siswa ─────────────────────
    // ── BULK ATTENDANCE REMARKS ROUTES ───────────────────────────────────────────────
    // POST /api/monitoring/absensi/bulk-remark - Admin membuat keterangan absensi massal
    if (req.method === "POST" && url.pathname === "/api/monitoring/absensi/bulk-remark") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const sRole = normalizeServerRole(session.role);
      const subrole = String(session.subrole || '').toLowerCase().trim();
      const div = String(session.division || '').toLowerCase().trim();
      const isKesiswaan = Boolean(session.isKesiswaan) || sRole === 'kesiswaan' || sRole === 'waka_kesiswaan' || subrole.includes('kesiswaan') || subrole.includes('osis') || div === 'kesiswaan' || div === 'osis';
      const isBK = Boolean(session.isBK || session.isBPBK) || sRole === 'bpbk' || sRole === 'bk' || subrole.includes('bk') || subrole.includes('bpbk') || div.includes('bk');
      const canCreateRemark = ['admin', 'superadmin', 'kepsek', 'tu', 'tata_usaha'].includes(sRole) || isKesiswaan || isBK || Boolean(session.isSuperAdmin) || Boolean(session.isAdmin);
      if (!canCreateRemark) {
        return send(req, res, 403, { ok: false, error: 'Akses ditolak: Hanya Tim Kesiswaan/BK atau Admin yang berhak membuat keterangan massal.' });
      }
      try {
        const body = await readJsonBody(req);
        const { date, dateEnd, keterangan, targetClasses, label, createdBy } = body;

        if (!date || !keterangan) {
          return send(req, res, 400, { ok: false, error: 'Parameter date dan keterangan wajib diisi.' });
        }

        const remarksRes = await dbPool.query(
          "SELECT data FROM app_data WHERE store_key = 'bulk_attendance_remarks'"
        ).catch(() => ({ rows: [] }));

        let remarks = [];
        if (remarksRes.rows.length > 0 && remarksRes.rows[0].data) {
          remarks = typeof remarksRes.rows[0].data === 'string' ? JSON.parse(remarksRes.rows[0].data) : (remarksRes.rows[0].data || []);
        }

        const newRemark = {
          id: 'br-' + Date.now(),
          date,
          dateEnd: dateEnd || date,
          keterangan: String(keterangan).trim(),
          label: String(label || keterangan).trim(),
          targetClasses: Array.isArray(targetClasses) ? targetClasses : (targetClasses ? [targetClasses] : []),
          createdBy: createdBy || session.username,
          createdAt: new Date().toISOString(),
        };
        remarks = [newRemark, ...remarks.filter(r => r.id !== newRemark.id)].slice(0, 500);

        await dbPool.query(
          "INSERT INTO app_data (store_key, data) VALUES ('bulk_attendance_remarks', $1) ON CONFLICT (store_key) DO UPDATE SET data = $1",
          [JSON.stringify(remarks)]
        );

        if (global._matrixCache) global._matrixCache = {};
        await logAudit(dbPool, session, req, 'BULK_ATTENDANCE_REMARK', 'attendance',
          'Keterangan massal: ' + keterangan + ' untuk ' + (Array.isArray(targetClasses) ? targetClasses.join(', ') : 'semua') + ' pada ' + date);

        return send(req, res, 200, { ok: true, data: newRemark, message: 'Keterangan massal berhasil disimpan.' });
      } catch (err) {
        console.error('[bulk-remark POST]', err);
        return sendDatabaseError(req, res, err);
      }
    }

    // GET /api/monitoring/absensi/bulk-remark - Ambil semua keterangan massal
    if (req.method === "GET" && url.pathname === "/api/monitoring/absensi/bulk-remark") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const remarksRes = await dbPool.query(
          "SELECT data FROM app_data WHERE store_key = 'bulk_attendance_remarks'"
        ).catch(() => ({ rows: [] }));

        let remarks = [];
        if (remarksRes.rows.length > 0 && remarksRes.rows[0].data) {
          remarks = typeof remarksRes.rows[0].data === 'string' ? JSON.parse(remarksRes.rows[0].data) : (remarksRes.rows[0].data || []);
        }

        const fromDate = url.searchParams.get('from');
        const toDate = url.searchParams.get('to');
        if (fromDate) remarks = remarks.filter(r => r.date >= fromDate);
        if (toDate) remarks = remarks.filter(r => (r.dateEnd || r.date) <= toDate);

        return send(req, res, 200, { ok: true, data: remarks });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }

    // DELETE /api/monitoring/absensi/bulk-remark/:id - Hapus keterangan massal
    if (req.method === "DELETE" && url.pathname.startsWith("/api/monitoring/absensi/bulk-remark/")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const sRole = normalizeServerRole(session.role);
      const subrole = String(session.subrole || '').toLowerCase().trim();
      const div = String(session.division || '').toLowerCase().trim();
      const isKesiswaan = Boolean(session.isKesiswaan) || sRole === 'kesiswaan' || sRole === 'waka_kesiswaan' || subrole.includes('kesiswaan') || subrole.includes('osis') || div === 'kesiswaan' || div === 'osis';
      const isBK = Boolean(session.isBK || session.isBPBK) || sRole === 'bpbk' || sRole === 'bk' || subrole.includes('bk') || subrole.includes('bpbk') || div.includes('bk');
      const canDeleteRemark = ['admin', 'superadmin', 'kepsek', 'tu', 'tata_usaha'].includes(sRole) ||
        isKesiswaan || isBK || Boolean(session.isSuperAdmin) || Boolean(session.isAdmin);
      if (!canDeleteRemark) {
        return send(req, res, 403, { ok: false, error: 'Akses ditolak: Hanya Tim Kesiswaan/BK atau Admin yang berhak menghapus keterangan massal.' });
      }
      try {
        const remarkId = url.pathname.split('/').pop();
        const remarksRes = await dbPool.query(
          "SELECT data FROM app_data WHERE store_key = 'bulk_attendance_remarks'"
        ).catch(() => ({ rows: [] }));
        let remarks = [];
        if (remarksRes.rows.length > 0 && remarksRes.rows[0].data) {
          remarks = typeof remarksRes.rows[0].data === 'string' ? JSON.parse(remarksRes.rows[0].data) : (remarksRes.rows[0].data || []);
        }
        remarks = remarks.filter(r => r.id !== remarkId);
        await dbPool.query(
          "INSERT INTO app_data (store_key, data) VALUES ('bulk_attendance_remarks', $1) ON CONFLICT (store_key) DO UPDATE SET data = $1",
          [JSON.stringify(remarks)]
        );
        if (global._matrixCache) global._matrixCache = {};
        return send(req, res, 200, { ok: true, message: 'Keterangan massal dihapus.' });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }

    // GET /api/attendance/presets - Ambil pilihan preset keterangan massal & catatan/kegiatan presensi
    if (req.method === "GET" && url.pathname === "/api/attendance/presets") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const presetsRes = await dbPool.query(
          "SELECT data FROM app_data WHERE store_key = 'attendance_custom_presets' LIMIT 1"
        ).catch(() => ({ rows: [] }));

        let presetsData = {};
        if (presetsRes.rows.length > 0 && presetsRes.rows[0].data) {
          presetsData = typeof presetsRes.rows[0].data === 'string'
            ? JSON.parse(presetsRes.rows[0].data)
            : presetsRes.rows[0].data;
        }

        return send(req, res, 200, {
          ok: true,
          bulkRemarkPresets: presetsData.bulkRemarkPresets || null,
          studentAttendanceNotes: presetsData.studentAttendanceNotes || null
        });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }

    // POST /api/attendance/presets - Simpan pilihan preset (HANYA SUPER ADMIN)
    if (req.method === "POST" && url.pathname === "/api/attendance/presets") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      const sRole = normalizeServerRole(session.role);
      const isSuper = isAdminRole(session.role) || sRole === 'admin' || sRole === 'superadmin' || Boolean(session.isSuperAdmin) || Boolean(session.isAdmin);
      if (!isSuper) {
        return send(req, res, 403, { ok: false, error: 'Hanya Super Admin yang dapat mengubah template pilihan dan catatan presensi.' });
      }
      try {
        const body = await readJsonBody(req);
        const { bulkRemarkPresets, studentAttendanceNotes } = body;

        const presetsRes = await dbPool.query(
          "SELECT data FROM app_data WHERE store_key = 'attendance_custom_presets' LIMIT 1"
        ).catch(() => ({ rows: [] }));

        let existing = {};
        if (presetsRes.rows.length > 0 && presetsRes.rows[0].data) {
          existing = typeof presetsRes.rows[0].data === 'string'
            ? JSON.parse(presetsRes.rows[0].data)
            : presetsRes.rows[0].data;
        }

        const updated = {
          ...existing,
          ...(bulkRemarkPresets !== undefined ? { bulkRemarkPresets } : {}),
          ...(studentAttendanceNotes !== undefined ? { studentAttendanceNotes } : {}),
          updatedAt: new Date().toISOString(),
          updatedBy: session.username || 'Super Admin'
        };

        await dbPool.query(
          "INSERT INTO app_data (store_key, data) VALUES ('attendance_custom_presets', $1) ON CONFLICT (store_key) DO UPDATE SET data = $1",
          [JSON.stringify(updated)]
        );

        await logAudit(dbPool, session, req, 'UPDATE_ATTENDANCE_PRESETS', 'attendance', 'Super Admin memperbarui pilihan preset dan catatan absensi');

        return send(req, res, 200, {
          ok: true,
          message: 'Pilihan preset dan catatan absensi berhasil diperbarui oleh Super Admin.',
          data: updated
        });
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }

    if (req.method === "GET" && url.pathname === "/api/monitoring/absensi/siswa") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!dbPool) { send(req, res, 503, { ok: false, error: dbStatus.message }); return; }
      try {
        const sessionNis = String(session.username || session.id || '').trim();
        const requestedNis = url.searchParams.get("nis");
        const nis = String(session.role || '').toLowerCase() === 'siswa'
          ? sessionNis
          : (requestedNis || sessionNis);
        const month = parseInt(url.searchParams.get("month") || new Date().getMonth() + 1);
        const year = parseInt(url.searchParams.get("year") || new Date().getFullYear());

        if (!nis) return send(req, res, 400, { ok: false, error: "Parameter NIS diperlukan." });

        const daysInMonth = new Date(year, month, 0).getDate();

        const { rows: placementRows } = await dbPool.query(
          `SELECT status, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date
           FROM pkl_students
           WHERE nis = $1
           LIMIT 1`,
          [String(nis)]
        ).catch(() => ({ rows: [] }));
        const placement = placementRows[0] || null;
        const pklSettingsResult = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings' LIMIT 1").catch(() => ({ rows: [] }));
        const attendancePklSettings = pklSettingsResult.rows?.[0]?.data
          ? (typeof pklSettingsResult.rows[0].data === 'string' ? JSON.parse(pklSettingsResult.rows[0].data) : pklSettingsResult.rows[0].data)
          : {};
        const todayAttendanceDate = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });

        // Ambil data absensi dari kedisiplinan_absensi (izin/sakit/alpa)
        const { rows: manualRows } = await dbPool.query(
          `SELECT TO_CHAR(tanggal, 'YYYY-MM-DD') as tanggal, status, keterangan, pelapor_nama,
                  TO_CHAR(created_at, 'HH24:MI') as recorded_time
           FROM kedisiplinan_absensi
           WHERE siswa_nis = $1 AND EXTRACT(MONTH FROM tanggal) = $2 AND EXTRACT(YEAR FROM tanggal) = $3
             AND (approval_status = 'approved' OR approval_status IS NULL)
           ORDER BY created_at ASC`,
          [String(nis), month, year]
        );

        // Cocokkan NIS mesin 8 digit hanya bila suffix-nya unik di master siswa.
        let machineNis = null;
        if (/^\d{9}$/.test(String(nis))) {
          const candidate = String(nis).slice(1);
          const resolveNis = await loadNisResolver(dbPool);
          if (resolveNis(candidate) === String(nis)) machineNis = candidate;
        }

        // Ambil data hadir dari hikvision_logs (siswa tap mesin)
        const { rows: hikRows } = await dbPool.query(
          `SELECT TO_CHAR(hl.timestamp, 'YYYY-MM-DD HH24:MI:SS') AS time_str,
                  hd.location AS device_location
           FROM hikvision_logs hl
           LEFT JOIN hikvision_devices hd ON hl.device_id = hd.id
           WHERE (hl.employee_id = $1 OR ($2::text IS NOT NULL AND hl.employee_id = $2))
             AND hl.timestamp >= $3::date AND hl.timestamp < $4::date
             AND hl.event_type ~ '^[0-9]+-(38|75|104)$'
           ORDER BY hl.timestamp ASC`,
          [String(nis), machineNis, `${year}-${String(month).padStart(2, '0')}-01`,
            month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`]
        );

        // Gunakan konfigurasi jam yang sama dengan matriks admin, termasuk jadwal Jumat dan kampus.
        let attendanceConfig = {};
        try {
          const confRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config' LIMIT 1");
          if (confRes.rowCount > 0 && confRes.rows[0].data) {
            attendanceConfig = (typeof confRes.rows[0].data === 'string' ? JSON.parse(confRes.rows[0].data) : confRes.rows[0].data) || {};
          }
        } catch (e) {}

        // Ambil data siswa untuk mengetahui kelas (misal: XII TKJ 1, X TKJ 3)
        let studentClass = '';
        try {
          const sRes = await dbPool.query(
            "SELECT payload FROM mst_students WHERE id = $1 OR id = $2 OR payload->>'nis' = $1 LIMIT 1",
            [String(nis), String(nis).toLowerCase()]
          );
          if (sRes.rowCount > 0) {
            const p = typeof sRes.rows[0].payload === 'string' ? JSON.parse(sRes.rows[0].payload) : sRes.rows[0].payload;
            studentClass = p.class_name || p.kelas || '';
          }
        } catch {}

        // Ambil keterangan massal & kalender akademik dari app_data
        let bulkRemarks = [];
        let academicCalendar = [];
        let calendarCategories = [];
        try {
          const [bRes, mRes] = await Promise.all([
            dbPool.query("SELECT data FROM app_data WHERE store_key = 'bulk_attendance_remarks' LIMIT 1").catch(() => ({ rows: [] })),
            dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store' LIMIT 1").catch(() => ({ rows: [] }))
          ]);
          if (bRes.rows?.[0]?.data) {
            bulkRemarks = typeof bRes.rows[0].data === 'string' ? JSON.parse(bRes.rows[0].data) : (bRes.rows[0].data || []);
          }
          if (mRes.rows?.[0]?.data) {
            const mData = typeof mRes.rows[0].data === 'string' ? JSON.parse(mRes.rows[0].data) : (mRes.rows[0].data || {});
            academicCalendar = mData.academicCalendar || [];
            calendarCategories = mData.calendarCategories || [];
          }
        } catch {}

        const manualMap = {};
        for (const r of manualRows) {
          if (!manualMap[r.tanggal]) manualMap[r.tanggal] = [];
          manualMap[r.tanggal].push(r);
        }
        const hikMap = groupStudentBiometricLogs(hikRows, attendanceConfig, studentClass);
        const records = {};
        let hadir = 0, terlambat = 0, izinSakit = 0, alpa = 0;

        for (let day = 1; day <= daysInMonth; day++) {
          const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const hik = hikMap[dateStr];
          const manualEntries = manualMap[dateStr] || [];
          const manualExcuse = manualEntries.find(entry => /IZIN|SAKIT|ALPA/i.test(String(entry.status || '')));
          if (manualExcuse) {
            const status = String(manualExcuse.status || '').toUpperCase();
            if (status.includes('IZIN') || status.includes('SAKIT')) {
              records[dateStr] = { status: 'Izin/Sakit', isIzin: true, source: 'Keterangan Sekolah' };
              izinSakit++;
            } else {
              records[dateStr] = { status: 'Alpa', isAlpa: true, source: 'Keterangan Sekolah' };
              alpa++;
            }
            continue;
          }

          const selfCheckins = manualEntries.filter(entry =>
            /^Absen\s+(masuk|pulang)\s+via\b/i.test(String(entry.keterangan || '')) &&
            entry.pelapor_nama === 'Siswa (Self-checkin)');
          const selfCheckinIn = selfCheckins.find(entry => /Absen\s+masuk/i.test(String(entry.keterangan || '')));
          const selfCheckinOut = selfCheckins.find(entry => /Absen\s+pulang/i.test(String(entry.keterangan || '')));
          const hasSelfCheckin = Boolean(selfCheckinIn || selfCheckinOut);
          const usePklAttendance = usesPklAttendanceOnDate({
            date: dateStr, today: todayAttendanceDate, placement, settings: attendancePklSettings,
            hasPklCheckin: selfCheckins.length > 0
          });

          // Cek Keterangan Massal Absensi (misal: Hari Kamis X TKJ 3 libur karena Lab digunakan ujian TKA)
          const matchedBulkRemark = bulkRemarks.find(br => {
            const rStart = br.date;
            const rEnd = br.dateEnd || br.date;
            if (dateStr < rStart || dateStr > rEnd) return false;
            if (!br.targetClasses || br.targetClasses.length === 0) return true;
            return br.targetClasses.some(tc => {
              const tcClean = String(tc).trim().toLowerCase();
              const scClean = String(studentClass || '').trim().toLowerCase();
              if (!tcClean || tcClean === 'semua' || tcClean === 'all' || !scClean) return true;
              if (scClean === tcClean) return true;
              if (tcClean === 'xii' || tcClean === '12') return scClean.startsWith('xii ') || scClean.startsWith('12 ') || scClean === 'xii' || scClean === '12';
              if (tcClean === 'xi' || tcClean === '11') return scClean.startsWith('xi ') || scClean.startsWith('11 ') || scClean === 'xi' || scClean === '11';
              if (tcClean === 'x' || tcClean === '10') return scClean.startsWith('x ') || scClean.startsWith('10 ') || scClean === 'x' || scClean === '10';
              if (scClean.startsWith(tcClean + ' ') || scClean.startsWith(tcClean + '-')) return true;
              const normStr = (s) => s.replace(/^10(?=\s|[a-z]|$)/i, 'x').replace(/^11(?=\s|[a-z]|$)/i, 'xi').replace(/^12(?=\s|[a-z]|$)/i, 'xii').replace(/[\s\-_]/g, '');
              const sNorm = normStr(scClean);
              const tcNorm = normStr(tcClean);
              if (sNorm === tcNorm || sNorm.startsWith(tcNorm)) return true;
              return scClean.split(/\s+/).includes(tcClean);
            });
          });

          if (matchedBulkRemark && !hik && !(usePklAttendance && hasSelfCheckin)) {
            records[dateStr] = {
              status: matchedBulkRemark.label || 'Libur Khusus',
              isLibur: true,
              isExempt: true,
              keterangan: matchedBulkRemark.keterangan || 'Keterangan Khusus Sekolah'
            };
            continue;
          }

          const matchedCal = academicCalendar.find(event => {
            const start = String(event.dateStart || event.date || '').slice(0, 10);
            const end = String(event.dateEnd || start).slice(0, 10);
            return start && dateStr >= start && dateStr <= end &&
              calendarEventAppliesToClass({ ...event, _matchDate: dateStr }, studentClass) &&
              classifyAcademicEvent(event, calendarCategories).exemptAttendance;
          });

          if (matchedCal && !hik && !(usePklAttendance && hasSelfCheckin)) {
            records[dateStr] = {
              status: matchedCal.exemptLabel || matchedCal.title || 'Libur',
              isLibur: true,
              isExempt: true,
              keterangan: matchedCal.description || matchedCal.title
            };
            continue;
          }

          const isWeekend = isAcademicWeekend(dateStr);
          if (isWeekend && !hik && !(usePklAttendance && hasSelfCheckin)) {
            records[dateStr] = { status: 'Libur Akhir Pekan', isLibur: true };
            continue;
          }

          if (hik && (matchedBulkRemark || matchedCal || isWeekend) && !(usePklAttendance && hasSelfCheckin)) {
            records[dateStr] = {
              status: 'Hadir (Hari Libur)', isHadir: true,
              timeIn: (hik.time_in || hik.time_out)?.slice(0, 5) || null,
              timeOut: hik.time_out?.slice(0, 5) || null,
              source: 'Fingerprint Sekolah'
            };
            hadir++;
            continue;
          }

          if (usePklAttendance && hasSelfCheckin) {
            const checkinTime = entry => String(entry?.keterangan || '').match(/\bpukul (\d{2}:\d{2})\b/i)?.[1] || entry?.recorded_time || null;
            const timeIn = checkinTime(selfCheckinIn);
            const inlinePulangTime = String(selfCheckinIn?.keterangan || '').match(/\bPulang pukul (\d{2}:\d{2})\b/i)?.[1] || null;
            const timeOut = inlinePulangTime || checkinTime(selfCheckinOut);
            if (!timeIn && timeOut) {
              records[dateStr] = { status: 'Hadir PKL (Tanpa Check-in Masuk)', isHadir: true, timeIn: null, timeOut, source: 'Presensi PKL' };
              hadir++;
              continue;
            }
            const isLate = selfCheckinIn?.status === 'Terlambat';
            records[dateStr] = {
              status: isLate ? 'Terlambat' : 'Tepat Waktu',
              ...(isLate ? { isLate: true } : { isHadir: true }),
              timeIn,
              timeOut,
              source: 'Presensi PKL'
            };
            if (isLate) terlambat++; else hadir++;
          } else if (!usePklAttendance && hik) {
            const timeIn = hik.time_in?.slice(0, 5) || '';
            if (!timeIn && hik.time_out) {
              records[dateStr] = {
                status: 'Hadir (Tanpa Scan Masuk)',
                isHadir: true,
                timeIn: null,
                timeOut: hik.time_out.slice(0, 5),
                source: 'Fingerprint Sekolah'
              };
              hadir++;
              continue;
            }
            const isLate = hik.time_in > `${hik.masuk_late}:00`;
            if (isLate) {
              records[dateStr] = { status: 'Terlambat', isLate: true, timeIn, timeOut: hik.time_out?.slice(0, 5) || null, source: 'Fingerprint Sekolah' };
              terlambat++;
            } else {
              records[dateStr] = { status: 'Tepat Waktu', isHadir: true, timeIn, timeOut: hik.time_out?.slice(0, 5) || null, source: 'Fingerprint Sekolah' };
              hadir++;
            }
          }
        }

        send(req, res, 200, {
          ok: true,
          data: {
            records,
            summary: { hadir, terlambat, izinSakit, alpa },
            attendanceMode: isActivePklAttendanceDate(todayAttendanceDate, placement, attendancePklSettings) ? 'pkl' : 'school'
          },
          daysInMonth
        });
      } catch (err) {
        console.error("[Absensi Siswa] Error:", err);
        sendDatabaseError(req, res, err);
      }
      return;
    }

    // ── BUG-01 FIX: POST Check-in Absensi PKL Siswa ────────────────
    if (req.method === "POST" && url.pathname === "/api/monitoring/absensi/checkin") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || "").toLowerCase() !== "siswa") return send(req, res, 403, { ok: false, error: "Hanya siswa yang dapat melakukan absensi." });
      if (!dbPool) { send(req, res, 503, { ok: false, error: dbStatus.message }); return; }
      try {
        const body = await readJsonBody(req);
        const nis = String(session.username || session.id || "").trim();
        const type = body.type === 'pulang' ? 'pulang' : 'masuk';
        const method = body.method || 'GPS';
        const hasClientCoords = body.lat !== null && body.lat !== undefined && body.lat !== '' &&
          body.lng !== null && body.lng !== undefined && body.lng !== '';
        const lat = hasClientCoords ? Number(body.lat) : NaN;
        const lng = hasClientCoords ? Number(body.lng) : NaN;
        const nowJkt = new Date(Date.now() + 7 * 60 * 60 * 1000);
        const todayStr = nowJkt.toISOString().slice(0, 10);
        const timeStr = nowJkt.toISOString().slice(11, 16);

        // Validasi: pastikan siswa terdaftar PKL aktif di lokasi terverifikasi & aktif
        const { rows: pklRows } = await dbPool.query(
          `SELECT ps.nis, ps.status,
                  TO_CHAR(ps.start_date, 'YYYY-MM-DD') AS start_date_str,
                  TO_CHAR(ps.end_date, 'YYYY-MM-DD') AS end_date_str,
                  loc.lat AS company_lat, loc.lng AS company_lng
           FROM pkl_students ps
           JOIN pkl_locations loc ON loc.id = ps.location_id
           WHERE ps.nis = $1
             AND LOWER(COALESCE(ps.status, '')) IN ('aktif', 'active')
             AND loc.verified = true
             AND LOWER(COALESCE(loc.status, '')) = 'aktif'`,
          [nis]
        );
        if (pklRows.length === 0) {
          return send(req, res, 400, { ok: false, error: "Anda belum terdaftar sebagai peserta PKL aktif." });
        }

        let pklSettings = { radiusMeters: 150, metode: { gps: true } };
        try {
          const settingsRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings' LIMIT 1");
          if (settingsRes.rowCount > 0) {
            const saved = typeof settingsRes.rows[0].data === 'string'
              ? JSON.parse(settingsRes.rows[0].data)
              : settingsRes.rows[0].data;
            pklSettings = { ...pklSettings, ...(saved || {}) };
          }
        } catch {}

        const effectiveStartDate = pklRows[0].start_date_str || (pklSettings.startDate ? String(pklSettings.startDate).slice(0, 10) : null);
        const effectiveEndDate = pklRows[0].end_date_str || (pklSettings.endDate ? String(pklSettings.endDate).slice(0, 10) : null);
        if ((effectiveStartDate && todayStr < effectiveStartDate)
          || (effectiveEndDate && todayStr > effectiveEndDate)) {
          return send(req, res, 400, { ok: false, error: "Periode PKL Anda tidak sedang aktif. Gunakan fingerprint sekolah untuk presensi." });
        }

        if (pklSettings.metode?.gps !== false) {
          const rawCompanyLat = pklRows[0].company_lat;
          const rawCompanyLng = pklRows[0].company_lng;
          const hasCompanyCoords = rawCompanyLat !== null && rawCompanyLat !== undefined && rawCompanyLat !== '' &&
            rawCompanyLng !== null && rawCompanyLng !== undefined && rawCompanyLng !== '';
          const companyLat = hasCompanyCoords ? Number(rawCompanyLat) : NaN;
          const companyLng = hasCompanyCoords ? Number(rawCompanyLng) : NaN;
          if (![lat, lng, companyLat, companyLng].every(Number.isFinite)) {
            return send(req, res, 400, { ok: false, error: "Koordinat GPS siswa atau perusahaan belum valid." });
          }
          const toRad = value => (value * Math.PI) / 180;
          const deltaLat = toRad(companyLat - lat);
          const deltaLng = toRad(companyLng - lng);
          const haversine = Math.sin(deltaLat / 2) ** 2
            + Math.cos(toRad(lat)) * Math.cos(toRad(companyLat)) * Math.sin(deltaLng / 2) ** 2;
          const distance = Math.round(6371e3 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine)));
          const allowedRadius = Math.max(10, Number(pklSettings.radiusMeters) || 150);
          if (distance > allowedRadius) {
            return send(req, res, 400, {
              ok: false,
              error: `Posisi Anda ${distance} meter dari tempat PKL, melewati radius ${allowedRadius} meter.`
            });
          }
        }

        const hasSelfie = typeof body.selfiePhoto === 'string' && body.selfiePhoto.length > 50;
        if (pklSettings.metode?.selfie === true && !hasSelfie) {
          return send(req, res, 400, { ok: false, error: "Foto selfie wajib dilampirkan untuk absensi PKL." });
        }

        // Hierarki Status Kehadiran: Izin/Sakit/Dispensasi resmi tidak boleh ditimpa check-in hadir
        const { rows: excuseRows } = await dbPool.query(
          `SELECT id, status FROM kedisiplinan_absensi
           WHERE siswa_nis = $1 AND tanggal = $2
             AND (approval_status = 'approved' OR approval_status IS NULL)
             AND UPPER(COALESCE(status, '')) ~ '(IZIN|SAKIT|DISPENSASI)'
           LIMIT 1`,
          [nis, todayStr]
        );
        if (excuseRows.length > 0) {
          return send(req, res, 409, {
            ok: false,
            error: `Anda sudah tercatat ${excuseRows[0].status} resmi hari ini sehingga tidak perlu melakukan check-in PKL.`
          });
        }

        // Ambil catatan check-in PKL hari ini (mencegah double checkin & pulang sebelum masuk)
        const { rows: todayRecords } = await dbPool.query(
          `SELECT id, status, keterangan FROM kedisiplinan_absensi
           WHERE siswa_nis = $1 AND tanggal = $2
             AND (pelapor_nama = 'Siswa (Self-checkin)' OR keterangan LIKE 'Absen masuk%')
           ORDER BY id ASC`,
          [nis, todayStr]
        );
        const masukRecord = todayRecords.find(r => /Absen masuk/i.test(String(r.keterangan || '')));
        const pulangAlready = todayRecords.some(r => /Absen pulang|Pulang pukul/i.test(String(r.keterangan || '')));

        if (type === 'masuk' && masukRecord) {
          return send(req, res, 409, { ok: false, error: "Anda sudah melakukan absen masuk hari ini." });
        }
        if (type === 'pulang') {
          if (!masukRecord) {
            return send(req, res, 400, { ok: false, error: "Silakan lakukan absen masuk terlebih dahulu sebelum absen pulang." });
          }
          if (pulangAlready) {
            return send(req, res, 409, { ok: false, error: "Anda sudah melakukan absen pulang hari ini." });
          }
          const pulangNote = `${masukRecord.keterangan} | Pulang pukul ${timeStr}${Number.isFinite(lat) ? ` (GPS: ${lat},${lng})` : ''}${hasSelfie ? ' [Selfie]' : ''}`;
          const updated = await dbPool.query(
            `UPDATE kedisiplinan_absensi SET keterangan = $1 WHERE id = $2 AND keterangan = $3`,
            [pulangNote, masukRecord.id, masukRecord.keterangan]
          );
          if (!updated.rowCount) return send(req, res, 409, { ok: false, error: "Catatan absensi berubah. Muat ulang riwayat absensi." });
          await logAudit(dbPool, session, req, "CHECKIN_ABSENSI", "kedisiplinan_absensi",
            `Siswa ${nis} absen pulang via ${method} pada ${todayStr} ${timeStr} | Status harian tetap: ${masukRecord.status}`);
          send(req, res, 200, { ok: true, status: masukRecord.status, time: timeStr, type, message: "Absen pulang berhasil dicatat." });
          return;
        }

        // Tentukan batas keterlambatan: prioritaskan jamMasuk + toleransi PKL, fallback ke config sekolah
        let status = 'Hadir';
        let masukLate = "08:30";
        if (pklSettings.jamMasuk && /^\d{2}:\d{2}$/.test(String(pklSettings.jamMasuk))) {
          const [h, m] = String(pklSettings.jamMasuk).split(':').map(Number);
          const tol = Math.max(0, Number(pklSettings.toleransi) || 0);
          const totalMin = h * 60 + m + tol;
          const lateH = String(Math.min(23, Math.floor(totalMin / 60))).padStart(2, '0');
          const lateM = String(totalMin % 60).padStart(2, '0');
          masukLate = `${lateH}:${lateM}`;
        } else {
          try {
            const confRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config' LIMIT 1");
            if (confRes.rowCount > 0 && confRes.rows[0].data) {
              const conf = typeof confRes.rows[0].data === 'string' ? JSON.parse(confRes.rows[0].data) : confRes.rows[0].data;
              masukLate = conf?.siswa?.masuk_late || conf?.masuk_late || "07:15";
            }
          } catch (e) {}
        }

        if (timeStr > masukLate) status = 'Terlambat';

        const keterangan = `Absen masuk via ${method} pukul ${timeStr}${Number.isFinite(lat) ? ` | GPS: ${lat},${lng}` : ''}${hasSelfie ? ' | Selfie: tersedia' : ''}`;

        const recorded = await dbPool.query(
          `INSERT INTO kedisiplinan_absensi (siswa_nis, tanggal, status, keterangan, pelapor_id, pelapor_nama, approval_status)
           VALUES ($1, $2, $3, $4, $5, $6, 'approved')
           ON CONFLICT (siswa_nis, tanggal) DO UPDATE SET
             status = EXCLUDED.status,
             keterangan = EXCLUDED.keterangan,
             pelapor_id = EXCLUDED.pelapor_id,
             pelapor_nama = EXCLUDED.pelapor_nama,
             approval_status = 'approved'
           WHERE COALESCE(kedisiplinan_absensi.pelapor_nama, '') <> 'Siswa (Self-checkin)'
             AND COALESCE(kedisiplinan_absensi.keterangan, '') NOT ILIKE 'Absen masuk%'
             AND (COALESCE(kedisiplinan_absensi.approval_status, 'approved') <> 'approved'
                  OR UPPER(COALESCE(kedisiplinan_absensi.status, '')) !~ '(IZIN|SAKIT|DISPENSASI)')`,
          [nis, todayStr, status, keterangan, nis, 'Siswa (Self-checkin)']
        );
        if (!recorded.rowCount) return send(req, res, 409, { ok: false, error: "Absensi hari ini sudah tercatat. Muat ulang riwayat absensi." });

        await logAudit(dbPool, session, req, "CHECKIN_ABSENSI", "kedisiplinan_absensi",
          `Siswa ${nis} absen masuk via ${method} pada ${todayStr} ${timeStr} | Status: ${status}`);

        send(req, res, 200, { ok: true, status, time: timeStr, type, message: "Absen masuk berhasil dicatat." });
      } catch (err) {
        console.error("[Absensi Checkin] Error:", err);
        sendDatabaseError(req, res, err);
      }
      return;
    }

    // ── PKL Dashboard Stats ─────────────────────────────────────────

    // ── Dashboard Logs (Login, Absen Guru, Siswa Terlambat, Siswa Bermasalah) ───
    if (req.method === "GET" && url.pathname === "/api/dashboard/logs") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (String(session.role || '').toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Log operasional sekolah tidak tersedia untuk akun siswa." });
      }
      try {
        const todayJktDate = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
        const dashLogsScope = (session.role === "admin" || session.role === "superadmin") ? "admin" : "staff";
        const dashLogsCacheKey = `${todayJktDate}:${dashLogsScope}`;
        global._dashLogsCacheByScope = global._dashLogsCacheByScope || {};
        const cachedDashEntry = global._dashLogsCacheByScope[dashLogsCacheKey];
        if (cachedDashEntry && Date.now() - cachedDashEntry.time < 30000 && cachedDashEntry.data) {
          return send(req, res, 200, cachedDashEntry.data);
        }
        let loginLogs = [];
        let teacherAbsenceLogs = [];
        let latestStudentLogs = [];
        let problematicStudentLogs = [];
        let achievingStudentLogs = [];

        // Fetch main store payload for student & teacher names
        let students = [];
        let teachers = [];
        let staffs = [];
        let rawTeacherAbsenceLogs = [];
        let mainData = {};
        let startDate = null;
        try {
          if (dbPool) {
            const startRes = await dbPool.query("SELECT value FROM school_profile WHERE key = 'attendance_start_date' LIMIT 1");
            if (startRes.rows.length > 0 && startRes.rows[0].value) {
              startDate = startRes.rows[0].value;
            }
          }
        } catch (err) {}
        try {
          if (!dbPool) throw createDatabaseUnavailableError();
          const storeRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store'");
          mainData = storeRes.rows[0]?.data ? (typeof storeRes.rows[0].data === 'string' ? JSON.parse(storeRes.rows[0].data) : storeRes.rows[0].data) : {};
          students = mainData.students || [];
          try {
             const dbS = await dbPool.query('SELECT payload FROM mst_students');
             if (dbS.rows.length > 0) students = dbS.rows.map(r => r.payload);
          } catch(e) {}
          teachers = mainData.teachers || [];
          try {
             const dbT = await dbPool.query('SELECT payload FROM mst_teachers');
             if (dbT.rows.length > 0) teachers = dbT.rows.map(r => r.payload);
          } catch(e) {}
          staffs = mainData.staffs || [];
          try {
             const dbSt = await dbPool.query('SELECT payload FROM mst_staffs');
             if (dbSt.rows.length > 0) staffs = dbSt.rows.map(r => r.payload);
          } catch(e) {}
          try {
             let q = `
                SELECT record_id as id, teacher_code as "teacherCode", TO_CHAR(tanggal, 'YYYY-MM-DD') as date, waktu::text as time, session_name as "sessionName", status, mode, note 
                FROM guru_attendance_records 
             `;
             let p = [];
             if (startDate) {
               q += ` WHERE tanggal >= $1 `;
               p.push(startDate);
             }
             q += ` ORDER BY tanggal DESC, waktu DESC `;
             const guruAbsenceRes = await dbPool.query(q, p);
             rawTeacherAbsenceLogs = guruAbsenceRes.rows;
          } catch(e) {}
        } catch (e) {
          console.error("Failed to read main store for dashboard logs:", e);
        }

        const academicCalendar = mainData.academicCalendar || [];
        const calendarCategories = mainData.calendarCategories || [];

        const getStudentInfo = (nis) => {
          if (!nis) return { name: '-', class_name: '' };
          const strNis = String(nis).trim().toLowerCase();
          
          let s = students.find(x => {
            const xNis = String(x.nis || x.code || x.id || '').trim().toLowerCase();
            return xNis === strNis;
          });
          
          if (!s && strNis.length >= 4) {
            s = students.find(x => {
              const xNis = String(x.nis || x.code || x.id || '').trim().toLowerCase();
              return xNis && (xNis.endsWith(strNis) || strNis.endsWith(xNis));
            });
          }

          if (s) {
            return {
              name: s.name || s.nama || nis,
              class_name: s.kelas || s.class_name || ''
            };
          }
          return { name: String(nis), class_name: '' };
        };

        const getStudentName = (nis) => getStudentInfo(nis).name;

        const getTeacherName = (code) => {
          const t = teachers.find(x => String(x.code).trim() === String(code).trim());
          return t ? t.name : code;
        };

        const getJakartaDateStr = (val) => {
          if (!val) return "";
          const d = new Date(val);
          if (isNaN(d.getTime())) return "";
          if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
          // Gunakan toLocaleDateString dengan timezone WIB agar tidak berantakan di server UTC
          return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
        };

        const isDateHoliday = (dateVal) => {
          const dateStr = getJakartaDateStr(dateVal);
          if (!dateStr) return false;
          
          const d = new Date(dateStr);
          const day = d.getDay();
          if (day === 0 || day === 6) return true;

          return academicCalendar.some(evt => {
            const start = evt.dateStart;
            const end = evt.dateEnd || evt.dateStart;
            if (dateStr >= start && dateStr <= end) {
              const cat = calendarCategories.find(c => c.id === evt.categoryId);
              const catName = cat ? String(cat.name).toLowerCase() : "";
              const title = String(evt.title).toLowerCase();
              return catName.includes("libur") || title.includes("libur");
            }
            return false;
          });
        };

        // 1. Try login logs (only for admins)
        if (session.role === "admin" || session.role === "superadmin") {
          try {
            const loginRes = await dbPool.query(`
              SELECT username, role, created_at as time, 'success' as status
              FROM login_logs
              ORDER BY created_at DESC LIMIT 20
            `);
            loginLogs = loginRes.rows;
          } catch {
            await dbPool.query(`
              CREATE TABLE IF NOT EXISTS login_logs (
                id SERIAL PRIMARY KEY,
                username TEXT,
                role TEXT,
                ip TEXT,
                created_at TIMESTAMPTZ DEFAULT NOW()
              )
            `);
            
            await dbPool.query(`
              CREATE TABLE IF NOT EXISTS push_subscriptions (
                id SERIAL PRIMARY KEY,
                user_id VARCHAR(50) NOT NULL,
                user_role VARCHAR(20) NOT NULL,
                endpoint TEXT NOT NULL UNIQUE,
                p256dh TEXT NOT NULL,
                auth TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
              )
            `);
            loginLogs = [];
          }
        } else {
          loginLogs = [];
        }

        // 2. Teacher absence (absences where guru status is not 'Hadir' or 'Masuk')
        try {
          teacherAbsenceLogs = rawTeacherAbsenceLogs
            .filter(r => r.status && r.status.toLowerCase() !== 'hadir' && r.status.toLowerCase() !== 'masuk' && !isDateHoliday(r.date))
            .map(r => ({
              nis: r.teacherCode || r.username,
              name: getTeacherName(r.teacherCode || r.username),
              username: r.teacherCode || r.username,
              status: r.status,
              date: r.date,
              created_at: r.created_at || r.date
            }))
            .slice(0, 20);
        } catch (e) {
          teacherAbsenceLogs = [];
        }

        // 2.2 Calculate teacher attendance rankings
        let teacherAttendanceRankings = [];
        try {
          const teacherMap = new Map();
          teachers.forEach(t => {
            teacherMap.set(String(t.code).trim(), {
              code: t.code,
              name: t.name || t.code,
              type: t.type || 'Umum',
              hadir: 0,
              sakit: 0,
              izin: 0,
              alpa: 0,
              total_absen: 0
            });
          });

          rawTeacherAbsenceLogs.forEach(r => {
            const key = String(r.teacherCode || r.username).trim();
            if (teacherMap.has(key)) {
              const val = teacherMap.get(key);
              const status = String(r.status || '').toLowerCase();
              if (status === 'hadir' || status === 'masuk') {
                val.hadir += 1;
              } else if (status === 'sakit') {
                val.sakit += 1;
                val.total_absen += 1;
              } else if (status === 'izin') {
                val.izin += 1;
                val.total_absen += 1;
              } else if (status === 'alpa' || status === 'alpha') {
                val.alpa += 1;
                val.total_absen += 1;
              } else if (status !== '') {
                val.total_absen += 1;
              }
            }
          });

          teacherAttendanceRankings = Array.from(teacherMap.values())
            .sort((a, b) => {
              if (b.total_absen !== a.total_absen) {
                return b.total_absen - a.total_absen;
              }
              return b.hadir - a.hadir;
            })
            .slice(0, 10);
        } catch (e) {
          console.error("Failed to calculate teacher attendance rankings:", e);
        }

        // 3. Late students (terlambat)
        try {
          let hConfig = {};
          try {
            const configRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config' OR store_key = 'hikvision_config' ORDER BY id DESC LIMIT 1");
            if (configRes.rowCount > 0 && configRes.rows[0].data) {
              hConfig = typeof configRes.rows[0].data === 'string' ? JSON.parse(configRes.rows[0].data) : configRes.rows[0].data;
            }
          } catch (e) {}
          const masukLate = (hConfig?.siswa?.masuk_late || hConfig?.masuk_late || "07:01") + ":00";
          const masukClose = (hConfig?.siswa?.masuk_end || hConfig?.siswa?.masuk_close || hConfig?.masuk_close || "12:00") + ":00";

          let lateRes = { rows: [] };
          let hLateRes = { rows: [] };
          const todayJktDate = getJakartaDateStr(new Date());
          const isTodayHoliday = isDateHoliday(todayJktDate);
          if (!isTodayHoliday) {
            let lateQ = `
              SELECT student_nis as nis, status, created_at
              FROM attendances
              WHERE status = 'terlambat'
            `;
            let lateP = [];
            if (startDate) {
              lateQ += ` AND created_at::date >= $1 `;
              lateP.push(startDate);
            }
            lateQ += ` ORDER BY created_at DESC LIMIT 50 `;
            lateRes = await dbPool.query(lateQ, lateP);
            
            const hLateLogs = await dbPool.query(`
              SELECT l.employee_id as nis, 'terlambat' as status, l.timestamp as created_at
              FROM hikvision_logs l
              WHERE l.timestamp::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date
                AND l.event_type ~ '^[0-9]+-(38|75|104)$'
                AND l.employee_id !~* '^k'
                AND l.employee_id !~* '^[0-9]{1,3}$'
                AND CAST(l.timestamp AS TIME) > $1::time
                AND CAST(l.timestamp AS TIME) <= $2::time
              ORDER BY l.timestamp DESC LIMIT 100
            `, [masukLate, masukClose]);

            const filteredHLate = hLateLogs.rows.filter(r => {
              const strId = String(r.nis || '').trim().toLowerCase();
              const isTeacher = teachers.some(t => String(t.code || t.nip || t.id || '').trim().toLowerCase() === strId);
              if (isTeacher) return false;
              const isStaff = staffs.some(s => String(s.staff_code || s.code || s.id || '').trim().toLowerCase() === strId);
              if (isStaff) return false;
              const sInfo = getStudentInfo(r.nis);
              return sInfo.name && sInfo.name !== '-' && sInfo.class_name;
            }).slice(0, 50);

            hLateRes = { rows: filteredHLate };
          }
          
          const combined = [...lateRes.rows, ...hLateRes.rows].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

          latestStudentLogs = combined
            .map(r => {
              const info = getStudentInfo(r.nis);
              return {
                nis: r.nis,
                name: info.name,
                student_name: info.name,
                class_name: info.class_name,
                username: r.nis,
                status: r.status,
                created_at: r.created_at
              };
            })
            .filter(r => !isDateHoliday(r.created_at) && r.name && r.name !== '-' && r.class_name)
            .slice(0, 20);
        } catch (err) {
          console.error(err);
          latestStudentLogs = [];
        }

        // 3.2 Student absence logs (Sakit, Izin, Alpa)
        let studentAbsenceLogs = [];
        try {
          let sAbsQ = `
            SELECT siswa_nis as nis, status, TO_CHAR(tanggal, 'YYYY-MM-DD') as date, created_at, keterangan, pelapor_nama
            FROM kedisiplinan_absensi
          `;
          let sAbsP = [];
          if (startDate) {
            sAbsQ += ` WHERE tanggal >= $1 `;
            sAbsP.push(startDate);
          }
          sAbsQ += ` ORDER BY tanggal DESC, id DESC LIMIT 500 `;
          const sAbsRes = await dbPool.query(sAbsQ, sAbsP);
          studentAbsenceLogs = sAbsRes.rows
            .map(r => ({
              nis: r.nis,
              name: getStudentName(r.nis),
              status: r.status,
              date: r.date,
              keterangan: r.keterangan,
              pelapor_nama: r.pelapor_nama,
              created_at: r.created_at || r.date
            }))
            .filter(r => !isDateHoliday(r.date));
        } catch (e) {
          console.error("Failed to fetch studentAbsenceLogs:", e);
        }

        // 3.3 Calculate student attendance rankings
        let studentAttendanceRankings = [];
        try {

          // Get count of Sakit, Izin, Alpha for each student from kedisiplinan_absensi
          let absQuery = `
            SELECT siswa_nis as nis, 
                   SUM(CASE WHEN status = 'Alpa' OR status = 'Alpha' THEN 1 ELSE 0 END) as alpha,
                   SUM(CASE WHEN status = 'Izin' THEN 1 ELSE 0 END) as izin,
                   SUM(CASE WHEN status = 'Sakit' THEN 1 ELSE 0 END) as sakit,
                   COUNT(*) as total_tidak_hadir
            FROM kedisiplinan_absensi
          `;
          let absParams = [];
          if (startDate) {
            absQuery += " WHERE tanggal >= $1 ";
            absParams.push(startDate);
          }
          absQuery += " GROUP BY siswa_nis ";
          const absRes = await dbPool.query(absQuery, absParams);

          // Get count of lates from attendances
          let lateQuery = `
            SELECT student_nis as nis, COUNT(*) as late_count
            FROM attendances
            WHERE status = 'terlambat'
          `;
          let lateParams = [];
          if (startDate) {
            lateQuery += " AND created_at::date >= $1 ";
            lateParams.push(startDate);
          }
          lateQuery += " GROUP BY student_nis ";
          const lateRes = await dbPool.query(lateQuery, lateParams);

          const studentMap = new Map();
          students.forEach(s => {
            studentMap.set(String(s.nis).trim(), {
              nis: s.nis,
              name: s.namaSiswa || s.name || s.nis,
              class_name: s.class_name || '-',
              alpha: 0,
              izin: 0,
              sakit: 0,
              terlambat: 0,
              total_absen: 0
            });
          });

          absRes.rows.forEach(r => {
            const key = String(r.nis).trim();
            if (studentMap.has(key)) {
              const val = studentMap.get(key);
              val.alpha = parseInt(r.alpha) || 0;
              val.izin = parseInt(r.izin) || 0;
              val.sakit = parseInt(r.sakit) || 0;
              val.total_absen += (val.alpha + val.izin + val.sakit);
            } else {
              studentMap.set(key, {
                nis: r.nis,
                name: getStudentName(r.nis),
                class_name: '-',
                alpha: parseInt(r.alpha) || 0,
                izin: parseInt(r.izin) || 0,
                sakit: parseInt(r.sakit) || 0,
                terlambat: 0,
                total_absen: (parseInt(r.alpha) || 0) + (parseInt(r.izin) || 0) + (parseInt(r.sakit) || 0)
              });
            }
          });

          lateRes.rows.forEach(r => {
            const key = String(r.nis).trim();
            if (studentMap.has(key)) {
              const val = studentMap.get(key);
              val.terlambat = parseInt(r.late_count) || 0;
              val.total_absen += val.terlambat;
            } else {
              studentMap.set(key, {
                nis: r.nis,
                name: getStudentName(r.nis),
                class_name: '-',
                alpha: 0,
                izin: 0,
                sakit: 0,
                terlambat: parseInt(r.late_count) || 0,
                total_absen: parseInt(r.late_count) || 0
              });
            }
          });

          studentAttendanceRankings = Array.from(studentMap.values())
            .sort((a, b) => {
              if (b.total_absen !== a.total_absen) {
                return b.total_absen - a.total_absen;
              }
              return String(a.name).localeCompare(String(b.name));
            })
            .slice(0, 10);
        } catch (e) {
          console.error("Failed to calculate student attendance rankings:", e);
        }

        // 4. Problematic students (points violations + alpha)
        try {
          let pointsList = [];
          try {
            const pointsRes = await dbPool.query(`
              SELECT siswa_nis as nis, SUM(poin) as total_poin, MAX(created_at) as last_seen
              FROM kedisiplinan_riwayat_poin
              GROUP BY siswa_nis
              ORDER BY total_poin DESC LIMIT 20
            `);
            pointsList = pointsRes.rows;
          } catch (e) {
            console.error("pointsList query error:", e);
          }

          let alphaList = [];
          try {
            const alphaRes = await dbPool.query(`
              SELECT student_nis as nis, COUNT(*) as total_alpha, MAX(created_at) as last_seen
              FROM attendances
              WHERE status IN ('absen', 'alpha')
              GROUP BY student_nis
              HAVING COUNT(*) >= 2
              ORDER BY total_alpha DESC LIMIT 20
            `);
            alphaList = alphaRes.rows;
          } catch (e) {
            console.error("alphaList query error:", e);
          }

          const mergedProblems = new Map();
          pointsList.forEach(r => {
            const sInfo = getStudentInfo(r.nis);
            const sName = sInfo.name;
            if (sName && String(sName).trim() !== String(r.nis).trim()) {
              mergedProblems.set(r.nis, {
                nis: r.nis,
                name: sName,
                class_name: sInfo.class_name,
                total_alpha: `${r.total_poin} poin`,
                last_seen: r.last_seen
              });
            }
          });

          alphaList.forEach(r => {
            const sInfo = getStudentInfo(r.nis);
            const sName = sInfo.name;
            if (sName && String(sName).trim() !== String(r.nis).trim()) {
              const existing = mergedProblems.get(r.nis);
              if (existing) {
                existing.total_alpha = `${existing.total_alpha} / ${r.total_alpha}x alpha`;
                if (new Date(r.last_seen) > new Date(existing.last_seen)) {
                  existing.last_seen = r.last_seen;
                }
              } else {
                mergedProblems.set(r.nis, {
                  nis: r.nis,
                  name: sName,
                  class_name: sInfo.class_name,
                  total_alpha: `${r.total_alpha}x alpha`,
                  last_seen: r.last_seen
                });
              }
            }
          });

          problematicStudentLogs = Array.from(mergedProblems.values())
            .sort((a, b) => new Date(b.last_seen) - new Date(a.last_seen))
            .slice(0, 20);
            
          // --- ROW-LEVEL FILTERING: Kesiswaan/Kepsek/Admin sees all, Guru sees only their class ---
          const role = normalizeServerRole(session.role);
          const subrole = String(session.subrole || "").toLowerCase();
          const division = String(session.division || "").toLowerCase();
          const isKesiswaanTeam = Boolean(session.isKesiswaan) ||
            ['kesiswaan', 'waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis'].includes(subrole) ||
            subrole.includes('kesiswaan') || subrole.includes('osis') ||
            division === 'kesiswaan' || division === 'osis' ||
            ['kesiswaan', 'waka_kesiswaan'].includes(role) ||
            (role === 'waka' && division === 'kesiswaan');
          const isBKTeam = Boolean(session.isBK || session.isBPBK) ||
            ['bk', 'bpbk'].includes(role) || ['bk', 'bpbk'].includes(subrole) ||
            division === 'bk' || division === 'bpbk';
          const isKesiswaanOrAdmin = ['admin', 'superadmin', 'kepsek'].includes(role) || isKesiswaanTeam || isBKTeam;
                                     
          if (!isKesiswaanOrAdmin) {
            if (role === 'guru') {
              try {
                // Find out which class this guru is the homeroom teacher of
                const wRes = await dbPool.query(`SELECT payload->>'name' as class_name FROM mst_classes WHERE payload->>'homeroom' = $1 OR payload->>'homeroom' = $2`, [session.username, String(session.username)]);
                const waliClasses = wRes.rows.map(r => r.class_name);
                if (waliClasses.length > 0) {
                  problematicStudentLogs = problematicStudentLogs.filter(log => waliClasses.includes(log.class_name));
                } else {
                  problematicStudentLogs = [];
                }
              } catch (e) {
                console.error("Wali kelas filtering error:", e);
                problematicStudentLogs = [];
              }
            } else {
              // Other roles like TU, Staff, Siswa shouldn't see it at all
              problematicStudentLogs = [];
            }
          }
        } catch (e) {
          console.error("Failed to construct problematicStudentLogs:", e);
          problematicStudentLogs = [];
        }

        // 5. Achieving students (Prestasi)
        try {
          const prestasiRes = await dbPool.query(`
            SELECT siswa_nis as nis, nama_prestasi, peringkat, tingkat, penyelenggara, tanggal_prestasi, created_at
            FROM kesiswaan_prestasi
            ORDER BY created_at DESC LIMIT 20
          `);
          achievingStudentLogs = prestasiRes.rows.map(r => ({
            nis: r.nis,
            name: getStudentName(r.nis),
            class_name: getStudentInfo(r.nis).class_name,
            achievement: r.nama_prestasi,
            nama_prestasi: r.nama_prestasi,
            peringkat: r.peringkat,
            tingkat: r.tingkat,
            penyelenggara: r.penyelenggara,
            tanggal_prestasi: r.tanggal_prestasi,
            created_at: r.created_at
          }));
        } catch (e) {
          console.error("Failed to fetch achievingStudentLogs:", e);
          achievingStudentLogs = [];
        }

        let auditLogs = [];
        let backupErrors = [];
        if (session.role === "admin" || session.role === "superadmin") {
          try {
            const auditRes = await dbPool.query(`
              SELECT user_name, user_role, action, target_type, detail, created_at as time
              FROM audit_logs
              ORDER BY created_at DESC LIMIT 20
            `);
            auditLogs = auditRes.rows;
            
            const backupErrRes = await dbPool.query(`
              SELECT action, detail, time FROM (
                SELECT DISTINCT ON (e.action) e.action, e.detail, e.created_at AS time
                FROM audit_logs e
                WHERE e.action LIKE '%BACKUP_ERROR%'
                  AND e.created_at >= NOW() - INTERVAL '7 days'
                  AND (e.action <> 'GDRIVE_BACKUP_ERROR' OR EXISTS (
                    SELECT 1 FROM api_keys k
                    WHERE k.service_name = 'google_drive' AND k.is_active = true
                      AND COALESCE(k.extra_config->>'backup_enabled', 'true') <> 'false'
                  ))
                  AND e.created_at > COALESCE((
                    SELECT MAX(s.created_at) FROM audit_logs s
                    WHERE s.action IN (
                      REPLACE(e.action, '_ERROR', ''),
                      REPLACE(e.action, '_ERROR', '') || '_MANUAL'
                    )
                  ), '-infinity'::timestamp)
                ORDER BY e.action, e.created_at DESC
              ) unresolved
              ORDER BY time DESC
            `);
            backupErrors = backupErrRes.rows;
          } catch (e) {
            console.error("Failed to fetch auditLogs for dashboard:", e);
            auditLogs = [];
            backupErrors = [];
          }
        }

        let hikvisionStudentToday = [];
        let teacherLogs = [];
        let staffLogs = [];
        let hConfig = {};
        // todayJktDate sudah dideklarasikan di awal handler /api/dashboard/logs
        try {
          try {
            const configRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config' LIMIT 1");
            if (configRes.rowCount > 0 && configRes.rows[0].data) {
              hConfig = typeof configRes.rows[0].data === 'string' ? JSON.parse(configRes.rows[0].data) : configRes.rows[0].data;
            }
          } catch (e) {}
          const siswaMasukLate = (hConfig?.siswa?.masuk_late || hConfig?.masuk_late || "07:15") + ":00";
          const siswaMasukClose = (hConfig?.siswa?.masuk_end || hConfig?.siswa?.masuk_close || hConfig?.masuk_close || "11:00") + ":00";

          const guruMasukLate = (hConfig?.guru?.masuk_late || hConfig?.masuk_late || "07:01") + ":00";
          const guruMasukClose = (hConfig?.guru?.masuk_end || hConfig?.guru?.masuk_close || hConfig?.masuk_close || "11:00") + ":00";

          const karyawanMasukLate = (hConfig?.karyawan?.masuk_late || hConfig?.masuk_late || "07:01") + ":00";
          const karyawanMasukClose = (hConfig?.karyawan?.masuk_end || hConfig?.karyawan?.masuk_close || hConfig?.masuk_close || "11:00") + ":00";

          // Fast parallel fetch: hikvision_students lookup + clean logs without Cartesian subqueries
          const [hsRes, logsRawRes] = await Promise.all([
            dbPool.query("SELECT nis, name, class_name FROM hikvision_students").catch(() => ({ rows: [] })),
            dbPool.query(`
              SELECT l.*, d.ip_address, d.device_type, d.location
              FROM hikvision_logs l 
              JOIN hikvision_devices d ON l.device_id = d.id 
              WHERE CAST(l.timestamp AS DATE) = $1::date
              ORDER BY l.timestamp DESC
            `, [todayJktDate])
          ]);

          // Build rapid in-memory O(1) lookup maps
          const studentMap = new Map();
          for (const s of (students || [])) {
            const nis = String(s.nis || s.code || s.id || '').trim().toLowerCase();
            const name = String(s.name || s.nama || '').trim();
            const className = String(s.class_name || s.kelas || '-').trim();
            if (nis) {
              const obj = { nis: s.nis || nis, name, class_name: className };
              studentMap.set(nis, obj);
              if (nis.length >= 6) {
                studentMap.set(nis.slice(-8), obj);
              }
            }
          }
          for (const hs of (hsRes.rows || [])) {
            const nis = String(hs.nis || '').trim().toLowerCase();
            const name = String(hs.name || '').trim();
            const className = String(hs.class_name || '-').trim();
            if (nis && !studentMap.has(nis)) {
              const obj = { nis: hs.nis, name, class_name: className };
              studentMap.set(nis, obj);
              if (nis.length >= 6) {
                studentMap.set(nis.slice(-8), obj);
              }
            }
          }

          const teacherMap = new Map();
          for (const t of (teachers || [])) {
            const code = String(t.code || t.nip || t.id || '').trim().toLowerCase();
            if (code) teacherMap.set(code, { name: t.name || t.nama || code });
          }

          const staffMap = new Map();
          for (const st of (staffs || [])) {
            const code = String(st.staff_code || st.code || st.id || '').trim().toLowerCase();
            if (code) staffMap.set(code, { name: st.name || st.nama || code });
          }

          // Map rows with rapid O(1) memory lookup
          const todayLogsRows = [];
          for (const l of logsRawRes.rows) {
            const rawId = String(l.employee_id || '').trim().toLowerCase();
            let personType = 'siswa';
            let canonicalNis = l.employee_id;
            let name = l.employee_id;
            let className = '-';
            let trueName = null;

            if (teacherMap.has(rawId) && !/^[0-9]{7,}$/.test(rawId)) {
              personType = 'guru';
              const t = teacherMap.get(rawId);
              name = t.name;
              trueName = t.name;
            } else if (staffMap.has(rawId) && !/^[0-9]{7,}$/.test(rawId)) {
              personType = 'karyawan';
              const st = staffMap.get(rawId);
              name = st.name;
              trueName = st.name;
            } else if (studentMap.has(rawId)) {
              personType = 'siswa';
              const s = studentMap.get(rawId);
              canonicalNis = s.nis;
              name = s.name;
              trueName = s.name;
              className = s.class_name;
            } else if (rawId.startsWith('k')) {
              personType = 'karyawan';
            } else if (l.device_type === 'guru') {
              personType = 'guru';
            } else if (l.device_type === 'karyawan' || l.device_type === 'staff') {
              personType = 'karyawan';
            }

            todayLogsRows.push({
              ...l,
              canonical_nis: canonicalNis,
              student_name: name,
              true_name: trueName,
              name,
              class_name: className,
              username: l.employee_id,
              true_person_type: personType
            });
          }

          const todayLogsRes = { rows: todayLogsRows };
          const firstScanMap = new Map();
          todayLogsRes.rows.forEach(r => {
            const empId = String(r.canonical_nis || r.employee_id || '').trim().toLowerCase();
            if (!empId) return;
            const tsStr = String(r.timestamp || '').replace('T', ' ');
            const curTimeStr = tsStr.substring(11, 19);
            if (!firstScanMap.has(empId) || curTimeStr < firstScanMap.get(empId)) {
              firstScanMap.set(empId, curTimeStr);
            }
          });

          // Buang data yang true_name-nya NULL (berarti scan orang asing / belum terdaftar di master data)
          const validTodayLogs = todayLogsRes.rows.filter(r => r.true_name != null);

          const allTodayRows = validTodayLogs.map(r => {
            const empId = String(r.canonical_nis || r.employee_id || '').trim().toLowerCase();
            const tsStr = String(r.timestamp || '').replace('T', ' ');
            const firstScanTime = firstScanMap.get(empId) || tsStr.substring(11, 19);
            const personType = String(r.true_person_type).toLowerCase();
            
            let lateLimit = siswaMasukLate;
            let closeLimit = siswaMasukClose;
            if (personType === 'karyawan') {
              lateLimit = karyawanMasukLate;
              closeLimit = karyawanMasukClose;
            } else if (personType === 'guru') {
              lateLimit = guruMasukLate;
              closeLimit = guruMasukClose;
            }

            let status = 'hadir';
            const isTodayHoliday = isDateHoliday(todayJktDate);
            if (!isTodayHoliday && lateLimit && firstScanTime > lateLimit) {
              status = 'terlambat';
            }

            return {
              ...r,
              status,
              role_type: personType === 'karyawan' ? 'KARYAWAN' : (personType === 'guru' ? 'GURU' : 'SISWA')
            };
          });

          const dedupeLogs = (arr) => {
            const seen = new Set();
            const sorted = [...arr].sort((a, b) => new Date(a.timestamp || a.created_at) - new Date(b.timestamp || b.created_at));
            const unique = [];
            for (const item of sorted) {
              const key = String(item.canonical_nis || (item.true_person_type === 'siswa' ? (item.nis || item.employee_id) : (item.employee_id || item.username || item.nis || item.name)) || '').trim().toLowerCase();
              if (!key || seen.has(key)) continue;
              seen.add(key);
              unique.push(item);
            }
            return unique.sort((a, b) => new Date(b.timestamp || b.created_at) - new Date(a.timestamp || a.created_at));
          };

          hikvisionStudentToday = dedupeLogs(allTodayRows.filter(r => String(r.true_person_type).toLowerCase() === 'siswa'));
          staffLogs = dedupeLogs(allTodayRows.filter(r => String(r.true_person_type).toLowerCase() === 'karyawan'));
          teacherLogs = dedupeLogs(allTodayRows.filter(r => String(r.true_person_type).toLowerCase() === 'guru'));
        } catch (e) {
          console.error("Error fetching today hikvision logs for dashboard:", e);
        }

        let totalPklStudents = 0;
        let totalPklLocations = 0;
        let totalPklLogbooksPending = 0;
        let totalModulAjar = 0;
        try {
          if (dbPool) {
            const [pklSRes, pklLRes, pklJRes, maRes] = await Promise.all([
              dbPool.query(`
                WITH cfg AS (
                  SELECT
                    NULLIF((data::jsonb)->>'startDate', '')::date AS start_date,
                    NULLIF((data::jsonb)->>'endDate', '')::date AS end_date
                  FROM app_data WHERE store_key = 'pkl_settings' LIMIT 1
                )
                SELECT COUNT(*) as cnt
                FROM pkl_students ps
                LEFT JOIN cfg ON true
                WHERE ps.status = 'aktif'
                  AND (COALESCE(ps.start_date, cfg.start_date) IS NULL OR COALESCE(ps.start_date, cfg.start_date) <= CURRENT_DATE)
                  AND (COALESCE(ps.end_date, cfg.end_date) IS NULL OR COALESCE(ps.end_date, cfg.end_date) >= CURRENT_DATE)
              `).catch(() => dbPool.query("SELECT COUNT(*) as cnt FROM pkl_students")),
              dbPool.query("SELECT COUNT(*) as cnt FROM pkl_locations WHERE status = 'aktif' OR verified = true").catch(() => dbPool.query("SELECT COUNT(*) as cnt FROM pkl_locations")),
              dbPool.query("SELECT COUNT(*) as cnt FROM pkl_logbooks WHERE status = 'pending'").catch(() => ({ rows: [{ cnt: 0 }] })),
              dbPool.query("SELECT COUNT(*) as cnt FROM modul_ajar_guru").catch(() => ({ rows: [{ cnt: 0 }] }))
            ]);
            totalPklStudents = parseInt(pklSRes?.rows?.[0]?.cnt || 0, 10);
            totalPklLocations = parseInt(pklLRes?.rows?.[0]?.cnt || 0, 10);
            totalPklLogbooksPending = parseInt(pklJRes?.rows?.[0]?.cnt || 0, 10);
            totalModulAjar = parseInt(maRes?.rows?.[0]?.cnt || 0, 10);
          }
        } catch (e) {
          console.warn("Failed to fetch dashboard PKL/Modul counts:", e?.message);
        }

        const responseData = {
          ok: true,
          data: { 
            loginLogs, 
            teacherAbsenceLogs, 
            latestStudentLogs, 
            studentAbsenceLogs, 
            problematicStudentLogs, 
            achievingStudentLogs,
            studentAttendanceRankings, 
            teacherAttendanceRankings,
            auditLogs,
            backupErrors,
            hikvisionStudentToday,
            teacherLogs,
            staffLogs,
            attendanceConfig: hConfig,
            totalStudents: students.length,
            totalTeachers: teachers.length,
            totalStaffs: staffs.length || (teachers.length > 0 ? Math.round(teachers.length * 0.5) : 27),
            totalPklStudents,
            totalPklLocations,
            totalPklLogbooksPending,
            totalModulAjar
          }
        };
        global._dashLogsCacheByScope[dashLogsCacheKey] = { time: Date.now(), data: responseData };
        return send(req, res, 200, responseData);
      } catch (err) {
        return sendDatabaseError(req, res, err);
      }
    }


    

    // Admin: approve (verify) a student-submitted PKL location



    // 🧑‍🎓 PKL Student Self-Service Endpoints 🧑‍🎓


    if (req.method === "POST" && url.pathname === "/api/attendances/student") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      return send(req, res, 410, {
        ok: false,
        error: "Endpoint lama dinonaktifkan. Gunakan presensi fingerprint sekolah atau presensi PKL terverifikasi."
      });
    }

    if (req.method === "GET" && url.pathname === "/api/attendances/student") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const nis = session.id || session.username;
        const result = await dbPool.query("SELECT * FROM attendances WHERE student_nis = $1 ORDER BY created_at DESC LIMIT 500", [nis]);
        return send(req, res, 200, { ok: true, data: result.rows });
      } catch (err) {
        if (err.code === '42P01') return send(req, res, 200, { ok: true, data: [] });
        return sendDatabaseError(req, res, err);
      }
    }

    // GET /api/attendances — Admin: get all attendance records (with optional date/nis filters)
    if (req.method === "GET" && url.pathname === "/api/attendances") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      try {
        const nisFilter = String(session.role || '').toLowerCase() === 'siswa'
          ? String(session.id || session.username || '').trim()
          : url.searchParams.get("nis");
        const dateFilter = url.searchParams.get("date");
        let q = "SELECT * FROM attendances";
        const params = [];
        const conds = [];
        if (nisFilter) { params.push(nisFilter); conds.push(`student_nis = $${params.length}`); }
        if (dateFilter) { params.push(dateFilter); conds.push(`DATE(created_at) = $${params.length}`); }
        if (conds.length) q += " WHERE " + conds.join(" AND ");
        q += " ORDER BY created_at DESC LIMIT 500";
        const result = await dbPool.query(q, params);
        return send(req, res, 200, { ok: true, data: result.rows });
      } catch (err) {
        if (err.code === "42P01") return send(req, res, 200, { ok: true, data: [] });
        return sendDatabaseError(req, res, err);
      }
    }

    // GET /api/pkl/students/:nis — Get single PKL student record by NIS



    // 📓 PKL Logbooks & Submissions 📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓📓─────────────────────────────────────────
    

    // ── Surat Pengantar PKL ─────────────────────────────────────────




    // ── Konfirmasi PKL (Lapor) ──────────────────────────────────────

    // ── Mutasi PKL (Pindah Tempat) ──────────────────────────────────



    // ── Monitoring public: Data Tempat PKL ──────────────────────────

    if (req.method === "GET" && url.pathname === "/api/monitoring/lokasi-pkl/public") {
      if (!dbPool) { send(req, res, 503, { ok: false, error: dbStatus.message }); return; }
      try {
        const { rows } = await dbPool.query(
          `SELECT l.id, l.nama_perusahaan, l.bidang, l.alamat, l.kota, l.website, l.kuota, l.lat, l.lng, l.jurusan, l.verified, l.status
           FROM pkl_locations l
           LEFT JOIN (
             SELECT location_id, COUNT(*)::int AS placed_count
             FROM pkl_students
             WHERE location_id IS NOT NULL
               AND LOWER(COALESCE(status, 'aktif')) NOT IN ('batal', 'ditolak', 'cancelled', 'nonaktif')
             GROUP BY location_id
           ) occ ON occ.location_id = l.id
           WHERE (l.verified = true AND LOWER(COALESCE(l.status, '')) = 'aktif')
              OR COALESCE(occ.placed_count, 0) > 0
           ORDER BY COALESCE(occ.placed_count, 0) DESC, l.id DESC`
        );
        send(req, res, 200, { ok: true, data: rows });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    // ── Public API: Siswa Berprestasi ───────────────────────────────
    if (req.method === "GET" && (url.pathname === "/api/public/prestasi" || url.pathname === "/api/kesiswaan/prestasi/public")) {
      if (!dbPool) { send(req, res, 503, { ok: false, error: dbStatus.message }); return; }
      try {
        const { rows } = await dbPool.query(
          `SELECT 
            p.id,
            p.nama_prestasi,
            p.peringkat,
            p.tingkat,
            p.penyelenggara,
            TO_CHAR(p.tanggal_prestasi, 'YYYY-MM-DD') as tanggal_prestasi,
            p.keterangan,
            COALESCE(ms.payload->>'name', ms.payload->>'nama', 'Siswa Berprestasi') as nama_siswa,
            COALESCE(ms.payload->>'kelas', ms.payload->>'class_name', '-') as kelas,
            COALESCE(ms.payload->>'jurusan', '-') as jurusan
          FROM kesiswaan_prestasi p
          LEFT JOIN mst_students ms ON (ms.payload->>'nis' = p.siswa_nis OR ms.id = p.siswa_nis OR ms.payload->>'code' = p.siswa_nis)
          ORDER BY p.tanggal_prestasi DESC, p.id DESC`
        );
        send(req, res, 200, { ok: true, data: rows });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    // ── Monitoring siswa login via users table ───────────────────────
    if (req.method === "POST" && url.pathname === "/api/auth/login") {
      // Handled above
    }

        // ── HIKVISION ABSENSI API ───────────────────────────────────────










    // ── SYNC GURU/KARYAWAN dari mesin ───────────────────────────────────

    // ── SINKRONISASI LOG HIKVISION GURU → REKAP ABSENSI GURU ─────────────

    // ── HIKVISION CONFIG ──────────────────────────────────────────────


    // ── INPUT MANUAL ABSENSI GURU (IZIN/SAKIT) & NOTIFIKASI ─────────────

    // ── SINKRONISASI NAMA GURU DARI MESIN → mst_teachers ─────────────────


    // ── HIKVISION STUDENTS & MAPPING ──────────────────────────────────



    // ── HIKVISION MATRIX REPORT ───────────────────────────────────────
    // === API KEDISIPLINAN ===

    



    const ctx = { dbPool, send, sendDatabaseError, requireAuthenticated, requireAdmin, requireAdminOrTu, getSession, readJsonBody, getRawBody, readMainPayload, isMonitoringAdmin, isAdminRole, createDatabaseUnavailableError, syncAllUsersToModules, toPublicPayload, sanitizePayload, verifyPassword, createSession, ensureDatabaseReadable, normalizeServerRole, dbStatus, sessions, saveSessions, saveSessionToDb, getBearerToken, logAudit, deleteSessionFromDb, revokeSessionsByTarget, isLoginRateLimited, safeLog, safeWarn, safeError, maskSensitiveData, dispatchSecurityAlert };
    
    if (url.pathname.startsWith("/api/data")) {
        const handled = await handleDataRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/students") || url.pathname.startsWith("/api/student")) {
        const handled = await handleStudentRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/teachers")) {
        const handled = await handleTeacherRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/staffs")) {
        const handled = await handleStaffRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/auth") || url.pathname.startsWith("/api/admin")) {
        const handled = await handleAuthRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/settings")) {
        const handled = await handleSettingsRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/pkl")) {
        const handled = await handlePklRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/hikvision")) {
        const handled = await handleHikvisionRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/jurnal") || url.pathname === "/api/kedisiplinan/absensi-kelas" || url.pathname === "/api/kesiswaan/catatan-walikelas") {
        const handled = await handleJurnalRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/kedisiplinan/bk")) {
        const handled = await handleBkRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/kedisiplinan") || url.pathname.startsWith("/api/kesiswaan")) {
        const handled = await handleKedisiplinanRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/push")) {
        const handled = await handlePushRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/telegram-bot")) {
        const handled = await handleTelegramBotRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }
    if (url.pathname.startsWith("/api/backup")) {
        const handled = await handleBackupRoutes(req, res, url, ctx);
        if (handled !== false) return;
    }

    // === API: AUDIT LOGS (UNIFIED) ===
    if (url.pathname.startsWith("/api/audit-logs")) {
      const session = requireAuthenticated(req, res);
      if (!session) return;

      const normalizedRole = normalizeServerRole(session.role);
      const isUserAdmin = ["admin", "superadmin"].includes(normalizedRole) || Boolean(session.isSuperAdmin) || Boolean(session.isAdmin);
      const isLeadership = ["kepsek", "waka", "tu", "bk"].includes(normalizedRole);
      let isAllowedToRead = isUserAdmin || isLeadership;
      if (!isAllowedToRead) {
        try {
          const payload = await readMainPayload();
          const roleKey = session.role === "waka" ? `waka_${session.division || "kurikulum"}` : session.role;
          const perms = payload?.rolePermissions?.[roleKey];
          if (perms) {
            if (Array.isArray(perms)) {
              isAllowedToRead = perms.includes("audit_log");
            } else {
              const level = perms["audit_log"];
              isAllowedToRead = level && level !== "none" && level !== "nonaktif";
            }
          }
        } catch (e) { console.error("Error checking role permissions for audit_log:", e); }
      }

      if (req.method === "GET") {
        if (!isAllowedToRead) return send(req, res, 403, { ok: false, error: "Akses ditolak" });
        try {
          const page = parseInt(url.searchParams?.get("page") || "1", 10);
          const limit = Math.min(parseInt(url.searchParams?.get("limit") || "50", 10), 500);
          const offset = (page - 1) * limit;
          const filterUser = url.searchParams.get('user_id') || '';
          const filterAction = url.searchParams.get('action') || '';
          const filterRole = String(url.searchParams.get('role') || '').trim().slice(0, 80);
          const filterSearch = String(url.searchParams.get('search') || '').trim().slice(0, 100);

          let query = "SELECT * FROM audit_logs WHERE user_role != 'system'";
          let countQuery = "SELECT COUNT(*) FROM audit_logs WHERE user_role != 'system'";
          const params = [];

          if (!isUserAdmin) {
            query += " AND user_role NOT IN ('admin', 'superadmin')";
            countQuery += " AND user_role NOT IN ('admin', 'superadmin')";
          }
          if (filterUser) {
            params.push(filterUser);
            query += ` AND user_id = $${params.length}`;
            countQuery += ` AND user_id = $${params.length}`;
          }
          if (filterAction) {
            params.push(filterAction.toUpperCase());
            query += ` AND action = $${params.length}`;
            countQuery += ` AND action = $${params.length}`;
          }
          if (filterRole) {
            params.push(filterRole);
            query += ` AND user_role = $${params.length}`;
            countQuery += ` AND user_role = $${params.length}`;
          }
          if (filterSearch) {
            params.push(`%${filterSearch}%`);
            const searchClause = ` AND (user_name ILIKE $${params.length} OR user_role ILIKE $${params.length} OR action ILIKE $${params.length} OR detail ILIKE $${params.length} OR target_type ILIKE $${params.length} OR ip_address ILIKE $${params.length})`;
            query += searchClause;
            countQuery += searchClause;
          }

          query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;

          const [rowsRes, countRes] = await Promise.all([
            dbPool.query(query, [...params, limit, offset]),
            dbPool.query(countQuery, params)
          ]);

          const total = parseInt(countRes.rows[0]?.count || 0, 10);
          send(req, res, 200, { ok: true, data: rowsRes.rows, total, page, limit });
        } catch (err) {
          sendDatabaseError(req, res, err);
        }
        return;
      }

      if (req.method === "POST") {
        let isClearAction = false;
        try {
          const body = await readJsonBody(req);
          isClearAction = body.action === "clear";
          if (body.action === "clear") {
            if (!isUserAdmin) return send(req, res, 403, { ok: false, error: "Hanya admin yang dapat mengosongkan log audit." });
            await dbPool.query("DELETE FROM audit_logs");
            send(req, res, 200, { ok: true, message: "Log audit berhasil dikosongkan." });
            return;
          }

          const ALLOWED_CLIENT_AUDIT_ACTIONS = new Set(['ACTIVITY', 'NAVIGASI', 'DOWNLOAD', 'EXPORT', 'VIEW', 'TAB_ACCESS', 'PRINT']);
          const rawAction = String(body.action || 'ACTIVITY').trim().toUpperCase().slice(0, 50);
          const action = ALLOWED_CLIENT_AUDIT_ACTIONS.has(rawAction) ? rawAction : 'ACTIVITY';
          const detail = String(body.detail || '').slice(0, 1000);
          if (!detail) { send(req, res, 200, { ok: true }); return; }
          const targetType = String(body.targetType || 'APP').slice(0, 50);
          const targetId = String(body.targetId || '').slice(0, 200);
          const ip = getRequestIp(req);
          await dbPool.query(
            `INSERT INTO audit_logs (user_id, user_name, user_role, action, detail, target_type, target_id, ip_address)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [session?.id || session?.code || '', session?.name || '', session?.role || '', action, detail, targetType, targetId, ip]
          );
          send(req, res, 200, { ok: true });
        } catch (err) {
          console.error('Audit log error:', err.message);
          if (isClearAction) return sendDatabaseError(req, res, err);
          send(req, res, 200, { ok: true }); // Non-blocking: jangan gagalkan client
        }
        return;
      }
    }

    // === API: PROFIL SEKOLAH ===
    if (url.pathname === "/api/school-profile") {
      if (req.method === "GET") {
        try {
          const { rows } = await dbPool.query("SELECT key, value FROM school_profile");
          const profile = {};
          rows.forEach(r => { profile[r.key] = r.value; });
          send(req, res, 200, { ok: true, data: normalizeSchoolProfile(profile) });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        if (!requireAdmin(req, res)) return;
        try {
          const body = await readJsonBody(req);
          const session = getSession(req);
          for (const [key, value] of Object.entries(normalizeSchoolProfile(body))) {
            await dbPool.query(
              "INSERT INTO school_profile (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = CURRENT_TIMESTAMP",
              [key, String(value ?? "")]
            );
          }
          const changedKeys = Object.keys(body).join(', ');
          await logAudit(dbPool, session, req, 'UPDATE', 'school_profile', `Memperbarui profil sekolah: ${changedKeys}`);
          send(req, res, 200, { ok: true });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: TAHUN AJARAN ===
    if (url.pathname.startsWith("/api/academic-years")) {
      if (!requireAuthenticated(req, res)) return;
      if (req.method === "GET") {
        try {
          const { rows } = await dbPool.query("SELECT * FROM academic_years ORDER BY created_at DESC");
          send(req, res, 200, { ok: true, data: rows });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        if (!requireAdmin(req, res)) return;
        try {
          const body = await readJsonBody(req);
          const session = getSession(req);
          if (body.action === "delete") {
            await dbPool.query("DELETE FROM academic_years WHERE id = $1", [body.id]);
            send(req, res, 200, { ok: true });
            return;
          }
          if (body.action === "set_active") {
            await dbPool.query("UPDATE academic_years SET is_active = false");
            await dbPool.query("UPDATE academic_years SET is_active = true WHERE id = $1", [body.id]);
            send(req, res, 200, { ok: true });
            return;
          }
          if (body.id) {
            await dbPool.query("UPDATE academic_years SET nama=$1, semester=$2, tanggal_mulai=$3, tanggal_selesai=$4 WHERE id=$5",
              [body.nama, body.semester, body.tanggal_mulai || null, body.tanggal_selesai || null, body.id]);
          } else {
            await dbPool.query("INSERT INTO academic_years (nama, semester, tanggal_mulai, tanggal_selesai, is_active) VALUES ($1,$2,$3,$4,$5)",
              [body.nama, body.semester || "Ganjil", body.tanggal_mulai || null, body.tanggal_selesai || null, body.is_active || false]);
          }
          await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
            [session?.id || "system", session?.name || "Admin", session?.role || "admin", "UPSERT", "academic_years", `Tahun Ajaran: ${body.nama}`]);
          send(req, res, 200, { ok: true });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: API KEYS / MANAJEMEN INTEGRASI ===
    if (url.pathname.startsWith("/api/api-keys")) {
      if (!requireAdmin(req, res)) return;
      if (req.method === "GET") {
        try {
          const { rows } = await dbPool.query("SELECT id, service_name, service_label, is_active, extra_config, updated_at FROM api_keys ORDER BY service_name ASC");
          send(req, res, 200, { ok: true, data: rows });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        try {
          const body = await readJsonBody(req);
          const session = getSession(req);
          if (body.action === "delete") {
            await dbPool.query("DELETE FROM api_keys WHERE id = $1", [body.id]);
            send(req, res, 200, { ok: true });
            return;
          }
          const maskedKey = body.api_key ? body.api_key.substring(0, 6) + "****" : "";
          if (body.api_key === undefined) {
            await dbPool.query(
              `INSERT INTO api_keys (service_name, service_label, extra_config, is_active)
               VALUES ($1,$2,$3,$4)
               ON CONFLICT (service_name) DO UPDATE SET service_label=$2, extra_config=$3, is_active=$4, updated_at=CURRENT_TIMESTAMP`,
              [body.service_name, body.service_label || body.service_name, JSON.stringify(body.extra_config || {}), body.is_active !== false]
            );
          } else {
            await dbPool.query(
              `INSERT INTO api_keys (service_name, service_label, api_key, extra_config, is_active)
               VALUES ($1,$2,$3,$4,$5)
               ON CONFLICT (service_name) DO UPDATE SET service_label=$2, api_key=$3, extra_config=$4, is_active=$5, updated_at=CURRENT_TIMESTAMP`,
              [body.service_name, body.service_label || body.service_name, body.api_key || "", JSON.stringify(body.extra_config || {}), body.is_active !== false]
            );
          }
          await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
            [session?.id || "system", session?.name || "Admin", session?.role || "admin", "UPSERT", "api_keys", `API Key ${body.service_name}: ${maskedKey}`]);
          
          if (String(body.service_name || '').toLowerCase().includes('telegram')) {
            reloadTelegramBotConfig().catch(e => console.warn('[TelegramBot] Auto-reload error:', e.message));
          }

          send(req, res, 200, { ok: true });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }
    // === API: POSTGRESQL BACKUP DUMP ===
    if (url.pathname === "/api/backup/postgresql" && req.method === "GET") {
      // FIX B-04: Hapus autentikasi via ?token= query string — token di URL masuk ke
      // server logs, browser history, dan proxy logs. Gunakan session cookie saja.
      const session = getSession(req);
      if (!session || (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin)) {
        send(req, res, 403, { ok: false, error: "Sesi admin diperlukan." });
        return;
      }
      try {
        let dumpSql = `-- PostgreSQL Database Dump
-- Generated on ${new Date().toLocaleString("id-ID")}
-- Application: Kurmon school-system
-- NOTE: Kolom sensitif (password, pin, secret, api_key) dikosongkan untuk keamanan.

`;
        
        const tblResult = await dbPool.query(`
          SELECT tablename 
          FROM pg_catalog.pg_tables 
          WHERE schemaname = 'public'
          ORDER BY tablename ASC
        `);
        const tables = tblResult.rows.map(r => r.tablename).filter(includeBackupTable);
        
        for (const table of tables) {
          dumpSql += `--\n-- Data for table: ${table}\n--\n\n`;
          dumpSql += `TRUNCATE TABLE ${table} RESTART IDENTITY CASCADE;\n\n`;
          
          const { rows } = await dbPool.query(`SELECT * FROM ${table}`);
          if (rows.length > 0) {
            const keys = Object.keys(rows[0]);
            
            for (const row of rows) {
              const safeRow = redactBackupRow(table, row);
              const values = keys.map(k => {
                const val = safeRow[k];
                if (val == null) return table === 'users' && k === 'password' ? "''" : 'NULL';
                if (val instanceof Date) return `'${val.toISOString()}'`;
                if (typeof val === 'object') {
                  return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
                }
                if (typeof val === 'string') {
                  return `'${val.replace(/'/g, "''")}'`;
                }
                return val;
              });
              dumpSql += `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${values.join(', ')});\n`;
            }
            dumpSql += `\n`;
          }
        }
        
        res.writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="kurmon_db_backup_${getSchoolDate()}.sql"`
        });
        res.end(dumpSql);
      } catch (err) {
        console.error("PostgreSQL Dump Error:", err);
        sendDatabaseError(req, res, err);
      }
      return;
    }

    // === API: EXCEL BACKUP DUMP ===
    if (url.pathname === "/api/backup/excel" && req.method === "GET") {
      // FIX B-04: Hapus autentikasi via ?token= query string
      const session = getSession(req);
      if (!session || (!isAdminRole(session?.role) && !session?.isSuperAdmin && !session?.isAdmin)) {
        send(req, res, 403, { ok: false, error: "Sesi admin diperlukan." });
        return;
      }
      try {
        const wb = new ExcelJS.Workbook();

        const safeParsePayload = (val) => {
          if (!val) return null;
          if (typeof val === 'object') return val;
          if (typeof val !== 'string') return null;
          try {
            return JSON.parse(val);
          } catch {
            return val;
          }
        };

        const addMasterSheet = async (tableName, sheetName, defaultColumns, payloadToRow) => {
          const { rows } = await dbPool.query(`SELECT payload FROM ${tableName}`);
          const sheetData = [defaultColumns];
          rows.forEach(r => {
            const p = safeParsePayload(r.payload);
            if (p) {
              const row = payloadToRow(p);
              if (row) sheetData.push(row);
            }
          });
          const ws = wb.addWorksheet(sheetName);
          ws.addRows(sheetData);
        };

        // 1_Jurusan
        const { rows: majorRows } = await dbPool.query(`SELECT payload FROM mst_majors`);
        const jurusanData = [["Nama Jurusan (wajib)"]];
        majorRows.forEach(r => {
          const p = safeParsePayload(r.payload);
          if (p && typeof p === 'object' && p.name) {
            jurusanData.push([p.name]);
          } else if (typeof p === 'string' && p.trim()) {
            jurusanData.push([p.trim()]);
          }
        });
        const wsJurusan = wb.addWorksheet("1_Jurusan");
        wsJurusan.addRows(jurusanData);

        // 2_Kelas
        await addMasterSheet('mst_classes', '2_Kelas', 
          ["Nama Kelas (wajib)", "Jurusan (pilih dari Data Jurusan)", "Wali Kelas"],
          p => [p.name || "", p.major || "", p.homeroom || ""]
        );

        // 3_Guru
        await addMasterSheet('mst_teachers', '3_Guru', 
          ["Kode Guru (wajib)", "Nama Guru (wajib)", "Password", "Kategori (Umum/Jurusan/Campuran)", "Prioritas Jurusan", "Prioritas Tingkat", "Target JP/Minggu"],
          p => [p.code || "", p.name || "", "", p.type || "Umum", p.preferredMajor || "", p.preferredGrade || "", p.targetWeeklyJp || ""]
        );

        // 4_Mapel
        await addMasterSheet('mst_subjects', '4_Mapel', 
          ["Nama Mapel (wajib)", "Grade (X/XI/XII/Semua)", "Jurusan (Umum/TKR/TKJ/RPL/Akuntansi)", "Praktik? (Ya/Tidak)", "Ruangan Praktik (ID dipisah koma)", "Durasi"],
          p => [p.name || "", p.grade || "", p.major || "", p.isPractical ? "Ya" : "Tidak", p.practicalRooms ? (Array.isArray(p.practicalRooms) ? p.practicalRooms.join(",") : p.practicalRooms) : "", p.duration || 2]
        );

        // 5_Ruangan
        await addMasterSheet('mst_rooms', '5_Ruangan', 
          ["ID Ruang (wajib)", "Nama Ruangan (wajib)", "Tipe (Teori/Praktik)", "Jurusan (All/TKR/TKJ/RPL/Akuntansi)", "Target Tingkat (Semua/X/XI/XII)", "Prioritas (Ya/Tidak)"],
          p => [p.id || "", p.name || "", p.type || "Teori", p.major || "All", p.grade || "Semua", p.isPriority ? "Ya" : "Tidak"]
        );

        // Ambil data konfigurasi pengajaran dari app_data store_key = 'main_store'
        let mainStore = {};
        try {
          const { rows: storeRows } = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store' LIMIT 1");
          if (storeRows.length > 0 && storeRows[0].data) {
            mainStore = typeof storeRows[0].data === 'string' ? JSON.parse(storeRows[0].data) : (storeRows[0].data || {});
          }
        } catch (e) {
          console.warn("[ExcelDump] Gagal membaca data dari store_key 'main_store':", e.message);
        }

        // 6_Beban
        const loads = Array.isArray(mainStore.teachingLoads) ? mainStore.teachingLoads : (mainStore.loads || []);
        const bebanData = [
          ["Kode Guru", "Nama Mapel", "Target Grade (All/X/XI/XII atau X,XI)", "Target Jurusan (All/TKR/TKJ/RPL/Akuntansi)", "Durasi", "Maks Kelas (opsional)"]
        ];
        loads.forEach(l => {
          bebanData.push([
            l.teacherCode || "",
            l.subject || l.subjectName || "",
            l.targetGrade || "All",
            l.targetMajor || "All",
            l.duration || 2,
            l.maxClasses || ""
          ]);
        });
        const wsBeban = wb.addWorksheet("6_Beban");
        wsBeban.addRows(bebanData);

        // 7_Silabus
        const syllabi = Array.isArray(mainStore.syllabuses) ? mainStore.syllabuses : (mainStore.teacher_syllabus || []);
        const silabusData = [
          ["Mata Pelajaran (wajib)", "Guru Pengajar (wajib)", "Judul Pertemuan / BAB (wajib)", "Kelas / Semester", "Tujuan Pembelajaran", "Materi Pembelajaran (pisah enter)", "Catatan (opsional)"]
        ];
        syllabi.forEach(s => {
          silabusData.push([
            s.subjectName || s.subject || "",
            s.teacherCode || "",
            s.title || "",
            s.classSemester || "",
            s.objective || "",
            Array.isArray(s.materials) ? s.materials.join("\n") : (s.materials || ""),
            s.notes || ""
          ]);
        });
        const wsSilabus = wb.addWorksheet("7_Silabus");
        wsSilabus.addRows(silabusData);

        // 8_Waktu
        const timeSlotsObj = mainStore.timeSlots || {};
        const waktuData = [
          ["Hari", "Jam", "Apakah Istirahat?", "Nama Istirahat", "Dihitung Berapa JP?"]
        ];
        if (Array.isArray(timeSlotsObj)) {
          timeSlotsObj.forEach(slot => {
            waktuData.push([
              slot.day || "",
              slot.label || slot.timeStr || "",
              slot.isBreak ? "Ya" : "Tidak",
              slot.labelBreak || slot.breakName || "",
              slot.jpCount !== undefined ? slot.jpCount : 1
            ]);
          });
        } else if (typeof timeSlotsObj === 'object') {
          Object.entries(timeSlotsObj).forEach(([day, slots]) => {
            if (Array.isArray(slots)) {
              slots.forEach(slot => {
                waktuData.push([
                  day,
                  slot.label || slot.timeStr || "",
                  slot.isBreak ? "Ya" : "Tidak",
                  slot.labelBreak || slot.breakName || "",
                  slot.jpCount !== undefined ? slot.jpCount : 1
                ]);
              });
            }
          });
        }
        const wsWaktu = wb.addWorksheet("8_Waktu");
        wsWaktu.addRows(waktuData);

        // 9_Ketersediaan
        const availPayload = mainStore.teacherAvailability || {};
        const ketersediaanData = [
          ["Kode Guru", "Mapel Kompetensi", "Hari Tersedia"]
        ];
        Object.entries(availPayload).forEach(([tCode, data]) => {
          if (data && typeof data === 'object') {
            ketersediaanData.push([
              tCode,
              Array.isArray(data.subjects) ? data.subjects.join(", ") : (data.subjects || ""),
              Array.isArray(data.days) ? data.days.join(", ") : (data.days || "")
            ]);
          }
        });
        const wsKetersediaan = wb.addWorksheet("9_Ketersediaan");
        wsKetersediaan.addRows(ketersediaanData);

        const excelBuffer = await wb.xlsx.writeBuffer();
        
        res.writeHead(200, {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="kurmon_master_backup_${getSchoolDate()}.xlsx"`
        });
        res.end(excelBuffer);
      } catch (err) {
        console.error("Excel Dump Error:", err);
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (url.pathname === '/api/backup-gdrive/status' && req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      const { rows } = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'google_drive' AND is_active = true LIMIT 1");
      if (!rows[0]?.api_key) {
        return send(req, res, 200, { ok: true, data: { configured: false, ready: false } });
      }
      if (rows[0].extra_config?.backup_enabled === false) {
        return send(req, res, 200, { ok: true, data: {
          configured: true, ready: false, paused: true,
          reason: 'Backup Google Drive dijeda sampai folder Shared Drive yang dapat ditulis tersedia.'
        } });
      }
      try {
        const credentials = JSON.parse(rows[0].api_key);
        await getSharedDriveBackupTarget(credentials, rows[0].extra_config?.folder_id);
        return send(req, res, 200, { ok: true, data: { configured: true, ready: true } });
      } catch (error) {
        const reason = error.code === 404
          ? 'Folder tidak ditemukan atau service account belum diberi akses.'
          : error.message;
        return send(req, res, 200, { ok: true, data: { configured: true, ready: false, reason } });
      }
    }

    // === API: GDRIVE MANUAL BACKUP ===
    if (url.pathname === "/api/backup-gdrive" && req.method === "POST") {
      if (!requireAdmin(req, res)) return;
      try {
        const { rows } = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'google_drive' AND is_active = true LIMIT 1");
        if (rows.length === 0 || !rows[0].api_key) {
          send(req, res, 400, { ok: false, error: "Service Account Google Drive belum disetel/tidak aktif." });
          return;
        }
        let credentials;
        try {
          credentials = JSON.parse(rows[0].api_key);
        } catch (e) {
          send(req, res, 400, { ok: false, error: "Format kredensial Google Drive bukan JSON yang valid." });
          return;
        }

        const folderId = rows[0].extra_config?.folder_id;
        const target = await getSharedDriveBackupTarget(credentials, folderId);
        const { runBackupJson } = await import('./auto-backup.mjs');
        const backupResult = await runBackupJson();
        const uploaded = await uploadBackupToSharedDrive({ ...target, filePath: backupResult.filePath, fileName: backupResult.fileName });

        const session = getSession(req);
        await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
          [session?.id || 'system', session?.name || 'Admin', session?.role || 'admin', 'GDRIVE_BACKUP_MANUAL', 'database', `Backup manual sukses. ID: ${uploaded.id}`]);
        
        send(req, res, 200, { ok: true, data: { id: uploaded.id, filename: backupResult.fileName, size: backupResult.size } });
      } catch (err) { 
        console.error("Manual Backup Error:", err);
        send(req, res, /Shared Drive|Service account/.test(err.message) ? 400 : 500, { ok: false, error: err.message });
      }
      return;
    }

    // === API: TELEGRAM MANUAL BACKUP ===
    if (req.method === "POST" && url.pathname === "/api/backup-telegram") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!["admin", "superadmin"].includes(normalizeServerRole(session.role)) && !session.isSuperAdmin && !session.isAdmin) {
        send(req, res, 403, { ok: false, error: "Akses ditolak" });
        return;
      }
      try {
        const { runBackupJson, pruneOldBackups, getTelegramCredentials, sendTelegramBackupFile } = await import('./auto-backup.mjs');

        const creds = await getTelegramCredentials(dbPool);
        if (!creds || !creds.botToken || !creds.chatId) {
          send(req, res, 400, { ok: false, error: "Telegram Backup belum dikonfigurasi atau tidak aktif (Bot Token & Chat ID wajib diisi di menu Pengaturan API Key)." });
          return;
        }

        // 1. Streaming backup terkompresi GZIP dan otomatis batasi ke 3 backup terbaru di server
        const backupResult = await runBackupJson();
        pruneOldBackups(3);

        // 2. Unggah berkas dokumen terkompresi (.json.gz) ke Telegram
        const telegramResult = await sendTelegramBackupFile({
          filePath: backupResult.filePath,
          fileName: backupResult.fileName,
          size: backupResult.size,
          checksum: backupResult.checksum,
          botToken: creds.botToken,
          chatId: creds.chatId,
          captionTitle: "Backup Manual Database Kurmon"
        });

        await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
          [session.id, session.name, session.role, 'TELEGRAM_BACKUP_MANUAL', 'database', `Backup manual terkompresi sukses dikirim ke Telegram dalam ${telegramResult.parts} bagian: ${backupResult.fileName} (${backupResult.size}). Retensi 3 backup aktif.`]);

        send(req, res, 200, {
          ok: true,
          message: `Backup database (${backupResult.size}) berhasil dikirim ke Telegram dalam ${telegramResult.parts} bagian. File lokal disimpan dengan retensi 3 backup terbaru.`,
          data: { filename: backupResult.fileName, size: backupResult.size, checksum: backupResult.checksum, parts: telegramResult.parts }
        });
      } catch (err) {
        console.error("Manual Telegram Backup Error:", err);
        let errorMsg = err.message || "Gagal mengirim ke Telegram";
        if (errorMsg.toLowerCase().includes('chat not found')) {
          errorMsg = 'Chat tidak ditemukan di Telegram! Buka bot Anda di Telegram dan tekan tombol "START" (/start) atau kirim pesan ke bot terlebih dahulu.';
        }
        send(req, res, 500, { ok: false, error: errorMsg });
      }
      return;
    }

    // === API: CLOUDFLARE R2 MANUAL BACKUP ===
    if (req.method === "POST" && url.pathname === "/api/backup-r2") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!["admin", "superadmin"].includes(normalizeServerRole(session.role)) && !session.isSuperAdmin && !session.isAdmin) {
        send(req, res, 403, { ok: false, error: "Akses ditolak" });
        return;
      }
      try {
        const { rows } = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'cloudflare_r2' AND is_active = true LIMIT 1");
        if (rows.length === 0 || !rows[0].api_key || !rows[0].extra_config?.endpoint || !rows[0].extra_config?.bucket) {
          send(req, res, 400, { ok: false, error: "Cloudflare R2 Backup belum dikonfigurasi lengkap." });
          return;
        }

        let credentials;
        try {
          credentials = JSON.parse(rows[0].api_key); // { accessKeyId, secretAccessKey }
          if (!credentials.accessKeyId || !credentials.secretAccessKey) throw new Error("Missing keys");
        } catch (err) {
          send(req, res, 400, { ok: false, error: "Cloudflare R2 Backup gagal: Kredensial API Key tidak valid. Format harus JSON berisi accessKeyId dan secretAccessKey." });
          return;
        }
        const endpoint = rows[0].extra_config.endpoint;
        const bucket = rows[0].extra_config.bucket;

        const backupData = {};
        const tblResult = await dbPool.query("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'");
        const tables = tblResult.rows.map(r => r.tablename).filter(includeBackupTable);

        for (const table of tables) {
          const result = await dbPool.query(`SELECT * FROM public."${table}"`);
          backupData[table] = result.rows.map((row) => redactBackupRow(table, row));
        }

        const backupJsonStr = JSON.stringify(backupData, null, 2);
        const fileName = `Backup_Kurmon_Manual_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        
        const s3 = new S3Client({
          region: "auto",
          endpoint: endpoint,
          credentials: {
            accessKeyId: credentials.accessKeyId,
            secretAccessKey: credentials.secretAccessKey,
          },
        });

        await s3.send(new PutObjectCommand({
          Bucket: bucket,
          Key: fileName,
          Body: backupJsonStr,
          ContentType: "application/json",
        }));

        await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
          [session.id, session.name, session.role, 'R2_BACKUP_MANUAL', 'database', `Backup manual sukses dikirim ke Cloudflare R2.`]);
        
        send(req, res, 200, { ok: true, data: { filename: fileName, size: (backupJsonStr.length / 1024 / 1024).toFixed(2) + ' MB' } });
      } catch (err) { 
        console.error("Manual R2 Backup Error:", err);
        send(req, res, 500, { ok: false, error: err.message }); 
      }
      return;
    }

    // === API: ARCHIVE & PURGE OLD DATA ===
    if (req.method === "POST" && url.pathname === "/api/archive-data") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!["admin", "superadmin"].includes(normalizeServerRole(session.role)) && !session.isSuperAdmin && !session.isAdmin) {
        send(req, res, 403, { ok: false, error: "Akses ditolak" });
        return;
      }
      
      try {
        let bodyStr = "";
        for await (const chunk of req) bodyStr += chunk;
        const payload = JSON.parse(bodyStr);
        const { dateBefore } = payload;
        
        if (!dateBefore) {
          send(req, res, 400, { ok: false, error: "Parameter dateBefore dibutuhkan" });
          return;
        }

        const targetTables = [
          { name: 'attendances', col: 'created_at' },
          { name: 'hikvision_logs', col: 'created_at' },
          { name: 'audit_logs', col: 'created_at' },
          { name: 'whatsapp_logs', col: 'sent_at' },
          { name: 'login_logs', col: 'created_at' }
        ];
        const archiveData = {};
        
        for (const table of targetTables) {
          try {
            const result = await dbPool.query(`SELECT * FROM ${table.name} WHERE ${table.col} < $1`, [dateBefore]);
            archiveData[table.name] = result.rows;
          } catch (err) {
            console.error(`Skip archiving ${table.name}: `, err.message);
          }
        }

        const totalArchivedRows = Object.values(archiveData).reduce((sum, arr) => sum + arr.length, 0);
        if (totalArchivedRows === 0) {
           send(req, res, 400, { ok: false, error: "Tidak ada data lawas yang perlu dibersihkan." });
           return;
        }

        const archiveJsonStr = JSON.stringify(archiveData, null, 2);
        const fileName = `Archive_Kurmon_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        
        // 1. TRY UPLOAD TO R2 FIRST
        let uploadSuccess = false;
        let uploadedTo = "";

        const { rows: r2Rows } = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'cloudflare_r2' AND is_active = true LIMIT 1");
        if (r2Rows.length > 0 && r2Rows[0].api_key) {
           try {
             const creds = JSON.parse(r2Rows[0].api_key);
             const s3 = new S3Client({
                region: "auto",
                endpoint: r2Rows[0].extra_config.endpoint,
                credentials: { accessKeyId: creds.accessKeyId, secretAccessKey: creds.secretAccessKey },
             });
             await s3.send(new PutObjectCommand({ Bucket: r2Rows[0].extra_config.bucket, Key: fileName, Body: archiveJsonStr, ContentType: "application/json" }));
             uploadSuccess = true;
             uploadedTo = "Cloudflare R2";
           } catch(e) { console.error("R2 Upload failed:", e); }
        }

        // 2. TRY TELEGRAM IF R2 FAILS
        if (!uploadSuccess) {
           const { rows: tgRows } = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'telegram_backup' AND is_active = true LIMIT 1");
           const tgCfg = tgRows.length > 0 ? (typeof tgRows[0].extra_config === 'object' ? tgRows[0].extra_config : (() => { try { return JSON.parse(tgRows[0].extra_config); } catch { return {}; } })()) : {};
           if (tgRows.length > 0 && tgRows[0].api_key && tgCfg.chat_id) {
              try {
                const boundary = "----KurmonArchiveBoundary" + Date.now().toString(16);
                let multipartBody = "--" + boundary + "\r\n";
                multipartBody += `Content-Disposition: form-data; name="chat_id"\r\n\r\n${tgCfg.chat_id}\r\n`;
                multipartBody += "--" + boundary + "\r\n";
                multipartBody += `Content-Disposition: form-data; name="caption"\r\n\r\n📦 <b>Arsip Kurmon (Cadangan Telegram)</b>\n\n📅 <b>Waktu:</b> ${new Date().toLocaleString('id-ID', {timeZone:'Asia/Jakarta'})} WIB\n🗂 <b>Nama File:</b> <code>${fileName}</code>\n\n<i>Diunggah ke Telegram sebagai cadangan arsip.</i>\r\n`;
                multipartBody += "--" + boundary + "\r\n";
                multipartBody += `Content-Disposition: form-data; name="parse_mode"\r\n\r\nHTML\r\n`;
                multipartBody += "--" + boundary + "\r\n";
                multipartBody += `Content-Disposition: form-data; name="document"; filename="${fileName}"\r\n`;
                multipartBody += "Content-Type: application/json\r\n\r\n";
                multipartBody += archiveJsonStr + "\r\n";
                multipartBody += "--" + boundary + "--\r\n";

                const tgRes = await fetch(`https://api.telegram.org/bot${tgRows[0].api_key}/sendDocument`, {
                  method: 'POST',
                  headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
                  body: Buffer.from(multipartBody, 'utf-8')
                });
                const tgData = await tgRes.json();
                if (tgData.ok) { uploadSuccess = true; uploadedTo = "Telegram"; }
              } catch(e) { console.error("TG Upload failed:", e); }
           }
        }

        if (!uploadSuccess) {
           send(req, res, 500, { ok: false, error: "Gagal mengunggah arsip ke Cloud (R2/Telegram tidak aktif atau error). Pembersihan dibatalkan untuk mencegah kehilangan data." });
           return;
        }

        // DELETION PHASE (ONLY AFTER SAFE UPLOAD)
        const client = await dbPool.connect();
        try {
          await client.query("BEGIN");
          for (const table of targetTables) {
             try {
               await client.query(`DELETE FROM ${table.name} WHERE ${table.col} < $1`, [dateBefore]);
             } catch (err) {}
          }
          await client.query("COMMIT");
        } catch(e) {
          await client.query("ROLLBACK");
          throw e;
        } finally {
          client.release();
        }

        await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
          [session.id, session.name, session.role, 'ARCHIVE_DATA', 'database', `Pembersihan berhasil. ${totalArchivedRows} baris dihapus & diamankan di ${uploadedTo}`]);
        
        send(req, res, 200, { ok: true, message: `${totalArchivedRows} data berhasil dibersihkan dan diarsipkan ke ${uploadedTo}!` });
      } catch (err) { 
        console.error("Archive Error:", err);
        send(req, res, 500, { ok: false, error: err.message }); 
      }
      return;
    }


    // === API: KARTU PELAJAR TEMPLATES ===
    if (url.pathname.startsWith("/api/student-cards")) {
      if (!requireAuthenticated(req, res)) return;
      if (req.method === "GET") {
        try {
          const { rows } = await dbPool.query("SELECT * FROM student_card_templates ORDER BY is_default DESC, id ASC");
          send(req, res, 200, { ok: true, data: rows });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        if (!requireAdmin(req, res)) return;
        try {
          const body = await readJsonBody(req);
          if (body.action === "delete") {
            await dbPool.query("DELETE FROM student_card_templates WHERE id = $1", [body.id]);
          } else if (body.id) {
            await dbPool.query("UPDATE student_card_templates SET name=$1, config=$2, is_default=$3 WHERE id=$4",
              [body.name, JSON.stringify(body.config || {}), body.is_default || false, body.id]);
          } else {
            await dbPool.query("INSERT INTO student_card_templates (name, config, is_default) VALUES ($1,$2,$3)",
              [body.name, JSON.stringify(body.config || {}), body.is_default || false]);
          }
          send(req, res, 200, { ok: true });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: STUDENT CARD PRINT & DATA UPDATE REQUESTS ===
    if (url.pathname.startsWith("/api/student-card-requests") || url.pathname.startsWith("/api/card-requests")) {
      if (!requireAuthenticated(req, res)) return;
      const session = getSession(req);
      const userRole = normalizeServerRole(session?.role);
      const isStudent = userRole === 'siswa' || session?.role === 'siswa';
      if (!isStudent && !requireAdminOrTu(req, res)) return;

      if (req.method === "GET") {
        try {
          let rows;
          if (isStudent) {
            const studentNis = String(session.username || session.nis || session.id || '').trim();
            const resData = await dbPool.query(
              "SELECT * FROM student_card_requests WHERE nis = $1 OR requested_by = $1 ORDER BY created_at DESC",
              [studentNis]
            );
            rows = resData.rows;
          } else {
            const filterNis = url.searchParams.get("nis");
            if (filterNis) {
              const resData = await dbPool.query(
                "SELECT * FROM student_card_requests WHERE nis = $1 ORDER BY created_at DESC LIMIT 200",
                [String(filterNis).trim()]
              );
              rows = resData.rows;
            } else {
              const resData = await dbPool.query("SELECT * FROM student_card_requests ORDER BY created_at DESC LIMIT 1000");
              rows = resData.rows;
            }
          }

          const formattedRows = rows.map(r => {
            let pData = r.proposed_data;
            if (typeof pData === 'string') {
              try { pData = JSON.parse(pData); } catch {}
            }
            return { ...r, proposed_data: pData || {} };
          });

          const studentNis = isStudent
            ? String(session.username || session.nis || session.id || '').trim()
            : null;
          const { rows: stats } = isStudent
            ? await dbPool.query(
              "SELECT nis, COUNT(*) as count FROM student_card_requests WHERE status = 'selesai' AND nis = $1 GROUP BY nis",
              [studentNis]
            )
            : await dbPool.query(
              "SELECT nis, COUNT(*) as count FROM student_card_requests WHERE status = 'selesai' GROUP BY nis"
            );
          send(req, res, 200, { ok: true, data: formattedRows, stats });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }

      if (req.method === "POST") {
        try {
          const body = await readJsonBody(req);
          
          if (body.action === "create") {
            const { nis, nama, kelas, alasan, status, request_type, proposed_data } = body;
            const sessionStudentNis = String(session?.username || session?.nis || session?.id || '').trim();
            const targetNis = isStudent
              ? sessionStudentNis
              : String(nis || sessionStudentNis).trim();
            const targetNama = isStudent
              ? String(session?.name || session?.nama || nama || 'Siswa').trim()
              : String(nama || session?.name || session?.nama || 'Siswa').trim();
            const targetKelas = isStudent
              ? String(session?.class_name || session?.kelas || kelas || '-').trim()
              : String(kelas || session?.class_name || session?.kelas || '-').trim();
            const targetAlasan = String(alasan || 'Pembaruan data kartu').trim();
            const reqType = String(request_type || (proposed_data?.photo || proposed_data?.ttl ? 'update_foto_ttl' : 'cetak_ulang')).trim();
            const allowedRequestTypes = new Set(['update_foto_ttl', 'update_foto', 'update_ttl', 'cetak_ulang']);
            if (!allowedRequestTypes.has(reqType)) {
              return send(req, res, 400, { ok: false, error: 'Jenis pengajuan kartu pelajar tidak valid.' });
            }
            const rawProposedData = proposed_data && typeof proposed_data === 'object' ? proposed_data : {};
            const safeProposedData = {};
            if (rawProposedData.photo) {
              const photo = String(rawProposedData.photo);
              if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(photo) || photo.length > 7_000_000) {
                return send(req, res, 400, { ok: false, error: 'Foto harus berupa JPG, PNG, atau WebP dengan ukuran maksimal 5 MB.' });
              }
              safeProposedData.photo = photo;
            }
            for (const key of ['ttl', 'tempat_lahir', 'tanggal_lahir']) {
              if (rawProposedData[key] !== undefined) {
                safeProposedData[key] = String(rawProposedData[key]).trim().slice(0, key === 'tempat_lahir' ? 100 : 150);
              }
            }
            if (reqType.includes('foto') && !safeProposedData.photo) {
              return send(req, res, 400, { ok: false, error: 'Foto baru wajib disertakan untuk jenis pengajuan ini.' });
            }
            if (reqType.includes('ttl') && !(safeProposedData.ttl || (safeProposedData.tempat_lahir && safeProposedData.tanggal_lahir))) {
              return send(req, res, 400, { ok: false, error: 'Tempat dan tanggal lahir wajib disertakan untuk jenis pengajuan ini.' });
            }

            if (!targetNis) {
              return send(req, res, 400, { ok: false, error: "NIS siswa wajib disertakan." });
            }
            if (targetAlasan.length > 500) {
              return send(req, res, 400, { ok: false, error: "Alasan pengajuan maksimal 500 karakter." });
            }

            if (isStudent) {
              const pendingRequest = await dbPool.query(
                "SELECT id FROM student_card_requests WHERE nis = $1 AND request_type = $2 AND status = 'pending' LIMIT 1",
                [targetNis, reqType]
              );
              if (pendingRequest.rowCount > 0) {
                return send(req, res, 409, { ok: false, error: 'Pengajuan sejenis masih menunggu persetujuan Admin/TU.' });
              }
            }

            const defaultStatus = isStudent 
              ? 'pending'
              : (status || (targetAlasan.includes("Tanpa Antrean") || targetAlasan.includes("Langsung") ? "selesai" : "pending"));

            const insertRes = await dbPool.query(
              `INSERT INTO student_card_requests 
                (nis, nama, kelas, alasan, status, requested_by, processed_at, request_type, proposed_data) 
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) 
               RETURNING *`,
              [
                targetNis, 
                targetNama, 
                targetKelas, 
                targetAlasan, 
                defaultStatus, 
                session?.username || session?.name || "Siswa", 
                defaultStatus === "selesai" ? new Date() : null,
                reqType,
                JSON.stringify(safeProposedData)
              ]
            );
            send(req, res, 200, { ok: true, data: insertRes.rows[0], message: "Permohonan berhasil dikirimkan!" });
          } else if (body.action === "approve") {
            if (!requireAdminOrTu(req, res)) return;
            const reqId = body.id;
            const adminNote = body.admin_note || 'Pengajuan disetujui oleh Admin / TU';

            // 1. Dapatkan detail pengajuan
            const checkReq = await dbPool.query("SELECT * FROM student_card_requests WHERE id = $1", [reqId]);
            if (checkReq.rows.length === 0) {
              return send(req, res, 404, { ok: false, error: "Pengajuan tidak ditemukan" });
            }
            const requestItem = checkReq.rows[0];
            let proposed = requestItem.proposed_data;
            if (typeof proposed === 'string') {
              try { proposed = JSON.parse(proposed); } catch {}
            }
            proposed = proposed || {};

            // 2. Jika ada usulan foto atau ttl, update mst_students secara otomatis!
            const studentNis = String(requestItem.nis).trim();
            if (proposed && (proposed.photo || proposed.ttl || proposed.tempat_lahir || proposed.tanggal_lahir)) {
              const studentRes = await dbPool.query(
                "SELECT payload FROM mst_students WHERE id = $1 OR id = $2 OR payload->>'nis' = $1",
                [studentNis, studentNis.toLowerCase()]
              );

              if (studentRes.rows.length > 0) {
                let payload = studentRes.rows[0].payload;
                if (typeof payload === 'string') {
                  try { payload = JSON.parse(payload); } catch {}
                }
                payload = payload || {};

                // Update foto jika diajukan
                if (proposed.photo) {
                  payload.photo = proposed.photo;
                  payload.foto = proposed.photo;
                }

                // Update TTL jika diajukan
                if (proposed.ttl) {
                  payload.ttl = proposed.ttl;
                } else if (proposed.tempat_lahir || proposed.tanggal_lahir) {
                  const tpt = proposed.tempat_lahir || '';
                  const tgl = proposed.tanggal_lahir || '';
                  payload.ttl = tpt && tgl ? `${tpt}, ${tgl}` : (tpt || tgl);
                }

                // Simpan perubahan ke mst_students
                await dbPool.query(
                  "UPDATE mst_students SET payload = $1 WHERE id = $2 OR id = $3 OR payload->>'nis' = $2",
                  [JSON.stringify(payload), studentNis, studentNis.toLowerCase()]
                );
              }
            }

            // 3. Update status permohonan menjadi 'disetujui'
            await dbPool.query(
              "UPDATE student_card_requests SET status = 'disetujui', processed_at = NOW(), admin_note = $2 WHERE id = $1",
              [reqId, adminNote]
            );
            send(req, res, 200, { ok: true, message: "Pengajuan berhasil disetujui (ACC) dan data siswa telah diperbarui!" });
          } else if (body.action === "selesai") {
            if (!requireAdminOrTu(req, res)) return;
            await dbPool.query(
              "UPDATE student_card_requests SET status = 'selesai', processed_at = NOW() WHERE id = $1",
              [body.id]
            );
            send(req, res, 200, { ok: true });
          } else if (body.action === "reject") {
            if (!requireAdminOrTu(req, res)) return;
            const adminNote = body.admin_note || 'Pengajuan ditolak oleh Admin / TU.';
            await dbPool.query(
              "UPDATE student_card_requests SET status = 'ditolak', processed_at = NOW(), admin_note = $2 WHERE id = $1",
              [body.id, adminNote]
            );
            send(req, res, 200, { ok: true, message: "Pengajuan telah ditolak." });
          } else if (body.action === "delete") {
            if (!requireAdminOrTu(req, res)) return;
            await dbPool.query("DELETE FROM student_card_requests WHERE id = $1", [body.id]);
            send(req, res, 200, { ok: true });
          } else {
            send(req, res, 400, { ok: false, error: "Action tidak dikenal." });
          }
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: SISWA KELUAR (PENDATAAN KELUAR & SISTEM RESTORE) ===
    if (url.pathname.startsWith("/api/siswa-keluar")) {
      const skSession = requireAuthenticated(req, res);
      if (!skSession) return;
      if (String(skSession?.role || '').trim().toLowerCase() === 'siswa') {
        return send(req, res, 403, { ok: false, error: "Data siswa keluar hanya tersedia untuk petugas sekolah." });
      }
      if (req.method === "GET") {
        try {
          const [activeRes, trashRes] = await Promise.all([
            dbPool.query("SELECT * FROM siswa_keluar WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 2000"),
            dbPool.query("SELECT * FROM siswa_keluar WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 1000")
          ]);
          const stripSensitiveStudentPayload = (row) => {
            if (!row || !row.student_payload) return row;
            const payload = typeof row.student_payload === 'string'
              ? (() => { try { return JSON.parse(row.student_payload); } catch { return null; } })()
              : { ...row.student_payload };
            if (payload && typeof payload === 'object') {
              delete payload.password;
              delete payload.passwordChangedAt;
              delete payload.mustChangePassword;
              return { ...row, student_payload: payload };
            }
            return row;
          };
          send(req, res, 200, {
            ok: true,
            data: activeRes.rows.map(stripSensitiveStudentPayload),
            trash: trashRes.rows.map(stripSensitiveStudentPayload)
          });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        const session = requireAuthenticated(req, res);
        if (!session) return;
        const roleStr = normalizeServerRole(session?.role);
        const subrole = String(session?.subrole || "").toLowerCase();
        const division = String(session?.division || "").toLowerCase();
        const isKesiswaanStaff = Boolean(session?.isKesiswaan) ||
          ['kesiswaan', 'waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis'].includes(subrole) ||
          subrole.includes('kesiswaan') || subrole.includes('osis') ||
          division === 'kesiswaan' || division === 'osis';
        const isAllowed = isAdminRole(session?.role) || Boolean(session?.isSuperAdmin) || Boolean(session?.isAdmin) || ["tu", "tata_usaha", "waka", "waka_kesiswaan", "kesiswaan"].includes(roleStr) || isKesiswaanStaff;
        if (!isAllowed) return send(req, res, 403, { ok: false, error: "Akses ditolak. Memerlukan sesi admin atau tata usaha." });
        try {
          const body = await readJsonBody(req);
          const { action } = body;
          
          if (action === "keluar") {
            const { nis, nama, kelas_terakhir, tanggal_keluar, alasan, keterangan, hapus_mesin } = body;
            if (!nis || !nama || !kelas_terakhir || !tanggal_keluar || !alasan) {
              return send(req, res, 400, { ok: false, error: "Data pengeluaran siswa tidak lengkap." });
            }
            
            // Get student payload first (flexible lookup by id or payload->>'nis')
            const studentRes = await dbPool.query("SELECT id, payload FROM mst_students WHERE id = $1 OR payload->>'nis' = $1 LIMIT 1", [nis]);
            const studentPayload = studentRes.rowCount > 0 ? studentRes.rows[0].payload : {};
            const studentTargetId = studentRes.rowCount > 0 ? studentRes.rows[0].id : nis;
            
            const client = await dbPool.connect();
            try {
              await client.query("BEGIN");
              
              // 1. Insert into siswa_keluar (ensure deleted_at is reset to NULL)
              await client.query(
                "INSERT INTO siswa_keluar (nis, nama, kelas_terakhir, tanggal_keluar, alasan, keterangan, student_payload, deleted_at) VALUES ($1, $2, $3, $4, $5, $6, $7, NULL) ON CONFLICT (nis) DO UPDATE SET tanggal_keluar = EXCLUDED.tanggal_keluar, alasan = EXCLUDED.alasan, keterangan = EXCLUDED.keterangan, deleted_at = NULL",
                [nis, nama, kelas_terakhir, tanggal_keluar, alasan, keterangan || "", JSON.stringify(studentPayload)]
              );
              
              // 2. Delete from mst_students to deactivate (by id or payload->>'nis')
              await client.query("DELETE FROM mst_students WHERE id = $1 OR payload->>'nis' = $1", [nis]);

              // 3. Delete from hikvision_students to prevent phantom detection
              await client.query("DELETE FROM hikvision_students WHERE nis = $1", [nis]);

              // 4. Delete student user login from users (username = nis)
              await client.query("DELETE FROM users WHERE username = $1", [nis]);
              
              await client.query("COMMIT");
              // Cabut semua sesi aktif milik siswa yang dimutasi keluar
              await revokeSessionsByTarget({ username: String(nis) }).catch(() => {});
              if (studentTargetId && String(studentTargetId) !== String(nis)) {
                await revokeSessionsByTarget({ username: String(studentTargetId) }).catch(() => {});
              }
              send(req, res, 200, { ok: true, message: "Siswa berhasil dimutasi keluar." });
            } catch (e) {
              await client.query("ROLLBACK");
              throw e;
            } finally {
              client.release();
            }
          } else if (action === "soft_delete" || action === "hapus") {
            // Pindahkan ke kotak sampah (soft delete agar tidak takut salah hapus)
            const { nis } = body;
            if (!nis) return send(req, res, 400, { ok: false, error: "NIS wajib diisi." });
            await dbPool.query("UPDATE siswa_keluar SET deleted_at = CURRENT_TIMESTAMP WHERE nis = $1", [nis]);
            send(req, res, 200, { ok: true, message: "Data siswa berhasil dipindahkan ke Kotak Sampah." });
          } else if (action === "restore_trash") {
            // Kembalikan dari kotak sampah ke arsip siswa keluar
            const { nis } = body;
            if (!nis) return send(req, res, 400, { ok: false, error: "NIS wajib diisi." });
            await dbPool.query("UPDATE siswa_keluar SET deleted_at = NULL WHERE nis = $1", [nis]);
            send(req, res, 200, { ok: true, message: "Data siswa berhasil dipulihkan dari Kotak Sampah." });
          } else if (action === "restore_all_trash") {
            // Pulihkan semua data dari kotak sampah kembali ke arsip siswa keluar
            await dbPool.query("UPDATE siswa_keluar SET deleted_at = NULL WHERE deleted_at IS NOT NULL");
            send(req, res, 200, { ok: true, message: "Semua data di Kotak Sampah berhasil dipulihkan." });
          } else if (action === "empty_trash") {
            // Bersihkan semua data di kotak sampah secara permanen
            await dbPool.query("DELETE FROM siswa_keluar WHERE deleted_at IS NOT NULL");
            send(req, res, 200, { ok: true, message: "Kotak Sampah berhasil dikosongkan." });
          } else if (action === "batal" || action === "restore_to_active") {
            // Batalkan status keluar & kembalikan ke siswa aktif
            const { nis } = body;
            if (!nis) return send(req, res, 400, { ok: false, error: "NIS wajib diisi." });
            
            const keluarRes = await dbPool.query("SELECT student_payload FROM siswa_keluar WHERE nis = $1", [nis]);
            if (keluarRes.rowCount === 0) {
              return send(req, res, 400, { ok: false, error: "Data siswa tidak ditemukan." });
            }
            const studentPayload = keluarRes.rows[0].student_payload || {};
            const restoreId = studentPayload.id || studentPayload.nis || nis;
            
            const client = await dbPool.connect();
            try {
              await client.query("BEGIN");
              
              // 1. Restore to mst_students
              if (studentPayload.nis || studentPayload.name) {
                await client.query(
                  "INSERT INTO mst_students (id, payload) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload",
                  [restoreId, JSON.stringify(studentPayload)]
                );
              }
              
              // 2. Delete from siswa_keluar
              await client.query("DELETE FROM siswa_keluar WHERE nis = $1", [nis]);
              
              await client.query("COMMIT");
              send(req, res, 200, { ok: true, message: "Siswa berhasil dipulihkan menjadi siswa aktif kembali." });
            } catch (e) {
              await client.query("ROLLBACK");
              throw e;
            } finally {
              client.release();
            }
          } else if (action === "hapus_permanen") {
            const { nis } = body;
            if (!nis) return send(req, res, 400, { ok: false, error: "NIS wajib diisi." });
            const client = await dbPool.connect();
            try {
              await client.query("BEGIN");
              await client.query("DELETE FROM siswa_keluar WHERE nis = $1", [nis]);
              await client.query("DELETE FROM mst_students WHERE id = $1 OR payload->>'nis' = $1", [nis]);
              await client.query("DELETE FROM hikvision_students WHERE nis = $1", [nis]);
              await client.query("DELETE FROM users WHERE username = $1", [nis]);
              await client.query("COMMIT");
              send(req, res, 200, { ok: true, message: "Data siswa berhasil dihapus secara permanen dari seluruh sistem." });
            } catch (e) {
              await client.query("ROLLBACK");
              throw e;
            } finally {
              client.release();
            }
          } else {
            send(req, res, 400, { ok: false, error: "Action tidak dikenal." });
          }
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: MODUL AJAR GURU ===
    function canManageTeachingContent(session, ownerCode) {
      const role = String(session?.role || '').trim().toLowerCase();
      if (!role || role === 'siswa') return false;
      if (session.isSuperAdmin || session.isAdmin || session.isKurikulum ||
          ['admin', 'superadmin', 'waka_kurikulum', 'kurikulum', 'sekretaris_kurikulum', 'anggota_kurikulum'].includes(role) ||
          String(session.division || '').toLowerCase() === 'kurikulum') return true;
      const code = String(session.code || session.username || session.id || '').trim().toLowerCase();
      return role === 'guru' && Boolean(code) && code === String(ownerCode || '').trim().toLowerCase();
    }

    if (url.pathname.startsWith("/api/modul-ajar-guru")) {
      if (req.method === "GET") {
        const session = requireAuthenticated(req, res);
        if (!session) return;
        const callerRole = normalizeServerRole(session.role);
        if (callerRole === 'siswa') {
          return send(req, res, 403, { ok: false, error: "Akses perangkat ajar guru ditolak untuk akun siswa." });
        }
        try {
          const isCurriculumStaff = Boolean(
            session.isSuperAdmin || session.isAdmin || session.isKurikulum ||
            ['admin', 'superadmin', 'kepsek', 'waka_kurikulum', 'kurikulum', 'sekretaris_kurikulum', 'anggota_kurikulum'].includes(callerRole) ||
            String(session.division || '').toLowerCase() === 'kurikulum'
          );
          const ownTeacherCode = String(session.code || session.username || session.id || '').trim();
          const fileMatch = url.pathname.match(/^\/api\/modul-ajar-guru\/file\/(\d+)$/);
          const singleFileId = fileMatch ? fileMatch[1] : url.searchParams.get("file_id");
          if (singleFileId) {
            const parsedId = Number(singleFileId);
            if (!Number.isSafeInteger(parsedId) || parsedId <= 0) {
              return send(req, res, 400, { ok: false, error: "ID file tidak valid." });
            }
            const { rows: fileRows } = await dbPool.query(
              "SELECT id, nama_dokumen, file_url FROM modul_ajar_guru WHERE id = $1" + (isCurriculumStaff ? "" : " AND LOWER(TRIM(teacher_code)) = LOWER(TRIM($2))") + " LIMIT 1",
              isCurriculumStaff ? [parsedId] : [parsedId, ownTeacherCode]
            );
            if (fileRows.length === 0) return send(req, res, 404, { ok: false, error: "File tidak ditemukan" });
            return send(req, res, 200, { ok: true, file_url: fileRows[0].file_url });
          }

          const { rows } = await dbPool.query(
            isCurriculumStaff
              ? "SELECT id, teacher_code, teacher_name, nama_dokumen, 'lazy' as file_url, tahun_ajaran, uploaded_at, mapel, kelas, semester, deskripsi, kategori FROM modul_ajar_guru ORDER BY uploaded_at DESC LIMIT 2000"
              : "SELECT id, teacher_code, teacher_name, nama_dokumen, 'lazy' as file_url, tahun_ajaran, uploaded_at, mapel, kelas, semester, deskripsi, kategori FROM modul_ajar_guru WHERE LOWER(TRIM(teacher_code)) = LOWER(TRIM($1)) ORDER BY uploaded_at DESC LIMIT 2000",
            isCurriculumStaff ? [] : [ownTeacherCode]
          );
          send(req, res, 200, { ok: true, data: rows });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        if (!requireAuthenticated(req, res)) return;
        try {
          const body = await readJsonBody(req);
          const session = getSession(req);
          
          if (body.action === "upload") {
            const { teacher_code, teacher_name, nama_dokumen, file_url, tahun_ajaran, mapel, kelas, semester, deskripsi, kategori } = body;
            if (!canManageTeachingContent(session, teacher_code)) return send(req, res, 403, { ok: false, error: 'Akses ditolak.' });
            if (!teacher_code || !teacher_name || !nama_dokumen || !file_url || !tahun_ajaran) {
              return send(req, res, 400, { ok: false, error: "Data modul ajar tidak lengkap." });
            }

            // Backend Security Verification
            // 1. File extension validation
            const allowedExtensions = ['.pdf'];
            const fileExtIndex = nama_dokumen.lastIndexOf('.');
            if (fileExtIndex === -1) {
              return send(req, res, 400, { ok: false, error: "Nama berkas tidak memiliki ekstensi." });
            }
            const ext = nama_dokumen.substring(fileExtIndex).toLowerCase();
            if (!allowedExtensions.includes(ext)) {
              return send(req, res, 400, { ok: false, error: `Ekstensi berkas ${ext} tidak diizinkan. Hanya berkas .pdf yang diperbolehkan.` });
            }

            // 2. MIME type check from base64 Data URL prefix
            const mimeMatch = file_url.match(/^data:([^;]+);base64,/);
            if (!mimeMatch) {
              return send(req, res, 400, { ok: false, error: "Format data berkas tidak valid (harus Base64 Data URL)." });
            }
            const mimeType = mimeMatch[1].toLowerCase();
            const allowedMimeTypes = ['application/pdf'];
            if (!allowedMimeTypes.includes(mimeType)) {
              return send(req, res, 400, { ok: false, error: `Tipe konten berkas (${mimeType}) tidak didukung. Hanya berkas PDF yang diperbolehkan.` });
            }

            // 3. Magic-bytes PDF & size limit check (max 5MB decoded)
            const b64Part = String(file_url.slice(mimeMatch[0].length) || '').trim();
            const pdfHeaderBuf = Buffer.from(b64Part.slice(0, 16), 'base64');
            if (!pdfHeaderBuf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
              return send(req, res, 400, { ok: false, error: "Isi berkas bukan dokumen PDF yang valid." });
            }
            const approxBytes = Math.round((b64Part.length * 3) / 4);
            if (approxBytes > 5 * 1024 * 1024) {
              return send(req, res, 400, { ok: false, error: "Ukuran berkas melebihi batas maksimal 5MB." });
            }

            await dbPool.query(
              "INSERT INTO modul_ajar_guru (teacher_code, teacher_name, nama_dokumen, file_url, tahun_ajaran, mapel, kelas, semester, deskripsi, kategori) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
              [teacher_code, teacher_name, nama_dokumen, file_url, tahun_ajaran, mapel || null, kelas || null, semester || null, deskripsi || null, kategori || 'Modul Ajar']
            );
            send(req, res, 200, { ok: true });
          } else if (body.action === "delete") {
            const docRes = await dbPool.query("SELECT teacher_code, teacher_name FROM modul_ajar_guru WHERE id = $1", [body.id]);
            if (docRes.rows.length === 0) {
              return send(req, res, 404, { ok: false, error: "Dokumen modul ajar tidak ditemukan." });
            }
            const isAuthorized = canManageTeachingContent(session, docRes.rows[0].teacher_code);

            if (!isAuthorized) {
              return send(req, res, 403, { ok: false, error: "Akses ditolak. Anda tidak memiliki izin menghapus dokumen ini." });
            }
            await dbPool.query("DELETE FROM modul_ajar_guru WHERE id = $1", [body.id]);
            send(req, res, 200, { ok: true });
          } else if (body.action === "rename") {
            const { id, nama_dokumen } = body;
            const docRes = await dbPool.query("SELECT teacher_code, teacher_name FROM modul_ajar_guru WHERE id = $1", [id]);
            if (docRes.rows.length === 0) {
              return send(req, res, 404, { ok: false, error: "Dokumen modul ajar tidak ditemukan." });
            }
            const isAuthorized = canManageTeachingContent(session, docRes.rows[0].teacher_code);

            if (!isAuthorized) {
              return send(req, res, 403, { ok: false, error: "Akses ditolak. Anda tidak memiliki izin mengubah dokumen ini." });
            }
            if (!nama_dokumen || !nama_dokumen.trim()) {
              return send(req, res, 400, { ok: false, error: "Nama dokumen tidak boleh kosong." });
            }
            let newName = nama_dokumen.trim();
            if (!newName.toLowerCase().endsWith('.pdf')) newName += '.pdf';
            
            await dbPool.query("UPDATE modul_ajar_guru SET nama_dokumen = $1 WHERE id = $2", [newName, id]);
            send(req, res, 200, { ok: true });
          } else {
            send(req, res, 400, { ok: false, error: "Action tidak dikenal." });
          }
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: MATERI AJAR (Public learning materials, visible to all students) ===
    if (url.pathname.startsWith("/api/materi-ajar")) {
      if (req.method === "GET") {
        try {
          // 1. Cek apakah meminta berkas file spesifik: /api/materi-ajar/:id/file atau ?file_id=X
          const fileMatch = url.pathname.match(/^\/api\/materi-ajar\/(\d+)\/file$/);
          const singleFileId = fileMatch ? fileMatch[1] : url.searchParams.get("file_id");
          if (singleFileId) {
            const { rows: fileRows } = await dbPool.query(
              "SELECT id, judul, nama_dokumen, file_url FROM materi_ajar WHERE id = $1 LIMIT 1",
              [singleFileId]
            );
            if (fileRows.length === 0) {
              return send(req, res, 404, { ok: false, error: "Berkas materi ajar tidak ditemukan." });
            }
            return send(req, res, 200, { ok: true, data: fileRows[0] });
          }

          // Pastikan tabel ada
          await dbPool.query(`
            CREATE TABLE IF NOT EXISTS materi_ajar (
              id SERIAL PRIMARY KEY,
              teacher_code VARCHAR(50) NOT NULL,
              teacher_name VARCHAR(255) NOT NULL,
              judul VARCHAR(500) NOT NULL,
              deskripsi TEXT,
              file_url TEXT,
              nama_dokumen VARCHAR(255),
              link_url TEXT,
              tipe VARCHAR(20) DEFAULT 'file',
              mapel VARCHAR(255),
              kelas_target VARCHAR(255),
              semester VARCHAR(20),
              tahun_ajaran VARCHAR(50),
              uploaded_at TIMESTAMPTZ DEFAULT NOW()
            )
          `);

          // Selalu kembalikan metadata saja dengan batas baris (berkas diambil lazy per-ID lewat /api/materi-ajar/:id/file)
          const queryStr = `SELECT
              id, teacher_code, teacher_name, judul, deskripsi,
              CASE WHEN file_url IS NOT NULL AND file_url != '' THEN true ELSE false END as has_file,
              ROUND((LENGTH(COALESCE(file_url, '')) * 3.0 / 4.0)) as file_size_bytes,
              nama_dokumen, link_url, tipe, mapel, kelas_target, semester, tahun_ajaran, uploaded_at
             FROM materi_ajar
             ORDER BY uploaded_at DESC
             LIMIT 500`;

          const { rows } = await dbPool.query(queryStr);
          send(req, res, 200, { ok: true, data: rows });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        if (!requireAuthenticated(req, res)) return;
        try {
          // Ensure table exists
          await dbPool.query(`
            CREATE TABLE IF NOT EXISTS materi_ajar (
              id SERIAL PRIMARY KEY,
              teacher_code VARCHAR(50) NOT NULL,
              teacher_name VARCHAR(255) NOT NULL,
              judul VARCHAR(500) NOT NULL,
              deskripsi TEXT,
              file_url TEXT,
              nama_dokumen VARCHAR(255),
              link_url TEXT,
              tipe VARCHAR(20) DEFAULT 'file',
              mapel VARCHAR(255),
              kelas_target VARCHAR(255),
              semester VARCHAR(20),
              tahun_ajaran VARCHAR(50),
              uploaded_at TIMESTAMPTZ DEFAULT NOW()
            )
          `);
          const body = await readJsonBody(req);
          const session = getSession(req);

          if (body.action === "upload") {
            const { teacher_code, teacher_name, judul, deskripsi, file_url, nama_dokumen, link_url, tipe, mapel, kelas_target, semester, tahun_ajaran } = body;
            if (!canManageTeachingContent(session, teacher_code)) return send(req, res, 403, { ok: false, error: 'Akses ditolak.' });
            if (!teacher_code || !teacher_name || !judul) {
              return send(req, res, 400, { ok: false, error: "Data materi ajar tidak lengkap (teacher_code, teacher_name, judul wajib)." });
            }
            if (tipe === 'file' || !tipe) {
              if (!file_url || !nama_dokumen) {
                return send(req, res, 400, { ok: false, error: "File PDF wajib dipilih untuk tipe berkas." });
              }
              // Extension check
              const ext = nama_dokumen.substring(nama_dokumen.lastIndexOf('.')).toLowerCase();
              if (ext !== '.pdf') {
                return send(req, res, 400, { ok: false, error: `Ekstensi ${ext} tidak diizinkan. Hanya .pdf.` });
              }
              // MIME check
              const mimeMatch = file_url.match(/^data:([^;]+);base64,/);
              if (!mimeMatch || mimeMatch[1].toLowerCase() !== 'application/pdf') {
                return send(req, res, 400, { ok: false, error: "Format file tidak valid (harus PDF)." });
              }
              // Size check (5MB)
              const approxBytes = Math.round((file_url.length * 3) / 4);
              if (approxBytes > 5 * 1024 * 1024) {
                return send(req, res, 400, { ok: false, error: "Ukuran file melebihi batas 5MB." });
              }
              await dbPool.query(
                "INSERT INTO materi_ajar (teacher_code, teacher_name, judul, deskripsi, file_url, nama_dokumen, tipe, mapel, kelas_target, semester, tahun_ajaran) VALUES ($1,$2,$3,$4,$5,$6,'file',$7,$8,$9,$10)",
                [teacher_code, teacher_name, judul, deskripsi || null, file_url, nama_dokumen, mapel || null, kelas_target || null, semester || null, tahun_ajaran || null]
              );
            } else if (tipe === 'link') {
              let protocol;
              try { protocol = new URL(link_url).protocol; } catch { /* Invalid URL. */ }
              if (!['https:', 'http:'].includes(protocol)) {
                return send(req, res, 400, { ok: false, error: 'URL materi harus menggunakan HTTP atau HTTPS.' });
              }
              await dbPool.query(
                "INSERT INTO materi_ajar (teacher_code, teacher_name, judul, deskripsi, link_url, tipe, mapel, kelas_target, semester, tahun_ajaran) VALUES ($1,$2,$3,$4,$5,'link',$6,$7,$8,$9)",
                [teacher_code, teacher_name, judul, deskripsi || null, link_url, mapel || null, kelas_target || null, semester || null, tahun_ajaran || null]
              );
            } else {
              return send(req, res, 400, { ok: false, error: "Tipe tidak dikenal. Gunakan 'file' atau 'link'." });
            }
            send(req, res, 200, { ok: true });
          } else if (body.action === "delete") {
            const docRes = await dbPool.query("SELECT teacher_code, teacher_name FROM materi_ajar WHERE id = $1", [body.id]);
            if (docRes.rows.length === 0) {
              return send(req, res, 404, { ok: false, error: "Materi ajar tidak ditemukan." });
            }
            const isAuthorized = canManageTeachingContent(session, docRes.rows[0].teacher_code);

            if (!isAuthorized) {
              return send(req, res, 403, { ok: false, error: "Akses ditolak. Anda tidak memiliki izin menghapus materi ini." });
            }
            await dbPool.query("DELETE FROM materi_ajar WHERE id = $1", [body.id]);
            send(req, res, 200, { ok: true });
          } else if (body.action === "update") {
            const docRes = await dbPool.query("SELECT teacher_code, teacher_name FROM materi_ajar WHERE id = $1", [body.id]);
            if (docRes.rows.length === 0) {
              return send(req, res, 404, { ok: false, error: "Materi ajar tidak ditemukan." });
            }
            const isAuthorized = canManageTeachingContent(session, docRes.rows[0].teacher_code);

            if (!isAuthorized) return send(req, res, 403, { ok: false, error: "Akses ditolak." });
            await dbPool.query(
              "UPDATE materi_ajar SET judul=$1, deskripsi=$2, mapel=$3, kelas_target=$4, semester=$5, tahun_ajaran=$6 WHERE id=$7",
              [body.judul, body.deskripsi || null, body.mapel || null, body.kelas_target || null, body.semester || null, body.tahun_ajaran || null, body.id]
            );
            send(req, res, 200, { ok: true });
          } else {
            send(req, res, 400, { ok: false, error: "Action tidak dikenal." });
          }
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: WHATSAPP (Fonnte Gateway) ===

    if (url.pathname === "/api/whatsapp/status") {
      if (!requireAuthenticated(req, res)) return;
      try {
        const keyRes = await dbPool.query("SELECT id, is_active, api_key FROM api_keys WHERE service_name = 'whatsapp_fonnte' LIMIT 1");
        const hasRow = keyRes.rowCount > 0;
        const isActive = hasRow ? Boolean(keyRes.rows[0].is_active) : false;
        const hasApiKey = hasRow ? Boolean(keyRes.rows[0].api_key && keyRes.rows[0].api_key.trim().length > 0) : false;
        send(req, res, 200, { ok: true, is_active: isActive, has_api_key: hasApiKey });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    if (url.pathname === "/api/whatsapp/toggle-status") {
      if (!requireAdmin(req, res)) return;
      if (req.method === "POST") {
        try {
          const body = await readJsonBody(req).catch(() => ({}));
          const keyRes = await dbPool.query("SELECT id, is_active FROM api_keys WHERE service_name = 'whatsapp_fonnte' LIMIT 1");
          let newStatus = false;
          if (keyRes.rowCount > 0) {
            newStatus = body.is_active !== undefined ? Boolean(body.is_active) : !keyRes.rows[0].is_active;
            await dbPool.query("UPDATE api_keys SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2", [newStatus, keyRes.rows[0].id]);
          } else {
            newStatus = body.is_active !== undefined ? Boolean(body.is_active) : true;
            await dbPool.query("INSERT INTO api_keys (service_name, service_label, api_key, is_active) VALUES ('whatsapp_fonnte', 'WhatsApp (Fonnte)', '', $1)", [newStatus]);
          }

          const session = getSession(req);
          await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
            [session?.id || "admin", session?.name || "Admin", session?.role || "admin", "TOGGLE_WHATSAPP", "whatsapp", `Mengubah status layanan WhatsApp menjadi: ${newStatus ? 'AKTIF' : 'NONAKTIF'}`]);

          send(req, res, 200, { ok: true, is_active: newStatus, message: `Layanan WhatsApp berhasil di${newStatus ? 'aktifkan' : 'nonaktifkan'}.` });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    if (url.pathname === "/api/whatsapp/send") {
      if (!requireAuthenticated(req, res)) return;
      try {
        const body = await readJsonBody(req);
        const session = getSession(req);
        if (session?.role === "siswa") return send(req, res, 403, { ok: false, error: "Akses ditolak. Siswa tidak diizinkan." });
        const keyRes = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'whatsapp_fonnte' AND is_active = true");
        if (keyRes.rowCount === 0) {
          send(req, res, 400, { ok: false, error: "API Key WhatsApp belum dikonfigurasi atau tidak aktif. Masuk ke menu Manajemen API Key." });
          return;
        }
        const token = keyRes.rows[0].api_key;
        const phoneRaw = String(body.phone || "").replace(/\D/g, "");
        const phone = phoneRaw.startsWith("0") ? "62" + phoneRaw.slice(1) : phoneRaw;
        if (!phone || !body.message) {
          send(req, res, 400, { ok: false, error: "Nomor HP dan pesan wajib diisi." });
          return;
        }
        let responseData = {};
        let status = "sent";
        try {
          const fonnteRes = await fetch("https://api.fonnte.com/send", {
            method: "POST",
            headers: { "Authorization": token, "Content-Type": "application/json" },
            body: JSON.stringify({ target: phone, message: body.message, countryCode: "62" })
          });
          responseData = await fonnteRes.json();
          if (!fonnteRes.ok || responseData.status === false) status = "failed";
        } catch (e) {
          status = "failed";
          responseData = { error: e.message };
        }
        await dbPool.query("INSERT INTO whatsapp_logs (phone, recipient_name, message, status, trigger_type, response_data) VALUES ($1,$2,$3,$4,$5,$6)",
          [phone, body.recipient_name || "", maskSecretsInMessage(body.message), status, body.trigger_type || "manual", JSON.stringify(responseData)]);
        await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
          [session?.id || "system", session?.name || "System", session?.role || "admin", "SEND_WA", "whatsapp", `Kirim WA ke ${phone} (${body.recipient_name || ""}): ${status}`]);
        send(req, res, 200, { ok: status === "sent", status, data: responseData });
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    // === API: WHATSAPP LOGS ===
    if (url.pathname === "/api/whatsapp/logs") {
      if (!requireAdmin(req, res)) return;
      if (req.method === "GET") {
        try {
          const { rows } = await dbPool.query("SELECT * FROM whatsapp_logs ORDER BY sent_at DESC LIMIT 200");
          // Log lama bisa memuat sandi sementara apa adanya; samarkan saat ditampilkan.
          send(req, res, 200, { ok: true, data: rows.map(row => ({ ...row, message: maskSecretsInMessage(row.message) })) });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: WHATSAPP CANCEL LOG ===
    if (url.pathname === "/api/whatsapp/cancel-log") {
      if (!requireAdmin(req, res)) return;
      if (req.method === "POST") {
        try {
          const body = await readJsonBody(req);
          if (!body.id) {
            return send(req, res, 400, { ok: false, error: "ID log wajib diisi." });
          }
          await dbPool.query("UPDATE whatsapp_logs SET status = 'cancelled' WHERE id = $1 AND status = 'pending'", [body.id]);
          
          const session = getSession(req);
          await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
            [session?.id || "system", session?.name || "System", session?.role || "admin", "CANCEL_WA", "whatsapp", `Membatalkan log WA antrean ID: ${body.id}`]);
            
          send(req, res, 200, { ok: true, message: "Log berhasil dibatalkan." });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: WHATSAPP SEND REKAP (GURU & SISWA) ===
    if (url.pathname === "/api/whatsapp/send-rekap") {
      if (!requireAuthenticated(req, res)) return;
      try {
        const body = await readJsonBody(req);
        const { target, type, month, year, date } = body;
        const session = getSession(req);
        if (session?.role === "siswa") return send(req, res, 403, { ok: false, error: "Akses ditolak. Siswa tidak diizinkan." });

        const keyRes = await dbPool.query("SELECT api_key FROM api_keys WHERE service_name = 'whatsapp_fonnte' AND is_active = true");
        if (keyRes.rowCount === 0) {
          send(req, res, 400, { ok: false, error: "API Key WhatsApp belum dikonfigurasi atau tidak aktif. Masuk ke menu Manajemen API Key." });
          return;
        }
        const token = keyRes.rows[0].api_key;

        const mainRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store'");
        const mainData = mainRes.rowCount > 0 ? JSON.parse(mainRes.rows[0].data) : {};
        const attendanceRecords = Array.isArray(mainData.attendanceRecords) ? mainData.attendanceRecords : [];
        const waAcademicCalendar = Array.isArray(mainData.academicCalendar) ? mainData.academicCalendar : [];
        const waCalendarCategories = Array.isArray(mainData.calendarCategories) ? mainData.calendarCategories : [];

        if (target === "guru") {
          const conf = await getHikvisionConfig();
          const notifyRole = conf.notify_role || "none";
          let recipientPhone = "";
          let recipientName = "Pengawas Absensi";

          if (notifyRole === "custom" && conf.notify_custom_phone) {
            recipientPhone = String(conf.notify_custom_phone).replace(/\D/g, "");
          } else if (notifyRole !== "none") {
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

          if (!recipientPhone) {
            send(req, res, 400, { ok: false, error: "Nomor WhatsApp Pengawas belum dikonfigurasi di Pengaturan Mesin." });
            return;
          }
          const destPhone = recipientPhone.startsWith("0") ? "62" + recipientPhone.slice(1) : recipientPhone;

          const teachersRes = await dbPool.query("SELECT id, payload FROM mst_teachers");
          const teachers = teachersRes.rows.map(r => r.payload);

          let message = "";

          if (type === "daily") {
            const targetDate = date || getSchoolDate();
            const records = attendanceRecords.filter(r => r.date === targetDate);
            const dailyHolidayInfo = getHolidayInfoForDate(waAcademicCalendar, waCalendarCategories, targetDate, 'guru');
            const isNonWorkingDay = Boolean(dailyHolidayInfo) || isAcademicWeekend(targetDate);

            const absentList = [];
            let hadirCount = 0;
            let telatCount = 0;

            teachers.forEach(t => {
              const code = t.code;
              const recs = records.filter(r => r.teacherCode === code);
              if (recs.length === 0) {
                if (!isNonWorkingDay) {
                  absentList.push({ name: t.name, status: "Alpa", note: "Tidak ada keterangan" });
                }
              } else {
                const hasLate = recs.some(r => r.status === "Terlambat");
                const hasIzin = recs.some(r => r.status === "Izin");
                const hasSakit = recs.some(r => r.status === "Sakit");
                const hasDinas = recs.some(r => r.status === "Dinas Luar");

                if (hasIzin) absentList.push({ name: t.name, status: "Izin", note: recs.find(r => r.status === "Izin").note });
                else if (hasSakit) absentList.push({ name: t.name, status: "Sakit", note: recs.find(r => r.status === "Sakit").note });
                else if (hasDinas) absentList.push({ name: t.name, status: "Dinas Luar", note: recs.find(r => r.status === "Dinas Luar").note });
                else if (hasLate) {
                  telatCount++;
                  hadirCount++;
                } else {
                  hadirCount++;
                }
              }
            });

            message = `📝 REKAP HARIAN KEHADIRAN GURU\n`;
            message += `Tanggal: ${targetDate}\n`;
            if (isNonWorkingDay) {
              message += `Keterangan Hari: ${dailyHolidayInfo?.title || 'Akhir Pekan / Libur'}\n`;
            }
            message += `\n`;
            message += `✅ Hadir Tepat Waktu: ${hadirCount - telatCount} orang\n`;
            message += `⏰ Terlambat: ${telatCount} orang\n`;
            message += `❌ Tidak Hadir: ${absentList.length} orang\n\n`;
            message += `Daftar Keterangan:\n`;
            if (absentList.length === 0) {
              message += isNonWorkingDay ? `- Hari libur / akhir pekan, tidak ada alpa guru.\n` : `- Semua guru hadir/tercatat.\n`;
            } else {
              absentList.forEach((a, i) => {
                message += `${i + 1}. ${a.name} (${a.status}) ${a.note ? ` - ${a.note}` : ''}\n`;
              });
            }
            message += `\nNotifikasi otomatis Kurmon.`;
          } else {
            const [jktYearStr, jktMonthStr] = getSchoolDate().split('-');
            const targetMonth = parseInt(month || jktMonthStr, 10);
            const targetYear = parseInt(year || jktYearStr, 10);
            const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
            const todayWib = getSchoolDate();

            message = `📅 REKAP BULANAN KEHADIRAN GURU\n`;
            message += `Bulan: ${targetMonth}/${targetYear}\n\n`;

            teachers.slice(0, 15).forEach((t, idx) => {
              const code = t.code;
              let hadir = 0, sakit = 0, izin = 0, alpa = 0, telat = 0;
              for (let d = 1; d <= daysInMonth; d++) {
                const dateStr = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                if (dateStr > todayWib) continue;
                const recs = attendanceRecords.filter(r => r.teacherCode === code && r.date === dateStr);
                if (recs.length > 0) {
                  if (recs.some(r => r.status === "Izin")) izin++;
                  else if (recs.some(r => r.status === "Sakit")) sakit++;
                  else if (recs.some(r => r.status === "Dinas Luar")) hadir++;
                  else if (recs.some(r => r.status === "Terlambat")) { hadir++; telat++; }
                  else hadir++;
                } else {
                  const isHol = Boolean(getHolidayInfoForDate(waAcademicCalendar, waCalendarCategories, dateStr, 'guru'));
                  if (!isAcademicWeekend(dateStr) && !isHol) alpa++;
                }
              }
              message += `${idx + 1}. ${t.name}:\n   Hadir: ${hadir} | Telat: ${telat} | Izin: ${izin} | Sakit: ${sakit} | Alpa: ${alpa}\n`;
            });
            if (teachers.length > 15) {
              message += `... dan ${teachers.length - 15} guru lainnya.`;
            }
          }

          const fonnteRes = await fetch("https://api.fonnte.com/send", {
            method: "POST",
            headers: { "Authorization": token, "Content-Type": "application/json" },
            body: JSON.stringify({ target: destPhone, message: message, countryCode: "62" })
          });
          const resData = await fonnteRes.json();
          const waStatus = (fonnteRes.ok && resData.status !== false) ? "sent" : "failed";

          await dbPool.query("INSERT INTO whatsapp_logs (phone, recipient_name, message, status, trigger_type, response_data) VALUES ($1,$2,$3,$4,$5,$6)",
            [destPhone, recipientName, message, waStatus, `rekap_guru_${type}`, JSON.stringify(resData)]);
          
          send(req, res, 200, { ok: waStatus === "sent", status: waStatus, message: `Rekap ${type} guru berhasil dikirim ke ${recipientName}` });
          return;
        } else {
          // SISWA
          if (type === "daily") {
            const targetDate = date || getSchoolDate();
            const walasRes = await dbPool.query("SELECT payload FROM mst_teachers WHERE payload->>'role' = 'walas' OR payload->>'isWalas' = 'true'");
            const walasList = walasRes.rows.map(r => r.payload);

            const studentsRes = await dbPool.query("SELECT payload FROM mst_students");
            const students = studentsRes.rows.map(r => r.payload);

            let sentCount = 0;

            for (const walas of walasList) {
              const className = walas.walasClass;
              const walasPhoneRaw = String(walas.phone || "").replace(/\D/g, "");
              if (!className || !walasPhoneRaw) continue;

              const classStudents = students.filter(s => s.className === className || s.class_name === className);
              const absentStudents = [];

              classStudents.forEach(s => {
                const recs = attendanceRecords.filter(r => r.siswaNis === s.nis && r.date === targetDate);
                if (recs.length > 0) {
                  const isAbsent = recs.some(r => ["Izin", "Sakit", "Alpa"].includes(r.status));
                  if (isAbsent) {
                    const rec = recs.find(r => ["Izin", "Sakit", "Alpa"].includes(r.status));
                    absentStudents.push({ name: s.namaSiswa || s.name, status: rec.status, note: rec.note || "" });
                  }
                }
              });

              if (absentStudents.length > 0) {
                const destPhone = walasPhoneRaw.startsWith("0") ? "62" + walasPhoneRaw.slice(1) : walasPhoneRaw;
                let classMsg = `📝 REKAP HARIAN ABSENSI SISWA\n`;
                classMsg += `Kelas: ${className}\n`;
                classMsg += `Wali Kelas: ${walas.name}\n`;
                classMsg += `Tanggal: ${targetDate}\n\n`;
                classMsg += `Daftar Siswa Tidak Hadir:\n`;
                absentStudents.forEach((st, i) => {
                  classMsg += `${i + 1}. ${st.name} (${st.status})${st.note ? ` - ${st.note}` : ''}\n`;
                });
                classMsg += `\nMohon ditindaklanjuti. Terima kasih.`;

                try {
                  const fonnteRes = await fetch("https://api.fonnte.com/send", {
                    method: "POST",
                    headers: { "Authorization": token, "Content-Type": "application/json" },
                    body: JSON.stringify({ target: destPhone, message: classMsg, countryCode: "62" })
                  });
                  const resData = await fonnteRes.json();
                  const waStatus = (fonnteRes.ok && resData.status !== false) ? "sent" : "failed";
                  if (waStatus === "sent") sentCount++;

                  await dbPool.query("INSERT INTO whatsapp_logs (phone, recipient_name, message, status, trigger_type, response_data) VALUES ($1,$2,$3,$4,$5,$6)",
                    [destPhone, walas.name, classMsg, waStatus, "rekap_siswa_harian", JSON.stringify(resData)]);
                } catch (e) {
                  console.error(`Gagal kirim rekap ke walas ${className}:`, e.message);
                }
              }
            }

            send(req, res, 200, { ok: true, message: `Rekap harian siswa selesai dikirim ke ${sentCount} wali kelas.` });
            return;
          } else {
            const targetMonth = parseInt(month || new Date().getMonth() + 1);
            const targetYear = parseInt(year || new Date().getFullYear());

            const studentsRes = await dbPool.query("SELECT payload FROM mst_students");
            const students = studentsRes.rows.map(r => r.payload);

            let sentCount = 0;

            for (const s of students.slice(0, 30)) {
              const parentPhoneRaw = String(s.phone || s.wa_ortu || "").replace(/\D/g, "");
              if (!parentPhoneRaw) continue;

              const recs = attendanceRecords.filter(r => r.siswaNis === s.nis && r.date.startsWith(`${targetYear}-${String(targetMonth).padStart(2, '0')}`));
              let hadir = 0, sakit = 0, izin = 0, alpa = 0;
              recs.forEach(r => {
                if (r.status === "Izin") izin++;
                else if (r.status === "Sakit") sakit++;
                else if (r.status === "Alpa") alpa++;
                else hadir++;
              });

              const destPhone = parentPhoneRaw.startsWith("0") ? "62" + parentPhoneRaw.slice(1) : parentPhoneRaw;
              const parentMsg = `📅 REKAP ABSENSI SISWA (BULANAN)\n` +
                `Nama Siswa: ${s.namaSiswa || s.name}\n` +
                `Kelas: ${s.class_name || s.className || "-"}\n` +
                `Bulan: ${targetMonth}/${targetYear}\n\n` +
                `Ringkasan Kehadiran:\n` +
                `- Hadir: ${hadir} hari\n` +
                `- Sakit: ${sakit} hari\n` +
                `- Izin: ${izin} hari\n` +
                `- Alpa: ${alpa} hari\n\n` +
                `Terima kasih atas kerja samanya. - Pihak Sekolah`;

              try {
                const fonnteRes = await fetch("https://api.fonnte.com/send", {
                  method: "POST",
                  headers: { "Authorization": token, "Content-Type": "application/json" },
                  body: JSON.stringify({ target: destPhone, message: parentMsg, countryCode: "62" })
                });
                const resData = await fonnteRes.json();
                const waStatus = (fonnteRes.ok && resData.status !== false) ? "sent" : "failed";
                if (waStatus === "sent") sentCount++;

                await dbPool.query("INSERT INTO whatsapp_logs (phone, recipient_name, message, status, trigger_type, response_data) VALUES ($1,$2,$3,$4,$5,$6)",
                  [destPhone, s.namaSiswa || s.name, parentMsg, waStatus, "rekap_siswa_bulanan", JSON.stringify(resData)]);
              } catch (e) {
                console.error(`Gagal kirim rekap bulanan ke ortu ${s.nis}:`, e.message);
              }
            }

            send(req, res, 200, { ok: true, message: `Rekap bulanan siswa dikirim ke ${sentCount} nomor orang tua.` });
            return;
          }
        }
      } catch (err) { sendDatabaseError(req, res, err); }
      return;
    }

    // === API: E-SURAT NUMBERING ===
    if (url.pathname === "/api/esurat/number") {
      if (!requireAdmin(req, res)) return;
      if (req.method === "GET") {
        try {
          const parts = parseEsuratIssueDate(url.searchParams.get("date"));
          if (!parts) { send(req, res, 400, { ok: false, error: "Tanggal surat tidak valid." }); return; }
          const { year, month } = parts;
          const { rows } = await dbPool.query("SELECT last_number FROM esurat_number_counters WHERE year = $1", [year]);
          send(req, res, 200, { ok: true, year, month, lastNumber: rows[0]?.last_number || 0 });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        let client;
        try {
          const body = await readJsonBody(req);
          if (!body.issueDate) { send(req, res, 400, { ok: false, error: "Tanggal surat wajib diisi." }); return; }
          const parts = parseEsuratIssueDate(body.issueDate);
          if (!parts) { send(req, res, 400, { ok: false, error: "Tanggal surat tidak valid." }); return; }
          const { year, month } = parts;
          const startAfter = body.startAfter === undefined || body.startAfter === "" ? 0 : Number(body.startAfter);
          if (!Number.isSafeInteger(startAfter) || startAfter < 0 || startAfter > 99999) {
            send(req, res, 400, { ok: false, error: "Nomor terakhir harus bilangan 0–99999." });
            return;
          }
          client = await dbPool.connect();
          await client.query("BEGIN");
          const current = await client.query("SELECT last_number FROM esurat_number_counters WHERE year = $1", [year]);
          if (!current.rows.length && (body.startAfter === undefined || body.startAfter === "")) {
            await client.query("ROLLBACK");
            send(req, res, 409, { ok: false, error: "Isi nomor urut terakhir dari buku agenda terlebih dahulu; gunakan 0 jika belum ada." });
            return;
          }
          const { rows } = await client.query(`
            INSERT INTO esurat_number_counters (year, last_number) VALUES ($1, $2)
            ON CONFLICT (year) DO UPDATE SET
              last_number = GREATEST(esurat_number_counters.last_number + 1, EXCLUDED.last_number),
              updated_at = CURRENT_TIMESTAMP
            RETURNING last_number
          `, [year, Math.max(1, startAfter + 1)]);
          const sequenceNumber = rows[0].last_number;
          const number = formatEsuratNumber(sequenceNumber, month, year);
          const session = getSession(req);
          await client.query("INSERT INTO esurat_number_reservations (year, sequence_number, month, full_number, reserved_by) VALUES ($1,$2,$3,$4,$5)", [year, sequenceNumber, month, number, session?.name || "Admin"]);
          await client.query("COMMIT");
          send(req, res, 200, { ok: true, number, year, month, sequenceNumber });
        } catch (err) {
          if (client) await client.query("ROLLBACK").catch(() => {});
          sendDatabaseError(req, res, err);
        } finally {
          client?.release();
        }
        return;
      }
      send(req, res, 405, { ok: false, error: "Metode tidak didukung." });
      return;
    }

    // === API: E-SURAT TEMPLATES ===
    if (url.pathname.startsWith("/api/esurat")) {
      if (!requireAuthenticated(req, res)) return;
      if (req.method === "GET") {
        try {
          const { rows } = await dbPool.query("SELECT * FROM esurat_templates ORDER BY jenis ASC, id ASC");
          send(req, res, 200, { ok: true, data: rows });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        if (!requireAdmin(req, res)) return;
        try {
          const body = await readJsonBody(req);
          if (body.action === "delete") {
            await dbPool.query("DELETE FROM esurat_templates WHERE id = $1", [body.id]);
          } else if (body.id) {
            await dbPool.query("UPDATE esurat_templates SET jenis=$1, nama=$2, isi_template=$3 WHERE id=$4",
              [body.jenis, body.nama, body.isi_template || "", body.id]);
          } else {
            await dbPool.query("INSERT INTO esurat_templates (jenis, nama, isi_template) VALUES ($1,$2,$3)",
              [body.jenis, body.nama, body.isi_template || ""]);
          }
          send(req, res, 200, { ok: true });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === API: KENAIKAN KELAS ===
    if (url.pathname.startsWith("/api/kenaikan-kelas")) {
      if (!requireAdmin(req, res)) return;
      if (req.method === "GET") {
        try {
          const { rows } = await dbPool.query("SELECT * FROM kenaikan_kelas_log ORDER BY tanggal_proses DESC LIMIT 20");
          send(req, res, 200, { ok: true, data: rows });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
      if (req.method === "POST") {
        try {
          const body = await readJsonBody(req);
          const session = getSession(req);
          const detail = body.detail || [];
          if (!Array.isArray(detail) || detail.length === 0 || detail.some(d => {
            const nis = String(d?.nis || '').trim();
            return !nis || !['naik', 'lulus', 'tinggal'].includes(d?.action);
          })) {
            send(req, res, 400, { ok: false, error: 'Detail kenaikan kelas tidak valid: NIS dan aksi wajib diisi.' });
            return;
          }
          
          const jumlahNaik = detail.filter(d => d.action === "naik").length;
          const jumlahLulus = detail.filter(d => d.action === "lulus").length;

          const payload = await readMainPayload();
          let dbStudents = [];
          try {
            const res = await dbPool.query('SELECT payload FROM mst_students');
            if (res.rows.length > 0) dbStudents = res.rows.map(r => r.payload);
          } catch(e) {}
          
          const studentsToUse = dbStudents.length > 0 ? dbStudents : (payload ? (payload.students || []) : []);

          if (Array.isArray(studentsToUse)) {
            const getNextGrade = (g) => {
              const GRADE_ORDER = ['X', 'XI', 'XII'];
              const idx = GRADE_ORDER.indexOf(g.toUpperCase());
              if (idx < 0 || idx >= GRADE_ORDER.length - 1) return null;
              return GRADE_ORDER[idx + 1];
            };
            
            // Create a lookup for O(1)
            const detailMap = {};
            for (const d of detail) {
              const nis = String(d?.nis || '').trim();
              detailMap[nis] = d.action;
            }
            
            let changed = false;
            const updatedStudents = studentsToUse.map(s => {
              const nis = String(s?.nis || '').trim();
              if (!nis) throw new Error('Data siswa tanpa NIS tidak dapat diproses.');
              const action = detailMap[nis];
              if (action === 'naik') {
                const newClass = String(s.class_name || '').replace(/^(X{1,3}|XI|XII)/i, (m) => getNextGrade(m) || m);
                changed = true;
                return { ...s, class_name: newClass };
              } else if (action === 'lulus') {
                changed = true;
                return { ...s, class_name: `LULUS ${body.tahun_ajaran}` };
              }
              return s;
            });
            
            if (changed) {
              if (dbStudents.length > 0) {
                const client = await dbPool.connect();
                try {
                  await client.query('BEGIN');
                  await client.query('DELETE FROM mst_students');
                  for (const item of updatedStudents) {
                    await client.query('INSERT INTO mst_students (id, payload) VALUES ($1, $2)', [String(item.nis), JSON.stringify(item)]);
                    
                    // Sync class name promotion/graduation to hikvision_students table
                    const action = detailMap[item.nis];
                    if (action === 'naik' || action === 'lulus') {
                      await client.query('UPDATE hikvision_students SET class_name = $1 WHERE nis = $2', [item.class_name, String(item.nis)]);
                    }
                  }
                  await client.query('COMMIT');
                } catch(e) {
                  await client.query('ROLLBACK');
                  throw e;
                } finally {
                  client.release();
                }
              } else if (payload) {
                payload.students = updatedStudents;
                await dbPool.query(`
                  INSERT INTO app_data (store_key, data) VALUES ('main_store', $1)
                  ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP
                `, [JSON.stringify(payload)]);
                
                // Sync class name to hikvision_students for flat payload fallback
                for (const item of updatedStudents) {
                  const action = detailMap[item.nis];
                  if (action === 'naik' || action === 'lulus') {
                    await dbPool.query('UPDATE hikvision_students SET class_name = $1 WHERE nis = $2', [item.class_name, String(item.nis)]);
                  }
                }
              }
            }
          }

          // Catat proses hanya setelah seluruh perubahan data siswa berhasil.
          await dbPool.query(
            "INSERT INTO kenaikan_kelas_log (tahun_ajaran, jumlah_naik, jumlah_lulus, detail, processed_by) VALUES ($1,$2,$3,$4,$5)",
            [body.tahun_ajaran || "Unknown", jumlahNaik, jumlahLulus, JSON.stringify(detail), session?.name || "Admin"]
          );
          await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
            [session?.id || "system", session?.name || "Admin", session?.role || "admin", "KENAIKAN_KELAS", "students", `Naik: ${jumlahNaik}, Lulus: ${jumlahLulus}, TA: ${body.tahun_ajaran}`]);

          send(req, res, 200, { ok: true });
        } catch (err) { sendDatabaseError(req, res, err); }
        return;
      }
    }

    // === BACKUP & RESTORE DATA HANDLERS ===
    if (req.method === "GET" && url.pathname.startsWith("/api/backup/")) {
      const type = url.pathname.replace("/api/backup/", "").toLowerCase().trim();
      // FIX S-01: Hapus penerimaan token via ?token= query string.
      // Token di URL bocor ke server log, browser history, dan proxy cache.
      // Gunakan session cookie atau Authorization header saja.
      const session = getSession(req);
      if (!session || (!isAdminRole(session.role) && !session.isSuperAdmin && !session.isAdmin)) {
        send(req, res, 403, { ok: false, error: "Akses khusus Admin / Pengurus." });
        return;
      }

      if (!dbPool) {
        send(req, res, 503, { ok: false, error: dbStatus.message });
        return;
      }

      try {
        const backupData = {};
        const tblResult = await dbPool.query("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'");
        const tables = tblResult.rows.map(r => r.tablename).filter(includeBackupTable);

        for (const table of tables) {
          const result = await dbPool.query(`SELECT * FROM public."${table}"`);
          backupData[table] = result.rows.map(row => redactBackupRow(table, row));
        }

        const dateStr = getSchoolDate();

        if (type === 'json') {
          const jsonStr = JSON.stringify({
            version: "1.0",
            exported_at: new Date().toISOString(),
            system: "Kurmon School System",
            note: "Kolom sensitif (password, api_key, token) telah dihapus dari backup ini.",
            tables: backupData
          }, null, 2);

          res.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="kurmon_full_backup_${dateStr}.json"`,
            "Access-Control-Allow-Origin": req.__corsOrigin || "*",
            "Access-Control-Allow-Credentials": "true"
          });
          res.end(jsonStr);
          return;
        }

        if (type === 'sql' || type === 'postgresql') {
          let sqlStr = `-- Kurmon Database SQL Dump Export\n-- Generated at: ${new Date().toISOString()}\n-- CATATAN: Kolom sensitif (password, api_key, token) telah diredaksi.\n\n`;
          for (const [tableName, rows] of Object.entries(backupData)) {
            if (!Array.isArray(rows) || rows.length === 0) continue;
            sqlStr += `-- Table: ${tableName}\n`;
            for (const row of rows) {
              const keys = Object.keys(row);
              const cols = keys.map(k => `"${k}"`).join(', ');
              const vals = keys.map(k => {
                const val = row[k];
                if (val === null || val === undefined) return 'NULL';
                if (typeof val === 'number' || typeof val === 'boolean') return val;
                if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
                return `'${String(val).replace(/'/g, "''")}'`;
              }).join(', ');
              sqlStr += `INSERT INTO "${tableName}" (${cols}) VALUES (${vals}) ON CONFLICT DO NOTHING;\n`;
            }
            sqlStr += `\n`;
          }

          res.writeHead(200, {
            "Content-Type": "application/sql; charset=utf-8",
            "Content-Disposition": `attachment; filename="kurmon_sql_dump_${dateStr}.sql"`,
            "Access-Control-Allow-Origin": req.__corsOrigin || "*",
            "Access-Control-Allow-Credentials": "true"
          });
          res.end(sqlStr);
          return;
        }

        if (type === 'excel') {
          const wb = new ExcelJS.Workbook();
          for (const [tableName, rows] of Object.entries(backupData)) {
            if (Array.isArray(rows) && rows.length > 0) {
              const sheetName = tableName.substring(0, 31);
              const ws = wb.addWorksheet(sheetName);
              const keys = Object.keys(rows[0]);
              ws.addRow(keys);
              rows.forEach(r => ws.addRow(keys.map(k => r[k])));
            }
          }
          const buf = await wb.xlsx.writeBuffer();
          res.writeHead(200, {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="kurmon_excel_export_${dateStr}.xlsx"`,
            "Access-Control-Allow-Origin": req.__corsOrigin || "*",
            "Access-Control-Allow-Credentials": "true"
          });
          res.end(buf);
          return;
        }

        send(req, res, 400, { ok: false, error: "Tipe backup tidak valid" });
      } catch (err) {
        console.error("Backup download error:", err);
        sendDatabaseError(req, res, err);
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/restore-backup") {
      const session = requireAuthenticated(req, res);
      if (!session) return;
      if (!isAdminRole(session.role) && !session.isSuperAdmin && !session.isAdmin) {
        send(req, res, 403, { ok: false, error: "Hanya Admin / Pengurus yang dapat memulihkan database." });
        return;
      }
      if (!dbPool) {
        send(req, res, 503, { ok: false, error: dbStatus.message });
        return;
      }

      try {
        const body = await readJsonBody(req, 150_000_000);
        const tables = body.tables || body;
        if (typeof tables !== 'object' || Array.isArray(tables)) {
          send(req, res, 400, { ok: false, error: "Format file JSON backup tidak valid." });
          return;
        }

        // FIX B-09: Ambil daftar tabel yang benar-benar ada di DB sebagai whitelist.
        // Ini mencegah tableName dari file upload diinterpolasi ke query sebelum divalidasi.
        const allowedTablesRes = await dbPool.query(
          "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'"
        );
        const allowedTables = new Set(allowedTablesRes.rows.map(r => r.tablename));

        // FIX B-09: Validasi nama kolom — hanya izinkan karakter alfanumerik dan underscore.
        const isSafeIdentifier = (name) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name);

        const client = await dbPool.connect();
        try {
          await client.query('BEGIN');

          for (const [tableName, rows] of Object.entries(tables)) {
            if (!Array.isArray(rows) || rows.length === 0) continue;
            // FIX B-09: Gunakan whitelist dari DB — skip tabel yang tidak dikenal
            if (!allowedTables.has(tableName)) {
              console.warn(`[Restore] Skip tabel tidak dikenal: ${tableName}`);
              continue;
            }

            try {
              await client.query(`TRUNCATE TABLE "${tableName}" CASCADE`);
            } catch (truncErr) {
              await client.query(`DELETE FROM "${tableName}"`);
            }

            for (const row of rows) {
              const keys = Object.keys(row);
              // FIX B-09: Validasi nama kolom sebelum diinterpolasi ke query
              const safeKeys = keys.filter(k => isSafeIdentifier(k));
              if (safeKeys.length === 0) continue;
              const cols = safeKeys.map(k => `"${k}"`).join(', ');
              const params = safeKeys.map((_, i) => `$${i + 1}`).join(', ');
              const values = safeKeys.map(k => {
                const val = row[k];
                if (typeof val === 'object' && val !== null) return JSON.stringify(val);
                return val;
              });

              await client.query(`INSERT INTO "${tableName}" (${cols}) VALUES (${params}) ON CONFLICT DO NOTHING`, values);
            }
          }

          await client.query('COMMIT');
          send(req, res, 200, { ok: true, message: "Database berhasil dipulihkan dari file backup." });
        } catch (err) {
          await client.query('ROLLBACK');
          console.error("Restore Transaction Error:", err);
          send(req, res, 500, { ok: false, error: "Gagal memulihkan database: " + err.message });
        } finally {
          client.release();
        }
      } catch (err) {
        console.error("Restore error:", err);
        send(req, res, 500, { ok: false, error: err.message });
      }
      return;
    }

    // === JURNAL HARIAN GURU & CATATAN WALIKELAS ===
    const jurnalCtx = { dbPool, send, sendDatabaseError, requireAuthenticated, getSession, readJsonBody, logAudit };
    // === ADMINISTRASI GURU & PERANGKAT AJAR ===
    const adminHandled = await handleAdministrasiRoutes(req, res, url, jurnalCtx);
    if (adminHandled !== false) return;

    const jurnalHandled = await handleJurnalRoutes(req, res, url, jurnalCtx);
    if (jurnalHandled !== false) return;

    // Catch-all 404 for unknown routes
    send(req, res, 404, { ok: false, error: "Not Found" });

  } catch (error) {
    console.error("Auth server error:", error);
    send(req, res, 500, { ok: false, error: error.message || "Internal server error" });
  }
});

// ==================== TEACHER SCHEDULE PUSH NOTIFICATION CRON ====================
// Berjalan setiap menit untuk memeriksa jadwal mengajar dan mengirim Push Notification ke HP guru tepat waktu
cron.schedule('* * * * *', async () => {
  if (dbPool) {
    try {
      await checkAndSendTeacherScheduleReminders(dbPool);
    } catch (e) {
      console.error("[CRON] Gagal memproses pengingat jadwal guru:", e.message);
    }
  }
});

// ==================== HIKVISION SYNC CRON ====================
cron.schedule('*/5 * * * *', async () => {
  try {
    await pullHikvisionLogs();
    try { await pushAttendanceRelay(dbPool); } catch (error) { console.error('[Attendance Relay]', error.message); }
    await autoSyncGuruAttendanceToAppData();
    await autoSyncStudentAttendanceToAppData();
  } catch (e) {
    console.error(e);
  }
});

// Status mesin harus tetap terkirim meski penarikan atau pengiriman log tertunda.
cron.schedule('*/5 * * * *', async () => {
  try { await pushDeviceHealthRelay(dbPool); } catch (error) { console.error('[Attendance Relay Heartbeat]', error.message); }
});

cron.schedule('0 12 * * *', () => {
  console.log("[CRON] Mengirim Rekap Harian ke Wali Kelas...");
  sendDailyClassSummary().catch(console.error);
}, { timezone: 'Asia/Jakarta' });

// ==================== TELEGRAM DEVICE STATUS CRON (05:00 WIB & 20:00 WIB) ====================
cron.schedule('0 5 * * *', async () => {
  console.log("[CRON] 📟 Mengirim Laporan Kesiapan Mesin Absensi Pagi (05:00 WIB)...");
  try {
    const { sendScheduledDeviceStatusReport } = await import('./telegram-bot.mjs');
    await sendScheduledDeviceStatusReport('05:00');
  } catch (e) {
    console.error("[CRON] Gagal kirim status mesin pagi 05:00:", e.message);
  }
}, { timezone: 'Asia/Jakarta' });

cron.schedule('0 20 * * *', async () => {
  console.log("[CRON] 📟 Mengirim Laporan Status Penutupan Mesin Absensi Malam (20:00 WIB)...");
  try {
    const { sendScheduledDeviceStatusReport } = await import('./telegram-bot.mjs');
    await sendScheduledDeviceStatusReport('20:00');
  } catch (e) {
    console.error("[CRON] Gagal kirim status mesin malam 20:00:", e.message);
  }
}, { timezone: 'Asia/Jakarta' });

// ==================== TELEGRAM MORNING ATTENDANCE REPORT CRON (07:05 WIB) ====================
cron.schedule('5 7 * * *', async () => {
  console.log("[CRON] ⏰ Mengirim Laporan Absensi Lengkap Pagi (07:05 WIB) ke Telegram...");
  try {
    await pullHikvisionLogs();
    const { sendDailyMorningAttendanceReport } = await import('./telegram-bot.mjs');
    await sendDailyMorningAttendanceReport();
  } catch (e) {
    console.error("[CRON] Gagal mengirim laporan absensi pagi 07:05:", e.message);
  }
}, { timezone: 'Asia/Jakarta' });

// ==================== TELEGRAM DAILY REPORT CRON ====================
cron.schedule('0 16 * * *', async () => {
  console.log("[CRON] Mengirim Laporan Harian Aplikasi ke Telegram...");
  try {
    const { sendTelegramAlert } = await import('./telegram-bot.mjs');
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    
    const loginStats = await dbPool.query(`SELECT COUNT(*) as cnt FROM audit_logs WHERE action='LOGIN' AND created_at >= CURRENT_DATE`);
    const studentAbsensi = await dbPool.query(`SELECT status, COUNT(*) as cnt FROM kedisiplinan_absensi WHERE tanggal = $1 AND COALESCE(approval_status, 'approved') = 'approved' GROUP BY status`, [today]);
    
    let hadirs = 0, telats = 0, izins = 0, sakits = 0, alpas = 0;
    for (const r of studentAbsensi.rows) {
      const s = String(r.status || '').toLowerCase();
      const cnt = parseInt(r.cnt, 10) || 0;
      if (s === 'hadir') hadirs += cnt;
      else if (s === 'terlambat') telats += cnt;
      else if (s === 'izin') izins += cnt;
      else if (s === 'sakit') sakits += cnt;
      else if (s === 'alpa') alpas += cnt;
    }

    // Ambil log kehadiran dan keterlambatan dari mesin Hikvision hari ini
    try {
      const confRes = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'hikvision_attendance_config' LIMIT 1");
      let lateLimit = "07:00";
      if (confRes.rows.length > 0 && confRes.rows[0].data) {
        const conf = typeof confRes.rows[0].data === 'string' ? JSON.parse(confRes.rows[0].data) : confRes.rows[0].data;
        lateLimit = conf?.siswa?.masuk_late || "07:00";
      }

      const [hikHadirRes, hikLateRes] = await Promise.all([
        dbPool.query(`
          SELECT COUNT(DISTINCT employee_id) as cnt 
          FROM hikvision_logs 
          WHERE timestamp::date = $1::date
            AND person_type = 'siswa'
            AND event_type ~ '^[0-9]+-(38|75|104)$'
        `, [today]),
        dbPool.query(`
          SELECT COUNT(*) as cnt FROM (
            SELECT employee_id, MIN(timestamp) as first_tap
            FROM hikvision_logs 
            WHERE timestamp::date = $1::date 
              AND person_type = 'siswa'
              AND event_type ~ '^[0-9]+-(38|75|104)$'
            GROUP BY employee_id
            HAVING TO_CHAR(MIN(timestamp), 'HH24:MI') > $2
          ) sub
        `, [today, lateLimit])
      ]);

      const hikHadirCount = parseInt(hikHadirRes.rows[0]?.cnt || 0, 10);
      const hikLateCount = parseInt(hikLateRes.rows[0]?.cnt || 0, 10);

      // Jika rekap manual hadir masih kosong, ambil dari mesin
      if (hadirs === 0 && hikHadirCount > 0) {
        hadirs = hikHadirCount;
      }
      telats = Math.max(telats, hikLateCount);
    } catch (hikErr) {
      console.warn("[CRON] Gagal membaca log Hikvision untuk laporan Telegram:", hikErr.message);
    }
    
    let secBlockedToday = 0;
    let bugsToday = 0;
    try {
      const [secRes, bugRes] = await Promise.all([
        dbPool.query(
          `SELECT COUNT(*)::int AS cnt FROM audit_logs
           WHERE created_at >= NOW() - INTERVAL '24 hours'
             AND action IN ('SECURITY_SQLI_DETECTED','SECURITY_PROBE_DETECTED','SECURITY_FILE_INJECTION','SECURITY_FILE_TAMPER','SECURITY_INTRUSION','SECURITY_IP_AUTOBAN','SECURITY_MASS_DELETE','SECURITY_ROLE_ESCALATION')`
        ),
        dbPool.query(
          `SELECT COUNT(*)::int AS cnt FROM audit_logs
           WHERE created_at >= NOW() - INTERVAL '24 hours'
             AND action IN ('NEW_SERVER_BUG','FRONTEND_RUNTIME_BUG')`
        ),
      ]);
      secBlockedToday = secRes.rows[0]?.cnt || 0;
      bugsToday = bugRes.rows[0]?.cnt || 0;
    } catch {}
    const fimFilesCount = global._kurmonFim?.getStatus?.()?.totalFiles || 0;
    const bannedCountNow = getBannedIps().length;

    let reportText = `📊 <b>LAPORAN HARIAN SISTEM</b>\n\n`;
    reportText += `📅 <b>Tanggal:</b> ${new Date().toLocaleDateString('id-ID', {timeZone: 'Asia/Jakarta'})}\n\n`;
    reportText += `🔹 <b>Total Login Hari Ini:</b> ${loginStats.rows[0]?.cnt || 0} pengguna\n\n`;
    
    reportText += `🔹 <b>Rekap Kehadiran Siswa:</b>\n`;
    reportText += `• Hadir: <b>${hadirs}</b> siswa\n`;
    reportText += `• Terlambat: <b>${telats}</b> siswa\n`;
    reportText += `• Izin: <b>${izins}</b> surat\n`;
    reportText += `• Sakit: <b>${sakits}</b> surat\n`;
    reportText += `• Alpa / Tanpa Keterangan: <b>${alpas}</b> siswa\n\n`;

    reportText += `🛡️ <b>Keamanan &amp; Stabilitas (24 Jam):</b>\n`;
    reportText += `• Serangan/Anomali Diblokir: <b>${secBlockedToday}</b> kejadian\n`;
    reportText += `• IP Diblokir Aktif: <b>${bannedCountNow}</b> IP\n`;
    reportText += `• Bug Baru Terdeteksi: <b>${bugsToday}</b> kejadian\n`;
    reportText += `• Integritas File (FIM): <b>${fimFilesCount}</b> berkas dipantau\n\n`;
    
    reportText += `<i>${secBlockedToday > 0 || bugsToday > 0 ? 'Gunakan /alerts atau /security untuk rincian insiden.' : 'Sistem beroperasi dengan normal dan aman.'}</i>`;
    
    await sendTelegramAlert('dailyReport', reportText, 'info');
  } catch(e) {
    console.error("[CRON] Gagal mengirim laporan harian telegram:", e);
  }
}, { timezone: 'Asia/Jakarta' });

// ==================== GOOGLE DRIVE BACKUP CRON ====================
cron.schedule('0 2 * * *', async () => {
  console.log("[CRON] Memulai otomatisasi Google Drive Backup...");
  try {
    const { rows } = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'google_drive' AND is_active = true LIMIT 1");
    if (rows.length === 0 || !rows[0].api_key) {
      console.log("[CRON] Batal backup: Service Account Google Drive belum disetel/tidak aktif.");
      return;
    }
    if (rows[0].extra_config?.backup_enabled === false) {
      console.log('[CRON] Backup Google Drive dijeda dari konfigurasi.');
      return;
    }
    
    let credentials;
    try {
      credentials = JSON.parse(rows[0].api_key);
    } catch (e) {
      console.log("[CRON] Batal backup: Format kredensial Google Drive bukan JSON yang valid.");
      return;
    }

    const target = await getSharedDriveBackupTarget(credentials, rows[0].extra_config?.folder_id);
    const { runBackupJson } = await import('./auto-backup.mjs');
    const backupResult = await runBackupJson();
    const uploaded = await uploadBackupToSharedDrive({ ...target, filePath: backupResult.filePath, fileName: backupResult.fileName });
    
    console.log(`[CRON] Backup berhasil. File ID: ${uploaded.id}`);
    await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
      ['system', 'Sistem Cron', 'system', 'GDRIVE_BACKUP', 'database', `Backup harian otomatis sukses. ID: ${uploaded.id}`]);

  } catch (error) {
    console.error("[CRON] Google Drive Backup Error:", error);
    await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
      ['system', 'Sistem Cron', 'system', 'GDRIVE_BACKUP_ERROR', 'database', `Backup harian gagal: ${error.message}`]);
  }
}, { timezone: "Asia/Jakarta" });

// ==================== CLOUDFLARE R2 BACKUP CRON ====================
cron.schedule('30 2 * * *', async () => {
  console.log("[CRON] Memulai otomatisasi Cloudflare R2 Backup...");
  try {
    const { rows } = await dbPool.query("SELECT api_key, extra_config FROM api_keys WHERE service_name = 'cloudflare_r2' AND is_active = true LIMIT 1");
    if (rows.length === 0 || !rows[0].api_key || !rows[0].extra_config?.endpoint || !rows[0].extra_config?.bucket) {
      console.log("[CRON] Batal backup: Cloudflare R2 belum dikonfigurasi atau tidak aktif.");
      return;
    }
    
    const credentials = JSON.parse(rows[0].api_key);
    const endpoint = rows[0].extra_config.endpoint;
    const bucket = rows[0].extra_config.bucket;

    const backupData = {};
    const tblResult = await dbPool.query("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'");
    const tables = tblResult.rows.map(r => r.tablename).filter(includeBackupTable);

    for (const table of tables) {
      const result = await dbPool.query(`SELECT * FROM public."${table}"`);
      backupData[table] = result.rows.map((row) => redactBackupRow(table, row));
    }

    const backupJsonStr = JSON.stringify(backupData, null, 2);
    const fileName = `Backup_Kurmon_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    
    const s3 = new S3Client({
      region: "auto",
      endpoint: endpoint,
      credentials: {
        accessKeyId: credentials.accessKeyId,
        secretAccessKey: credentials.secretAccessKey,
      },
    });

    await s3.send(new PutObjectCommand({
      Bucket: bucket,
      Key: fileName,
      Body: backupJsonStr,
      ContentType: "application/json",
    }));
    
    console.log(`[CRON] Backup Cloudflare R2 berhasil.`);
    await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
      ['system', 'Sistem Cron', 'system', 'R2_BACKUP', 'database', `Backup harian otomatis sukses dikirim ke Cloudflare R2.`]);

  } catch (error) {
    console.error("[CRON] Cloudflare R2 Backup Error:", error);
    await dbPool.query("INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)",
      ['system', 'Sistem Cron', 'system', 'R2_BACKUP_ERROR', 'database', `Backup harian gagal dikirim: ${error.message}`]);
  }
}, { timezone: "Asia/Jakarta" });

const PORT = Number.parseInt(process.env.AUTH_PORT || "4174", 10);
server.listen(PORT, AUTH_BIND_HOST, async () => {
  console.log(`Auth server running on port ${PORT} (bind: ${AUTH_BIND_HOST})`);
  if (dbPool) {
    // Initialize Web Push Keys
    await initializeWebPush(dbPool);
    // Initialize BK module tables (once, not on every request)
    await initBkTables(dbPool);
    // Initialize Telegram Bot monitoring
    initTelegramBot(dbPool).catch(err => console.warn('[TelegramBot] Init error:', err.message));
    // Start File Integrity Monitor (deteksi sisipan / modifikasi file tak terduga di server)
    if (process.env.DISABLE_FIM !== '1') {
      const FIM_DEPLOY_GRACE_MS = 15 * 60_000;
      const fim = createFileIntegrityMonitor({
        rootDir,
        dirs: ['server', 'scripts', 'public', 'dist'],
        extraFiles: ['package.json', '.env'],
        intervalMs: 5 * 60_000,
        onAnomaly: (result) => {
          const parts = [];
          if (result.added.length > 0) parts.push(`File BARU disisipkan (${result.added.length}): ${result.added.slice(0, 8).join(', ')}`);
          if (result.modified.length > 0) parts.push(`File DIMODIFIKASI (${result.modified.length}): ${result.modified.slice(0, 8).join(', ')}`);
          if (result.deleted.length > 0) parts.push(`File DIHAPUS (${result.deleted.length}): ${result.deleted.slice(0, 8).join(', ')}`);
          if (result.suspicious.length > 0) {
            parts.push(`Indikasi berbahaya: ${result.suspicious.slice(0, 5).map(s => `${s.file} (${s.reason})`).join(', ')}`);
          }
          const sendAlert = () => dispatchSecurityAlert({
            type: 'fileInjection',
            action: 'SECURITY_FILE_TAMPER',
            level: 'critical',
            message: `Perubahan / sisipan file server terdeteksi di luar deploy resmi!\n\n${parts.join('\n')}`,
            detail: parts.join(' | '),
            dedupeKey: `fim:${result.added.join(',')}:${result.modified.join(',')}`,
          });
          // Tanda webshell → kirim seketika.
          if (result.suspicious.some((s) => s.reason !== 'NEW_SCRIPT_FILE')) {
            sendAlert();
            return;
          }
          // Deploy resmi (git merge di VPS) mengubah ./server yang di-mount ke kontainer beberapa menit
          // sebelum kontainer dibangun ulang & di-restart. Tunda peringatan: bila proses ini sudah diganti
          // oleh deploy, timer ikut mati dan tidak ada alarm palsu. Masih hidup → perubahan di luar deploy.
          setTimeout(sendAlert, FIM_DEPLOY_GRACE_MS).unref?.();
        },
      });
      const initial = fim.start();
      global._kurmonFim = fim;
      registerFileIntegrityMonitor(fim);
      console.log(`[FIM] File Integrity Monitor aktif (${initial.totalFiles} berkas dipantau setiap 5 menit).`);
    }
    registerSecurityIpController({
      getBannedIps,
      unbanIp: (targetIp) => {
        const removed = unbanIp(targetIp);
        if (removed) saveBannedIpsToDb(dbPool).catch(() => {});
        return removed;
      },
      revokeSessionsByTarget,
      listActiveSessionsSummary,
    });

    // Muat kembali daftar IP yang masih dalam masa blokir otomatis sebelum restart
    loadBannedIpsFromDb(dbPool)
      .then((count) => {
        if (count > 0) console.log(`[Security] Memuat ${count} IP terblokir aktif dari database.`);
      })
      .catch(() => {});

    // Migrasi otomatis sandi plaintext lama (mis. '123') ke hash PBKDF2 tanpa mengubah status isDefaultPassword
    migratePlaintextPasswordsToPbkdf2(dbPool, hashPassword)
      .then((res) => {
        if (res.total > 0) {
          console.log(`[SecurityMigration] Berhasil mengamankan ${res.total} sandi plaintext ke PBKDF2 (guru: ${res.teachers}, staf: ${res.staffs}, siswa: ${res.students}).`);
        }
      })
      .catch(() => {});
    // Set database pool untuk auto-backup JSON
    const { setBackupDbPool } = await import('./auto-backup.mjs');
    setBackupDbPool(dbPool);

    // Initial sync of attendance from machine to relational tables
    setTimeout(async () => {
      try {
        await autoSyncGuruAttendanceToAppData();
        await autoSyncStudentAttendanceToAppData();
      } catch (e) {
        console.warn('[Startup] Initial attendance sync error:', e.message);
      }
    }, 3000);

    // Health Monitor: Trafik & Resource
    setInterval(() => {
      const memory = process.memoryUsage();
      const heapMB = memory.heapUsed / 1024 / 1024;
      const rpm = globalRequestCount;
      globalRequestCount = 0; // reset

      // Alert jika traffic tinggi (misal > 500 requests per menit)
      if (rpm > 500) {
        sendTelegramAlert('serverError', `🚦 Trafik Server Sangat Tinggi!\n\nPermintaan: ${rpm} req/menit\nRAM terpakai: ${heapMB.toFixed(2)} MB`, 'warning').catch(() => {});
      }
      
      // Alert jika memori hampir penuh (misal > 500MB)
      if (heapMB > 500) {
        sendTelegramAlert('serverError', `🚨 RAM Server Kritis!\n\nTerpakai: ${heapMB.toFixed(2)} MB\nMohon periksa beban server.`, 'critical').catch(() => {});
      }
    }, 60000).unref(); // Cek tiap 1 menit

  } else {
    console.warn("[PUSH] Database not initialized, skipping Web Push setup.");
    console.warn("[BK] Database not initialized, skipping BK tables setup.");
    console.warn("[TelegramBot] Database not initialized, skipping bot setup.");
  }
});

// Penanganan Crash Otomatis
// FIX M-05: Tambah setTimeout safety net — jika sendTelegramAlert hang (network timeout),
// server tetap exit dalam 5 detik, tidak menunggu selamanya.
process.on('uncaughtException', (err) => {
  console.error("FATAL UNCAUGHT EXCEPTION:", err);
  // Safety net: paksa exit setelah 5 detik jika Telegram alert hang
  const forceExit = setTimeout(() => process.exit(1), 5000);
  forceExit.unref(); // jangan tahan event loop jika Telegram cepat selesai
  sendTelegramAlert('serverError', `🔥 SERVER CRASH (Uncaught Exception)\n\nError: ${err.message}\nStack: ${String(err.stack).slice(0,200)}`, 'critical')
    .catch(() => {})
    .finally(() => process.exit(1));
});

process.on('unhandledRejection', (reason, promise) => {
  console.error("FATAL UNHANDLED REJECTION:", reason);
  // Safety net: paksa exit setelah 5 detik jika Telegram alert hang
  const forceExit = setTimeout(() => process.exit(1), 5000);
  forceExit.unref();
  sendTelegramAlert('serverError', `🔥 SERVER CRASH (Unhandled Rejection)\n\nReason: ${String(reason).slice(0, 200)}`, 'critical')
    .catch(() => {})
    .finally(() => process.exit(1));
});

// restarted
