import fs from 'node:fs';
import pg from 'pg';
import { HikvisionAPI, decryptPassword } from '../server/hikvision-api.mjs';

if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

function parseArgs(argv) {
  const out = { start: '2026-09-22', end: '2026-10-30', deviceIds: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--start' && argv[i + 1]) out.start = argv[++i];
    else if (argv[i] === '--end' && argv[i + 1]) out.end = argv[++i];
    else if (argv[i] === '--devices' && argv[i + 1]) {
      out.deviceIds = argv[++i].split(',').map(Number).filter(Number.isFinite);
    }
  }
  return out;
}

function buildDateChunks(startYmd, endYmd, chunkDays = 5) {
  const chunks = [];
  let cur = new Date(`${startYmd}T00:00:00+07:00`);
  const end = new Date(`${endYmd}T23:59:59+07:00`);
  while (cur <= end) {
    const next = new Date(cur.getTime() + chunkDays * 24 * 60 * 60 * 1000 - 1000);
    const chunkEnd = next > end ? end : next;
    const fmt = (d) => {
      const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
      return wib.toISOString().replace(/\.\d{3}Z$/, '+07:00');
    };
    chunks.push([fmt(cur), fmt(chunkEnd)]);
    cur = new Date(chunkEnd.getTime() + 1000);
  }
  return chunks;
}

async function fetchEventsWithTimeout(api, startStr, endStr, timeoutMs = 8000) {
  const allLogs = [];
  let position = 0;
  while (true) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await api.request('/ISAPI/AccessControl/AcsEvent?format=json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          AcsEventCond: {
            searchID: '1',
            searchResultPosition: position,
            maxResults: 30,
            major: 5,
            minor: 0,
            startTime: startStr,
            endTime: endStr,
          },
        }),
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const infoList = data?.AcsEvent?.InfoList || [];
    allLogs.push(...infoList);
    if (data?.AcsEvent?.responseStatusStrg === 'MORE' && infoList.length > 0) {
      position += infoList.length;
    } else {
      break;
    }
  }
  return allLogs;
}

