import { DEFAULT_SCHOOL_LAT, DEFAULT_SCHOOL_LNG, getSchoolLocation } from '../../src/utils/schoolLocation.js';
import {
  classifyBmkgWeather,
  classifySchoolWeather,
  selectActiveBmkgSlot,
} from '../../src/utils/schoolWeather.js';

export const DEFAULT_BMKG_ADM4 = '32.75.01.1003'; // Kelurahan Durenjaya, Kec. Bekasi Timur, Kota Bekasi
const CACHE_TTL_MS = 5 * 60 * 1000;
const STALE_FALLBACK_TTL_MS = 30 * 60 * 1000;
const FORCE_REFRESH_COOLDOWN_MS = 30 * 1000;
const OPEN_METEO_MAX_AGE_MS = 60 * 60 * 1000;

const weatherCache = new Map();

export function clearSchoolWeatherCache() {
  weatherCache.clear();
}

export function resolveBmkgAdm4(appSettings = {}, latitude = DEFAULT_SCHOOL_LAT, longitude = DEFAULT_SCHOOL_LNG) {
  const configured = String(appSettings?.bmkgAdm4 || '').trim();
  if (/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(configured)) {
    return configured;
  }
  const nearDefaultSchool =
    Math.abs(Number(latitude) - DEFAULT_SCHOOL_LAT) <= 0.15 &&
    Math.abs(Number(longitude) - DEFAULT_SCHOOL_LNG) <= 0.15;
  return nearDefaultSchool ? DEFAULT_BMKG_ADM4 : null;
}

const fetchJsonWithTimeout = async (fetchImpl, url, timeoutMs = 5000) => {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

export async function getSchoolWeather(payload = {}, options = {}) {
  const appSettings = payload?.appSettings ?? {};
  const schoolProfile = payload?.schoolProfile ?? appSettings?.schoolProfile;
  const { latitude, longitude } = getSchoolLocation(appSettings, schoolProfile);
  const adm4 = resolveBmkgAdm4(appSettings, latitude, longitude);
  const locationName = appSettings?.weatherCity || schoolProfile?.kota || 'Bekasi Timur';
  const now = typeof options.now === 'number' ? options.now : Date.now();
  const force = Boolean(options.force);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const useCache = !options.fetchImpl && typeof options.now !== 'number';
  const cacheKey = `${latitude}:${longitude}:${adm4 || 'none'}`;

  const cached = useCache ? weatherCache.get(cacheKey) : null;
  if (cached) {
    const age = now - cached.cachedAt;
    if (!force && age >= 0 && age < CACHE_TTL_MS) {
      return { ...cached.data, serverNow: now };
    }
    if (force && age >= 0 && age < FORCE_REFRESH_COOLDOWN_MS) {
      return { ...cached.data, serverNow: now };
    }
  }

  const openMeteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m&timezone=Asia%2FJakarta`;
  const bmkgUrl = adm4 ? `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${encodeURIComponent(adm4)}` : null;

  const [openMeteoResult, bmkgResult] = await Promise.allSettled([
    fetchJsonWithTimeout(fetchImpl, openMeteoUrl, 5000),
    bmkgUrl ? fetchJsonWithTimeout(fetchImpl, bmkgUrl, 5000) : Promise.resolve(null),
  ]);

  const bmkgSlot = bmkgResult.status === 'fulfilled' && bmkgResult.value
    ? selectActiveBmkgSlot(bmkgResult.value, now)
    : null;

  const current = openMeteoResult.status === 'fulfilled' ? openMeteoResult.value?.current : null;
  const openMeteoReadingAt = current?.time ? Date.parse(`${current.time}+07:00`) : NaN;
  const isOpenMeteoFresh = Boolean(current) && Number.isFinite(openMeteoReadingAt) && Math.abs(now - openMeteoReadingAt) <= OPEN_METEO_MAX_AGE_MS;

  let result = null;

  if (isOpenMeteoFresh) {
    const classification = classifySchoolWeather(current, now, { bmkgSlot });
    const precipitation = Math.max(0, Number(current.precipitation) || 0);
    const rain = Math.max(0, Number(current.rain) || 0);
    const showers = Math.max(0, Number(current.showers) || 0);
    const hasMeasurement = value => value != null && value !== '' && Number.isFinite(Number(value));
    const temp = hasMeasurement(current.temperature_2m) ? Math.round(Number(current.temperature_2m)) : bmkgSlot?.temp ?? null;
    const feelsLike = hasMeasurement(current.apparent_temperature) ? Math.round(Number(current.apparent_temperature)) : null;
    const humidity = hasMeasurement(current.relative_humidity_2m) ? Math.round(Number(current.relative_humidity_2m)) : bmkgSlot?.humidity ?? null;
    const windSpeed = hasMeasurement(current.wind_speed_10m) ? Number(Number(current.wind_speed_10m).toFixed(1)) : bmkgSlot?.windSpeed ?? null;
    const cloudCover = hasMeasurement(current.cloud_cover) ? Math.round(Number(current.cloud_cover)) : bmkgSlot?.cloudCover ?? null;

    result = {
      condition: classification.condition,
      intensityLabel: classification.label,
      isActualRain: classification.isRain,
      notify: classification.notify,
      temp,
      feelsLike,
      humidity,
      windSpeed,
      precipitation: Number(precipitation.toFixed(1)),
      rain: Number(rain.toFixed(1)),
      showers: Number(showers.toFixed(1)),
      cloudCover,
      weatherCode: Number(current.weather_code) || 0,
      readingAt: openMeteoReadingAt,
      lastUpdated: String(current.time || '').slice(11, 16) || null,
      serverNow: now,
      isFresh: true,
      source: bmkgSlot ? 'open-meteo+bmkg' : 'open-meteo',
      sourceLabel: bmkgSlot ? 'Open-Meteo & BMKG Resmi' : 'Open-Meteo',
      locationName,
      lat: latitude,
      lng: longitude,
      bmkg: bmkgSlot,
    };
  } else if (bmkgSlot) {
    const classification = classifyBmkgWeather(bmkgSlot, now);
    result = {
      condition: classification.condition,
      intensityLabel: classification.label,
      isActualRain: classification.isRain,
      notify: classification.notify,
      temp: bmkgSlot.temp,
      feelsLike: null,
      humidity: bmkgSlot.humidity,
      windSpeed: bmkgSlot.windSpeed,
      precipitation: null,
      rain: null,
      showers: null,
      cloudCover: bmkgSlot.cloudCover,
      weatherCode: bmkgSlot.code,
      readingAt: bmkgSlot.readingAt,
      lastUpdated: bmkgSlot.timeLabel,
      serverNow: now,
      isFresh: true,
      source: 'bmkg',
      sourceLabel: 'BMKG Resmi',
      locationName,
      lat: latitude,
      lng: longitude,
      bmkg: bmkgSlot,
    };
  }

  if (result) {
    if (useCache) {
      weatherCache.set(cacheKey, { cachedAt: now, data: result });
    }
    return result;
  }

  if (cached && now - cached.cachedAt <= STALE_FALLBACK_TTL_MS) {
    return { ...cached.data, serverNow: now, isFresh: true };
  }

  throw new Error('Weather providers unavailable');
}
