import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDatabaseSnapshot, subscribeDatabaseSnapshot } from '../../utils/dataSource.js';
import { buildBellSegments, describeSegment } from './bellSegments.js';
import './landingDesktop.css';

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const pad = (n) => String(n).padStart(2, '0');
const fmt = (mins) => `${pad(Math.floor(mins / 60))}.${pad(mins % 60)}`;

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
  const wholeMinutes = Math.floor(cur);
  const seconds = pad(Math.floor((cur - wholeMinutes) * 60 + 0.001));

  return (
    <div className="ld-root ld-bell motion-keep">
      <div className="ld-bell-top">
        <button type="button" className="ld-bell-ring" aria-label="Bunyikan bel" title="Bunyikan bel" onClick={() => { setSwing((n) => n + 1); ringBell(); }}>
          <svg key={swing} className={swing ? 'is-swing' : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9a6 6 0 0 1 12 0c0 5.5 2 7 2 7H4s2-1.5 2-7" /><path className="ld-clapper" d="M10.5 20a1.7 1.7 0 0 0 3 0" />
          </svg>
        </button>
        <span className="ld-bell-clock">{fmt(wholeMinutes)}<small>{seconds}</small></span>
        <span key={`${label}`} className="ld-bell-now">{label}<small>{detail}</small></span>
        <span className="ld-bell-date">{dayName}<br />{`${now.day} ${MONTH_NAMES[now.month] || ''} ${now.year}`}</span>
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
            {segments.filter((s) => s.rest && pct(s.start) > 8 && pct(s.end) < 92).map((s) => (
              <span key={`l-${s.start}`} style={{ left: `${(pct(s.start) + pct(s.end)) / 2}%`, transform: 'translateX(-50%)' }}>{s.name}</span>
            ))}
            <span style={{ left: '100%', transform: 'translateX(-100%)' }}>{fmt(dayEnd)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
