import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SchoolPrayerSchedule, { useTodayPrayerSchedule } from './SchoolPrayerSchedule.jsx';
import { getPrayerPreferenceKey } from '../../utils/prayerPreferences.js';
import { Mosque } from '../ui/publicIconComponents.js';

export default function DashboardPrayerSchedule({
  user,
  variant = 'default',
  compact = false,
  className = '',
}) {
  const preferenceKey = getPrayerPreferenceKey(user);
  if (!preferenceKey) return null;
  return (
    <PrayerHeaderControl
      key={preferenceKey}
      reminderKey={`${preferenceKey}:reminder`}
      variant={variant}
      compact={compact}
      className={className}
    />
  );
}

function PrayerHeaderControl({ reminderKey, variant, compact, className }) {
  const [open, setOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState({});
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const prayerState = useTodayPrayerSchedule(reminderKey);
  const { schedule, nextPrayer, upcomingPrayer } = prayerState;

  const updatePopoverPosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.min(288, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const estimatedHeight = 360;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= estimatedHeight || spaceBelow >= rect.top
      ? Math.min(rect.bottom + 8, Math.max(12, window.innerHeight - estimatedHeight))
      : Math.max(12, rect.top - estimatedHeight - 8);
    setPopoverStyle({ top, left, width });
  };

  const handleToggle = (event) => {
    if (event) event.stopPropagation();
    if (!open) {
      updatePopoverPosition();
    }
    setOpen(prev => !prev);
  };

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (
        triggerRef.current?.contains(event.target) ||
        popoverRef.current?.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleViewportChange = () => updatePopoverPosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open]);

  const displayPrayer = nextPrayer || upcomingPrayer;
  const nextLabel = displayPrayer && schedule?.data?.times
    ? `${displayPrayer[1]} ${schedule.data.times[displayPrayer[0]]}`
    : 'Salat';

  const variantClasses = variant === 'heroChip'
    ? 'bg-white/20 hover:bg-white/30 text-white border border-white/25 backdrop-blur-xs h-7 px-2.5 rounded-[var(--ui-radius-small)] text-[10.5px] font-bold'
    : variant === 'primaryHeader'
      ? 'h-9 rounded-xl bg-slate-100 sm:bg-white/15 hover:bg-slate-200 sm:hover:bg-white/25 text-slate-700 sm:text-white border border-slate-200/90 sm:border-white/25'
      : 'h-9 rounded-xl bg-slate-100/80 sm:bg-white hover:bg-slate-200/80 sm:hover:bg-slate-50 text-slate-700 border border-slate-200/80 dark:bg-[#18181C] dark:border-white/10 dark:text-slate-200 dark:hover:bg-[#222228]';

  const sizeClasses = variant === 'heroChip'
    ? 'gap-1.5'
    : compact
      ? 'gap-1.5 px-2.5 text-[11px] font-bold'
      : 'gap-1.5 px-2.5 text-xs font-bold';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        onKeyDown={(e) => e.stopPropagation()}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Jadwal salat hari ini${displayPrayer && schedule?.data?.times ? ` (${nextLabel})` : ''}`}
        title={`Jadwal Salat Hari Ini${displayPrayer && schedule?.data?.times ? ` · Terdekat ${nextLabel} WIB` : ''}`}
        className={`relative inline-flex shrink-0 cursor-pointer items-center justify-center shadow-2xs transition-all active:scale-95 ${sizeClasses} ${variantClasses} ${className}`}
      >
        <Mosque size={variant === 'heroChip' ? 13 : 16} className="shrink-0" />
        <span className="whitespace-nowrap tabular-nums leading-none">
          {nextLabel}
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Jadwal Salat Hari Ini"
          style={popoverStyle}
          className="fixed z-[9999] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-[var(--ui-radius-card)] border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#121216] p-3.5 text-slate-800 dark:text-slate-100 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150"
        >
          <SchoolPrayerSchedule
            reminderKey={reminderKey}
            state={prayerState}
            onClose={() => setOpen(false)}
          />
        </div>,
        document.body
      )}
    </>
  );
}
