export const SESSION_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export function readAuthCookie(req) {
  const value = String(req?.headers?.cookie || '').match(/(?:^|;\s*)authToken=([^;]+)/)?.[1];
  if (!value) return '';
  try { return decodeURIComponent(value).trim(); } catch { return ''; }
}

export function authCookieHeader(req, token = '', createdAt) {
  const secure = req.socket?.encrypted || req.connection?.encrypted || req.headers?.['x-forwarded-proto'] === 'https';
  const lifetime = Number.isFinite(createdAt)
    ? Math.min(SESSION_EXPIRY_MS, Math.max(0, createdAt + SESSION_EXPIRY_MS - Date.now()))
    : SESSION_EXPIRY_MS;
  const maxAge = token ? Math.floor(lifetime / 1000) : 0;
  return `authToken=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function isCrossOriginCookieWrite(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return false;
  if (String(req.headers?.authorization || '').startsWith('Bearer ') || !readAuthCookie(req)) return false;
  const fetchSite = req.headers?.['sec-fetch-site'];
  if (fetchSite) return fetchSite !== 'same-origin' && fetchSite !== 'none';
  if (!req.headers?.origin) return false;
  try { return new URL(req.headers.origin).host !== req.headers.host; } catch { return true; }
}
