/**
 * Theme Controller (Deep Forest Emerald Dark Mode)
 * Mengikuti Modern Web Guidance:
 * - <meta name="color-scheme"> sinkron dengan :root color-scheme & kelas .dark Tailwind v4
 * - Two-state smart toggle: menyimpan override literal jika berbeda dari OS, menghapusnya saat kembali ke OS
 * - Sinkronisasi lintas-tab via storage event & listener prefers-color-scheme
 * - Transisi gelombang sapuan air via View Transitions API (expand saat ke dark, shrink saat ke light)
 */

export const THEME_STORAGE_KEY = 'color-scheme';
const listeners = new Set();
let initialized = false;

export function getSystemPrefersDark(matchMediaFn = typeof window !== 'undefined' ? window.matchMedia : null) {
  try {
    return Boolean(matchMediaFn && matchMediaFn('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
}

export function getStoredTheme(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const val = storage?.getItem(THEME_STORAGE_KEY);
    return val === 'dark' || val === 'light' ? val : null;
  } catch {
    return null;
  }
}

/**
 * Hitung target tema berikutnya sesuai pola two-state smart toggle:
 * - Jika target berbeda dari preferensi OS -> simpan literal ('dark' | 'light')
 * - Jika target sama dengan preferensi OS -> hapus key dari localStorage (kembali ikut sistem)
 */
export function computeNextThemeState(currentResolvedDark, systemPrefersDark) {
  const nextDark = !currentResolvedDark;
  const nextScheme = nextDark ? 'dark' : 'light';
  const systemScheme = systemPrefersDark ? 'dark' : 'light';
  const storedValue = nextScheme === systemScheme ? null : nextScheme;
  return {
    nextDark,
    nextScheme,
    storedValue,
    metaContent: storedValue || 'light dark',
  };
}

export function resolveIsDark() {
  const stored = getStoredTheme();
  if (stored === 'dark') return true;
  if (stored === 'light') return false;
  return getSystemPrefersDark();
}

export function applyThemeToDom(isDark, metaContent = null) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', Boolean(isDark));

  const stored = metaContent !== null ? metaContent : (getStoredTheme() || 'light dark');
  let meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head?.appendChild(meta);
  }
  meta.setAttribute('content', stored);

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', isDark ? '#09090B' : '#3DAA37');
  }
}

function notifyListeners() {
  const isDark = resolveIsDark();
  listeners.forEach((fn) => {
    try { fn(isDark); } catch {}
  });
}

export function initThemeController() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  applyThemeToDom(resolveIsDark());

  // Dengarkan perubahan preferensi OS (hanya berdampak jika belum ada override tersimpan)
  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      applyThemeToDom(resolveIsDark());
      notifyListeners();
    };
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
    else if (mq.addListener) mq.addListener(onSystemChange);
  } catch {}

  // Sinkronisasi lintas tab browser
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY || e.key === null) {
      applyThemeToDom(resolveIsDark());
      notifyListeners();
    }
  });
}

