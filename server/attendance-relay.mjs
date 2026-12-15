import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  describeTcpProbeError,
  loadDeviceHealthTracker,
  probeDeviceTcp,
  saveDeviceHealthTracker,
  updateDeviceHealthEntry
} from './device-health.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const statePath = resolve(rootDir, 'data', 'attendance-relay-state.json');
let running = false;

export async function pushAttendanceRelay(dbPool, { maxBatches = 100, stateFile = statePath, fetchImpl = fetch } = {}) {
  const url = process.env.ATTENDANCE_RELAY_URL;
  const token = process.env.ATTENDANCE_RELAY_TOKEN;
  if (!url || !token || running) return { skipped: true };
  if (token.length < 32) throw new Error('ATTENDANCE_RELAY_TOKEN harus minimal 32 karakter.');
  const target = new URL(url);
  if (target.protocol !== 'https:' || target.pathname !== '/api/hikvision/relay/logs') {
    throw new Error('ATTENDANCE_RELAY_URL harus berupa HTTPS dengan path /api/hikvision/relay/logs.');
  }

  running = true;
  const lockPath = `${stateFile}.lock`;
  let lock;
  try {
    await mkdir(dirname(stateFile), { recursive: true });
    try {
      lock = await open(lockPath, 'wx');
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const age = Date.now() - (await stat(lockPath)).mtimeMs;
      if (age < 10 * 60 * 1000) return { skipped: true };
      await unlink(lockPath);
      lock = await open(lockPath, 'wx');
    }
    let state = {};
    try { state = JSON.parse(await readFile(stateFile, 'utf8')); } catch {}
    let cursor = state.url === target.origin ? Number(state.lastId) || 0 : 0;
    let totalSent = 0;
    for (let batch = 0; batch < maxBatches; batch++) {
      const { rows } = await dbPool.query(`
        SELECT l.id, d.ip_address, d.location, d.device_type,
               l.employee_id, TO_CHAR(l.timestamp, 'YYYY-MM-DD HH24:MI:SS') AS timestamp,
               l.event_type, l.person_type
        FROM hikvision_logs l
        JOIN hikvision_devices d ON d.id = l.device_id
        WHERE l.id > $1
          AND l.person_type IN ('siswa', 'guru', 'karyawan')
          AND l.event_type ~ '^[0-9]+-(38|75|104|1)$'
          AND NOT (l.person_type = 'siswa' AND l.event_type ~ '-1$')
        ORDER BY l.id ASC LIMIT 500
      `, [cursor]);
      if (rows.length === 0) break;

      const response = await fetchImpl(target, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ logs: rows }),
        signal: AbortSignal.timeout(30000)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(`Relay absensi HTTP ${response.status}: ${result?.error || 'respons tidak valid'}`);
      }
      cursor = Number(rows.at(-1).id);
      const nextPath = `${stateFile}.tmp`;
      await writeFile(nextPath, JSON.stringify({ url: target.origin, lastId: cursor }));
      await rename(nextPath, stateFile);
      totalSent += rows.length;
      if (rows.length < 500) break;
    }
    if (totalSent) console.info(`[Attendance Relay] ${totalSent} log dikirim; ID terakhir ${cursor}.`);
    return { sent: totalSent, lastId: cursor };
  } finally {
    if (lock) {
      await lock.close();
      await unlink(lockPath).catch(() => {});
    }
    running = false;
  }
}

let heartbeatRunning = false;
let lastHeartbeatSentAt = null;

export function getLastHeartbeatSentAt() {
  return lastHeartbeatSentAt;
}

/**
 * Probe semua mesin Hikvision lokal via TCP port 80 lalu kirim status kesehatannya
 * (online/offline, latency, offline_since) ke server utama via /api/hikvision/relay/heartbeat.
 */
export async function pushDeviceHealthRelay(
  dbPool,
  { fetchImpl = fetch, probeFn = probeDeviceTcp, timeoutMs = 2500 } = {}
) {
  const url = process.env.ATTENDANCE_RELAY_URL;
  const token = process.env.ATTENDANCE_RELAY_TOKEN;
  if (!url || !token || heartbeatRunning) return { skipped: true };
  if (token.length < 32) throw new Error('ATTENDANCE_RELAY_TOKEN harus minimal 32 karakter.');
  const target = new URL(url);
  if (target.protocol !== 'https:' || target.pathname !== '/api/hikvision/relay/logs') {
    throw new Error('ATTENDANCE_RELAY_URL harus berupa HTTPS dengan path /api/hikvision/relay/logs.');
  }
  const heartbeatUrl = new URL('/api/hikvision/relay/heartbeat', target.origin);

  heartbeatRunning = true;
  try {
    const { rows: devices } = await dbPool.query(
      'SELECT id, ip_address, location, device_type FROM hikvision_devices WHERE relay_only = false ORDER BY id'
    );
    if (!devices.length) return { sent: 0 };

    const tracker = await loadDeviceHealthTracker(dbPool);
    const now = Date.now();
    const payloadDevices = await Promise.all(devices.map(async (dev) => {
      const probeRes = await probeFn(dev.ip_address, 80, timeoutMs);
      const errMsg = probeRes.ok ? '' : describeTcpProbeError(probeRes);
      const entry = updateDeviceHealthEntry(tracker, {
        deviceId: dev.id,
        ip: dev.ip_address,
        isOnline: probeRes.ok,
        errorMsg: errMsg,
        latency: probeRes.latency,
        loc: dev.location,
        type: dev.device_type,
        source: 'direct_tcp',
        checkedAt: now
      }, now);

      return {
        ip_address: dev.ip_address,
        location: dev.location || dev.ip_address,
        device_type: dev.device_type || 'siswa',
        is_online: Boolean(entry.isOnline),
        latency: entry.latency ?? null,
        error: entry.lastError || '',
        offline_since: entry.offlineSince ? new Date(entry.offlineSince).toISOString() : null,
        checked_at: new Date(now).toISOString()
      };
    }));

    await saveDeviceHealthTracker(dbPool, tracker);

    const response = await fetchImpl(heartbeatUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ devices: payloadDevices }),
      signal: AbortSignal.timeout(15000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      throw new Error(`Heartbeat relay HTTP ${response.status}: ${result?.error || 'respons tidak valid'}`);
    }
    lastHeartbeatSentAt = Date.now();
    return { sent: payloadDevices.length };
  } finally {
    heartbeatRunning = false;
  }
}
