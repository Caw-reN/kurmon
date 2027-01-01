import { includeBackupTable, redactBackupRow } from "./utils/backupRedaction.mjs";
import { exec } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import zlib from "zlib";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import cron from "node-cron";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { sendTelegramBackupFile } from "./utils/telegramBackup.mjs";
export { sendTelegramBackupFile };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env vars
dotenv.config({ path: path.join(__dirname, "../.env") });

const PG_USER = process.env.PG_USER || "postgres";
const PG_PASSWORD = process.env.PG_PASSWORD || "";
const PG_DATABASE = process.env.PG_DATABASE || "school_system_db";
const PG_HOST = process.env.PG_HOST || "127.0.0.1";
const PG_PORT = process.env.PG_PORT || "5432";

// Simpan backup di /app/data/backups (writable volume di Docker; /app/server di-mount read-only untuk keamanan FIM)
export const BACKUP_DIR = process.env.BACKUP_DIR
  ? path.resolve(process.env.BACKUP_DIR)
  : path.resolve(__dirname, "../data/backups");

// Ensure backup dir exists (aman meski dijalankan di environment read-only tertentu)
try {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
} catch (mkdirErr) {
  console.warn(`[AutoBackup] Tidak dapat membuat direktori ${BACKUP_DIR}:`, mkdirErr.message);
}

let _dbPool = null;

/**
 * Set database pool (dipanggil dari auth-server.mjs setelah pool siap)
 */
export function setBackupDbPool(pool) {
  _dbPool = pool;
}

/**
 * Helper: format bytes ke string yang mudah dibaca
 */
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/**
 * Buat backup JSON terkompresi GZIP dari semua tabel menggunakan STREAMING ke disk.
 * Tidak memuat seluruh database ke memory — setiap tabel di-cursor 100 baris
 * sekaligus dan langsung di-compress melalui zlib ke file .json.gz.
 * Menghasilkan penghematan ruang hingga >90% dan membatasi retensi server ke 3 backup terbaru.
 *
 * @returns {{ fileName, filePath, size, sizeBytes, checksum }}
 */
export async function runBackupJson({ directory = BACKUP_DIR } = {}) {
  if (!_dbPool) throw new Error("Database pool belum diinisialisasi.");
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, { recursive: true });
  }

  const dateStr = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `backup_${PG_DATABASE}_${dateStr}.json.gz`;
  const filePath = path.join(directory, fileName);

  console.log(`[AutoBackup] 📦 Streaming compressed backup JSON.GZ: ${fileName}...`);

  const hashStream = crypto.createHash("sha256");
  const checksumming = new Transform({
    transform(chunk, encoding, callback) {
      hashStream.update(chunk);
      callback(null, chunk);
    },
  });
  const client = await _dbPool.connect();
  const partialPath = `${filePath}.${crypto.randomUUID()}.partial`;

  async function* backupJson(tables) {
    const meta = {
      generatedAt: new Date().toISOString(),
      database: PG_DATABASE,
      tables: tables.length,
      compression: "gzip",
    };
    yield `{"_meta":${JSON.stringify(meta)}`;
    for (const table of tables) {
      yield `,${JSON.stringify(table)}:[`;
      await client.query(`DECLARE backup_rows CURSOR FOR SELECT * FROM public."${table}"`);
      let separator = "";
      while (true) {
        const { rows } = await client.query("FETCH 100 FROM backup_rows");
        if (!rows.length) break;
        for (const row of rows) {
          yield separator + JSON.stringify(redactBackupRow(table, row));
          separator = ",";
        }
      }
      await client.query("CLOSE backup_rows");
      yield "]";
    }
    yield "}";
  }

  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows } = await client.query(
      "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public' ORDER BY tablename ASC"
    );
    const tables = rows.map((row) => row.tablename).filter(includeBackupTable);
    await pipeline(
      Readable.from(backupJson(tables)),
      zlib.createGzip({ level: 9 }),
      checksumming,
      fs.createWriteStream(partialPath, { flags: "wx", mode: 0o600 }),
    );
    await client.query("COMMIT");
    await fs.promises.rename(partialPath, filePath);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    await fs.promises.rm(partialPath, { force: true }).catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  const checksum = hashStream.digest("hex");
  const stat = fs.statSync(filePath);
  const size = formatBytes(stat.size);

  // Verifikasi restore dry-run otomatis sebelum menghapus backup lama
  let dryRun;
  try {
    dryRun = await verifyBackupArchive(filePath, checksum);
  } catch (verifyErr) {
    console.error(`[AutoBackup] ❌ Verifikasi dry-run gagal untuk ${fileName}:`, verifyErr.message);
    await fs.promises.rm(filePath, { force: true }).catch(() => {});
    throw new Error(`Backup korup saat verifikasi dry-run: ${verifyErr.message}`);
  }

  console.log(`[AutoBackup] ✅ Backup selesai & terverifikasi dry-run: ${fileName} (${size}, ${dryRun.tableCount} tabel, ${dryRun.totalRows} baris)`);
  console.log(`[AutoBackup] 🔑 SHA-256: ${checksum}`);

  // Otomatis bersihkan cadangan lama sehingga server HANYA menyimpan 3 cadangan terbaru
  pruneOldBackups(3, directory);

  return { fileName, filePath, size, sizeBytes: stat.size, checksum, dryRun };
}

