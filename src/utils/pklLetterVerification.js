export const PKL_LETTER_PATH = '/validasi-siswa';
export const PKL_LETTER_STATUSES = ['acc_hubin', 'stempel_selesai', 'stempel', 'selesai', 'approved'];
export const PKL_LETTER_CODE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function pklLetterUrl(code, origin) {
  const url = new URL(PKL_LETTER_PATH, origin);
  url.searchParams.set('kodeSurat', code);
  return url.href;
}

export function readPklLetterQr(value, origin) {
  try {
    const url = new URL(String(value).trim());
    if (url.origin !== origin || url.pathname !== PKL_LETTER_PATH) return '';
    const code = url.searchParams.get('kodeSurat') || '';
    return PKL_LETTER_CODE.test(code) ? code : '';
  } catch {
    return '';
  }
}

export async function verifyPklLetter({ code, number }) {
  const query = new URLSearchParams(code ? { kode: code } : { nomor: number });
  const response = await fetch(`/api/pkl/surat-pengantar/verify?${query}`, { cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok || !data.surat) {
    throw new Error(data.error || 'Surat PKL tidak bisa diperiksa saat ini.');
  }
  return data.surat;
}
