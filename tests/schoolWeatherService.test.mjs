import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  classifyBmkgWeather,
  classifySchoolWeather,
  isWeatherDetailsFresh,
  selectActiveBmkgSlot,
} from '../src/utils/schoolWeather.js';
import {
  DEFAULT_BMKG_ADM4,
  getSchoolWeather,
  resolveBmkgAdm4,
} from '../server/utils/schoolWeatherService.mjs';

const now = Date.parse('2026-12-24T14:40:00+07:00');

const sampleBmkgPayload = {
  lokasi: {
    adm4: '32.75.01.1003',
    desa: 'Durenjaya',
    kecamatan: 'Bekasi Timur',
    kotkab: 'Kota Bekasi',
  },
  data: [
    {
      cuaca: [
        [
          {
            local_datetime: '2026-12-24 12:00:00',
            t: 30,
            hu: 75,
            tcc: 85,
            ws: 5.1,
            weather: 3,
            weather_desc: 'Berawan',
          },
          {
            local_datetime: '2026-12-24 15:00:00',
            t: 28,
            hu: 83,
            tcc: 100,
            ws: 6.2,
            weather: 61,
            weather_desc: 'Hujan Ringan',
          },
        ],
      ],
    },
  ],
};

test('selectActiveBmkgSlot picks the closest slot within active window', () => {
  const slot = selectActiveBmkgSlot(sampleBmkgPayload, now);
  assert.ok(slot);
  assert.equal(slot.timeLabel, '15:00');
  assert.equal(slot.desc, 'Hujan Ringan');
  assert.equal(slot.temp, 28);
  assert.equal(slot.humidity, 83);
  assert.equal(slot.isRain, true);
  assert.equal(slot.lokasi, 'Durenjaya, Bekasi Timur, Kota Bekasi');
});

test('classifyBmkgWeather maps rain, storm, cloudy, and night slots accurately', () => {
  assert.deepEqual(
    classifyBmkgWeather({ code: 61, desc: 'Hujan Ringan', temp: 28, cloudCover: 100 }, now),
    { condition: 'hujan_ringan', label: 'Hujan Ringan', isRain: true, notify: false }
  );
  assert.deepEqual(
    classifyBmkgWeather({ code: 95, desc: 'Hujan Petir', temp: 26, cloudCover: 100 }, now),
    { condition: 'badai', label: 'Hujan Petir', isRain: true, notify: true }
  );
  assert.equal(
    classifyBmkgWeather({ code: 3, desc: 'Berawan', temp: 29, cloudCover: 75 }, now).condition,
    'berawan'
  );
  const nightNow = Date.parse('2026-12-24T20:15:00+07:00');
  assert.equal(
    classifyBmkgWeather({ code: 3, desc: 'Berawan', temp: 26, cloudCover: 80 }, nightNow).condition,
    'malam'
  );
});

test('classifySchoolWeather confirms light rain at 0.1 mm when BMKG agrees', () => {
  const lightRainCurrent = {
    time: '2026-12-24T14:30',
    is_day: 1,
    precipitation: 0.12,
    weather_code: 53,
    cloud_cover: 100,
    temperature_2m: 27.4,
  };
  const bmkgSlot = selectActiveBmkgSlot(sampleBmkgPayload, now);
  assert.equal(classifySchoolWeather(lightRainCurrent, now).isRain, false);
  const fused = classifySchoolWeather(lightRainCurrent, now, { bmkgSlot });
  assert.equal(fused.isRain, true);
  assert.equal(fused.condition, 'hujan_ringan');
});

test('isWeatherDetailsFresh stays resilient when client clock is skewed', () => {
  const readingAt = Date.parse('2026-12-24T14:30:00+07:00');
  const skewedClientNow = Date.parse('2026-12-24T21:00:00+07:00'); // +6h client clock drift
  const details = {
    source: 'open-meteo+bmkg',
    readingAt,
    serverNow: now,
    fetchedAt: skewedClientNow - 2 * 60 * 1000, // fetched 2 minutes ago on skewed device
    isFresh: true,
  };
  assert.equal(isWeatherDetailsFresh(details, skewedClientNow), true);
  assert.equal(isWeatherDetailsFresh({ ...details, fetchedAt: skewedClientNow - 90 * 60 * 1000 }, skewedClientNow), false);
});

test('resolveBmkgAdm4 defaults to Durenjaya Bekasi Timur only near default school', () => {
  assert.equal(resolveBmkgAdm4({}, -6.2328, 107.0292), DEFAULT_BMKG_ADM4);
  assert.equal(resolveBmkgAdm4({ bmkgAdm4: '31.71.01.1001' }, -6.17, 106.82), '31.71.01.1001');
  assert.equal(resolveBmkgAdm4({}, -7.2575, 112.7521), null);
});

test('getSchoolWeather fuses Open-Meteo and BMKG, and falls back cleanly to BMKG', async () => {
  const openMeteoResponse = {
    current: {
      time: '2026-12-24T14:30',
      is_day: 1,
      temperature_2m: 27.4,
      apparent_temperature: 33.1,
      relative_humidity_2m: 89,
      precipitation: 0.23,
      rain: 0.23,
      showers: 0,
      weather_code: 53,
      cloud_cover: 100,
      wind_speed_10m: 5.3,
    },
  };

  const fused = await getSchoolWeather(
    { appSettings: { weatherCity: 'Bekasi Timur' } },
    {
      now,
      fetchImpl: async (url) => ({
        ok: true,
        status: 200,
        json: async () => (url.includes('bmkg.go.id') ? sampleBmkgPayload : openMeteoResponse),
      }),
    }
  );
  assert.equal(fused.source, 'open-meteo+bmkg');
  assert.equal(fused.sourceLabel, 'Open-Meteo & BMKG Resmi');
  assert.equal(fused.condition, 'hujan_ringan');
  assert.equal(fused.temp, 27);
  assert.equal(fused.feelsLike, 33);
  assert.equal(fused.bmkg?.desc, 'Hujan Ringan');
  assert.equal(fused.isFresh, true);

  const bmkgOnly = await getSchoolWeather(
    { appSettings: { weatherCity: 'Bekasi Timur' } },
    {
      now,
      fetchImpl: async (url) => {
        if (url.includes('open-meteo.com')) throw new Error('timeout');
        return { ok: true, status: 200, json: async () => sampleBmkgPayload };
      },
    }
  );
  assert.equal(bmkgOnly.source, 'bmkg');
  assert.equal(bmkgOnly.sourceLabel, 'BMKG Resmi');
  assert.equal(bmkgOnly.condition, 'hujan_ringan');
  assert.equal(bmkgOnly.temp, 28);
  assert.equal(bmkgOnly.humidity, 83);
  assert.equal(bmkgOnly.isFresh, true);
});

test('LandingPage weather integration avoids known regressions', () => {
  const src = fs.readFileSync('src/pages/LandingPage.jsx', 'utf8');
  assert.match(src, /getSchoolLocation\(appSettings\)/);
  assert.match(src, /\/api\/settings\/school-weather/);
  assert.match(src, /if \(rawWeather === 'cloudy'\) return 'berawan';/);
  assert.doesNotMatch(src, /handleCycleWeather/);
  assert.doesNotMatch(src, /\bfetchpriority=/);
});
