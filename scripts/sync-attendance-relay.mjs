import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { pushAttendanceRelay, pushDeviceHealthRelay } from '../server/attendance-relay.mjs';

try {
  for (const line of readFileSync(resolve('.env'), 'utf8').split(/\r?\n/)) {
    const separator = line.indexOf('=');
    if (separator < 1 || line.trimStart().startsWith('#')) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
} catch {
  console.error('File .env lokal tidak ditemukan.');
  process.exit(1);
}

const pool = new pg.Pool({
  host: process.env.PG_HOST || '127.0.0.1',
  port: Number(process.env.PG_PORT || 5432),
  user: process.env.PG_USER || 'postgres',
  password: process.env.PG_PASSWORD || '',
  database: process.env.PG_DATABASE || 'school_system_db'
});

try {
  const result = await pushAttendanceRelay(pool, { maxBatches: 1000 });
  console.info(`Relay absensi selesai: ${result.sent || 0} log dikirim.`);
  const hb = await pushDeviceHealthRelay(pool);
  if (!hb?.skipped) {
    console.info(`Heartbeat status mesin selesai: ${hb.sent || 0} mesin dilaporkan.`);
  }
} catch (error) {
  console.error('Relay absensi gagal:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
