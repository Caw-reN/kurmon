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
  const date = day === 'tomorrow' ? tomorrow : today;
  const key = day === 'tomorrow' ? tomorrowKey : todayKey;
  for (const cachedKey of timetableCache.keys()) {
    if (cachedKey !== todayKey && cachedKey !== tomorrowKey) timetableCache.delete(cachedKey);
  }
  if (!timetableCache.has(key)) {
    const apiDate = date.split('-').reverse().join('-');
    const url = new URL(`https://api.aladhan.com/v1/timings/${apiDate}`);
    url.search = new URLSearchParams({ latitude, longitude, method: '20', timezonestring: TIME_ZONE });

    const request = (async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!response.ok) throw new Error('Prayer timetable provider unavailable');
      const { data } = await response.json();
      if (data?.date?.gregorian?.date !== apiDate || data?.meta?.timezone !== TIME_ZONE) {
        throw new Error('Unexpected prayer timetable date or time zone');
      }
      const times = Object.fromEntries(PRAYERS.map(prayer => [prayer, data?.timings?.[prayer]]));
      if (Object.values(times).some(time => typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))) {
        throw new Error('Incomplete prayer timetable');
      }
      return { date, timeZone: TIME_ZONE, times };
    })();
    timetableCache.set(key, request);
    request.catch(() => {
      if (timetableCache.get(key) === request) timetableCache.delete(key);
    });
  }
  const location = payload?.schoolProfile?.kota || payload?.appSettings?.schoolProfile?.kota || 'Bekasi Timur';
  return { ...await timetableCache.get(key), location };
}
