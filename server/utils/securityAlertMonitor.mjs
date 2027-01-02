import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isPrivateOrLoopbackIp } from './clientIp.mjs';

const SQLI_PATTERNS = [
  { name: 'UNION_SELECT', re: /\bunion\s+(?:all\s+)?select\b/i },
  { name: 'TAUTOLOGY_QUOTE', re: /(?:'|"|%27|%22)\s*(?:or|and)\s+(?:['"]?\d+['"]?\s*=\s*['"]?\d+['"]?|true\b)/i },
  { name: 'TAUTOLOGY_NUMERIC', re: /\b(?:or|and)\s+1\s*=\s*1(?:\s*(?:--|#|\/\*)|$)/i },
  { name: 'STACKED_DDL_DML', re: /;\s*(?:drop\s+(?:table|database|schema)|truncate\s+table|alter\s+table|delete\s+from|insert\s+into\s+[a-z_]|exec(?:ute)?\s*\(|create\s+(?:user|role|table))\b/i },
  { name: 'TIME_BLIND_SQLI', re: /\b(?:pg_sleep|sleep|benchmark)\s*\(\s*\d+|\bwaitfor\s+delay\b/i },
  { name: 'SCHEMA_EXTRACT', re: /\b(?:information_schema\.(?:tables|columns|schemata)|pg_catalog\.pg_|load_file\s*\(|into\s+(?:outfile|dumpfile))\b/i },
  { name: 'COMMENT_INJECTION', re: /'\s*;\s*--|\bcast\s*\([^)]*\bas\s+int\b.*--/i },
];

const XSS_PATTERNS = [
  { name: 'XSS_SCRIPT_TAG', re: /<\s*\/?\s*script\b/i },
  { name: 'XSS_EVENT_HANDLER', re: /<\s*[a-z][a-z0-9-]*\b[^>]*\bon(?:error|load|click|mouseover|focus|blur|input|submit|toggle|animationstart|pointerover)\s*=/i },
  { name: 'XSS_EMBED_TAG', re: /<\s*(?:iframe|object|embed|applet|base|meta)\b[^>]*>/i },
  { name: 'XSS_SVG_TAG', re: /<\s*svg\b[^>]*(?:onload|onerror|<script|href\s*=\s*['"]?\s*javascript:)/i },
  { name: 'XSS_JS_PROTOCOL', re: /\b(?:javascript|vbscript)\s*:/i },
];

const CMD_OR_TEMPLATE_PATTERNS = [
  { name: 'JNDI_INJECTION', re: /\$\{\s*(?:jndi|ldap|rmi|dns)\s*:/i },
  { name: 'CMD_INJECTION', re: /(?:;\s*|\|\s*|&&\s*|\$\(\s*|`)(\/bin\/(?:ba)?sh|cat\s+\/etc\/|whoami\b|curl\s+https?:|wget\s+https?:|nc\s+-e|powershell\b|cmd\.exe\b)/i },
  { name: 'SSTI_PROBE', re: /\{\{\s*\d+\s*[*+]\s*\d+\s*\}\}|\$\{\s*\d+\s*[*+]\s*\d+\s*\}/ },
];

const SCANNER_UA_RE = /\b(?:sqlmap|nikto|nuclei|acunetix|nessus|masscan|zgrab|gobuster|dirbuster|ffuf|wpscan|hydra|havij|openvas|netsparker|burpcollaborator)\b/i;

const PROBE_PATH_PATTERNS = [
  { name: 'PATH_TRAVERSAL', re: /(?:^|[/\\])\.\.(?:[/\\]|$)/ },
  { name: 'ENV_OR_GIT_PROBE', re: /(?:^|\/)\.(?:env(?:\.[a-z0-9_-]+)?|git(?:\/|$)|htaccess|htpasswd|aws|ssh|ds_store)(?:\/|$)/i },
  { name: 'CMS_OR_ADMIN_SCANNER', re: /(?:^|\/)(?:wp-admin|wp-login\.php|wp-content|wp-includes|xmlrpc(?:\.php)?|phpmyadmin|pma|adminer|cgi-bin|phpinfo(?:\.php)?|shell\.php|c99\.php|r57\.php|actuator|vendor\/phpunit|telescope|server-status|solr|eval-stdin\.php|config\.json|backup\.zip|database\.sql|dump\.sql)(?:\/|$|\?)/i },
  { name: 'SYSTEM_FILE_PROBE', re: /(?:\/etc\/passwd|\/etc\/shadow|\/proc\/self|win\.ini|boot\.ini)/i },
  { name: 'SERVER_SCRIPT_EXT', re: /\.(?:php\d?|phtml|phar|asp|aspx|jsp|jspx|cgi)(?:$|\?|\/)/i },
];

const DANGEROUS_FILENAME_EXT_RE = /\.(?:php\d?|phtml|phar|jsp|jspx|asp|aspx|exe|dll|com|msi|bat|cmd|ps1|vbs|sh|bash|zsh|cgi|pl|py|rb|htaccess|shtml|js|mjs|cjs|html?|hta)(?:\.|$)/i;
const DANGEROUS_DATA_MIME_RE = /^data:(?:application\/x-httpd-php|application\/x-sh|application\/x-msdownload|application\/javascript|text\/javascript|text\/html|application\/xhtml\+xml)/i;
const WEBSHELL_CONTENT_RE = /(?:<\?php|<\?=\s|\beval\s*\(\s*(?:base64_decode|gzinflate|str_rot13)|(?:shell_exec|passthru|proc_open|popen)\s*\(|\bsystem\s*\(\s*\$_(?:GET|POST|REQUEST|COOKIE)|^#!\/(?:usr\/)?bin\/(?:ba)?sh)/i;
const SVG_SCRIPT_RE = /(?:<script[\s>]|on(?:load|error|mouseover|click|focus)\s*=|javascript\s*:)/i;

const FILENAME_KEYS = new Set(['filename', 'file_name', 'namafile', 'originalname', 'original_name']);
const UPLOAD_PAYLOAD_KEYS = new Set(['filedata', 'file_data', 'photo', 'foto', 'attachment', 'bukti', 'proof', 'dataurl', 'data_url', 'file', 'document', 'image']);
const HTML_EXEMPT_KEYS = new Set(['html', 'templatehtml', 'contenthtml', 'bodyhtml', 'kop_html', 'isi_surat', 'template_content']);

const HIGH_PRIVILEGE_STUDENT_TARGETS = [
  '/api/data/load',
  '/api/data/save',
  '/api/data/students',
  '/api/auth/sync',
  '/api/siswa-keluar',
  '/api/hikvision/guru-permits',
  '/api/kesiswaan/catatan-walikelas',
  '/api/students/photo',
  '/api/students/photos/bulk',
  '/api/api-keys',
  '/api/backup',
  '/api/telegram-bot',
];

const FIM_SUSPICIOUS_EXT_RE = /\.(?:php\d?|phtml|phar|sh|bash|exe|dll|bat|cmd|ps1|py|pl|rb|jsp|asp|aspx|cgi|js|mjs|cjs|html?)$/i;
const FIM_WEBSHELL_HINT_RE = /(?:<\?php|eval\s*\(\s*base64_decode|child_process|execSync\s*\(|shell_exec\s*\()/i;
const FIM_SKIP_DIRS = new Set(['node_modules', '.git', 'backups', 'tmp', 'temp', 'logs', '.cache']);

function safeDecodeUrl(input) {
  let current = String(input || '');
  for (let i = 0; i < 2; i++) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

export function detectSqlInjection(value) {
  if (typeof value !== 'string') return null;
  if (value.length < 5) return null;
  if (value.startsWith('data:image/') || value.startsWith('data:application/pdf') || value.startsWith('data:application/vnd')) {
    return null;
  }
  const sample = value.length > 4000 ? value.slice(0, 4000) : value;
  for (const { name, re } of SQLI_PATTERNS) {
    if (re.test(sample)) {
      return {
        category: 'sqlInjection',
        rule: name,
        snippet: sample.replace(/\s+/g, ' ').slice(0, 140),
      };
    }
  }
  return null;
}

export function detectXssPayload(value) {
  if (typeof value !== 'string') return null;
  if (value.length < 5) return null;
  if (value.startsWith('data:image/') || value.startsWith('data:application/pdf') || value.startsWith('data:application/vnd')) {
    return null;
  }
  const sample = value.length > 4000 ? value.slice(0, 4000) : value;
  for (const { name, re } of XSS_PATTERNS) {
    if (re.test(sample)) {
      return {
        category: 'xssInjection',
        rule: name,
        snippet: sample.replace(/\s+/g, ' ').slice(0, 140),
      };
    }
  }
  return null;
}

export function detectCommandOrTemplateInjection(value) {
  if (typeof value !== 'string') return null;
  if (value.length < 5) return null;
  if (value.startsWith('data:image/') || value.startsWith('data:application/pdf') || value.startsWith('data:application/vnd')) {
    return null;
  }
  const sample = value.length > 4000 ? value.slice(0, 4000) : value;
  for (const { name, re } of CMD_OR_TEMPLATE_PATTERNS) {
    if (re.test(sample)) {
      return {
        category: 'cmdInjection',
        rule: name,
        snippet: sample.replace(/\s+/g, ' ').slice(0, 140),
      };
    }
  }
  return null;
}

export function detectScannerUserAgent(userAgent) {
  if (typeof userAgent !== 'string' || !userAgent.trim()) return null;
  const match = userAgent.match(SCANNER_UA_RE);
  if (!match) return null;
  return {
    category: 'intrusionAlert',
    rule: 'SCANNER_USER_AGENT',
    snippet: userAgent.replace(/\s+/g, ' ').slice(0, 120),
  };
}

export function detectPathOrScannerProbe(rawUrl, pathname = '') {
  const decodedRaw = safeDecodeUrl(rawUrl || pathname);
  const decodedPath = safeDecodeUrl(pathname || rawUrl).split('?')[0];
  for (const { name, re } of PROBE_PATH_PATTERNS) {
    if (re.test(decodedPath) || (name === 'PATH_TRAVERSAL' && re.test(decodedRaw))) {
      return {
        category: 'intrusionAlert',
        rule: name,
        snippet: decodedRaw.slice(0, 140),
      };
    }
  }
  // Also inspect query string for SQLi, XSS, and Command/Template injection
  const qIndex = decodedRaw.indexOf('?');
  if (qIndex >= 0) {
    const queryStr = decodedRaw.slice(qIndex + 1);
    const sqli = detectSqlInjection(queryStr);
    if (sqli) return sqli;
    const xss = detectXssPayload(queryStr);
    if (xss) return xss;
    const cmd = detectCommandOrTemplateInjection(queryStr);
    if (cmd) return cmd;
  }
  return null;
}

export function detectSuspiciousFileString(value, keyHint = '') {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  const lowerKey = String(keyHint || '').toLowerCase();

  if (FILENAME_KEYS.has(lowerKey)) {
    if (trimmed.includes('..') || /[\\/]/.test(trimmed)) {
      return {
        category: 'fileInjection',
        rule: 'FILENAME_PATH_TRAVERSAL',
        snippet: trimmed.slice(0, 120),
      };
    }
    if (DANGEROUS_FILENAME_EXT_RE.test(trimmed)) {
      return {
        category: 'fileInjection',
        rule: 'DANGEROUS_FILE_EXTENSION',
        snippet: trimmed.slice(0, 120),
      };
    }
  }

  if (trimmed.startsWith('data:')) {
    if (DANGEROUS_DATA_MIME_RE.test(trimmed)) {
      return {
        category: 'fileInjection',
        rule: 'DANGEROUS_UPLOAD_MIME',
        snippet: trimmed.slice(0, 100),
      };
    }
    const b64Idx = trimmed.indexOf(';base64,');
    if (b64Idx > 0) {
      const mime = trimmed.slice(5, b64Idx).toLowerCase();
      const b64Prefix = trimmed.slice(b64Idx + 8, b64Idx + 8 + 2750);
      try {
        const decoded = Buffer.from(b64Prefix, 'base64').toString('utf8');
        if (WEBSHELL_CONTENT_RE.test(decoded)) {
          return {
            category: 'fileInjection',
            rule: 'WEBSHELL_IN_UPLOAD',
            snippet: `${mime}: ${decoded.replace(/\s+/g, ' ').slice(0, 100)}`,
          };
        }
        if (mime === 'image/svg+xml' && SVG_SCRIPT_RE.test(decoded)) {
          return {
            category: 'fileInjection',
            rule: 'SVG_SCRIPT_INJECTION',
            snippet: decoded.replace(/\s+/g, ' ').slice(0, 100),
          };
        }
      } catch {
        // Ignore malformed base64 prefix
      }
    }
  } else if (UPLOAD_PAYLOAD_KEYS.has(lowerKey) && WEBSHELL_CONTENT_RE.test(trimmed.slice(0, 2000))) {
    return {
      category: 'fileInjection',
      rule: 'WEBSHELL_PAYLOAD',
      snippet: trimmed.replace(/\s+/g, ' ').slice(0, 100),
    };
  }

  return null;
}

export function inspectBodyThreats(body, pathname = '') {
  if (!body || typeof body !== 'object') return null;
  let checkedStrings = 0;
  const MAX_STRINGS = 400;

  const walk = (node, depth = 0, parentKey = '') => {
    if (depth > 6 || checkedStrings >= MAX_STRINGS || node == null) return null;

    if (typeof node === 'string') {
      checkedStrings++;
      const fileThreat = detectSuspiciousFileString(node, parentKey);
      if (fileThreat) return { ...fileThreat, field: parentKey || 'body' };

      const lowerKey = String(parentKey || '').toLowerCase();
      if (!HTML_EXEMPT_KEYS.has(lowerKey) && !node.startsWith('data:')) {
        const sqli = detectSqlInjection(node);
        if (sqli) return { ...sqli, field: parentKey || 'body' };
        const xss = detectXssPayload(node);
        if (xss) return { ...xss, field: parentKey || 'body' };
        const cmd = detectCommandOrTemplateInjection(node);
        if (cmd) return { ...cmd, field: parentKey || 'body' };
      }
      return null;
    }

    if (Array.isArray(node)) {
      const maxLen = Math.min(node.length, 60);
      for (let i = 0; i < maxLen; i++) {
        const found = walk(node[i], depth + 1, parentKey);
        if (found) return found;
      }
      return null;
    }

    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        // Skip giant master-data snapshot arrays on /api/data/save to keep request overhead < 1ms
        if (pathname === '/api/data/save' && Array.isArray(v) && v.length > 50) continue;
        const found = walk(v, depth + 1, k);
        if (found) return found;
      }
    }
    return null;
  };

  return walk(body, 0, '');
}

// ── Sliding-window unauthorized access, auto-ban IP & unique bug trackers ────
const UNAUTH_WINDOW_MS = 5 * 60_000;
const ATTACK_STRIKE_WINDOW_MS = 10 * 60_000;
const AUTO_BAN_THRESHOLD = 3;
const AUTO_BAN_DURATION_MS = 45 * 60_000;
const BUG_COOLDOWN_MS = 10 * 60_000;
const _unauthBuckets = new Map();
const _attackStrikes = new Map();
const _bannedIps = new Map();
const _banHistory24h = new Map();
const _bugFingerprints = new Map();
const HIGH_SEVERITY_STRIKE_RULES = new Set([
  'WEBSHELL_IN_UPLOAD',
  'WEBSHELL_PAYLOAD',
  'STACKED_DDL_DML',
  'TIME_BLIND_SQLI',
  'SCHEMA_EXTRACT',
  'CMD_INJECTION',
  'JNDI_INJECTION',
]);
const _recentSecurityEvents = [];
const MAX_RECENT_EVENTS = 50;

const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost']);

export function isLoopbackIp(ip) {
  return LOOPBACK_IPS.has(String(ip || '').trim().toLowerCase());
}

export function isIpBanned(ip) {
  const cleanIp = String(ip || '').trim();
  if (!cleanIp) return null;
  const entry = _bannedIps.get(cleanIp);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    _bannedIps.delete(cleanIp);
    return null;
  }
  return entry;
}

export function getBannedIps() {
  const now = Date.now();
  const list = [];
  for (const [ip, entry] of _bannedIps.entries()) {
    if (now >= entry.expiresAt) {
      _bannedIps.delete(ip);
      continue;
    }
    list.push({
      ip,
      reason: entry.reason,
      strikes: entry.strikes,
      bannedAt: new Date(entry.bannedAt).toISOString(),
      expiresAt: new Date(entry.expiresAt).toISOString(),
      remainingMinutes: Math.max(1, Math.ceil((entry.expiresAt - now) / 60_000)),
    });
  }
  return list.sort((a, b) => b.bannedAt.localeCompare(a.bannedAt));
}

export function unbanIp(ip) {
  const cleanIp = String(ip || '').trim();
  if (!cleanIp) return false;
  const existed = _bannedIps.delete(cleanIp);
  _attackStrikes.delete(cleanIp);
  _unauthBuckets.delete(cleanIp);
  _banHistory24h.delete(cleanIp);
  return existed;
}

export async function loadBannedIpsFromDb(dbPool) {
  if (!dbPool) return 0;
  try {
    const { rows } = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'security_banned_ips' LIMIT 1");
    if (!rows.length || !rows[0]?.data) return 0;
    const parsed = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    const now = Date.now();
    let loaded = 0;
    for (const item of items) {
      if (!item?.ip || !Number.isFinite(item.expiresAt) || item.expiresAt <= now) continue;
      _bannedIps.set(String(item.ip).trim(), {
        ip: String(item.ip).trim(),
        reason: String(item.reason || 'ATTACK'),
        strikes: Number(item.strikes || 3),
        bannedAt: Number(item.bannedAt || now),
        expiresAt: Number(item.expiresAt),
      });
      loaded++;
    }
    return loaded;
  } catch (err) {
    console.warn('[Security] Gagal memuat daftar IP terblokir dari DB:', err.message);
    return 0;
  }
}

export async function saveBannedIpsToDb(dbPool) {
  if (!dbPool) return;
  try {
    const now = Date.now();
    const items = [];
    for (const [ip, entry] of _bannedIps.entries()) {
      if (entry.expiresAt > now) {
        items.push({
          ip,
          reason: entry.reason,
          strikes: entry.strikes,
          bannedAt: entry.bannedAt,
          expiresAt: entry.expiresAt,
        });
      }
    }
    await dbPool.query(
      `INSERT INTO app_data (store_key, data, updated_at) VALUES ('security_banned_ips', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify({ items, updatedAt: new Date().toISOString() })]
    );
  } catch (err) {
    console.warn('[Security] Gagal menyimpan daftar IP terblokir ke DB:', err.message);
  }
}

export function recordAttackStrike({ ip, rule = 'ATTACK', pathname = '', allowLoopbackBan = false }) {
  const cleanIp = String(ip || '').trim();
  if (!cleanIp || cleanIp === 'unknown' || cleanIp === 'server') {
    return { strikes: 0, banned: false, newlyBanned: false };
  }
  const now = Date.now();
  let bucket = _attackStrikes.get(cleanIp);
  if (!bucket || now - bucket.windowStart > ATTACK_STRIKE_WINDOW_MS) {
    bucket = { windowStart: now, count: 0, rules: new Set(), paths: new Set() };
    _attackStrikes.set(cleanIp, bucket);
  }
  const strikeWeight = HIGH_SEVERITY_STRIKE_RULES.has(String(rule || '')) ? 2 : 1;
  bucket.count += strikeWeight;
  bucket.rules.add(String(rule || 'ATTACK'));
  if (pathname && bucket.paths.size < 10) bucket.paths.add(String(pathname));

  if (_attackStrikes.size > 500) {
    for (const [k, v] of _attackStrikes.entries()) {
      if (now - v.windowStart > ATTACK_STRIKE_WINDOW_MS) _attackStrikes.delete(k);
    }
  }

  const canBan = allowLoopbackBan || (!isLoopbackIp(cleanIp) && !isPrivateOrLoopbackIp(cleanIp));
  if (canBan && bucket.count >= AUTO_BAN_THRESHOLD) {
    const alreadyBanned = Boolean(isIpBanned(cleanIp));
    // Eskalasi durasi blokir untuk IP residivis dalam 24 jam: 45 menit -> 4 jam -> 24 jam
    let banCount = 1;
    const prevHist = _banHistory24h.get(cleanIp);
    if (!alreadyBanned) {
      if (prevHist && now - prevHist.firstAt < 24 * 3600_000) {
        banCount = prevHist.count + 1;
        prevHist.count = banCount;
      } else {
        _banHistory24h.set(cleanIp, { count: 1, firstAt: now });
      }
      if (_banHistory24h.size > 1000) {
        for (const [k, v] of _banHistory24h.entries()) {
          if (now - v.firstAt >= 24 * 3600_000) _banHistory24h.delete(k);
        }
      }
    } else if (prevHist) {
      banCount = prevHist.count;
    }
    const banDurationMs = banCount >= 3 ? 24 * 3600_000 : banCount === 2 ? 4 * 3600_000 : AUTO_BAN_DURATION_MS;
    const entry = {
      ip: cleanIp,
      reason: Array.from(bucket.rules).join(', '),
      strikes: bucket.count,
      bannedAt: now,
      expiresAt: now + banDurationMs,
    };
    _bannedIps.set(cleanIp, entry);
    return {
      strikes: bucket.count,
      banned: true,
      newlyBanned: !alreadyBanned,
      expiresAt: entry.expiresAt,
      rules: Array.from(bucket.rules),
      paths: Array.from(bucket.paths),
    };
  }
  return {
    strikes: bucket.count,
    banned: false,
    newlyBanned: false,
    rules: Array.from(bucket.rules),
  };
}

export function detectMassDeleteAnomaly({ entity, beforeCount, afterCount, minDrop = 20 }) {
  const before = Number(beforeCount || 0);
  const after = Number(afterCount || 0);
  const dropped = before - after;
  if (dropped <= 0 || before <= 0) return null;
  const ratio = dropped / before;
  if (dropped >= minDrop || (before >= 20 && ratio >= 0.25)) {
    return {
      entity,
      beforeCount: before,
      afterCount: after,
      dropped,
      percent: Math.round(ratio * 100),
    };
  }
  return null;
}

const ADMIN_ROLE_SET = new Set(['admin', 'superadmin', 'super_admin']);

export function detectAdminRoleEscalation({ incomingList = [], existingMap = new Map() }) {
  const escalated = [];
  if (!Array.isArray(incomingList)) return escalated;
  for (const item of incomingList) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.code || item.staff_code || item.nip || item.id || '').trim().toLowerCase();
    if (!id) continue;
    const prev = existingMap.get(id);
    const prevIsAdmin = Boolean(
      prev && (ADMIN_ROLE_SET.has(String(prev.role || '').trim().toLowerCase()) || prev.isAdmin === true || prev.isSuperAdmin === true)
    );
    const nextIsAdmin = Boolean(
      ADMIN_ROLE_SET.has(String(item.role || '').trim().toLowerCase()) || item.isAdmin === true || item.isSuperAdmin === true
    );
    if (nextIsAdmin && !prevIsAdmin) {
      escalated.push({
        id,
        name: item.name || item.nama || id,
        previousRole: prev?.role || '(baru)',
        newRole: item.role || (item.isSuperAdmin ? 'superadmin' : 'admin'),
      });
    }
  }
  return escalated;
}

export async function migratePlaintextPasswordsToPbkdf2(dbPool, hashPasswordFn) {
  const stats = { teachers: 0, staffs: 0, students: 0, total: 0 };
  if (!dbPool || typeof hashPasswordFn !== 'function') return stats;
  const isHashed = (pwd) => typeof pwd === 'string' && (pwd.startsWith('pbkdf2-sha256:') || pwd.startsWith('sha256:'));
  const tables = [
    ['mst_teachers', 'teachers'],
    ['mst_staffs', 'staffs'],
    ['mst_students', 'students'],
  ];
  for (const [table, key] of tables) {
    try {
      const { rows } = await dbPool.query(`SELECT id, payload FROM ${table}`);
      for (const row of rows) {
        const pl = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        const rawPwd = pl?.password;
        if (!rawPwd || typeof rawPwd !== 'string' || rawPwd === '0' || isHashed(rawPwd)) continue;
        const hashed = await hashPasswordFn(rawPwd);
        await dbPool.query(
          `UPDATE ${table} SET payload = jsonb_set(payload::jsonb, '{password}', to_jsonb($1::text), true) WHERE id = $2`,
          [hashed, row.id]
        );
        stats[key]++;
        stats.total++;
      }
    } catch (err) {
      console.warn(`[SecurityMigration] Gagal migrasi hash ${table}:`, err.message);
    }
  }
  return stats;
}

export function recordSecurityEvent(event) {
  _recentSecurityEvents.unshift({
    ...event,
    at: new Date().toISOString(),
  });
  if (_recentSecurityEvents.length > MAX_RECENT_EVENTS) {
    _recentSecurityEvents.length = MAX_RECENT_EVENTS;
  }
}

export function getRecentSecurityEvents(limit = 20) {
  return _recentSecurityEvents.slice(0, limit);
}

const BENIGN_UNAUTHORIZED_ROUTES = new Set(['GET /api/auth/session']);

export function evaluateUnauthorizedAccess({ ip, pathname, method, statusCode, session }) {
  if (statusCode !== 401 && statusCode !== 403) return null;
  const cleanIp = String(ip || 'unknown').trim();
  const role = String(session?.role || '').trim().toLowerCase();
  const pathStr = String(pathname || '');

  // 401 dari cek sesi itu normal: setiap pengunjung yang belum login dan membuka
  // /dashboard memicunya. Jangan dihitung sebagai percobaan akses ilegal.
  if (statusCode === 401 && BENIGN_UNAUTHORIZED_ROUTES.has(`${String(method || '').toUpperCase()} ${pathStr}`)) return null;

  // Immediate alert if a logged-in student probes high-privilege admin/staff endpoints
  if (statusCode === 403 && role === 'siswa') {
    const isSensitive = HIGH_PRIVILEGE_STUDENT_TARGETS.some((prefix) => pathStr.startsWith(prefix));
    if (isSensitive) {
      return {
        category: 'intrusionAlert',
        level: 'critical',
        rule: 'STUDENT_PRIVILEGE_PROBE',
        message: `Akun siswa (${session?.username || session?.id || 'unknown'}) mencoba menembus endpoint terbatas ${method} ${pathStr} (HTTP 403).`,
      };
    }
  }

  const now = Date.now();
  let bucket = _unauthBuckets.get(cleanIp);
  if (!bucket || now - bucket.windowStart > UNAUTH_WINDOW_MS) {
    bucket = { windowStart: now, forbidden: 0, unauthorized: 0, paths: new Set(), alertedAt: 0 };
    _unauthBuckets.set(cleanIp, bucket);
  }
  if (statusCode === 403) bucket.forbidden++;
  else bucket.unauthorized++;
  if (bucket.paths.size < 10) bucket.paths.add(`${method} ${pathStr}`);

  // Prune old map entries periodically
  if (_unauthBuckets.size > 500) {
    for (const [k, v] of _unauthBuckets.entries()) {
      if (now - v.windowStart > UNAUTH_WINDOW_MS) _unauthBuckets.delete(k);
    }
  }

  const totalDenied = bucket.forbidden + bucket.unauthorized;
  if ((bucket.forbidden >= 5 || totalDenied >= 10) && now - bucket.alertedAt > UNAUTH_WINDOW_MS) {
    bucket.alertedAt = now;
    return {
      category: 'intrusionAlert',
      level: 'critical',
      rule: 'UNAUTHORIZED_BURST',
      message: `Terdeteksi percobaan akses ilegal beruntun dari IP ${cleanIp} (${bucket.forbidden}x 403, ${bucket.unauthorized}x 401 dalam 5 menit).\nEndpoint dicoba: ${Array.from(bucket.paths).slice(0, 5).join(', ')}`,
    };
  }
  return null;
}

export function shouldAlertUniqueBug(signature) {
  const key = String(signature || '').slice(0, 200);
  if (!key) return false;
  const now = Date.now();
  const last = _bugFingerprints.get(key) || 0;
  if (now - last < BUG_COOLDOWN_MS) return false;
  _bugFingerprints.set(key, now);
  if (_bugFingerprints.size > 300) {
    for (const [k, ts] of _bugFingerprints.entries()) {
      if (now - ts > BUG_COOLDOWN_MS) _bugFingerprints.delete(k);
    }
  }
  return true;
}

// ── File Integrity Monitor (FIM) ─────────────────────────────────────────────
function hashFileSync(filePath) {
  const stat = fs.statSync(filePath);
  // Hash files up to 5MB; larger binaries track size + mtime
  if (stat.size > 5 * 1024 * 1024) {
    return { size: stat.size, mtimeMs: Math.round(stat.mtimeMs), hash: `size:${stat.size}:${Math.round(stat.mtimeMs)}` };
  }
  const buf = fs.readFileSync(filePath);
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 16);
  let hasWebshellHint = false;
  if (FIM_SUSPICIOUS_EXT_RE.test(filePath) && buf.length <= 256 * 1024) {
    hasWebshellHint = FIM_WEBSHELL_HINT_RE.test(buf.toString('utf8'));
  }
  return { size: stat.size, mtimeMs: Math.round(stat.mtimeMs), hash, hasWebshellHint };
}

function collectManifest(rootDir, dirs, extraFiles) {
  const manifest = new Map();

  const walkDir = (dirPath, depth = 0) => {
    if (depth > 8 || !fs.existsSync(dirPath)) return;
    let entries;
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (FIM_SKIP_DIRS.has(entry.name)) continue;
      if (entry.name.endsWith('.log')) continue;
      const fullPath = path.join(dirPath, entry.name);
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        walkDir(fullPath, depth + 1);
      } else if (entry.isFile()) {
        try {
          manifest.set(relPath, hashFileSync(fullPath));
        } catch {
          // Ignore transient unreadable files
        }
      }
    }
  };

  for (const dir of dirs) {
    walkDir(path.resolve(rootDir, dir), 0);
  }
  for (const file of extraFiles) {
    const fullPath = path.resolve(rootDir, file);
    if (fs.existsSync(fullPath)) {
      try {
        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
        manifest.set(relPath, hashFileSync(fullPath));
      } catch {
        // Ignore
      }
    }
  }
  return manifest;
}

export function createFileIntegrityMonitor({
  rootDir = process.cwd(),
  dirs = ['server', 'scripts', 'public', 'dist'],
  extraFiles = ['package.json', '.env'],
  intervalMs = 5 * 60_000,
  onAnomaly = null,
} = {}) {
  let baseline = new Map();
  let lastScanAt = null;
  let lastResult = null;
  let timer = null;

  const initBaseline = () => {
    baseline = collectManifest(rootDir, dirs, extraFiles);
    lastScanAt = new Date().toISOString();
    lastResult = { added: [], modified: [], deleted: [], suspicious: [], totalFiles: baseline.size, scannedAt: lastScanAt };
    return lastResult;
  };

  const scan = () => {
    if (baseline.size === 0) return initBaseline();
    const current = collectManifest(rootDir, dirs, extraFiles);
    const added = [];
    const modified = [];
    const deleted = [];
    const suspicious = [];

    for (const [relPath, info] of current.entries()) {
      const prev = baseline.get(relPath);
      if (!prev) {
        added.push(relPath);
        if (FIM_SUSPICIOUS_EXT_RE.test(relPath) || info.hasWebshellHint) {
          suspicious.push({ file: relPath, reason: info.hasWebshellHint ? 'WEBSHELL_SIGNATURE' : 'NEW_SCRIPT_FILE' });
        }
      } else if (prev.hash !== info.hash) {
        modified.push(relPath);
        if (info.hasWebshellHint) {
          suspicious.push({ file: relPath, reason: 'MODIFIED_WITH_WEBSHELL_HINT' });
        }
      }
    }

    for (const relPath of baseline.keys()) {
      if (!current.has(relPath)) {
        deleted.push(relPath);
      }
    }

    lastScanAt = new Date().toISOString();
    lastResult = { added, modified, deleted, suspicious, totalFiles: current.size, scannedAt: lastScanAt };

    const hasAnomaly = added.length > 0 || modified.length > 0 || deleted.length > 0;
    if (hasAnomaly) {
      baseline = current;
      if (typeof onAnomaly === 'function') {
        Promise.resolve(onAnomaly(lastResult)).catch(() => {});
      }
    }

    return lastResult;
  };

  const start = () => {
    initBaseline();
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      try {
        scan();
      } catch (err) {
        console.warn('[FIM] Periodic scan error:', err.message);
      }
    }, intervalMs);
    timer.unref?.();
    return lastResult;
  };

  const stop = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  const getStatus = () => ({
    active: Boolean(timer),
    totalFiles: baseline.size,
    lastScanAt,
    lastResult,
  });

  return { initBaseline, scan, start, stop, getStatus };
}
