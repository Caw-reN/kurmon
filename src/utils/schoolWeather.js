const RAIN_CODES = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99]);
const STORM_CODES = new Set([95, 96, 99]);
const BMKG_RAIN_CODES = new Set([60, 61, 63, 65, 80, 95, 97]);
const BMKG_STORM_CODES = new Set([95, 97]);

const OPEN_METEO_MAX_AGE_MS = 60 * 60 * 1000;
const BMKG_MAX_AGE_MS = 3.5 * 60 * 60 * 1000;

const parseWeatherNumber = (value) => {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export const isBmkgRainSlot = (slot) => {
  if (!slot) return false;
  const code = Number(slot.code ?? slot.weather);
  const desc = String(slot.desc ?? slot.weather_desc ?? '').toLowerCase();
  return BMKG_RAIN_CODES.has(code) || desc.includes('hujan') || desc.includes('petir');
};

export const isBmkgStormSlot = (slot) => {
  if (!slot) return false;
  const code = Number(slot.code ?? slot.weather);
  const desc = String(slot.desc ?? slot.weather_desc ?? '').toLowerCase();
  return BMKG_STORM_CODES.has(code) || desc.includes('petir');
};

export const parseBmkgSlotTimestamp = (slot) => {
  if (!slot) return NaN;
  const local = String(slot.local_datetime ?? slot.localDatetime ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(local)) {
    const iso = local.replace(' ', 'T');
    return Date.parse(iso.length === 16 ? `${iso}:00+07:00` : `${iso}+07:00`);
  }
  const dt = String(slot.datetime ?? '').trim();
  return dt ? Date.parse(dt) : NaN;
};

export const selectActiveBmkgSlot = (payload, now = Date.now()) => {
  const entry = Array.isArray(payload?.data) ? payload.data[0] : payload?.data;
  const groups = entry?.cuaca;
  if (!Array.isArray(groups)) return null;

  const slots = groups
    .flat()
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({ item, ts: parseBmkgSlotTimestamp(item) }))
    .filter(({ ts }) => Number.isFinite(ts));

  if (slots.length === 0) return null;

  let best = null;
  let bestDiff = Infinity;
  for (const candidate of slots) {
    const diff = Math.abs(candidate.ts - now);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = candidate;
    }
  }

  if (!best || bestDiff > BMKG_MAX_AGE_MS) return null;

  const { item, ts } = best;
  const lokasiInfo = payload?.lokasi || entry?.lokasi || {};
  const lokasiParts = [lokasiInfo.desa, lokasiInfo.kecamatan, lokasiInfo.kotkab].filter(Boolean);
  const code = Number(item.weather);
  const desc = String(item.weather_desc || '').trim();
  const localDatetime = String(item.local_datetime || '').trim();
  const timeLabel = localDatetime.length >= 16 ? localDatetime.slice(11, 16) : null;
  const temp = parseWeatherNumber(item.t);
  const humidity = parseWeatherNumber(item.hu);
  const windSpeed = parseWeatherNumber(item.ws);
  const cloudCover = parseWeatherNumber(item.tcc);

  return {
    lokasi: lokasiParts.join(', ') || 'Durenjaya, Bekasi Timur, Kota Bekasi',
    adm4: String(lokasiInfo.adm4 || '').trim() || null,
    code: Number.isFinite(code) ? code : 0,
    desc: desc || 'Berawan',
    temp: temp === null ? null : Math.round(temp),
    humidity: humidity === null ? null : Math.round(humidity),
    windSpeed: windSpeed === null ? null : Number(windSpeed.toFixed(1)),
    cloudCover: cloudCover === null ? null : Math.round(cloudCover),
    localDatetime: localDatetime || null,
    timeLabel,
    readingAt: ts,
    isRain: isBmkgRainSlot({ code, desc }),
    isStorm: isBmkgStormSlot({ code, desc }),
  };
};

