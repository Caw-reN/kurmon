import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import useAuthStore from './authStore.js';
import useAbsensiStore from './absensiStore.js';
import { useAppStore } from '../useAppStore.js';
import { getDatabaseSnapshot, setDatabaseSnapshot } from '../../utils/dataSource.js';

const readStoredToken = () => {
  try {
    const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw)?.authToken || null : null;
  } catch {
    return null;
  }
};

/**
 * fiturStore.js
 * Zustand store untuk kontrol fitur oleh Admin.
 * Setiap fitur bisa di-ON/OFF — efeknya langsung terlihat di Panel Siswa & Guru.
 */




export const FITUR_CONFIG = [
  {
    key: 'absensi',
    label: 'Absensi Harian',
    description: 'Akses absensi siswa PKL dan absensi mandiri guru.',
    category: 'Presensi',
    affectedRoles: ['siswa', 'guru'],
    icon: 'CheckCircle2',
    critical: true, // tidak bisa dimatikan tanpa konfirmasi
  },
  {
    key: 'jurnal',
    label: 'Jurnal & Logbook',
    description: 'Siswa mengisi jurnal kegiatan harian; guru dapat memvalidasi.',
    category: 'PKL Siswa',
    affectedRoles: ['siswa', 'guru'],
    icon: 'BookOpen',
    critical: false,
  },
  {
    key: 'lokasi_pkl',
    label: 'Update Lokasi PKL',
    description: 'Siswa dapat mengatur dan memperbarui lokasi tempat PKL mereka.',
    category: 'PKL Siswa',
    affectedRoles: ['siswa'],
    icon: 'MapPin',
    critical: false,
  },
  {
    key: 'administrasi_pkl',
    label: 'Administrasi PKL Siswa',
    description: 'Siswa dapat mengajukan surat pengantar dan mutasi tempat PKL.',
    category: 'PKL Siswa',
    affectedRoles: ['siswa'],
    icon: 'FolderOpen',
    critical: false,
  },
  {
    key: 'kartu_pelajar',
    label: 'Kartu Pelajar Digital',
    description: 'Siswa dapat melihat dan mengajukan pembaruan kartu pelajar digital.',
    category: 'PKL Siswa',
    affectedRoles: ['siswa'],
    icon: 'CreditCard',
    critical: false,
  },
  {
    key: 'laporan',
    label: 'Laporan & Rekap',
    description: 'Guru dan Admin dapat mengakses laporan kehadiran dan jurnal.',
    category: 'Guru & Admin',
    affectedRoles: ['admin', 'guru'],
    icon: 'FileBarChart2',
    critical: false,
  },
  {
    key: 'validasi_jurnal',
    label: 'Validasi Jurnal oleh Guru',
    description: 'Guru pembimbing dapat menyetujui atau menolak jurnal siswa.',
    category: 'Guru & Admin',
    affectedRoles: ['guru'],
    icon: 'BadgeCheck',
    critical: false,
  },
  {
    key: 'profil_siswa',
    label: 'Edit Profil Siswa',
    description: 'Siswa dapat melihat dan mengedit data profil pribadi mereka.',
    category: 'PKL Siswa',
    affectedRoles: ['siswa'],
    icon: 'UserCog',
    critical: false,
  },
  { key: 'attendanceCorrections', label: 'Koreksi Absensi', description: 'Pengajuan guru dan peninjauan koreksi oleh pengelola.', category: 'Presensi', affectedRoles: ['guru', 'admin'], icon: 'ClipboardCheck' },
  { key: 'attendanceExport', label: 'Ekspor Presensi', description: 'Tombol unduh rekap presensi pada panel pengelola.', category: 'Presensi', affectedRoles: ['admin'], icon: 'FileSpreadsheet' },
  { key: 'attendanceQr', label: 'Absensi QR Guru', description: 'Izinkan verifikasi kode QR pada absensi mandiri guru.', category: 'Presensi', affectedRoles: ['guru'], icon: 'QrCode' },
  { key: 'attendanceGps', label: 'Absensi GPS Guru', description: 'Izinkan validasi lokasi untuk absensi mandiri guru.', category: 'Presensi', affectedRoles: ['guru'], icon: 'MapPin' },
  { key: 'attendancePhoto', label: 'Absensi Foto Guru', description: 'Izinkan verifikasi foto pada absensi mandiri guru.', category: 'Presensi', affectedRoles: ['guru'], icon: 'Camera' },
  { key: 'teacherSyllabus', label: 'Materi Ajar Guru', description: 'Akses materi ajar pada panel guru dan halaman publik.', category: 'Guru & Admin', affectedRoles: ['guru', 'publik'], icon: 'BookOpen' },
  { key: 'dashboardMessages', label: 'Pesan Dashboard', description: 'Menu pengelolaan pengumuman pada panel admin.', category: 'Guru & Admin', affectedRoles: ['admin'], icon: 'MessageSquare' },
  { key: 'show_dashboard_logs_siswa', label: 'Aktivitas Dashboard Siswa', description: 'Tampilkan riwayat aktivitas pada dashboard siswa.', category: 'PKL Siswa', affectedRoles: ['siswa'], icon: 'LayoutDashboard' },
  { key: 'publicCalendar', label: 'Kalender Akademik Publik', description: 'Halaman dan pintasan kalender untuk pengunjung.', category: 'Layanan Publik', affectedRoles: ['publik'], icon: 'CalendarDays' },
  { key: 'publicDenah', label: 'Denah Sekolah Publik', description: 'Halaman dan pintasan denah untuk pengunjung.', category: 'Layanan Publik', affectedRoles: ['publik'], icon: 'MapPin' },
];

