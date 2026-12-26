import { useState, useEffect, useMemo, useRef, Suspense, useCallback } from 'react';
import { useNavigate, NavLink, Outlet, useLocation, Navigate } from 'react-router-dom';
import useAuthStore from '../../../store/monitoring/authStore';
import useFiturStore from '../../../store/monitoring/fiturStore';
import { useAppStore } from '../../../store/useAppStore.js';
import { writeSessionUser } from '../../../utils/adminHelpers.js';
import { studentIcons } from '../ui/studentIcons.js';
import { GraduationCap, Fingerprint, History, ClipboardList, MapPin, FileText, CreditCard, User, Compass, Bell, Settings, LogOut, Lock, X, Calendar, Megaphone, AlertCircle } from '../../ui/publicIconComponents.js';
import ThemeToggleButton from '../../ui/ThemeToggleButton.jsx';
import DashboardPrayerSchedule from '../../common/DashboardPrayerSchedule.jsx';
import { resolveDashboardCalendarNote } from '../../../utils/dashboardCalendarStatus.js';
import { buildStudentNotifications } from '../../../utils/studentNotifications.js';
import { getSchoolDate } from '../../../utils/schoolDate.js';
import { PullToRefreshIndicator, RouteContentSkeleton } from '../../mobile/PullToRefreshBar.jsx';

/**
 * StudentLayout.jsx — 100% Matched with User Reference Screenshot
 */

const navItems = [
  { to: '/student',               label: 'Beranda',          icon: GraduationCap, iconSrc: studentIcons.beranda,       end: true, fiturKey: null },
  { to: '/student/absensi',       label: 'Absensi',          icon: Fingerprint,   iconSrc: studentIcons.absensi,       fiturKey: 'absensi' },
  { to: '/student/riwayat',       label: 'Riwayat',          icon: History,       iconSrc: studentIcons.riwayat,       fiturKey: 'absensi' },
  { to: '/student/logbook',       label: 'Jurnal',           icon: ClipboardList, iconSrc: studentIcons.jurnal,        fiturKey: 'jurnal' },
  { to: '/student/lokasi',        label: 'Lokasi PKL',       icon: MapPin,        iconSrc: studentIcons.lokasi,        fiturKey: 'lokasi_pkl' },
  { to: '/student/administrasi',  label: 'Administrasi',     icon: FileText,      iconSrc: studentIcons.administrasi, fiturKey: 'administrasi_pkl' },
  { to: '/student/kartu-pelajar', label: 'Kartu Pelajar',    icon: CreditCard,    iconSrc: studentIcons.kartu,         fiturKey: 'kartu_pelajar' },
  { to: '/student/profil',        label: 'Profil',           icon: User,          iconSrc: studentIcons.profil,        fiturKey: 'profil_siswa' },
];

const studentNavGroups = [
  { label: 'Sekolah', routes: ['/student', '/student/absensi', '/student/riwayat'] },
  { label: 'Praktik kerja lapangan', routes: ['/student/lokasi', '/student/logbook', '/student/administrasi'] },
  { label: 'Akun', routes: ['/student/kartu-pelajar', '/student/profil'] },
];

