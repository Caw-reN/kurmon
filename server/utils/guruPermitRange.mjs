export const GURU_PERMIT_ADMIN_NOTES_KEY = 'guru_permit_admin_notes';

export function normalizePermitPersonType(rawType) {
  return String(rawType || '').toLowerCase().trim() === 'karyawan' ? 'karyawan' : 'guru';
}

export function resolvePermitPersonType(code, storedType, teacherMap = {}, staffMap = {}) {
  const codeKey = String(code || '').trim().toLowerCase();
  const inStaff = Boolean(codeKey && staffMap && staffMap[codeKey]);
  const inTeacher = Boolean(codeKey && teacherMap && teacherMap[codeKey]);
  if (inStaff && !inTeacher) return 'karyawan';
  if (inTeacher && !inStaff) return 'guru';
  return normalizePermitPersonType(storedType);
}

/**
 * Validasi dan ekspansi rentang tanggal izin/sakit guru/karyawan secara UTC-safe
 * (bebas pergeseran timezone, tanpa batas maksimal hari, dan tidak pernah 0 hari secara diam-diam).
 */
export function expandPermitDateRange(startDate, endDate) {
  const isoPattern = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const startStr = String(startDate || '').trim();
  const endStr = String(endDate || startStr).trim();

  if (!isoPattern.test(startStr) || !isoPattern.test(endStr)) {
    throw new Error('Format tanggal tidak valid. Gunakan format YYYY-MM-DD.');
  }

  const start = new Date(`${startStr}T00:00:00Z`);
  const end = new Date(`${endStr}T00:00:00Z`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start.toISOString().slice(0, 10) !== startStr ||
    end.toISOString().slice(0, 10) !== endStr
  ) {
    throw new Error('Tanggal tidak ditemukan pada kalender.');
  }

  if (end < start) {
    throw new Error('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
  }

  const totalDays = Math.floor((end - start) / 86400000) + 1;

  const dates = [];
  for (let i = 0; i < totalDays; i++) {
    const cur = new Date(start.getTime() + i * 86400000);
    dates.push(cur.toISOString().slice(0, 10));
  }
  return dates;
}

export function isStrictAdminSession(session) {
  if (!session || typeof session !== 'object') return false;
  const userRole = String(session.role || '').toLowerCase().trim();
  const username = String(session.username || '').toLowerCase().trim();
  return (
    ['admin', 'superadmin', 'super_admin'].includes(userRole) ||
    username === 'admin' ||
    Boolean(session.isSuperAdmin) ||
    Boolean(session.isAdmin)
  );
}

export async function loadPermitAdminNotes(dbPool) {
  if (!dbPool) return {};
  try {
    const res = await dbPool.query(
      'SELECT data FROM app_data WHERE store_key = $1 LIMIT 1',
      [GURU_PERMIT_ADMIN_NOTES_KEY]
    );
    const raw = res?.rows?.[0]?.data;
    if (!raw) return {};
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export async function savePermitAdminNotes(dbPool, notesMap) {
  if (!dbPool) return;
  await dbPool.query(
    `INSERT INTO app_data (store_key, data, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (store_key) DO UPDATE SET data = $2, updated_at = NOW()`,
    [GURU_PERMIT_ADMIN_NOTES_KEY, JSON.stringify(notesMap || {})]
  );
}
