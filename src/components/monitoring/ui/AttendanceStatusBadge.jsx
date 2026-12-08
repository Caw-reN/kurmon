import { cn } from '@/lib/utils';
import { attendanceStatusKey, getAttendanceStatusVisual } from './attendanceStatusVisuals.mjs';
import {
  CheckCircle2,
  Clock,
  Info,
  HeartPulse,
  XCircle,
  Calendar,
  Star,
  Briefcase,
  HelpCircle,
} from '../../ui/publicIconComponents.js';

const ICONS = {
  hadir: CheckCircle2,
  terlambat: Clock,
  izin: Info,
  sakit: HeartPulse,
  alpa: XCircle,
  libur: Calendar,
  khusus: Star,
  dinas: Briefcase,
  cuti: Calendar,
  pending: Clock,
  approved: CheckCircle2,
  rejected: XCircle,
  unknown: HelpCircle,
};

export default function AttendanceStatusBadge({ status, label, className = '', compact = false }) {
  const key = attendanceStatusKey(status);
  const visual = getAttendanceStatusVisual(status);
  const StatusIcon = ICONS[key] || XCircle;

  return (
    <span className={cn(
      'inline-flex max-w-full items-center gap-1.5 rounded-[var(--ui-radius-small)] border font-semibold shadow-2xs',
      compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs',
      visual.badge,
      className,
    )}>
      <StatusIcon size={compact ? 11 : 13} className="shrink-0" />
      <span className="truncate">{label || visual.label}</span>
    </span>
  );
}
