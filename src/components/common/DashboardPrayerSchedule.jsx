import { useEffect, useId, useRef, useState } from 'react';
import SchoolPrayerSchedule from './SchoolPrayerSchedule.jsx';

export default function DashboardPrayerSchedule({ user }) {
  const account = String(user?.username || user?.nis || user?.code || user?.id || '').trim().toLowerCase();
  if (!account) return null;
  const group = user.role === 'siswa' ? 'student' : 'staff';
  const preferenceKey = `school-prayer-schedule:${group}:${account}`;
  return <PrayerPreference key={preferenceKey} preferenceKey={preferenceKey} />;
}

function PrayerPreference({ preferenceKey }) {
  const [preference, setPreference] = useState(() => {
    try { return localStorage.getItem(preferenceKey); } catch { return null; }
  });
  const [promptOpen, setPromptOpen] = useState(preference === null);
  const dialog = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element || !promptOpen) return;
    element.showModal();
    return () => element.close();
  }, [promptOpen]);

  const choose = value => {
    try { localStorage.setItem(preferenceKey, value); } catch { /* Use the in-memory preference. */ }
    setPreference(value);
    setPromptOpen(false);
  };

  return (
    <>
      {preference === 'show' ? (
        <SchoolPrayerSchedule onHide={() => choose('hide')} />
      ) : (
        <button type="button" onClick={() => setPromptOpen(true)} className="self-start rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-[var(--ui-surface)] px-3 py-2 text-sm font-semibold text-[var(--ui-text)]">
          Tampilkan Jadwal Salat
        </button>
      )}
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onCancel={event => {
          event.preventDefault();
          choose('hide');
        }}
        className="m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-[var(--ui-radius-card)] border border-[var(--ui-border-soft)] bg-[var(--ui-surface)] p-5 text-[var(--ui-text)] shadow-xl backdrop:bg-slate-900/55"
      >
        <h2 id={titleId} className="text-lg font-bold">Tampilkan jadwal salat sekolah?</h2>
        <p id={descriptionId} className="mt-2 text-sm text-[var(--ui-text-muted)]">
          Jika diizinkan, dashboard akan menampilkan jadwal salat berdasarkan lokasi sekolah. Pilihan ini bisa diubah di dashboard.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => choose('hide')} className="rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] px-4 py-2 text-sm font-semibold">
            Jangan Tampilkan
          </button>
          <button type="button" onClick={() => choose('show')} className="rounded-[var(--ui-radius-control)] bg-[var(--ui-primary)] px-4 py-2 text-sm font-semibold text-white">
            Izinkan
          </button>
        </div>
      </dialog>
    </>
  );
}
