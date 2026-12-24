export function getPrayerPreferenceKey(user) {
  const role = String(user?.role || '').trim().toLowerCase();
  const legacyAdmin = ['admin', 'superadmin', 'super_admin'].includes(role);
  const account = [user?.username, user?.nis, user?.code, user?.id]
    .map(value => String(value ?? '').trim().toLowerCase())
    .find(Boolean) || (legacyAdmin ? 'admin' : '');
  if (!account) return null;
  return `school-prayer-schedule:${role === 'siswa' ? 'student' : 'staff'}:${account}`;
}
