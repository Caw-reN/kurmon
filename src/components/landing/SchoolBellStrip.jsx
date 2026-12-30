import { useEffect, useMemo, useState } from 'react';
import { getDatabaseSnapshot, subscribeDatabaseSnapshot } from '../../utils/dataSource.js';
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

/** "07.00 - 08.10" -> [420, 490]; label tidak valid -> null. */
export function parseSlotRange(label) {
  const m = String(label || '').match(/(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})/);
  if (!m) return null;
  const start = Number(m[1]) * 60 + Number(m[2]);
  const end = Number(m[3]) * 60 + Number(m[4]);
  return end > start ? [start, end] : null;
}

/** Ubah timeSlots satu hari jadi segmen berurutan dengan nama "Jam ke-N" (berdasar jumlah JP). */
export function buildBellSegments(daySlots) {
  if (!Array.isArray(daySlots)) return [];
  let jp = 0;
  return daySlots
    .map((slot) => ({ slot, range: parseSlotRange(slot?.label) }))
    .filter((item) => item.range)
    .sort((a, b) => a.range[0] - b.range[0])
    .map(({ slot, range }) => {
      const [start, end] = range;
      if (slot.isBreak) return { start, end, rest: true, name: String(slot.labelBreak || '').trim() || 'Istirahat' };
      const count = Math.max(1, Number(slot.jpCount) || 1);
      const first = jp + 1;
      jp += count;
      return { start, end, rest: false, name: count > 1 ? `Jam ke-${first}–${jp}` : `Jam ke-${first}` };
    });
}

function useTimeSlots() {
  const [timeSlots, setTimeSlots] = useState(() => getDatabaseSnapshot().timeSlots || null);
  useEffect(() => subscribeDatabaseSnapshot((snapshot) => {
    if (snapshot?.timeSlots) setTimeSlots(snapshot.timeSlots);
  }), []);
  return timeSlots;
}

/** Strip bel sekolah live: jam sekarang, jam pelajaran yang sedang berjalan, dan progres hari ini. */
export default function SchoolBellStrip({ variant = 'strip' }) {
  const timeSlots = useTimeSlots();
  const [now, setNow] = useState(jakartaNow);

  useEffect(() => {
    const id = window.setInterval(() => setNow(jakartaNow()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const dayName = DAY_NAMES[now.weekday] || '';
  const segments = useMemo(() => buildBellSegments(timeSlots?.[dayName]), [timeSlots, dayName]);
  const cur = now.minutes;
  const clock = fmt(Math.floor(cur));
  const dateText = `${now.day} ${MONTH_NAMES[now.month] || ''} ${now.year}`;

  let label;
  let detail;
  if (!segments.length) {
    label = now.weekday === 0 || now.weekday === 6 ? 'Libur akhir pekan' : 'Tidak ada jadwal KBM';
    detail = 'Layanan publik tetap bisa dibuka';
  } else {
    const dayStart = segments[0].start;
    const dayEnd = segments[segments.length - 1].end;
    const activeSeg = segments.find((s) => cur >= s.start && cur < s.end);
    if (activeSeg) {
      label = activeSeg.name;
      detail = `${fmt(activeSeg.start)} – ${fmt(activeSeg.end)} · sisa ${Math.max(1, Math.ceil(activeSeg.end - cur))} menit`;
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
  }

  const dayStart = segments[0]?.start ?? 0;
  const dayEnd = segments[segments.length - 1]?.end ?? 1;
  const pct = (mins) => ((mins - dayStart) / Math.max(1, dayEnd - dayStart)) * 100;

  if (variant === 'board') {
    // Gaya papan keberangkatan: angka jam flip + segmen hari ini.
    const digits = clock.replace('.', '').split('');
    return (
      <div className="ka-board motion-keep" aria-live="polite">
        <div className="ka-board-top"><span>BEL SEKOLAH · {dayName.toUpperCase()}</span><span className="ka-live"><i />LIVE</span></div>
        <div className="ka-board-row">
          <div className="ka-flip" aria-label={`Pukul ${clock}`}>
            <span>{digits[0]}</span><span>{digits[1]}</span><em>:</em><span>{digits[2]}</span><span>{digits[3]}</span>
          </div>
          <div className="ka-board-now"><b>{label}</b><small>{detail}</small></div>
        </div>
        {segments.length > 0 && (
          <div className="ka-board-seg" aria-hidden="true">
            {segments.map((s) => (
              <i key={`${s.start}-${s.end}`} className={`${s.rest ? 'r' : ''}${cur >= s.end ? ' d' : ''}${cur >= s.start && cur < s.end ? ' a' : ''}`} style={{ flexGrow: s.end - s.start }} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="ld-root ld-bell motion-keep" aria-live="polite">
      <div className="ld-bell-top">
        <span className="ld-bell-clock">{clock}</span>
        <span className="ld-bell-now">{label}<small>{detail}</small></span>
        <span className="ld-bell-date">{dayName}<br />{dateText}</span>
      </div>
      {segments.length > 0 && (
        <>
          <div className="ld-track" aria-hidden="true">
            {segments.map((s) => {
              const done = cur >= s.end;
              const isActive = cur >= s.start && cur < s.end;
              return (
                <div key={`${s.start}-${s.end}`} className={`ld-seg${s.rest ? ' rest' : ''}${done ? ' done' : ''}`} style={{ flexGrow: s.end - s.start }} title={`${s.name} · ${fmt(s.start)} – ${fmt(s.end)}`}>
                  <span className="ld-seg-fill" style={{ width: isActive ? `${((cur - s.start) / (s.end - s.start)) * 100}%` : 0 }} />
                </div>
              );
            })}
          </div>
          <div className="ld-track-labels" aria-hidden="true">
            <span style={{ left: 0 }}>{fmt(dayStart)}</span>
            {segments.filter((s) => s.rest && pct(s.start) > 8 && pct(s.end) < 92).map((s) => (
              <span key={`l-${s.start}`} style={{ left: `${(pct(s.start) + pct(s.end)) / 2}%`, transform: 'translateX(-50%)' }}>{s.name}</span>
            ))}
            <span style={{ left: '100%', transform: 'translateX(-100%)' }}>{fmt(dayEnd)}</span>
          </div>
        </>
      )}
    </div>
  );
}
