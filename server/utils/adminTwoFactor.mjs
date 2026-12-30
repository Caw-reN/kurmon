import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/*
 * Verifikasi dua langkah untuk akun Admin Utama: TOTP (RFC 6238) dari aplikasi autentikator,
 * plus kode pemulihan sekali pakai. Tidak bergantung pada WhatsApp/Telegram.
 */
const ACCOUNT_ID = 'admin:primary';
const STEP_SECONDS = 30;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const DEVICE_COOKIE = '__Secure-kurmonAdminDevice';
export const TRUSTED_DEVICE_SECONDS = 14 * 24 * 60 * 60;

export const canTrustAdminDevice = (req) => Boolean(req.socket?.encrypted || req.headers?.['x-forwarded-proto'] === 'https');
export const readAdminDeviceCookie = (req) => String(req.headers?.cookie || '').match(/(?:^|;\s*)__Secure-kurmonAdminDevice=([\w-]{43})(?=;|$)/)?.[1] || '';
export const adminDeviceCookie = (token = '') =>
  `${DEVICE_COOKIE}=${token}; Path=/api/auth; Max-Age=${token ? TRUSTED_DEVICE_SECONDS : 0}; HttpOnly; Secure; SameSite=Strict`;

const hashDevice = (token, username, passwordHash) =>
  createHash('sha256').update(JSON.stringify([token, username, passwordHash])).digest('hex');

export function createAdminDevice(username, passwordHash, now = Date.now()) {
  const token = randomBytes(32).toString('base64url');
  return { token, entry: { hash: hashDevice(token, username, passwordHash), expires: now + TRUSTED_DEVICE_SECONDS * 1000 } };
}

export function isTrustedAdminDevice(state, token, username, passwordHash, now = Date.now()) {
  if (!token) return false;
  const hash = hashDevice(token, username, passwordHash);
  return state.devices.some(entry => entry.expires > now && entry.hash === hash);
}

export const createTotpSecret = () => Array.from(randomBytes(32), byte => BASE32[byte & 31]).join('');

const decodeBase32 = (text) => {
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of String(text).toUpperCase()) {
    const index = BASE32.indexOf(char);
    if (index < 0) continue;
    value = ((value << 5) | index) & 0xffff;
    bits += 5;
    if (bits >= 8) { bits -= 8; out.push((value >>> bits) & 255); }
  }
  return Buffer.from(out);
};

export const totpAt = (secret, step) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
};

/** Langkah waktu yang cocok (toleransi ±30 detik), atau null. Langkah lama tidak bisa dipakai ulang. */
export const matchTotpStep = (secret, code, { now = Date.now(), lastStep = 0 } = {}) => {
  const typed = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(typed)) return null;
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  for (const step of [current, current - 1, current + 1]) {
    if (step > lastStep && timingSafeEqual(Buffer.from(totpAt(secret, step)), Buffer.from(typed))) return step;
  }
  return null;
};

const hashRecovery = (code) => createHash('sha256').update(String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
export const createRecoveryCodes = () => Array.from({ length: 8 }, () => randomBytes(5).toString('hex').toUpperCase().replace(/(.{5})/, '$1-'));

export const buildOtpAuthUri = (secret, username, issuer = 'KG2 School') =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(username)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=${STEP_SECONDS}`;

/** Error database sengaja dilempar: bila status 2FA tidak bisa dibaca, login tidak boleh lolos tanpa kode. */
export async function loadAdminTwoFactor(dbPool) {
  const { rows } = await dbPool.query('SELECT is_enabled, secret_key FROM user_two_factor_auth WHERE user_id = $1', [ACCOUNT_ID]);
  if (rows[0]?.is_enabled !== true) return null;
  const data = JSON.parse(rows[0].secret_key);
  return {
    secret: data.secret, recovery: data.recovery || [], lastStep: Number(data.lastStep) || 0,
    devices: Array.isArray(data.devices) ? data.devices : [], storedValue: rows[0].secret_key,
  };
}

const save = (dbPool, data) => dbPool.query(`
  INSERT INTO user_two_factor_auth (user_id, is_enabled, method, secret_key) VALUES ($1, TRUE, 'totp', $2)
  ON CONFLICT (user_id) DO UPDATE SET is_enabled = TRUE, method = 'totp', secret_key = EXCLUDED.secret_key, updated_at = CURRENT_TIMESTAMP
`, [ACCOUNT_ID, JSON.stringify(data)]);

export async function enableAdminTwoFactor(dbPool, secret, step) {
  const codes = createRecoveryCodes();
  await save(dbPool, { secret, recovery: codes.map(hashRecovery), lastStep: step });
  return codes;
}

export const disableAdminTwoFactor = (dbPool) => dbPool.query('DELETE FROM user_two_factor_auth WHERE user_id = $1', [ACCOUNT_ID]);

/** Terima kode autentikator atau kode pemulihan; keduanya hanya sekali pakai. */
export async function consumeAdminCode(dbPool, state, code, { addDevice, revokeDevices = false } = {}) {
  const step = matchTotpStep(state.secret, code, { lastStep: state.lastStep });
  const hash = hashRecovery(code);
  if (step === null && !state.recovery.includes(hash)) return null;
  const devices = revokeDevices ? [] : state.devices.filter(entry => entry.expires > Date.now());
  if (step !== null && addDevice && !revokeDevices) devices.push(addDevice);
  const next = {
    secret: state.secret,
    lastStep: step ?? state.lastStep,
    recovery: step !== null ? state.recovery : state.recovery.filter(item => item !== hash),
    devices: devices.slice(-5),
  };
  const result = await dbPool.query(
    'UPDATE user_two_factor_auth SET secret_key = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2 AND is_enabled = TRUE AND secret_key = $3',
    [JSON.stringify(next), ACCOUNT_ID, state.storedValue],
  );
  return result.rowCount === 1 ? (step === null ? 'recovery' : 'totp') : null;
}
