import React from 'react';

/*
 * Papan tulis besar yang mengisi panel kiri halaman login (desktop).
 * Isi panel (brand) ditempel di atas papan lewat children;
 * di mode gelap papan berubah jadi papan kapur.
 * - Kanvas bisa dicoret dengan spidol (4 warna) — murni lokal, tidak disimpan.
 * - Penghapus menyapu papan sampai bersih.
 * - ATK (pensil, catatan tempel) bisa diseret ke mana saja di panel.
 */

const MARKERS = [
  { id: 'hitam', label: 'Spidol hitam', color: '#1d2420', dark: '#f1f3ef', darkLabel: 'Kapur putih' },
  { id: 'hijau', label: 'Spidol hijau', color: '#2e8b27' },
  { id: 'merah', label: 'Spidol merah', color: '#e03131' },
  { id: 'biru', label: 'Spidol biru', color: '#1c7ed6' },
];

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function jakartaToday() {
  const d = new Date(Date.now() + (7 * 60 + new Date().getTimezoneOffset()) * 60000);
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}`;
}

function useIsDark() {
  const [dark, setDark] = React.useState(() => document.documentElement.classList.contains('dark'));
  React.useEffect(() => {
    const html = document.documentElement;
    const mo = new MutationObserver(() => setDark(html.classList.contains('dark')));
    mo.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);
  return dark;
}
const inkOf = (m, dark) => (dark && m.dark ? m.dark : m.color);

/* Benda yang bisa diseret di dalam panel (.ka-aside). */
function Toy({ className, label, rotate = 0, children }) {
  const ref = React.useRef(null);
  const state = React.useRef({ x: 0, y: 0, sx: 0, sy: 0, ox: 0, oy: 0, active: false, bounds: null });

  const apply = (lift) => {
    const el = ref.current;
    const s = state.current;
    if (!el) return;
    el.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${rotate + (lift ? -4 : 0)}deg)${lift ? ' scale(1.06)' : ''}`;
  };

  React.useLayoutEffect(() => { apply(false); });

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const el = ref.current;
    const s = state.current;
    const area = (el.closest('.ka-wb-surface') || el.closest('.ka-aside'))?.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    s.active = true;
    s.sx = e.clientX; s.sy = e.clientY; s.ox = s.x; s.oy = s.y;
    // Batas geser: benda tetap di dalam panel foto.
    s.bounds = area && {
      minX: s.x + (area.left - rect.left) + 6, maxX: s.x + (area.right - rect.right) - 6,
      minY: s.y + (area.top - rect.top) + 6, maxY: s.y + (area.bottom - rect.bottom) - 6,
    };
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer sudah dilepas */ }
    el.classList.add('is-drag');
    apply(true);
  };
  const onPointerMove = (e) => {
    const s = state.current;
    if (!s.active) return;
    let x = s.ox + e.clientX - s.sx;
    let y = s.oy + e.clientY - s.sy;
    if (s.bounds) {
      x = Math.min(Math.max(x, s.bounds.minX), s.bounds.maxX);
      y = Math.min(Math.max(y, s.bounds.minY), s.bounds.maxY);
    }
    s.x = x; s.y = y;
    apply(true);
  };
  const onPointerUp = () => {
    const s = state.current;
    if (!s.active) return;
    s.active = false;
    ref.current?.classList.remove('is-drag');
    apply(false);
  };

  return (
    <div
      ref={ref}
      className={`ka-toy ${className}`}
      role="img"
      aria-label={`${label} (bisa digeser)`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {children}
    </div>
  );
}

function MarkerSvg({ color }) {
  return (
    <svg viewBox="0 0 70 16" aria-hidden="true">
      <rect x="1" y="3" width="44" height="10" rx="3" fill="#f6f6f3" stroke="rgba(0,0,0,.18)" />
      <rect x="6" y="6" width="22" height="4" rx="1.5" fill={color} opacity=".85" />
      <rect x="44" y="2" width="18" height="12" rx="3" fill={color} />
      <path d="M62 5.5 L69 8 L62 10.5 Z" fill={color} />
    </svg>
  );
}

