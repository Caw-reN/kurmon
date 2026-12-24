import { getSchoolPrayerTimes } from '../utils/schoolPrayerTimes.mjs';
import { getSchoolWeather } from '../utils/schoolWeatherService.mjs';

export async function handleSettingsRoutes(req, res, url, ctx) {
  const {
    dbPool,
    send,
    sendDatabaseError,
    requireAuthenticated,
    getSession,
    readJsonBody,
    isAdminRole,
    readMainPayload
  } = ctx;

  if (req.method === 'GET' && url.pathname === '/api/settings/school-weather') {
    const force = url.searchParams.get('refresh') === '1';
    try {
      const data = await getSchoolWeather(await readMainPayload(), { force });
      send(req, res, 200, { ok: true, data });
    } catch {
      send(req, res, 503, { ok: false, error: 'Informasi cuaca sekolah sementara tidak tersedia.' });
    }
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/settings/school-prayer-times') {
    const day = url.searchParams.get('day') ?? 'today';
    if (!['today', 'tomorrow', 'week'].includes(day)) {
      send(req, res, 400, { ok: false, error: 'Pilihan periode jadwal salat tidak valid.' });
      return true;
    }
    try {
      const data = await getSchoolPrayerTimes(await readMainPayload(), new Date(), day);
      send(req, res, 200, { ok: true, data });
    } catch {
      send(req, res, 503, { ok: false, error: 'Jadwal salat sekolah sementara tidak tersedia.' });
    }
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/settings/national-holidays") {
    const session = requireAuthenticated(req, res);
    if (!session) return true;
    const role = String(session?.role || '').toLowerCase();
    const subrole = String(session?.subrole || '').toLowerCase();
    const division = String(session?.division || '').toLowerCase();
    const isAuthorized = isAdminRole(role) || ['admin', 'superadmin', 'kepsek', 'waka', 'waka_kurikulum', 'kurikulum'].includes(role) || subrole.includes('kurikulum') || division.includes('kurikulum');
    if (!isAuthorized) {
      send(req, res, 403, { ok: false, error: "Hanya pengelola kurikulum yang dapat menarik libur nasional." });
      return true;
    }

    const year = Number(url.searchParams.get('year'));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      send(req, res, 400, { ok: false, error: "Tahun libur nasional tidak valid." });
      return true;
    }

    const sources = [
      `https://indonesian-holidays.ahrulsyamil.com/holidays/${year}`,
      `https://indonesia-holiday-api.vercel.app/api/${year}`,
      `https://nagerholidays.com/api/v4/Holidays/ID/${year}`,
      `https://date.nager.at/api/v3/PublicHolidays/${year}/ID`
    ];
    let holidays = null;
    let usedSource = '';
    let lastError = null;
    for (const source of sources) {
      try {
        const response = await fetch(source, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        const list = Array.isArray(payload) ? payload : (payload?.holidays || payload?.data || []);
        if (!Array.isArray(list) || list.length === 0) throw new Error('Data libur kosong');
        holidays = list;
        usedSource = source;
        break;
      } catch (error) {
        lastError = error;
      }
    }

    if (!holidays) {
      send(req, res, 502, { ok: false, error: `Sumber libur nasional tidak dapat diakses: ${lastError?.message || 'tidak diketahui'}` });
      return true;
    }

    const normalized = holidays
      .map((item) => {
        const date = String(item?.date || item?.holiday_date || '').slice(0, 10);
        const title = String(item?.localName || item?.name || item?.title || item?.holiday_name || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return null;
        return {
          id: `national-${date}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 36)}`,
          title,
          dateStart: date,
          dateEnd: date,
          categoryId: 'cal-national',
          description: `${item?.type === 'joint_leave' || item?.is_joint_holiday ? 'Cuti bersama' : 'Libur nasional'} Indonesia ${year}. Verifikasi akhir mengikuti SKB pemerintah yang berlaku.`,
          eventType: 'holiday',
          isHoliday: true,
          exemptJournal: true,
          exemptAbsensi: true,
          applicableClasses: 'Semua',
          attendanceRemark: title,
          source: 'national-holiday-api',
          sourceYear: year
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.dateStart.localeCompare(b.dateStart));

    send(req, res, 200, { ok: true, data: normalized, year, source: usedSource, advisory: 'Cocokkan dengan SKB pemerintah karena cuti bersama dapat berubah.' });
    return true;
  }

  const parseAppData = (raw, fallback) => {
    if (!raw) return fallback;
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch { return fallback; }
  };

  if (req.method === "GET" && url.pathname === "/api/settings/pkl") {
    if (!requireAuthenticated(req, res)) return true;
    try {
      const { rows } = await dbPool.query("SELECT data FROM app_data WHERE store_key = 'pkl_settings'");
      const pklSettings = rows.length > 0 ? parseAppData(rows[0].data, { eligibleClass: "XII" }) : { eligibleClass: "XII" };
      send(req, res, 200, { ok: true, data: pklSettings });
    } catch (err) {
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if ((req.method === "PUT" || req.method === "POST") && url.pathname === "/api/settings/pkl") {
    const session = getSession(req);
    const role = String(session?.role || '').toLowerCase().trim();
    const subrole = String(session?.subrole || '').toLowerCase().trim();
    const division = String(session?.division || '').toLowerCase().trim();
    const isHubinWriter = (
      ['waka_hubin', 'hubin', 'sekretaris_hubin'].includes(role) ||
      ['waka_hubin', 'sekretaris_hubin', 'hubin'].includes(subrole) ||
      (role === 'waka' && division === 'hubin') ||
      (Boolean(session?.isHubin) && role !== 'anggota_hubin' && subrole !== 'anggota_hubin')
    );
    const isAuthorized = Boolean(session) && role !== 'kepsek' && role !== 'kaprog' && role !== 'anggota_hubin' && subrole !== 'anggota_hubin' && (
      isAdminRole(role) ||
      ['admin', 'superadmin', 'super_admin'].includes(role) ||
      isHubinWriter
    );
    if (!isAuthorized) {
      send(req, res, 403, { ok: false, error: "Hanya Admin/Tim Hubin yang dapat mengubah pengaturan PKL" });
      return true;
    }
    const body = await readJsonBody(req);
    if (body.startDate && body.endDate && String(body.endDate).slice(0, 10) < String(body.startDate).slice(0, 10)) {
      send(req, res, 400, { ok: false, error: "Tanggal selesai PKL tidak boleh lebih awal dari tanggal mulai." });
      return true;
    }
    try {
      const patch = {
        ...body,
        updated_at: new Date().toISOString()
      };
      const { rows } = await dbPool.query(`
        INSERT INTO app_data (store_key, data)
        VALUES ('pkl_settings', ('{"eligibleClass":"XII"}'::jsonb || $1::jsonb)::text)
        ON CONFLICT (store_key) DO UPDATE
        SET data = (COALESCE(app_data.data::jsonb, '{}'::jsonb) || $1::jsonb)::text
        RETURNING data
      `, [JSON.stringify(patch)]);
      const updated = parseAppData(rows[0].data, patch);

      // Jika syncToStudents dicentang dan startDate/endDate diisi, perbarui tabel pkl_students
      let syncedCount = 0;
      if (body.syncToStudents && (body.startDate || body.endDate)) {
        const updateRes = await dbPool.query(`
          UPDATE pkl_students 
          SET start_date = COALESCE($1::date, start_date), 
              end_date = COALESCE($2::date, end_date)
          WHERE location_id IS NOT NULL OR teacher_code IS NOT NULL
        `, [body.startDate || null, body.endDate || null]).catch(e => {
          console.warn('[PKL Settings] Gagal sync ke pkl_students:', e.message);
          return { rowCount: 0 };
        });
        syncedCount = updateRes?.rowCount || 0;
      }

      // Bersihkan cache matrix agar laporan kehadiran langsung terupdate
      if (global._matrixCache) {
        global._matrixCache = {};
      }

      send(req, res, 200, { ok: true, data: updated, syncedCount });
    } catch (err) {
      sendDatabaseError(req, res, err);
    }
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/settings/feature") {
    try {
      const payload = await readMainPayload();
      send(req, res, 200, { ok: true, data: payload?.featureSettings || {} });
    } catch (error) {
      sendDatabaseError(req, res, error);
    }
    return true;
  }

  if (req.method === "PUT" && url.pathname === "/api/settings/feature") {
    const session = getSession(req);
    if (!isAdminRole(session?.role)) {
      send(req, res, 403, { ok: false, error: "Hanya admin" });
      return true;
    }
    const body = await readJsonBody(req);

    // FE-MINOR-D FIX: Whitelist tipe nilai — featureSettings hanya boleh berisi boolean
    // dengan key yang valid secara alphanumeric. Ini mencegah admin menyimpan HTML/script
    // sembarangan ke dalam featureSettings yang bisa disuntikkan ke store global.
    const safeFeatureSettings = {};
    for (const [key, val] of Object.entries(body || {})) {
      if (typeof val === 'boolean' && /^[a-zA-Z][a-zA-Z0-9_]{0,60}$/.test(key)) {
        safeFeatureSettings[key] = val;
      }
    }

    try {
      await readMainPayload();
      const result = await dbPool.query(`
        INSERT INTO app_data (store_key, data) VALUES ('main_store', $1)
        ON CONFLICT (store_key) DO UPDATE SET
          data = jsonb_set(
            COALESCE(app_data.data::jsonb, '{}'::jsonb),
            '{featureSettings}',
            COALESCE(app_data.data::jsonb -> 'featureSettings', '{}'::jsonb) || $2::jsonb,
            true
          )::text,
          updated_at = CURRENT_TIMESTAMP
        RETURNING data
      `, [JSON.stringify({ featureSettings: safeFeatureSettings }), JSON.stringify(safeFeatureSettings)]);
      const saved = result.rows[0]?.data;
      const payload = typeof saved === 'string' ? JSON.parse(saved) : saved;
      send(req, res, 200, { ok: true, data: payload?.featureSettings || safeFeatureSettings });
    } catch (error) {
      sendDatabaseError(req, res, error);
    }
    return true;
  }

  return false;
}
