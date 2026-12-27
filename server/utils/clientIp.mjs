/**
 * server/utils/clientIp.mjs
 *
 * Ekstraksi IP klien tunggal & anti-spoofing untuk rate limiter, auto-ban, dan audit log.
 * - Jika TRUST_PROXY !== 'true', selalu gunakan IP socket TCP langsung (tidak bisa di-spoof).
 * - Jika TRUST_PROXY === 'true' dan koneksi masuk dari proxy lokal/privat (Nginx Docker / localhost),
 *   utamakan X-Real-IP yang ditetapkan proxy, atau hop paling kanan pada X-Forwarded-For.
 */

export function normalizeIp(raw) {
  const ip = String(raw || '').trim();
  if (!ip) return '';
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  return ip;
}

export function isPrivateOrLoopbackIp(raw) {
  const ip = normalizeIp(raw);
  if (!ip) return false;
  if (ip === '::1' || ip === 'localhost' || ip.startsWith('127.')) return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  if (ip.startsWith('172.')) {
    const second = Number.parseInt(ip.split('.')[1] || '', 10);
    if (second >= 16 && second <= 31) return true;
  }
  const lower = ip.toLowerCase();
  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true;
  return false;
}

export function getClientIp(req) {
  const socketIp = normalizeIp(req?.socket?.remoteAddress || req?.connection?.remoteAddress || '') || 'unknown';
  if (process.env.TRUST_PROXY !== 'true') {
    return socketIp;
  }
  if (!isPrivateOrLoopbackIp(socketIp)) {
    return socketIp;
  }
  const realIp = normalizeIp(req?.headers?.['x-real-ip']);
  if (realIp && realIp !== 'unknown') {
    return realIp;
  }
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (forwarded) {
    const parts = String(forwarded)
      .split(',')
      .map((item) => normalizeIp(item))
      .filter((item) => item && item !== 'unknown');
    if (parts.length > 0) {
      const trustedHops = Math.max(1, Number.parseInt(process.env.TRUST_PROXY_HOPS || '1', 10) || 1);
      return parts[Math.max(0, parts.length - trustedHops)];
    }
  }
  return socketIp;
}
