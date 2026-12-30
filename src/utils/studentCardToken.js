/**
 * Token QR untuk kartu fisik. Permintaan yang datang berdekatan digabung jadi satu,
 * sehingga mencetak satu kelas tidak mengirim puluhan permintaan.
 */
const cache = new Map();
let queue = new Map();
let timer = 0;

async function flush() {
  const batch = queue;
  queue = new Map();
  timer = 0;
  try {
    const res = await fetch('/api/student/card-tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nis: [...batch.keys()] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'Gagal membuat QR kartu.');
    batch.forEach(({ resolve, reject }, nis) => {
      if (data.tokens?.[nis]) resolve(data.tokens[nis]);
      else reject(new Error(`Siswa dengan NIS ${nis} tidak ditemukan.`));
    });
  } catch (error) {
    batch.forEach(({ reject }) => reject(error));
  }
}

export function requestPrintToken(nisValue) {
  const nis = String(nisValue || '').trim();
  if (!nis) return Promise.reject(new Error('NIS kosong.'));
  if (cache.has(nis)) return cache.get(nis);
  const promise = new Promise((resolve, reject) => {
    queue.set(nis, { resolve, reject });
    if (queue.size >= 400) { window.clearTimeout(timer); flush(); }
    else if (!timer) timer = window.setTimeout(flush, 40);
  });
  cache.set(nis, promise);
  promise.catch(() => cache.delete(nis));
  return promise;
}

/** Token di belakang tanda pagar tidak pernah dikirim ke server lewat URL, jadi tidak tercatat di log. */
export const studentCardUrl = (token) => `${window.location.origin}/validasi-siswa#k=${token}`;

/** Tunggu semua QR di dalam wadah selesai digambar sebelum kartu diekspor atau dicetak. */
export async function waitForCardQr(container, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (container?.querySelector('[data-qr="pending"]') && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  if (container?.querySelector('[data-qr="pending"], [data-qr="failed"]')) {
    throw new Error('QR kartu gagal dibuat. Periksa koneksi dan izin akun, lalu coba lagi.');
  }
}
