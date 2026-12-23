import { useEffect, useState } from 'react';
import { getSchoolDate } from '../../utils/schoolDate.js';

const PRAYERS = [
  ['Fajr', 'Subuh', 'Fajr'],
  ['Dhuhr', 'Zuhur', 'Dhuhr'],
  ['Asr', 'Asar', 'Asr'],
  ['Maghrib', 'Magrib', 'Maghrib'],
  ['Isha', 'Isya', 'Isha'],
];
const schoolClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export default function SchoolPrayerSchedule({ lang, onHide }) {
  const [now, setNow] = useState(() => new Date());
  const [day, setDay] = useState('today');
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const t = (id, en) => lang === 'EN' ? en : id;
  const date = getSchoolDate(day === 'today' ? now : new Date(now.getTime() + 86_400_000));

  useEffect(() => {
    const updateClock = () => setNow(new Date());
    const timer = window.setInterval(updateClock, 15_000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/settings/school-prayer-times?day=${day}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Prayer timetable unavailable');
        const { data } = await response.json();
        if (data?.date !== date || !data.times) throw new Error('Unexpected prayer timetable');
        if (!controller.signal.aborted) setResult({ date, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ date, error: true });
      });
    return () => controller.abort();
  }, [date, day, attempt]);

  const schedule = result?.date === date ? result : null;
  const currentTime = schoolClock.format(now);
  const nextPrayer = day === 'today' && schedule?.data
    ? PRAYERS.find(([key]) => schedule.data.times[key] > currentTime)
    : undefined;
  const dateLabel = new Intl.DateTimeFormat(t('id-ID', 'en-GB'), {
    dateStyle: 'full', timeZone: 'Asia/Jakarta',
  }).format(new Date(`${date}T12:00:00+07:00`));

  return (
    <section aria-labelledby="school-prayer-title" className="mb-6 rounded-[var(--ui-radius-card)] border border-[var(--ui-border-soft)] bg-[var(--ui-surface)] p-4 text-left sm:mb-8 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="school-prayer-title" className="text-lg font-bold text-[var(--ui-text)] sm:text-xl">
            {t('Jadwal Salat Sekolah', 'School Prayer Times')}
          </h2>
          <p className="mt-1 text-sm text-[var(--ui-text-muted)]">{schedule?.data?.location && `${schedule.data.location} · `}{dateLabel} · {t('WIB', 'UTC+7')}</p>
        </div>
        <div role="group" aria-label={t('Hari jadwal salat', 'Prayer schedule day')} className="flex gap-1 rounded-[var(--ui-radius-control)] bg-[var(--ui-surface-muted)] p-1">
          {[['today', 'Hari Ini', 'Today'], ['tomorrow', 'Besok', 'Tomorrow']].map(([value, id, en]) => (
            <button
              key={value}
              type="button"
              aria-pressed={day === value}
              onClick={() => setDay(value)}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${day === value ? 'bg-[var(--ui-surface)] text-[var(--ui-text)] shadow-sm' : 'text-[var(--ui-text-muted)]'}`}
            >
              {t(id, en)}
            </button>
          ))}
        </div>
      </div>
      {schedule?.data ? (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PRAYERS.map(([key, id, en]) => (
              <div key={key} className={`rounded-[var(--ui-radius-control)] bg-[var(--ui-surface-muted)] px-3 py-2.5 ${key === nextPrayer?.[0] ? 'ring-2 ring-inset ring-[var(--ui-primary)]' : ''}`}>
                <dt className="text-sm font-medium text-[var(--ui-text-muted)]">
                  {t(id, en)}
                  {key === nextPrayer?.[0] && <span className="ml-1.5 text-xs font-bold">{t('Berikutnya', 'Next')}</span>}
                </dt>
                <dd className="text-xl font-bold tabular-nums text-[var(--ui-text)]">
                  <time dateTime={schedule.data.times[key]}>{schedule.data.times[key]}</time>
                </dd>
              </div>
            ))}
          </dl>
          {day === 'today' && !nextPrayer && (
            <button type="button" onClick={() => setDay('tomorrow')} className="mt-3 block text-sm font-semibold text-[var(--ui-primary)] underline">
              {t('Berikutnya Subuh besok', 'Next prayer is Fajr tomorrow')}
            </button>
          )}
        </>
      ) : schedule?.error ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <p role="status">{t('Jadwal sementara tidak tersedia.', 'Prayer times are temporarily unavailable.')}</p>
          <button type="button" className="font-semibold text-[var(--ui-primary)] underline" onClick={() => {
            setResult(null);
            setAttempt(value => value + 1);
          }}>{t('Coba lagi', 'Try again')}</button>
        </div>
      ) : (
        <p role="status" className="mt-4 text-sm">{t('Memuat jadwal salat…', 'Loading prayer times…')}</p>
      )}
      <a href="https://aladhan.com/prayer-times-api" className="mt-3 inline-block text-xs text-[var(--ui-text-muted)] underline">
        {t('Perhitungan AlAdhan dengan metode Kemenag', 'AlAdhan calculation using the Kemenag method')}
      </a>
      <button type="button" onClick={onHide} className="mt-3 ml-4 text-xs font-semibold text-[var(--ui-text-muted)] underline">
        {t('Sembunyikan jadwal', 'Hide schedule')}
      </button>
    </section>
  );
}
