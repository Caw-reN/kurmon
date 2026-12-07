import { cn } from '@/lib/utils';
import { attendanceStatusKey, getAttendanceStatusVisual } from './attendanceStatusVisuals.mjs';
import { publicIcons } from './publicIcons.js';

const ICONS = {
  hadir: publicIcons.statusSuccess,
  terlambat: publicIcons.statusLate,
  izin: publicIcons.statusInfo,
  sakit: publicIcons.statusSick,
  alpa: publicIcons.statusDanger,
  libur: publicIcons.statusHoliday,
  khusus: '/icons/034-star.svg',
  dinas: publicIcons.statusInfo,
  cuti: publicIcons.statusHoliday,
  pending: publicIcons.statusLate,
  approved: publicIcons.statusSuccess,
  rejected: publicIcons.statusDanger,
  unknown: publicIcons.help,
};

export default function AttendanceStatusBadge({ status, label, className = '', compact = false }) {
  const key = attendanceStatusKey(status);
  const visual = getAttendanceStatusVisual(status);
  const iconSrc = ICONS[key] || publicIcons.statusDanger;

  return (
    <span className={cn(
      'inline-flex max-w-full items-center gap-1.5 rounded-[var(--ui-radius-small)] border font-semibold shadow-2xs',
      compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs',
      visual.badge,
      className,
    )}>
      <img src={iconSrc} alt="" className={cn('shrink-0 object-contain', compact ? 'h-[11px] w-[11px]' : 'h-[13px] w-[13px]')} />
      <span className="truncate">{label || visual.label}</span>
    </span>
  );
}
