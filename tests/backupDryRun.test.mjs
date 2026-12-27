import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { verifyBackupArchive } from '../server/auto-backup.mjs';

function makeTempGz(payloadObj, { corruptBytes = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kurmon-backup-dryrun-'));
  const filePath = path.join(dir, 'backup_test.json.gz');
  const gz = corruptBytes
    ? Buffer.from('not-a-valid-gzip-stream', 'utf8')
    : zlib.gzipSync(Buffer.from(JSON.stringify(payloadObj), 'utf8'));
  fs.writeFileSync(filePath, gz);
  const checksum = crypto.createHash('sha256').update(gz).digest('hex');
  return { dir, filePath, checksum };
}

test('verifyBackupArchive passes valid gzipped JSON backup with matching checksum and counts', async () => {
  const payload = {
    _meta: {
      generatedAt: '2026-12-27T01:00:00.000Z',
      database: 'school_system_db',
      tables: 2,
      compression: 'gzip',
    },
    app_data: [{ store_key: 'appSettings', data: '{}' }],
    mst_students: [{ id: '1', payload: { nis: '1001' } }, { id: '2', payload: { nis: '1002' } }],
  };
  const { dir, filePath, checksum } = makeTempGz(payload);
  try {
    const res = await verifyBackupArchive(filePath, checksum);
    assert.equal(res.ok, true);
    assert.equal(res.checksum, checksum);
    assert.equal(res.tableCount, 2);
    assert.equal(res.totalRows, 3);
    assert.equal(res.database, 'school_system_db');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('verifyBackupArchive rejects checksum mismatch and corrupt gzip archives', async () => {
  const payload = {
    _meta: { generatedAt: '2026-12-27T01:00:00.000Z', database: 'db', tables: 1 },
    app_data: [],
  };
  const valid = makeTempGz(payload);
  const corrupt = makeTempGz(payload, { corruptBytes: true });
  try {
    await assert.rejects(
      () => verifyBackupArchive(valid.filePath, '0'.repeat(64)),
      /SHA-256 tidak cocok/
    );
    await assert.rejects(
      () => verifyBackupArchive(corrupt.filePath, corrupt.checksum)
    );
  } finally {
    fs.rmSync(valid.dir, { recursive: true, force: true });
    fs.rmSync(corrupt.dir, { recursive: true, force: true });
  }
});

test('verifyBackupArchive rejects backup archives containing forbidden sensitive tables', async () => {
  const payload = {
    _meta: { generatedAt: '2026-12-27T01:00:00.000Z', database: 'db', tables: 1 },
    api_keys: [{ service_name: 'telegram', api_key: 'secret' }],
  };
  const { dir, filePath, checksum } = makeTempGz(payload);
  try {
    await assert.rejects(
      () => verifyBackupArchive(filePath, checksum),
      /Tabel sensitif terlarang/
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
