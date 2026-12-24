import { create } from 'zustand';
import { clearBrowserSession, readSessionUser as readSession, writeSessionUser, revokeBrowserSession } from '../../utils/browserSession.js';

/**
 * authStore.js (Monitoring)
 * Reads from the shared unified session (sessionStorage 'school_schedule_session_v1').
 * Login/logout is handled by the central LandingPage — this store is read-only.
 */


const useAuthStore = create((set, get) => ({
  user: readSession(),
  isLoggedIn: !!readSession(),

  // Sync from sessionStorage (call on mount)
  syncSession: () => {
    const session = readSession();
    set({ user: session, isLoggedIn: !!session });
  },

  // Fetch latest full student master data from server & sync session storage
  fetchStudentProfile: async () => {
    const current = get().user;
    if (!current?.sessionId || current?.role !== 'siswa') return null;
    try {
      const res = await fetch('/api/student/profile', {
        headers: { 'X-Session-Id': `${current.sessionId}` }
      });
      const json = await res.json();
      // Ignore responses from a session that logged out or switched accounts.
      if (get().user?.sessionId !== current.sessionId || readSession()?.sessionId !== current.sessionId) return null;
      if (res.ok && json.ok && json.data) {
        const d = json.data;
        const updated = {
          ...current,
          ...d,
          sessionId: current.sessionId,
          role: current.role,
          id: d.nis || current.id,
          nis: d.nis || current.nis || current.username,
          name: d.name || d.nama || d.namaSiswa || current.name,
          nama: d.nama || d.name || current.nama,
          namaSiswa: d.namaSiswa || d.name || current.namaSiswa,
          class_name: d.class_name || d.kelas || current.class_name,
          kelas: d.kelas || d.class_name || current.kelas,
          jurusan: d.jurusan || d.major || current.jurusan,
          major: d.major || d.jurusan || current.major,
          photo: d.photo || d.foto || current.photo || null,
          foto: d.foto || d.photo || current.foto || null,
          ttl: d.ttl || current.ttl || '',
          nisn: d.nisn || current.nisn || '',
          gender: d.gender || current.gender || '',
          card_token: d.card_token || current.card_token || '',
          pkl: d.pkl || current.pkl || null,
        };
        delete updated.authToken;
        delete updated.token;
        writeSessionUser(updated);
        set({ user: updated, isLoggedIn: true });
        return updated;
      }
    } catch (err) {
      console.warn('Failed to sync student profile:', err);
    }
    return null;
  },

  logout: async () => {
    const sessionId = get().user?.sessionId;
    await revokeBrowserSession(sessionId);
    clearBrowserSession(sessionId);
    set({ user: null, isLoggedIn: false });
    window.location.href = '/';
  },
}));

export default useAuthStore;

if (typeof window !== 'undefined') {
  window.addEventListener('session-updated', () => {
    useAuthStore.getState().syncSession();
  });
}