async function loadIdentityMaps(pool) {
  const [studentsRes, teachersRes, staffsRes] = await Promise.all([
    pool.query('SELECT id, payload FROM mst_students'),
    pool.query('SELECT id, payload FROM mst_teachers'),
    pool.query('SELECT id, payload FROM mst_staffs'),
  ]);

  const studentNisMap = new Map();
  const suffixCounts = new Map();
  const canonicalNisList = [];

  for (const r of studentsRes.rows) {
    const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : (r.payload || {});
    const full = String(p.nis || p.code || r.id || '').trim();
    if (!full) continue;
    canonicalNisList.push(full);
    studentNisMap.set(full.toLowerCase(), full);
    if (full.length === 9) {
      const suf = full.slice(1).toLowerCase();
      suffixCounts.set(suf, (suffixCounts.get(suf) || 0) + 1);
    }
  }
  for (const full of canonicalNisList) {
    if (full.length === 9) {
      const suf = full.slice(1).toLowerCase();
      if (suffixCounts.get(suf) === 1 && !studentNisMap.has(suf)) {
        studentNisMap.set(suf, full);
      }
    }
  }

  const teacherSet = new Set();
  for (const r of teachersRes.rows) {
    const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : (r.payload || {});
    if (r.id) teacherSet.add(String(r.id).trim().toLowerCase());
    if (p.code) teacherSet.add(String(p.code).trim().toLowerCase());
    if (p.nip) teacherSet.add(String(p.nip).trim().toLowerCase());
  }

  const staffSet = new Set();
  for (const r of staffsRes.rows) {
    const p = typeof r.payload === 'string' ? JSON.parse(r.payload) : (r.payload || {});
    if (r.id) staffSet.add(String(r.id).trim().toLowerCase());
    const sc = String(p.staff_code || p.code || '').trim().toLowerCase();
    if (sc) staffSet.add(sc);
  }

  return { studentNisMap, teacherSet, staffSet };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    host: process.env.PG_HOST || process.env.PGHOST || '127.0.0.1',
    port: Number(process.env.PG_PORT || process.env.PGPORT || 5432),
    user: process.env.PG_USER || process.env.PGUSER || 'postgres',
    password: process.env.PG_PASSWORD || process.env.PGPASSWORD || '',
    database: process.env.PG_DATABASE || process.env.PGDATABASE || 'school_system_db',
  });

  try {
    const { studentNisMap, teacherSet, staffSet } = await loadIdentityMaps(pool);
    const devsRes = await pool.query('SELECT * FROM hikvision_devices ORDER BY id');
    const devices = args.deviceIds
      ? devsRes.rows.filter(d => args.deviceIds.includes(d.id))
      : devsRes.rows;

    const chunks = buildDateChunks(args.start, args.end, 2);
    console.log(`Backfill ${args.start} s.d. ${args.end} (${chunks.length} blok x ${devices.length} perangkat)`);

    let grandSaved = 0;
    let grandFetched = 0;

    for (const dev of devices) {
      const label = `#${dev.id} ${dev.location || dev.ip_address} (${dev.ip_address})`;
      let pwd = '';
      try {
        pwd = decryptPassword(dev.encrypted_password, dev.iv_vector);
      } catch (e) {
        console.log(`[SKIP] ${label}: gagal dekripsi password (${e.message})`);
        continue;
      }

      const api = new HikvisionAPI(dev.ip_address, dev.username, pwd);
      const dtype = String(dev.device_type || '').toLowerCase();
      let devFetched = 0;
      let devSaved = 0;
      let unreachable = false;

      for (const [cStart, cEnd] of chunks) {
        let logs;
        try {
          logs = await fetchEventsWithTimeout(api, cStart, cEnd, 20000);
        } catch (e) {
          const reason = e.name === 'AbortError' ? 'Timeout (tidak terjangkau)' : (e.cause?.code || e.message);
          console.log(`[OFFLINE] ${label}: ${reason}`);
          unreachable = true;
          break;
        }
        devFetched += logs.length;
        for (const log of logs) {
          let employeeNo = log.employeeNoString || log.employeeNo;
          if (!employeeNo) continue;

          const empKey = String(employeeNo).trim().toLowerCase();
          let personType = null;
          if (studentNisMap.has(empKey)) {
            employeeNo = studentNisMap.get(empKey);
            personType = 'siswa';
          } else if (teacherSet.has(empKey)) {
            personType = 'guru';
          } else if (staffSet.has(empKey)) {
            personType = 'karyawan';
          }
          if (!personType) continue;

          // Standar Biometrik Resmi (AGENTS.md):
          // Siswa: Fingerprint (38) & Face ID (75, 104). Tolak kartu RFID (1).
          if (personType === 'siswa' || dtype === 'siswa') {
            if (log.minor !== 38 && log.minor !== 75 && log.minor !== 104) continue;
          } else {
            if (log.minor !== 38 && log.minor !== 75 && log.minor !== 104 && log.minor !== 1) continue;
          }

          const eventType = `${log.major}-${log.minor}`;
          const logTime = (log.time || '').replace('T', ' ').substring(0, 19);
          if (!logTime || logTime.length < 19) continue;

          const ins = await pool.query(
            'INSERT INTO hikvision_logs (device_id, employee_id, timestamp, event_type, person_type, created_at) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP) ON CONFLICT (device_id, employee_id, timestamp) DO NOTHING',
            [dev.id, employeeNo, logTime, eventType, personType]
          );
          if (ins.rowCount > 0) devSaved++;
        }
      }

      if (!unreachable) {
        grandFetched += devFetched;
        grandSaved += devSaved;
        console.log(`[OK] ${label}: ditarik ${devFetched} event, disimpan baru ${devSaved} baris.`);
      }
    }

    console.log(`SELESAI: total ditarik ${grandFetched} event, disimpan baru ${grandSaved} baris.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Backfill error:', err);
  process.exit(1);
});
