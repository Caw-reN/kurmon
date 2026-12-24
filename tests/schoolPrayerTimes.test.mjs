import assert from 'node:assert/strict';
import test from 'node:test';
import { getSchoolPrayerTimes } from '../server/utils/schoolPrayerTimes.mjs';
import { getSchoolLocation, DEFAULT_SCHOOL_LAT, DEFAULT_SCHOOL_LNG } from '../src/utils/schoolLocation.js';
import { getPrayerPreferenceKey } from '../src/utils/prayerPreferences.js';

test('the legacy Admin Utama session can display the prayer consent prompt', () => {
  assert.equal(getPrayerPreferenceKey({ role: 'admin', name: 'Admin Utama' }), 'school-prayer-schedule:staff:admin');
  assert.equal(getPrayerPreferenceKey({ role: 'admin', username: ' ADMIN ' }), 'school-prayer-schedule:staff:admin');
  assert.notEqual(getPrayerPreferenceKey({ role: 'siswa', nis: '100' }), getPrayerPreferenceKey({ role: 'guru', code: '100' }));
  assert.equal(getPrayerPreferenceKey(null), null);
});

test('school prayer timetable uses a complete configured coordinate pair or campus defaults', () => {
  assert.deepEqual(getSchoolLocation({ schoolLat: '', schoolLng: 107 }, { lat: '-6.4', lng: '106.8' }), {
    latitude: -6.4, longitude: 106.8,
  });
  assert.deepEqual(getSchoolLocation({ schoolLat: 0, schoolLng: 0 }), {
    latitude: DEFAULT_SCHOOL_LAT, longitude: DEFAULT_SCHOOL_LNG,
  });
});

test('school prayer timetable rolls over at Jakarta midnight and retries an invalid response', async t => {
  const times = { Fajr: '04:11', Dhuhr: '11:51', Asr: '15:18', Maghrib: '18:05', Isha: '19:22' };
  let invalid = false;
  const fetchMock = t.mock.method(globalThis, 'fetch', async url => ({
    ok: true,
    json: async () => ({
      data: {
        date: { gregorian: { date: url.pathname.split('/').at(-1) } },
        meta: { timezone: 'Asia/Jakarta' },
        timings: invalid ? { ...times, Fajr: '25:12' } : times,
      },
    }),
  }));

  const before = new Date('2026-12-23T16:59:59Z');
  const after = new Date('2026-12-23T17:00:00Z');
  const first = await Promise.all([getSchoolPrayerTimes(null, before), getSchoolPrayerTimes(null, before)]);
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.equal(first[0].date, '2026-12-23');
  assert.deepEqual(first[1].times, times);
  assert.equal(fetchMock.mock.calls[0].arguments[0].searchParams.get('method'), '20');

  invalid = true;
  await assert.rejects(getSchoolPrayerTimes(null, after), /Incomplete prayer timetable/);
  invalid = false;
  assert.equal((await getSchoolPrayerTimes(null, after)).date, '2026-12-24');
  assert.equal(fetchMock.mock.callCount(), 3);
  assert.equal((await getSchoolPrayerTimes(null, after, 'tomorrow')).date, '2026-12-25');
  assert.equal((await getSchoolPrayerTimes(null, after)).date, '2026-12-24');
  assert.equal(fetchMock.mock.callCount(), 4);
  assert.equal(fetchMock.mock.calls[3].arguments[0].pathname, '/v1/timings/25-12-2026');
});

test('the seven-day timetable uses both monthly calendars at a Jakarta year boundary', async t => {
  const times = { Fajr: '04:11', Dhuhr: '11:51', Asr: '15:18', Maghrib: '18:05', Isha: '19:22' };
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    const [, , , year, month] = url.pathname.split('/');
    return {
      ok: true,
      json: async () => ({
        data: Array.from({ length: 31 }, (_, i) => ({
          date: { gregorian: { date: `${String(i + 1).padStart(2, '0')}-${month}-${year}` } },
          meta: { timezone: 'Asia/Jakarta' },
          timings: Object.fromEntries(Object.entries(times).map(([key, value]) => [key, `${value} (WIB)`])),
        })),
      }),
    };
  });
  const now = new Date('2026-12-30T18:00:00Z');
  const result = await getSchoolPrayerTimes(null, now, 'week');
  assert.equal(result.days.length, 7);
  assert.equal(result.days[0].date, '2026-12-31');
  assert.equal(result.days[6].date, '2027-01-06');
  assert.deepEqual(result.days[6].times, times);
  await getSchoolPrayerTimes(null, now, 'week');
  assert.equal(mock.mock.callCount(), 2);
});
