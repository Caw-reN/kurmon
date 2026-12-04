import fs from 'node:fs';

// Bot API publik membatasi dokumen hingga 50 MB. Sisakan ruang untuk multipart dan caption.
export const TELEGRAM_BACKUP_PART_BYTES = 40 * 1024 * 1024;

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export async function sendTelegramBackupFile({
  filePath, fileName, size, checksum, botToken, chatId,
  captionTitle = 'Backup Database Kurmon',
  fetchImpl = fetch,
  maxPartBytes = TELEGRAM_BACKUP_PART_BYTES
}) {
  if (!botToken || !chatId) throw new Error('Telegram Bot Token dan Chat ID belum dikonfigurasi.');
  if (!fs.existsSync(filePath)) throw new Error(`Berkas cadangan ${filePath} tidak ditemukan.`);
  if (!Number.isSafeInteger(maxPartBytes) || maxPartBytes < 1 || maxPartBytes > TELEGRAM_BACKUP_PART_BYTES) {
    throw new Error('Batas ukuran bagian Telegram tidak valid.');
  }

  const fileSize = fs.statSync(filePath).size;
  const parts = Math.max(1, Math.ceil(fileSize / maxPartBytes));
  const nowStr = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  const fd = fs.openSync(filePath, 'r');
  try {
    for (let index = 0; index < parts; index++) {
      const offset = index * maxPartBytes;
      const partSize = Math.min(maxPartBytes, fileSize - offset);
      const fileBuffer = Buffer.alloc(partSize);
      const bytesRead = fs.readSync(fd, fileBuffer, 0, partSize, offset);
      if (bytesRead !== partSize) throw new Error(`Gagal membaca bagian ${index + 1} dari backup.`);

      const partName = parts === 1 ? fileName : `${fileName}.part${String(index + 1).padStart(3, '0')}`;
      const boundary = `----KurmonBackup${Date.now().toString(16)}${index}`;
      const captionText =
        `<b>${escapeHtml(captionTitle)}</b>\n` +
        `Waktu: ${escapeHtml(nowStr)} WIB\n` +
        `File: <code>${escapeHtml(partName)}</code>\n` +
        `Ukuran backup: ${escapeHtml(size)}\n` +
        (parts > 1 ? `Bagian ${index + 1}/${parts}. Gabungkan seluruh bagian berurutan sebelum restore.\n` : '') +
        `SHA-256 file lengkap: <code>${escapeHtml(checksum || '-')}</code>`;

      const multipartHeader = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="chat_id"\r\n\r\n${chatId}\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="caption"\r\n\r\n${captionText}\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="parse_mode"\r\n\r\nHTML\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="document"; filename="${partName}"\r\n` +
        `Content-Type: application/octet-stream\r\n\r\n`, 'utf8'
      );
      const multipartFooter = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
      const body = Buffer.concat([multipartHeader, fileBuffer, multipartFooter]);
      const response = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendDocument`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
        body,
        signal: AbortSignal.timeout(120_000)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(`Telegram bagian ${index + 1}/${parts}: ${result?.description || `HTTP ${response.status}`}`);
      }
    }
  } finally {
    fs.closeSync(fd);
  }
  return { ok: true, parts };
}
