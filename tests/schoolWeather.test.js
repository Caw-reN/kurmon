import test from 'node:test';
import assert from 'node:assert/strict';
import { classifySchoolWeather } from '../src/utils/schoolWeather.js';

const now = Date.parse('2026-12-04T10:20:00+07:00');
const current = (overrides = {}) => ({
  time: '2026-12-04T10:15', is_day: 1, precipitation: 0,
  weather_code: 1, cloud_cover: 30, temperature_2m: 29, ...overrides,
});

test('moderate modeled rain is displayed without a browser alert', () => {
  const result = classifySchoolWeather(current({ precipitation: 1.3, weather_code: 63 }), now);
  assert.deepEqual(result, { condition: 'hujan_ringan', label: 'Hujan sedang', isRain: true, notify: false });
});

test('heavy rain and thunderstorms warrant a browser alert', () => {
  assert.equal(classifySchoolWeather(current({ precipitation: 2.1, weather_code: 65 }), now).notify, true);
  assert.equal(classifySchoolWeather(current({ precipitation: 0.6, weather_code: 95 }), now).condition, 'badai');
});

test('weak signals and stale model readings do not report current rain', () => {
  assert.equal(classifySchoolWeather(current({ precipitation: 0.1, weather_code: 63 }), now).isRain, false);
  assert.equal(classifySchoolWeather(current({ precipitation: 1.3, weather_code: 1 }), now).isRain, false);
  assert.equal(classifySchoolWeather(current({ time: '2026-12-04T08:00', precipitation: 3, weather_code: 82 }), now).isRain, false);
});
