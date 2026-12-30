import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDatabaseSnapshot, subscribeDatabaseSnapshot } from '../../utils/dataSource.js';
import { buildBellSegments, describeSegment } from './bellSegments.js';
import { PRAYERS, useTodayPrayerSchedule } from '../common/SchoolPrayerSchedule.jsx';
import { Bell, Mosque } from '../ui/publicIconComponents.js';
import './landingDesktop.css';

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const pad = (n) => String(n).padStart(2, '0');
const fmt = (mins) => `${pad(Math.floor(mins / 60))}.${pad(mins % 60)}`;
const clockNumbers = Array.from({ length: 12 }, (_, index) => {
  const angle = (index + 1) * Math.PI / 6;
  return { number: index + 1, left: `${50 + 39 * Math.sin(angle)}%`, top: `${50 - 39 * Math.cos(angle)}%` };
});

function WallClock({ minutes }) {
  const seconds = Math.floor((minutes % 1) * 60 + .001);
  return (
    <div className="ld-wall-clock" role="img" aria-label={`Pukul ${fmt(Math.floor(minutes))} WIB`}>
      <div className="ld-clock-face" aria-hidden="true">
        {clockNumbers.map(({ number, ...style }) => <span key={number} className="ld-clock-number" style={style}>{number}</span>)}
        <span className="ld-clock-hand hour" style={{ transform: `rotate(${minutes / 2}deg)` }} />
        <span className="ld-clock-hand minute" style={{ transform: `rotate(${minutes * 6}deg)` }} />
        <span className="ld-clock-hand second" style={{ transform: `rotate(${seconds * 6}deg)` }} />
        <span className="ld-clock-pin" />
      </div>
    </div>
  );
}

/** Waktu sekarang di zona Asia/Jakarta (sekolah), apa pun zona perangkat pengguna. */
function jakartaNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short',
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return {
    weekday,
    day: Number(parts.day),
    month: Number(parts.month) - 1,
    year: Number(parts.year),
    minutes: Number(parts.hour) * 60 + Number(parts.minute) + Number(parts.second) / 60,
  };
}

function useTimeSlots() {
  const [timeSlots, setTimeSlots] = useState(() => getDatabaseSnapshot().timeSlots || null);
  useEffect(() => subscribeDatabaseSnapshot((snapshot) => {
    if (snapshot?.timeSlots) setTimeSlots(snapshot.timeSlots);
  }), []);
  return timeSlots;
}

/** Bunyi "ting" singkat, dibuat langsung di browser tanpa berkas audio. */
function ringBell() {
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    const audio = new Context();
    [[988, 0], [1319, 0.16]].forEach(([frequency, delay]) => {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      const at = audio.currentTime + delay;
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(0.12, at + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 1);
    });
    window.setTimeout(() => audio.close(), 1600);
  } catch { /* browser tanpa Web Audio: lonceng tetap bergoyang */ }
}

/**
 * Bel sekolah live. Kara berjalan di garis waktu sesuai jam sekarang;
 * arahkan, geser, atau pakai tombol panah untuk melihat jam pelajaran lain.
 */
