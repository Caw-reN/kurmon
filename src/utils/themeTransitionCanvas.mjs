/**
 * Lightweight GPU-accelerated 2D Canvas Wave Transition
 * Identical silky-smooth expanding liquid wave for both Light -> Dark and Dark -> Light.
 * Capped DPR (<= 1.5) for 60fps on mobile & desktop, auto-cleans after ~680ms.
 */

export function runThemeTransitionCanvas(x, y, toDark) {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !document.body) {
    return () => {};
  }

  try {
    const overlay = document.createElement('div');
    overlay.className = 'theme-paint-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('popover', 'manual');
    overlay.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:none;background:transparent;pointer-events:none;overflow:hidden;';

    const canvas = document.createElement('canvas');
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.cssText = 'display:block;width:100%;height:100%;';
    overlay.appendChild(canvas);
    document.body.appendChild(overlay);

    if (typeof overlay.showPopover === 'function') {
      try { overlay.showPopover(); } catch {}
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      overlay.remove();
      return () => {};
    }
    ctx.scale(dpr, dpr);

    const maxR = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));
    const DURATION = 660;
    let rafId = 0;
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      try {
        canvas.width = 0;
        canvas.height = 0;
        if (typeof overlay.hidePopover === 'function') overlay.hidePopover();
      } catch {}
      try { overlay.remove(); } catch {}
    };

    // 3 gelombang sapuan halus seragam untuk Dark maupun Light Mode
    const waves = [
      { delay: 0.0,  span: 0.92, maxRadius: maxR * 1.04, thickness: 96, color: '61, 170, 55',  peakAlpha: toDark ? 0.34 : 0.28 },
      { delay: 0.08, span: 0.88, maxRadius: maxR * 0.92, thickness: 68, color: '255, 204, 42', peakAlpha: toDark ? 0.24 : 0.26 },
      { delay: 0.16, span: 0.84, maxRadius: maxR * 0.78, thickness: 50, color: '61, 170, 55',  peakAlpha: 0.18 },
    ];

    const startTime = performance.now();

    const renderWave = (now) => {
      if (cleaned) return;
      const t = Math.min(1, (now - startTime) / DURATION);
      ctx.clearRect(0, 0, vw, vh);
      ctx.globalCompositeOperation = toDark ? 'lighter' : 'source-over';

      for (const w of waves) {
        if (t < w.delay) continue;
        const wt = Math.min(1, (t - w.delay) / w.span);
        if (wt >= 1) continue;
        // Smooth wave easing (cubic-out)
        const ease = 1 - Math.pow(1 - wt, 3);
        const rOuter = Math.max(10, 12 + ease * w.maxRadius);
        const band = w.thickness * (0.65 + ease * 0.65);
        const rInner = Math.max(0, rOuter - band);
        const fade = Math.pow(1 - wt, 1.35) * w.peakAlpha;
        if (fade <= 0.004) continue;

        const grad = ctx.createRadialGradient(x, y, rInner, x, y, rOuter);
        grad.addColorStop(0, `rgba(${w.color}, 0)`);
        grad.addColorStop(0.55, `rgba(${w.color}, ${fade * 0.55})`);
        grad.addColorStop(0.84, `rgba(${w.color}, ${fade})`);
        grad.addColorStop(0.95, `rgba(255, 255, 255, ${fade * 0.35})`);
        grad.addColorStop(1, `rgba(${w.color}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, rOuter, 0, Math.PI * 2);
        ctx.fill();
      }

      if (t < 1) {
        rafId = window.requestAnimationFrame(renderWave);
      } else {
        cleanup();
      }
    };

    rafId = window.requestAnimationFrame(renderWave);
    window.setTimeout(cleanup, 850);
    return cleanup;
  } catch {
    return () => {};
  }
}