export default function LoginWhiteboard({ children }) {
  const wrapRef = React.useRef(null);
  const canvasRef = React.useRef(null);
  const draw = React.useRef({ active: false, last: null, mid: null });
  const [marker, setMarker] = React.useState(MARKERS[0]);
  const [hasInk, setHasInk] = React.useState(false);
  const [wiping, setWiping] = React.useState(false);
  const today = React.useMemo(jakartaToday, []);
  const dark = useIsDark();

  // Ukur ulang kanvas bila panel berubah ukuran, coretan lama tetap dipertahankan.
  React.useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return undefined;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(wrap.clientWidth * dpr);
      const h = Math.round(wrap.clientHeight * dpr);
      if (!w || !h || (canvas.width === w && canvas.height === h)) return;
      const keep = document.createElement('canvas');
      keep.width = canvas.width; keep.height = canvas.height;
      if (canvas.width && canvas.height) keep.getContext('2d').drawImage(canvas, 0, 0);
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (keep.width && keep.height) ctx.drawImage(keep, 0, 0, w, h);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  const point = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (canvas.width / rect.width), y: (e.clientY - rect.top) * (canvas.height / rect.height) };
  };
  const strokeStyle = (ctx) => {
    const dpr = canvasRef.current.width / canvasRef.current.getBoundingClientRect().width;
    ctx.strokeStyle = inkOf(marker, dark);
    ctx.fillStyle = inkOf(marker, dark);
    ctx.lineWidth = 3.4 * dpr;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onDown = (e) => {
    if (e.button !== 0 || wiping) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer sudah dilepas */ }
    const p = point(e);
    const ctx = canvasRef.current.getContext('2d');
    strokeStyle(ctx);
    ctx.beginPath();
    ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    draw.current = { active: true, last: p, mid: p };
    if (!hasInk) setHasInk(true);
  };
  const onMove = (e) => {
    const d = draw.current;
    if (!d.active) return;
    const p = point(e);
    const ctx = canvasRef.current.getContext('2d');
    strokeStyle(ctx);
    // Kurva kuadrat lewat titik tengah supaya garis halus.
    const mid = { x: (d.last.x + p.x) / 2, y: (d.last.y + p.y) / 2 };
    ctx.beginPath();
    ctx.moveTo(d.mid.x, d.mid.y);
    ctx.quadraticCurveTo(d.last.x, d.last.y, mid.x, mid.y);
    ctx.stroke();
    draw.current = { active: true, last: p, mid };
  };
  const onUp = () => { draw.current.active = false; };

  const wipe = () => {
    if (wiping) return;
    setWiping(true);
    window.setTimeout(() => {
      const canvas = canvasRef.current;
      canvas?.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      setHasInk(false);
    }, 380);
    window.setTimeout(() => setWiping(false), 760);
  };

  return (
    <div className={`ka-wb motion-keep${wiping ? ' is-wiping' : ''}`}>
      <div className="ka-wb-mounts" aria-hidden="true">
        <span className="ka-wb-mount is-left">
          <span className="ka-wb-rope" />
          <span className="ka-wb-ring" />
          <span className="ka-wb-bracket" />
        </span>
        <span className="ka-wb-mount is-right">
          <span className="ka-wb-rope" />
          <span className="ka-wb-ring" />
          <span className="ka-wb-bracket" />
        </span>
      </div>
      <span className="ka-wb-screw is-tl" aria-hidden="true" />
      <span className="ka-wb-screw is-tr" aria-hidden="true" />
      <span className="ka-wb-screw is-bl" aria-hidden="true" />
      <span className="ka-wb-screw is-br" aria-hidden="true" />
      <div className="ka-wb-surface" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="ka-wb-canvas"
          aria-label="Papan tulis untuk coret-coret"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />
        {!hasInk && (
          <div className="ka-wb-hint" aria-hidden="true">
            <svg className="ka-wb-doodle" viewBox="0 0 180 56" fill="none">
              <path
                d="M14 40 C 34 12, 56 12, 68 32 C 80 50, 102 48, 114 26 C 125 6, 148 12, 164 28"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="6 7"
              />
              <path
                d="M156 27 L166 29 L162 19"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="ka-wb-hint-pill">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              <span>Area papan tulis — coba coret-coret di sini</span>
            </span>
            <small>Pilih warna spidol di bawah lalu gambar bebas</small>
          </div>
        )}
        <div className="ka-wb-content">{children}</div>
        <span className="ka-wb-eraser-sweep" aria-hidden="true" />

        <Toy className="ka-toy-note" label="Catatan tempel" rotate={6}>
          <small>{today}</small>
          <b>Jangan lupa absen &amp; cek jadwal!</b>
        </Toy>
        <Toy className="ka-toy-pencil" label="Pensil" rotate={-24}>
          <svg viewBox="0 0 132 16" aria-hidden="true">
            <rect x="0" y="2" width="12" height="12" rx="3" fill="#f59fb0" />
            <rect x="11" y="2" width="9" height="12" fill="#c9ced3" />
            <path d="M14 2v12M17 2v12" stroke="#9aa1a8" strokeWidth="1" />
            <rect x="20" y="2" width="86" height="12" fill="#ffcc2a" />
            <rect x="20" y="6.5" width="86" height="3" fill="#f0b400" />
            <path d="M106 2 L124 8 L106 14 Z" fill="#f1d3a6" />
            <path d="M118 6 L130 8 L118 10 Z" fill="#2b2f33" />
          </svg>
        </Toy>
      </div>

      <div className="ka-wb-tray">
        <div className="ka-wb-markers" role="radiogroup" aria-label="Warna spidol">
          {MARKERS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={marker.id === m.id}
              aria-label={dark && m.darkLabel ? m.darkLabel : m.label}
              className={`ka-marker${marker.id === m.id ? ' is-on' : ''}`}
              onClick={() => setMarker(m)}
            >
              <MarkerSvg color={inkOf(m, dark)} />
            </button>
          ))}
        </div>
        <button type="button" className="ka-eraser" onClick={wipe} aria-label="Hapus papan">
          <span>hapus</span>
        </button>
      </div>
    </div>
  );
}
