import { lazy, Suspense, useState, useEffect, useCallback } from 'react';
import { applyDocumentBranding, resetDocumentBranding } from './utils/branding.js';
import { clearLegacyLocalStorage, getDatabaseSnapshot, setDatabaseSnapshot, subscribeDatabaseSnapshot } from './utils/dataSource.js';
import { useDataStore } from './store/useDataStore.js';
import { Navigate, Outlet, BrowserRouter, Routes, Route } from 'react-router-dom';

import { BarChart2, AlertTriangle, Lightbulb, Wrench, ArrowRight } from 'lucide-react';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import GlobalDialogProvider from './components/GlobalDialogProvider.jsx';
import PwaInstallPrompt from './components/PwaInstallPrompt.jsx';
import PermissionPromptModal from './components/PermissionPromptModal.jsx';
import GlobalBroadcastAlert from './components/notifications/GlobalBroadcastAlert.jsx';
import GlobalAlertModal from './components/notifications/GlobalAlertModal.jsx';
import { saveOfflineSnapshot, loadOfflineSnapshot } from './utils/offlineStorage.js';
import { useSessionExpiry } from './hooks/useSessionExpiry.js';

// Pre-hydrate snapshot immediately from cache so branding (school name, primary color) is ready synchronously on frame 0
if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
  try {
    const brandRaw = localStorage.getItem("kurmon_branding_cache");
    if (brandRaw) {
      const parsedBrand = JSON.parse(brandRaw);
      if (parsedBrand?.appSettings) {
        setDatabaseSnapshot({ appSettings: parsedBrand.appSettings });
        applyDocumentBranding(parsedBrand.appSettings);
        try {
          useDataStore.getState().setAppSettings((prev) => ({ ...prev, ...parsedBrand.appSettings }));
        } catch (err) {
          console.debug?.("Failed to pre-hydrate appSettings from branding cache:", err);
        }
      }
    } else {
      const raw = localStorage.getItem("kurmon_offline_payload");
      if (raw) {
        const parsed = JSON.parse(raw);
        const payload = parsed?.payload || (typeof parsed === "object" && !parsed._savedAt ? parsed : null);
        if (payload?.appSettings) {
          setDatabaseSnapshot(payload);
          applyDocumentBranding(payload.appSettings);
          try {
            useDataStore.getState().setAppSettings((prev) => ({ ...prev, ...payload.appSettings }));
          } catch (err) {
            console.debug?.("Failed to pre-hydrate appSettings from offline payload:", err);
          }
        }
      }
    }
  } catch (err) {
    console.debug?.("Error during initial pre-hydrate snapshot:", err);
  }
}

// Preload route chunks in parallel with initial API fetch to prevent loading waterfall & double loader
if (typeof window !== "undefined") {
  const pathname = window.location.pathname || "";
  if (pathname.startsWith("/dashboard")) {
    import("./AdminApp.jsx");
    import("./pages/DashboardPage.jsx");
  } else if (pathname === "/" || pathname === "") {
    import("./pages/LandingPage.jsx");
  }
}

// ── Core schedule app (lazy)
const AdminApp = lazy(() => import("./AdminApp.jsx"));
const LandingPage = lazy(() => import("./pages/LandingPage.jsx"));
const GlobalMaintenancePage = lazy(() => import("./components/maintenance/GlobalMaintenancePage.jsx"));

// ── Public schedule pages
const JadwalPage = lazy(() => import('./pages/JadwalPage.jsx'));
const DenahPage = lazy(() => import('./pages/DenahPage.jsx'));
const SilabusPage = lazy(() => import('./pages/SilabusPage.jsx'));
const MateriAjarPage = lazy(() => import('./pages/MateriAjarPage.jsx'));
const KalenderPage = lazy(() => import('./pages/KalenderPage.jsx'));
const StrukturOrganisasiPage = lazy(() => import('./pages/StrukturOrganisasiPage.jsx'));

// ── Public Layout
const PublicLayout = lazy(() => import("./components/layout/PublicLayout.jsx"));

// ── Public Monitoring page
const PklLocationsPage = lazy(() => import("./pages/monitoring/public/PklLocationsPage.jsx"));
const ValidasiSiswa = lazy(() => import("./pages/ValidasiSiswa.jsx"));
const PrestasiPage = lazy(() => import("./pages/PrestasiPage.jsx"));

