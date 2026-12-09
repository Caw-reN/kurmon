import net from 'node:net';

export const DEVICE_HEALTH_STORE_KEY = 'hikvision_device_health_tracker';
export const DEFAULT_RELAY_HEARTBEAT_STALE_MS = 15 * 60 * 1000;

/**
 * Probe TCP port (default 80) ke mesin Hikvision.
 * Digunakan bersama oleh Web UI, Relay Lokal, dan Telegram Bot agar hasilnya konsisten.
 */
export function probeDeviceTcp(ip, port = 80, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();
    let settled = false;

    const finish = (ok, code = null, message = '') => {
      if (settled) return;
      settled = true;
      const latency = ok ? Date.now() - start : null;
      try { socket.destroy(); } catch {}
      resolve({ ok, latency, code, message });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false, 'ETIMEDOUT', `Timeout (${timeoutMs}ms)`));
    socket.once('error', (err) => finish(false, err?.code || 'ERR', err?.message || 'Gagal terhubung'));

    try {
      socket.connect(port, ip);
    } catch (err) {
      finish(false, err?.code || 'ERR', err?.message || 'Gagal membuka koneksi');
    }
  });
}

export function describeTcpProbeError(probeRes) {
  const code = probeRes?.code;
  if (code === 'EHOSTUNREACH') return 'Host Unreachable (Jalur router terputus)';
  if (code === 'ENETUNREACH') return 'Network Unreachable (Subnet tidak terjangkau)';
  if (code === 'ETIMEDOUT') return 'Timeout (Mesin mati / kabel lepas)';
  if (code === 'ECONNREFUSED') return 'Port 80 Ditolak (Service restart/crash)';
  return probeRes?.message || 'Gagal terhubung';
}

export async function loadDeviceHealthTracker(dbPool) {
  const tracker = new Map();
  if (!dbPool) return tracker;
  try {
    const res = await dbPool.query(
      'SELECT data FROM app_data WHERE store_key = $1 LIMIT 1',
      [DEVICE_HEALTH_STORE_KEY]
    );
    const raw = res?.rows?.[0]?.data;
    if (raw) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (v && typeof v === 'object') {
            tracker.set(String(k), { ...v });
          }
        }
      }
    }
  } catch (err) {
    console.warn('[DeviceHealth] Gagal memuat tracker dari DB:', err.message);
  }
  return tracker;
}

export async function saveDeviceHealthTracker(dbPool, trackerMap) {
  if (!dbPool || !trackerMap) return;
  try {
    const obj = {};
    for (const [k, v] of trackerMap.entries()) {
      obj[k] = v;
    }
    await dbPool.query(
      `INSERT INTO app_data (store_key, data, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (store_key) DO UPDATE SET data = $2, updated_at = NOW()`,
      [DEVICE_HEALTH_STORE_KEY, JSON.stringify(obj)]
    );
  } catch (err) {
    console.warn('[DeviceHealth] Gagal menyimpan tracker ke DB:', err.message);
  }
}

export function findTrackerEntryForDevice(trackerMap, device) {
  if (!trackerMap || !device) return null;
  if (device.id != null) {
    const byId = trackerMap.get(String(device.id));
    if (byId) return byId;
  }
  if (device.ip_address) {
    const byIpKey = trackerMap.get(String(device.ip_address));
    if (byIpKey) return byIpKey;
    for (const entry of trackerMap.values()) {
      if (entry && entry.ip === device.ip_address) return entry;
    }
  }
  return null;
}

/**
 * Perbarui satu entri tracker kesehatan perangkat (di memori Map).
 */
export function updateDeviceHealthEntry(
  trackerMap,
  { deviceId, ip, isOnline, errorMsg = '', latency = null, loc = '', type = 'siswa', source = 'direct_tcp', checkedAt = null, offlineSinceOverride = null },
  now = Date.now()
) {
  const key = String(deviceId != null ? deviceId : ip);
  const existing = trackerMap.get(key) || findTrackerEntryForDevice(trackerMap, { id: deviceId, ip_address: ip }) || {
    id: deviceId ?? null,
    ip: ip || '',
    isOnline: true,
    lastSeenOnline: null,
    offlineSince: null,
    lastError: '',
    latency: null,
    location: loc || 'Mesin Absensi',
    type: type || 'siswa',
    source,
    reportedAt: null
  };

  const next = { ...existing };
  if (deviceId != null) next.id = deviceId;
  if (ip) next.ip = ip;
  if (loc) next.location = loc;
  if (type) next.type = type;
  next.source = source;
  next.reportedAt = checkedAt != null && Number.isFinite(Number(checkedAt)) ? Number(checkedAt) : now;

  if (isOnline) {
    next.isOnline = true;
    next.lastSeenOnline = next.reportedAt;
    next.offlineSince = null;
    next.lastError = '';
    next.latency = latency != null && Number.isFinite(Number(latency)) ? Number(latency) : null;
  } else {
    next.isOnline = false;
    next.lastError = errorMsg || 'Gagal terhubung';
    next.latency = null;
    const overrideTs = offlineSinceOverride != null ? Number(offlineSinceOverride) : null;
    if (Number.isFinite(overrideTs) && overrideTs > 0) {
      next.offlineSince = overrideTs;
    } else if (!next.offlineSince) {
      next.offlineSince = next.lastSeenOnline || next.reportedAt;
    }
  }

  trackerMap.set(key, next);
  return next;
}

/**
 * Evaluasi status perangkat relay_only berdasarkan heartbeat terbaru dari PC relay lokal.
 * Tidak lagi menggunakan waktu scan siswa terakhir (hikvision_logs.last_seen) sebagai patokan online/offline.
 */
export function resolveRelayDeviceHealth(trackerEntry, now = Date.now(), staleMs = DEFAULT_RELAY_HEARTBEAT_STALE_MS) {
  if (!trackerEntry || !trackerEntry.reportedAt) {
    return {
      isOnline: false,
      offlineSince: null,
      latency: null,
      healthSource: 'relay_stale',
      healthError: 'Menunggu heartbeat dari relay lokal',
      heartbeatAt: null
    };
  }

  const reportedAtMs = Number(trackerEntry.reportedAt);
  const ageMs = now - reportedAtMs;

  if (!Number.isFinite(reportedAtMs) || ageMs > staleMs) {
    const staleSince = trackerEntry.offlineSince || reportedAtMs || null;
    return {
      isOnline: false,
      offlineSince: staleSince ? new Date(staleSince).toISOString() : null,
      latency: null,
      healthSource: 'relay_stale',
      healthError: 'Heartbeat relay lokal terputus (>15 mnt)',
      heartbeatAt: Number.isFinite(reportedAtMs) ? new Date(reportedAtMs).toISOString() : null
    };
  }

  if (trackerEntry.isOnline) {
    return {
      isOnline: true,
      offlineSince: null,
      latency: trackerEntry.latency ?? null,
      healthSource: 'relay_heartbeat',
      healthError: '',
      heartbeatAt: new Date(reportedAtMs).toISOString()
    };
  }

  const offlineSinceMs = trackerEntry.offlineSince || reportedAtMs;
  return {
    isOnline: false,
    offlineSince: new Date(offlineSinceMs).toISOString(),
    latency: null,
    healthSource: 'relay_heartbeat',
    healthError: trackerEntry.lastError || 'Mesin tidak merespons di jaringan lokal',
    heartbeatAt: new Date(reportedAtMs).toISOString()
  };
}