export default function SchoolBellStrip() {
  const timeSlots = useTimeSlots();
  const { schedule, nextPrayer, retry } = useTodayPrayerSchedule();
  const [now, setNow] = useState(jakartaNow);
  const [picked, setPicked] = useState(null); // indeks segmen yang ditunjuk; null = ikuti jam sekarang
  const [swing, setSwing] = useState(0);
  const trackRef = useRef(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(jakartaNow()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const dayName = DAY_NAMES[now.weekday] || '';
  const segments = useMemo(() => buildBellSegments(timeSlots?.[dayName]), [timeSlots, dayName]);
  const cur = now.minutes;
  const dayStart = segments[0]?.start ?? 0;
  const dayEnd = segments[segments.length - 1]?.end ?? 1;
  const pct = (mins) => Math.min(100, Math.max(0, ((mins - dayStart) / Math.max(1, dayEnd - dayStart)) * 100));
  const activeIndex = segments.findIndex((s) => cur >= s.start && cur < s.end);
  const active = segments[activeIndex];

  // Lonceng ikut bergoyang setiap kali jam pelajaran berganti (tanpa suara).
  const previousIndex = useRef(activeIndex);
  useEffect(() => {
    if (previousIndex.current !== activeIndex) setSwing((n) => n + 1);
    previousIndex.current = activeIndex;
  }, [activeIndex]);

  const pickAt = useCallback((clientX) => {
    const box = trackRef.current.getBoundingClientRect();
    const minute = dayStart + ((clientX - box.left) / box.width) * (dayEnd - dayStart);
    const index = segments.findIndex((s) => minute < s.end);
    setPicked(index === -1 ? segments.length - 1 : index);
  }, [segments, dayStart, dayEnd]);

  const onKeyDown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (event.key === 'Escape') setPicked(null);
    if (!step) return;
    event.preventDefault();
    const from = picked ?? (activeIndex >= 0 ? activeIndex : cur < dayStart ? 0 : segments.length - 1);
    setPicked(Math.min(segments.length - 1, Math.max(0, from + step)));
  };

  const shown = segments[picked] || null;
  let label;
  let detail;
  if (shown) {
    label = shown.name;
    detail = `${fmt(shown.start)} – ${fmt(shown.end)}, ${describeSegment(shown, cur)}`;
  } else if (!segments.length) {
    label = now.weekday === 0 || now.weekday === 6 ? 'Libur akhir pekan' : 'Tidak ada jadwal KBM';
    detail = 'Layanan publik tetap bisa dibuka';
  } else if (active) {
    label = active.name;
    detail = `${fmt(active.start)} – ${fmt(active.end)}, ${describeSegment(active, cur)}`;
  } else if (cur < dayStart) {
    label = 'Belum masuk';
    detail = `KBM mulai ${fmt(dayStart)}`;
  } else if (cur >= dayEnd) {
    label = 'KBM hari ini selesai';
    detail = `KBM ${fmt(dayStart)} – ${fmt(dayEnd)}`;
  } else {
    label = 'Pergantian jam';
    detail = `KBM ${fmt(dayStart)} – ${fmt(dayEnd)}`;
  }

  const mood = !active ? 'kara-mengantuk' : active.rest ? 'kara-gembira' : 'kara-senyum';
  const times = schedule?.data?.times;

  const shortMonth = MONTH_NAMES[now.month]?.slice(0, 3) || '';

  return (
    <div className="ld-root ld-bell motion-keep">
      <WallClock minutes={cur} />
      <div className="ld-bell-divider" aria-hidden="true" />
      <div className="ld-bell-main">
        <div className="ld-bell-head">
          <div className="ld-bell-meta">
            <span className="ld-bell-date">{dayName}, {now.day} {shortMonth}</span>
            <span className="ld-bell-dot" aria-hidden="true">·</span>
            <span className="ld-bell-now">{label}</span>
            <span className="ld-bell-detail">{detail}</span>
          </div>
          <div className="ld-bell-actions">
            <details className="ld-prayer">
              <summary>
                <Mosque size={13} aria-hidden="true" />
                <span>{nextPrayer ? `${nextPrayer[1]} ${times[nextPrayer[0]]}` : 'Jadwal salat'}</span>
              </summary>
              <div className="ld-prayer-body">
                {times ? (
                  <dl>{PRAYERS.map(([key, name]) => times[key] && <div key={key}><dt>{name}</dt><dd>{times[key]}</dd></div>)}</dl>
                ) : schedule?.error ? (
                  <button type="button" onClick={retry}>Muat ulang jadwal salat</button>
                ) : <span role="status">Memuat jadwal salat…</span>}
              </div>
            </details>
            {segments.length > 0 && (
              <button type="button" className="ld-bell-ring" aria-label="Bunyikan bel" title="Bunyikan bel" onClick={() => { setSwing((n) => n + 1); ringBell(); }}>
                <Bell key={swing} className={swing ? 'is-swing' : ''} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {segments.length > 0 && (
          <div
            ref={trackRef}
            className="ld-day"
            role="slider"
            tabIndex={0}
            aria-label="Jadwal bel hari ini"
            aria-valuemin={1}
            aria-valuemax={segments.length}
            aria-valuenow={(picked ?? Math.max(0, activeIndex)) + 1}
            aria-valuetext={`${label}, ${detail}`}
            onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) pickAt(e.clientX); }}
            onPointerDown={(e) => pickAt(e.clientX)}
            onPointerLeave={() => setPicked(null)}
            onKeyDown={onKeyDown}
            onBlur={() => setPicked(null)}
          >
            <img className={`ld-walker${active && !active.rest ? ' is-walking' : ''}`} src={`/maskot/05-Ekspresi/${mood}.svg`} alt="" draggable="false" style={{ left: `${pct(cur)}%` }} />
            <div className="ld-track">
              {segments.map((s, index) => (
                <div key={`${s.start}-${s.end}`} className={`ld-seg${s.rest ? ' rest' : ''}${cur >= s.end ? ' done' : ''}${index === activeIndex ? ' now' : ''}${index === picked ? ' on' : ''}`} style={{ flexGrow: s.end - s.start }}>
                  <span className="ld-seg-fill" style={{ width: index === activeIndex ? `${((cur - s.start) / (s.end - s.start)) * 100}%` : 0 }} />
                </div>
              ))}
            </div>
            <div className="ld-track-labels" aria-hidden="true">
              <span style={{ left: 0 }}>{fmt(dayStart)}</span>
              {segments.filter((s) => s.rest && pct(s.start) > 18 && pct(s.end) < 82).map((s) => (
                <span key={`l-${s.start}`} className="ld-track-rest" style={{ left: `clamp(68px, ${(pct(s.start) + pct(s.end)) / 2}%, calc(100% - 68px))` }} title={s.name}>{s.name}</span>
              ))}
              <span style={{ left: '100%', transform: 'translateX(-100%)' }}>{fmt(dayEnd)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
