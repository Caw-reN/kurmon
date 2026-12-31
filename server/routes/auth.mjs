import { randomBytes } from 'node:crypto';
import { preserveMasterAccountAccess } from '../utils/masterAccountAccess.mjs';
import { hashPassword } from "../../src/utils/auth.js";
import { authCookieHeader, readAuthCookie } from '../utils/authSessionCookie.mjs';
import { getClientIp } from '../utils/clientIp.mjs';
import { adminDeviceCookie, buildOtpAuthUri, canTrustAdminDevice, consumeAdminCode, createAdminDevice, createTotpSecret, disableAdminTwoFactor, enableAdminTwoFactor, isTrustedAdminDevice, loadAdminTwoFactor, matchTotpStep, readAdminDeviceCookie } from '../utils/adminTwoFactor.mjs';
import { createAccountTicketStore, createPasswordResetOtpStore, isGuessablePassword, maskSecretsInMessage } from '../utils/passwordResetOtp.mjs';

const activeCaptchas = new Map();
const loginAttempts = new Map();     // keyed by username
const loginAttemptsByIp = new Map(); // keyed by IP — prevents enumeration attacks
const passwordChangeFailures = new Map(); // keyed by session token for admin re-verification
const forgotPasswordAttemptsByIp = new Map(); // keyed by IP — rate-limits forgot-password endpoints

const FORGOT_PASSWORD_WINDOW_MS = 15 * 60 * 1000;
const FORGOT_PASSWORD_MAX_ATTEMPTS = 12;

const passwordResetOtp = createPasswordResetOtpStore();
const defaultPasswordTickets = createAccountTicketStore();
let pendingTwoFactor = null; // pemasangan autentikator yang menunggu konfirmasi kode pertama
const DEFAULT_PASSWORD_MESSAGE = 'Anda belum pernah mengganti kata sandi dan masih memakai sandi bawaan. Ini meningkatkan risiko kebocoran data. Hubungi Admin atau masukkan nomor yang bisa dihubungi untuk menerima sandi baru.';
// Sengaja HTTP 200 + ok:false: ini bukan percobaan ilegal, jadi tidak boleh memicu alarm/blokir IP sekolah.
const defaultPasswordReply = (account) => ({
  ok: false,
  code: 'DEFAULT_PASSWORD',
  error: DEFAULT_PASSWORD_MESSAGE,
  ticket: account ? defaultPasswordTickets.issue(account) : null,
});
const RESET_REPLY_WITH_OTP = 'Jika data cocok, kode 6 digit sudah dikirim ke WhatsApp yang terdaftar. Berlaku 10 menit.';
const RESET_REPLY_MANUAL = 'Jika data cocok, permintaan diteruskan ke Admin. Temui Admin langsung dengan membawa kartu identitas.';

const normalizePhone = (value) => String(value || '').replace(/[^0-9]/g, '').replace(/^0/, '62');

/** Cari akun hanya lewat identifier eksplisit (kode/NIP/NIS), bukan nama. */
const findResetAccount = async (dbPool, rawUsername) => {
  const username = String(rawUsername || '').trim().toLowerCase();
  if (!username) return null;
  const [teachers, staffs, students] = (await Promise.all([
    dbPool.query('SELECT payload FROM mst_teachers'),
    dbPool.query('SELECT payload FROM mst_staffs'),
    dbPool.query('SELECT payload FROM mst_students'),
  ])).map(({ rows }) => rows.map(({ payload }) => (typeof payload === 'string' ? JSON.parse(payload) : payload)).filter(Boolean));
  const same = (value) => String(value || '').trim().toLowerCase() === username;

  let role = 'guru';
  let person = teachers.find(t => same(t.code));
  if (!person) { role = 'karyawan'; person = staffs.find(t => same(t.code || t.staff_code) || same(t.nip)); }
  if (!person) { role = 'siswa'; person = students.find(t => same(t.nis) || same(t.code)); }
  if (!person) return null;
  const code = String((role === 'siswa' ? person.nis || person.code : person.code || person.staff_code) || username).trim();
  return {
    key: `${role}:${code.toLowerCase()}`,
    role,
    username: code,
    name: person.name || person.nama || code,
    phone: (role === 'siswa' ? person.wa_ortu || person.phone : person.phone) || '',
  };
};

/**
 * Simpan ke antrean admin. Permintaan terverifikasi menggantikan yang belum terverifikasi.
 * Permintaan dengan nomor berbeda untuk akun yang sama sengaja tampil berdampingan supaya admin
 * melihat ada lebih dari satu orang yang mengaku sebagai pemilik akun.
 */
const queueResetRequest = async (dbPool, account, verified, extra = {}) => {
  const request = {
    id: `${Date.now()}-${randomBytes(4).toString('hex')}`,
    role: account.role,
    username: account.username,
    name: account.name,
    whatsapp: account.phone,
    verified,
    status: 'pending',
    requestedAt: new Date().toISOString(),
    ...extra,
  };
  await dbPool.query(`
    UPDATE app_data
    SET data = jsonb_set(data::jsonb, '{passwordResetRequests}',
        jsonb_build_array($1::jsonb) || COALESCE((
          SELECT jsonb_agg(request ORDER BY position)
          FROM jsonb_array_elements(COALESCE(data::jsonb->'passwordResetRequests', '[]'::jsonb)) WITH ORDINALITY AS item(request, position)
          WHERE NOT ($4::boolean AND lower(request->>'username') = lower($2) AND request->>'role' = $3 AND request->>'status' = 'pending')
        ), '[]'::jsonb))::text,
        updated_at = CURRENT_TIMESTAMP
    WHERE store_key = 'main_store'
      AND ($4::boolean OR NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(COALESCE(data::jsonb->'passwordResetRequests', '[]'::jsonb)) request
        WHERE lower(request->>'username') = lower($2) AND request->>'role' = $3 AND request->>'status' = 'pending'
          AND (request->>'verified' = 'true' OR COALESCE(request->>'whatsapp', '') = $5)
      ))
  `, [JSON.stringify(request), account.username, account.role, verified, String(request.whatsapp || '')]);
};

/** Kirim OTP ke nomor TERDAFTAR (bukan nomor yang diketik). true bila gateway menerima pesan. */
const sendResetOtp = async (dbPool, token, account, code) => {
  const message = `Ada permintaan reset sandi untuk akun sekolah ${account.username}.\nKode verifikasi: ${code}\nBerlaku 10 menit. Jangan berikan kode ini kepada siapa pun, termasuk yang mengaku admin.\nBukan Anda yang meminta? Abaikan pesan ini, sandi Anda tidak berubah.`;
  let ok = false;
  let result = {};
  try {
    const response = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: normalizePhone(account.phone), message, countryCode: '62' }),
      signal: AbortSignal.timeout(15_000),
    });
    result = await response.json();
    ok = response.ok && result.status !== false;
  } catch (err) {
    result = { error: err.message };
  }
  await dbPool.query(
    'INSERT INTO whatsapp_logs (phone, recipient_name, message, status, trigger_type, response_data) VALUES ($1,$2,$3,$4,$5,$6)',
    [normalizePhone(account.phone), account.name, maskSecretsInMessage(message), ok ? 'sent' : 'failed', 'reset_password_otp', JSON.stringify(result)],
  ).catch(err => console.warn('Reset OTP log error:', err.message));
  return ok;
};

const checkForgotPasswordRateLimit = (req) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const entry = forgotPasswordAttemptsByIp.get(ip);
  if (!entry || now - entry.windowStart > FORGOT_PASSWORD_WINDOW_MS) {
    forgotPasswordAttemptsByIp.set(ip, { count: 1, windowStart: now });
    return { allowed: true };
  }
  entry.count += 1;
  if (entry.count > FORGOT_PASSWORD_MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((FORGOT_PASSWORD_WINDOW_MS - (now - entry.windowStart)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
};

// IP helper diimpor dari ../utils/clientIp.mjs (anti-spoofing X-Forwarded-For)

// Cleanup memory leak prevention
// BUG-02/04 FIX: Hanya hapus entry yang sudah pernah dikunci (lockUntil > 0) DAN
// masa blokirnya sudah habis. Entry dengan lockUntil=0 (belum pernah locked) TIDAK
// dihapus, sehingga counter percobaan login tidak direset tiap jam.
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of loginAttempts.entries()) {
    // Hapus hanya jika: sudah pernah dikunci (lockUntil > 0) DAN waktu blokir sudah habis
    if (val.lockUntil > 0 && val.lockUntil < now) loginAttempts.delete(key);
  }
  for (const [key, val] of loginAttemptsByIp.entries()) {
    if (val.lockUntil > 0 && val.lockUntil < now) loginAttemptsByIp.delete(key);
  }
  for (const [key, val] of passwordChangeFailures.entries()) {
    if (now - val.updatedAt > 15 * 60 * 1000) passwordChangeFailures.delete(key);
  }
  for (const [key, val] of forgotPasswordAttemptsByIp.entries()) {
    if (now - val.windowStart > FORGOT_PASSWORD_WINDOW_MS) forgotPasswordAttemptsByIp.delete(key);
  }
}, 3600000).unref(); // 1 jam; tidak menahan proses saat server ditutup


