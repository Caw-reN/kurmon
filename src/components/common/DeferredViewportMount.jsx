import { useEffect, useRef, useState } from 'react';

/**
 * DeferredViewportMount — Menunda mount komponen berat (misalnya grafik Recharts)
 * hingga area kartu mendekati viewport menggunakan IntersectionObserver,
 * sehingga bundel besar tidak menghambat render pertama dashboard.
 */
export default function DeferredViewportMount({
  children,
  fallback = null,
  rootMargin = '160px',
  minHeightClass = 'min-h-[240px]',
}) {
  const containerRef = useRef(null);
  const [isVisible, setIsVisible] = useState(
    () => typeof window === 'undefined' || typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (isVisible) return undefined;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible, rootMargin]);

  if (isVisible) return children;

  return (
    <div ref={containerRef} className={`w-full h-full ${minHeightClass}`}>
      {fallback || (
        <div className="h-full min-h-[240px] w-full rounded-[var(--ui-radius-card)] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111114] p-4 animate-pulse flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="h-4 w-40 rounded-md bg-slate-200/80 dark:bg-zinc-800" />
            <div className="h-5 w-20 rounded-full bg-slate-100 dark:bg-zinc-800/80" />
          </div>
          <div className="my-4 flex-1 rounded-xl bg-slate-100/80 dark:bg-zinc-900" />
          <div className="h-3 w-32 rounded-md bg-slate-100 dark:bg-zinc-800/70" />
        </div>
      )}
    </div>
  );
}
