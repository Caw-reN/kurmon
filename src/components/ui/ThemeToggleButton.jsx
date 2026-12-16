import React, { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from './publicIconComponents.js';
import { initThemeController, resolveIsDark, subscribeTheme, toggleThemeWithWave } from '../../utils/themeController.mjs';

/**
 * Tombol toggle Dark Mode / Light Mode dengan ikon outline resmi (Sun/Moon),
 * animasi klik spring-squish, ledakan bomb cat/air saat ke Dark Mode,
 * dan efek tersedot kembali ke dalam tombol saat ke Light Mode.
 */
export default function ThemeToggleButton({ className = '', size = 16, variant = 'default' }) {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window === 'undefined') return false;
    initThemeController();
    return resolveIsDark();
  });
  const [clickAnim, setClickAnim] = useState('');
  const animTimerRef = useRef(null);

  useEffect(() => {
    return subscribeTheme((nextDark) => setIsDark(nextDark));
  }, []);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  const handleClick = (e) => {
    setClickAnim('');
    window.requestAnimationFrame(() => {
      setClickAnim('theme-btn-pop');
    });
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    animTimerRef.current = window.setTimeout(() => setClickAnim(''), 440);
    toggleThemeWithWave(e);
  };

  const baseTone =
    variant === 'light-on-dark'
      ? 'bg-white/10 hover:bg-white/20 text-white border-transparent'
      : 'bg-white dark:bg-[#18181C] hover:bg-slate-100 dark:hover:bg-[#222228] text-slate-700 dark:text-[#FFCC2A] border-transparent';

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
      title={isDark ? 'Mode Terang' : 'Mode Gelap'}
      className={`theme-toggle-btn inline-flex items-center justify-center w-9 h-9 rounded-[var(--ui-radius-control)] border transition-colors duration-150 cursor-pointer shrink-0 ${baseTone} ${clickAnim} ${className}`}
    >
      <span key={isDark ? 'sun' : 'moon'} className="theme-icon-swap inline-flex items-center justify-center">
        {isDark ? <Sun size={size} /> : <Moon size={size} />}
      </span>
    </button>
  );
}
