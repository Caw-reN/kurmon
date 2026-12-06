const activeStatuses = new Set(['aktif', 'active']);
const completedStatuses = new Set(['selesai', 'completed', 'lulus']);
const dateKey = value => String(value || '').slice(0, 10);

export function hasConfirmedPklParticipation(eligibleClass, placement, hasLogbook) {
  return Boolean(eligibleClass && (placement || hasLogbook));
}

export function isActivePklAttendanceDate(date, placement, settings = {}) {
  if (!activeStatuses.has(String(placement?.status || '').trim().toLowerCase())) return false;
  const start = dateKey(placement.start_date || settings.startDate);
  const end = dateKey(placement.end_date || settings.endDate);
  return (!start || date >= start) && (!end || date <= end);
}

export function usesPklAttendanceOnDate({ date, today, placement, settings, hasPklCheckin }) {
  if (isActivePklAttendanceDate(date, placement, settings)) return true;
  if (date >= today) return false;
  if (hasPklCheckin) return true;
  const status = String(placement?.status || '').trim().toLowerCase();
  const start = dateKey(placement?.start_date);
  const end = dateKey(placement?.end_date);
  return completedStatuses.has(status) && Boolean(start && end && date >= start && date <= end);
}
