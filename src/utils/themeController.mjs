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
    themeColorMeta.setAttribute('content', isDark ? '#09090b' : '#064e3b');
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

function spawnTsunamiWaveOverlay(toDark) {
  if (typeof document === 'undefined' || !document.body) return () => {};
  try {
    const overlay = document.createElement('div');
    overlay.className = `theme-tsunami-overlay ${toDark ? 'theme-tsunami-to-dark' : 'theme-tsunami-to-light'}`;
    overlay.setAttribute('aria-hidden', 'true');
    // Gunakan Popover Top Layer agar ombak SVG meluncur mulus di ATAS ::view-transition
    overlay.setAttribute('popover', 'manual');
    overlay.style.background = 'transparent';
    overlay.style.border = 'none';
    overlay.style.padding = '0';
    overlay.style.margin = '0';
    overlay.style.width = '100vw';
    overlay.style.height = '100vh';
    overlay.style.maxWidth = 'none';
    overlay.style.maxHeight = 'none';

    const gradId1 = toDark ? 'tsunamiBodyDark' : 'tsunamiBodyLight';
    const gradId2 = toDark ? 'tsunamiFoamDark' : 'tsunamiFoamLight';

    const bodyStops = toDark
      ? `<stop offset="0%" stop-color="#34d399" stop-opacity="0"/>
         <stop offset="38%" stop-color="#10b981" stop-opacity="0.38"/>
         <stop offset="72%" stop-color="#065f46" stop-opacity="0.62"/>
         <stop offset="100%" stop-color="#09090b" stop-opacity="0.82"/>`
      : `<stop offset="0%" stop-color="#6ee7b7" stop-opacity="0"/>
         <stop offset="40%" stop-color="#10b981" stop-opacity="0.34"/>
         <stop offset="75%" stop-color="#a7f3d0" stop-opacity="0.52"/>
         <stop offset="100%" stop-color="#ffffff" stop-opacity="0.68"/>`;

    const foamStops = toDark
      ? `<stop offset="0%" stop-color="#6ee7b7" stop-opacity="0.72"/>
         <stop offset="55%" stop-color="#10b981" stop-opacity="0.32"/>
         <stop offset="100%" stop-color="#09090b" stop-opacity="0"/>`
      : `<stop offset="0%" stop-color="#ffffff" stop-opacity="0.82"/>
         <stop offset="55%" stop-color="#34d399" stop-opacity="0.35"/>
         <stop offset="100%" stop-color="#10b981" stop-opacity="0"/>`;

    overlay.innerHTML = `
      <div class="theme-tsunami-crest">
        <svg viewBox="0 0 320 1000" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="${gradId1}" x1="0%" y1="0%" x2="100%" y2="0%">
              ${bodyStops}
            </linearGradient>
            <linearGradient id="${gradId2}" x1="0%" y1="0%" x2="100%" y2="0%">
              ${foamStops}
            </linearGradient>
          </defs>
          <!-- Layer 1: Gelombang utama ombak tsunami -->
          <path d="M110,0 C35,120 165,240 85,375 C15,495 155,635 72,770 C20,860 115,935 90,1000 L320,1000 L320,0 Z" fill="url(#${gradId1})" />
          <!-- Layer 2: Gulungan puncak ombak bercahaya -->
          <g class="theme-tsunami-foam">
            <path d="M98,0 C22,125 152,245 72,380 C2,500 142,640 58,775 C10,862 104,938 80,1000 L148,1000 C172,930 78,855 126,768 C206,632 68,494 138,374 C216,240 88,120 164,0 Z" fill="url(#${gradId2})" />
            <path d="M104,0 C28,122 158,242 78,378 C8,498 148,638 64,772 C16,860 108,936 84,1000" fill="none" stroke="${toDark ? '#a7f3d0' : '#ffffff'}" stroke-width="4" stroke-opacity="0.72" />
          </g>
        </svg>
      </div>
    `;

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

    window.setTimeout(cleanup, 960);
    return cleanup;
  } catch {
    return () => {};
  }
}

/**
 * Toggle tema dengan animasi gelombang air / tsunami super halus:
 * - Masuk Dark Mode: ombak tsunami emerald menyapu mulus dari kanan ke kiri
 * - Kembali ke Light Mode: ombak surut mulus dari kiri ke kanan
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

  if (typeof document.startViewTransition !== 'function') {
    spawnTsunamiWaveOverlay(nextDark);
    window.setTimeout(commitChange, 320);
    return nextDark;
  }

  const root = document.documentElement;
  root.setAttribute('data-theme-transition', nextDark ? 'to-dark' : 'to-light');

  try {
    const transition = document.startViewTransition(() => {
      commitChange();
    });
    transition.ready.then(() => {
      spawnTsunamiWaveOverlay(nextDark);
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
