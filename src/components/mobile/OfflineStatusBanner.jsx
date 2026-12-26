import { useEffect, useState, useRef } from 'react';
import { AlertTriangle, Wifi, X } from '../ui/publicIconComponents.js';
import { useSwipeToDismiss } from '../../hooks/useSwipeToDismiss.js';

/**
 * OfflineStatusBanner — Banner status koneksi internet (offline / kembali online)
 * Ramah mobile & PWA, mendukung swipe-to-dismiss, tanpa emoji mentah.
 */
export default function OfflineStatusBanner() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [showReconnected, setShowReconnected] = useState(false);
  const [dismissedOffline, setDismissedOffline] = useState(false);
  const wasOfflineRef = useRef(false);
  const reconnectTimerRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleOffline = () => {
      wasOfflineRef.current = true;
      setIsOnline(false);
      setDismissedOffline(false);
      setShowReconnected(false);
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      setDismissedOffline(false);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setShowReconnected(true);
        if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = window.setTimeout(() => {
          setShowReconnected(false);
        }, 3500);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    };
  }, []);

  const handleDismiss = () => {
    if (!isOnline) {
      setDismissedOffline(true);
    } else {
      setShowReconnected(false);
    }
  };

  const swipe = useSwipeToDismiss({ onDismiss: handleDismiss, threshold: 70 });

  const visible = (!isOnline && !dismissedOffline) || (isOnline && showReconnected);
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[max(0.75rem,env(safe-area-inset-top,0px))] inset-x-0 z-[9995] flex justify-center px-3 pointer-events-none print:hidden"
    >
      <div
        {...swipe.handlers}
        style={swipe.style}
        className={`pointer-events-auto inline-flex max-w-md w-full sm:w-auto items-center justify-between gap-2.5 rounded-full px-3.5 py-2 text-xs font-bold shadow-lg backdrop-blur-md border transition-all animate-in fade-in slide-in-from-top-2 duration-200 ${
          !isOnline
            ? 'bg-amber-950/92 text-amber-50 border-amber-400/35'
            : 'bg-emerald-950/92 text-emerald-50 border-emerald-400/35'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
              !isOnline
                ? 'bg-amber-400/20 text-amber-300'
                : 'bg-emerald-400/20 text-emerald-300'
            }`}
          >
            {!isOnline ? <AlertTriangle size={13} /> : <Wifi size={13} />}
          </span>
          <span className="truncate leading-snug">
            {!isOnline
              ? 'Koneksi terputus · Menampilkan data tersimpan'
              : 'Koneksi internet kembali tersambung'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-none bg-transparent text-white/75 hover:bg-white/15 hover:text-white cursor-pointer transition-colors"
          aria-label="Tutup status koneksi"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
