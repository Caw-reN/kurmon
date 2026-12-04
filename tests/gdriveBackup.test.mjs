import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertSharedDriveFolder } from '../server/utils/gdriveBackup.mjs';

test('service account backup ditolak untuk folder My Drive tanpa kuota', () => {
  assert.throws(() => assertSharedDriveFolder({ mimeType: 'application/vnd.google-apps.folder', capabilities: { canAddChildren: true } }), /Shared Drive/);
});

test('service account backup memerlukan akses tulis di Shared Drive', () => {
  assert.throws(() => assertSharedDriveFolder({ mimeType: 'application/vnd.google-apps.folder', driveId: 'drive-1', capabilities: { canAddChildren: false } }), /izin/);
  assert.doesNotThrow(() => assertSharedDriveFolder({ mimeType: 'application/vnd.google-apps.folder', driveId: 'drive-1', capabilities: { canAddChildren: true } }));
});