const defaultFitur = () => Object.fromEntries(FITUR_CONFIG.map(({ key }) => [key, true]));
const applyServerFitur = (settings) => {
  const fitur = { ...defaultFitur() };
  for (const [key, value] of Object.entries(settings)) {
    if (typeof value === 'boolean') fitur[key] = value;
  }
  if (typeof settings.absensi === 'boolean' && typeof settings.attendance !== 'boolean') {
    fitur.attendance = settings.absensi;
  } else if (typeof settings.attendance === 'boolean' && typeof settings.absensi !== 'boolean') {
    fitur.absensi = settings.attendance;
  }
  const mergedFeatureSettings = {
    ...(useAppStore.getState().featureSettings || {}),
    ...settings,
    ...(typeof fitur.absensi === 'boolean' ? { absensi: fitur.absensi, attendance: fitur.attendance ?? fitur.absensi } : {}),
  };
  useFiturStore.setState({ fitur });
  useAppStore.setState({ featureSettings: mergedFeatureSettings });
  try {
    const snap = getDatabaseSnapshot() || {};
    setDatabaseSnapshot({ ...snap, featureSettings: mergedFeatureSettings });
  } catch {}
};

const useFiturStore = create(
  persist(
    (set, get) => ({
      // Semua fitur aktif by default
      fitur: defaultFitur(),
      syncStatus: 'loading',

      /** Cek apakah fitur tertentu aktif */
      isFiturAktif: (key) => {
        const fiturObj = get().fitur || {};
        if (key === 'jurnal' || key === 'jurnal_harian' || key === 'logbook') {
          if (fiturObj.jurnal === false || fiturObj.jurnal_harian === false || fiturObj.logbook === false) {
            return false;
          }
        }
        return fiturObj[key] ?? true;
      },

      /** Toggle fitur on/off */
      toggleFitur: async (key) => {
        return get().setFitur(key, get().fitur[key] === false);
      },

      /** Set fitur ke nilai spesifik */
      setFitur: async (key, value) => {
        if (!/^[a-zA-Z][a-zA-Z0-9_]{0,60}$/.test(key)) throw new Error('Kunci fitur tidak valid.');
        const boolVal = Boolean(value);
        const patch = key === 'absensi' || key === 'attendance'
          ? { absensi: boolVal, attendance: boolVal }
          : { [key]: boolVal };
        const saved = await get().saveFiturToServer(patch);
        applyServerFitur(saved);
      },

      /** Reset semua ke default (semua aktif) */
      resetFitur: async () => {
        const saved = await get().saveFiturToServer(defaultFitur());
        applyServerFitur(saved);
      },

      fetchFiturFromServer: async () => {
        set({ syncStatus: 'loading' });
        try {
          const authUser = useAuthStore.getState().user;
          const token = authUser?.authToken || readStoredToken();
          const headers = token ? { Authorization: `Bearer ${token}` } : {};
          const res = await fetch("/api/settings/feature", { headers });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          if (data.ok && data.data && typeof data.data === 'object') {
            applyServerFitur(data.data);
            if (data.data.absensiMetode || data.data.absensiGpsConfig || data.data.metode || data.data.gpsConfig) {
              useAbsensiStore.getState().hydrateFromServer({
                metode: data.data.absensiMetode || data.data.metode,
                gpsConfig: data.data.absensiGpsConfig || data.data.gpsConfig,
              });
            }
            set({ syncStatus: 'ready' });
          } else {
            throw new Error('Respons pengaturan fitur tidak valid.');
          }
        } catch (e) {
          console.error("Failed to fetch features", e);
          set({ syncStatus: 'error' });
        }
      },
      
      saveFiturToServer: async (patch) => {
          const authUser = useAuthStore.getState().user;
          const token = authUser?.authToken || readStoredToken();
          if (!token) throw new Error('Sesi admin tidak tersedia. Masuk kembali sebelum menyimpan.');
          const res = await fetch("/api/settings/feature", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(patch)
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || `Gagal menyimpan fitur (HTTP ${res.status}).`);
          set({ syncStatus: 'ready' });
          return data.data;
      },
    }),
    {
      name: 'pkl-fitur-settings',
      partialize: (state) => ({ fitur: state.fitur }),
    }
  )
);

export default useFiturStore;