/**
 * Verifikasi integritas arsip backup `.json.gz` (Restore Dry-Run):
 * 1. Hitung ulang SHA-256 dan cocokkan dengan expectedChecksum (jika diberikan).
 * 2. Dekompresi stream GZIP dan pastikan payload JSON dapat di-parse utuh.
 * 3. Validasi struktur `_meta`, array setiap tabel, serta pastikan tidak ada tabel sensitif bocor.
 *
 * @param {string} filePath
 * @param {string|null} expectedChecksum
 * @returns {Promise<{ ok: true, checksum: string, tableCount: number, totalRows: number, database: string, generatedAt: string }>}
 */
export async function verifyBackupArchive(filePath, expectedChecksum = null) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error("Berkas arsip backup tidak ditemukan.");
  }

  const hash = crypto.createHash("sha256");
  const chunks = [];
  const hashTap = new Transform({
    transform(chunk, _encoding, callback) {
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  const gunzip = zlib.createGunzip();

  await pipeline(
    fs.createReadStream(filePath),
    hashTap,
    gunzip,
    new Transform({
      transform(chunk, _encoding, callback) {
        chunks.push(chunk);
        callback();
      },
    })
  );

  const actualChecksum = hash.digest("hex");
  if (expectedChecksum && actualChecksum !== expectedChecksum) {
    throw new Error(`SHA-256 tidak cocok (ekspektasi ${expectedChecksum.slice(0, 12)}, aktual ${actualChecksum.slice(0, 12)})`);
  }

  const rawJson = Buffer.concat(chunks).toString("utf8");
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`Struktur JSON tidak valid setelah gunzip: ${err.message}`);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Root JSON backup harus berupa objek.");
  }
  if (!parsed._meta || typeof parsed._meta !== "object" || !parsed._meta.generatedAt) {
    throw new Error("Metadata _meta pada arsip backup tidak lengkap.");
  }

  const tableNames = Object.keys(parsed).filter((key) => key !== "_meta");
  let totalRows = 0;
  for (const tableName of tableNames) {
    if (!includeBackupTable(tableName)) {
      throw new Error(`Tabel sensitif terlarang terdeteksi di arsip backup: ${tableName}`);
    }
    if (!Array.isArray(parsed[tableName])) {
      throw new Error(`Data tabel ${tableName} bukan array yang valid.`);
    }
    totalRows += parsed[tableName].length;
  }

  if (typeof parsed._meta.tables === "number" && parsed._meta.tables !== tableNames.length) {
    throw new Error(`Jumlah tabel tidak konsisten (meta=${parsed._meta.tables}, aktual=${tableNames.length}).`);
  }

  return {
    ok: true,
    checksum: actualChecksum,
    tableCount: tableNames.length,
    totalRows,
    database: String(parsed._meta.database || ""),
    generatedAt: String(parsed._meta.generatedAt || ""),
  };
}

/**
 * Runs a pg_dump to backup the database (SQL format — untuk restore via psql)
 */
