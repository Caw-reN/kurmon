import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
