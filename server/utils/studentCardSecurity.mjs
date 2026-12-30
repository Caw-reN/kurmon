/**
 * server/utils/studentCardSecurity.mjs
 * 
 * Modul enkripsi & verifikasi tanda tangan digital untuk Kartu Pelajar SMK Karya Guna 2.
 * Menggunakan AES-256-GCM (Authenticated Encryption) agar:
 * 1. NIS siswa di URL tidak dapat dilihat (rahasia/terenkripsi).
 * 2. URL validasi tidak dapat dimanipulasi atau diubah-ubah secara manual (anti-tamper).
 * 3. Mencegah scraping / enumerasi NIS siswa lain.
 */

import crypto from 'node:crypto';

// Lazy key derivation agar .env yang dimuat loadEnvFile() pada startup selalu terbaca
let _ephemeralFallbackKey = null;
let _warnedMissingSecret = false;

function getDerivedKey() {
  const configured = process.env.CARD_SECRET_KEY || process.env.JWT_SECRET || null;
  if (!configured && !_warnedMissingSecret) {
    _warnedMissingSecret = true;
    console.error('[StudentCard] PERINGATAN KEAMANAN: CARD_SECRET_KEY tidak diset di .env. Token kartu pelajar menggunakan kunci sementara per-restart. Tambahkan CARD_SECRET_KEY ke file .env segera.');
  }
  if (!configured && !_ephemeralFallbackKey) {
    _ephemeralFallbackKey = crypto.randomBytes(32).toString('hex');
  }
  const effectiveKey = configured || _ephemeralFallbackKey;
  return crypto.createHash('sha256').update(effectiveKey).digest();
}

const DAY_SECONDS = 24 * 60 * 60;

/**
 * Tiga jenis token:
 * - live   : QR di layar HP siswa. Sekali pakai dan berumur pendek, boleh dipindai siapa pun.
 * - fisik  : tercetak di kartu, bisa dibuka siapa pun yang memindainya. Berlaku selama masa sekolah
 *            (siswa nonaktif/keluar tetap ditolak saat verifikasi).
 * - digital: tampil di akun siswa, hanya bisa dibuka oleh siswa pemiliknya yang sedang login.
 * Token lama tanpa jenis dianggap fisik karena sudah terlanjur tercetak, dengan batas 1 tahun seperti semula.
 */
export const CARD_KIND = { FISIK: 'fisik', DIGITAL: 'digital', LIVE: 'live' };
const KIND_BY_CODE = { f: CARD_KIND.FISIK, d: CARD_KIND.DIGITAL, l: CARD_KIND.LIVE };
export const LIVE_TOKEN_SECONDS = 60;
const MAX_AGE_SECONDS = { fisik: 4 * 365 * DAY_SECONDS, digital: 30 * DAY_SECONDS, live: LIVE_TOKEN_SECONDS, legacy: 365 * DAY_SECONDS };

/**
 * Menghasilkan token terenkripsi dan terotentikasi (AES-256-GCM) untuk QR Code kartu pelajar.
 * @param {string|number} nis - NIS siswa
 * @param {'fisik'|'digital'|'live'} kind - jenis token, lihat CARD_KIND
 * @returns {string} base64url token
 */
export function generateStudentCardToken(nis, kind = CARD_KIND.DIGITAL) {
  if (!nis) return '';
  const cleanNis = String(nis).trim();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getDerivedKey(), iv);

  const payload = JSON.stringify({
    nis: cleanNis,
    k: kind[0],
    ...(kind === CARD_KIND.LIVE ? { j: crypto.randomBytes(9).toString('base64url') } : {}),
    iat: Math.floor(Date.now() / 1000)
  });

  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  // Susunan buffer: [IV (12B)] + [Auth Tag (16B)] + [Ciphertext]
  const combined = Buffer.concat([iv, tag, encrypted]);
  return combined.toString('base64url');
}

/**
 * Mendekripsi dan memverifikasi token dari QR Code kartu pelajar.
 * Jika token diubah/dimanipulasi walau 1 karakter, autentikasi GCM akan gagal (throw).
 * @param {string} token - base64url token
 * @returns {{ valid: boolean, nis?: string, iat?: number, error?: string }}
 */
export function verifyStudentCardToken(token) {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Token tidak boleh kosong' };
  }

  try {
    const combined = Buffer.from(token.trim(), 'base64url');
    if (combined.length < 29) {
      return { valid: false, error: 'Format token tidak valid' };
    }

    const iv = combined.subarray(0, 12);
    const tag = combined.subarray(12, 28);
    const encrypted = combined.subarray(28);

    const decipher = crypto.createDecipheriv('aes-256-gcm', getDerivedKey(), iv);
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    const data = JSON.parse(decrypted);

    if (!data.nis) {
      return { valid: false, error: 'Payload token tidak valid' };
    }

    const kind = data.k ? KIND_BY_CODE[data.k] : CARD_KIND.FISIK;
    if (!kind) return { valid: false, error: 'Jenis token tidak dikenal' };
    const maxAge = MAX_AGE_SECONDS[data.k ? kind : 'legacy'];
    const age = Math.floor(Date.now() / 1000) - data.iat;
    if (data.iat && (age > maxAge || (kind === CARD_KIND.LIVE && age >= maxAge))) {
      return { valid: false, expired: true, kind, error: 'Kode kartu sudah kedaluwarsa. Minta kartu baru ke Tata Usaha.' };
    }

    return { valid: true, nis: String(data.nis), iat: data.iat, kind, id: data.j || '' };
  } catch (err) {
    // Autentikasi GCM gagal karena token tidak cocok atau dimanipulasi
    return { valid: false, error: 'Tanda tangan digital kartu tidak valid atau telah dimodifikasi' };
  }
}