// ── Monitoring — Admin
const MonitoringAdminLayout = lazy(() => import("./components/monitoring/layout/AdminLayout.jsx"));
const MonitoringAdminDashboard = lazy(() => import("./pages/admin/dashboard/Dashboard.jsx"));
const MonitoringImportData = lazy(() => import("./pages/admin/master_data/ImportData.jsx"));
const MonitoringDataSiswa = lazy(() => import("./pages/admin/master_data/DataSiswa.jsx"));
const MonitoringDataPerusahaan = lazy(() => import("./pages/admin/master_data/DataPerusahaan.jsx"));
const MonitoringDataGuru = lazy(() => import("./pages/admin/master_data/DataGuru.jsx"));
const MonitoringJurnalAdmin = lazy(() => import("./pages/admin/pkl/JurnalAdmin.jsx"));
const MonitoringLaporanAdmin = lazy(() => import("./pages/admin/pkl/LaporanAdmin.jsx"));
const MonitoringPenugasanGuru = lazy(() => import("./pages/admin/pkl/PenugasanGuru.jsx"));
const MonitoringAbsensiSettings = lazy(() => import("./pages/admin/hikvision/AbsensiSettings.jsx"));
const MonitoringFiturManagement = lazy(() => import("./pages/admin/pengaturan/FiturManagement.jsx"));

// ── Monitoring — Student
const MonitoringStudentLayout = lazy(() => import("./components/monitoring/layout/StudentLayout.jsx"));
const MonitoringStudentDashboard = lazy(() => import("./pages/monitoring/student/Dashboard.jsx"));
const MonitoringAbsensi = lazy(() => import("./pages/monitoring/student/Absensi.jsx"));
const MonitoringLogbook = lazy(() => import("./pages/monitoring/student/Logbook.jsx"));
const MonitoringLokasiPKL = lazy(() => import("./pages/monitoring/student/LokasiPKL.jsx"));
const MonitoringRiwayatAbsensi = lazy(() => import("./pages/monitoring/student/RiwayatAbsensi.jsx"));
const MonitoringProfilSiswa = lazy(() => import("./pages/monitoring/student/ProfilSiswa.jsx"));
const AdministrasiSiswa = lazy(() => import("./pages/monitoring/student/AdministrasiSiswa.jsx"));
const KartuPelajarSiswa = lazy(() => import("./pages/monitoring/student/KartuPelajar.jsx"));

// ── Monitoring — Teacher (Guru Pembimbing PKL)
const MonitoringTeacherLayout = lazy(() => import("./components/monitoring/layout/TeacherLayout.jsx"));
const MonitoringTeacherDashboard = lazy(() => import("./pages/monitoring/teacher/Dashboard.jsx"));
const MonitoringKunjunganPKL = lazy(() => import("./pages/monitoring/teacher/KunjunganPKL.jsx"));
const MonitoringValidasiJurnal = lazy(() => import("./pages/monitoring/teacher/ValidasiJurnal.jsx"));
const MonitoringSiswaBinaan = lazy(() => import("./pages/monitoring/teacher/SiswaBinaan.jsx"));
const KelolaAdministrasiPKL = lazy(() => import("./pages/admin/pkl/KelolaAdministrasiPKL.jsx"));

// ── Session helpers
const SESSION_KEY = "school_schedule_session_v1";

// Synchronize session from localStorage to sessionStorage on load (ensuring single account per browser device across tabs)
try {
  const localSess = localStorage.getItem(SESSION_KEY);
  const sessionSess = sessionStorage.getItem(SESSION_KEY);
  if (localSess && !sessionSess) {
    sessionStorage.setItem(SESSION_KEY, localSess);
  }
} catch (e) {
  console.warn("Session sync from localStorage failed", e);
}

const getSession = () => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const s = raw ? JSON.parse(raw) : null;
    return s?.authToken && s?.role ? s : null;
  } catch { /* intentionally ignored — session parse failure means no session */ return null; }
};

