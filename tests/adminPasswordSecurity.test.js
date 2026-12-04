import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAuthRoutes } from '../server/routes/auth.mjs';

const requestChange = async (body, overrides = {}) => {
  let reply;
  const handled = await handleAuthRoutes(
    { method: 'POST', headers: {} },
    {},
    new URL('http://localhost/api/auth/change-password'),
    {
      requireAuthenticated: () => ({ role: 'admin', username: 'admin' }),
      readJsonBody: async () => body,
      send: (_req, _res, status, data) => { reply = { status, ...data }; },
      dbPool: { query: async () => { throw new Error('Database update must not run'); } },
      readMainPayload: async () => ({ adminUser: { password: 'stored-hash' } }),
      verifyPassword: async () => false,
      ...overrides
    }
  );
  assert.equal(handled, true);
  return reply;
};

test('admin password change requires the current password', async () => {
  const reply = await requestChange({ newPassword: 'a long and unique passphrase' });
  assert.equal(reply.ok, false);
  assert.match(reply.message, /saat ini/);
});

test('admin password change rejects new passwords shorter than 15 characters', async () => {
  const reply = await requestChange({ oldPassword: 'current', newPassword: 'short password' });
  assert.equal(reply.ok, false);
  assert.match(reply.message, /15 karakter/);
});

test('admin password change rejects an incorrect current password before update', async () => {
  const reply = await requestChange({ oldPassword: 'incorrect', newPassword: 'a long and unique passphrase' });
  assert.equal(reply.ok, false);
  assert.match(reply.message, /lama salah/);
});

test('admin password change stops when the stored admin password is missing', async () => {
  const reply = await requestChange(
    { oldPassword: 'current', newPassword: 'a long and unique passphrase' },
    { readMainPayload: async () => ({ adminUser: {} }) }
  );
  assert.equal(reply.status, 409);
  assert.match(reply.message, /Sandi admin tidak ditemukan/);
});

test('admin current-password verification is limited after repeated failures', async () => {
  const options = { getBearerToken: () => 'test-password-throttle-token' };
  for (let attempt = 0; attempt < 5; attempt++) {
    const reply = await requestChange({ oldPassword: 'incorrect', newPassword: 'a long and unique passphrase' }, options);
    assert.match(reply.message, /lama salah/);
  }
  const blocked = await requestChange({ oldPassword: 'incorrect', newPassword: 'a long and unique passphrase' }, options);
  assert.equal(blocked.status, 429);
});

test('account sync cannot overwrite the admin password or its status', async () => {
  let saved;
  const handled = await handleAuthRoutes(
    { method: 'POST', headers: {} },
    {},
    new URL('http://localhost/api/auth/sync'),
    {
      requireAuthenticated: () => ({ role: 'admin', username: 'admin' }),
      normalizeServerRole: role => role,
      readJsonBody: async () => ({ adminUser: { name: 'Updated', password: 'attacker-value', hasChangedPassword: false, passwordChangedAt: null } }),
      readMainPayload: async () => ({ adminUser: { name: 'Original', password: 'stored-hash', hasChangedPassword: true, passwordChangedAt: '2026-01-01T00:00:00Z' } }),
      dbPool: { query: async (_sql, values) => { saved = JSON.parse(values[0]); } },
      send: (_req, _res, _status, data) => { assert.equal(data.ok, true); }
    }
  );
  assert.equal(handled, true);
  assert.equal(saved.adminUser.name, 'Updated');
  assert.equal(saved.adminUser.password, 'stored-hash');
  assert.equal(saved.adminUser.hasChangedPassword, true);
  assert.equal(saved.adminUser.passwordChangedAt, '2026-01-01T00:00:00Z');
});

test('admin password cannot be reset to a default value through the user reset endpoint', async () => {
  let reply;
  const handled = await handleAuthRoutes(
    { method: 'POST', headers: {} },
    {},
    new URL('http://localhost/api/auth/reset-user-password'),
    {
      requireAuthenticated: () => ({ role: 'admin', username: 'admin' }),
      readJsonBody: async () => ({ userId: 'admin', category: 'admin', resetToDefault: true }),
      dbPool: { query: async () => { throw new Error('Database update must not run'); } },
      send: (_req, _res, status, data) => { reply = { status, ...data }; }
    }
  );
  assert.equal(handled, true);
  assert.equal(reply.status, 403);
  assert.match(reply.error, /Keamanan Akun/);
});
