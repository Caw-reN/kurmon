import assert from 'node:assert/strict';
import test from 'node:test';
import { authCookieHeader, isCrossOriginCookieWrite, readAuthCookie } from '../server/utils/authSessionCookie.mjs';
import { handleAuthRoutes } from '../server/routes/auth.mjs';

test('session cookies use the store lifetime and preserve Secure on logout behind HTTPS', () => {
  const req = { headers: { 'x-forwarded-proto': 'https' } };
  assert.match(authCookieHeader(req, 'test'), /Max-Age=604800; HttpOnly; SameSite=Strict; Secure$/);
  assert.match(authCookieHeader(req), /^authToken=; Path=\/; Max-Age=0; HttpOnly; SameSite=Strict; Secure$/);
  assert.equal(readAuthCookie({ headers: { cookie: 'authToken=%ZZ' } }), '');
});

test('cookie-authenticated writes are restricted to same-origin browser requests', () => {
  const req = { method: 'POST', headers: { cookie: 'authToken=test', host: 'school.example' } };
  assert.equal(isCrossOriginCookieWrite({ ...req, headers: { ...req.headers, 'sec-fetch-site': 'same-origin' } }), false);
  assert.equal(isCrossOriginCookieWrite({ ...req, headers: { ...req.headers, 'sec-fetch-site': 'same-site' } }), true);
  assert.equal(isCrossOriginCookieWrite({ ...req, headers: { ...req.headers, origin: 'https://school.example' } }), false);
  assert.equal(isCrossOriginCookieWrite({ ...req, headers: { ...req.headers, origin: 'https://other.example' } }), true);
  assert.equal(isCrossOriginCookieWrite({ ...req, headers: { ...req.headers, authorization: 'Bearer test' } }), false);
});

test('session restoration rotates the legacy credential and returns only profile metadata', async () => {
  const req = { method: 'GET', headers: { cookie: 'authToken=legacy-credential' } };
  const legacy = { role: 'admin', name: 'Admin QA', secret: 'internal-only' };
  const sessions = new Map([['legacy-credential', legacy]]);
  const deleted = [];
  const headers = new Map();
  let reply;
  await handleAuthRoutes(req, { setHeader: (key, value) => headers.set(key, value) },
    new URL('http://localhost/api/auth/session'), {
      getSession: () => legacy,
      getBearerToken: () => 'legacy-credential',
      sessions,
      deleteSessionFromDb: async token => deleted.push(token),
      createSession: async (role, identity) => {
        sessions.set('replacement-credential', { ...identity, role, sessionId: 'browser-session-id', cookieOnly: true });
        return 'replacement-credential';
      },
      send: (_req, _res, status, body) => { reply = { status, body }; },
    });
  assert.equal(sessions.has('legacy-credential'), false);
  assert.deepEqual(deleted, ['legacy-credential']);
  assert.match(headers.get('Set-Cookie'), /^authToken=replacement-credential;/);
  assert.deepEqual(reply, { status: 200, body: { ok: true, user: {
    sessionId: 'browser-session-id', role: 'admin', name: 'Admin QA',
  } } });
});