// ── Protected route wrapper (for monitoring & admin routes)
const ProtectedRoute = ({ allowedRoles, isLoginPage = false }) => {
  const session = getSession();

  // If user is NOT logged in:
  if (!session) {
    // Allow login page (/dashboard/*) to render so Login form appears
    if (isLoginPage) return <Outlet />;
    // Otherwise redirect unauthenticated users to home page
    return <Navigate to="/" replace />;
  }

  const role = (session.role || '').toLowerCase();

  const isRolePermitted = () => {
    if (!allowedRoles) return true;
    if (allowedRoles.includes(role)) return true;
    // Jika rute mengizinkan staf/guru/admin/karyawan/waka, maka semua subrole, waka_*, custom_*, piket, kesiswaan juga diizinkan
    const allowsStaff = allowedRoles.some(r => ['admin', 'guru', 'karyawan', 'tu', 'waka'].includes(r));
    if (allowsStaff && role !== 'siswa') return true;
    return false;
  };

  // If user IS logged in but role is not permitted for this route:
  if (!isRolePermitted()) {
    if (role === 'siswa') return <Navigate to="/student" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};

const DEFAULT_LOADER_TITLE = "Sedang Menyiapkan Ruang Kelas...";

const LOADING_TIPS = [
  "Guru piket dapat menambahkan pelanggaran siswa secara cepat melalui menu Piket Harian.",
  "Anda dapat memperbarui profil, mengubah password, atau mengganti username langsung dengan mengklik foto profil Anda.",
  "Waka Kurikulum dapat mengunggah file CSV guru & siswa untuk memperbarui data massal.",
  "Pastikan izin akses GPS pada peramban Anda aktif agar absensi guru KBM tervalidasi dengan tepat.",
  "Susunan letak bangku dan tata ruang kelas dapat diubah secara visual dan interaktif di tab Denah.",
  "Laporan kehadiran guru dapat diekspor langsung ke berkas Excel yang siap cetak.",
  "Buku bimbingan konseling membantu mencatat tindak lanjut setiap kejadian siswa secara terpadu."
];

const GlobalLoader = ({ title = DEFAULT_LOADER_TITLE, showTip = true, error = null }) => {
  const brandSnapshot = getDatabaseSnapshot();
  const appSettings = brandSnapshot?.appSettings || {};
  const brandName = appSettings.appName || "KG2 School";
  const primaryColor = appSettings.primaryColor || "#064e3b";

  const [tip, setTip] = useState("");
  useEffect(() => {
    if (showTip) {
      const idx = Math.floor(Math.random() * LOADING_TIPS.length);
      setTip(LOADING_TIPS[idx]);
    }
  }, [showTip]);

  return (
    <div 
      className="flex min-h-screen w-full flex-col items-center justify-center relative overflow-hidden font-sans text-slate-700 bg-white p-4"
      style={{ backgroundColor: "var(--ui-bg-page, #f4f6f8)" }}
    >
      <div className="relative z-10 flex flex-col items-center justify-center max-w-md w-full px-4 text-center">
        
        {/* Maskot KIGU Loading Animation */}
        <div className="relative flex flex-col items-center justify-center mb-2">
          {!error && (
            <style>{`
              @keyframes kiguRunMotion {
                0% { transform: translateX(-6px) translateY(0px) rotate(-3deg) scale(1); }
                25% { transform: translateX(0px) translateY(-8px) rotate(1.5deg) scale(1.03); }
                50% { transform: translateX(6px) translateY(-1px) rotate(3deg) scale(0.99); }
                75% { transform: translateX(0px) translateY(-7px) rotate(-1deg) scale(1.02); }
                100% { transform: translateX(-6px) translateY(0px) rotate(-3deg) scale(1); }
              }
              @keyframes kiguShadowPulse {
                0%, 50%, 100% { transform: scaleX(1) scaleY(1); opacity: 0.48; }
                25%, 75% { transform: scaleX(0.76) scaleY(0.85); opacity: 0.28; }
              }
              @keyframes kiguSpeedStreak {
                0% { transform: translateX(18px); opacity: 0; }
                30% { opacity: 0.65; }
                100% { transform: translateX(-28px); opacity: 0; }
              }
              @keyframes kiguTrackSlide {
                0% { transform: translateX(-100%); }
                100% { transform: translateX(220%); }
              }
              .kigu-run-sprite {
                animation: kiguRunMotion 0.9s ease-in-out infinite;
                will-change: transform;
              }
              .kigu-run-shadow {
                animation: kiguShadowPulse 0.9s ease-in-out infinite;
              }
              .kigu-speed-line-1 { animation: kiguSpeedStreak 0.85s linear infinite; }
              .kigu-speed-line-2 { animation: kiguSpeedStreak 0.85s linear 0.3s infinite; }
              .kigu-speed-line-3 { animation: kiguSpeedStreak 0.85s linear 0.55s infinite; }
              .kigu-track-bar { animation: kiguTrackSlide 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite; }
            `}</style>
          )}
          <div className="relative w-32 h-32 sm:w-36 sm:h-36 flex items-center justify-center">
            {/* Subtle glow backdrop */}
            <div 
              className="absolute w-24 h-24 rounded-full blur-xl opacity-30 animate-pulse pointer-events-none"
              style={{ backgroundColor: primaryColor }}
            />
            {/* Animated motion speed lines */}
            {!error && (
              <div className="absolute inset-y-4 -left-4 flex flex-col justify-center gap-2.5 pointer-events-none z-0">
                <span className="kigu-speed-line-1 block h-1 w-6 rounded-full" style={{ backgroundColor: primaryColor }} />
                <span className="kigu-speed-line-2 block h-1 w-8 rounded-full opacity-75" style={{ backgroundColor: primaryColor }} />
                <span className="kigu-speed-line-3 block h-1 w-5 rounded-full opacity-60" style={{ backgroundColor: primaryColor }} />
              </div>
            )}
            {/* Mascot Image */}
            <img 
              src={error ? "/maskot/05-Ekspresi/kara-terkejut.svg" : "/maskot/03-Gerak/kara-berlari.svg"} 
              alt={error ? "Kara Perlu Perhatian" : "Kara Sedang Memuat"}
              className={`w-full h-full object-contain relative z-10 drop-shadow-sm select-none ${error ? '' : 'kigu-run-sprite'}`}
              loading="eager"
              onError={(e) => {
                e.currentTarget.src = "/maskot/07-Adaptasi/kara-avatar.svg";
              }}
            />
          </div>
          {/* Ground reflection shadow */}
          <div className={`w-20 h-2 bg-slate-300/60 rounded-full blur-xs mt-0.5 ${error ? 'animate-pulse' : 'kigu-run-shadow'}`} />
          {/* Moving loading progress bar */}
          {!error && (
            <div className="w-40 h-1.5 bg-slate-200/80 rounded-full overflow-hidden mt-3.5">
              <div
                className="kigu-track-bar h-full w-1/2 rounded-full"
                style={{ backgroundColor: primaryColor }}
              />
            </div>
          )}
        </div>

        {/* Text Area */}
        <div className="text-center mt-5 w-full">
          <h1 className="text-slate-800 text-xl sm:text-2xl font-black tracking-tight mb-1.5">
            {title}
          </h1>
          <p className="text-slate-400 text-xs font-semibold leading-relaxed max-w-[290px] mx-auto">
            Sedang mengonfigurasi pengaturan sistem {brandName} dan memuat dasbor...
          </p>

          {showTip && tip && (
            <div className="mt-6 pt-3.5 border-t border-slate-100 text-left max-w-sm mx-auto bg-slate-50/70 p-3.5 rounded-[var(--ui-radius-card,1rem)] border border-slate-200/70 shadow-2xs">
              <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase flex items-center gap-1.5 mb-1">
                <Lightbulb size={13} className="text-amber-500 shrink-0" />
                <span>Tips Hari Ini</span>
              </span>
              <p className="text-slate-600 text-[11px] leading-relaxed font-semibold">{tip}</p>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-3 bg-rose-50 border border-rose-200 px-4 py-3 rounded-[var(--ui-radius-control)] text-rose-700 w-full shadow-sm text-left">
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-500" />
            <span className="text-xs font-semibold">{error}</span>
          </div>
        )}
      </div>
    </div>
  );
};

const Spinner = () => <GlobalLoader title={DEFAULT_LOADER_TITLE} showTip={true} />;


// Cache TTL constant — defined outside component to avoid useEffect dependency warning
const OFFLINE_CACHE_KEY = "kurmon_offline_payload";
const OFFLINE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

export default function App() {
  const [dbLoaded, setDbLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [isFatalOffline, setIsFatalOffline] = useState(false);
  const [sessionWarning, setSessionWarning] = useState(false);
  const appSettingsFromStore = useDataStore((state) => state.appSettings);

  // F-10 FIX: Auto-logout saat sesi tidak aktif selama 8 jam
  const handleSessionExpired = useCallback(() => {
    try {
      sessionStorage.removeItem('school_schedule_session_v1');
      localStorage.removeItem('school_schedule_session_v1');
    } catch (err) {
      console.warn("Could not clear session storage on expiration:", err);
    }
    // Hard reload ke halaman utama agar semua state bersih
    window.location.replace('/');
  }, []);

  const handleSessionWarning = useCallback(() => {
    setSessionWarning(true);
    // Sembunyikan peringatan setelah 30 detik (user mungkin sudah klik extend)
    setTimeout(() => setSessionWarning(false), 30000);
  }, []);

  // Cek apakah sesi aktif (hanya jalankan session expiry jika user sudah login)
  const hasActiveSession = Boolean(
    typeof sessionStorage !== 'undefined' &&
    sessionStorage.getItem('school_schedule_session_v1')
  );

  useSessionExpiry({
    timeoutMs: 8 * 60 * 60 * 1000, // 8 jam
    enabled: hasActiveSession,
    onExpired: handleSessionExpired,
    onWarning: handleSessionWarning,
  });

  useEffect(() => {
    const snapSettings = getDatabaseSnapshot().appSettings;
    if (snapSettings) {
      applyDocumentBranding(snapSettings);
      try {
        useDataStore.getState().setAppSettings((prev) => ({ ...prev, ...snapSettings }));
      } catch (err) {
        console.warn("Failed to sync snapSettings to useDataStore:", err);
      }
    }
    return subscribeDatabaseSnapshot((snapshot) => {
      if (snapshot?.appSettings) {
        applyDocumentBranding(snapshot.appSettings);
        try {
          useDataStore.getState().setAppSettings((prev) => ({ ...prev, ...snapshot.appSettings }));
        } catch (err) {
          console.warn("Failed to sync snapshot appSettings:", err);
        }
      }
    });
  }, []);

  useEffect(() => {
    const loadDbData = async () => {
      try {
        const res = await fetch("/api/data/public");
        if (!res.ok) throw new Error(`Gagal memuat data dari database (HTTP ${res.status})`);
        const result = await res.json();
        if (result.ok && result.payload) {
          const nextPayload = { ...result.payload, currentUser: null };
          if (nextPayload.adminUser) delete nextPayload.adminUser.password;
          if (Array.isArray(nextPayload.teachers)) {
            nextPayload.teachers = nextPayload.teachers.map((t) => { const s = { ...t }; delete s.password; return s; });
          }
          setDatabaseSnapshot(nextPayload);
          if (nextPayload?.appSettings) {
            try {
              useDataStore.getState().setAppSettings((prev) => ({ ...prev, ...nextPayload.appSettings }));
            } catch (err) {
              console.warn("Failed to update appSettings from loadDbData:", err);
            }
          }
          // PRELOAD HERO IMAGE FOR LANDING PAGE (LCP OPTIMIZATION)
          if (nextPayload?.appSettings?.heroImage && !document.getElementById('preload-hero')) {
            const link = document.createElement('link');
            link.id = 'preload-hero';
            link.rel = 'preload';
            link.as = 'image';
            link.href = nextPayload.appSettings.heroImage;
            document.head.appendChild(link);
          }
          // Simpan backup offline ke IndexedDB (bebas dari batas kuota 5MB localStorage)
          saveOfflineSnapshot(nextPayload).catch((e) => {
            console.warn("Gagal menyimpan backup offline ke IndexedDB", e);
          });
        } else {
          setDatabaseSnapshot({});
        }
        clearLegacyLocalStorage();
        setDbLoaded(true);
      } catch (err) {
        console.error("Database connection error:", err);
        setError(err.message || "Gagal menghubungkan ke database server.");
        
        let recovered = false;
        try {
          const offlineData = await loadOfflineSnapshot();
          if (offlineData?.payload) {
            const { payload: parsed, isFresh } = offlineData;
            setDatabaseSnapshot(parsed);
            if (parsed?.appSettings?.heroImage && !document.getElementById('preload-hero')) {
              const link = document.createElement('link');
              link.id = 'preload-hero';
              link.rel = 'preload';
              link.as = 'image';
              link.href = parsed.appSettings.heroImage;
              document.head.appendChild(link);
            }
            recovered = true;
            if (isFresh) {
              console.info(`Recovered database snapshot from offline backup (${offlineData.source}, fresh).`);
            } else {
              console.warn("Offline backup sudah kadaluarsa (>24 jam). Digunakan sementara.");
            }
          }
        } catch (recoverErr) {
          console.warn("Gagal memuat backup offline", recoverErr);
        }

        if (!recovered) {
          setDatabaseSnapshot({});
          resetDocumentBranding();
          setIsFatalOffline(true);
        } else {
          setDbLoaded(true);
        }
        clearLegacyLocalStorage();
      }
    };
    loadDbData();
  }, []);


  if (!dbLoaded && !isFatalOffline) {
    return <GlobalLoader title="Sedang Menyiapkan Ruang Kelas..." showTip={true} error={error} />;
  }

  if (isFatalOffline) {
    throw new Error(error || "Koneksi ke server utama terputus dan tidak ada data luring (cache) yang tersedia.");
  }

  const appSettings = appSettingsFromStore || getDatabaseSnapshot()?.appSettings || {};
  const session = getSession();
  const isAdmin = session && (session.role === 'admin' || session.role === 'superadmin');
  const isMaintenanceActive = Boolean(appSettings?.maintenance?.isActive);

  // Jika sistem dalam pemeliharaan dan pengguna bukan Super Admin, tampilkan Layar Pemeliharaan
  if (isMaintenanceActive && !isAdmin) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<Spinner />}>
          <GlobalMaintenancePage 
            maintenance={appSettings.maintenance} 
            appSettings={appSettings} 
            onAdminLoginSuccess={() => window.location.reload()}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  const featureSettings = getDatabaseSnapshot().featureSettings || {};
  const featureEnabled = (key) => featureSettings?.[key] !== false;

  return (
    <ErrorBoundary>
      <GlobalDialogProvider>
        <BrowserRouter>
          {/* Banner Peringatan Elegan untuk Admin saat Mode Maintenance Aktif */}
          {isMaintenanceActive && isAdmin && (
            <div className="w-full bg-amber-50 border-b border-amber-300/80 px-3 sm:px-6 py-2 text-amber-950 backdrop-blur-md z-50 shrink-0 shadow-2xs">
              <div className="flex items-center justify-between gap-3 max-w-7xl mx-auto w-full text-xs font-bold">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/20 text-amber-800 shrink-0 border border-amber-300/60 shadow-2xs">
                    <Wrench size={13} className="animate-spin" style={{ animationDuration: '6s' }} />
                  </span>
                  <span className="truncate font-extrabold text-amber-900 tracking-tight text-[11px] sm:text-xs">
                    Perhatian: Mode Pemeliharaan Sistem sedang AKTIF untuk Guru, Siswa, dan Pengunjung Publik.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.__setActiveTab) {
                      window.__setActiveTab('pesan');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[var(--ui-radius-control)] bg-amber-700/10 hover:bg-amber-700/20 text-amber-900 border border-amber-300/90 text-[10px] sm:text-[11px] font-black tracking-tight shrink-0 transition-all cursor-pointer shadow-2xs active:scale-95"
                >
                  <span>Kelola di Menu Pesan</span>
                  <ArrowRight size={12} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          )}

          {/* Global Broadcast Alert Banner & Popup Modal dari Admin */}
          <GlobalBroadcastAlert broadcastAlert={appSettings?.broadcastAlert} currentUser={session} />
          <GlobalAlertModal broadcastAlert={appSettings?.broadcastAlert} currentUser={session} />

          <Suspense fallback={<Spinner />}>
          <Routes>
          {/* ── Public Routes with Shared Layout ── */}
          <Route element={<PublicLayout />}>
            {/* ── Public / Landing (Login Portal) ── */}
            <Route path="/" element={<LandingPage />} />

            {/* ── Public Kurikulum pages ── */}
            <Route path="/jadwal" element={<JadwalPage />} />
            <Route path="/denah" element={featureEnabled("publicDenah") ? <DenahPage /> : <Navigate to="/" replace />} />
            <Route path="/silabus" element={featureEnabled("teacherSyllabus") ? <SilabusPage /> : <Navigate to="/" replace />} />
            <Route path="/materi-ajar" element={featureEnabled("teacherSyllabus") ? <MateriAjarPage /> : <Navigate to="/" replace />} />
            <Route path="/kalender" element={featureEnabled("publicCalendar") ? <KalenderPage /> : <Navigate to="/" replace />} />
            <Route path="/struktur" element={<StrukturOrganisasiPage />} />

            {/* ── Public Monitoring page ── */}
            <Route path="/validasi-siswa" element={<ValidasiSiswa />} />
            <Route path="/pkl-locations" element={<PklLocationsPage />} />
            <Route path="/lokasi-pkl" element={<PklLocationsPage />} />
            <Route path="/prestasi" element={<PrestasiPage />} />
          </Route>

          {/* ── Admin & Guru & Karyawan (Schedule App) ── */}
          <Route element={<ProtectedRoute allowedRoles={["admin", "superadmin", "guru", "karyawan", "tu", "waka", "piket", "bk", "kepsek"]} isLoginPage={true} />}>
            <Route path="/dashboard/*" element={<AdminApp />} />
          </Route>
          <Route path="/teacher/*" element={<Navigate to="/dashboard" replace />} />

          {/* ── Monitoring Admin (Hubin / SuperAdmin) has been migrated into AdminApp.jsx ── */}

          {/* ── Monitoring Guru Pembimbing ── */}
          <Route element={<ProtectedRoute allowedRoles={["guru", "admin"]} />}>
            <Route path="/pkl-teacher" element={<MonitoringTeacherLayout />}>
              <Route index element={<MonitoringTeacherDashboard />} />
              <Route path="kunjungan" element={<MonitoringKunjunganPKL />} />
              <Route path="validasi" element={<MonitoringValidasiJurnal />} />
              <Route path="siswa" element={<MonitoringSiswaBinaan />} />
              <Route path="laporan" element={<MonitoringLaporanAdmin />} />
              <Route path="administrasi" element={<KelolaAdministrasiPKL />} />
            </Route>
          </Route>

          {/* ── Monitoring Siswa ── */}
          <Route element={<ProtectedRoute allowedRoles={["siswa"]} />}>
            <Route path="/student" element={<MonitoringStudentLayout />}>
              <Route index element={<MonitoringStudentDashboard />} />
              <Route path="absensi" element={<MonitoringAbsensi />} />
              <Route path="logbook" element={<MonitoringLogbook />} />
              <Route path="lokasi" element={<MonitoringLokasiPKL />} />
              <Route path="riwayat" element={<MonitoringRiwayatAbsensi />} />
              <Route path="profil" element={<MonitoringProfilSiswa />} />
              <Route path="administrasi" element={<AdministrasiSiswa />} />
              <Route path="kartu-pelajar" element={<KartuPelajarSiswa />} />
            </Route>
          </Route>

          {/* ── 404 fallback ── */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <PwaInstallPrompt />
        <PermissionPromptModal />
      </Suspense>
        </BrowserRouter>
      </GlobalDialogProvider>

      {/* F-10: Session expiry warning banner — muncul 5 menit sebelum auto-logout */}
      {sessionWarning && (
        <div
          role="alert"
          style={{
            position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
            zIndex: 9999, display: 'flex', alignItems: 'center', gap: '12px',
            background: 'rgba(15,23,42,0.92)', backdropFilter: 'blur(12px)',
            color: '#f8fafc', padding: '14px 20px', borderRadius: '14px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.12)',
            fontSize: '14px', fontWeight: '600', maxWidth: '420px', width: 'calc(100vw - 48px)'
          }}
        >
          <AlertTriangle size={22} className="text-amber-400 shrink-0" />
          <span style={{ flex: 1 }}>Sesi Anda akan berakhir dalam <strong>5 menit</strong> karena tidak ada aktivitas.</span>
          <button
            onClick={() => { setSessionWarning(false); }}
            style={{
              background: '#22c55e', color: '#fff', border: 'none',
              borderRadius: '8px', padding: '6px 14px', cursor: 'pointer',
              fontWeight: '700', fontSize: '13px', whiteSpace: 'nowrap'
            }}
          >
            Lanjutkan
          </button>
        </div>
      )}
    </ErrorBoundary>
  );
}
