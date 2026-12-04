import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertSharedDriveFolder, uploadBackupToSharedDrive } from '../server/utils/gdriveBackup.mjs';

test('service account backup ditolak untuk folder My Drive tanpa kuota', () => {
  assert.throws(() => assertSharedDriveFolder({ mimeType: 'application/vnd.google-apps.folder', capabilities: { canAddChildren: true } }), /Shared Drive/);
});

test('service account backup memerlukan akses tulis di Shared Drive', () => {
  assert.throws(() => assertSharedDriveFolder({ mimeType: 'application/vnd.google-apps.folder', driveId: 'drive-1', capabilities: { canAddChildren: false } }), /izin/);
  assert.doesNotThrow(() => assertSharedDriveFolder({ mimeType: 'application/vnd.google-apps.folder', driveId: 'drive-1', capabilities: { canAddChildren: true } }));
});

test('arsip pemulihan diunggah sebagai stream terenkripsi dengan metadata yang benar', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'kurmon-full-backup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = join(dir, 'backup.tar.gpg');
  await writeFile(filePath, 'encrypted-test-content');
  let request;
  const drive = { files: { create: async (params) => {
    request = params;
    const chunks = [];
    for await (const chunk of params.media.body) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString(), 'encrypted-test-content');
    return { data: { id: 'remote-1' } };
  } } };
  const result = await uploadBackupToSharedDrive({
    drive, folderId: 'shared-folder', filePath, fileName: 'backup.tar.gpg',
    mimeType: 'application/octet-stream', description: 'SHA-256 test', uploadType: 'resumable'
  });
  assert.equal(result.id, 'remote-1');
  assert.equal(request.requestBody.parents[0], 'shared-folder');
  assert.equal(request.media.mimeType, 'application/octet-stream');
  assert.equal(request.uploadType, 'resumable');
  assert.equal(request.supportsAllDrives, true);
});
