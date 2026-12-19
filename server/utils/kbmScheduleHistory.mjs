import { isDeepStrictEqual } from 'node:util';
import { getSchoolDate } from '../../src/utils/schoolDate.js';

export const scheduleVersionPrefix = 'kbm_version:';
export const parseStoredData = data => typeof data === 'string' ? JSON.parse(data) : data || {};

export async function seedKbmScheduleVersion(db) {
  const effectiveDate = getSchoolDate();
  await db.query(`
    INSERT INTO app_data (store_key, data)
    SELECT $1, jsonb_build_object(
      'effectiveDate', $2::text, 'savedAt', $3::text,
      'schedule', data::jsonb->'schedule', 'timeSlots', COALESCE(data::jsonb->'timeSlots', '{}'::jsonb)
    )::text
    FROM app_data WHERE store_key = 'main_store' AND jsonb_typeof(data::jsonb->'schedule') = 'array'
      AND NOT EXISTS (SELECT 1 FROM app_data WHERE store_key LIKE 'kbm_version:%')
    ON CONFLICT (store_key) DO NOTHING
  `, [scheduleVersionPrefix + effectiveDate, effectiveDate, new Date().toISOString()]);
}

export async function saveKbmScheduleVersion(client, previous, patch) {
  if (!Object.hasOwn(patch, 'schedule') && !Object.hasOwn(patch, 'timeSlots')) return;
  const schedule = patch.schedule ?? previous.schedule ?? [];
  const timeSlots = patch.timeSlots ?? previous.timeSlots ?? {};
  if (isDeepStrictEqual(schedule, previous.schedule) && isDeepStrictEqual(timeSlots, previous.timeSlots)) {
    const existing = await client.query("SELECT 1 FROM app_data WHERE store_key LIKE 'kbm_version:%' LIMIT 1");
    if (existing.rowCount) return;
  }
  const effectiveDate = getSchoolDate();
  await client.query(`
    INSERT INTO app_data (store_key, data) VALUES ($1, $2)
    ON CONFLICT (store_key) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP
  `, [scheduleVersionPrefix + effectiveDate, JSON.stringify({ effectiveDate, schedule, timeSlots, savedAt: new Date().toISOString() })]);
}

export async function loadKbmScheduleVersions(db, start, end) {
  const { rows } = await db.query(`
    SELECT data FROM app_data WHERE store_key BETWEEN $1 AND $2
    UNION ALL
    SELECT data FROM (
      SELECT data FROM app_data
      WHERE store_key >= $3 AND store_key < $1 ORDER BY store_key DESC LIMIT 1
    ) previous
  `, [scheduleVersionPrefix + start, scheduleVersionPrefix + end, scheduleVersionPrefix]);
  return rows.map(row => parseStoredData(row.data)).sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
}
