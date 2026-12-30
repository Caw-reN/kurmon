import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/*
 * Kode OTP untuk permintaan lupa sandi.
 * Tahu kode guru + nomor HP saja tidak cukup: pemohon harus memegang WhatsApp yang terdaftar.
 * Tantangan "kosong" (account = null) dibuat saat data tidak cocok supaya respons ke klien
 * selalu sama dan tidak bisa dipakai menebak nomor seseorang.
 */
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_ACCOUNT_WINDOW_MS = 60 * 60 * 1000;
export const OTP_ACCOUNT_MAX_SENDS = 3;
const MAX_CHALLENGES = 2000;

const digest = (id, code) => createHash('sha256').update(`${id}:${code}`).digest();

export function createPasswordResetOtpStore({ now = () => Date.now() } = {}) {
  const challenges = new Map();
  const sendsByAccount = new Map();

  const prune = () => {
    const t = now();
    for (const [id, item] of challenges) if (item.expires <= t) challenges.delete(id);
    for (const [key, item] of sendsByAccount) if (t - item.windowStart > OTP_ACCOUNT_WINDOW_MS) sendsByAccount.delete(key);
    while (challenges.size >= MAX_CHALLENGES) challenges.delete(challenges.keys().next().value);
  };

  /** Batas per akun, berlaku walau pemohon berganti-ganti IP. */
  const allowAccount = (accountKey) => {
    prune();
    const entry = sendsByAccount.get(accountKey);
    if (!entry) {
      sendsByAccount.set(accountKey, { count: 1, windowStart: now() });
      return true;
    }
    if (entry.count >= OTP_ACCOUNT_MAX_SENDS) return false;
    entry.count += 1;
    return true;
  };

  const issue = (account = null) => {
    prune();
    const id = randomBytes(24).toString('hex');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    if (account) {
      // Hanya kode terbaru yang berlaku untuk satu akun.
      for (const [key, item] of challenges) if (item.account?.key === account.key) challenges.delete(key);
    }
    challenges.set(id, { hash: digest(id, code), account, attempts: 0, expires: now() + OTP_TTL_MS });
    return { id, code };
  };

  /** Mengembalikan akun bila kode benar; null untuk semua kegagalan. Kode hanya sekali pakai. */
  const verify = (id, code) => {
    prune();
    const item = challenges.get(String(id || ''));
    if (!item) return null;
    item.attempts += 1;
    const matches = timingSafeEqual(item.hash, digest(String(id), String(code || '').trim()));
    if (matches && item.account) {
      challenges.delete(String(id));
      return item.account;
    }
    if (item.attempts >= OTP_MAX_ATTEMPTS) challenges.delete(String(id));
    return null;
  };

  return { allowAccount, issue, verify };
}

export const TICKET_TTL_MS = 15 * 60 * 1000;

/** Tiket singkat untuk pemilik akun yang login-nya ditahan karena masih memakai sandi bawaan. */
export function createAccountTicketStore({ now = () => Date.now() } = {}) {
  const tickets = new Map();
  const get = (id) => {
    const item = tickets.get(String(id || ''));
    if (!item || item.expires <= now()) return null;
    return item.account;
  };
  return {
    issue(account) {
      for (const [id, item] of tickets) if (item.expires <= now()) tickets.delete(id);
      while (tickets.size >= MAX_CHALLENGES) tickets.delete(tickets.keys().next().value);
      const id = randomBytes(24).toString('hex');
      tickets.set(id, { account, expires: now() + TICKET_TTL_MS });
      return id;
    },
    get,
    consume(id) { tickets.delete(String(id || '')); },
  };
}

/** Sandi bawaan / mudah ditebak: kode akun sendiri, NIP, atau sandi awal umum. */
export function isGuessablePassword(password, identifiers = []) {
  const value = String(password || '').trim().toLowerCase();
  const known = new Set(['123', '123456', 'guru', 'guru123', ...identifiers.map(item => String(item || '').trim().toLowerCase())]);
  known.delete('');
  return known.has(value);
}

/** Samarkan sandi/kode di isi pesan sebelum disimpan atau ditampilkan sebagai log. */
export function maskSecretsInMessage(message) {
  return String(message ?? '').replace(
    /((?:kata\s+)?sandi(?:\s+(?:sementara|baru|anda))*|password(?:\s+(?:sementara|baru|anda))*|kode\s+verifikasi)(\s*[:=]\s*\*?)([^\s*]+)/gi,
    (_, label, sep) => `${label}${sep}••••••`,
  );
}
