import { isIP } from "node:net";

const splitOriginList = (value) =>
  String(value || "")
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);

const isPrivateIpv4 = (hostname) => {
  const octets = hostname.split(".").map((part) => Number(part));
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }

  const [first, second] = octets;
  return (
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
};

const isPrivateIpv6 = (hostname) => {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:")
  );
};

const isLocalHostname = (hostname) => hostname === "localhost" || hostname.endsWith(".localhost");

export const buildAllowedOrigins = ({ env = process.env, frontendPort = 6677 } = {}) => {
  const isProd = String(env?.NODE_ENV || "").trim().toLowerCase() === "production";
  const devDefaults = isProd
    ? []
    : [
        `http://localhost:${frontendPort}`,
        `http://127.0.0.1:${frontendPort}`,
        `http://[::1]:${frontendPort}`,
      ];
  const allowedOrigins = new Set([
    ...devDefaults,
    ...splitOriginList(env.AUTH_ALLOWED_ORIGINS),
    ...splitOriginList(env.AUTH_ALLOWED_ORIGIN),
  ]);

  return allowedOrigins;
};

export const isAllowedOrigin = (origin, allowedOrigins = buildAllowedOrigins(), { env = process.env } = {}) => {
  if (!origin) return false;

  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }

  if (!["http:", "https:"].includes(url.protocol)) return false;
  if (allowedOrigins.has("*")) return true;
  if (allowedOrigins.has(origin)) return true;

  // In production, cross-origin access must be explicitly configured in AUTH_ALLOWED_ORIGINS.
  // Same-origin browser requests do not need CORS headers.
  if (String(env?.NODE_ENV || "").trim().toLowerCase() === "production") {
    return false;
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const ipVersion = isIP(hostname);

  // Public IP origins must be explicitly configured.
  if (
    isLocalHostname(hostname) ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    (ipVersion === 4 && isPrivateIpv4(hostname)) ||
    (ipVersion === 6 && isPrivateIpv6(hostname)) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.test') ||
    hostname.endsWith('.lan')
  ) {
    return true;
  }

  return false;
};

export const resolveCorsOrigin = (origin, allowedOrigins = buildAllowedOrigins(), options = undefined) =>
  isAllowedOrigin(origin, allowedOrigins, options) ? origin : "";