export async function handleAuthRoutes(req, res, url, ctx) {
  const {
    dbPool,
    sendDatabaseError,
    requireAuthenticated,
    readJsonBody,
    readMainPayload,
    createDatabaseUnavailableError,
    verifyPassword,
    createSession,
    ensureDatabaseReadable,
    normalizeServerRole,
    dbStatus,
    logAudit,
    sessions,
    getSession,
    getBearerToken
  } = ctx;

  let send = ctx.send;
  let deviceCookie;

  const setAuthCookie = (token, createdAt) => {
    if (!token || !res?.setHeader) return;
    const cookie = authCookieHeader(req, token, createdAt);
    res.setHeader('Set-Cookie', deviceCookie ? [cookie, deviceCookie] : cookie);
  };

  const clearAuthCookie = () => {
    if (!res?.setHeader) return;
    res.setHeader('Set-Cookie', authCookieHeader(req));
  };

  if (req.method === "GET" && url.pathname === "/api/auth/ping") {
    send(req, res, 200, { ok: true, database: dbStatus });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/auth/session') {
    let session = getSession(req);
    const oldCredential = readAuthCookie(req);
    if (!session || !oldCredential || oldCredential !== getBearerToken(req)) {
      send(req, res, 401, { ok: false, error: 'Sesi browser sudah kedaluwarsa.' });
      return true;
    }
    if (!session.sessionId || !session.cookieOnly) {
      // Retire the legacy credential before returning the replacement cookie.
      sessions.delete(oldCredential);
      await ctx.deleteSessionFromDb(oldCredential);
      const replacement = await createSession(session.role, session);
      session = sessions.get(replacement);
      setAuthCookie(replacement, session.createdAt);
    }
    const keys = ['sessionId', 'role', 'id', 'username', 'code', 'name', 'nis', 'division', 'subrole',
      'walasClass', 'isWalas', 'isBK', 'isBPBK', 'isKesiswaan', 'isKurikulum', 'isHubin', 'isSarpras',
      'isAdmin', 'isSuperAdmin', 'class_name', 'kelas', 'jurusan', 'major', 'photo',
      'isDefaultPassword', 'hasChangedPassword', 'mustChangePassword'];
    const user = Object.fromEntries(keys.filter(key => session[key] !== undefined).map(key => [key, session[key]]));
    send(req, res, 200, { ok: true, user });
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/logout") {
    clearAuthCookie();
    const token = ctx.getBearerToken ? ctx.getBearerToken(req) : (String(req.headers?.authorization || "").startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : "");
    if (token && ctx.sessions && getSession(req)) {
      ctx.sessions.delete(token);
      // BUG-03 FIX: Hapus dari PostgreSQL juga agar session tidak tersisa di DB
      if (ctx.deleteSessionFromDb) await ctx.deleteSessionFromDb(token);
      if (ctx.saveSessions) ctx.saveSessions();
    }
    send(req, res, 200, { ok: true });
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/auth/captcha") {
    const id = randomBytes(16).toString("hex");
    // FIX BUG-08: Captcha lebih kompleks (angka puluhan dan variasi operator)
    const num1 = Math.floor(Math.random() * 90) + 10;
    const num2 = Math.floor(Math.random() * 10) + 1;
    const ops = ['+', '-', '*'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let answer = 0;
    if (op === '+') answer = num1 + num2;
    else if (op === '-') answer = num1 - num2;
    else answer = num1 * num2;
    // Cleanup expired captchas and cap map size to prevent memory growth
    const now = Date.now();
    for (const [key, val] of activeCaptchas.entries()) {
      if (val.expires < now) {
        activeCaptchas.delete(key);
      }
    }
    while (activeCaptchas.size >= 2000) {
      const oldestKey = activeCaptchas.keys().next().value;
      if (!oldestKey) break;
      activeCaptchas.delete(oldestKey);
    }
    activeCaptchas.set(id, { answer: String(answer), expires: now + 5 * 60 * 1000 });
    
    send(req, res, 200, { ok: true, id, question: `${num1} ${op} ${num2} = ?` });
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/sync") {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    const sessionRole = normalizeServerRole(session.role);
    const allowedRoles = ["admin", "superadmin", "tu", "tata_usaha"];
    if (!allowedRoles.includes(sessionRole)) {
      send(req, res, 403, { ok: false, error: "Hanya admin atau tata usaha yang dapat melakukan sinkronisasi akun." });
      return true;
    }
    try {
      if (!dbPool) throw createDatabaseUnavailableError();
      const body = await readJsonBody(req);
      const nextAdmin = body.adminUser;
      const nextTeachers = Array.isArray(body.teachers) ? body.teachers : null;
      const nextStaffs = Array.isArray(body.staffs) ? body.staffs : null;

      const existingPayload = await readMainPayload();
      if (!existingPayload) throw new Error("Payload not found in database.");

      const mergedPayload = { ...existingPayload };
      if (nextAdmin && ['admin', 'superadmin'].includes(sessionRole)) {
        mergedPayload.adminUser = {
          ...existingPayload.adminUser,
          ...nextAdmin,
          // Sandi admin hanya boleh berubah melalui /change-password setelah verifikasi sandi lama.
          password: existingPayload.adminUser?.password,
          hasChangedPassword: existingPayload.adminUser?.hasChangedPassword,
          passwordChangedAt: existingPayload.adminUser?.passwordChangedAt,
        };
      }
      if (nextTeachers) {
        const dbTeachers = await dbPool.query("SELECT payload FROM mst_teachers").catch(() => ({ rows: [] }));
        const dbTeacherMap = new Map();
        for (const r of dbTeachers.rows) {
          const pl = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
          if (pl) {
            dbTeacherMap.set(String(pl.code).toLowerCase().trim(), pl);
          }
        }

        mergedPayload.teachers = nextTeachers.map((t) => {
          const codeKey = String(t.code || "").toLowerCase().trim();
          const dbPl = dbTeacherMap.get(codeKey);
          const old = (existingPayload.teachers || []).find((ot) => ot.code === t.code);
          if (!['admin', 'superadmin'].includes(sessionRole)) return preserveMasterAccountAccess(t, { ...old, ...dbPl });
          return {
            ...t,
            password: t.password || dbPl?.password || old?.password,
            hasChangedPassword: t.hasChangedPassword ?? dbPl?.hasChangedPassword ?? old?.hasChangedPassword ?? false
          };
        });
      }
      
      if (nextStaffs) {
        const dbStaffs = await dbPool.query("SELECT payload FROM mst_staffs").catch(() => ({ rows: [] }));
        const dbStaffMap = new Map();
        for (const r of dbStaffs.rows) {
          const pl = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
          if (pl) {
            dbStaffMap.set(String(pl.id || pl.code || pl.staff_code).toLowerCase().trim(), pl);
          }
        }

        mergedPayload.staffs = nextStaffs.map((s) => {
          const idKey = String(s.id || s.code || s.staff_code || "").toLowerCase().trim();
          const dbPl = dbStaffMap.get(idKey);
          const old = (existingPayload.staffs || []).find((os) => os.id === s.id);
          if (!['admin', 'superadmin'].includes(sessionRole)) return preserveMasterAccountAccess(s, { ...old, ...dbPl });
          return {
            ...s,
            password: s.password || dbPl?.password || old?.password,
            hasChangedPassword: s.hasChangedPassword ?? dbPl?.hasChangedPassword ?? old?.hasChangedPassword ?? false
          };
        });
      }

      const dataString = JSON.stringify(mergedPayload);
      await dbPool.query(
        `INSERT INTO app_data (store_key, data) VALUES ('main_store', $1)
         ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP`,
        [dataString]
      );
      send(req, res, 200, { ok: true });
    } catch (err) {
      console.error("Sync error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/login") {
    if (typeof ctx.isLoginRateLimited === 'function' && ctx.isLoginRateLimited(req)) {
      send(req, res, 429, {
        ok: false,
        error: 'Terlalu banyak percobaan login dari perangkat Anda. Coba lagi dalam 15 menit.'
      });
      return true;
    }
    const body = await readJsonBody(req, 16_000);
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    const safeLogUsername = username.replace(/[<>"'`\r\n;]/g, '').slice(0, 64) || 'unknown';
    const clientIp = getClientIp(req);

    // Tolak karakter injeksi HTML/SQL pada username sebelum menyentuh DB atau mencemari audit_logs
    if (username.length > 80 || /[<>"'`;\\]|--|\/\*/.test(username)) {
      const ipAtt = loginAttemptsByIp.get(clientIp) || { count: 0, lockUntil: 0 };
      ipAtt.count += 1;
      if (ipAtt.count >= 20) {
        ipAtt.lockUntil = Date.now() + 30 * 60 * 1000;
        ipAtt.count = 0;
      }
      loginAttemptsByIp.set(clientIp, ipAtt);
      if (logAudit) {
        logAudit(dbPool, { id: clientIp, name: `IP-${clientIp}`, role: 'security' }, req, 'SECURITY_PROBE_DETECTED', 'security', `Karakter injeksi ditolak pada username login (${safeLogUsername}). IP: ${clientIp}`).catch(() => {});
      }
      send(req, res, 400, { ok: false, error: 'Format username tidak valid.' });
      return true;
    }

    // Hanya log di non-production untuk menghindari username terekspos di log produksi
    if (process.env.NODE_ENV !== 'production') {
      console.log(`Login attempt: user='${safeLogUsername}'`);
    }

    const now = Date.now();
    const attempts = loginAttempts.get(username) || { count: 0, lockUntil: 0 };
    if (attempts.lockUntil > now) {
      const remainingMin = Math.ceil((attempts.lockUntil - now) / 60000);
      send(req, res, 401, {
        ok: false,
        error: `Akun Anda terkunci karena terlalu banyak percobaan masuk yang salah. Silakan coba lagi dalam ${remainingMin} menit.`
      });
      return true;
    }

    // IP-based rate limiting (blocks enumeration across many usernames from one IP)
    const ipAttempts = loginAttemptsByIp.get(clientIp) || { count: 0, lockUntil: 0 };
    if (ipAttempts.lockUntil > now) {
      const remainingMin = Math.ceil((ipAttempts.lockUntil - now) / 60000);
      send(req, res, 429, {
        ok: false,
        error: `Terlalu banyak percobaan login dari perangkat Anda. Coba lagi dalam ${remainingMin} menit.`
      });
      return true;
    }

    // Capture success/fail using a helper send interceptor
    const originalSend = send;
    const sendWithLimit = (reqObj, resObj, status, data) => {
      if (data && data.ok) {
        loginAttempts.delete(username);
        loginAttemptsByIp.delete(clientIp);
        const resolvedToken = data.token || data.authToken || data.user?.authToken;
        if (resolvedToken) {
          setAuthCookie(resolvedToken);
          const sessionId = sessions?.get(resolvedToken)?.sessionId;
          const { token, authToken, user, ...profile } = data;
          const { authToken: userToken, ...userProfile } = user || {};
          return originalSend(reqObj, resObj, status, { ...profile, user: { ...userProfile, sessionId } });
        }
      } else if (status < 500) {
        // Per-username lockout
        const att = loginAttempts.get(username) || { count: 0, lockUntil: 0 };
        att.count += 1;
        if (att.count >= 5) {
          att.lockUntil = Date.now() + 15 * 60 * 1000;
          att.count = 0;
          if (data) data.error = `${data.error || "Username atau password salah."} Akun Anda telah terkunci selama 15 menit.`;
          
          // Telegram Alert
          import('../telegram-bot.mjs').then(({ sendTelegramAlert }) => {
            sendTelegramAlert('bruteForce', `Target: ${username}\nIP: ${clientIp}\nAksi: Akun dikunci (15 menit).`, 'critical').catch(()=>{});
          }).catch(()=>{});

          // Audit Log Account Locked
          if (logAudit) {
            logAudit(dbPool, { id: safeLogUsername, name: safeLogUsername, role: 'unknown' }, req, 'ACCOUNT_LOCKED', 'auth', `Percobaan login gagal 5x berturut-turut. Akun dikunci 15 menit. IP: ${clientIp}`).catch(()=>{});
          }
        } else {
          // Audit Log Failed Login Attempt
          if (logAudit) {
            logAudit(dbPool, { id: safeLogUsername, name: safeLogUsername, role: 'unknown' }, req, 'FAILED_LOGIN', 'auth', `Percobaan login gagal (${att.count}/5) untuk akun: ${safeLogUsername}. IP: ${clientIp}`).catch(()=>{});
          }
        }
        loginAttempts.set(username, att);

        // Per-IP lockout (after 20 failed attempts from same IP)
        const ipAtt = loginAttemptsByIp.get(clientIp) || { count: 0, lockUntil: 0 };
        ipAtt.count += 1;
        if (ipAtt.count >= 20) {
          ipAtt.lockUntil = Date.now() + 30 * 60 * 1000; // 30 min IP block
          ipAtt.count = 0;
          
          // Telegram Alert
          import('../telegram-bot.mjs').then(({ sendTelegramAlert }) => {
            sendTelegramAlert('bruteForce', `IP: ${clientIp}\nAksi: IP di-banned (30 menit).\nAlasan: 20x gagal login.`, 'critical').catch(()=>{});
          }).catch(()=>{});

          // Audit Log IP Banned
          if (logAudit) {
            logAudit(dbPool, { id: clientIp, name: `IP-${clientIp}`, role: 'unknown' }, req, 'IP_BANNED', 'auth', `IP diblokir 30 menit setelah 20x percobaan login gagal.`).catch(()=>{});
          }
        }
        loginAttemptsByIp.set(clientIp, ipAtt);
      }
      originalSend(reqObj, resObj, status, data);
    };
    send = sendWithLimit;
    
    try {
      const payload = await readMainPayload();
      // BUG-01 FIX: Cek null SEGERA setelah readMainPayload() sebelum akses property apapun
      if (!payload) throw new Error("Main payload empty");
      // FIX BUG-09: Jangan menelan error, minimal log warning agar bisa di-debug
      try {
        const dbTeachers = await dbPool.query('SELECT payload FROM mst_teachers');
        if (dbTeachers.rows.length > 0) {
          const map = new Map();
          for (const r of dbTeachers.rows) {
            const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
            if (!p) continue;
            const c = String(p.code || p.nip || p.id || '').toLowerCase().trim();
            if (!c) continue;
            const existing = map.get(c);
            const hasValidPw = p.password && p.password !== '0';
            if (!existing || (hasValidPw && (!existing.password || existing.password === '0'))) {
              map.set(c, p);
            }
          }
          payload.teachers = Array.from(map.values());
        }
      } catch (e) {
        console.warn("[Auth] Failed to load mst_teachers:", e.message);
      }
      try {
        const dbStaffs = await dbPool.query('SELECT payload FROM mst_staffs');
        if (dbStaffs.rows.length > 0) {
          const map = new Map();
          for (const r of dbStaffs.rows) {
            const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload;
            if (!p) continue;
            const c = String(p.code || p.staff_code || p.nip || p.id || '').toLowerCase().trim();
            if (!c) continue;
            const existing = map.get(c);
            const hasValidPw = p.password && p.password !== '0';
            if (!existing || (hasValidPw && (!existing.password || existing.password === '0'))) {
              map.set(c, p);
            }
          }
          payload.staffs = Array.from(map.values());
        }
      } catch (e) {
        console.warn("[Auth] Failed to load mst_staffs:", e.message);
      }
      try {
        const dbClasses = await dbPool.query('SELECT payload FROM mst_classes');
        if (dbClasses.rows.length > 0) {
          payload.classes = dbClasses.rows.map(r => typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload);
        }
      } catch (e) {
        console.warn("[Auth] Failed to load mst_classes:", e.message);
      }
      
      // Admin login
      if (username && payload.adminUser?.username?.trim().toLowerCase() === username) {
        const isValid = await verifyPassword(password, payload.adminUser.password);
        if (isValid) {
          if (!await ensureDatabaseReadable(req, res)) return true;
          const twoFactor = await loadAdminTwoFactor(dbPool);
          const trustAvailable = canTrustAdminDevice(req);
          if (twoFactor && !(trustAvailable && isTrustedAdminDevice(twoFactor, readAdminDeviceCookie(req), username, payload.adminUser.password))) {
            if (!String(body.otp || '').trim()) {
              // Netral: tidak menghapus hitungan gagal, supaya batas tebakan kode tidak bisa diakali.
              originalSend(req, res, 200, { ok: false, code: 'OTP_REQUIRED', trustAvailable, error: 'Masukkan kode dari aplikasi autentikator.' });
              return true;
            }
            const device = trustAvailable && body.trustDevice === true
              ? createAdminDevice(username, payload.adminUser.password)
              : null;
            const usedCode = await consumeAdminCode(dbPool, twoFactor, body.otp, { addDevice: device?.entry });
            if (!usedCode) {
              send(req, res, 401, { ok: false, code: 'OTP_INVALID', error: 'Kode verifikasi salah atau sudah dipakai.' });
              return true;
            }
            if (usedCode === 'totp' && device) deviceCookie = adminDeviceCookie(device.token);
            if (usedCode === 'recovery') await logAudit(dbPool, { id: username, name: payload.adminUser.name || 'Admin', role: 'admin' }, req, 'LOGIN_RECOVERY_CODE', 'security', 'Admin masuk memakai kode pemulihan');
          }
          const loginIp = clientIp || req.socket?.remoteAddress || 'unknown';
          try {
            const [knownIpRes, totalAdminLoginsRes] = await Promise.all([
              dbPool.query(
                "SELECT 1 FROM login_logs WHERE LOWER(username) = $1 AND ip = $2 AND created_at >= NOW() - INTERVAL '30 days' LIMIT 1",
                [username, loginIp]
              ),
              dbPool.query(
                "SELECT COUNT(*)::int AS cnt FROM login_logs WHERE LOWER(username) = $1",
                [username]
              ),
            ]);
            const hasHistory = (totalAdminLoginsRes.rows[0]?.cnt || 0) > 0;
            const isKnownIp = knownIpRes.rows.length > 0;
            if (hasHistory && !isKnownIp && typeof ctx.dispatchSecurityAlert === 'function') {
              ctx.dispatchSecurityAlert({
                type: 'adminNewIp',
                action: 'ADMIN_NEW_IP_LOGIN',
                level: 'warning',
                message: `Akun Admin (${username}) baru saja masuk dari alamat IP baru yang belum pernah tercatat dalam 30 hari terakhir.\nIP: ${loginIp}\nPerangkat: ${String(req.headers?.['user-agent'] || 'Unknown').slice(0, 120)}`,
                req,
                session: { id: username, username, name: payload.adminUser.name || 'Admin', role: 'admin' },
                detail: `Admin login dari IP baru: ${loginIp}`,
                dedupeKey: `admin_new_ip:${username}:${loginIp}`,
              });
            }
          } catch {}
          try { await dbPool.query("INSERT INTO login_logs (username, role, ip) VALUES ($1, $2, $3)", [username, 'admin', loginIp]); } catch {}
          await logAudit(dbPool, { id: username, name: payload.adminUser.name || "Admin", role: "admin" }, req, "LOGIN", "session", "Admin berhasil masuk ke sistem");
          
          import('../telegram-bot.mjs').then(({ sendTelegramAlert }) => {
            sendTelegramAlert('adminLogin', `Admin (${username}) login dari IP: ${req.socket?.remoteAddress || 'Unknown'}`, 'info').catch(()=>{});
          }).catch(()=>{});
          let hasChangedPassword = payload.adminUser?.hasChangedPassword === true;
          let isDefaultPassword = !hasChangedPassword;
          if (!hasChangedPassword && payload.adminUser?.password) {
            const isDefault = (
              await verifyPassword("admin", payload.adminUser.password) ||
              await verifyPassword("admin123", payload.adminUser.password) ||
              await verifyPassword("123456", payload.adminUser.password)
            );
            if (!isDefault) {
              hasChangedPassword = true;
              isDefaultPassword = false;
              try {
                payload.adminUser.hasChangedPassword = true;
          payload.adminUser.passwordChangedAt = new Date().toISOString();
                await dbPool.query(`INSERT INTO app_data (store_key, data) VALUES ('main_store', $1) ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data`, [JSON.stringify(payload)]);
              } catch (e) {}
            }
          }
          const adminUsername = payload.adminUser.username || "admin";
          const authToken = await createSession("admin", { id: adminUsername, username: adminUsername, name: payload.adminUser.name, isDefaultPassword, hasChangedPassword });
          send(req, res, 200, { ok: true, token: authToken, authToken, user: { role: "admin", id: adminUsername, username: adminUsername, name: payload.adminUser.name, isDefaultPassword, hasChangedPassword, authToken } });
          return true;
        }
        send(req, res, 401, { ok: false, error: 'Username atau kata sandi salah.' });
        return true;
      }

      // Check Maintenance Mode: If active, non-admin users cannot log in
      if (payload.appSettings?.maintenance?.isActive === true) {
        send(req, res, 503, {
          ok: false,
          error: payload.appSettings?.maintenance?.message || 'Sistem sedang dalam mode pemeliharaan (maintenance). Silakan coba beberapa saat lagi.',
          isMaintenance: true,
          estimatedEndTime: payload.appSettings?.maintenance?.estimatedEndTime || null
        });
        return true;
      }

      // Teacher / Staff login
      let isStaffAccount = false;
      // Identifier eksplisit: code, nip, id, username, serta alias role/subrole/division
      const matchAccount = (item, isStaff) => {
        const u = username.toLowerCase().trim();
        const code = String(item.code || (isStaff ? item.staff_code : "") || "").trim().toLowerCase();
        const nip = String(item.nip || "").trim().toLowerCase();
        const id = String(item.id || "").trim().toLowerCase();
        const usr = String(item.username || "").trim().toLowerCase();
        const role = String(item.role || "").trim().toLowerCase();
        const subrole = String(item.subrole || "").trim().toLowerCase();
        const division = String(item.division || "").trim().toLowerCase();

        // 1. Direct ID / Code / NIP / Username match
        if (code && code === u) return true;
        if (nip && nip === u) return true;
        if (id && id === u) return true;
        if (usr && usr === u) return true;

        // 2. Direct Subrole exact match (tolak kata role generik seperti 'guru'/'karyawan'/'waka' agar tidak bisa menebak akun massal)
        const BROAD_GENERIC_ROLES = new Set(['guru', 'karyawan', 'staf', 'staff', 'waka', 'siswa', 'user']);
        if (role && role === u && !BROAD_GENERIC_ROLES.has(u)) return true;
        if (subrole && subrole === u && !BROAD_GENERIC_ROLES.has(u)) return true;

        // 3. Alias login untuk Kesiswaan
        if (u === 'kesiswaan' || u === 'waka_kesiswaan') {
          if (role === 'waka' && (division === 'kesiswaan' || subrole === 'kesiswaan')) return true;
          if (role === 'waka_kesiswaan' || role === 'kesiswaan') return true;
          if (subrole === 'waka_kesiswaan' || subrole === 'kesiswaan') return true;
          if (division === 'kesiswaan' && !['bpbk', 'pembina_osis', 'sekretaris_osis'].includes(subrole)) return true;
        }

        // 4. Alias login untuk BK / BPBK
        if (u === 'bk' || u === 'bpbk' || u === 'guru_bk') {
          if (subrole === 'bpbk' || subrole === 'bk') return true;
          if (role === 'bk' || role === 'bpbk') return true;
          if (division === 'bk' || division === 'bpbk') return true;
          if (item.isBK || item.isBPBK) return true;
          if (String(item.subject || item.mapel || '').toLowerCase().includes('bk')) return true;
        }

        // 5. Alias login untuk Kurikulum
        if (u === 'kurikulum' || u === 'waka_kurikulum') {
          if (role === 'waka' && (division === 'kurikulum' || !division)) return true;
          if (role === 'waka_kurikulum' || role === 'kurikulum') return true;
          if (subrole === 'waka_kurikulum' || subrole === 'kurikulum') return true;
        }

        // 6. Alias login untuk Hubin
        if (u === 'hubin' || u === 'waka_hubin') {
          if (role === 'waka' && division === 'hubin') return true;
          if (role === 'waka_hubin' || role === 'hubin') return true;
          if (subrole === 'waka_hubin' || subrole === 'hubin') return true;
        }

        // 7. Alias login untuk Sarpras
        if (u === 'sarpras' || u === 'waka_sarpras') {
          if (role === 'waka' && division === 'sarpras') return true;
          if (role === 'waka_sarpras' || role === 'sarpras') return true;
          if (subrole === 'waka_sarpras' || subrole === 'sarpras') return true;
        }

        // 7b. Alias login untuk Humas
        if (u === 'humas' || u === 'waka_humas') {
          if (role === 'waka' && division === 'humas') return true;
          if (role === 'waka_humas' || role === 'humas') return true;
          if (subrole === 'waka_humas' || subrole === 'humas') return true;
        }

        // 8. Alias login untuk TU
        if (u === 'tu' || u === 'tata_usaha') {
          if (role === 'tu' || role === 'tata_usaha') return true;
          if (division.includes('tu') || division.includes('tata usaha')) return true;
        }

        // 9. Alias login untuk Kepsek
        if (u === 'kepsek' || u === 'kepala_sekolah') {
          if (role === 'kepsek') return true;
        }

        return false;
      };

      // Kumpulkan kandidat guru & staf yang cocok dengan username/alias
      const candidateTeachers = (payload.teachers || []).filter(item => matchAccount(item, false));
      const candidateStaffs = (payload.staffs || []).filter(item => matchAccount(item, true));

      let teacher = null;
      let isTeacherValid = false;
      let userCode = "";

      const verifyTeacherOrStaffPassword = async (cand, cCode, rawPassword) => {
        if (cand.password && cand.password !== "0" && await verifyPassword(rawPassword, cand.password)) {
          return true;
        }
        // Akun yang sudah mengganti sandi tidak boleh memakai fallback sandi default
        if (cand.hasChangedPassword === true || cand.passwordChangedAt) {
          return false;
        }
        const trimmedPass = String(rawPassword || "").trim().toLowerCase();
        if (!trimmedPass) return false;
        const ownCode = String(cCode || "").trim().toLowerCase();
        // 1. Akun lama tanpa sandi tersimpan (kosong / "0"): izinkan kode sendiri, NIP, atau "123"
        if (!cand.password || cand.password === "0") {
          const legacyInitialCandidates = Array.from(new Set([
            ownCode,
            cand.nip ? String(cand.nip).trim().toLowerCase() : "",
            "123",
          ].filter(Boolean)));
          return legacyInitialCandidates.includes(trimmedPass);
        }
        // 2. Akun lama yang sandi tersimpannya masih literal "123": izinkan login dengan kode guru miliknya sendiri
        // (TIDAK pernah mengizinkan "123" membypass akun yang sandi tersimpannya adalah NIP atau sandi kustom)
        if (ownCode && trimmedPass === ownCode && await verifyPassword("123", cand.password)) {
          return true;
        }
        return false;
      };

      // 1. Coba verifikasi kredensial pada kandidat guru
      for (const cand of candidateTeachers) {
        const cCode = String(cand.code || cand.id || "").trim();
        if (!cCode) continue;

        const valid = await verifyTeacherOrStaffPassword(cand, cCode, password);

        if (valid) {
          teacher = cand;
          isTeacherValid = true;
          userCode = cCode;
          isStaffAccount = false;
          break;
        }
      }

      // 2. Jika belum cocok, coba pada kandidat staf
      if (!isTeacherValid) {
        for (const cand of candidateStaffs) {
          const cCode = String(cand.code || cand.staff_code || cand.id || "").trim();
          if (!cCode) continue;

          const valid = await verifyTeacherOrStaffPassword(cand, cCode, password);

          if (valid) {
            teacher = cand;
            isTeacherValid = true;
            userCode = cCode;
            isStaffAccount = true;
            break;
          }
        }
      }

      // 3. Fallback jika tidak ada kandidat dengan password valid, simpan kandidat pertama
      if (!teacher && (candidateTeachers.length > 0 || candidateStaffs.length > 0)) {
        teacher = candidateTeachers[0] || candidateStaffs[0];
        isStaffAccount = !candidateTeachers.length;
        userCode = String(teacher.code || teacher.staff_code || teacher.id || "").trim();
      }

      if (teacher && isTeacherValid) {
        if (teacher.isActive === false || teacher.status === 'nonaktif') {
          send(req, res, 403, { ok: false, error: "Akun Anda telah dinonaktifkan oleh Administrator." });
          return true;
        }
        if (!await ensureDatabaseReadable(req, res)) return true;

        // Sandi bawaan (kode sendiri, NIP, 123, …) tidak lagi membuka akun: siapa pun yang tahu kode guru bisa menebaknya.
        if (teacher.hasChangedPassword !== true && isGuessablePassword(password, [userCode, username, teacher.nip])) {
          const role = isStaffAccount ? 'karyawan' : 'guru';
          await logAudit(dbPool, { id: userCode, name: teacher.name || 'Pengguna', role }, req, 'LOGIN_DEFAULT_PASSWORD', 'session', `Login ${teacher.name || userCode} ditahan karena masih memakai sandi bawaan`);
          // originalSend: sandi benar, jadi jangan dihitung gagal login (bisa memblokir IP sekolah).
          originalSend(req, res, 200, defaultPasswordReply({
            key: `${role}:${userCode.toLowerCase()}`, role, username: userCode, name: teacher.name || userCode, phone: teacher.phone || '',
          }));
          return true;
        }

        let rawRole = teacher.role;
        if (isStaffAccount) {
          const div = String(teacher.division || "").toLowerCase();
          if (div.includes("tu") || div.includes("tata usaha") || String(teacher.name || "").toLowerCase().includes("tata usaha")) {
            rawRole = "tu";
          } else if (!rawRole) {
            rawRole = "karyawan";
          }
        }

        let division = teacher.division || "";
        if (!division && typeof rawRole === "string" && rawRole.startsWith("waka_")) {
          division = rawRole.replace("waka_", "");
        }

        let role = normalizeServerRole(rawRole, isStaffAccount ? "karyawan" : "guru");
        let walasClass = null;
        let isWalas = false;
        
        if (!isStaffAccount) {
          try {
            const homeroomClass = (payload.classes || []).find(c => String(c.homeroom || "").trim().toLowerCase() === userCode.toLowerCase());
            if (homeroomClass) {
                isWalas = true;
                walasClass = homeroomClass.name;
            }
          } catch (e) {}
        }
        
        try { await dbPool.query("INSERT INTO login_logs (username, role, ip) VALUES ($1, $2, $3)", [userCode, role, req.socket?.remoteAddress || '']); } catch {}
        await logAudit(dbPool, { id: userCode, name: teacher.name || "Pengguna", role }, req, "LOGIN", "session", `${isStaffAccount ? "Karyawan/Staff" : "Guru"} (${teacher.name}) berhasil masuk ke sistem`);
        
        let hasChangedPassword = teacher.hasChangedPassword === true;
        let isDefaultPassword = !hasChangedPassword;
        if (!hasChangedPassword && teacher.password && !teacher.passwordChangedAt) {
          const isDefault = (
            await verifyPassword(userCode, teacher.password) ||
            await verifyPassword(username, teacher.password) ||
            await verifyPassword("123", teacher.password) ||
            await verifyPassword("123456", teacher.password) ||
            await verifyPassword("guru", teacher.password) ||
            await verifyPassword("guru123", teacher.password)
          );
          if (!isDefault) {
            hasChangedPassword = true;
            isDefaultPassword = false;
            try {
              if (isStaffAccount) {
                await dbPool.query(`
                  UPDATE mst_staffs 
                  SET payload = jsonb_set(payload::jsonb, '{hasChangedPassword}', 'true'::jsonb)
                  WHERE payload->>'code' = $1 OR payload->>'staff_code' = $1 OR payload->>'nip' = $1 OR id = $1
                `, [userCode]);
              } else {
                await dbPool.query(`
                  UPDATE mst_teachers 
                  SET payload = jsonb_set(payload::jsonb, '{hasChangedPassword}', 'true'::jsonb)
                  WHERE payload->>'code' = $1 OR payload->>'nip' = $1 OR payload->>'id' = $1 OR id = $1
                `, [userCode]);
              }
            } catch (e) {
              console.warn("Failed to persist hasChangedPassword:", e.message);
            }
          }
        }
        
        const effectiveSubrole = teacher.subrole || (isWalas ? "walikelas" : "");
        const isBKAccount = Boolean(
          teacher.isBK || teacher.isBPBK || 
          effectiveSubrole === 'bpbk' || effectiveSubrole === 'bk' || 
          division === 'bk' || division === 'bpbk' || 
          String(teacher.subject || teacher.mapel || '').toLowerCase().includes('bk')
        );
        const isBPBKAccount = Boolean(
          teacher.isBK || teacher.isBPBK || 
          effectiveSubrole === 'bpbk' || effectiveSubrole === 'bk'
        );
        const isKesiswaanAccount = Boolean(
          teacher.isKesiswaan || 
          division === 'kesiswaan' || 
          division === 'osis' ||
          effectiveSubrole.includes('kesiswaan') || 
          effectiveSubrole.includes('osis') ||
          ['waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis', 'kesiswaan'].includes(effectiveSubrole) ||
          role.includes('kesiswaan')
        );
        const isKurikulumAccount = Boolean(
          teacher.isKurikulum ||
          division === 'kurikulum' ||
          effectiveSubrole.includes('kurikulum') ||
          ['waka_kurikulum', 'sekretaris_kurikulum', 'anggota_kurikulum', 'kurikulum'].includes(effectiveSubrole) ||
          role.includes('kurikulum')
        );
        const isHubinAccount = Boolean(
          teacher.isHubin ||
          division === 'hubin' ||
          effectiveSubrole.includes('hubin') ||
          ['waka_hubin', 'sekretaris_hubin', 'anggota_hubin', 'hubin'].includes(effectiveSubrole) ||
          role.includes('hubin')
        );
        const isSarprasAccount = Boolean(
          teacher.isSarpras ||
          division === 'sarpras' ||
          effectiveSubrole.includes('sarpras') ||
          ['waka_sarpras', 'sekretaris_sarpras', 'anggota_sarpras', 'sarpras'].includes(effectiveSubrole) ||
          role.includes('sarpras')
        );

        send(req, res, 200, {
          ok: true,
          user: {
            role,
            code: userCode,
            name: teacher.name,
            division: division || teacher.division || "",
            subrole: effectiveSubrole,
            isWalas,
            walasClass,
            isBK: isBKAccount,
            isBPBK: isBPBKAccount,
            isKesiswaan: isKesiswaanAccount,
            isKurikulum: isKurikulumAccount,
            isHubin: isHubinAccount,
            isSarpras: isSarprasAccount,
            isDefaultPassword,
            hasChangedPassword,
            mustChangePassword: !hasChangedPassword && Boolean(teacher.passwordChangedAt),
            authToken: await createSession(role, {
              id: userCode, 
              username: userCode, 
              name: teacher.name,
              division: division || teacher.division || "",
              subrole: effectiveSubrole,
              isWalas,
              walasClass,
              isBK: isBKAccount,
              isBPBK: isBPBKAccount,
              isKesiswaan: isKesiswaanAccount,
              isKurikulum: isKurikulumAccount,
              isHubin: isHubinAccount,
              isSarpras: isSarprasAccount,
              isDefaultPassword,
              hasChangedPassword,
              mustChangePassword: !hasChangedPassword && Boolean(teacher.passwordChangedAt)
            })
          }
        });
        return true;
      }
    } catch (err) {
      console.warn("Error reading main payload for login", err);
    }


    // Check users table (siswa & staff with DB accounts)
    if (dbPool) {
      try {
        const { rows: userRows } = await dbPool.query(
          "SELECT id, username, password, name, role FROM users WHERE LOWER(username) = $1", [username]
        );
        if (userRows.length > 0) {
          const dbUser = userRows[0];
          const isValid = await verifyPassword(password, dbUser.password);
          if (isValid) {
            const role = normalizeServerRole(dbUser.role);
            if (role !== 'siswa' && isGuessablePassword(password, [dbUser.username])) {
              const account = await findResetAccount(dbPool, dbUser.username);
              originalSend(req, res, 200, defaultPasswordReply(account?.role === 'siswa' ? null : account));
              return true;
            }
            try { await dbPool.query("INSERT INTO login_logs (username, role, ip) VALUES ($1, $2, $3)", [dbUser.username, role, req.socket?.remoteAddress || '']); } catch {}
            await logAudit(dbPool, { id: dbUser.username, name: dbUser.name || "Siswa", role }, req, "LOGIN", "session", `Siswa/User (${dbUser.name}) berhasil masuk ke sistem`);
            let hasChangedPassword = dbUser.has_changed_password === true || dbUser.hasChangedPassword === true;
            let isDefaultPassword = !hasChangedPassword;
            if (!hasChangedPassword && dbUser.password) {
              const isDefault = (
                await verifyPassword(dbUser.username, dbUser.password) ||
                await verifyPassword("123", dbUser.password) ||
                await verifyPassword("123456", dbUser.password)
              );
              if (!isDefault) {
                hasChangedPassword = true;
                isDefaultPassword = false;
                try {
                  await dbPool.query(`UPDATE users SET has_changed_password = true WHERE id = $1`, [dbUser.id]);
                } catch (e) {}
              }
            }
            let studentDetail = {};
            if (role === 'siswa') {
              try {
                const sRow = await dbPool.query(
                  "SELECT payload FROM mst_students WHERE id = $1 OR payload->>'nis' = $1",
                  [dbUser.username]
                );
                if (sRow.rows.length > 0) {
                  const p = typeof sRow.rows[0].payload === 'string' ? JSON.parse(sRow.rows[0].payload) : sRow.rows[0].payload;
                  studentDetail = p || {};
                }
              } catch (e) {}
              if (studentDetail.isActive === false || String(studentDetail.status || '').toLowerCase() === 'nonaktif') {
                send(req, res, 403, { ok: false, error: 'Akun siswa ini sedang dinonaktifkan. Hubungi Tata Usaha atau Admin.' });
                return true;
              }
            }
            const token = await createSession(role, {
              id: dbUser.id, username: dbUser.username, name: dbUser.name,
              isDefaultPassword, hasChangedPassword,
            });
            send(req, res, 200, { 
              ok: true, 
              user: { 
                role, 
                id: dbUser.id, 
                code: dbUser.username,
                nis: dbUser.username,
                name: studentDetail.name || studentDetail.nama || dbUser.name, 
                nama: studentDetail.nama || studentDetail.name || dbUser.name,
                namaSiswa: studentDetail.name || studentDetail.nama || dbUser.name,
                username: dbUser.username, 
                class_name: studentDetail.class_name || studentDetail.kelas || "",
                kelas: studentDetail.kelas || studentDetail.class_name || "",
                jurusan: studentDetail.jurusan || studentDetail.major || "",
                major: studentDetail.major || studentDetail.jurusan || "",
                photo: studentDetail.photo || studentDetail.foto || "",
                foto: studentDetail.foto || studentDetail.photo || "",
                ttl: studentDetail.ttl || "",
                nisn: studentDetail.nisn || "",
                gender: studentDetail.gender || "",
                isDefaultPassword, 
                hasChangedPassword, 
                authToken: token 
              } 
            });
            return true;
          }
        }
      } catch (dbErr) {
        console.warn("Users table lookup failed:", dbErr.message);
      }
    }
    
    // Check students array for PKL login
    if (dbPool) {
      try {
        const { rows: storeRows } = await dbPool.query(`SELECT (data::json)->'students' as students FROM app_data WHERE store_key = 'main_store'`);
        let students = (storeRows.length > 0 && Array.isArray(storeRows[0].students)) ? storeRows[0].students : [];
        try {
          const dbStudents = await dbPool.query('SELECT payload FROM mst_students');
          if (dbStudents.rows.length > 0) {
            students = dbStudents.rows.map(r => typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload);
          }
        } catch(e) {}
        const student = students.find(s => {
          const sNis = String(s.nis || s.id || "").trim().toLowerCase();
          return sNis && sNis === username;
        });
        if (student) {
          const { rows: pklRows } = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings'");
          let pklSettings = { eligibleClass: "XII" };
          try {
            if (pklRows.length > 0 && pklRows[0].data) {
              pklSettings = typeof pklRows[0].data === 'string' ? JSON.parse(pklRows[0].data) : pklRows[0].data;
            }
          } catch (e) {}
          const eligibleClass = pklSettings.eligibleClass || "XII";
          const isPklEligible = Boolean(student.class_name && student.class_name.toUpperCase().startsWith(eligibleClass.toUpperCase()));

          let isStudentValid = false;
          if (student.password) {
            isStudentValid = await verifyPassword(password, student.password);
          } else {
            // No custom password — accept NIS as initial password only
            isStudentValid = (password.trim() === String(student.nis || student.id || "").trim());
            if (isStudentValid) {
              console.warn(`[AUTH] Siswa '${student.nis || student.id}' masuk dengan NIS sebagai password default. Disarankan set password khusus.`);
            }
          }

          if (isStudentValid) {
            if (student.isActive === false || student.status === 'nonaktif') {
              send(req, res, 403, { ok: false, error: "Akun Anda telah dinonaktifkan oleh Administrator." });
              return true;
            }
            const token = await createSession("siswa", {
              id: student.nis, 
              username: student.nis, 
              name: student.name,
              class_name: student.class_name,
              isPklEligible
            });
            let hasChangedPassword = student.hasChangedPassword === true;
            let isDefaultPassword = !hasChangedPassword;
            if (!hasChangedPassword && student.password && !student.passwordChangedAt) {
              const isDefault = (
                await verifyPassword(String(student.nis), student.password) ||
                await verifyPassword("123", student.password) ||
                await verifyPassword("123456", student.password)
              );
              if (!isDefault) {
                hasChangedPassword = true;
                isDefaultPassword = false;
                try {
                  await dbPool.query(`
                    UPDATE mst_students 
                    SET payload = jsonb_set(payload::jsonb, '{hasChangedPassword}', 'true'::jsonb)
                    WHERE payload->>'nis' = $1 OR id = $1
                  `, [String(student.nis)]);
                } catch (e) {}
              }
            }

            // Ambil data terbaru langsung dari database mst_students
            let latestStudent = { ...student };
            try {
              const freshRes = await dbPool.query(
                "SELECT payload FROM mst_students WHERE id = $1 OR payload->>'nis' = $1",
                [String(student.nis)]
              );
              if (freshRes.rows.length > 0) {
                const fp = typeof freshRes.rows[0].payload === 'string' ? JSON.parse(freshRes.rows[0].payload) : freshRes.rows[0].payload;
                Object.assign(latestStudent, fp);
              }
            } catch (e) {}

            send(req, res, 200, { 
              ok: true, 
              user: { 
                role: "siswa", 
                id: latestStudent.nis, 
                nis: latestStudent.nis,
                name: latestStudent.name || latestStudent.nama || latestStudent.namaSiswa || "", 
                nama: latestStudent.nama || latestStudent.name || "",
                namaSiswa: latestStudent.namaSiswa || latestStudent.name || "",
                username: latestStudent.nis, 
                class_name: latestStudent.class_name || latestStudent.kelas || "", 
                kelas: latestStudent.kelas || latestStudent.class_name || "",
                jurusan: latestStudent.jurusan || latestStudent.major || "", 
                major: latestStudent.major || latestStudent.jurusan || "",
                photo: latestStudent.photo || latestStudent.foto || "",
                foto: latestStudent.foto || latestStudent.photo || "",
                ttl: latestStudent.ttl || "",
                nisn: latestStudent.nisn || "",
                gender: latestStudent.gender || "",
                isPklEligible,
                isDefaultPassword, 
                hasChangedPassword, 
                mustChangePassword: !hasChangedPassword && Boolean(latestStudent.passwordChangedAt),
                authToken: token 
              } 
            });
            return true;
          }
        }
      } catch (dbErr) {
        console.warn("Failed to check student login via app_data:", dbErr.message);
      }
    }

    send(req, res, 401, { ok: false, error: "Username atau password salah." });
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/forgot-password-request") {
    const rl = checkForgotPasswordRateLimit(req);
    if (!rl.allowed) {
      send(req, res, 429, { ok: false, error: "rate_limited", message: `Terlalu banyak percobaan reset password. Silakan coba lagi dalam ${Math.ceil(rl.retryAfterSec / 60)} menit.` });
      return true;
    }
    try {
      if (!dbPool) throw createDatabaseUnavailableError();
      const body = await readJsonBody(req, 16_000);
      
      // Verify Captcha
      const captchaId = String(body.captchaId || "").trim();
      const captchaAnswer = String(body.captchaAnswer || "").trim();
      
      const stored = activeCaptchas.get(captchaId);
      if (!stored || stored.expires < Date.now()) {
        send(req, res, 200, { ok: false, message: "Captcha kedaluwarsa atau tidak valid. Silakan segar kembali." });
        return true;
      }
      activeCaptchas.delete(captchaId); // single use
      
      if (stored.answer !== captchaAnswer) {
        send(req, res, 200, { ok: false, message: "Jawaban captcha Anda salah!" });
        return true;
      }

      const keyRes = await dbPool.query("SELECT api_key FROM api_keys WHERE service_name = 'whatsapp_fonnte' AND is_active = true");
      const waToken = keyRes.rows[0]?.api_key || '';

      const candidate = await findResetAccount(dbPool, body.username);
      const typedPhone = normalizePhone(body.whatsapp);
      const phoneMatches = Boolean(candidate && typedPhone) && normalizePhone(candidate.phone) === typedPhone;
      const account = phoneMatches && passwordResetOtp.allowAccount(candidate.key) ? candidate : null;

      // Balasan identik untuk data cocok, tidak cocok, maupun akun yang kena batas.
      // Pengiriman berjalan di belakang supaya lama respons juga tidak membocorkan hasilnya.
      if (waToken) {
        const { id, code } = passwordResetOtp.issue(account);
        send(req, res, 200, { ok: true, otpRequired: true, challengeId: id, message: RESET_REPLY_WITH_OTP });
        if (account) {
          void sendResetOtp(dbPool, waToken, account, code)
            .then(sent => (sent ? null : queueResetRequest(dbPool, account, false)))
            .catch(err => console.error('Reset OTP error:', err.message));
        }
      } else {
        send(req, res, 200, { ok: true, otpRequired: false, message: RESET_REPLY_MANUAL });
        if (account) {
          void queueResetRequest(dbPool, account, false).catch(err => console.error('Reset queue error:', err.message));
        }
      }
    } catch (err) {
      console.error("Forgot password request error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // Pemilik akun bersandi bawaan menitipkan nomor yang bisa dihubungi; sandi baru tetap dikirim oleh Admin.
  if (req.method === "POST" && url.pathname === "/api/auth/default-password-contact") {
    try {
      if (!dbPool) throw createDatabaseUnavailableError();
      const body = await readJsonBody(req, 4_000);
      const account = defaultPasswordTickets.get(body.ticket);
      if (!account) {
        send(req, res, 200, { ok: false, expired: true, message: "Sesi permintaan sudah habis. Silakan login ulang." });
        return true;
      }
      const phone = normalizePhone(body.whatsapp).replace(/^8/, '628');
      if (!/^628\d{7,12}$/.test(phone)) {
        send(req, res, 200, { ok: false, message: "Nomor WhatsApp belum benar. Contoh: 08123456789." });
        return true;
      }
      if (!passwordResetOtp.allowAccount(`contact:${account.key}`)) {
        send(req, res, 200, { ok: false, message: "Permintaan untuk akun ini sudah beberapa kali dikirim. Coba lagi 1 jam lagi atau temui Admin langsung." });
        return true;
      }
      const registered = normalizePhone(account.phone);
      const phoneStatus = !registered ? 'unregistered' : registered === phone ? 'match' : 'different';
      await queueResetRequest(dbPool, { ...account, phone }, phoneStatus === 'match', {
        reason: 'default_password', phoneStatus, registeredWhatsapp: account.phone || '',
      });
      defaultPasswordTickets.consume(body.ticket);
      send(req, res, 200, { ok: true, message: "Nomor sudah diteruskan ke Admin. Setelah diperiksa, sandi baru dikirim ke nomor itu dan wajib Anda ganti saat login." });
    } catch (err) {
      console.error("Default password contact error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/forgot-password-verify") {
    try {
      if (!dbPool) throw createDatabaseUnavailableError();
      const body = await readJsonBody(req, 4_000);
      const account = passwordResetOtp.verify(body.challengeId, body.code);
      if (!account) {
        send(req, res, 200, { ok: false, message: "Kode salah atau sudah kedaluwarsa. Setelah 5 kali salah, minta kode baru." });
        return true;
      }
      await queueResetRequest(dbPool, account, true);
      send(req, res, 200, { ok: true, message: "Nomor terverifikasi. Permintaan diteruskan ke Admin; sandi sementara dikirim ke WhatsApp ini setelah disetujui." });
    } catch (err) {
      console.error("Forgot password verify error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/auth/change-password") {
    try {
      const session = requireAuthenticated(req, res);
      if (!session) return true;

      const body = await readJsonBody(req);
      const oldPassword = String(body.oldPassword || "");
      const newPassword = String(body.newPassword || "");
      const role = String(session.role || "").trim().toLowerCase();
      const isAdminAccount = role === "admin" || role === "superadmin";
      const verificationKey = getBearerToken?.(req) || `${session.username}:${getClientIp(req)}`;
      const verificationState = verificationKey ? passwordChangeFailures.get(verificationKey) : null;
      if (verificationState?.lockUntil > Date.now()) {
        send(req, res, 429, { ok: false, message: 'Terlalu banyak percobaan sandi saat ini. Coba lagi dalam 15 menit.' });
        return true;
      }
      if (verificationKey && verificationState && (verificationState.lockUntil || Date.now() - verificationState.updatedAt > 15 * 60 * 1000)) {
        passwordChangeFailures.delete(verificationKey);
      }
      
      if (!newPassword.trim()) {
        send(req, res, 200, { ok: false, message: "Kata sandi baru tidak boleh kosong!" });
        return true;
      }

      const requiresOldPassword = isAdminAccount || (session.hasChangedPassword === true && !session.isDefaultPassword && !session.mustChangePassword);
      if (requiresOldPassword && !oldPassword) {
        send(req, res, 200, { ok: false, message: isAdminAccount
          ? "Masukkan kata sandi saat ini untuk mengubah sandi admin."
          : "Masukkan kata sandi lama Anda untuk memverifikasi perubahan sandi." });
        return true;
      }

      // SEC-G FIX: Batas 12 karakter terlalu pendek (antipattern NIST SP 800-63B).
      // Password panjang (passphrase) jauh lebih aman. Ubah max ke 128 karakter.
      if (newPassword.length < (isAdminAccount ? 15 : 6) || newPassword.length > 128) {
        send(req, res, 200, { ok: false, message: isAdminAccount
          ? "Kata sandi admin harus minimal 15 karakter (maksimal 128 karakter)."
          : "Kata sandi baru harus minimal 6 karakter (maksimal 128 karakter)." });
        return true;
      }

      if (!dbPool) throw createDatabaseUnavailableError();

      const username = String(session.username || "").trim().toLowerCase();

      // 1. Weak password / Default password check
      const isWeakDefault = (
        newPassword === username ||
        newPassword === "123" ||
        newPassword === "123456" ||
        newPassword === "admin123"
      );
      if (isWeakDefault) {
        send(req, res, 200, { ok: false, message: "Kata sandi baru terlalu mudah ditebak / menggunakan kata sandi bawaan (seperti 123, 123456, atau username). Silakan buat kata sandi lain yang lebih aman!" });
        return true;
      }

      // 2. Fetch previous password hash across all tables
      let currentPasswordHash = null;

      if (role === "admin" || role === "superadmin") {
        const payload = await readMainPayload() || {};
        currentPasswordHash = payload.adminUser?.password;
        if (!currentPasswordHash) {
          send(req, res, 409, { ok: false, message: 'Sandi admin tidak ditemukan. Hubungi pengelola server untuk pemulihan akun.' });
          return true;
        }
      }

      if (!currentPasswordHash) {
        const tResult = await dbPool.query(`
          SELECT payload FROM mst_teachers 
          WHERE payload->>'code' = $1 OR payload->>'nip' = $1 OR payload->>'id' = $1 OR id = $1
        `, [session.username]);
        if (tResult.rows.length > 0) {
          const tData = typeof tResult.rows[0].payload === 'string' ? JSON.parse(tResult.rows[0].payload) : tResult.rows[0].payload;
          currentPasswordHash = tData?.password;
        }
      }

      if (!currentPasswordHash) {
        const stResult = await dbPool.query(`
          SELECT payload FROM mst_staffs 
          WHERE payload->>'staff_code' = $1 OR payload->>'code' = $1 OR payload->>'nip' = $1 OR payload->>'id' = $1 OR id = $1
        `, [session.username]);
        if (stResult.rows.length > 0) {
          const stData = typeof stResult.rows[0].payload === 'string' ? JSON.parse(stResult.rows[0].payload) : stResult.rows[0].payload;
          currentPasswordHash = stData?.password;
        }
      }

      if (!currentPasswordHash) {
        const sResult = await dbPool.query(`
          SELECT payload FROM mst_students 
          WHERE payload->>'nis' = $1 OR payload->>'code' = $1 OR payload->>'nisn' = $1 OR id = $1
        `, [session.username]);
        if (sResult.rows.length > 0) {
          const sData = typeof sResult.rows[0].payload === 'string' ? JSON.parse(sResult.rows[0].payload) : sResult.rows[0].payload;
          currentPasswordHash = sData?.password;
        }
      }

      // 3. Same as previous password check & Old password verification (if provided)
      let isSameAsPrevious = false;
      let isOldValid = true;
      if (currentPasswordHash) {
        if (oldPassword) {
          isOldValid = await verifyPassword(oldPassword, currentPasswordHash);
        }
        isSameAsPrevious = await verifyPassword(newPassword, currentPasswordHash);
      } else {
        if (oldPassword) {
          isOldValid = (oldPassword.toLowerCase() === session.username.toLowerCase());
        }
        isSameAsPrevious = (newPassword === session.username);
      }

      if (!isOldValid) {
        if (verificationKey) {
          const previous = passwordChangeFailures.get(verificationKey);
          const count = (previous?.count || 0) + 1;
          passwordChangeFailures.set(verificationKey, { count, updatedAt: Date.now(), lockUntil: count >= 5 ? Date.now() + 15 * 60 * 1000 : 0 });
        }
        send(req, res, 200, { ok: false, message: "Kata sandi lama salah!" });
        return true;
      }

      if (verificationKey) passwordChangeFailures.delete(verificationKey);

      if (isSameAsPrevious) {
        send(req, res, 200, { ok: false, message: "Kata sandi baru tidak boleh sama dengan kata sandi sebelumnya!" });
        return true;
      }

      const nextPasswordHash = await hashPassword(newPassword);
      let success = false;

      // 4. Update password in corresponding table
      if (role === "admin" || role === "superadmin") {
        const payload = await readMainPayload() || {};
        if (payload.adminUser) {
          payload.adminUser.password = nextPasswordHash;
          payload.adminUser.hasChangedPassword = true;
          payload.adminUser.passwordChangedAt = new Date().toISOString();
          await dbPool.query(`
            INSERT INTO app_data (store_key, data) VALUES ('main_store', $1)
            ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP
          `, [JSON.stringify(payload)]);
          success = true;
          try {
            await logAudit(dbPool, { id: 'admin', name: payload.adminUser.name || 'Admin', role: 'admin' }, req, 'CHANGE_PASSWORD', 'admin', 'SuperAdmin berhasil memperbarui kata sandi akun');
          } catch {}
        }
      }

      if (!success) {
        const tResult = await dbPool.query(`
          SELECT id, payload FROM mst_teachers 
          WHERE payload->>'code' = $1 OR payload->>'nip' = $1 OR payload->>'id' = $1 OR id = $1
        `, [session.username]);
        if (tResult.rows.length > 0) {
          const rowId = tResult.rows[0].id;
          const nowIso = new Date().toISOString();
          const uRes = await dbPool.query(`
            UPDATE mst_teachers 
            SET payload = jsonb_set(
              jsonb_set(
                jsonb_set(payload::jsonb, '{password}', to_jsonb($1::text)), 
                '{hasChangedPassword}', 'true'::jsonb
              ),
              '{passwordChangedAt}', to_jsonb($2::text)
            )
            WHERE id = $3
          `, [nextPasswordHash, nowIso, rowId]);
          if (uRes.rowCount > 0) {
            success = true;
            try {
              await logAudit(dbPool, { id: session.username, name: session.name || session.username, role: 'guru' }, req, 'CHANGE_PASSWORD', 'teacher', `Guru (${session.name || session.username}) berhasil memperbarui kata sandi`);
            } catch {}
          }
        }
      }

      if (!success) {
        const stResult = await dbPool.query(`
          SELECT id, payload FROM mst_staffs 
          WHERE payload->>'staff_code' = $1 OR payload->>'code' = $1 OR payload->>'nip' = $1 OR payload->>'id' = $1 OR id = $1
        `, [session.username]);
        if (stResult.rows.length > 0) {
          const rowId = stResult.rows[0].id;
          const nowIso = new Date().toISOString();
          const uRes = await dbPool.query(`
            UPDATE mst_staffs 
            SET payload = jsonb_set(
              jsonb_set(
                jsonb_set(payload::jsonb, '{password}', to_jsonb($1::text)), 
                '{hasChangedPassword}', 'true'::jsonb
              ),
              '{passwordChangedAt}', to_jsonb($2::text)
            )
            WHERE id = $3
          `, [nextPasswordHash, nowIso, rowId]);
          if (uRes.rowCount > 0) {
            success = true;
            try {
              await logAudit(dbPool, { id: session.username, name: session.name || session.username, role: 'karyawan' }, req, 'CHANGE_PASSWORD', 'staff', `Karyawan/Staf (${session.name || session.username}) berhasil memperbarui kata sandi`);
            } catch {}
          }
        }
      }

      if (!success) {
        const sResult = await dbPool.query(`
          SELECT id, payload FROM mst_students 
          WHERE payload->>'nis' = $1 OR payload->>'code' = $1 OR payload->>'nisn' = $1 OR id = $1
        `, [session.username]);
        if (sResult.rows.length > 0) {
          const rowId = sResult.rows[0].id;
          const nowIso = new Date().toISOString();
          const uRes = await dbPool.query(`
            UPDATE mst_students 
            SET payload = jsonb_set(
              jsonb_set(
                jsonb_set(payload::jsonb, '{password}', to_jsonb($1::text)), 
                '{hasChangedPassword}', 'true'::jsonb
              ),
              '{passwordChangedAt}', to_jsonb($2::text)
            )
            WHERE id = $3
          `, [nextPasswordHash, nowIso, rowId]);
          if (uRes.rowCount > 0) {
            success = true;
            try {
              await logAudit(dbPool, { id: session.username, name: session.name || session.username, role: 'siswa' }, req, 'CHANGE_PASSWORD', 'student', `Siswa NIS ${session.username} berhasil memperbarui kata sandi`);
            } catch {}
          }
        }
      }

      if (!success) {
        try {
          const uRes = await dbPool.query(`
            UPDATE users SET password = $1 WHERE username = $2 OR code = $2
          `, [nextPasswordHash, session.username]);
          if (uRes.rowCount > 0) success = true;
        } catch (e) {}
      }

      if (success) {
        // SEC-HARDEN: Rotasi token sesi aktif & cabut semua sesi lain milik user ini agar sesi lama/terbajak langsung invalid
        try {
          const currentToken = typeof getBearerToken === 'function' ? getBearerToken(req) : null;
          const targetUserLower = String(session.username || '').trim().toLowerCase();
          const targetIdLower = String(session.id || '').trim().toLowerCase();
          let activeToken = currentToken;
          if (currentToken && sessions?.has(currentToken)) {
            const activeSession = sessions.get(currentToken);
            const updatedSessionData = {
              ...activeSession,
              createdAt: Date.now(),
              isDefaultPassword: false,
              hasChangedPassword: true,
              mustChangePassword: false,
            };
            if (typeof createSession === 'function' && res?.setHeader) {
              const replacement = await createSession(updatedSessionData.role || session.role, updatedSessionData);
              if (replacement && sessions.has(replacement)) {
                const rotated = sessions.get(replacement);
                setAuthCookie(replacement, rotated?.createdAt);
                sessions.delete(currentToken);
                if (typeof ctx.deleteSessionFromDb === 'function') {
                  await ctx.deleteSessionFromDb(currentToken);
                }
                activeToken = replacement;
              } else {
                Object.assign(activeSession, updatedSessionData);
                await ctx.saveSessionToDb?.(currentToken, activeSession);
              }
            } else {
              Object.assign(activeSession, updatedSessionData);
              await ctx.saveSessionToDb?.(currentToken, activeSession);
            }
          }
          if (typeof ctx.revokeSessionsByTarget === 'function') {
            if (targetUserLower) await ctx.revokeSessionsByTarget({ username: targetUserLower, excludeToken: activeToken || '' });
            if (targetIdLower && targetIdLower !== targetUserLower) await ctx.revokeSessionsByTarget({ username: targetIdLower, excludeToken: activeToken || '' });
          }
          if (dbPool) {
            if (activeToken) {
              await dbPool.query(
                `DELETE FROM app_sessions WHERE (LOWER(user_id) = $1 OR LOWER(username) = $1 OR LOWER(user_id) = $2 OR LOWER(username) = $2) AND token != $3`,
                [targetUserLower, targetIdLower || targetUserLower, activeToken]
              );
            } else {
              await dbPool.query(
                `DELETE FROM app_sessions WHERE LOWER(user_id) = $1 OR LOWER(username) = $1 OR LOWER(user_id) = $2 OR LOWER(username) = $2`,
                [targetUserLower, targetIdLower || targetUserLower]
              );
            }
          }
          if (sessions && typeof sessions.entries === 'function') {
            for (const [sToken, sData] of sessions.entries()) {
              if (sToken === activeToken) continue;
              const sUser = String(sData?.username || '').trim().toLowerCase();
              const sId = String(sData?.id || '').trim().toLowerCase();
              if (
                (targetUserLower && (sUser === targetUserLower || sId === targetUserLower)) ||
                (targetIdLower && (sUser === targetIdLower || sId === targetIdLower))
              ) {
                sessions.delete(sToken);
              }
            }
          }
        } catch (revokeErr) {
          console.warn("[Auth] Gagal merotasi/mencabut sesi lama saat ubah password:", revokeErr?.message);
        }

        send(req, res, 200, { ok: true, message: "Kata sandi Anda berhasil diperbarui!", isDefaultPassword: false, hasChangedPassword: true });
      } else {
        send(req, res, 200, { ok: false, message: "Gagal memperbarui kata sandi. Pengguna tidak ditemukan." });
      }
    } catch (err) {
      console.error("Change password route error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // ── ADMIN PASSWORD STATUS LOGS (HANYA ADMIN) ──
  if (req.method === "GET" && (url.pathname === "/api/admin/password-status-logs" || url.pathname === "/api/auth/password-status-logs")) {
    try {
      const session = requireAuthenticated(req, res);
      if (!session) return true;
      const role = String(session.role || '').toLowerCase();
      if (role !== 'admin' && role !== 'superadmin') {
        send(req, res, 403, { ok: false, error: "Akses ditolak. Fitur ini hanya dapat diakses oleh Administrator." });
        return true;
      }
      if (!dbPool) throw createDatabaseUnavailableError();

      const [teachersRes, staffsRes, studentsRes, storeRes] = await Promise.all([
        dbPool.query("SELECT id, payload FROM mst_teachers ORDER BY id ASC"),
        dbPool.query("SELECT id, payload FROM mst_staffs ORDER BY id ASC"),
        dbPool.query("SELECT id, payload FROM mst_students ORDER BY id ASC"),
        dbPool.query("SELECT data FROM app_data WHERE store_key = 'main_store' LIMIT 1")
      ]);

      const mainData = storeRes.rows[0]?.data ? (typeof storeRes.rows[0].data === 'string' ? JSON.parse(storeRes.rows[0].data) : storeRes.rows[0].data) : {};
      const adminUser = mainData.adminUser || {};

      const parsePayload = (p) => (typeof p === 'string' ? JSON.parse(p) : (p || {}));

      const allUsers = [];

      // 1. Admin Account
      allUsers.push({
        id: 'admin',
        code: adminUser.username || 'admin',
        name: adminUser.name || 'Super Administrator',
        category: 'Admin',
        role: 'superadmin',
        subrole: '',
        division: '',
        extraInfo: 'Super Administrator',
        hasChangedPassword: adminUser.hasChangedPassword === true,
        passwordChangedAt: adminUser.passwordChangedAt || null,
        phone: adminUser.phone || adminUser.hp || ''
      });

      // 2. Teachers
      teachersRes.rows.forEach(r => {
        const p = parsePayload(r.payload);
        allUsers.push({
          id: r.id,
          code: String(p.code || p.id || '').trim(),
          name: p.name || p.nama || 'Tanpa Nama',
          category: 'Guru',
          role: p.role || 'guru',
          subrole: p.subrole || '',
          division: p.division || '',
          extraInfo: p.subject || p.mapel || p.division || 'Guru Pengajar',
          hasChangedPassword: p.hasChangedPassword === true,
          passwordChangedAt: p.passwordChangedAt || null,
          phone: p.phone || p.hp || ''
        });
      });

      // 3. Staffs
      staffsRes.rows.forEach(r => {
        const p = parsePayload(r.payload);
        allUsers.push({
          id: r.id,
          code: String(p.staff_code || p.code || p.id || '').trim(),
          name: p.name || p.nama || 'Tanpa Nama',
          category: 'Karyawan',
          role: p.role || 'karyawan',
          subrole: p.subrole || '',
          division: p.division || p.divisi || '',
          extraInfo: p.division || p.divisi || 'Tenaga Kependidikan',
          hasChangedPassword: p.hasChangedPassword === true,
          passwordChangedAt: p.passwordChangedAt || null,
          phone: p.phone || p.hp || ''
        });
      });

      // 4. Students
      studentsRes.rows.forEach(r => {
        const p = parsePayload(r.payload);
        allUsers.push({
          id: r.id,
          code: String(p.nis || p.code || '').trim(),
          name: p.name || p.nama || 'Tanpa Nama',
          category: 'Siswa',
          role: 'siswa',
          subrole: '',
          division: '',
          extraInfo: p.kelas || p.class_name || '-',
          hasChangedPassword: p.hasChangedPassword === true,
          passwordChangedAt: p.passwordChangedAt || null,
          phone: p.phone || p.hp || ''
        });
      });

      // KPI Summary
      const summary = {
        totalAll: allUsers.length,
        totalChanged: allUsers.filter(u => u.hasChangedPassword).length,
        totalDefault: allUsers.filter(u => !u.hasChangedPassword).length,
        breakdown: {
          admin: {
            total: allUsers.filter(u => u.category === 'Admin').length,
            changed: allUsers.filter(u => u.category === 'Admin' && u.hasChangedPassword).length,
            default: allUsers.filter(u => u.category === 'Admin' && !u.hasChangedPassword).length
          },
          guru: {
            total: allUsers.filter(u => u.category === 'Guru').length,
            changed: allUsers.filter(u => u.category === 'Guru' && u.hasChangedPassword).length,
            default: allUsers.filter(u => u.category === 'Guru' && !u.hasChangedPassword).length
          },
          karyawan: {
            total: allUsers.filter(u => u.category === 'Karyawan').length,
            changed: allUsers.filter(u => u.category === 'Karyawan' && u.hasChangedPassword).length,
            default: allUsers.filter(u => u.category === 'Karyawan' && !u.hasChangedPassword).length
          },
          siswa: {
            total: allUsers.filter(u => u.category === 'Siswa').length,
            changed: allUsers.filter(u => u.category === 'Siswa' && u.hasChangedPassword).length,
            default: allUsers.filter(u => u.category === 'Siswa' && !u.hasChangedPassword).length
          }
        }
      };
      summary.adoptionPct = summary.totalAll > 0 ? Math.round((summary.totalChanged / summary.totalAll) * 100) : 0;

      // Filter
      const categoryParam = String(url.searchParams.get("category") || "all").toLowerCase();
      const statusParam = String(url.searchParams.get("status") || "all").toLowerCase();
      const searchParam = String(url.searchParams.get("search") || "").trim().toLowerCase();

      let filtered = allUsers;
      if (categoryParam !== "all") {
        filtered = filtered.filter(u => u.category.toLowerCase() === categoryParam);
      }
      if (statusParam === "changed") {
        filtered = filtered.filter(u => u.hasChangedPassword);
      } else if (statusParam === "default") {
        filtered = filtered.filter(u => !u.hasChangedPassword);
      }

      if (searchParam) {
        filtered = filtered.filter(u => 
          u.name.toLowerCase().includes(searchParam) ||
          u.code.toLowerCase().includes(searchParam) ||
          u.extraInfo.toLowerCase().includes(searchParam) ||
          u.role.toLowerCase().includes(searchParam)
        );
      }

      // Pagination
      const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
      const limit = Math.max(1, Math.min(200, parseInt(url.searchParams.get("limit") || "50", 10)));
      const totalFiltered = filtered.length;
      const totalPages = Math.ceil(totalFiltered / limit) || 1;
      const offset = (page - 1) * limit;
      const pagedData = filtered.slice(offset, offset + limit);

      send(req, res, 200, {
        ok: true,
        summary,
        data: pagedData,
        pagination: {
          page,
          limit,
          total: totalFiltered,
          totalPages
        }
      });
    } catch (err) {
      console.error("Password status logs route error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // ── ADMIN DIRECT RESET USER PASSWORD (HANYA ADMIN) ──
  if (req.method === "POST" && (url.pathname === "/api/admin/reset-user-password" || url.pathname === "/api/auth/reset-user-password")) {
    try {
      const session = requireAuthenticated(req, res);
      if (!session) return true;
      const role = String(session.role || '').toLowerCase();
      if (role !== 'admin' && role !== 'superadmin') {
        send(req, res, 403, { ok: false, error: "Akses ditolak. Hanya Administrator yang dapat mereset kata sandi pengguna." });
        return true;
      }
      if (!dbPool) throw createDatabaseUnavailableError();

      const body = await readJsonBody(req);
      const { userId, category, newPassword, resetToDefault, temporary } = body;
      if (!userId || !category) {
        send(req, res, 400, { ok: false, error: "Parameter userId dan category wajib diisi." });
        return true;
      }

      const passwordToSet = String(newPassword || '').trim();
      const hasChanged = !temporary;
      const nowIso = new Date().toISOString();

      const cat = String(category).toLowerCase();
      let targetName = '';

      if (cat === 'admin') {
        send(req, res, 403, { ok: false, error: 'Sandi admin hanya dapat diubah dari Keamanan Akun dengan sandi saat ini.' });
        return true;
      }
      if (resetToDefault) {
        send(req, res, 400, { ok: false, error: 'Reset ke kode akun atau NIS tidak tersedia. Gunakan sandi sementara acak.' });
        return true;
      }
      if (passwordToSet.length < 6 || passwordToSet.length > 128) {
        send(req, res, 400, { ok: false, error: 'Sandi baru harus 6–128 karakter.' });
        return true;
      }

      if (cat === 'guru') {
        const tRes = await dbPool.query("SELECT id, payload FROM mst_teachers WHERE id = $1 OR payload->>'code' = $1", [String(userId)]);
        if (tRes.rows.length === 0) {
          send(req, res, 404, { ok: false, error: "Guru tidak ditemukan." });
          return true;
        }
        const row = tRes.rows[0];
        const p = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        targetName = p.name || p.nama || p.code;
        const hash = await hashPassword(passwordToSet);
        await dbPool.query(`
          UPDATE mst_teachers 
          SET payload = jsonb_set(
            jsonb_set(
              jsonb_set(payload::jsonb, '{password}', to_jsonb($1::text)),
              '{hasChangedPassword}', $2::jsonb
            ),
            '{passwordChangedAt}', to_jsonb($3::text)
          )
          WHERE id = $4 OR LOWER(id) = LOWER($4) OR LOWER(COALESCE(NULLIF(payload->>'code', ''), payload->>'staff_code')) = LOWER($5)
        `, [hash, JSON.stringify(hasChanged), nowIso, row.id, String(p.code || p.staff_code || row.id)]);
        await logAudit(dbPool, { id: 'admin', name: session.name || 'Admin', role: 'admin' }, req, 'RESET_PASSWORD', 'teacher', `Admin mereset kata sandi Guru ${targetName} (${row.id})`);
        for (const alias of new Set([row.id, p.code, p.nip, p.username, userId].filter(Boolean))) {
          await ctx.revokeSessionsByTarget?.({ username: String(alias) }).catch(() => {});
        }
      } else if (cat === 'karyawan') {
        const stRes = await dbPool.query("SELECT id, payload FROM mst_staffs WHERE id = $1 OR payload->>'code' = $1 OR payload->>'staff_code' = $1", [String(userId)]);
        if (stRes.rows.length === 0) {
          send(req, res, 404, { ok: false, error: "Karyawan tidak ditemukan." });
          return true;
        }
        const row = stRes.rows[0];
        const p = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        targetName = p.name || p.nama || p.code;
        const hash = await hashPassword(passwordToSet);
        await dbPool.query(`
          UPDATE mst_staffs 
          SET payload = jsonb_set(
            jsonb_set(
              jsonb_set(payload::jsonb, '{password}', to_jsonb($1::text)),
              '{hasChangedPassword}', $2::jsonb
            ),
            '{passwordChangedAt}', to_jsonb($3::text)
          )
          WHERE id = $4 OR LOWER(id) = LOWER($4) OR LOWER(COALESCE(NULLIF(payload->>'code', ''), payload->>'staff_code')) = LOWER($5)
        `, [hash, JSON.stringify(hasChanged), nowIso, row.id, String(p.code || p.staff_code || row.id)]);
        await logAudit(dbPool, { id: 'admin', name: session.name || 'Admin', role: 'admin' }, req, 'RESET_PASSWORD', 'staff', `Admin mereset kata sandi Karyawan/Staf ${targetName} (${row.id})`);
        for (const alias of new Set([row.id, p.code, p.staff_code, p.nip, p.username, userId].filter(Boolean))) {
          await ctx.revokeSessionsByTarget?.({ username: String(alias) }).catch(() => {});
        }
      } else if (cat === 'siswa') {
        const sRes = await dbPool.query("SELECT id, payload FROM mst_students WHERE id = $1 OR payload->>'nis' = $1", [String(userId)]);
        if (sRes.rows.length === 0) {
          send(req, res, 404, { ok: false, error: "Siswa tidak ditemukan." });
          return true;
        }
        const row = sRes.rows[0];
        const p = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        targetName = p.name || p.nama || p.nis;
        const hash = await hashPassword(passwordToSet);
        await dbPool.query(`
          UPDATE mst_students 
          SET payload = jsonb_set(
            jsonb_set(
              jsonb_set(payload::jsonb, '{password}', to_jsonb($1::text)),
              '{hasChangedPassword}', $2::jsonb
            ),
            '{passwordChangedAt}', to_jsonb($3::text)
          )
          WHERE id = $4
        `, [hash, JSON.stringify(hasChanged), nowIso, row.id]);
        await logAudit(dbPool, { id: 'admin', name: session.name || 'Admin', role: 'admin' }, req, 'RESET_PASSWORD', 'student', `Admin mereset kata sandi Siswa ${targetName} (NIS: ${p.nis})`);
        for (const alias of new Set([row.id, p.nis, p.code, userId].filter(Boolean))) {
          await ctx.revokeSessionsByTarget?.({ username: String(alias) }).catch(() => {});
        }
      } else {
        send(req, res, 400, { ok: false, error: 'Kategori akun tidak dikenal.' });
        return true;
      }

      send(req, res, 200, {
        ok: true,
        message: `Kata sandi untuk ${targetName} berhasil diperbarui.`,
        hasChangedPassword: hasChanged,
        newPassword: passwordToSet
      });
    } catch (err) {
      console.error("Admin reset password error:", err);
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  // ── VERIFIKASI DUA LANGKAH ADMIN UTAMA (aplikasi autentikator) ──
  if (url.pathname.startsWith('/api/auth/2fa/')) {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    const isAdminSession = ['admin', 'superadmin'].includes(normalizeServerRole(session.role));
    const action = `${req.method} ${url.pathname.slice('/api/auth/2fa/'.length)}`;
    try {
      const adminUser = isAdminSession ? (await readMainPayload())?.adminUser : null;
      const isPrimary = Boolean(adminUser?.password) && String(session.username || '').trim().toLowerCase() === String(adminUser.username || 'admin').trim().toLowerCase();

      if (action === 'GET status') {
        const state = isPrimary ? await loadAdminTwoFactor(dbPool) : null;
        send(req, res, 200, { ok: true, data: { is_enabled: Boolean(state), supported: isPrimary, method: 'totp' } });
        return true;
      }
      if (!isPrimary) {
        send(req, res, 403, { ok: false, error: 'Verifikasi dua langkah hanya tersedia untuk Admin Utama.' });
        return true;
      }
      const failureKey = `2fa:${session.username}`;
      const failures = passwordChangeFailures.get(failureKey);
      if (failures && Date.now() - failures.updatedAt > 15 * 60 * 1000) passwordChangeFailures.delete(failureKey);
      else if (failures?.count >= 5) {
        send(req, res, 429, { ok: false, error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });
        return true;
      }
      const fail = (error) => {
        passwordChangeFailures.set(failureKey, { count: (passwordChangeFailures.get(failureKey)?.count || 0) + 1, updatedAt: Date.now() });
        send(req, res, 200, { ok: false, error });
        return true;
      };
      const body = await readJsonBody(req, 4_000);

      if (action === 'POST setup') {
        if (await loadAdminTwoFactor(dbPool)) {
          send(req, res, 409, { ok: false, error: 'Verifikasi dua langkah sudah aktif. Matikan dulu untuk mengganti perangkat.' });
          return true;
        }
        if (!await verifyPassword(String(body.password || ''), adminUser.password)) return fail('Kata sandi salah.');
        const secret = createTotpSecret();
        pendingTwoFactor = { secret, sessionId: session.sessionId, expires: Date.now() + 10 * 60 * 1000 };
        send(req, res, 200, { ok: true, secret, uri: buildOtpAuthUri(secret, session.username) });
        return true;
      }
      if (action === 'POST enable') {
        if (!pendingTwoFactor || pendingTwoFactor.expires < Date.now() || pendingTwoFactor.sessionId !== session.sessionId) {
          send(req, res, 200, { ok: false, error: 'Sesi pemasangan sudah habis. Ulangi dari awal.' });
          return true;
        }
        const step = matchTotpStep(pendingTwoFactor.secret, body.code);
        if (step === null) return fail('Kode belum cocok. Pastikan jam di HP diatur otomatis.');
        const recoveryCodes = await enableAdminTwoFactor(dbPool, pendingTwoFactor.secret, step);
        pendingTwoFactor = null;
        passwordChangeFailures.delete(failureKey);
        await logAudit(dbPool, session, req, 'ENABLE_2FA', 'security', 'Verifikasi dua langkah admin diaktifkan');
        send(req, res, 200, { ok: true, recoveryCodes });
        return true;
      }
      if (action === 'POST disable' || action === 'POST revoke-devices') {
        const state = await loadAdminTwoFactor(dbPool);
        if (state) {
          if (!await verifyPassword(String(body.password || ''), adminUser.password)) return fail('Kata sandi salah.');
          if (!await consumeAdminCode(dbPool, state, body.code, { revokeDevices: true })) return fail('Kode verifikasi salah atau sudah dipakai.');
          if (action === 'POST disable') await disableAdminTwoFactor(dbPool);
          passwordChangeFailures.delete(failureKey);
          if (action === 'POST disable') {
            await logAudit(dbPool, session, req, 'DISABLE_2FA', 'security', 'Verifikasi dua langkah admin dimatikan');
          } else {
            await logAudit(dbPool, session, req, 'REVOKE_TRUSTED_DEVICES', 'security', 'Kepercayaan perangkat admin dicabut');
          }
        }
        if (canTrustAdminDevice(req)) res.setHeader?.('Set-Cookie', adminDeviceCookie());
        send(req, res, 200, { ok: true });
        return true;
      }
    } catch (err) {
      console.error('Admin 2FA error:', err);
      sendDatabaseError(req, res, err);
      return true;
    }
  }

  return false;
}
