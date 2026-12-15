import { useState, useEffect } from'react';
import { useNavigate } from'react-router-dom';
import { publicIcons } from '../ui/publicIcons.js';
import { LayoutDashboard, Upload, Users, UserCheck, MapPin, Building2, GraduationCap, ClipboardList, FileBarChart2, Settings, Sliders, Menu, Bell } from '../../ui/publicIconComponents.js';
import { cn } from'@/lib/utils';
import useAuthStore from'../../../store/monitoring/authStore';
import useFiturStore from'../../../store/monitoring/fiturStore';
import { useAppStore } from'../../../store/useAppStore.js';
import { NavLink, Outlet } from'react-router-dom';
import { Avatar, Button } from'../ui/index.js';
import ThemeToggleButton from '../../ui/ThemeToggleButton.jsx';


/**
 * AdminLayout.jsx — Updated dengan menu Manajemen Fitur + Penugasan Guru + Lokasi PKL
 */







const navItems = [
  {
    group:'Utama',
    items: [
      { to:'/monitoring',                 label:'Dashboard',           icon: LayoutDashboard, iconSrc: publicIcons.home, end: true },
      { to:'/monitoring/import',          label:'Import Data PKL',     icon: Upload,          iconSrc: publicIcons.upload },
    ],
  },
  {
    group:'Manajemen Siswa',
    items: [
      { to:'/monitoring/siswa',           label:'Data Siswa',          icon: Users,           iconSrc: publicIcons.account },
      { to:'/monitoring/penugasan-guru',  label:'Penugasan Guru',      icon: UserCheck,       iconSrc: publicIcons.follow },
      { to:'/monitoring/approval-lokasi', label:'Approval Lokasi PKL', icon: MapPin,          iconSrc: publicIcons.mapPin },
    ],
  },
  {
    group:'Data Master',
    items: [
      { to:'/monitoring/perusahaan',      label:'Data Perusahaan',     icon: Building2,       iconSrc: publicIcons.warehouse },
      { to:'/monitoring/guru',            label:'Data Guru',           icon: GraduationCap,   iconSrc: publicIcons.education },
    ],
  },
  {
    group:'Monitoring',
    items: [
      { to:'/monitoring/jurnal',          label:'Jurnal Siswa',        icon: ClipboardList,   iconSrc: publicIcons.checklist },
      { to:'/monitoring/laporan',         label:'Laporan',             icon: FileBarChart2,   iconSrc: publicIcons.report },
    ],
  },
  {
    group:'Pengaturan',
    items: [
      { to:'/monitoring/absensi-settings', label:'Pengaturan Absensi', icon: Settings,        iconSrc: publicIcons.settings },
      { to:'/monitoring/fitur',            label:'Manajemen Fitur',    icon: Sliders,         iconSrc: publicIcons.toggle },
    ],
  },
];

const AdminLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const { fetchFiturFromServer } = useFiturStore();
  const navigate = useNavigate();

  useEffect(() => {
    fetchFiturFromServer();
  }, [fetchFiturFromServer]);

  const handleLogout = () => { logout(); navigate('/'); };

  const SidebarContent = ({ mobile = false }) => {
    const appSettings = useAppStore((state) => state.appSettings) || {};
    const logoMode = appSettings.sidebarLogoMode || 'both';

    return (
    <div className="flex flex-col h-full bg-card">
      {/* Logo */}
      <div className={cn("flex items-center gap-3 flex-shrink-0 border-b border-border h-[72px]",
        sidebarOpen || mobile ?"px-4" :"justify-center px-3"
      )}>
        {logoMode !== 'text' && (
          <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
            <GraduationCap className="h-4 w-4" />
          </div>
        )}
        {(sidebarOpen || mobile) && logoMode !== 'logo' && (
          <div className="min-w-0">
            <p className="font-bold text-sm text-foreground leading-tight">{appSettings.appName || 'PKL Monitor'}</p>
            <p className="text-xs text-muted-foreground truncate">{appSettings.instansiName || 'SMK Karya Guna 2'}</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-3">
        {navItems.map((group) => (
          <div key={group.group}>
            {(sidebarOpen || mobile) && (
              <p className="text-[9px] font-semibold text-muted-foreground uppercase tracking-[0.15em] px-2.5 mb-1.5">
                {group.group}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={() => mobile && setMobileSidebarOpen(false)}
                    title={!sidebarOpen && !mobile ? item.label : undefined}
                    className={({ isActive }) => cn('group flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--ui-radius-small)] text-xs font-medium transition-all duration-150',
                      isActive
                        ?'bg-primary/10 text-primary font-bold'
                        :'text-muted-foreground hover:bg-muted hover:text-foreground',
                      !sidebarOpen && !mobile &&'justify-center px-0'
                    )}
                  >
                    {({ isActive }) => <>
                      <item.icon size={15} className={`flex-shrink-0 transition-colors ${isActive ? 'text-primary' : 'text-slate-400 group-hover:text-slate-700'}`} />
                      {(sidebarOpen || mobile) && <span className="truncate">{item.label}</span>}
                    </>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* User bottom */}
      {(sidebarOpen || mobile) && (
        <div className="p-3 border-t border-border flex-shrink-0">
          <div className="flex items-center gap-2.5 mb-2.5 px-1">
            <Avatar name={user?.nama ||'Admin'} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">{user?.nama ||'Administrator'}</p>
              <p className="text-[10px] text-muted-foreground">Admin HUBIN</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className={cn("flex items-center justify-center text-xs text-destructive font-semibold","hover:bg-destructive/10 px-2.5 py-2 rounded-[var(--ui-radius-small)] w-full transition-colors border-none cursor-pointer bg-transparent"
            )}
          >
            Keluar Akun
          </button>
        </div>
      )}
    </div>
    );
  };

  return (
    <div className="flex h-screen bg-white text-[#4b4b4b] overflow-hidden">
      {/* Sidebar Desktop */}
      <aside className={cn("hidden md:flex flex-col flex-shrink-0 transition-all duration-300 ease-in-out","border-r border-[#e5e5e5] bg-white",
        sidebarOpen ?'w-60' :'w-[60px]'
      )}>
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-64 border-r border-[#e5e5e5] bg-white z-50">
            <SidebarContent mobile />
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className={cn("border-b border-[#e5e5e5] px-4 md:px-5 h-[64px] flex items-center gap-3 flex-shrink-0","bg-white"
        )}>
          {/* Sidebar toggle */}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => window.innerWidth < 768
              ? setMobileSidebarOpen(!mobileSidebarOpen)
              : setSidebarOpen(!sidebarOpen)
            }
            aria-label="Toggle sidebar"
            className="text-muted-foreground hover:text-foreground"
          >
            <Menu className="h-[17px] w-[17px]" />
          </Button>

          <div className="flex-1" />

          {/* Theme Toggle */}
          <ThemeToggleButton size={16} />

          {/* Notification */}
          <Button
            variant="ghost"
            size="icon"
            className="relative text-muted-foreground hover:text-primary hover:bg-primary/10"
            aria-label="Notifikasi"
          >
            <Bell className="h-[17px] w-[17px]" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-destructive rounded-full ring-2 ring-background" />
          </Button>

          {/* User */}
          <div className="flex items-center gap-2 px-2 py-1.5">
            <Avatar name={user?.nama ||'Admin'} size="xs" />
            <span className="text-xs font-semibold text-foreground hidden sm:block">
              {user?.nama ||'Administrator'}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6 bg-[var(--ui-bg-page,#f4f6f9)]">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
