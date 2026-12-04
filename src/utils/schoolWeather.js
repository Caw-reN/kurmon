const RAIN_CODES = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99]);
const STORM_CODES = new Set([95, 96, 99]);

// Open-Meteo current precipitation is a preceding 15-minute total, not mm/hour.
export const classifySchoolWeather = (current, now = Date.now()) => {
  const precipitation = Math.max(0, Number(current?.precipitation) || 0);
  const code = Number(current?.weather_code) || 0;
  const readingTime = Date.parse(`${current?.time || ''}+07:00`);
  const isFresh = Number.isFinite(readingTime) && Math.abs(now - readingTime) <= 60 * 60 * 1000;
  const hasRainSignal = RAIN_CODES.has(code) && precipitation >= 0.2;
  const isRain = isFresh && (hasRainSignal || precipitation >= 1.5);

  if (isRain) {
    if (STORM_CODES.has(code) && precipitation >= 0.5) return { condition: 'badai', label: 'Hujan disertai petir', isRain: true, notify: true };
    if (precipitation >= 2 || [65, 82].includes(code)) return { condition: 'hujan_lebat', label: 'Hujan lebat', isRain: true, notify: true };
    return { condition: 'hujan_ringan', label: precipitation >= 0.8 ? 'Hujan sedang' : 'Hujan ringan', isRain: true, notify: false };
  }

  const hour = new Date(now).toLocaleString('en-US', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false });
  const isDay = current?.is_day === 1 || (current?.is_day == null && Number(hour) >= 6 && Number(hour) < 18);
  const clouds = Number(current?.cloud_cover) || 0;
  const temp = Number(current?.temperature_2m) || 0;
  if (!isDay) return { condition: 'malam', label: clouds >= 65 ? 'Malam berawan' : 'Malam cerah', isRain: false, notify: false };
  if (temp >= 32 && clouds < 40) return { condition: 'terik', label: 'Panas terik', isRain: false, notify: false };
  if (clouds >= 65) return { condition: 'berawan', label: clouds >= 80 ? 'Mendung' : 'Berawan', isRain: false, notify: false };
  return { condition: 'cerah', label: clouds >= 30 ? 'Cerah berawan' : 'Cerah', isRain: false, notify: false };
};
