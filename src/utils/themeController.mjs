/**
 * Theme Controller (Deep Forest Emerald Dark Mode)
 * Mengikuti Modern Web Guidance:
 * - <meta name="color-scheme"> sinkron dengan :root color-scheme & kelas .dark Tailwind v4
 * - Two-state smart toggle: menyimpan override literal jika berbeda dari OS, menghapusnya saat kembali ke OS
 * - Sinkronisasi lintas-tab via storage event & listener prefers-color-scheme
 * - Transisi gelombang sapuan air via View Transitions API (expand saat ke dark, shrink saat ke light)
 */

import { runThemeTransitionCanvas } from './themeTransitionCanvas.mjs';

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
 * Hitung target tema berikutnya (Light Mode sebagai default utama):
 * - Masuk Dark Mode -> simpan 'dark'
 * - Kembali Light Mode -> simpan 'light' (atau hapus agar kembali ke default Light)
 */
export function computeNextThemeState(currentResolvedDark) {
  const nextDark = !currentResolvedDark;
  const nextScheme = nextDark ? 'dark' : 'light';
  return {
    nextDark,
    nextScheme,
    storedValue: nextDark ? 'dark' : 'light',
    metaContent: nextScheme,
  };
}

export function resolveIsDark(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  return getStoredTheme(storage) === 'dark';
}

export function applyThemeToDom(isDark, metaContent = null) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', Boolean(isDark));

  const resolvedMeta = metaContent !== null ? metaContent : (isDark ? 'dark' : 'light');
  let meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head?.appendChild(meta);
  }
  meta.setAttribute('content', resolvedMeta);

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
  return runThemeTransitionCanvas(x, y, toDark);
}

/**
 * Toggle tema dengan animasi pecahan balon berisi cat pudar dari titik tombol:
 * - Masuk Dark Mode: balon cat pecah di tombol, percikan cat pudar menyebar & tema gelap meluas mulus
 * - Kembali Light Mode: percikan cat pudar meletup saat tema gelap menyusut kembali ke titik tombol
 */
export function toggleThemeWithWave(event) {
  initThemeController();
  const currentDark = resolveIsDark();
  const { nextDark, storedValue, metaContent } = computeNextThemeState(currentDark);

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
