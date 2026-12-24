/**
 * useBrowserSession — Hook terpusat untuk membaca profil dan ID sesi browser
 * 
 * S-01 FIX: Menggantikan pola duplikasi berikut yang tersebar di 50+ komponen:
 *   const sessionId = authUser?.sessionId || sessionUser?.sessionId || rawSession?.sessionId || '';
 *   const userRole  = authUser?.role || sessionUser?.role || rawSession?.role || 'guru';
 * 
 * @example
 *   import { useBrowserSession } from '../../hooks/useBrowserSession.js';
 *   const { token, role, userId, userName, isAdmin, isStudent } = useBrowserSession();
 */
import { useMemo } from 'react';
import useAuthStore from '../store/monitoring/authStore.js';
import { useDataStore } from '../store/useDataStore.js';

const ADMIN_ROLES    = ['admin', 'superadmin'];
const STAFF_ROLES    = ['admin', 'superadmin', 'kesiswaan', 'waka_kesiswaan', 'waka', 'kepsek', 'tu', 'bk', 'bpbk', 'piket', 'guru'];
const KESISWAAN_ROLES = ['admin', 'superadmin', 'kesiswaan', 'waka_kesiswaan', 'waka', 'kepsek'];
const BK_ROLES       = ['admin', 'superadmin', 'bk', 'bpbk', 'kesiswaan', 'waka_kesiswaan', 'waka', 'kepsek'];

/** Baca session dari sessionStorage/localStorage (sync) */
function readRawSession() {
  if (typeof window === 'undefined') return {};
  try {
    const raw =
      sessionStorage.getItem('school_schedule_session_v1') ||
      localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Hook utama — gunakan di dalam komponen React
 */
export function useBrowserSession() {
  const authUser    = useAuthStore(state => state.user);
  const sessionUser = useDataStore(state => state.currentUser);

  return useMemo(() => {
    const rawSession = readRawSession();

    const token =
      authUser?.sessionId    ||
      sessionUser?.sessionId ||
      rawSession?.sessionId  ||
      '';

    const role = String(
      authUser?.role    ||
      sessionUser?.role ||
      rawSession?.role  ||
      // B3-MINOR-C FIX: Ganti fallback dari 'guru' ke '' agar semua isXxx flag bernilai false
      // untuk pengguna yang tidak login (mencegah UI menampilkan konten yang salah)
      ''
    ).toLowerCase();

    const userId =
      authUser?.id          ||
      sessionUser?.id       ||
      rawSession?.id        ||
      authUser?.username    ||
      sessionUser?.username ||
      rawSession?.username  ||
      '';

    const userName =
      authUser?.name        ||
      sessionUser?.name     ||
      rawSession?.name      ||
      authUser?.username    ||
      sessionUser?.username ||
      rawSession?.username  ||
      '';

    return {
      /** ID sesi non-rahasia untuk mencocokkan sesi browser */
      token,
      /** ID sesi browser */
      sessionId: token,
      /** Role aktif pengguna (lowercase) */
      role,
      /** ID pengguna */
      userId,
      /** Nama lengkap pengguna */
      userName,
      /** true jika metadata sesi tersedia */
      isAuthenticated: Boolean(token),
      /** true jika admin atau superadmin */
      isAdmin: ADMIN_ROLES.includes(role),
      /** true jika staf sekolah (guru, admin, tu, bk, piket, dll) */
      isSchoolStaff: Boolean(token && role) && (STAFF_ROLES.includes(role) || role !== 'siswa'),
      /** true jika tim kesiswaan / waka kesiswaan */
      isKesiswaan: KESISWAAN_ROLES.includes(role) || 
        role.includes('kesiswaan') || role.includes('osis') ||
        Boolean(authUser?.isKesiswaan || sessionUser?.isKesiswaan || rawSession?.isKesiswaan) ||
        String(authUser?.subrole || sessionUser?.subrole || rawSession?.subrole || '').toLowerCase().includes('kesiswaan') ||
        String(authUser?.subrole || sessionUser?.subrole || rawSession?.subrole || '').toLowerCase().includes('osis') ||
        String(authUser?.division || sessionUser?.division || rawSession?.division || '').toLowerCase().includes('kesiswaan') ||
        String(authUser?.division || sessionUser?.division || rawSession?.division || '').toLowerCase().includes('osis'),
      /** true jika guru BK/BPBK */
      isBK: BK_ROLES.includes(role) ||
        role.includes('bk') || role.includes('bpbk') ||
        Boolean(authUser?.isBK || authUser?.isBPBK || sessionUser?.isBK || sessionUser?.isBPBK || rawSession?.isBK || rawSession?.isBPBK) ||
        ['bk', 'bpbk'].some(k => String(authUser?.subrole || sessionUser?.subrole || rawSession?.subrole || '').toLowerCase().includes(k)) ||
        ['bk', 'bpbk'].some(k => String(authUser?.division || sessionUser?.division || rawSession?.division || '').toLowerCase().includes(k)),
      /** true jika role adalah siswa */
      isStudent: role === 'siswa',
      /** true jika role adalah guru */
      isTeacher: role === 'guru',
      /** Object sesi terpadu dari authStore / sessionUser / rawSession */
      user: authUser || sessionUser || (Object.keys(rawSession).length > 0 ? rawSession : null),
      /** Object sesi mentah dari authStore (bisa null) */
      rawAuthUser: authUser,
    };
  }, [authUser, sessionUser]);
}

/**
 * Versi non-hook untuk digunakan di luar React (event handler, helper, dsb)
 */
export function getSessionIdSync() {
  const authStoreUser = useAuthStore.getState()?.user;
  const dataStoreUser = useDataStore.getState()?.currentUser;
  const rawSession = readRawSession();
  return authStoreUser?.sessionId || dataStoreUser?.sessionId || rawSession?.sessionId || '';
}

export default useBrowserSession;