export const classifyBmkgWeather = (slot, now = Date.now()) => {
  const code = Number(slot?.code ?? slot?.weather) || 0;
  const desc = String(slot?.desc ?? slot?.weather_desc ?? '').trim();
  const lower = desc.toLowerCase();
  const clouds = Number(slot?.cloudCover ?? slot?.tcc) || 0;
  const temp = Number(slot?.temp ?? slot?.t) || 0;

  if (isBmkgStormSlot({ code, desc })) {
    return { condition: 'badai', label: desc || 'Hujan disertai petir', isRain: true, notify: true };
  }
  if (code === 63 || code === 65 || lower.includes('lebat')) {
    return { condition: 'hujan_lebat', label: desc || 'Hujan lebat', isRain: true, notify: true };
  }
  if (isBmkgRainSlot({ code, desc })) {
    return { condition: 'hujan_ringan', label: desc || 'Hujan ringan', isRain: true, notify: false };
  }

  const hour = Number(new Date(now).toLocaleString('en-US', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false }));
  const isDay = hour >= 6 && hour < 18;
  if (!isDay) {
    return { condition: 'malam', label: clouds >= 65 ? 'Malam berawan' : 'Malam cerah', isRain: false, notify: false };
  }
  if (temp >= 32 && clouds < 40) {
    return { condition: 'terik', label: 'Panas terik', isRain: false, notify: false };
  }
  if (clouds >= 65 || [3, 4, 5, 10, 45].includes(code) || lower.includes('berawan') || lower.includes('mendung') || lower.includes('kabut')) {
    return { condition: 'berawan', label: desc || (clouds >= 80 ? 'Mendung' : 'Berawan'), isRain: false, notify: false };
  }
  return { condition: 'cerah', label: desc || (clouds >= 30 ? 'Cerah berawan' : 'Cerah'), isRain: false, notify: false };
};

// Open-Meteo current precipitation is a preceding 15-minute total, not mm/hour.
export const classifySchoolWeather = (current, now = Date.now(), options = {}) => {
  const precipitation = Math.max(0, Number(current?.precipitation) || 0);
  const code = Number(current?.weather_code) || 0;
  const readingTime = Date.parse(`${current?.time || ''}+07:00`);
  const isFresh = Number.isFinite(readingTime) && Math.abs(now - readingTime) <= OPEN_METEO_MAX_AGE_MS;
  const bmkgSlot = options?.bmkgSlot || null;
  const bmkgConfirmsRain = isBmkgRainSlot(bmkgSlot);
  const hasRainSignal = RAIN_CODES.has(code) && (precipitation >= 0.2 || (bmkgConfirmsRain && precipitation >= 0.1));
  const isRain = isFresh && (hasRainSignal || precipitation >= 1.5);

  if (isRain) {
    if ((STORM_CODES.has(code) && precipitation >= 0.5) || (STORM_CODES.has(code) && isBmkgStormSlot(bmkgSlot))) {
      return { condition: 'badai', label: 'Hujan disertai petir', isRain: true, notify: true };
    }
    if (precipitation >= 2 || [65, 82].includes(code)) {
      return { condition: 'hujan_lebat', label: 'Hujan lebat', isRain: true, notify: true };
    }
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

export const isWeatherDetailsFresh = (details, now = Date.now()) => {
  if (!details || details.isFresh === false) return false;
  const maxAgeMs = details.source === 'bmkg' ? BMKG_MAX_AGE_MS : OPEN_METEO_MAX_AGE_MS;

  if (Number.isFinite(details.serverNow) && Number.isFinite(details.fetchedAt)) {
    const clientCacheFresh = Math.abs(now - details.fetchedAt) <= OPEN_METEO_MAX_AGE_MS;
    const serverReadingFresh = Number.isFinite(details.readingAt)
      && Math.abs(details.serverNow - details.readingAt) <= maxAgeMs;
    return clientCacheFresh && serverReadingFresh;
  }

  return Number.isFinite(details.readingAt) && Math.abs(now - details.readingAt) <= maxAgeMs;
};
