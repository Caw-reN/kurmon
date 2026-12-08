import { useState, useEffect, useMemo } from 'react';
import { ClipboardList, Users, GraduationCap, Briefcase } from '../../../components/ui/publicIconComponents.js';
import HikvisionTeacherReport from './HikvisionTeacherReport.jsx';
import HikvisionStaffReport from './HikvisionStaffReport.jsx';
import HikvisionStudentReport from './HikvisionStudentReport.jsx';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import useAuthStore from '../../../store/monitoring/authStore.js';


export default function LaporanAbsensi({ classes = [], students = [], initialTab, activeTab: propActiveTab, setActiveTab: propSetActiveTab }) {
  const user = useAuthStore((state) => state.user);
  const roleStr = String(user?.role || '').toLowerCase().trim();
  const subroleStr = String(user?.subrole || '').toLowerCase().trim();
  const divStr = String(user?.division || '').toLowerCase().trim();

  const isAdminOrKepsek = ['admin', 'superadmin', 'super_admin', 'kepsek'].includes(roleStr) || Boolean(user?.isSuperAdmin || user?.isAdmin);
  const isKurikulum =
    roleStr === 'kurikulum' || roleStr === 'waka_kurikulum' ||
    subroleStr.includes('kurikulum') || divStr === 'kurikulum' ||
    (roleStr === 'waka' && (divStr === 'kurikulum' || !divStr)) ||
    Boolean(user?.isKurikulum);
  const isTU =
    ['tu', 'tata_usaha', 'kepala_tu', 'staf_tu', 'sekretaris_tu'].includes(roleStr) ||
    subroleStr.includes('tata_usaha') || subroleStr === 'tu' || subroleStr.includes('_tu') ||
    divStr === 'tu' || divStr === 'tata_usaha';
  const isKesiswaanTeam =
    ['kesiswaan', 'waka_kesiswaan', 'bk', 'bpbk'].includes(roleStr) ||
    subroleStr.includes('kesiswaan') || subroleStr.includes('osis') || subroleStr.includes('bk') || subroleStr.includes('bpbk') ||
    divStr === 'kesiswaan' || divStr === 'osis' || divStr === 'bk' || divStr === 'bpbk' ||
    (roleStr === 'waka' && divStr === 'kesiswaan') ||
    Boolean(user?.isKesiswaan || user?.isBK || user?.isBPBK);

  // Kehadiran guru: hanya Admin, Kurikulum, TU, dan Kepsek
  const canViewTeacherReport = isAdminOrKepsek || isKurikulum || isTU;
  // Kehadiran karyawan: Admin, Kepsek, TU, Kurikulum
  const canViewStaffReport = isAdminOrKepsek || isTU || isKurikulum;
  // Full keseluruhan presensi siswa: Admin, Kepsek, Tim Kesiswaan, dan TU bagian tertentu
  const canViewFullStudentReport = isAdminOrKepsek || isKesiswaanTeam || isTU;

  const tabs = useMemo(() => {
    const list = [];
    if (canViewTeacherReport) list.push({ id: "guru", label: "Laporan Guru", icon: Users });
    if (canViewStaffReport) list.push({ id: "karyawan", label: "Laporan Karyawan", icon: Briefcase });
    if (canViewFullStudentReport) list.push({ id: "siswa", label: "Laporan Siswa", icon: GraduationCap });
    return list;
  }, [canViewTeacherReport, canViewStaffReport, canViewFullStudentReport]);

  const mapTab = (tab) => {
    if (!tab) return null;
    const lower = String(tab).toLowerCase().trim();
    if ((lower === 'karyawan' || lower === 'hikvision_report_karyawan' || lower === 'staff') && canViewStaffReport) return 'karyawan';
    if ((lower === 'siswa' || lower === 'hikvision_report_siswa' || lower === 'student') && canViewFullStudentReport) return 'siswa';
    if ((lower === 'guru' || lower === 'hikvision_report_guru' || lower === 'teacher') && canViewTeacherReport) return 'guru';
    return null;
  };

  const defaultAllowedTab = tabs[0]?.id || 'siswa';
  const resolvedInitial = mapTab(initialTab) || (propActiveTab !== 'laporan_absensi' ? mapTab(propActiveTab) : null) || defaultAllowedTab;
  const [internalTab, setInternalTab] = useState(resolvedInitial);

  // Sinkronisasi internalTab jika initialTab atau propActiveTab berubah dari luar
  useEffect(() => {
    const matched = mapTab(initialTab) || (propActiveTab !== 'laporan_absensi' ? mapTab(propActiveTab) : null);
    if (matched) {
      setInternalTab(matched);
    } else if (!tabs.some((t) => t.id === internalTab)) {
      setInternalTab(defaultAllowedTab);
    }
  }, [initialTab, propActiveTab, tabs, internalTab, defaultAllowedTab]);

  const handleTabChange = (tabId) => {
    setInternalTab(tabId);
    // CATATAN: DILARANG memanggil propSetActiveTab(tabId) dengan "guru", "karyawan", atau "siswa"
    // karena route tersebut di AdminContentRouter mengarah ke Master Data (Data Pegawai/Siswa),
    // yang akan meng-unmount LaporanAbsensi.
  };

  return (
    <div className="flex flex-col gap-4 w-full animate-in fade-in duration-300 relative z-10">
      <PageHeader 
        title="Laporan Kehadiran"
        description="Pantau dan ekspor laporan kehadiran dari mesin absensi Hikvision."
        icon={ClipboardList}
        tabs={tabs}
        activeTab={internalTab}
        onTabChange={handleTabChange}
      />

      {/* Content Area */}
      <div className="w-full">
        {internalTab === "guru" && canViewTeacherReport && <HikvisionTeacherReport isNested={true} />}
        {internalTab === "karyawan" && canViewStaffReport && <HikvisionStaffReport classes={classes} isNested={true} />}
        {internalTab === "siswa" && canViewFullStudentReport && <HikvisionStudentReport classes={classes} students={students} isNested={true} />}
      </div>
    </div>
  );
}
