import test from 'node:test';
import assert from 'node:assert/strict';
import { getPublicHeroAsset, publicHeroUrl } from '../server/utils/publicHeroAsset.mjs';
import { handleDataRoutes } from '../server/routes/data.mjs';

test('public hero data URL becomes a versioned cacheable asset without changing bytes', () => {
  const image = `data:image/png;base64,${Buffer.from('image bytes').toString('base64')}`;
  const url = publicHeroUrl(image);
  const asset = getPublicHeroAsset(image);
  assert.match(url, /^\/api\/data\/public-hero\?v=[a-f0-9]{16}$/);
  assert.equal(url.split('=')[1], asset.version);
  assert.equal(asset.contentType, 'image/png');
  assert.equal(asset.bytes.toString(), 'image bytes');
});

test('external and unsupported hero URLs remain unchanged', () => {
  assert.equal(publicHeroUrl('/hero.jpg'), '/hero.jpg');
  assert.equal(publicHeroUrl('https://example.com/hero.jpg'), 'https://example.com/hero.jpg');
  assert.equal(publicHeroUrl('data:text/html;base64,YQ=='), 'data:text/html;base64,YQ==');
  assert.equal(getPublicHeroAsset('data:text/html;base64,YQ=='), null);
});

test('SVG hero used in production is served as a sandboxed image', async () => {
  const image = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')}`;
  const asset = getPublicHeroAsset(image);
  assert.equal(asset.contentType, 'image/svg+xml');
  assert.match(publicHeroUrl(image), /^\/api\/data\/public-hero\?v=/);
  let headers;
  await handleDataRoutes(
    { method: 'GET' },
    { writeHead: (_status, value) => { headers = value; }, end: () => {} },
    new URL(`http://localhost${publicHeroUrl(image)}`),
    { readMainPayload: async () => ({ appSettings: { heroImage: image } }), sendDatabaseError: (_req, _res, error) => { throw error; } },
  );
  assert.match(headers['Content-Security-Policy'], /sandbox/);
});

test('public data excludes embedded hero bytes while the asset endpoint serves them', async () => {
  const imageBytes = Buffer.from('image bytes');
  const image = `data:image/png;base64,${imageBytes.toString('base64')}`;
  const original = { appSettings: { heroImage: image, schoolName: 'Sekolah' } };
  let jsonResponse;
  const ctx = {
    readMainPayload: async () => original,
    dbPool: { query: async () => ({ rows: [] }) },
    toPublicPayload: (payload) => ({ ...payload }),
    send: (_req, _res, _status, body) => { jsonResponse = body; },
    sendDatabaseError: (_req, _res, error) => { throw error; },
  };
  await handleDataRoutes({ method: 'GET' }, {}, new URL('http://localhost/api/data/public'), ctx);
  const heroUrl = jsonResponse.payload.appSettings.heroImage;
  assert.equal(heroUrl, publicHeroUrl(image));
  assert.equal(original.appSettings.heroImage, image);

  let headers;
  let responseBytes;
  const res = {
    writeHead: (status, value) => { headers = { status, ...value }; },
    end: (bytes) => { responseBytes = bytes; },
  };
  await handleDataRoutes({ method: 'GET' }, res, new URL(`http://localhost${heroUrl}`), ctx);
  assert.equal(headers.status, 200);
  assert.equal(headers['Content-Type'], 'image/png');
  assert.deepEqual(responseBytes, imageBytes);

  await handleDataRoutes({ method: 'GET' }, res, new URL('http://localhost/api/data/public-hero?v=old'), ctx);
  assert.equal(headers.status, 302);
  assert.equal(headers.Location, heroUrl);
});
