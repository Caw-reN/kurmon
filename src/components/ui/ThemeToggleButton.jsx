import React, { useEffect, useState } from 'react';
import { Moon, Sun } from './publicIconComponents.js';
import { initThemeController, resolveIsDark, subscribeTheme, toggleThemeWithWave } from '../../utils/themeController.mjs';

/**
 * Tombol toggle Dark Mode / Light Mode dengan ikon outline resmi (Sun/Moon)
 * dan animasi transisi gelombang sapuan air dari titik tombol.
 */
export default function ThemeToggleButton({ className = '', size = 16, variant = 'default' }) {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window === 'undefined') return false;
    initThemeController();
    return resolveIsDark();
  });

  useEffect(() => {
    return subscribeTheme((nextDark) => setIsDark(nextDark));
  }, []);

  const baseTone =
    variant === 'light-on-dark'
      ? 'bg-white/10 hover:bg-white/20 text-white border-white/20'
      : 'bg-white dark:bg-[#18181b] hover:bg-slate-50 dark:hover:bg-[#27272a] text-slate-600 dark:text-emerald-400 border-slate-200/80 dark:border-zinc-800';

  return (
    <button
      type="button"
      onClick={(e) => toggleThemeWithWave(e)}
      aria-label={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
      title={isDark ? 'Mode Terang' : 'Mode Gelap'}
      className={`inline-flex items-center justify-center w-9 h-9 rounded-[var(--ui-radius-control)] border shadow-2xs transition-all duration-150 active:scale-95 cursor-pointer shrink-0 ${baseTone} ${className}`}
    >
      {isDark ? <Sun size={size} /> : <Moon size={size} />}
    </button>
  );
}
