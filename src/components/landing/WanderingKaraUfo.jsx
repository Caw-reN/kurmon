import { useEffect, useRef } from 'react';
import './landingDesktop.css';

const rand = (min, max) => min + Math.random() * (max - min);

/**
 * Kara naik UFO kecil yang terbang acak ke seluruh area banner.
 * Posisi digerakkan lewat transform + transition (GPU), tanpa re-render React,
 * dan berhenti saat tab tidak aktif atau banner tidak terlihat.
 */
export default function WanderingKaraUfo() {
  const areaRef = useRef(null);
  const ufoRef = useRef(null);

  useEffect(() => {
    const area = areaRef.current;
    const ufo = ufoRef.current;
    if (!area || !ufo) return undefined;

    let timer = 0;
    let visible = true;
    let pos = { x: -80, y: rand(120, 300) };
    ufo.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;

    const hop = () => {
      window.clearTimeout(timer);
      if (document.hidden || !visible) {
        timer = window.setTimeout(hop, 1500);
        return;
      }
      const w = area.clientWidth;
      const h = area.clientHeight;
      // Sesekali keluar layar lalu muncul lagi dari sisi lain, selebihnya melayang bebas.
      const exit = Math.random() < 0.12;
      const next = exit
        ? { x: Math.random() < 0.5 ? -90 : w + 30, y: rand(60, h * 0.7) }
        : { x: rand(w * 0.02, w * 0.92), y: rand(40, h * 0.72) };
      const dist = Math.hypot(next.x - pos.x, next.y - pos.y);
      const duration = Math.min(7, Math.max(1.6, dist / rand(110, 200)));
      const tilt = Math.max(-14, Math.min(14, (next.x - pos.x) / 30));
      ufo.style.transition = `transform ${duration}s cubic-bezier(.45, .05, .35, 1)`;
      ufo.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) rotate(${tilt}deg)`;
      pos = next;
      // Jeda melayang sebentar sebelum pindah lagi; habis keluar layar, muncul dari sisi seberang.
      timer = window.setTimeout(() => {
        if (exit) {
          ufo.style.transition = 'none';
          pos = { x: next.x < 0 ? w + 30 : -90, y: rand(60, h * 0.6) };
          ufo.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
          timer = window.setTimeout(hop, rand(2000, 5000));
          return;
        }
        ufo.style.transition = `transform 1.2s ease-out`;
        ufo.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(0deg)`;
        timer = window.setTimeout(hop, rand(600, 2600));
      }, duration * 1000);
    };

    const io = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; })
      : null;
    io?.observe(area);
    timer = window.setTimeout(hop, 1200);
    return () => { window.clearTimeout(timer); io?.disconnect(); };
  }, []);

  return (
    <div ref={areaRef} className="absolute inset-0 z-12 pointer-events-none overflow-hidden motion-keep" aria-hidden="true">
      <div ref={ufoRef} className="absolute top-0 left-0 will-change-transform">
        <div className="ld-kara-ufo">
          <div className="ld-ku-dome">
            <img src="/maskot/05-Ekspresi/kara-gembira.svg" alt="" draggable="false" />
            <span className="ld-ku-shine" />
          </div>
          <svg className="ld-ku-saucer animate-ufo-glow" viewBox="0 0 120 40">
            <ellipse cx="60" cy="22" rx="58" ry="14" fill="#475569" />
            <ellipse cx="60" cy="18" rx="52" ry="10" fill="#94a3b8" />
            <ellipse cx="60" cy="15" rx="40" ry="5" fill="#cbd5e1" />
            <ellipse cx="60" cy="27" rx="30" ry="6" fill="#334155" />
            {[[16, 22, 3.2, '#22c55e'], [34, 27, 3.4, '#38bdf8'], [60, 29, 3.6, '#ec4899'], [86, 27, 3.4, '#38bdf8'], [104, 22, 3.2, '#22c55e']].map(([cx, cy, r, fill], i) => (
              <circle key={cx} className="ld-ku-l" style={{ animationDelay: `${i * 0.15}s` }} cx={cx} cy={cy} r={r} fill={fill} />
            ))}
          </svg>
          <div className="ld-ku-beam" />
        </div>
      </div>
    </div>
  );
}
