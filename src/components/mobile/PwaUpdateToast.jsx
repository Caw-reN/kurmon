import { useEffect, useState } from 'react';
import { RefreshCw, X } from '../ui/publicIconComponents.js';
import { useSwipeToDismiss } from '../../hooks/useSwipeToDismiss.js';

/**
 * PwaUpdateToast — Notifikasi pill non-intrusif ketika Service Worker PWA
 * mendeteksi versi aplikasi baru, agar pengguna bisa memuat ulang tanpa kehilangan input.
 */
export default function PwaUpdateToast() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isReloading, setIsReloading] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    if (window.__kurmonPwaUpdateReady) {
      setUpdateAvailable(true);
    }

    const handleUpdateAvailable = () => {
      setUpdateAvailable(true);
    };

    window.addEventListener('kurmon:pwa-update-available', handleUpdateAvailable);
    return () => {
      window.removeEventListener('kurmon:pwa-update-available', handleUpdateAvailable);
    };
  }, []);

  const handleDismiss = () => {
    setUpdateAvailable(false);
  };

  const handleApplyUpdate = async () => {
    if (isReloading) return;
    setIsReloading(true);
    try {
      if (typeof window.__kurmonApplyPwaUpdate === 'function') {
        await window.__kurmonApplyPwaUpdate();
      }
    } catch {
      // fallback reload below
    }
    window.location.reload();
  };

  const swipe = useSwipeToDismiss({ onDismiss: handleDismiss, threshold: 70 });

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(5.1rem+env(safe-area-inset-bottom,0px))] md:bottom-5 inset-x-0 z-[9994] flex justify-center px-3 pointer-events-none print:hidden"
    >
      <div
        {...swipe.handlers}
        style={swipe.style}
        className="pointer-events-auto inline-flex max-w-md w-full sm:w-auto items-center justify-between gap-2.5 rounded-full bg-slate-900/95 dark:bg-zinc-900/95 text-white border border-white/15 px-3.5 py-2 text-xs font-bold shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
            <RefreshCw size={13} className={isReloading ? 'animate-spin' : ''} />
          </span>
          <span className="truncate leading-snug">Versi baru aplikasi tersedia</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isReloading}
            onClick={handleApplyUpdate}
            className="rounded-full bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1 text-[11px] font-black tracking-tight border-none cursor-pointer transition-colors disabled:opacity-60"
          >
            {isReloading ? 'Memuat...' : 'Muat Ulang'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="flex h-6 w-6 items-center justify-center rounded-full border-none bg-transparent text-white/70 hover:bg-white/15 hover:text-white cursor-pointer transition-colors"
            aria-label="Tutup pemberitahuan pembaruan"
          >
            <X size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