const StudentLayout = () => {
  const { user, logout, fetchStudentProfile } = useAuthStore();
  const { fetchFiturFromServer, isFiturAktif } = useFiturStore();
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname.replace(/\/$/, '') === '/student';


  const isNavVisible = (key) => {
    if (!key) return true;
    return isFiturAktif(key);
  };

  const filteredNavItems = navItems.filter(item => isNavVisible(item.fiturKey));
  const filteredMobileNavItems = filteredNavItems.filter(item =>
    ['/student', '/student/absensi', '/student/profil'].includes(item.to));
  const moreNavItems = filteredNavItems.filter(item => !filteredMobileNavItems.includes(item));
  const isMoreRouteActive = moreNavItems.some(item => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`));
  const activeRouteFeature = navItems
    .filter(item => item.fiturKey && location.pathname.startsWith(item.to))
    .sort((a, b) => b.to.length - a.to.length)[0]?.fiturKey;
  const isCurrentRouteAllowed = !activeRouteFeature || isNavVisible(activeRouteFeature);

  const appSettings = useAppStore((state) => state.appSettings) || {};
  const dashboardMessages = useAppStore((state) => state.dashboardMessages) || [];
  const academicCalendar = useAppStore((state) => state.academicCalendar) || [];
  const calendarCategories = useAppStore((state) => state.calendarCategories) || [];
  const schoolLogo = appSettings.kopSuratLogo || appSettings.logoUrl;

  // Student live notification state
  const [notifData, setNotifData] = useState({ logbooks: [], suratList: [], mutasiList: [] });
  const [seenNotifSig, setSeenNotifSig] = useState(() => {
    try { return sessionStorage.getItem('student_notif_seen_v1') || ''; } catch { return ''; }
  });
  const notifDetailsRef = useRef(null);

  const jurnalEnabled = isFiturAktif('jurnal');
  const adminPklEnabled = isFiturAktif('administrasi_pkl');

  useEffect(() => {
    if (!user) return;
    let active = true;
    let token = user?.sessionId;
    try {
      token ||= JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.sessionId;
    } catch {}
    if (!token) return;
    const headers = { 'X-Session-Id': `${token}` };
    const safeFetchJson = (url) =>
      fetch(url, { headers })
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));

    Promise.allSettled([
      jurnalEnabled ? safeFetchJson('/api/pkl/logbooks?limit=30') : Promise.resolve({}),
      adminPklEnabled ? safeFetchJson('/api/pkl/surat-pengantar') : Promise.resolve({}),
      adminPklEnabled ? safeFetchJson('/api/pkl/mutasi') : Promise.resolve({}),
    ]).then(([logRes, suratRes, mutasiRes]) => {
      if (!active) return;
      setNotifData({
        logbooks: logRes.status === 'fulfilled' && Array.isArray(logRes.value?.data) ? logRes.value.data : [],
        suratList: suratRes.status === 'fulfilled' && Array.isArray(suratRes.value?.data) ? suratRes.value.data : [],
        mutasiList: mutasiRes.status === 'fulfilled' && Array.isArray(mutasiRes.value?.data) ? mutasiRes.value.data : [],
      });
    });
    return () => { active = false; };
  }, [user?.sessionId, jurnalEnabled, adminPklEnabled]);

  const studentClass = user?.class_name || user?.kelas || '';
  const todayCalendarNote = useMemo(
    () => resolveDashboardCalendarNote({
      dateStr: getSchoolDate(),
      academicCalendar,
      calendarCategories,
      targetClassOrRole: studentClass,
    }),
    [academicCalendar, calendarCategories, studentClass]
  );

  const studentNotifications = useMemo(
    () => buildStudentNotifications({
      dashboardMessages,
      logbooks: notifData.logbooks,
      suratList: notifData.suratList,
      mutasiList: notifData.mutasiList,
      calendarNote: todayCalendarNote,
    }),
    [dashboardMessages, notifData, todayCalendarNote]
  );

  const notifSignature = studentNotifications.map((n) => n.id).join('|');
  const unreadNotifCount = notifSignature && notifSignature !== seenNotifSig ? studentNotifications.length : 0;

  const markNotificationsSeen = () => {
    if (!notifSignature) return;
    setSeenNotifSig(notifSignature);
    try { sessionStorage.setItem('student_notif_seen_v1', notifSignature); } catch {}
  };

  // TabBar Mode: 'floating' | 'fixed'
  const [tabbarMode, setTabbarMode] = useState(() => {
    return localStorage.getItem('student_tabbar_mode') || 'fixed';
  });

  // Profile Modal State
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const studentMainRef = useRef(null);
  const handleStudentPullRefresh = useCallback(async () => {
    setRefreshTick((t) => t + 1);
    window.dispatchEvent(new CustomEvent('kurmon:pull-refresh'));
  }, []);

  // Password Prompt Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passForm, setPassForm] = useState({ oldPass: '', newPass: '', confirmPass: '' });
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');
  const [submittingPass, setSubmittingPass] = useState(false);

  useEffect(() => {
    fetchFiturFromServer();
    if (user?.sessionId) {
      fetchStudentProfile?.();
    }

    const isDefaultPass = user?.mustChangePassword || user?.isDefaultPassword || user?.username === user?.password;
    const promptDismissed = localStorage.getItem(`pass_prompt_dismissed_${user?.username}`);
    if (isDefaultPass && (user?.mustChangePassword || !promptDismissed)) {
      setShowPasswordModal(true);
    }
  }, [fetchFiturFromServer, fetchStudentProfile, user?.sessionId, user?.mustChangePassword, user?.isDefaultPassword, user?.username, user?.password]);

  const handleSetTabbarMode = (mode) => {
    setTabbarMode(mode);
    localStorage.setItem('student_tabbar_mode', mode);
  };

  const handleLogout = async () => {
    if (await window.confirmAsync('Yakin ingin keluar dari akun?')) {
      try {
        await logout();
      } catch {
        window.alert('Sesi belum berhasil ditutup. Silakan coba lagi.');
      }
    }
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    if (!passForm.newPass || passForm.newPass.length < 6) {
      setPassError('Password baru minimal harus 6 karakter.');
      return;
    }
    if (passForm.newPass !== passForm.confirmPass) {
      setPassError('Konfirmasi password tidak cocok.');
      return;
    }

    setSubmittingPass(true);
    // B5-SEC-A FIX: Ganti setTimeout() fake dengan API call nyata.
    // Sebelumnya modal hanya mensimulasikan ganti password dengan delay 800ms
    // tanpa memanggil server sama sekali — password di DB tidak pernah berubah!
    try {
      const token = user?.sessionId
        || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.sessionId
        || '';
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({
          oldPassword: passForm.oldPass,
          newPassword: passForm.newPass
        })
      });
      const data = await res.json();
      if (data.ok) {
        setPassSuccess('Password berhasil diperbarui!');
        localStorage.setItem(`pass_prompt_dismissed_${user?.username}`, 'true');
        writeSessionUser({ ...user, mustChangePassword: false, isDefaultPassword: false, hasChangedPassword: true });
        useAuthStore.getState().syncSession();
        setTimeout(() => {
          setShowPasswordModal(false);
          setPassSuccess('');
          setPassForm({ oldPass: '', newPass: '', confirmPass: '' });
        }, 1500);
      } else {
        setPassError(data.message || data.error || 'Gagal mengubah password. Pastikan password lama benar.');
      }
    } catch {
      setPassError('Gagal menghubungi server. Coba lagi.');
    } finally {
      setSubmittingPass(false);
    }
  };

  const initials = (user?.name || user?.nama || user?.username || 'S').substring(0, 2).toUpperCase();
  const namaDisplay = (user?.name || user?.nama || user?.username || 'SISWA').toUpperCase();

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-[var(--ui-bg-page,#eef2f7)] font-sans">

      {/* ── Desktop Sidebar ────────────────────────────────────────── */}
      <aside className="app-sidebar z-20 hidden w-60 shrink-0 flex-col border-r border-[var(--ui-border-soft)] bg-white md:flex xl:w-64">
        <div className="flex min-h-16 items-center gap-3 border-b border-[var(--ui-border-soft)] px-4 py-3">
          {(appSettings.sidebarLogoMode || 'both') !== 'text' && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[var(--ui-radius-small)] bg-[color-mix(in_srgb,var(--ui-primary)_12%,transparent)] border border-[var(--ui-border-soft)] p-1">
              {schoolLogo ? <img src={schoolLogo} alt="Logo sekolah" className="h-full w-full object-contain" /> : <GraduationCap className="h-5 w-5" />}
            </div>
          )}
          {(appSettings.sidebarLogoMode || 'both') !== 'logo' && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{appSettings.appName || 'Portal Siswa'}</p>
              <p className="text-xs text-slate-600">Panel Siswa</p>
            </div>
          )}
        </div>
        <nav aria-label="Navigasi siswa" className="flex-1 space-y-4 overflow-y-auto p-3">
          {studentNavGroups.map(({ label, routes }) => {
            const links = filteredNavItems.filter(item => routes.includes(item.to));
            return links.length ? (
              <div key={label} className="space-y-1">
                <p className="px-3 py-1 text-xs font-semibold text-slate-600">{label}</p>
                {links.map(({ to, label: name, icon: NavIcon, end }) => (
                  <NavLink key={to} to={to} end={end}
                    className={({ isActive }) => `group flex min-h-10 items-center gap-2.5 rounded-[var(--ui-radius-small)] px-3 py-2 text-sm font-semibold transition-colors ${isActive
                      ? 'bg-[color-mix(in_srgb,var(--ui-primary)_10%,transparent)] text-[var(--ui-primary)] font-bold'
                      : 'text-slate-600 hover:bg-[var(--ui-surface-muted,#f7f7f7)] hover:text-slate-900'}`}>
                    {({ isActive }) => <>
                      <NavIcon size={17} className={`shrink-0 transition-colors ${isActive ? 'text-[var(--ui-primary)]' : 'text-slate-400 group-hover:text-slate-700'}`} />
                      {name}
                    </>}
                  </NavLink>
                ))}
              </div>
            ) : null;
          })}
        </nav>
        <div className="border-t border-[var(--ui-border-soft)] p-3">
          <button type="button" onClick={handleLogout} className="flex min-h-10 w-full items-center justify-center rounded-[var(--ui-radius-small)] border border-rose-100 bg-rose-50 px-3 text-sm font-semibold text-rose-800 hover:bg-rose-100">
            Keluar
          </button>
        </div>
      </aside>

      <div className="relative flex h-dvh min-w-0 flex-1 flex-col overflow-hidden">
        <main ref={studentMainRef} className="relative flex-1 overflow-y-auto bg-[var(--ui-bg-page,#eef2f7)]">
        <PullToRefreshIndicator scrollRef={studentMainRef} onRefresh={handleStudentPullRefresh} />
        <header className={isHome
          ? 'flex items-center justify-end px-4 pt-3 pb-0 md:absolute md:right-6 md:top-6 md:z-10 md:px-0 md:pt-0'
          : 'hidden md:flex md:min-h-14 md:items-center md:justify-end md:border-b md:border-[var(--ui-border-soft)] md:bg-white md:px-6 md:py-2'}>
          <div className="flex min-w-0 items-center gap-2">
            <DashboardPrayerSchedule user={user} compact={isHome} />
            <ThemeToggleButton size={16} />
            <details
              ref={notifDetailsRef}
              key={location.pathname}
              className="relative"
              onToggle={(e) => { if (e.currentTarget.open) markNotificationsSeen(); }}
            >
              <summary aria-label="Notifikasi" className="relative flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-[var(--ui-radius-small)] text-slate-500 hover:text-slate-900 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                <Bell size={18} />
                {unreadNotifCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </summary>
              <div className="fixed left-4 right-4 top-14 z-[120] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 rounded-[var(--ui-radius-card)] border border-slate-200/90 bg-white p-3 shadow-xl dark:border-white/10 dark:bg-[#18181C]">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-white/10">
                  <h2 className="text-xs font-black text-slate-800 dark:text-white">Pusat Notifikasi Siswa</h2>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                    {studentNotifications.length}
                  </span>
                </div>
                {studentNotifications.length === 0 ? (
                  <p className="py-5 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                    Belum ada notifikasi baru saat ini.
                  </p>
                ) : (
                  <div className="mt-2 flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-0.5 custom-scrollbar">
                    {studentNotifications.map((item) => {
                      const toneCls =
                        item.tone === 'danger'
                          ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                          : item.tone === 'success'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                            : item.tone === 'warning'
                              ? 'bg-amber-50 text-amber-700 border-amber-200/80'
                              : 'bg-sky-50 text-sky-700 border-sky-200/80';
                      const ItemIcon =
                        item.category === 'logbook'
                          ? AlertCircle
                          : item.category === 'administrasi'
                            ? FileText
                            : item.category === 'calendar'
                              ? Calendar
                              : Megaphone;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (notifDetailsRef.current) notifDetailsRef.current.open = false;
                            if (item.to) navigate(item.to);
                          }}
                          className="flex w-full cursor-pointer items-start gap-2.5 rounded-[var(--ui-radius-small)] border border-slate-200/70 bg-slate-50/70 p-2.5 text-left transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
                        >
                          <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${toneCls}`}>
                            <ItemIcon size={13} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-black leading-snug text-slate-800 dark:text-white">
                              {item.title}
                            </p>
                            {item.body && (
                              <p className="mt-0.5 line-clamp-2 text-[10.5px] font-medium leading-snug text-slate-500 dark:text-slate-400">
                                {item.body}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </details>
            <button type="button" onClick={() => setShowProfileModal(true)}
              className="flex min-h-9 min-w-0 items-center gap-2 rounded-[var(--ui-radius-small)] border border-[var(--ui-border-soft)] px-2 py-1 text-left hover:bg-slate-50"
              aria-label="Profil siswa" aria-haspopup="dialog">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-[var(--ui-radius-small)] bg-[color-mix(in_srgb,var(--ui-primary)_10%,transparent)] text-xs font-semibold text-[var(--ui-primary)]">
                {user?.photo || user?.foto ? <img src={user.photo || user.foto} alt="" className="h-full w-full object-cover" /> : initials}
              </span>
              {!isHome && <span className="hidden max-w-44 truncate text-xs font-semibold text-slate-800 md:block">{namaDisplay}</span>}
            </button>
          </div>
        </header>

        {/* Page Content Viewport with Comfortable Mobile Top & Side Margins */}
          <div className="min-h-full w-full p-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:p-5 md:p-6">
            <Suspense fallback={<RouteContentSkeleton />}>
              {isCurrentRouteAllowed ? <Outlet key={refreshTick} /> : <Navigate to="/student" replace />}
            </Suspense>
          </div>
        </main>

        {/* Mobile Bottom Navigation Dock (Matching Reference Screenshot 100%) */}
        <nav 
          className={`md:hidden z-50 transition-all duration-200 ${
            tabbarMode === 'floating'
              ? 'fixed bottom-3 left-4 right-4 rounded-[var(--ui-radius-card)] bg-white/95 backdrop-blur-md border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.08)] px-2 py-2'
              : 'fixed bottom-0 left-0 right-0 bg-white rounded-t-[var(--ui-radius-card)] border-t border-slate-100/90 shadow-[0_-4px_25px_rgba(0,0,0,0.06)] pt-2.5 pb-[max(0.65rem,calc(env(safe-area-inset-bottom,0px)+0.4rem))] px-2'
          }`}
        >
          <div className="flex items-center justify-around">
            {filteredMobileNavItems.map(({ to, label, icon: NavIcon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => [
                  'flex-1 flex flex-col items-center justify-center py-1 transition-transform active:scale-95 cursor-pointer',
                  isActive ? 'text-[var(--ui-primary)]' : 'text-slate-500',
                ].join(' ')}
              >
                {({ isActive }) => (
                  <>
                    <div className="h-6 w-6 flex items-center justify-center">
                      <NavIcon size={20} className={isActive ? 'text-[var(--ui-primary)]' : 'text-slate-400'} />
                    </div>
                    <span className={`mt-1 block text-center text-[11px] leading-tight tracking-tight ${
                      isActive ? 'text-slate-900 font-extrabold' : 'text-slate-500 font-medium'
                    }`}>
                      {label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
            {moreNavItems.length > 0 && (
              <details key={location.pathname} className="relative flex-1 text-center">
                <summary className={`flex cursor-pointer list-none flex-col items-center gap-1 py-1 text-[11px] font-semibold [&::-webkit-details-marker]:hidden ${isMoreRouteActive ? 'text-[var(--ui-primary)]' : 'text-slate-500'}`}>
                  <Compass size={20} className={isMoreRouteActive ? 'text-[var(--ui-primary)]' : 'text-slate-400'} />
                  Lainnya
                </summary>
                <div className="absolute bottom-full right-0 mb-3 w-44 rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-1.5 text-left shadow-lg">
                  {moreNavItems.map(({ to, label, icon: NavIcon }) => (
                    <NavLink key={to} to={to} className={({ isActive }) =>
                      `flex items-center gap-2 rounded-[var(--ui-radius-small)] px-3 py-2.5 text-xs font-semibold ${isActive ? 'text-[var(--ui-primary)] bg-slate-100' : 'text-slate-700'}`}>
                      {({ isActive }) => <>
                        <NavIcon size={15} className={`shrink-0 ${isActive ? 'text-[var(--ui-primary)]' : 'text-slate-400'}`} />{label}
                      </>}
                    </NavLink>
                  ))}
                </div>
              </details>
            )}
          </div>
        </nav>
      </div>

      {/* ── PROFIL PENGGUNA MODAL ── */}
      {showProfileModal && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowProfileModal(false)}>
          <div
            className="bg-white w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-[var(--ui-radius-card)] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-5 space-y-4 shadow-xl"
            onClick={e => e.stopPropagation()}
            style={{ animation: 'slideUpFadeIn 0.2s ease-out' }}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-black text-slate-900 text-sm">Profil Pengguna</h2>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="text-xs font-black text-slate-400 hover:text-slate-700 uppercase tracking-wider border-none bg-transparent cursor-pointer"
              >
                TUTUP
              </button>
            </div>

            {/* User Card */}
            <div className="p-4 rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-slate-50/50 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[var(--ui-primary)] text-white flex items-center justify-center font-extrabold text-base shadow-xs shrink-0 overflow-hidden">
                {(user?.photo || user?.foto) ? (
                  <img src={user.photo || user.foto} alt="Foto Siswa" className="w-full h-full object-cover" />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-black text-slate-900 text-sm truncate">{namaDisplay}</h3>
                <p className="text-xs font-semibold text-slate-400 truncate">@{user?.username || 'siswa'}</p>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase bg-slate-200/70 text-slate-700 tracking-wider">
                  SISWA PKL
                </span>
              </div>
            </div>

            {/* Gaya Tabbar Navigasi Mobile */}
            <div className="space-y-2 p-3 rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-slate-50/30">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                GAYA TABBAR NAVIGASI MOBILE
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSetTabbarMode('floating')}
                  className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-extrabold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    tabbarMode === 'floating'
                      ? 'bg-white border-emerald-500 text-emerald-600 shadow-xs'
                      : 'bg-slate-100/80 border-slate-200 text-slate-500'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" /> Mengambang
                </button>
                <button
                  type="button"
                  onClick={() => handleSetTabbarMode('fixed')}
                  className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-extrabold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    tabbarMode === 'fixed'
                      ? 'bg-white border-emerald-500 text-emerald-600 shadow-xs'
                      : 'bg-slate-100/80 border-slate-200 text-slate-500'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" /> Menempel
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  navigate('/student/profil');
                }}
                className="w-full py-3 px-4 rounded-[var(--ui-radius-small)] border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
              >
                <User className="h-[15px] w-[15px]" /> Lihat &amp; Edit Profil
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  setShowPasswordModal(true);
                }}
                className="w-full py-3 px-4 rounded-[var(--ui-radius-small)] border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
              >
                <Lock className="h-[15px] w-[15px]" /> Ganti Kata Sandi
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  handleLogout();
                }}
                className="w-full py-3 px-4 rounded-[var(--ui-radius-small)] border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
              >
                <LogOut className="h-[15px] w-[15px]" /> Keluar Akun (Logout)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL ARAHAN GANTI PASSWORD ─────────────────────────────── */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-[var(--ui-radius-card)] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200">
                  <Lock className="h-[18px] w-[18px]" />
                </div>
                <div>
                  <h2 className="font-extrabold text-slate-800 text-sm">Ganti Password Akun</h2>
                  <p className="text-[11px] text-slate-400 font-medium">Perbarui password demi keamanan akun</p>
                </div>
              </div>
              {!user?.mustChangePassword && <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 border-none cursor-pointer"
              >
                <X className="h-[15px] w-[15px]" />
              </button>}
            </div>

            <form onSubmit={handleChangePasswordSubmit} className="space-y-3">
              {passError && (
                <div role="alert" className="p-3 rounded-[var(--ui-radius-small)] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                  {passError}
                </div>
              )}
              {passSuccess && (
                <div role="status" className="p-3 rounded-[var(--ui-radius-small)] bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                  {passSuccess}
                </div>
              )}
              {!user?.mustChangePassword && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Password Lama</label>
                  <input
                    type="password"
                    value={passForm.oldPass}
                    onChange={e => setPassForm({ ...passForm, oldPass: e.target.value })}
                    placeholder="Masukkan password saat ini"
                    className="w-full h-10 px-3 text-xs rounded-[var(--ui-radius-small)] border border-slate-200 focus:outline-none focus:border-indigo-500 bg-slate-50"
                    required
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password Baru</label>
                <input
                  type="password"
                  value={passForm.newPass}
                  onChange={e => setPassForm({ ...passForm, newPass: e.target.value })}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-10 px-3 text-xs rounded-[var(--ui-radius-small)] border border-slate-200 focus:outline-none focus:border-indigo-500 bg-slate-50"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Konfirmasi Password Baru</label>
                <input
                  type="password"
                  value={passForm.confirmPass}
                  onChange={e => setPassForm({ ...passForm, confirmPass: e.target.value })}
                  placeholder="Ketik ulang password baru"
                  className="w-full h-10 px-3 text-xs rounded-[var(--ui-radius-small)] border border-slate-200 focus:outline-none focus:border-indigo-500 bg-slate-50"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                {!user?.mustChangePassword && <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="flex-1 h-10 rounded-[var(--ui-radius-small)] bg-slate-100 text-slate-600 text-xs font-extrabold hover:bg-slate-200 transition-colors border-none cursor-pointer"
                >
                  Batal
                </button>}
                <button
                  type="submit"
                  disabled={submittingPass}
                  className="flex-1 h-10 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)] text-white text-xs font-extrabold hover:opacity-90 transition-opacity border-none cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                >
                  {submittingPass ? 'Menyimpan...' : 'Simpan Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentLayout;
