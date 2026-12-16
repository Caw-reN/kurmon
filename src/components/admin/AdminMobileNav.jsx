import React from 'react';
import { 
  BookOpen, 
  PieChart, 
  ClipboardList, 
  MoreHorizontal,
  FileText,
  GraduationCap,
  Briefcase,
  CheckCircle2,
  Calendar,
  Shield,
  MessageSquare,
  DoorOpen,
  School
} from '../ui/publicIconComponents.js';
import { isSuperAdminRole } from '../../utils/constants.js';

/**
 * Solid Home Icon matching the screenshot exactly:
 * Vibrant filled green silhouette with rounded peak and corners when active,
 * clean slate outline when inactive.
 */
function HomeTabIcon({ isActive, size = 22, primaryColor = '#16a34a' }) {
  if (isActive) {
    return (
      <svg 
        viewBox="0 0 24 24" 
        width={size} 
        height={size} 
        style={{ color: primaryColor, fill: primaryColor }}
        className="transition-all duration-200"
      >
        <path d="M12 2.69a1.75 1.75 0 0 1 1.13.41l7.2 6.01A1.75 1.75 0 0 1 21 10.43V19.5A2.5 2.5 0 0 1 18.5 22h-13A2.5 2.5 0 0 1 3 19.5v-9.07a1.75 1.75 0 0 1 .67-1.38l7.2-6.01a1.75 1.75 0 0 1 1.13-.35z" />
      </svg>
    );
  }
  return (
    <svg 
      viewBox="0 0 24 24" 
      width={size} 
      height={size} 
      fill="none" 
      stroke="currentColor" 
      strokeWidth={1.85} 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className="text-slate-500 dark:text-zinc-400 transition-all duration-200"
    >
      <path d="M3 9.5l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}

/**
 * Renders a solid-filled primary-color icon when active (matching HomeTabIcon),
 * and a clean slate outline icon when inactive.
 */
function NavTabIcon({ IconComponent, tabId, isActive, primaryColor }) {
  if (!IconComponent) return null;
  if (!isActive) {
    return (
      <IconComponent
        size={21}
        strokeWidth={1.85}
        className="text-slate-500 dark:text-zinc-400 transition-colors duration-200"
      />
    );
  }

  // Icons with inner details (circle+check, calendar lines, document lines, menu dots)
  if (IconComponent === CheckCircle2) {
    return (
      <svg viewBox="0 0 24 24" width={22} height={22} className="transition-all duration-200">
        <circle cx="12" cy="12" r="10" fill={primaryColor} />
        <path d="m9 12 2 2 4-4" fill="none" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (IconComponent === MoreHorizontal || tabId === '__menu__') {
    return (
      <svg viewBox="0 0 24 24" width={22} height={22} className="transition-all duration-200">
        <rect x="2" y="6" width="20" height="12" rx="6" fill={primaryColor} />
        <circle cx="7.5" cy="12" r="1.4" fill="#ffffff" />
        <circle cx="12" cy="12" r="1.4" fill="#ffffff" />
        <circle cx="16.5" cy="12" r="1.4" fill="#ffffff" />
      </svg>
    );
  }
  if (IconComponent === FileText) {
    return (
      <svg viewBox="0 0 24 24" width={21} height={21} className="transition-all duration-200">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" fill={primaryColor} />
        <path d="M14 2v6h6" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8 13h8M8 17h5" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (IconComponent === ClipboardList) {
    return (
      <svg viewBox="0 0 24 24" width={21} height={21} className="transition-all duration-200">
        <rect x="4" y="4" width="16" height="18" rx="2.5" fill={primaryColor} />
        <rect x="8.5" y="2" width="7" height="3.5" rx="1.2" fill={primaryColor} stroke="#ffffff" strokeWidth="1.4" />
        <path d="M8 11h8M8 15h6" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (IconComponent === Calendar) {
    return (
      <svg viewBox="0 0 24 24" width={21} height={21} className="transition-all duration-200">
        <rect x="3" y="4" width="18" height="17" rx="2.5" fill={primaryColor} />
        <path d="M8 2v3M16 2v3" fill="none" stroke={primaryColor} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M3 9.5h18" fill="none" stroke="#ffffff" strokeWidth="1.8" />
        <circle cx="8.5" cy="14" r="1.2" fill="#ffffff" />
        <circle cx="12" cy="14" r="1.2" fill="#ffffff" />
        <circle cx="15.5" cy="14" r="1.2" fill="#ffffff" />
      </svg>
    );
  }

  return (
    <IconComponent
      size={21}
      strokeWidth={1.8}
      fill={primaryColor}
      style={{ color: primaryColor }}
      className="transition-colors duration-200"
    />
  );
}

/**
 * AdminMobileNav — Native Mobile Bottom TabBar
 * Sesuai referensi: Beranda, Jurnal, Laporan, Piket, Menu
 * dengan rounded-t kurva halus, background putih, active solid primary, dan label presisi.
 */
export default function AdminMobileNav({
  activeTab,
  setActiveTab,
  activeUserRole,
  activeUserDivision,
  currentUser,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  appSettings,
  checkIsAllowed,
}) {
  const primaryColor = appSettings?.primaryColor || '#3DAA37';

  const getRoleTabs = () => {
    const role = (activeUserRole || currentUser?.role || '').toLowerCase();
    const div = (activeUserDivision || currentUser?.division || '').toLowerCase();
    const subrole = (currentUser?.subrole || '').toLowerCase();
    const isWalas = Boolean(currentUser?.isWalas || currentUser?.walasClass || subrole === 'walikelas');

    const isBKTeam = role === 'bpbk' || role === 'bk' || subrole === 'bpbk' || subrole === 'bk' ||
      div === 'bk' || div === 'bpbk' || Boolean(currentUser?.isBK || currentUser?.isBPBK);
    const isKesiswaanTeam = Boolean(currentUser?.isKesiswaan) || (
      (role === 'waka' && div === 'kesiswaan') ||
      role === 'kesiswaan' ||
      role === 'waka_kesiswaan' ||
      ['waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis'].includes(subrole) ||
      subrole.includes('kesiswaan') ||
      subrole.includes('osis') ||
      (role === 'guru' && (div === 'kesiswaan' || div === 'osis')) ||
      div === 'kesiswaan' ||
      div === 'osis'
    );
    const isKurikulumTeam = Boolean(currentUser?.isKurikulum) || (
      (role === 'waka' && (div === 'kurikulum' || !div)) ||
      role === 'kurikulum' ||
      role === 'waka_kurikulum' ||
      ['waka_kurikulum', 'sekretaris_kurikulum', 'anggota_kurikulum'].includes(subrole) ||
      subrole.includes('kurikulum') ||
      (role === 'guru' && div === 'kurikulum') ||
      div === 'kurikulum'
    );
    const isHubinTeam = (role === 'waka' && div === 'hubin') || role === 'hubin' || role === 'waka_hubin' ||
      ['waka_hubin', 'sekretaris_hubin', 'anggota_hubin'].includes(subrole) || div === 'hubin';
    const isSarprasTeam = (role === 'waka' && div === 'sarpras') || role === 'sarpras' || role === 'waka_sarpras' ||
      ['waka_sarpras', 'sekretaris_sarpras', 'anggota_sarpras'].includes(subrole) || div === 'sarpras';

    // Default 3 menu utama (Jurnal, Laporan, Piket/Jadwal)
    const canAccessPiket = typeof checkIsAllowed === 'function' ? checkIsAllowed('kedisiplinan_piket') : false;
    const defaultGuruAdminTabs = [
      { id: 'jurnal_harian', icon: BookOpen, label: 'Jurnal' },
      { id: 'walas_report', icon: PieChart, label: 'Laporan' },
      canAccessPiket
        ? { id: 'kedisiplinan_piket', icon: ClipboardList, label: 'Piket' }
        : { id: 'generate', icon: Calendar, label: 'Jadwal' },
    ];

    if (role === 'kepsek') {
      return [
        { id: 'laporan_absensi', icon: PieChart, label: 'Kehadiran' },
        { id: 'akademik', icon: Calendar, label: 'Kalender' },
        { id: 'pesan', icon: MessageSquare, label: 'Pesan' },
      ];
    }

    if (isSuperAdminRole(role) || role === 'admin' || role === 'superadmin') {
      if (activeTab === 'absensiguru') {
        return [
          { id: 'absensiguru', icon: CheckCircle2, label: 'Absensi' },
          { id: 'jurnal_harian', icon: BookOpen, label: 'Jurnal' },
          { id: 'walas_report', icon: PieChart, label: 'Laporan' },
        ];
      }
      return defaultGuruAdminTabs;
    }

    if (isBKTeam) {
      return [
        { id: 'kedisiplinan_bpbk', icon: Shield, label: 'Layanan BK' },
        { id: 'kedisiplinan_absensi', icon: CheckCircle2, label: 'Izin Siswa' },
        { id: 'hikvision_report_siswa', icon: ClipboardList, label: 'Presensi' },
      ];
    }

    if (isKesiswaanTeam) {
      return [
        { id: 'hikvision_report_siswa', icon: ClipboardList, label: 'Presensi' },
        { id: 'kedisiplinan_piket', icon: ClipboardList, label: 'Piket' },
        { id: 'kedisiplinan_absensi', icon: CheckCircle2, label: 'Izin Siswa' },
      ];
    }

    if (isHubinTeam) {
      return [
        { id: 'pkl_dashboard', icon: PieChart, label: 'PKL' },
        { id: 'pkl_data_perusahaan', icon: Briefcase, label: 'DUDI' },
        { id: 'pkl_jurnal', icon: BookOpen, label: 'Jurnal' },
      ];
    }

    if (isSarprasTeam) {
      return [
        { id: 'ruangan', icon: DoorOpen, label: 'Ruangan' },
        { id: 'denah', icon: School, label: 'Denah' },
        { id: 'generate', icon: Calendar, label: 'Jadwal' },
      ];
    }

    if (isKurikulumTeam) {
      return [
        { id: 'generate', icon: Calendar, label: 'Jadwal' },
        { id: 'rekap_jurnal_kelas', icon: BookOpen, label: 'Rekap Jurnal' },
        { id: 'hikvision_report_guru', icon: FileText, label: 'Absen Guru' },
      ];
    }

    if (role === 'tu' || role === 'tata_usaha') {
      return [
        { id: 'esurat', icon: FileText, label: 'E-Surat' },
        { id: 'siswa', icon: GraduationCap, label: 'Siswa' },
        { id: 'laporan_absensi', icon: PieChart, label: 'Laporan' },
      ];
    }

    if (role === 'karyawan') {
      return [
        { id: 'absensiguru', icon: CheckCircle2, label: 'Absensi' },
        { id: 'akademik', icon: Calendar, label: 'Kalender' },
        { id: 'pesan', icon: MessageSquare, label: 'Pesan' },
      ];
    }

    if (isWalas) {
      return [
        { id: 'catatan_walikelas', icon: MessageSquare, label: 'Catatan' },
        { id: 'walas_report', icon: PieChart, label: 'Laporan' },
        { id: 'kedisiplinan_absensi', icon: CheckCircle2, label: 'Izin Siswa' },
      ];
    }

    if (role === 'guru') {
      return [
        { id: 'absensiguru', icon: CheckCircle2, label: 'Absensi' },
        { id: 'jurnal_harian', icon: BookOpen, label: 'Jurnal' },
        canAccessPiket
          ? { id: 'kedisiplinan_piket', icon: ClipboardList, label: 'Piket' }
          : { id: 'generate', icon: Calendar, label: 'Jadwal' },
      ];
    }

    return defaultGuruAdminTabs;
  };

  const middleTabs = getRoleTabs();

  // 5 Tab Tetap: [Beranda, Jurnal, Laporan, Piket, Menu]
  const allTabs = [
    { id: 'dashboard', label: 'Beranda', isHome: true },
    ...middleTabs,
    { id: '__menu__', icon: MoreHorizontal, label: 'Menu', isMenuTrigger: true },
  ];

  const isAnyDirectTabActive = allTabs.some(
    t => !t.isMenuTrigger && (
      activeTab === t.id ||
      (t.id === 'dashboard' && (activeTab === 'overview' || activeTab === 'dashboard'))
    )
  );

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 w-full z-[100] print:hidden select-none pointer-events-auto"
      role="navigation"
      aria-label="Navigasi Mobile"
    >
      {/* Container TabBar: Lengkung konsisten atas (rounded-t-2xl), bersih di Light & Dark Mode */}
      <div
        className="w-full bg-white dark:bg-[#0D0D11] rounded-t-2xl border-t border-slate-200/80 dark:border-white/10 px-2 pt-2 pb-[max(0.65rem,calc(env(safe-area-inset-bottom,0px)+0.4rem))]"
      >
        <div className="grid grid-cols-5 items-center">
          {allTabs.map(tab => {
            const isMenuTrigger = tab.isMenuTrigger;
            const isHome = tab.isHome;
            const isActive = isMenuTrigger
              ? (isMobileMenuOpen || !isAnyDirectTabActive)
              : (
                  activeTab === tab.id ||
                  (tab.id === 'dashboard' && (activeTab === 'overview' || activeTab === 'dashboard'))
                );

            const IconComponent = tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (isMenuTrigger) {
                    if (setIsMobileMenuOpen) setIsMobileMenuOpen(prev => !prev);
                  } else {
                    setActiveTab(tab.id);
                    if (setIsMobileMenuOpen) setIsMobileMenuOpen(false);
                  }
                }}
                className="flex flex-col items-center justify-center py-1 group cursor-pointer border-none bg-transparent min-w-0 transition-transform duration-150 active:scale-95 touch-manipulation focus:outline-none"
                style={{
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                {/* Icon Container */}
                <div className="h-6 w-6 flex items-center justify-center relative">
                  {isHome ? (
                    <HomeTabIcon isActive={isActive} size={22} primaryColor={primaryColor} />
                  ) : (
                    <NavTabIcon
                      IconComponent={IconComponent}
                      tabId={tab.id}
                      isActive={isActive}
                      primaryColor={primaryColor}
                    />
                  )}
                </div>

                {/* Label Text */}
                <span
                  className={`mt-1 block text-center text-[11px] leading-tight tracking-tight transition-colors duration-200 ${
                    isActive 
                      ? 'text-slate-900 dark:text-white font-extrabold' 
                      : 'text-slate-500 dark:text-zinc-400 font-medium'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
