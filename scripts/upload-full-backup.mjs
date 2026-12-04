import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import { getSharedDriveBackupTarget, uploadBackupToSharedDrive } from '../server/utils/gdriveBackup.mjs';

const backupDir = path.resolve('/app/server/full-backups');
const filePath = path.resolve(process.argv[2] || '');
const fileName = path.basename(filePath);
if (path.dirname(filePath) !== backupDir || !/^kurmon-full-\d{8}T\d{6}Z-[0-9a-f]{7}\.tar\.gpg$/.test(fileName)) {
  throw new Error('Nama atau lokasi arsip backup lengkap tidak valid.');
}

const pool = new pg.Pool({
  host: process.env.PG_HOST,
  port: Number(process.env.PG_PORT || 5432),
  user: process.env.PG_USER,
  password: process.env.PG_PASSWORD,
  database: process.env.PG_DATABASE
});

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function listMatchingFiles(target) {
  const response = await target.drive.files.list({
    q: `'${target.folderId}' in parents and trashed = false`,
    fields: 'nextPageToken,files(id,name,size,md5Checksum,driveId,parents)',
    orderBy: 'createdTime desc',
    pageSize: 100,
    corpora: 'drive',
    driveId: target.driveId,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  });
  return response.data.files || [];
}

try {
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size < 1) throw new Error('Arsip backup kosong atau bukan file.');
  const hash = crypto.createHash('sha256');
  const md5 = crypto.createHash('md5');
  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk);
    md5.update(chunk);
  }
  const checksum = hash.digest('hex');
  const md5Checksum = md5.digest('hex');

  const { rows } = await pool.query(
    "SELECT api_key, extra_config FROM api_keys WHERE service_name = 'google_drive' AND is_active = true LIMIT 1"
  );
  const config = rows[0];
  if (!config?.api_key || config.extra_config?.backup_enabled === false) {
    throw new Error('Backup Google Drive belum aktif.');
  }
  const target = await getSharedDriveBackupTarget(JSON.parse(config.api_key), config.extra_config?.folder_id);
  let remote = (await listMatchingFiles(target)).find(file =>
    file.name === fileName && Number(file.size) === stat.size && file.md5Checksum === md5Checksum
  );
  if (!remote) {
    const created = await uploadBackupToSharedDrive({
      ...target,
      filePath,
      fileName,
      mimeType: 'application/octet-stream',
      description: `Kurmon full recovery archive; SHA-256 ${checksum}`,
      uploadType: 'resumable'
    });
    for (let attempt = 0; attempt < 15; attempt++) {
      remote = (await listMatchingFiles(target)).find(file =>
        file.id === created.id && Number(file.size) === stat.size && file.md5Checksum === md5Checksum
      );
      if (remote) break;
      await wait(3000);
    }
  }
  if (!remote || remote.driveId !== target.driveId || !remote.parents?.includes(target.folderId)) {
    throw new Error('Ukuran, checksum, atau lokasi arsip di Shared Drive belum terverifikasi.');
  }
  await pool.query(
    'INSERT INTO audit_logs (user_id,user_name,user_role,action,target_type,detail) VALUES ($1,$2,$3,$4,$5,$6)',
    ['system', 'Sistem', 'system', 'FULL_BACKUP', 'database', `Backup lengkap terverifikasi: ${fileName} (${stat.size} byte, SHA-256 ${checksum}).`]
  );
  console.log(JSON.stringify({ ok: true, fileName, sizeBytes: stat.size, sha256: checksum }));
} catch (error) {
  try {
    await pool.query(
      'INSERT INTO audit_logs (user_id,user_name,user_role,action,target_type,detail) VALUES ($1,$2,$3,$4,$5,$6)',
      ['system', 'Sistem', 'system', 'FULL_BACKUP_ERROR', 'database', `Backup lengkap gagal: ${error.message.slice(0, 300)}`]
    );
  } catch {}
  console.error('Backup lengkap gagal:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
