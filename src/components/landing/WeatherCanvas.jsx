import { useEffect, useRef } from 'react';

/**
 * Efek hujan & badai realistis dalam satu <canvas> (ringan):
 * tetesan berlapis kedalaman (parallax), angin + hembusan, percikan di "tanah",
 * serta petir bercabang dengan kilatan langit untuk badai.
 * Loop berhenti saat tab tersembunyi atau banner tidak terlihat.
 */
const MODES = {
  hujan_ringan: { drops: 110, speed: [520, 760], len: [9, 17], alpha: [0.16, 0.34], wind: 0.1, gust: 0.04, splash: 0.25, lightning: false },
  hujan_lebat: { drops: 260, speed: [900, 1300], len: [16, 30], alpha: [0.22, 0.48], wind: 0.2, gust: 0.08, splash: 0.6, lightning: false },
  badai: { drops: 330, speed: [1100, 1600], len: [22, 40], alpha: [0.24, 0.52], wind: 0.36, gust: 0.16, splash: 0.75, lightning: true },
};

const rand = (min, max) => min + Math.random() * (max - min);

function makeBolt(w, h) {
  // Petir: jalur utama zig-zag dari atas + 1–2 cabang kecil.
  const x0 = rand(w * 0.35, w * 0.95);
  const main = [[x0, -10]];
  let x = x0;
  let y = -10;
  const endY = rand(h * 0.45, h * 0.8);
  while (y < endY) {
    y += rand(18, 42);
    x += rand(-26, 26);
    main.push([x, y]);
  }
  const branches = [];
  const count = Math.random() < 0.6 ? 2 : 1;
  for (let b = 0; b < count; b += 1) {
    const start = main[Math.floor(rand(2, main.length - 2))] || main[1];
    const branch = [start];
    let bx = start[0];
    let by = start[1];
    const dir = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 4; i += 1) {
      bx += dir * rand(10, 26);
      by += rand(14, 30);
      branch.push([bx, by]);
    }
    branches.push(branch);
  }
  return { main, branches };
}

export default function WeatherCanvas({ condition }) {
  const canvasRef = useRef(null);
  const mode = MODES[condition];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !mode) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    let visible = true;
    let time = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const drops = [];
    const splashes = [];
    let flash = 0;
    let bolt = null;
    let boltLife = 0;
    let nextLightning = rand(2.5, 6);

    const resetDrop = (d, initial) => {
      d.z = rand(0.35, 1);
      d.x = rand(-w * 0.2, w * 1.05);
      d.y = initial ? rand(-h, h) : rand(-h * 0.3, -20);
      d.v = rand(mode.speed[0], mode.speed[1]) * d.z;
      d.len = rand(mode.len[0], mode.len[1]) * d.z;
      d.a = rand(mode.alpha[0], mode.alpha[1]) * (0.55 + d.z * 0.45);
      // "Tanah" berbeda per kedalaman: tetes dekat jatuh lebih bawah (perspektif).
      d.ground = h * (0.55 + d.z * 0.45);
      d.layer = d.z < 0.6 ? 0 : d.z < 0.85 ? 1 : 2;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drops.length = 0;
      const count = Math.round(mode.drops * Math.min(1.3, w / 1440));
      for (let i = 0; i < count; i += 1) {
        const d = {};
        resetDrop(d, true);
        drops.push(d);
      }
    };

    const widths = [0.7, 1.05, 1.45];
    const frame = (now) => {
      raf = window.requestAnimationFrame(frame);
      if (!visible || document.hidden) { last = now; return; }
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      time += dt;

      const wind = mode.wind + Math.sin(time * 0.7) * mode.gust + Math.sin(time * 2.3) * mode.gust * 0.35;
      ctx.clearRect(0, 0, w, h);

      // Tetesan hujan, digambar per lapisan agar cukup 3 kali stroke per frame.
      for (let layer = 0; layer < 3; layer += 1) {
        ctx.beginPath();
        let alphaSum = 0;
        let n = 0;
        for (const d of drops) {
          if (d.layer !== layer) continue;
          d.y += d.v * dt;
          d.x += d.v * wind * dt;
          if (d.y > d.ground) {
            if (Math.random() < mode.splash * d.z && splashes.length < 90) {
              splashes.push({ x: d.x, y: d.ground, t: 0, s: 0.6 + d.z, a: d.a });
            }
            resetDrop(d, false);
            continue;
          }
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * wind, d.y - d.len);
          alphaSum += d.a;
          n += 1;
        }
        if (n) {
          ctx.strokeStyle = `rgba(214, 228, 240, ${Math.min(0.75, alphaSum / n)})`;
          ctx.lineWidth = widths[layer];
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      // Percikan kecil di permukaan.
      if (splashes.length) {
        ctx.beginPath();
        for (let i = splashes.length - 1; i >= 0; i -= 1) {
          const sp = splashes[i];
          sp.t += dt;
          if (sp.t > 0.28) { splashes.splice(i, 1); continue; }
          const r = sp.s * (2 + sp.t * 26);
          ctx.moveTo(sp.x - r, sp.y);
          ctx.ellipse(sp.x, sp.y, r, r * 0.32, 0, Math.PI, 0);
        }
        ctx.strokeStyle = 'rgba(220, 232, 244, 0.32)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // Petir & kilatan langit (badai).
      if (mode.lightning) {
        nextLightning -= dt;
        if (nextLightning <= 0) {
          bolt = makeBolt(w, h);
          boltLife = 0.22;
          flash = 0.55;
          nextLightning = Math.random() < 0.3 ? rand(0.15, 0.35) : rand(4, 10);
        }
        if (flash > 0) {
          ctx.fillStyle = `rgba(205, 220, 255, ${flash * 0.35})`;
          ctx.fillRect(0, 0, w, h);
          flash = Math.max(0, flash - dt * 2.6);
        }
        if (bolt && boltLife > 0) {
          const a = Math.min(1, boltLife / 0.12);
          const drawPath = (pts) => {
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
          };
          ctx.save();
          ctx.shadowColor = 'rgba(190, 210, 255, 0.95)';
          ctx.shadowBlur = 18;
          ctx.strokeStyle = `rgba(245, 248, 255, ${a})`;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          drawPath(bolt.main);
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.beginPath();
          bolt.branches.forEach(drawPath);
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
          boltLife -= dt;
        }
      }
    };

    resize();
    const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    const io = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; })
      : null;
    io?.observe(canvas);
    raf = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
    };
  }, [mode]);

  if (!mode) return null;
  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />;
}
