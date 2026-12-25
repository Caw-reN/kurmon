import assert from 'node:assert/strict';
import test from 'node:test';
import { includeBackupTable, redactBackupRow } from '../server/utils/backupRedaction.mjs';

test('backup excludes operational credentials and restores the shape of serialized school data', () => {
  for (const table of ['api_keys', 'app_sessions', 'push_subscriptions', 'user_two_factor_auth']) {
    assert.equal(includeBackupTable(table), false);
  }
  assert.equal(includeBackupTable('app_data'), true);
  const row = redactBackupRow('app_data', {
    store_key: 'school_data',
    data: JSON.stringify({
      schoolProfile: { name: 'Sekolah QA' },
      teachers: [{ id: 1, name: 'Guru QA', hashedPassword: 'fixture' }],
      passwordResetRequests: [{ id: 'request' }],
      integration: { botToken: 'fixture', enabled: true },
    }),
  });
  assert.deepEqual(JSON.parse(row.data), {
    schoolProfile: { name: 'Sekolah QA' },
    teachers: [{ id: 1, name: 'Guru QA' }],
    integration: { enabled: true },
  });
  assert.throws(() => redactBackupRow('app_data', { data: '{' }), /Invalid backup JSON/);
});