export function subscribeTheme(listener) {
  initThemeController();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function spawnPaintBalloonBurst(x, y, toDark) {
  if (typeof document === 'undefined' || !document.body) return () => {};
  try {
    const overlay = document.createElement('div');
    overlay.className = `theme-paint-overlay ${toDark ? 'theme-paint-to-dark' : 'theme-paint-to-light'}`;
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('popover', 'manual');
    overlay.style.background = 'transparent';
    overlay.style.border = 'none';
    overlay.style.padding = '0';
    overlay.style.margin = '0';
    overlay.style.width = '100vw';
    overlay.style.height = '100vh';
    overlay.style.maxWidth = 'none';
    overlay.style.maxHeight = 'none';

    const origin = document.createElement('div');
    origin.className = 'theme-paint-origin';
    origin.style.setProperty('--paint-x', `${Math.round(x)}px`);
    origin.style.setProperty('--paint-y', `${Math.round(y)}px`);

    const mist = document.createElement('span');
    mist.className = 'theme-paint-mist';
    origin.appendChild(mist);

    const ring = document.createElement('span');
    ring.className = 'theme-paint-pop-ring';
    origin.appendChild(ring);

    // 14 percikan cat pudar organik memakai 4 warna utama (#3DAA37, #FFCC2A, #2E8B27, #CCAA00)
    const palette = toDark
      ? [
          'rgba(61, 170, 55, 0.72)',
          'rgba(46, 139, 39, 0.72)',
          'rgba(255, 204, 42, 0.56)',
          'rgba(24, 24, 28, 0.78)',
          'rgba(204, 170, 0, 0.52)',
        ]
      : [
          'rgba(255, 204, 42, 0.65)',
          'rgba(61, 170, 55, 0.58)',
          'rgba(46, 139, 39, 0.48)',
          'rgba(248, 250, 252, 0.85)',
          'rgba(204, 170, 0, 0.52)',
        ];

    const droplets = [
      { angle: -165, dist: 155, w: 34, h: 24, blur: 2.2, dur: 700, delay: 0 },
      { angle: -138, dist: 220, w: 46, h: 32, blur: 3.5, dur: 760, delay: 15 },
      { angle: -115, dist: 140, w: 22, h: 16, blur: 1.2, dur: 640, delay: 25 },
      { angle: -88,  dist: 195, w: 38, h: 28, blur: 2.8, dur: 740, delay: 10 },
      { angle: -55,  dist: 130, w: 24, h: 18, blur: 1.4, dur: 620, delay: 30 },
      { angle: 25,   dist: 145, w: 28, h: 20, blur: 1.8, dur: 670, delay: 20 },
      { angle: 78,   dist: 240, w: 52, h: 34, blur: 4.0, dur: 800, delay: 5 },
      { angle: 112,  dist: 290, w: 62, h: 42, blur: 5.0, dur: 820, delay: 0 },
      { angle: 132,  dist: 210, w: 36, h: 26, blur: 2.4, dur: 730, delay: 18 },
      { angle: 148,  dist: 330, w: 58, h: 38, blur: 4.5, dur: 840, delay: 8 },
      { angle: 164,  dist: 260, w: 42, h: 28, blur: 3.0, dur: 770, delay: 14 },
      { angle: 178,  dist: 185, w: 26, h: 18, blur: 1.5, dur: 660, delay: 28 },
      { angle: 124,  dist: 135, w: 18, h: 14, blur: 1.0, dur: 600, delay: 35 },
      { angle: 156,  dist: 165, w: 20, h: 14, blur: 1.0, dur: 620, delay: 32 },
    ];

    droplets.forEach((d, idx) => {
      const rad = (d.angle * Math.PI) / 180;
      const dx = Math.round(Math.cos(rad) * d.dist);
      const dy = Math.round(Math.sin(rad) * d.dist);
      const drop = document.createElement('span');
      drop.className = 'theme-paint-drop';
      drop.style.width = `${d.w}px`;
      drop.style.height = `${d.h}px`;
      drop.style.background = palette[idx % palette.length];
      drop.style.setProperty('--dx', `${dx}px`);
      drop.style.setProperty('--dy', `${dy}px`);
      drop.style.setProperty('--drop-rot', `${d.angle}deg`);
      drop.style.setProperty('--drop-blur', `${d.blur}px`);
      drop.style.setProperty('--drop-dur', `${d.dur}ms`);
      drop.style.setProperty('--drop-delay', `${d.delay}ms`);
      origin.appendChild(drop);
    });

    overlay.appendChild(origin);
    document.body.appendChild(overlay);
    if (typeof overlay.showPopover === 'function') {
      try { overlay.showPopover(); } catch {}
    }

    const cleanup = () => {
      try {
        if (typeof overlay.hidePopover === 'function') overlay.hidePopover();
      } catch {}
      try { overlay.remove(); } catch {}
    };

    window.setTimeout(cleanup, 900);
    return cleanup;
  } catch {
    return () => {};
  }
}

/**
 * Toggle tema dengan animasi pecahan balon berisi cat pudar dari titik tombol:
 * - Masuk Dark Mode: balon cat pecah di tombol, percikan cat pudar menyebar & tema gelap meluas mulus
 * - Kembali Light Mode: percikan cat pudar meletup saat tema gelap menyusut kembali ke titik tombol
 */
export function toggleThemeWithWave(event) {
  initThemeController();
  const currentDark = resolveIsDark();
  const systemDark = getSystemPrefersDark();
  const { nextDark, storedValue, metaContent } = computeNextThemeState(currentDark, systemDark);

  const commitChange = () => {
    try {
      if (storedValue) localStorage.setItem(THEME_STORAGE_KEY, storedValue);
      else localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {}
    applyThemeToDom(nextDark, metaContent);
    notifyListeners();
  };

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    commitChange();
    return nextDark;
  }

  const prefersReducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  if (prefersReducedMotion) {
    commitChange();
    return nextDark;
  }

  // Hitung titik pusat tombol yang diklik sebagai titik pecahnya balon cat
  let x = window.innerWidth - 40;
  let y = 28;
  const targetEl = event?.currentTarget;
  if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
    const rect = targetEl.getBoundingClientRect();
    x = rect.left + rect.width / 2;
    y = rect.top + rect.height / 2;
  } else if (typeof event?.clientX === 'number' && typeof event?.clientY === 'number') {
    x = event.clientX;
    y = event.clientY;
  }

  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  if (typeof document.startViewTransition !== 'function') {
    spawnPaintBalloonBurst(x, y, nextDark);
    window.setTimeout(commitChange, 160);
    return nextDark;
  }

  const root = document.documentElement;
  root.style.setProperty('--theme-wave-x', `${Math.round(x)}px`);
  root.style.setProperty('--theme-wave-y', `${Math.round(y)}px`);
  root.style.setProperty('--theme-wave-r', `${Math.ceil(maxRadius)}px`);
  root.setAttribute('data-theme-transition', nextDark ? 'to-dark' : 'to-light');

  try {
    const transition = document.startViewTransition(() => {
      commitChange();
    });
    transition.ready.then(() => {
      spawnPaintBalloonBurst(x, y, nextDark);
    }).catch(() => {});
    transition.finished.finally(() => {
      root.removeAttribute('data-theme-transition');
    });
  } catch {
    root.removeAttribute('data-theme-transition');
    commitChange();
  }

  return nextDark;
}
