import { useEffect, useState } from 'react';
import { getSchoolDate } from '../../utils/schoolDate.js';
import { Mosque, Bell, RefreshCw, MapPin, X } from '../ui/publicIconComponents.js';

export const PRAYERS = [
  ['Fajr', 'Subuh', 'Fajr'],
  ['Dhuhr', 'Zuhur', 'Dhuhr'],
  ['Asr', 'Asar', 'Asr'],
  ['Maghrib', 'Magrib', 'Maghrib'],
  ['Isha', 'Isya', 'Isha'],
];

const schoolClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const prayerScheduleCache = new Map();

function fetchTodayPrayerSchedule(date) {
  if (!prayerScheduleCache.has(date)) {
    const request = fetch('/api/settings/school-prayer-times?day=today', { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Prayer timetable unavailable');
        const { data } = await response.json();
        if (data?.date !== date || !data.times) {
          throw new Error('Unexpected prayer timetable');
        }
        return data;
      })
      .catch(err => {
        prayerScheduleCache.delete(date);
        throw err;
      });
    prayerScheduleCache.set(date, request);
  }
  return prayerScheduleCache.get(date);
}

export function useTodayPrayerSchedule(reminderKey, options = {}) {
  const { enabled = true } = options || {};
  const [now, setNow] = useState(() => new Date());
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [reminderEnabled, setReminderEnabled] = useState(() => {
    if (!reminderKey) return false;
    try { return localStorage.getItem(reminderKey) === 'on'; } catch { return false; }
  });
  const [reminderError, setReminderError] = useState(false);

  const date = getSchoolDate(now);

  useEffect(() => {
    if (!enabled) return undefined;
    const updateClock = () => setNow(new Date());
    const timer = window.setInterval(updateClock, 30_000);
    document.addEventListener('visibilitychange', updateClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', updateClock);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    fetchTodayPrayerSchedule(date)
      .then(data => {
        if (!cancelled) setResult({ date, data });
      })
      .catch(() => {
        if (!cancelled) setResult({ date, error: true });
      });
    return () => { cancelled = true; };
  }, [date, attempt, enabled]);

  const schedule = result?.date === date ? result : null;
  const currentTime = schoolClock.format(now);
  const nextPrayer = schedule?.data?.times
    ? PRAYERS.find(([key]) => schedule.data.times[key] > currentTime)
    : undefined;
  // Waktu salat terdekat yang akan datang (jika sudah lewat Isya, tampilkan Subuh sebagai waktu terdekat berikutnya)
  const upcomingPrayer = nextPrayer || (schedule?.data?.times ? PRAYERS[0] : undefined);

  useEffect(() => {
    if (!reminderKey || !reminderEnabled || !nextPrayer || !('Notification' in window) || Notification.permission !== 'granted') return;
    const [key, name] = nextPrayer;
    const time = schedule.data.times[key];
    const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    if (minutes(time) - minutes(currentTime) > 5) return;
    const tag = `${reminderKey}:${date}:${key}`;
    try {
      if (localStorage.getItem(`${reminderKey}:last`) === tag) return;
    } catch { return; }
    const notify = async () => {
      const registration = await navigator.serviceWorker?.getRegistration();
      const message = { body: `Waktu salat ${name} pukul ${time} WIB.`, tag };
      if (registration?.active) await registration.showNotification('Pengingat Salat Sekolah', message);
      else new Notification('Pengingat Salat Sekolah', message);
      localStorage.setItem(`${reminderKey}:last`, tag);
    };
    notify().catch(() => setReminderError(true));
  }, [reminderEnabled, nextPrayer, schedule, currentTime, date, reminderKey]);

  const toggleReminder = async () => {
    if (!reminderKey) return;
    setReminderError(false);
    try {
      if (!reminderEnabled && (!('Notification' in window) || await Notification.requestPermission() !== 'granted')) {
        setReminderError(true);
        return;
      }
      localStorage.setItem(reminderKey, reminderEnabled ? 'off' : 'on');
      setReminderEnabled(!reminderEnabled);
    } catch {
      setReminderError(true);
    }
  };

  return {
    date,
    schedule,
    nextPrayer,
    upcomingPrayer,
    reminderEnabled,
    reminderError,
    toggleReminder,
    retry: () => {
      prayerScheduleCache.delete(date);
      setResult(null);
      setAttempt(n => n + 1);
    },
  };
}

export default function SchoolPrayerSchedule({
  lang,
  reminderKey,
  onClose,
  state: externalState,
}) {
  const internalState = useTodayPrayerSchedule(externalState ? null : reminderKey, { enabled: !externalState });
  const {
    date,
    schedule,
    nextPrayer,
    reminderEnabled,
    reminderError,
    toggleReminder,
    retry,
  } = externalState || internalState;

  const t = (id, en) => (lang === 'EN' ? en : id);

  const dateLabel = new Intl.DateTimeFormat(t('id-ID', 'en-GB'), {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(`${date}T12:00:00+07:00`));

  return (
    <section aria-label={t('Jadwal Salat Hari Ini', "Today's Prayer Times")} className="w-full text-left">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-white/10 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Mosque className="h-4 w-4 shrink-0 text-[var(--ui-primary)]" />
            <h2 className="text-xs font-extrabold text-slate-900 dark:text-white">
              {t('Jadwal Salat Hari Ini', "Today's Prayer Times")}
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {dateLabel} · WIB
          </p>
          {schedule?.data?.location && (
            <p className="mt-0.5 flex items-center gap-1 text-[10.5px] font-medium text-slate-400 dark:text-slate-500">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{schedule.data.location}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {reminderKey && (
            <button
              type="button"
              aria-pressed={reminderEnabled}
              aria-label={reminderEnabled ? 'Matikan pengingat salat' : 'Aktifkan pengingat 5 menit sebelum salat'}
              title={reminderEnabled ? 'Pengingat salat aktif (5 menit sebelum waktu)' : 'Aktifkan pengingat salat'}
              onClick={toggleReminder}
              className={`flex h-9 w-9 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-[var(--ui-radius-small)] border transition-colors ${
                reminderEnabled
                  ? 'border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-400 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Tutup jadwal salat', 'Close prayer schedule')}
              className="flex h-9 w-9 sm:h-7 sm:w-7 cursor-pointer items-center justify-center rounded-[var(--ui-radius-small)] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-400 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {schedule?.data?.times ? (
        <dl className="mt-2.5 space-y-1">
          {PRAYERS.map(([key, id, en]) => {
            const isNext = key === nextPrayer?.[0];
            return (
              <div
                key={key}
                className={`flex items-center justify-between rounded-[var(--ui-radius-small)] border px-2.5 py-1.5 transition-colors ${
                  isNext
                    ? 'border-[var(--ui-primary)]/40 dark:border-emerald-400/40 bg-emerald-50/80 dark:bg-emerald-500/15'
                    : 'border-slate-100 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.04]'
                }`}
              >
                <dt className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isNext && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                  <span className={isNext ? 'text-[var(--ui-primary)] dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200'}>{t(id, en)}</span>
                  {isNext && (
                    <span className="rounded-[var(--ui-radius-small)] bg-emerald-100 dark:bg-emerald-500/25 px-1.5 py-0.5 text-[9.5px] font-extrabold text-emerald-800 dark:text-emerald-200">
                      {t('Berikutnya', 'Next')}
                    </span>
                  )}
                </dt>
                <dd className={`text-xs font-extrabold tabular-nums ${isNext ? 'text-[var(--ui-primary)] dark:text-emerald-300' : 'text-slate-900 dark:text-white'}`}>
                  {schedule.data.times[key]}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : schedule?.error ? (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[var(--ui-radius-small)] border border-amber-200/80 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-500/15 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-200">
          <span>{t('Jadwal salat belum tersedia.', 'Prayer times unavailable.')}</span>
          <button
            type="button"
            onClick={retry}
            className="inline-flex shrink-0 whitespace-nowrap cursor-pointer items-center gap-1 rounded-[var(--ui-radius-small)] border border-amber-300 dark:border-amber-400/40 bg-white dark:bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-white/15"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{t('Coba lagi', 'Retry')}</span>
          </button>
        </div>
      ) : (
        <div className="mt-2.5 space-y-1.5" aria-live="polite">
          {PRAYERS.map(([key]) => (
            <div key={key} className="h-8 animate-pulse rounded-[var(--ui-radius-small)] bg-slate-100 dark:bg-white/10" />
          ))}
        </div>
      )}

      {reminderError && (
        <p className="mt-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
          {t('Izin notifikasi browser belum aktif.', 'Browser notification permission is not enabled.')}
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 dark:border-white/10 pt-2 text-[10px] text-slate-400 dark:text-slate-500">
        <span>{t('Khusus jadwal hari ini', 'Today only')}</span>
        <span>{t('Metode Kemenag', 'Kemenag Method')}</span>
      </div>
    </section>
  );
}
