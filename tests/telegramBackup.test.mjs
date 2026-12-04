import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sendTelegramBackupFile } from '../server/utils/telegramBackup.mjs';

test('backup Telegram besar dibagi berurutan dan setiap bagian berada di bawah batas', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'kurmon-telegram-backup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = join(dir, 'backup.json.gz');
  await writeFile(filePath, 'abcdefghijklmnopqrst');
  const names = [];
  const result = await sendTelegramBackupFile({
    filePath, fileName: 'backup.json.gz', size: '20 B', checksum: 'abc123',
    botToken: 'test-token', chatId: '123', maxPartBytes: 8,
    fetchImpl: async (_url, options) => {
      const body = options.body.toString('utf8');
      const name = body.match(/filename="([^"]+)"/)?.[1];
      names.push(name);
      assert.ok(options.body.length < 2000);
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
  });
  assert.deepEqual(names, ['backup.json.gz.part001', 'backup.json.gz.part002', 'backup.json.gz.part003']);
  assert.equal(result.parts, 3);
});

test('backup Telegram berhenti saat satu bagian gagal', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'kurmon-telegram-backup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = join(dir, 'backup.json.gz');
  await writeFile(filePath, 'abcdefghijklmnopqrst');
  let sent = 0;
  await assert.rejects(sendTelegramBackupFile({
    filePath, fileName: 'backup.json.gz', size: '20 B', checksum: 'abc123',
    botToken: 'test-token', chatId: '123', maxPartBytes: 8,
    fetchImpl: async () => {
      sent++;
      return { ok: sent < 2, status: sent < 2 ? 200 : 413, json: async () => ({ ok: sent < 2, description: 'Request Entity Too Large' }) };
    }
  }), /bagian 2\/3/);
  assert.equal(sent, 2);
});
