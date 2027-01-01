import { getSchoolDate } from '../../src/utils/schoolDate.js';
import { getSchoolLocation } from '../../src/utils/schoolLocation.js';

const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const TIME_ZONE = 'Asia/Jakarta';
const timetableCache = new Map();

export async function getSchoolPrayerTimes(payload, now = new Date(), day = 'today') {
  const { latitude, longitude } = getSchoolLocation(payload?.appSettings ?? {}, payload?.schoolProfile ?? payload?.appSettings?.schoolProfile);
  const today = getSchoolDate(now);
  const tomorrow = getSchoolDate(new Date(now.getTime() + 86_400_000));
  const todayKey = `${today}:${latitude}:${longitude}`;
  const tomorrowKey = `${tomorrow}:${latitude}:${longitude}`;
  const weekKey = `${todayKey}:week`;
  const date = day === 'tomorrow' ? tomorrow : today;
  const key = day === 'week' ? weekKey : day === 'tomorrow' ? tomorrowKey : todayKey;
  for (const cachedKey of timetableCache.keys()) {
    if (cachedKey !== todayKey && cachedKey !== tomorrowKey && cachedKey !== weekKey) timetableCache.delete(cachedKey);
  }
  if (!timetableCache.has(key)) {
    const fetchTimetable = async path => {
      const url = new URL(`https://api.aladhan.com/v1/${path}`);
      url.search = new URLSearchParams({ latitude, longitude, method: '20', timezonestring: TIME_ZONE });
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
          if (!response.ok) throw new Error('Prayer timetable provider unavailable');
          const { data } = await response.json();
          return data;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('Prayer timetable provider unavailable');
    };
    const parseDay = (data, date) => {
      const apiDate = date.split('-').reverse().join('-');
      if (data?.date?.gregorian?.date !== apiDate || data?.meta?.timezone !== TIME_ZONE) {
        throw new Error('Unexpected prayer timetable date or time zone');
      }
      const times = Object.fromEntries(PRAYERS.map(prayer => [
        prayer, String(data?.timings?.[prayer] ?? '').replace(/ \(WIB\)$/, ''),
      ]));
      if (Object.values(times).some(time => typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))) {
        throw new Error('Incomplete prayer timetable');
      }
      return { date, times };
    };
    const request = (async () => {
      if (day === 'week') {
        const dates = Array.from({ length: 7 }, (_, index) => getSchoolDate(new Date(now.getTime() + index * 86_400_000)));
        const months = [...new Set(dates.map(value => value.slice(0, 7)))];
        const calendars = await Promise.all(months.map(month => fetchTimetable(`calendar/${month.replace('-', '/')}`)));
        const records = new Map(calendars.flat().map(entry => [entry?.date?.gregorian?.date, entry]));
        const days = dates.map(value => parseDay(records.get(value.split('-').reverse().join('-')), value));
        return { date, timeZone: TIME_ZONE, days };
      }
      const data = await fetchTimetable(`timings/${date.split('-').reverse().join('-')}`);
      return { ...parseDay(data, date), timeZone: TIME_ZONE };
    })();
    timetableCache.set(key, request);
    request.catch(() => {
      if (timetableCache.get(key) === request) timetableCache.delete(key);
    });
  }
  const location = payload?.schoolProfile?.kota || payload?.appSettings?.schoolProfile?.kota || 'Bekasi Timur';
  return { ...await timetableCache.get(key), location };
}
