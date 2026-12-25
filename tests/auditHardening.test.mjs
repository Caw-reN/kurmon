import test from 'node:test';
import assert from 'node:assert/strict';
import { handleTelegramBotRoutes } from '../server/telegram-bot.mjs';
import { preserveMasterAccountAccess } from '../server/utils/masterAccountAccess.mjs';
import { expandPermitDateRange } from '../server/utils/guruPermitRange.mjs';

test('Telegram rejects an unauthenticated webhook before processing its body', async () => {
  const responses = [];
  await handleTelegramBotRoutes({ method: 'POST', headers: {} }, {},
    new URL('http://localhost/api/telegram-bot/webhook'), {
      send: (_req, _res, status) => responses.push(status),
      readJsonBody: () => assert.fail('Webhook body must not be processed'),
    });
  assert.deepEqual(responses, [403]);
});

test('master-data edits preserve server-owned credentials and authority', () => {
  const incoming = { name: 'Nama Baru', role: 'admin', password: 'replacement', isAdmin: true };
  assert.deepEqual(preserveMasterAccountAccess(incoming, { role: 'guru', password: 'existing' }), {
    name: 'Nama Baru', role: 'guru', password: 'existing',
  });
  assert.deepEqual(preserveMasterAccountAccess({ name: 'Baru', role: 'superadmin', password: 'replacement' }), { name: 'Baru' });
});

test('permit date expansion rejects spans longer than one leap year', () => {
  assert.equal(expandPermitDateRange('2024-01-01', '2024-12-31').length, 366);
  assert.throws(() => expandPermitDateRange('2024-01-01', '2025-01-01'), /366/);
});
