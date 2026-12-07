import { CalendarDays, CheckCircle2, CircleHelp, Clock3, FileText, HeartPulse, ShieldAlert, Sparkles, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { attendanceStatusKey, getAttendanceStatusVisual } from './attendanceStatusVisuals.mjs';

const ICONS = {
  hadir: CheckCircle2,
  terlambat: Clock3,
  izin: FileText,
  sakit: HeartPulse,
  alpa: XCircle,
  libur: CalendarDays,
  khusus: Sparkles,
  dinas: FileText,
  cuti: CalendarDays,
  pending: Clock3,
  approved: CheckCircle2,
  rejected: XCircle,
  unknown: CircleHelp,
};

export default function AttendanceStatusBadge({ status, label, className = '', compact = false }) {
  const key = attendanceStatusKey(status);
  const visual = getAttendanceStatusVisual(status);
  const Icon = ICONS[key] || ShieldAlert;

  return (
    <span className={cn(
      'inline-flex max-w-full items-center gap-1.5 rounded-[var(--ui-radius-small)] border font-semibold shadow-2xs',
      compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs',
      visual.badge,
      className,
    )}>
      <Icon size={compact ? 11 : 13} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{label || visual.label}</span>
    </span>
  );
}
