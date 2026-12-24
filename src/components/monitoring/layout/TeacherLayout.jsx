import { useEffect } from 'react';
import { useNavigate, useLocation, Navigate, NavLink, Outlet } from 'react-router-dom';
import { publicIcons } from '../ui/publicIcons.js';
import { Home, MapPin, ClipboardCheck, Users, FileText, FileBarChart2, LogOut, GraduationCap } from '../../ui/publicIconComponents.js';
import useAuthStore from '../../../store/monitoring/authStore';
import useFiturStore from '../../../store/monitoring/fiturStore';
import ThemeToggleButton from '../../ui/ThemeToggleButton.jsx';
import DashboardPrayerSchedule from '../../common/DashboardPrayerSchedule.jsx';


/**
 * TeacherLayout.jsx — Updated, reads fiturStore to show/hide nav items
 */







const TeacherLayout = () => {
  const { user, logout } = useAuthStore();
  const { isFiturAktif, fetchFiturFromServer } = useFiturStore();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    fetchFiturFromServer();
  }, [fetchFiturFromServer]);

  const handleLogout = async () => {
    if (await window.confirmAsync("Yakin ingin keluar dari akun?")) {
      try {
        await logout();
      } catch {
        window.alert('Sesi belum berhasil ditutup. Silakan coba lagi.');
      }
    }
  };

  const userRole = String(user?.role || '').toLowerCase().trim();
  const userSubrole = String(user?.subrole || '').toLowerCase().trim();
  const userDivision = String(user?.division || '').toLowerCase().trim();
  const isPklAdminUser = userRole !== 'kepsek' && userRole !== 'kaprog' && userRole !== 'anggota_hubin' && userSubrole !== 'anggota_hubin' && (
    ['admin', 'superadmin', 'super_admin', 'hubin', 'waka_hubin', 'sekretaris_hubin'].includes(userRole) ||
    (userRole === 'waka' && userDivision === 'hubin') ||
    ['waka_hubin', 'sekretaris_hubin', 'hubin'].includes(userSubrole) ||
    Boolean(user?.isAdmin || user?.isSuperAdmin || user?.isHubin)
  );

  const allNavItems = [
    { to:'/pkl-teacher',             label:'Beranda',       icon: Home,           iconSrc: publicIcons.home,      end: true, fiturKey: null, adminOnly: false },
    { to:'/pkl-teacher/kunjungan',    label:'Kunjungan',     icon: MapPin,         iconSrc: publicIcons.mapPin,   fiturKey: null, adminOnly: false },
    { to:'/pkl-teacher/validasi',     label:'Validasi',      icon: ClipboardCheck, iconSrc: publicIcons.checklist, fiturKey:'validasi_jurnal', adminOnly: false },
    { to:'/pkl-teacher/siswa',        label:'Binaan',        icon: Users,          iconSrc: publicIcons.account,  fiturKey: null, adminOnly: false },
    { to:'/pkl-teacher/administrasi', label:'Berkas',        icon: FileText,       iconSrc: publicIcons.document, fiturKey: null, adminOnly: true },
    { to:'/pkl-teacher/laporan',      label:'Laporan',       icon: FileBarChart2,  iconSrc: publicIcons.report,   fiturKey:'laporan', adminOnly: true },
  ];

  const navItems = allNavItems.filter(
    (n) => (!n.adminOnly || isPklAdminUser) && (n.fiturKey === null || isFiturAktif(n.fiturKey))
  );

  const matchedNavItem = allNavItems.find(
    (n) => !n.end && (location.pathname === n.to || location.pathname.startsWith(`${n.to}/`))
  );
  const isRouteBlocked = Boolean(matchedNavItem && !navItems.some(n => n.to === matchedNavItem.to));

  const teacherName = user?.name || user?.nama || 'Guru Pembimbing';
  const initials = teacherName.substring(0, 2).toUpperCase();

  return (
    <div className="flex h-dvh bg-[var(--ui-bg-page,#eef2f7)] overflow-hidden w-full relative">
      
      {/* Desktop Sidebar (Hidden on Mobile) */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-[#e5e5e5] flex-shrink-0 z-10">
        <div className="p-5 border-b border-[var(--ui-border-soft,#e5e5e5)] flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[color-mix(in_srgb,var(--ui-primary,#3DAA37)_12%,transparent)] border border-[var(--ui-border-soft,#e5e5e5)] flex items-center justify-center flex-shrink-0">
            <GraduationCap className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-[15px] text-[var(--ui-text,#4b4b4b)] leading-tight">PKL Monitor</p>
            <p className="text-[11px] text-[#777777] font-medium mt-0.5">Panel Guru</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <DashboardPrayerSchedule user={user} compact className="h-8 px-2 text-[10.5px]" />
            <ThemeToggleButton size={15} className="w-8 h-8" />
          </div>
        </div>
        
        <nav className="flex-1 overflow-y-auto py-5 px-3 space-y-1 custom-scrollbar">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
               className={({ isActive }) => ['group flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors',
                 isActive 
                   ?'bg-[color-mix(in_srgb,var(--ui-primary,#3DAA37)_10%,transparent)] text-[var(--ui-primary,#58cc02)] font-bold' 
                   :'text-[#777777] hover:bg-[var(--ui-surface-muted,#f7f7f7)] hover:text-[var(--ui-text,#4b4b4b)]'
               ].join(' ')}
             >
               {({ isActive }) => (
                 <>
                  <item.icon size={18} className={`transition-colors ${isActive ? 'text-[var(--ui-primary,#58cc02)]' : 'text-slate-400 group-hover:text-slate-700'}`} />
                  <span>{item.label ==='Beranda' ?'Dashboard' : item.label ==='Berkas' ?'Administrasi' : item.label ==='Binaan' ?'Siswa Binaan' : item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 bg-slate-50/50">
          <div className="flex items-center gap-3 mb-3">
             <div className="w-9 h-9 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)] flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0">
               {initials}
             </div>
             <div className="min-w-0 flex-1">
               <p className="text-[13px] font-bold text-slate-800 truncate">{teacherName}</p>
               <p className="text-[11px] text-slate-500 truncate mt-0.5">Pembimbing PKL</p>
             </div>
          </div>
          <div className="space-y-2">
            <button type="button" onClick={() => navigate('/dashboard')} className="w-full flex items-center justify-center bg-white text-slate-700 rounded-[var(--ui-radius-small)] hover:bg-slate-100 transition-colors border border-slate-200 h-9 px-3 text-xs font-bold cursor-pointer">
              Kembali ke Portal Utama
            </button>
            <button onClick={handleLogout} className="w-full flex items-center justify-center bg-rose-50 text-rose-600 rounded-[var(--ui-radius-small)] hover:bg-rose-100 transition-colors border border-rose-100 h-10 px-4 text-sm font-bold cursor-pointer">
              Keluar Akun
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 h-dvh overflow-hidden relative">
        
        {/* Mobile Header (Hidden on Desktop) */}
        <header className="md:hidden bg-white border-b border-slate-200 px-4 pt-[max(0.75rem,calc(env(safe-area-inset-top,0px)+0.5rem))] pb-3 flex flex-col gap-2 flex-shrink-0 z-10">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)] flex items-center justify-center shrink-0">
                <span className="text-xs font-bold text-white">{initials}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider leading-none">PKL Monitor</p>
                <p className="text-[13px] font-black text-slate-800 leading-snug break-words mt-0.5">
                  {teacherName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="h-8 px-2.5 flex items-center justify-center bg-slate-100 text-slate-700 rounded-[var(--ui-radius-small)] border border-slate-200/80 text-[11px] font-bold cursor-pointer"
                title="Kembali ke Portal Utama"
              >
                Portal
              </button>
              <ThemeToggleButton size={15} className="w-8 h-8 bg-slate-100/80" />
              <button onClick={handleLogout} aria-label="Keluar akun" className="w-8 h-8 flex items-center justify-center bg-rose-50 text-rose-600 rounded-[var(--ui-radius-small)] border border-rose-100 cursor-pointer">
                <LogOut size={15} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <DashboardPrayerSchedule user={user} compact className="h-7 px-2.5 text-[10.5px]" />
            <span className="text-[10.5px] font-semibold text-slate-400">Pembimbing PKL</span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto bg-[var(--ui-bg-page,#eef2f7)]">
          <div className="max-w-3xl mx-auto w-full p-4 md:p-6 pb-24 md:pb-6">
            {isRouteBlocked ? <Navigate to="/pkl-teacher" replace /> : <Outlet />}
          </div>
        </main>

        {/* Mobile Bottom Tab Bar (Hidden on Desktop) */}
        <nav className="md:hidden bg-white rounded-t-[26px] border-t border-slate-100/90 shadow-[0_-4px_25px_rgba(0,0,0,0.06)] flex-shrink-0 z-10 pt-2.5 pb-[max(0.65rem,calc(env(safe-area-inset-bottom,0px)+0.4rem))] px-2">
          <div className="flex items-center justify-around">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => [
                  'flex-1 flex flex-col items-center justify-center py-1 transition-transform active:scale-95 cursor-pointer',
                  isActive ? 'text-slate-900' : 'text-slate-500',
                ].join(' ')}
              >
                {({ isActive }) => (
                  <>
                    <div className="h-6 w-6 flex items-center justify-center">
                      <item.icon size={20} className={isActive ? 'text-[var(--ui-primary,#58cc02)]' : 'text-slate-400'} />
                    </div>
                    <span className={`mt-1 block w-full px-0.5 truncate text-center text-[10px] sm:text-[11px] leading-tight tracking-tight ${
                      isActive ? 'text-slate-900 font-extrabold' : 'text-slate-500 font-medium'
                    }`}>
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
};

export default TeacherLayout;
