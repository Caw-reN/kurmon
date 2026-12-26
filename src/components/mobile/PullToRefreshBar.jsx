import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from '../ui/publicIconComponents.js';

const PULL_THRESHOLD = 68;
const MAX_PULL = 110;

/**
 * Smart Mobile Pull-to-Refresh indicator attached to a scrollable container ref.
 * Activates only on mobile (< 1024px) when scrolled to top, no dialog open, and outside maps/inputs.
 */
export function PullToRefreshIndicator({ scrollRef, onRefresh, enabled = true }) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    const el = scrollRef?.current;
    if (!enabled || !el || typeof window === 'undefined') return undefined;

    const canStartPull = (target) => {
      if (window.innerWidth >= 1024) return false;
      if (refreshingRef.current) return false;
      if (el.scrollTop > 2) return false;
      if (document.querySelector('[role="dialog"]')) return false;
      if (target?.closest?.('.leaflet-container, input, textarea, select, [data-no-ptr="true"]')) return false;
      return true;
    };

    const handleTouchStart = (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      if (!canStartPull(e.target)) return;
      startYRef.current = e.touches[0].clientY;
      pullRef.current = 0;
    };

    const handleTouchMove = (e) => {
      if (startYRef.current === null || !e.touches || e.touches.length !== 1) return;
      if (el.scrollTop > 2) {
        startYRef.current = null;
        pullRef.current = 0;
        setPullDistance(0);
        return;
      }
      const dy = e.touches[0].clientY - startYRef.current;
      if (dy > 8) {
        const damped = Math.min(MAX_PULL, Math.round((dy - 8) * 0.52));
        pullRef.current = damped;
        setPullDistance(damped);
      } else {
        pullRef.current = 0;
        setPullDistance(0);
      }
    };

    const handleTouchEnd = async () => {
      if (startYRef.current === null) return;
      const dist = pullRef.current;
      startYRef.current = null;
      pullRef.current = 0;

      if (dist >= PULL_THRESHOLD && typeof onRefreshRef.current === 'function' && !refreshingRef.current) {
        refreshingRef.current = true;
        setRefreshing(true);
        setPullDistance(48);
        try {
          await Promise.resolve(onRefreshRef.current());
        } finally {
          setTimeout(() => {
            refreshingRef.current = false;
            setRefreshing(false);
            setPullDistance(0);
          }, 320);
        }
      } else {
        setPullDistance(0);
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [scrollRef, enabled]);

  if (pullDistance <= 0 && !refreshing) return null;

  const ready = pullDistance >= PULL_THRESHOLD;
  return (
    <div
      className="lg:hidden sticky top-1 z-30 flex justify-center pointer-events-none transition-all duration-150"
      style={{
        height: refreshing ? 40 : Math.min(44, Math.round(pullDistance * 0.65)),
        opacity: refreshing ? 1 : Math.min(1, pullDistance / 36),
      }}
      aria-live="polite"
    >
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-sm text-[11px] font-bold text-slate-700 self-center">
        <RefreshCw
          size={13}
          className={refreshing ? 'animate-spin text-[var(--ui-primary)]' : ready ? 'text-[var(--ui-primary)] transition-transform rotate-180' : 'text-slate-400 transition-transform'}
        />
        <span>{refreshing ? 'Menyegarkan data...' : ready ? 'Lepas untuk menyegarkan' : 'Tarik ke bawah untuk muat ulang'}</span>
      </div>
    </div>
  );
}

/**
 * Standardized lightweight skeleton card stack for mobile & desktop route transitions.
 */
export function RouteContentSkeleton() {
  return (
    <div className="flex flex-col w-full min-w-0 gap-4 animate-pulse" aria-label="Memuat halaman">
      <div className="bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-200/80 shrink-0" />
        <div className="flex-1 space-y-2 min-w-0">
          <div className="h-4 w-40 max-w-full bg-slate-200/80 rounded-md" />
          <div className="h-3 w-56 max-w-full bg-slate-100 rounded-md" />
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 p-3 flex flex-col justify-between">
            <div className="h-3 w-16 bg-slate-100 rounded" />
            <div className="h-6 w-12 bg-slate-200/80 rounded" />
          </div>
        ))}
      </div>
      <div className="bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 p-4 space-y-3">
        <div className="h-9 w-full bg-slate-100 rounded-[var(--ui-radius-small)]" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 w-full bg-slate-50 rounded-[var(--ui-radius-small)] border border-slate-100" />
        ))}
      </div>
    </div>
  );
}