export async function runBackup() {
  const dateStr = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `backup_${PG_DATABASE}_${dateStr}.sql`;
  const filePath = path.join(BACKUP_DIR, fileName);

  const dumpCmd = `pg_dump -U ${PG_USER} -h ${PG_HOST} -p ${PG_PORT} -d ${PG_DATABASE} -F c -f "${filePath}"`;

  console.log(`[AutoBackup] Starting SQL backup: ${fileName}...`);

  return new Promise((resolve, reject) => {
    exec(dumpCmd, { env: { ...process.env, PGPASSWORD: PG_PASSWORD } }, (error, stdout, stderr) => {
      if (error) {
        console.error(`[AutoBackup] Error creating backup: ${error.message}`);
        return reject(error);
      }
      if (stderr) console.log(`[AutoBackup] pg_dump stderr: ${stderr}`);
      console.log(`[AutoBackup] ✅ SQL Backup created: ${filePath}`);
      pruneOldBackups(3);
      resolve(filePath);
    });
  });
}

/**
 * Otomatis menghapus file backup lama pada folder server/backups.
 * Menjamin maksimal HANYA 3 backup terbaru yang dipertahankan di server disk.
 */
export function pruneOldBackups(maxKeep = 3, directory = BACKUP_DIR) {
  try {
    if (!fs.existsSync(directory)) return;
    const entries = fs.readdirSync(directory)
      .filter((file) => {
        const lower = file.toLowerCase();
        return (lower.startsWith('backup_') || lower.startsWith('backup-')) &&
               (lower.endsWith('.json.gz') || lower.endsWith('.gz') || lower.endsWith('.json') || lower.endsWith('.sql'));
      })
      .map((file) => {
        const fp = path.join(directory, file);
        try {
          const stat = fs.statSync(fp);
          return { file, fp, mtime: stat.mtime.getTime() };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtime - a.mtime); // Terkini di depan

    if (entries.length > maxKeep) {
      const toDelete = entries.slice(maxKeep);
      for (const item of toDelete) {
        try {
          fs.unlinkSync(item.fp);
          console.log(`[AutoBackup] 🗑️  Backup lama otomatis dihapus (retensi max ${maxKeep}): ${item.file}`);
        } catch (delErr) {
          console.warn(`[AutoBackup] Gagal menghapus backup lama ${item.file}:`, delErr.message);
        }
      }
    }
  } catch (err) {
    console.warn("[AutoBackup] pruneOldBackups error:", err.message);
  }
}

/**
 * Backward-compatible helper untuk penghapusan cadangan lama
 */
export function cleanOldBackups(keepDays = 7) {
  pruneOldBackups(3);
}

/**
 * Ambil konfigurasi kredensial Telegram (Bot Token & Chat ID)
 * dari database api_keys atau fallback environment variables.
 */
export async function getTelegramCredentials(pool = _dbPool) {
  if (pool) {
    try {
      const { rows } = await pool.query(
        `SELECT service_name, api_key, extra_config FROM api_keys 
         WHERE (service_name = 'telegram_backup' OR service_name = 'telegram_bot_monitor' OR service_name LIKE 'telegram%') 
         AND is_active = true 
         ORDER BY CASE WHEN service_name = 'telegram_backup' THEN 1 WHEN service_name = 'telegram_bot_monitor' THEN 2 ELSE 3 END 
         LIMIT 1`
      );
      if (rows.length > 0 && rows[0].api_key) {
        const botToken = rows[0].api_key.trim();
        let cfg = {};
        try {
          cfg = typeof rows[0].extra_config === 'string' && rows[0].extra_config.trim().startsWith('{')
            ? JSON.parse(rows[0].extra_config)
            : (typeof rows[0].extra_config === 'object' && rows[0].extra_config !== null ? rows[0].extra_config : {});
        } catch {}
        const chatId = cfg?.chat_id ? String(cfg.chat_id).trim() : null;
        if (botToken && chatId) {
          return { botToken, chatId, serviceName: rows[0].service_name };
        }
      }
    } catch (err) {
      console.warn('[AutoBackup] Error fetching Telegram credentials from DB:', err.message);
    }
  }

  // Fallback ke environment variables jika ada
  if (process.env.TELEGRAM_BOT_TOKEN && (process.env.TELEGRAM_CHAT_ID || process.env.TELEGRAM_BACKUP_CHAT_ID)) {
    return {
      botToken: process.env.TELEGRAM_BOT_TOKEN.trim(),
      chatId: String(process.env.TELEGRAM_BACKUP_CHAT_ID || process.env.TELEGRAM_CHAT_ID).trim(),
      serviceName: 'env'
    };
  }

  return null;
}

/**
 * Baca jadwal dari database (opsional, fallback ke jam 2 pagi)
 */
async function getScheduleConfig() {
  const defaults = { hour: 2, enabled: true, keepDays: 7, sendToTelegram: false };
  if (!_dbPool) return defaults;
  try {
    const { rows } = await _dbPool.query(
      "SELECT data FROM app_data WHERE store_key = 'backup_schedule' LIMIT 1"
    );
    if (rows.length > 0) {
      const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
      return { ...defaults, ...parsed };
    }
  } catch {}
  return defaults;
}

/**
 * Jalankan backup otomatis: GZIP JSON + kirim berkas Telegram
 */
export async function runAutoBackup() {
  const config = await getScheduleConfig();
  if (!config.enabled) return;

  const audit = async (action, detail) => {
    if (!_dbPool) return;
    try {
      await _dbPool.query(
        'INSERT INTO audit_logs (user_id, user_name, user_role, action, target_type, detail) VALUES ($1,$2,$3,$4,$5,$6)',
        ['system', 'Sistem Cron', 'system', action, 'database', detail]
      );
    } catch (error) {
      console.warn('[AutoBackup] Gagal menulis audit:', error.message);
    }
  };

  let result;
  try {
    result = await runBackupJson();
    const dryInfo = result.dryRun
      ? ` | Dry-run OK (${result.dryRun.tableCount} tabel, ${result.dryRun.totalRows} baris)`
      : '';
    await audit('LOCAL_BACKUP', `Backup lokal berhasil: ${result.fileName} (${result.size})${dryInfo}.`);
  } catch (error) {
    console.error('[AutoBackup] Backup lokal gagal:', error.message);
    await audit('LOCAL_BACKUP_ERROR', `Backup lokal gagal: ${error.message}`);
    try {
      const creds = await getTelegramCredentials(_dbPool);
      if (creds?.botToken && creds?.chatId) {
        const text = `<b>[ALERT BACKUP KURMON]</b>\nBackup otomatis gagal atau arsip korup saat verifikasi dry-run.\nDetail: <code>${String(error.message || '').replace(/[<>&]/g, '')}</code>`;
        await fetch(`https://api.telegram.org/bot${creds.botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: creds.chatId, text, parse_mode: 'HTML' }),
        }).catch(() => {});
      }
    } catch { /* abaikan error notif */ }
    return;
  }

  if (config.sendToTelegram) {
    try {
      const creds = await getTelegramCredentials(_dbPool);
      if (!creds?.botToken || !creds?.chatId) throw new Error('Bot Telegram backup belum dikonfigurasi.');
      const sent = await sendTelegramBackupFile({
        filePath: result.filePath,
        fileName: result.fileName,
        size: result.size,
        checksum: result.checksum,
        botToken: creds.botToken,
        chatId: creds.chatId,
        captionTitle: 'Backup Otomatis Terjadwal Kurmon'
      });
      await audit('TELEGRAM_BACKUP', `Backup harian terkirim dalam ${sent.parts} bagian: ${result.fileName} (${result.size}).`);
      console.log(`[AutoBackup] Backup Telegram terkirim dalam ${sent.parts} bagian.`);
    } catch (error) {
      console.warn('[AutoBackup] Gagal kirim backup Telegram:', error.message);
      await audit('TELEGRAM_BACKUP_ERROR', `Backup harian gagal dikirim: ${error.message}`);
    }
  }
  return result;
}

// Jadwal backup mengikuti pengaturan admin dan hanya dijalankan satu kali per hari.
let _cronJob = null;

function startCron() {
  if (_cronJob) { _cronJob.stop(); _cronJob = null; }
  _cronJob = cron.schedule("0 * * * *", async () => {
    try {
      const config = await getScheduleConfig();
      const nowHour = Number(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta', hour: 'numeric', hourCycle: 'h23'
      }).format(new Date()));
      if (config.enabled && nowHour === config.hour) {
        console.log(`[AutoBackup] ⏰ Cron triggered jam ${nowHour}:00.`);
        await runAutoBackup();
      }
    } catch (err) {
      console.error("[AutoBackup] Cron error:", err.message);
    }
  });
  console.log("[AutoBackup] ✅ Cron scheduler aktif (cek setiap jam, retensi max 3 backup, kirim berkas ke Telegram).");
}

export function stopBackupCron() {
  if (_cronJob) {
    _cronJob.stop();
    _cronJob = null;
  }
}

if (!process.env.NODE_TEST_CONTEXT && !process.execArgv.includes("--test")) {
  startCron();
}

