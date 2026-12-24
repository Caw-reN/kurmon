import { lazy, Suspense } from 'react';
import { BookOpen, AlertCircle, Shield, Edit2, Lock, Trash2 } from '../ui/publicIconComponents.js';
import { parseCsvList, normalizeText, csvValueMatches, csvValuesIntersect, parseTeacherCodes, parsePositiveInt, getLoadKey } from '../../utils/adminHelpers.js';
import { FEATURE_TOGGLE_OPTIONS, DEFAULT_TABLE_SORTS, TABLE_SORT_OPTIONS, normalizeTabId } from '../../utils/constants.js';
import { PageHeader } from '../monitoring/ui/index.js';

const AbsensiSiswa = lazy(() => import('../../pages/kedisiplinan/AbsensiSiswa.jsx'));
const ManajemenPiket = lazy(() => import('../../pages/kedisiplinan/ManajemenPiket.jsx'));
const BKDashboard = lazy(() => import('../../pages/kedisiplinan/BKDashboard.jsx'));
const KedisiplinanHub = lazy(() => import('../../pages/kedisiplinan/KedisiplinanHub.jsx'));
const JurnalHarianGuru = lazy(() => import('../../pages/kedisiplinan/JurnalHarianGuru.jsx'));
const RekapJurnalKelas = lazy(() => import('../../pages/kedisiplinan/RekapJurnalKelas.jsx'));
const CatatanWaliKelas = lazy(() => import('../../pages/kedisiplinan/CatatanWaliKelas.jsx'));


const TabSilabus = lazy(() => import("../../pages/admin/tabs/TabSilabus.jsx"));
const TabGenerate = lazy(() => import("../../pages/admin/tabs/TabGenerate.jsx"));
const TabKetersediaan = lazy(() => import("../../pages/admin/tabs/TabKetersediaan.jsx"));
const TabAbsensi = lazy(() => import("../../pages/admin/tabs/TabAbsensi.jsx"));
const TabTampilan = lazy(() => import("../../pages/admin/tabs/TabTampilan.jsx"));
const MasterDataBeban = lazy(() => import("../../pages/admin/master_data/MasterDataBeban.jsx"));
const FasilitasRuangan = lazy(() => import("../../pages/admin/master_data/FasilitasRuangan.jsx"));
const MasterDataSiswa = lazy(() => import("../../pages/admin/master_data/MasterDataSiswa.jsx"));
const MasterDataKelas = lazy(() => import("../../pages/admin/master_data/MasterDataKelas.jsx"));
const MasterDataJurusan = lazy(() => import("../../pages/admin/master_data/MasterDataJurusan.jsx"));
const DataPegawai = lazy(() => import("../../pages/admin/master_data/DataPegawai.jsx"));
const MasterDataGuru = lazy(() => import("../../pages/admin/master_data/MasterDataGuru.jsx"));
const MasterDataKaryawan = lazy(() => import("../../pages/admin/master_data/MasterDataKaryawan.jsx"));
const DashboardPage = lazy(() => import("../../pages/DashboardPage.jsx"));
const MonitoringDataSiswa = lazy(() => import("../../pages/admin/master_data/DataSiswa.jsx"));
const RiwayatPrestasi = lazy(() => import("../../pages/kedisiplinan/RiwayatPrestasi.jsx"));
const MonitoringDataPerusahaan = lazy(() => import("../../pages/admin/master_data/DataPerusahaan.jsx"));
const MonitoringImportData = lazy(() => import("../../pages/admin/master_data/ImportData.jsx"));
const MonitoringPenugasan = lazy(() => import("../../pages/admin/pkl/PenugasanGuru.jsx"));
const KelolaAdministrasiPKL = lazy(() => import("../../pages/admin/pkl/KelolaAdministrasiPKL.jsx"));
const MonitoringJurnal = lazy(() => import("../../pages/admin/pkl/JurnalAdmin.jsx"));
const MonitoringLaporan = lazy(() => import("../../pages/admin/pkl/LaporanAdmin.jsx"));
const DashboardPKL = lazy(() => import("../../pages/admin/pkl/DashboardPKL.jsx"));
const BimbinganPKLGuru = lazy(() => import("../../pages/admin/pkl/BimbinganPKLGuru.jsx"));
const AdminStrukturOrganisasi = lazy(() => import("../../pages/admin/pengaturan/AdminStrukturOrganisasi.jsx"));
const MonitoringAbsensiSettings = lazy(() => import("../../pages/admin/hikvision/AbsensiSettings.jsx"));
const HikvisionDashboard = lazy(() => import("../../pages/admin/hikvision/HikvisionDashboard.jsx"));
const HikvisionDevices = lazy(() => import("../../pages/admin/hikvision/HikvisionDevices.jsx"));
const HikvisionStudents = lazy(() => import("../../pages/admin/hikvision/HikvisionStudents.jsx"));
const LaporanAbsensi = lazy(() => import("../../pages/admin/hikvision/LaporanAbsensi.jsx"));
const HikvisionStudentReport = lazy(() => import("../../pages/admin/hikvision/HikvisionStudentReport.jsx"));
const HikvisionTeacherReport = lazy(() => import("../../pages/admin/hikvision/HikvisionTeacherReport.jsx"));
const HikvisionStaffReport = lazy(() => import("../../pages/admin/hikvision/HikvisionStaffReport.jsx"));
const ProfilSekolah = lazy(() => import("../../pages/admin/pengaturan/ProfilSekolah.jsx"));
const ManajemenAPIKey = lazy(() => import("../../pages/admin/pengaturan/ManajemenAPIKey.jsx"));
const IntegrasiWhatsApp = lazy(() => import("../../pages/admin/pengaturan/IntegrasiWhatsApp.jsx"));
const KartuPelajar = lazy(() => import("../../pages/admin/pengaturan/KartuPelajar.jsx"));
const ESurat = lazy(() => import("../../pages/admin/pengaturan/ESurat.jsx"));
const KenaikanKelas = lazy(() => import("../../pages/admin/pengaturan/KenaikanKelas.jsx"));
const BackupGDrive = lazy(() => import("../../pages/admin/pengaturan/BackupGDrive.jsx"));
const TatibSkorKredit = lazy(() => import("../../pages/admin/pengaturan/TatibSkorKredit.jsx"));
const SiswaKeluar = lazy(() => import("../../pages/admin/pengaturan/SiswaKeluar.jsx"));
const ModulAjar = lazy(() => import("../../pages/admin/pengaturan/ModulAjar.jsx"));
const FiturManagement = lazy(() => import("../../pages/admin/pengaturan/FiturManagement.jsx"));
const DashboardKonfigurasiSistem = lazy(() => import("../../pages/admin/pengaturan/DashboardKonfigurasiSistem.jsx"));
const TabHakAkses = lazy(() => import("../../pages/admin/tabs/TabHakAkses.jsx"));
const TabPesan = lazy(() => import("../../pages/admin/tabs/TabPesan.jsx"));
const TabPengaturanUser = lazy(() => import("../../pages/admin/tabs/TabPengaturanUser.jsx"));
const TabLogPassword = lazy(() => import("../../pages/admin/tabs/TabLogPassword.jsx"));
const TabAkademik = lazy(() => import("../../pages/admin/tabs/TabAkademik.jsx"));
const TabPengaturan = lazy(() => import("../../pages/admin/tabs/TabPengaturan.jsx"));
const TabAdvancedRules = lazy(() => import("../../pages/admin/tabs/TabAdvancedRules.jsx"));
const TabKategoriKalender = lazy(() => import("../../pages/admin/tabs/TabKategoriKalender.jsx"));
const TabKategoriSilabus = lazy(() => import("../../pages/admin/tabs/TabKategoriSilabus.jsx"));
const TabAbsensiGuru = lazy(() => import("../../pages/admin/tabs/TabAbsensiGuru.jsx"));
const MyAttendancePage = lazy(() => import("../../pages/admin/tabs/MyAttendancePage.jsx"));
const TabSilabusGuru = lazy(() => import("../../pages/admin/tabs/TabSilabusGuru.jsx"));
const TabKeamanan = lazy(() => import('../../pages/admin/tabs/TabKeamanan.jsx'));
const ManajemenRole = lazy(() => import('../../pages/admin/tabs/ManajemenRole.jsx'));
const KeteranganMasalAbsensi = lazy(() => import('../../pages/KeteranganMasalAbsensi.jsx'));

// Idle prefetch for frequent high-traffic pages (respects Save-Data & slow mobile networks)
if (typeof window !== 'undefined') {
  const conn = navigator?.connection || navigator?.mozConnection || navigator?.webkitConnection;
  const isConstrainedNetwork = Boolean(conn?.saveData) || ['slow-2g', '2g'].includes(String(conn?.effectiveType || '').toLowerCase());
  const isSmallMobile = window.innerWidth < 768;

  if (!isConstrainedNetwork) {
    const prefetchRoutes = () => {
      import('../../pages/DashboardPage.jsx').catch(() => {});
      if (!isSmallMobile) {
        import('../../pages/kedisiplinan/AbsensiSiswa.jsx').catch(() => {});
        import('../../pages/kedisiplinan/JurnalHarianGuru.jsx').catch(() => {});
        import('../../pages/admin/pengaturan/DashboardKonfigurasiSistem.jsx').catch(() => {});
        import('../../pages/admin/hikvision/HikvisionDashboard.jsx').catch(() => {});
      }
    };
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(prefetchRoutes, { timeout: 3500 });
    } else {
      setTimeout(prefetchRoutes, 2500);
    }
  }
}

export default function AdminContentRouter({ context = {}, checkIsAllowed: checkIsAllowedProp }) {
  const tabProps = context || {};
  const {
    activeTab: rawActiveTab, currentUser, isSuperAdminRole, hasFeature, getTabPermissionLevel, hasPiket,
    checkIsAllowed: checkIsAllowedFromContext,
    normalizeUserRole, rolePermissions, saveDatabaseNow, classes, teachers, subjects,
    rooms, schedule, teachingLoads, openModal, setActiveTab: rawSetActiveTab, renderTable, checkDependencies,
    handleDelete, updateSelectionForTab, appSettings, setAppSettings, showNotification,
    teacherAvailability, getTableSort, getActiveSortConfig, selectedRows, searchTerm,
    activeUserRole, handleBulkDelete,
    majors, isGenerated, loadDistribution, subjectComposition, staffs, teacherTargetJpMap,
    teacherScheduleCountMap, quickEditGuruCode, quickGuruForm, setQuickGuruForm, setQuickEditGuruCode,
    saveQuickEditGuru, startQuickEditGuru, getPracticeRoomLabel, setStudents, students, setTeachers, setStaffs, getTeacherName,
    adminUser, setAdminUser, syncAuthSnapshotNow,
    setSearchTerm, setTableSorts, setLoadFilters, loadFilters, applyRecommendations, recommendedLoads,
    openImportGuide, downloadMasterTemplate, academicCalendar, calendarCategories,
  } = tabProps;

  const activeTab = rawActiveTab || 'dashboard';
  const setActiveTab = rawSetActiveTab || ((tab) => {
    if (typeof window !== 'undefined' && typeof window.__setActiveTab === 'function') {
      window.__setActiveTab(tab);
    }
  });

  // Sync window global fallback for runtime safety
  if (typeof window !== 'undefined') {
    window.activeTab = activeTab;
    window.__activeTab = activeTab;
    if (setActiveTab) window.__setActiveTab = setActiveTab;
  }

  // Support kedua pola: checkIsAllowed sebagai prop terpisah (baru) atau dari dalam context (lama)
  const checkIsAllowed = checkIsAllowedProp ?? checkIsAllowedFromContext;

  const renderContent = () => {
    if (typeof window !== 'undefined' && setActiveTab) {
      window.__setActiveTab = setActiveTab;
    }
    const disabledFeatureMap = {
      absensi:"attendance",
      absensiguru:"attendance",
      silabusguru:"teacherSyllabus",
      pesan:"dashboardMessages"
    };
    const requiredFeature = disabledFeatureMap[activeTab];
    if (requiredFeature && !hasFeature(requiredFeature) && !isSuperAdminRole(currentUser?.role)) {
      const featureLabel = FEATURE_TOGGLE_OPTIONS.find(item => item.key === requiredFeature)?.label ||"Fitur";
      return <div className="bg-white border-none rounded-[var(--ui-radius-card)] shadow-sm p-6 text-center max-w-2xl mx-auto">
        <AlertCircle size={42} className="mx-auto text-amber-500 mb-3" />
        <h2 className="text-xl font-black text-slate-800">
          {featureLabel} sedang dinonaktifkan
        </h2>
        <p className="text-sm font-medium text-slate-500 mt-2">
          Fitur ini bisa digunakan kembali setelah admin mengaktifkannya dari
          Kontrol Fitur.
        </p>
      </div>;
    }

    // === KEAMANAN: Tab yang diizinkan per role ===
    const role = normalizeUserRole(currentUser?.role);
    const isTabReadOnly = tabKey => {
      const roleKey = normalizeUserRole(currentUser?.role);
      const division = (currentUser?.division || "").toLowerCase();
      const subrole = (currentUser?.subrole || "").toLowerCase();

      // Kepsek hanya bisa melihat, tidak bisa mengedit atau menghapus (Strict Read-Only)
      if (roleKey === "kepsek") return true;

      if (tabKey === "akademik" || tabKey === "kalender" || tabKey === "kalender_akademik") {
        if (roleKey === "admin" || roleKey === "superadmin" || (roleKey === "waka" && division === "kurikulum")) {
          return false;
        }
        return true;
      }

      const kurikulumTabs = [
        "generate", "akademik", "silabus", "silabusguru", "modul_ajar",
        "ketersediaan", "beban", "kelas", "guru", "mapel", "jurnal_harian",
        "catatan_walikelas", "walas_report", "siswa", "pengaturan", "advanced_rules",
        "rekap_jurnal_kelas"
      ];
      const isKurikulumLeaderOrTeam = Boolean(currentUser?.isKurikulum) || (
        (roleKey === "waka" && (division === "kurikulum" || !division)) ||
        roleKey === "kurikulum" ||
        roleKey === "waka_kurikulum" ||
        ["waka_kurikulum", "sekretaris_kurikulum", "anggota_kurikulum"].includes(subrole) ||
        subrole.includes("kurikulum") ||
        (roleKey === "guru" && division === "kurikulum")
      );
      if (isKurikulumLeaderOrTeam) {
        if (kurikulumTabs.includes(tabKey)) return false;
      }

      const kesiswaanTabs = [
        "siswa", "kedisiplinan_absensi", "keterangan_massal", "catatan_walikelas", "walas_report",
        "riwayat_prestasi", "kedisiplinan_bpbk", "kedisiplinan_hub", "kedisiplinan_piket", "tatib_skor",
        "siswa_keluar", "laporan_absensi", "hikvision_report_siswa", "pesan", "rekap_jurnal_kelas", "kelas", "jurusan", "kartu_pelajar"
      ];
      const isKesiswaanLeaderOrTeam = Boolean(currentUser?.isKesiswaan) || (
        (roleKey === "waka" && division === "kesiswaan") ||
        roleKey === "kesiswaan" ||
        roleKey === "waka_kesiswaan" ||
        ["waka_kesiswaan", "sekretaris_kesiswaan", "anggota_kesiswaan", "pembina_osis", "sekretaris_osis"].includes(subrole) ||
        subrole.includes("kesiswaan") ||
        subrole.includes("osis") ||
        (roleKey === "guru" && (division === "kesiswaan" || division === "osis")) ||
        division === "kesiswaan" ||
        division === "osis"
      );
      if (isKesiswaanLeaderOrTeam) {
        if (kesiswaanTabs.includes(tabKey)) return false;
      }

      const isBKLeaderOrTeam = (
        roleKey === "bpbk" || roleKey === "bk" ||
        subrole === "bpbk" || subrole === "bk" ||
        subrole.includes("bk") || subrole.includes("bpbk") ||
        division === "bk" || division === "bpbk" ||
        Boolean(currentUser?.isBK || currentUser?.isBPBK)
      );
      if (isBKLeaderOrTeam) {
        const bkTabs = ["kedisiplinan_bpbk", "kedisiplinan_hub", "kedisiplinan_piket", "tatib_skor", "riwayat_prestasi", "kedisiplinan_absensi", "keterangan_massal", "catatan_walikelas", "walas_report", "siswa"];
        if (bkTabs.includes(tabKey)) return false;
      }

      const isSarprasLeaderOrTeam = (
        (roleKey === "waka" && division === "sarpras") ||
        roleKey === "sarpras" ||
        roleKey === "waka_sarpras" ||
        ["waka_sarpras", "sekretaris_sarpras", "anggota_sarpras"].includes(subrole) ||
        subrole.includes("sarpras") ||
        (roleKey === "guru" && division === "sarpras") ||
        division === "sarpras"
      );
      if (isSarprasLeaderOrTeam) {
        const sarprasTabs = ["ruangan", "denah", "kelas", "fasilitas"];
        if (sarprasTabs.includes(tabKey)) return false;
      }

      const level = getTabPermissionLevel(tabKey);
      if (level === "edit") return false;
      if (level === "view") return true;

      const isHubinLeaderOrSekretaris = (
        subrole !== "anggota_hubin" && (
          (roleKey === "waka" && division === "hubin") ||
          roleKey === "hubin" ||
          roleKey === "waka_hubin" ||
          ["waka_hubin", "sekretaris_hubin"].includes(subrole) ||
          (roleKey === "guru" && division === "hubin" && subrole !== "anggota_hubin")
        )
      );
      if (isHubinLeaderOrSekretaris) {
        if (tabKey.startsWith("pkl_")) return false;
      }

      if (level === "otomatis") return activeUserRole === "kepsek";
      return activeUserRole === "kepsek";
    };
    const isTabAllowed = () => {
      const canonicalTab = normalizeTabId(activeTab);
      if (typeof checkIsAllowed === "function") {
        return checkIsAllowed(canonicalTab);
      }
      const isWalasUser = Boolean(currentUser?.isWalas || currentUser?.walasClass || currentUser?.subrole === 'walikelas');
      const div = (currentUser?.division || "").toLowerCase().trim();
      const subrole = (currentUser?.subrole || "").toLowerCase().trim();
      const isBK = role === 'bpbk' || role === 'bk' || subrole === 'bpbk' || subrole === 'bk' ||
        div === 'bk' || div === 'bp/bk' || div === 'bpbk' || Boolean(currentUser?.isBK || currentUser?.isBPBK);
      const isKesiswaan = Boolean(currentUser?.isKesiswaan) || (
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
      if (role ==="admin" || role ==="superadmin") return true;
      if (canonicalTab ==="dashboard" || canonicalTab ==="akademik" || canonicalTab ==="kalender" || canonicalTab ==="kalender_akademik") return true;
      if (canonicalTab === "kedisiplinan_bpbk" || canonicalTab === "kedisiplinan_hub") {
        const bpbkLevel = typeof getTabPermissionLevel === "function" ? getTabPermissionLevel(canonicalTab) : null;
        if (bpbkLevel === "nonaktif" || bpbkLevel === "none" || bpbkLevel === "off") return false;
        if (isBK || isKesiswaan || role === "admin" || role === "superadmin" || role === "kepsek") return true;
        return false;
      }
      if (canonicalTab === "kedisiplinan_piket") {
        const piketLevel = typeof getTabPermissionLevel === "function" ? getTabPermissionLevel(canonicalTab) : null;
        if (piketLevel === "nonaktif" || piketLevel === "none" || piketLevel === "off") return false;
        if (role === "admin" || role === "superadmin" || role === "kepsek") return true;
        if (isBK || isKesiswaan || hasPiket) return true;
        return piketLevel === "edit" || piketLevel === "view" || piketLevel === "otomatis";
      }
      if (canonicalTab ==="jurnal_harian" && role ==="guru") return true;

      // Absensi mandiri dapat diakses oleh seluruh guru dan pegawai
      if (canonicalTab === "absensiguru") return true;

      // Tab presensi & rekap untuk TU, Kepsek, & Waka sesuai perannya
      if (["laporan_absensi", "hikvision_report_siswa", "hikvision_report_guru", "hikvision_report_karyawan", "absensi"].includes(canonicalTab)) {
        if (role === "tu" || role === "tata_usaha" || role === "kepsek") {
          return true;
        }
      }

      const checkAllowed = roleKey => {
        if (roleKey === "tu" || roleKey === "tata_usaha") {
          const tuAlwaysAllowed = [
            "dashboard","siswa","data_pegawai","karyawan","guru","kelas","jurusan",
            "absensi","absensiguru","riwayat_prestasi","siswa_keluar","laporan_absensi",
            "hikvision_report_guru","hikvision_report_karyawan","hikvision_report_siswa",
            "kedisiplinan_absensi","keterangan_massal","kartu_pelajar","esurat","generate",
            "struktur","ruangan","denah","akademik","pesan"
          ];
          if (tuAlwaysAllowed.includes(activeTab)) return true;
        }

        const perms = rolePermissions?.[roleKey];
        if (!perms) {
          if (roleKey.startsWith("waka_")) {
            const wakaTabsByDivision = {
              kurikulum: ["dashboard","generate","akademik","silabus","modul_ajar","silabusguru","ketersediaan","beban","jurnal_harian","kelas","siswa","guru","karyawan","mapel","walas_report","catatan_walikelas","pesan","pengaturan","advanced_rules","hikvision_report_guru","hikvision_report_karyawan","laporan_absensi"],
              kesiswaan: ["dashboard","akademik","pesan","generate","ketersediaan","beban","rpp_guru","silabusguru","modul_ajar","jurnal_harian","absensiguru","kedisiplinan_piket","kedisiplinan_bpbk","kedisiplinan_hub","riwayat_prestasi","catatan_walikelas","walas_report","siswa_keluar","tatib_skor","keterangan_massal","kedisiplinan_absensi","hikvision_report_siswa","siswa","laporan_absensi","rekap_jurnal_kelas","kelas","jurusan","kartu_pelajar"],
              sarpras: ["dashboard","ruangan","denah","fasilitas","kelas","jurusan","data_pegawai","generate","ketersediaan","beban","rpp_guru","silabusguru","modul_ajar","jurnal_harian","absensiguru","walas_report","catatan_walikelas","siswa","akademik","pesan","kedisiplinan_absensi"],
              humas: ["dashboard","pesan","tampilan","akademik","modul_ajar","walas_report","catatan_walikelas","generate","absensiguru","jurnal_harian"],
              hubin: ["dashboard","pkl_dashboard","pkl_data_siswa","pkl_data_perusahaan","pkl_penugasan","pkl_import","pkl_administrasi","pkl_jurnal","pkl_laporan","pkl_absensi_setting","pesan","walas_report","catatan_walikelas","generate","ketersediaan","beban","rpp_guru","silabusguru","modul_ajar","jurnal_harian","absensiguru","akademik","siswa","kelas","jurusan","kedisiplinan_absensi"]
            };
            const div = roleKey.replace("waka_","");
            return (wakaTabsByDivision[div] || wakaTabsByDivision.kurikulum).includes(activeTab);
          }
          return false;
        }
        if (Array.isArray(perms)) {
          return perms.includes(activeTab) || (activeTab ==="modul_ajar" && (perms.includes("silabus") || perms.includes("silabusguru")));
        }
        const level = perms[activeTab];
        if (level === "nonaktif" || level === "none" || level === "off") return false;
        if (activeTab ==="modul_ajar") {
          const hasSyllabusPerm = perms["silabus"] && perms["silabus"] !=="none" && perms["silabus"] !=="nonaktif";
          const hasSyllabusGuruPerm = perms["silabusguru"] && perms["silabusguru"] !=="none" && perms["silabusguru"] !=="nonaktif";
          const hasModulAjarPerm = perms["modul_ajar"] && perms["modul_ajar"] !=="none" && perms["modul_ajar"] !=="nonaktif";
          return hasSyllabusPerm || hasSyllabusGuruPerm || hasModulAjarPerm;
        }
        if (roleKey === "bpbk") {
          const bpbkDefaultTabs = [
            "dashboard","generate","akademik","absensi","jurnal_harian",
            "catatan_walikelas","modul_ajar","walas_report","kedisiplinan_absensi",
            "kedisiplinan_bpbk","kedisiplinan_hub",
            "absensiguru","silabusguru","ketersediaan","beban","pesan",
            "riwayat_prestasi","siswa","hikvision_report_siswa","tatib_skor",
            "kedisiplinan_piket","keterangan_massal","siswa_keluar","rekap_jurnal_kelas","kelas","jurusan","laporan_absensi"
          ];
          if (bpbkDefaultTabs.includes(activeTab)) return true;
        }
        const divClean = (currentUser?.division || "").toLowerCase().trim();
        const subClean = (currentUser?.subrole || "").toLowerCase().trim();
        const isSpecializedGuru = isKesiswaan || isBK || subClean.includes('kesiswaan') || subClean.includes('osis') || subClean.includes('bk') || subClean.includes('bpbk') || subClean.includes('kurikulum') || divClean === 'kesiswaan' || divClean === 'osis' || divClean === 'kurikulum' || divClean === 'bk';

        if ((roleKey === "guru" || roleKey === "walas" || roleKey === "walikelas") && !isSpecializedGuru) {
          // Strict Role Security: Blokir akses modul Kesiswaan, BK, dan Master Data untuk Guru Biasa & Walas murni
          const forbiddenTabs = [
            "beban", "keterangan_massal", "riwayat_prestasi", "hikvision_report_siswa",
            "siswa", "datasiswa", "siswa_keluar", "tatib_skor", "kedisiplinan_piket",
            "kedisiplinan_bpbk", "kedisiplinan_hub", "laporan_absensi", "absensi"
          ];
          if (activeTab === "kedisiplinan_piket" && context?.hasPiket) {
            return true;
          }
          if (forbiddenTabs.includes(activeTab)) {
            return false;
          }

          // Izin & Sakit Siswa hanya untuk Wali Kelas
          if (activeTab === "kedisiplinan_absensi") {
            return Boolean(isWalasUser);
          }

          if (isWalasUser && ["catatan_walikelas", "walas_report", "rekap_jurnal_kelas"].includes(activeTab)) {
            return true;
          }

          if (level === "edit" || level === "view" || level === "otomatis" || level === "full") return true;

          const guruDefaultTabs = [
            "dashboard", "generate", "akademik", "jurnal_harian",
            "modul_ajar", "absensiguru", "silabusguru", "ketersediaan",
            "pesan", "rpp_guru"
          ];
          if (guruDefaultTabs.includes(activeTab)) return true;

          const guruPermissionedTabs = ["silabus", "rpp_guru"];
          if (guruPermissionedTabs.includes(activeTab)) {
            return level && level !== "none" && level !== "nonaktif";
          }
          return false;
        }
        if (roleKey === "waka_kesiswaan" || roleKey === "kesiswaan" || ['waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis'].includes(currentUser?.subrole) || (roleKey === 'guru' && divClean === 'kesiswaan')) {
          const defaultKesiswaanTabs = [
            "dashboard", "akademik", "generate", "ketersediaan", "beban", "rpp_guru", "silabusguru",
            "modul_ajar", "jurnal_harian", "absensiguru", "pesan", "catatan_walikelas", "walas_report",
            "siswa_keluar", "tatib_skor", "kedisiplinan_absensi", "keterangan_massal", "riwayat_prestasi",
            "kedisiplinan_bpbk", "kedisiplinan_hub", "kedisiplinan_piket", "hikvision_report_siswa",
            "siswa", "kelas", "jurusan", "laporan_absensi", "rekap_jurnal_kelas", "kartu_pelajar"
          ];
          if (defaultKesiswaanTabs.includes(activeTab) && (level === undefined || level ==="otomatis" || level ==="edit" || level ==="view")) return true;
        }
        if (roleKey ==="waka_kurikulum" || roleKey ==="kurikulum") {
          const defaultKurikulumTabs = ["generate","akademik","silabus","modul_ajar","silabusguru","ketersediaan","beban","jurnal_harian","rekap_jurnal_kelas","kelas","siswa","guru","karyawan","mapel","walas_report","catatan_walikelas","pengaturan","advanced_rules"];
          if (defaultKurikulumTabs.includes(activeTab) && (level === undefined || level ==="otomatis" || level ==="edit" || level ==="view")) return true;
        }
        return level && level !=="none" && level !=="nonaktif";
      };
      if (role === "guru") {
        const subrole = (currentUser?.subrole || "").toLowerCase().trim();
        const divClean = (currentUser?.division || "").toLowerCase().trim();
        if (subrole && subrole !== 'walikelas') {
          const isWalas = Boolean(currentUser?.isWalas || currentUser?.walasClass);
          if (isWalas && ["catatan_walikelas", "walas_report", "laporan_rekap_walas", "rekap_jurnal_kelas"].includes(activeTab)) {
            return true;
          }
          return checkAllowed(subrole);
        }
        if (divClean === 'kesiswaan') {
          return checkAllowed('anggota_kesiswaan');
        }
        if (divClean === 'kurikulum') {
          return checkAllowed('anggota_kurikulum');
        }
        if (divClean === 'hubin') {
          return checkAllowed('anggota_hubin');
        }
        if (divClean === 'sarpras') {
          return checkAllowed('anggota_sarpras');
        }
        if (divClean === 'bk' || divClean === 'bpbk') {
          return checkAllowed('bpbk');
        }
        const isWalas = Boolean(currentUser?.isWalas || currentUser?.walasClass || subrole === 'walikelas');
        if (isWalas) {
          return checkAllowed("walikelas");
        }
        return checkAllowed("guru");
      }
      const safeGlobalTabs = ["dashboard", "akademik", "kalender", "kalender_akademik", "pesan"];
      if (safeGlobalTabs.includes(activeTab)) return true;
      if (activeTab === "pkl_bimbingan" && ["guru", "teacher", "pembimbing", "waka", "walikelas", "walas", "kepsek", "kaprog", "admin", "superadmin", "hubin", "waka_hubin"].includes(role)) {
        return true;
      }

      if (role === "karyawan") {
        const divClean = (currentUser?.division || "").toLowerCase().trim();
        if (divClean.includes("tu") || divClean.includes("tata usaha")) {
          return checkAllowed("tu");
        }
        const subrole = currentUser?.subrole;
        if (subrole) {
          return checkAllowed(subrole) || checkAllowed("karyawan");
        }
        return checkAllowed("karyawan");
      }
      if (role === "tu" || role === "tata_usaha") {
        const subrole = currentUser?.subrole;
        if (subrole && (subrole === "sekretaris_tu" || subrole === "bendahara")) {
          return checkAllowed(subrole) || checkAllowed("tu");
        }
        return checkAllowed("tu");
      }

      const commonRoleTabs = ["dashboard","generate","akademik","kalender","kalender_akademik","absensi","jurnal_harian","catatan_walikelas","modul_ajar","walas_report","pesan"];
      if (commonRoleTabs.includes(activeTab)) return true;
      if (role === "kepsek") {
        const kepsekAllowedTabs = [
          ...commonRoleTabs,
          "siswa", "guru", "karyawan", "data_pegawai", "dataguru", "datasiswa", "dataperusahaan",
          "laporan_absensi", "absensi", "absensiguru",
          "hikvision_report_guru", "hikvision_report_karyawan", "hikvision_report_siswa",
          "pkl_dashboard", "pkl_data_siswa", "pkl_data_perusahaan", "pkl_penugasan", "pkl_administrasi", "pkl_jurnal", "pkl_laporan", "pkl_absensi_setting",
          "kedisiplinan_absensi", "keterangan_massal", "kedisiplinan_bpbk", "kedisiplinan_piket", "buku_konseling", "kedisiplinan_hub", "tatib_skor",
          "jurnal_harian", "rekap_jurnal_kelas", "ruangan", "denah", "fasilitas", "silabus", "silabusguru", "rpp_guru", "modul_ajar", "beban", "jadwal", "generate",
          "ketersediaan", "pengaturan", "advanced_rules",
          "keamanan", "audit_log", "activity_logs", "riwayat_prestasi", "siswa_keluar", "pengumuman", "kalender", "kalender_akademik", "pesan",
          "kelas", "jurusan", "mapel", "esurat", "kartu_pelajar", "struktur"
        ];
        if (kepsekAllowedTabs.includes(activeTab)) return true;
        return checkAllowed("kepsek");
      }
      if (role ==="waka") {
        const division = (currentUser?.division ||"kurikulum").toLowerCase();
        if (division === "kurikulum") {
          const kurikulumAllowedTabs = [
            "generate", "akademik", "silabus", "modul_ajar", "silabusguru", "ketersediaan",
            "beban", "jurnal_harian", "kelas", "siswa", "guru", "karyawan", "mapel",
            "walas_report", "catatan_walikelas", "pengaturan", "advanced_rules", "dashboard",
            "hikvision_report_guru", "hikvision_report_karyawan", "laporan_absensi"
          ];
          if (kurikulumAllowedTabs.includes(activeTab)) return true;
        }
        if (division === "kesiswaan") {
          const kesiswaanAllowedTabs = [
            "dashboard", "akademik", "generate", "ketersediaan", "beban", "rpp_guru", "silabusguru",
            "modul_ajar", "jurnal_harian", "absensiguru", "pesan", "kedisiplinan_piket", "kedisiplinan_bpbk",
            "kedisiplinan_hub", "riwayat_prestasi", "catatan_walikelas", "walas_report", "siswa_keluar",
            "tatib_skor", "kedisiplinan_absensi", "keterangan_massal", "hikvision_report_siswa", "siswa",
            "laporan_absensi", "rekap_jurnal_kelas", "kelas", "jurusan", "kartu_pelajar"
          ];
          if (kesiswaanAllowedTabs.includes(activeTab)) return true;
        }
        if (division === "hubin") {
          const hubinAllowedTabs = [
            "dashboard", "generate", "ketersediaan", "beban", "rpp_guru", "silabusguru", "modul_ajar",
            "jurnal_harian", "absensiguru", "akademik", "pesan", "pkl_dashboard", "pkl_data_siswa",
            "pkl_data_perusahaan", "pkl_penugasan", "pkl_import", "pkl_administrasi", "pkl_jurnal", "pkl_laporan",
            "pkl_absensi_setting", "walas_report", "catatan_walikelas", "siswa", "kelas", "jurusan", "kedisiplinan_absensi"
          ];
          if (hubinAllowedTabs.includes(activeTab)) return true;
        }
        if (division === "sarpras") {
          const sarprasAllowedTabs = [
            "dashboard", "generate", "ketersediaan", "beban", "rpp_guru", "silabusguru", "modul_ajar",
            "jurnal_harian", "absensiguru", "akademik", "pesan", "ruangan", "denah", "fasilitas",
            "kelas", "jurusan", "data_pegawai", "walas_report", "catatan_walikelas", "siswa",
            "kedisiplinan_absensi"
          ];
          if (sarprasAllowedTabs.includes(activeTab)) return true;
        }
        const wakaCommonTabs = [...commonRoleTabs, "siswa","guru","fasilitas","ruangan","beban","siswa_keluar","kenaikan_kelas","struktur","riwayat_prestasi","kedisiplinan_piket","tatib_skor"];
        if (wakaCommonTabs.includes(activeTab)) return true;
        return checkAllowed(`waka_${division}`);
      }
      return checkAllowed(role);
    };
    if (!isTabAllowed()) {
      if (typeof setActiveTab === "function" && activeTab !== "dashboard") {
        setTimeout(() => setActiveTab("dashboard"), 100);
      }
      return <div className="bg-white border-none rounded-[var(--ui-radius-card)] shadow-sm p-8 text-center max-w-xl mx-auto">
        <Shield size={42} className="mx-auto text-slate-300 mb-3" />
        <h3 className="text-lg font-black text-slate-700">Akses Dibatasi</h3>
        <p className="text-sm font-medium text-slate-400 mt-1">
          Anda tidak memiliki izin untuk mengakses halaman ini. Mengalihkan ke Dashboard...
        </p>
      </div>;
    }
    const currentTab = normalizeTabId(activeTab);
    switch (currentTab) {
      case "dashboard":
      case "dashboard_utama":
        return <DashboardPage currentUser={currentUser} isGenerated={isGenerated} classes={classes} teachers={teachers} staffs={staffs} subjects={subjects} rooms={rooms} schedule={schedule} teachingLoads={teachingLoads} loadDistribution={loadDistribution} subjectComposition={subjectComposition} openModal={openModal} setActiveTab={setActiveTab} saveDatabaseNow={saveDatabaseNow} setTeachers={setTeachers} adminUser={adminUser} setAdminUser={setAdminUser} syncAuthSnapshotNow={syncAuthSnapshotNow} handleLogout={context.handleLogout} onOpenProfile={context.onOpenProfile} checkIsAllowed={context.checkIsAllowed} />;
      case "konfigurasi_sistem":
      case "pengaturan_sistem":
      case "dashboard_sistem":
      case "pengguna_akses":
      case "modul_tampilan":
      case "integrasi_cloud":
      case "keamanan_audit":
      case "fitur":
      case "hak_akses":
      case "manajemen_role":
      case "pengaturanuser":
      case "status_password":
      case "log_password":
      case "audit_log":
      case "tampilan":
      case "whatsapp":
      case "api_keys":
      case "gdrive_backup":
      case "keamanan":
        return (
          <Suspense fallback={<div className="p-8 text-center text-slate-500 animate-pulse">Memuat Konfigurasi Sistem...</div>}>
            <DashboardKonfigurasiSistem {...tabProps} />
          </Suspense>
        );
      case "pesan":
        return <TabPesan {...tabProps} />;
      case"akademik":
      case"kalender":
      case"kalender_akademik":
        return <TabAkademik {...tabProps} />;
      case"datasiswa":
      case"siswa":
        return <Suspense fallback={<div className="p-8 text-center text-slate-500 animate-pulse">
          Memuat Data...
        </div>}>
          <MasterDataSiswa students={students} classes={classes} majors={majors} updateSelectionForTab={updateSelectionForTab} openModal={openModal} checkDependencies={checkDependencies} handleDelete={handleDelete} renderTable={renderTable} setStudents={setStudents} saveDatabaseNow={saveDatabaseNow} isViewOnly={activeUserRole === "kepsek" || getTabPermissionLevel("siswa") === "view"} />
        </Suspense>;
      case"kelas":
        return <Suspense fallback={<div className="p-8 text-center text-slate-500 animate-pulse">
          Memuat Data Kelas...
        </div>}>
          <MasterDataKelas classes={classes} teachers={teachers} updateSelectionForTab={updateSelectionForTab} openModal={openModal} checkDependencies={checkDependencies} handleDelete={handleDelete} renderTable={renderTable} isViewOnly={activeUserRole === "kepsek" || getTabPermissionLevel("kelas") === "view"} />
        </Suspense>;
      case"jurusan":
        return <Suspense fallback={<div className="p-8 text-center text-slate-500 animate-pulse">
          Memuat Data Jurusan...
        </div>}>
          <MasterDataJurusan majors={majors} classes={classes} updateSelectionForTab={updateSelectionForTab} openModal={openModal} checkDependencies={checkDependencies} handleDelete={handleDelete} renderTable={renderTable} isViewOnly={activeUserRole === "kepsek" || getTabPermissionLevel("jurusan") === "view"} />
        </Suspense>;
      case "dataguru":
      case "data_pegawai":
      case "guru":
      case "karyawan":
        return <Suspense fallback={<div className="p-8 text-center text-slate-500 animate-pulse">
          Memuat Data Pegawai...
        </div>}>
          <DataPegawai 
            initialTab={activeTab === "karyawan" ? "karyawan" : "guru"}
            activeTab={activeTab === "karyawan" ? "karyawan" : "guru"}
            setActiveTab={setActiveTab}
            teachers={teachers} 
            staffs={staffs} 
            classes={classes} 
            teacherTargetJpMap={teacherTargetJpMap} 
            teacherScheduleCountMap={teacherScheduleCountMap} 
            quickEditGuruCode={quickEditGuruCode} 
            quickGuruForm={quickGuruForm} 
            setQuickGuruForm={setQuickGuruForm} 
            setQuickEditGuruCode={setQuickEditGuruCode} 
            updateSelectionForTab={updateSelectionForTab} 
            openModal={openModal} 
            checkDependencies={checkDependencies} 
            handleDelete={handleDelete} 
            saveQuickEditGuru={saveQuickEditGuru} 
            startQuickEditGuru={startQuickEditGuru} 
            renderTable={renderTable} 
            setTeachers={setTeachers}
            setStaffs={setStaffs}
            saveDatabaseNow={saveDatabaseNow}
            isViewOnly={activeUserRole === "kepsek" || (getTabPermissionLevel("data_pegawai") !== "edit" && getTabPermissionLevel("guru") !== "edit")}
          />
        </Suspense>;
      case"mapel":
        return renderTable("Kelola Mata Pelajaran", ["Nama Mapel","Tingkat","Jurusan","Sifat Mapel","Ruangan Praktik","Durasi"], subjects, (item, idx, isSelected) => <tr key={item.name} className={`hover:bg-slate-50/50 transition-colors ${isSelected ?"bg-[var(--ui-accent)]/20/40" :""}`}>
          <td className="px-2.5 py-2.5 text-center">
            <input type="checkbox" checked={isSelected} onChange={() => updateSelectionForTab("mapel", current => current.includes(item.name) ? current.filter(x => x !== item.name) : [...current, item.name])} className="accent-[var(--ui-primary)] cursor-pointer" aria-label={`Pilih mapel ${item.name}`} />
          </td>
          <td className="px-2 py-2.5 text-center font-bold text-slate-400 text-xs">
            {idx + 1}
          </td>
          <td className="px-3.5 py-2.5 font-bold text-slate-800 text-xs">
            {item.name}
          </td>
          <td className="px-3.5 py-2.5 text-center font-black text-slate-700 text-xs">
            {item.grade}
          </td>
          <td className="px-3.5 py-2.5 font-medium text-slate-600 text-xs">
            {item.major}
          </td>
          <td className="px-3.5 py-2.5">
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[10.5px] font-bold uppercase tracking-wider shadow-2xs ${item.isBlock ?"bg-amber-50 text-amber-700 border border-amber-200/80" :"bg-indigo-50 text-indigo-700 border border-indigo-200/80"}`}>
              {item.isBlock ?"Praktik / Bengkel" :"Teori Reguler"}
            </span>
          </td>
          <td className="px-3.5 py-2.5 font-medium text-slate-600 text-xs">
            <div className="max-w-[260px]">
              <div className="text-xs font-bold text-slate-700 leading-snug">
                {getPracticeRoomLabel(item.practiceRoomIds)}
              </div>
              {item.isBlock && !parseCsvList(item.practiceRoomIds).length && <div className="text-[10px] font-semibold text-emerald-600 mt-1">
                Semua ruang praktik aktif
              </div>}
            </div>
          </td>
          <td className="px-3.5 py-2.5 text-center font-bold text-slate-700 text-xs">
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
              {item.defaultDuration} JP
            </span>
          </td>
          <td className="px-3 py-2.5 text-right">
            {!isTabReadOnly("mapel") && (
              <div className="flex justify-end items-center gap-1.5">
                <button 
                  type="button"
                  onClick={() => openModal("mapel","edit", item)} 
                  className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200/80 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors shadow-2xs cursor-pointer"
                  title="Edit Mapel"
                >
                  <Edit2 size={13} />
                </button>
                {(() => {
                  const deps = checkDependencies("mapel", item.name);
                  if (deps.length > 0) {
                    return (
                      <button 
                        type="button"
                        onClick={() => openModal('lock_info', 'view', { type: 'mapel', name: `Mata Pelajaran: ${item.name}`, deps })}
                        title="Klik untuk melihat detail koneksi data"
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200/80 text-amber-600 transition-colors shadow-2xs cursor-pointer"
                      >
                        <Lock size={13} />
                      </button>
                    );
                  }
                  return (
                    <button 
                      type="button"
                      onClick={() => handleDelete("mapel", item.name)} 
                      className="w-7 h-7 flex items-center justify-center rounded-lg border border-rose-200/80 bg-white hover:bg-rose-50 text-rose-500 hover:text-rose-600 transition-colors shadow-2xs cursor-pointer" 
                      title="Hapus"
                    >
                      <Trash2 size={13} />
                    </button>
                  );
                })()}
              </div>
            )}
          </td>
        </tr>, { 
          pageHeader: (
            <div className="space-y-4 mb-4">
              <PageHeader title="Mata Pelajaran" icon={BookOpen} description="Kelola daftar mata pelajaran beserta alokasi waktu dan jenis ruangannya." />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="ui-card p-3.5 sm:p-4 rounded-[var(--ui-radius-card)] bg-white border border-slate-200/80 shadow-xs flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center shrink-0">
                    <BookOpen size={20} strokeWidth={2.2} />
                  </div>
                  <div>
                    <div className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">TOTAL MAPEL</div>
                    <div className="text-xl font-black text-slate-800">{subjects.length}</div>
                  </div>
                </div>
                <div className="ui-card p-3.5 sm:p-4 rounded-[var(--ui-radius-card)] bg-white border border-slate-200/80 shadow-xs flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <BookOpen size={20} strokeWidth={2.2} />
                  </div>
                  <div>
                    <div className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">MAPEL TEORI</div>
                    <div className="text-xl font-black text-slate-800">{subjects.filter(s => !s.isBlock).length}</div>
                  </div>
                </div>
                <div className="ui-card p-3.5 sm:p-4 rounded-[var(--ui-radius-card)] bg-white border border-slate-200/80 shadow-xs flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <BookOpen size={20} strokeWidth={2.2} />
                  </div>
                  <div>
                    <div className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">MAPEL PRAKTIK</div>
                    <div className="text-xl font-black text-slate-800">{subjects.filter(s => s.isBlock).length}</div>
                  </div>
                </div>
                <div className="ui-card p-3.5 sm:p-4 rounded-[var(--ui-radius-card)] bg-white border border-slate-200/80 shadow-xs flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <BookOpen size={20} strokeWidth={2.2} />
                  </div>
                  <div>
                    <div className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">JURUSAN TERKAIT</div>
                    <div className="text-xl font-black text-slate-800">{new Set(subjects.map(s => s.major).filter(Boolean)).size}</div>
                  </div>
                </div>
              </div>
            </div>
          )
        });
      case"ruangan":
      case"fasilitas":
      case"denah":
        return <Suspense fallback={<div className="p-8 text-center text-slate-500 animate-pulse">
          Memuat Fasilitas & Ruangan...
        </div>}>
          <FasilitasRuangan rooms={rooms} updateSelectionForTab={updateSelectionForTab} openModal={openModal} checkDependencies={checkDependencies} handleDelete={handleDelete} renderTable={renderTable} tabProps={tabProps} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case "ketersediaan":
        return <TabKetersediaan {...tabProps} />;
      case "jadwal":
      case "generate":
        return <TabGenerate {...tabProps} />;
      case"pengaturan":
        return <TabPengaturan {...tabProps} />;
      case"advanced_rules":
        return <TabAdvancedRules {...tabProps} />;
      case"struktur":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Struktur...
        </div>}>
          <AdminStrukturOrganisasi appSettings={appSettings} setAppSettings={setAppSettings} onSave={saveDatabaseNow} showNotification={showNotification} teachers={teachers} />
        </Suspense>;
      case"absensi":
        return <TabAbsensi {...tabProps} />;
      case"kategori_kalender":
        return <TabKategoriKalender {...tabProps} />;
      case"kategori_silabus":
        return <TabKategoriSilabus {...tabProps} />;

      case "absensiguru":
        // Guru/karyawan/waka lihat kalender absensi pribadi; admin/kepsek lihat rekap semua guru
        if (currentUser?.role === "guru" || currentUser?.role === "karyawan" || String(currentUser?.role).startsWith("waka") || String(currentUser?.role).includes("kesiswaan") || String(currentUser?.subrole).includes("kesiswaan")) {
          return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}><MyAttendancePage setActiveTab={setActiveTab} /></Suspense>;
        }
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}><HikvisionTeacherReport /></Suspense>;
      case"pkl_dashboard":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <DashboardPKL activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_data_siswa":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <MonitoringDataSiswa students={students} teachers={teachers} readOnly={isTabReadOnly("pkl_data_siswa")} appSettings={appSettings} setAppSettings={setAppSettings} onSave={saveDatabaseNow} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_import":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <MonitoringImportData teachers={teachers} students={students} readOnly={isTabReadOnly("pkl_import")} sessionId={currentUser?.sessionId || ''} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"dataperusahaan":
      case"pkl_lokasi":
      case"pkl_data_perusahaan":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <MonitoringDataPerusahaan students={students} readOnly={isTabReadOnly("pkl_data_perusahaan")} majors={majors} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_penugasan":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <MonitoringPenugasan students={students} teachers={teachers} readOnly={isTabReadOnly("pkl_penugasan")} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_administrasi":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <KelolaAdministrasiPKL readOnly={isTabReadOnly("pkl_administrasi")} appSettings={appSettings} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_jurnal":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <MonitoringJurnal readOnly={isTabReadOnly("pkl_jurnal")} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_laporan":
        return <Suspense fallback={<div className="p-8 text-center">
          <span className="w-6 h-6 border-2 border-[var(--ui-primary)] border-t-transparent rounded-full animate-spin inline-block"></span>
        </div>}>
          <MonitoringLaporan readOnly={isTabReadOnly("pkl_laporan")} students={students} teachers={teachers} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_absensi_setting":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <MonitoringAbsensiSettings readOnly={isTabReadOnly("pkl_absensi_setting")} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"pkl_bimbingan":
        return <Suspense fallback={<div className="animate-spin h-8 w-8 border-4 border-[var(--ui-primary)] border-t-transparent rounded-[var(--ui-radius-small)] mx-auto mt-20" />}>
          <BimbinganPKLGuru activeTab={activeTab} setActiveTab={setActiveTab} currentUser={currentUser} />
        </Suspense>;
      case"hikvision":
        return <Suspense fallback={<div className="p-8 text-center text-slate-400">
          Memuat Mesin Absensi...
        </div>}>
          <HikvisionDashboard activeTab={activeTab} setActiveTab={setActiveTab} classes={classes} students={students} />
        </Suspense>;
      case"laporan_absensi":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat Laporan Absensi...</div>}>
          <LaporanAbsensi classes={classes} students={students} activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case"hikvision_devices":
        return <Suspense fallback={<div className="p-8 text-center text-slate-400">
          Memuat Pengaturan Alat...
        </div>}>
          <HikvisionDashboard initialSubTab="settings" activeTab={activeTab} setActiveTab={setActiveTab} classes={classes} students={students} />
        </Suspense>;
      case"hikvision_report_guru": {
        const div = String(currentUser?.division || "").toLowerCase().trim();
        const sub = String(currentUser?.subrole || "").toLowerCase().trim();
        const canViewGuru =
          ["admin", "superadmin", "kepsek", "tu", "tata_usaha", "kepala_tu", "staf_tu", "sekretaris_tu", "kurikulum", "waka_kurikulum", "sekretaris_kurikulum", "anggota_kurikulum"].includes(role) ||
          (role === "waka" && (div === "kurikulum" || !div)) ||
          sub.includes("kurikulum") || div === "kurikulum" ||
          sub.includes("tata_usaha") || sub === "tu" || sub.includes("_tu") || div === "tu" || div === "tata_usaha";
        if (!canViewGuru) {
          return <div className="bg-white border border-[#e5e5e5] rounded-xl p-8 text-center max-w-xl mx-auto">
            <Shield size={40} className="mx-auto text-slate-300 mb-3" />
            <h3 className="text-base font-bold text-[#4b4b4b]">Akses Dibatasi</h3>
            <p className="text-sm text-[#777777] mt-1">Hanya Admin, Kepala Sekolah, Kurikulum, dan Tata Usaha yang dapat melihat kehadiran guru.</p>
          </div>;
        }
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat laporan absensi guru...</div>}>
          <LaporanAbsensi classes={classes} students={students} initialTab="guru" activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      }
      case"hikvision_report_karyawan":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat laporan absensi karyawan...</div>}>
          <LaporanAbsensi classes={classes} students={students} initialTab="karyawan" activeTab={activeTab} setActiveTab={setActiveTab} />
        </Suspense>;
      case "keterangan_massal":
      case "hikvision_report_siswa":
      case "walas_report":
      case "laporan_rekap_walas":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat laporan kelas...</div>}>
          <HikvisionStudentReport classes={classes} students={students} activeTab={activeTab} />
        </Suspense>;
      case "kedisiplinan_absensi":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat data izin & sakit siswa...</div>}>
          <AbsensiSiswa classes={classes} students={students} />
        </Suspense>;
      case"hikvision_students":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat data pengguna mesin...
        </div>}>
          <HikvisionDashboard initialSubTab="users" activeTab={activeTab} setActiveTab={setActiveTab} classes={classes} students={students} />
        </Suspense>;


      case"kedisiplinan_piket":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat modul piket & pelanggaran...</div>}>
          <KedisiplinanHub 
            initialTab="piket"
            teachers={teachers} 
            students={students} 
            classes={classes} 
            currentUser={currentUser} 
            rolePermissions={rolePermissions}
            getTabPermissionLevel={getTabPermissionLevel}
            isSuperAdminRole={isSuperAdminRole}
            hasPiket={hasPiket}
          />
        </Suspense>;
      case"kedisiplinan_bpbk":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat modul bimbingan konseling...</div>}>
          <KedisiplinanHub 
            initialTab="bk"
            teachers={teachers} 
            students={students} 
            classes={classes} 
            currentUser={currentUser} 
            rolePermissions={rolePermissions}
            getTabPermissionLevel={getTabPermissionLevel}
            isSuperAdminRole={isSuperAdminRole}
            hasPiket={hasPiket}
          />
        </Suspense>;
      case "buku_konseling":
      case "kedisiplinan_hub":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat modul kedisiplinan...</div>}>
          <KedisiplinanHub 
            initialTab="ringkasan"
            teachers={teachers} 
            students={students} 
            classes={classes} 
            currentUser={currentUser} 
            rolePermissions={rolePermissions}
            getTabPermissionLevel={getTabPermissionLevel}
            isSuperAdminRole={isSuperAdminRole}
            hasPiket={hasPiket}
          />
        </Suspense>;
      case"jurnal_harian":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat jurnal harian...</div>}>
          <JurnalHarianGuru classes={classes} teachers={teachers} schedule={schedule} academicCalendar={academicCalendar} calendarCategories={calendarCategories} onBack={() => setActiveTab('dashboard')} />
        </Suspense>;
      case"rekap_jurnal_kelas":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat rekap jurnal kelas...</div>}>
          <RekapJurnalKelas classes={classes} teachers={teachers} schedule={schedule} academicCalendar={academicCalendar} calendarCategories={calendarCategories} onBack={() => setActiveTab('dashboard')} />
        </Suspense>;
      case"catatan_walikelas":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat catatan walas...</div>}>
          <CatatanWaliKelas 
            students={students} 
            classes={classes} 
            onBack={() => setActiveTab('dashboard')} 
            currentUser={currentUser}
            getTabPermissionLevel={getTabPermissionLevel}
            isSuperAdminRole={isSuperAdminRole}
          />
        </Suspense>;

      case"riwayat_prestasi":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat Riwayat Prestasi...</div>}>
          <RiwayatPrestasi students={students} classes={classes} getTabPermissionLevel={getTabPermissionLevel} />
        </Suspense>;

      // === NEW FEATURES ===
      case"profil_sekolah":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Profil...
        </div>}>
          <>
            <ProfilSekolah appSettings={appSettings} setAppSettings={setAppSettings} onSave={saveDatabaseNow} showNotification={showNotification} />
          </>
        </Suspense>;

      case"kartu_pelajar":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Kartu Pelajar...
        </div>}>
          <KartuPelajar students={students} />
        </Suspense>;
      case "esurat":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat E-Surat...
        </div>}>
          <ESurat appSettings={appSettings} setAppSettings={setAppSettings} onSave={saveDatabaseNow} />
        </Suspense>;
      case"kenaikan_kelas":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Kenaikan Kelas...
        </div>}>
          <KenaikanKelas appSettings={appSettings} />
        </Suspense>;
      case"siswa_keluar":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Pendataan Siswa Keluar...
        </div>}>
          <SiswaKeluar />
        </Suspense>;
      case"tatib_skor":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Tatib Skor Kredit...
        </div>}>
          <TatibSkorKredit 
            currentUser={currentUser}
            getTabPermissionLevel={getTabPermissionLevel}
            isSuperAdminRole={isSuperAdminRole}
          />
        </Suspense>;
      case"silabus":
      case"silabusguru":
      case"rpp_guru":
      case"modul_ajar":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Modul Ajar...
        </div>}>
          <ModulAjar {...context} />
        </Suspense>;
      case"beban":
        return <Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">
          Memuat Beban Mengajar...
        </div>}>
          <MasterDataBeban activeTab={activeTab} setActiveTab={setActiveTab} teachingLoads={teachingLoads} teachers={teachers} subjects={subjects} classes={classes} updateSelectionForTab={updateSelectionForTab} openModal={openModal} checkDependencies={checkDependencies} handleDelete={handleDelete} renderTable={renderTable} isSuperAdminRole={isSuperAdminRole} currentUser={currentUser} getTeacherName={getTeacherName} normalizeText={normalizeText} searchTerm={searchTerm} loadFilters={loadFilters} csvValueMatches={csvValueMatches} parseTeacherCodes={parseTeacherCodes} getActiveSortConfig={getActiveSortConfig} TABLE_SORT_OPTIONS={TABLE_SORT_OPTIONS} selectedRows={selectedRows} getTableSort={getTableSort} getLoadKey={getLoadKey} teacherAvailability={teacherAvailability} recommendedLoads={recommendedLoads} parsePositiveInt={parsePositiveInt} openImportGuide={openImportGuide} downloadMasterTemplate={downloadMasterTemplate} applyRecommendations={applyRecommendations} handleBulkDelete={handleBulkDelete} setSearchTerm={setSearchTerm} setLoadFilters={setLoadFilters} majors={majors} setTableSorts={setTableSorts} DEFAULT_TABLE_SORTS={DEFAULT_TABLE_SORTS} csvValuesIntersect={csvValuesIntersect} />
        </Suspense>;
      default:
        return <div className="flex flex-col items-center justify-center h-full text-slate-500 py-12">
          <AlertCircle size={48} className="text-slate-300 mb-4" />
          <h2 className="text-2xl font-bold mb-2">Halaman {activeTab}</h2>
          <p>Konten untuk halaman ini belum tersedia.</p>
        </div>;
    }
  };

  return (
    <Suspense fallback={
      <div className="flex-1 flex flex-col w-full min-w-0 gap-5 animate-pulse mt-1">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-slate-200 rounded-[var(--ui-radius-card)]" />
          <div className="flex-1 flex flex-col gap-2">
            <div className="h-5 w-48 bg-slate-200 rounded" />
            <div className="h-3 w-64 bg-slate-100 rounded" />
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-24 bg-slate-100 rounded-[var(--ui-radius-card)] border border-slate-200/50" />
          ))}
        </div>
        <div className="flex-1 min-h-[400px] w-full bg-slate-50/80 rounded-[var(--ui-radius-card)] border border-slate-200/50 p-4">
          <div className="h-10 w-full bg-slate-200/60 rounded-[var(--ui-radius-small)] mb-4" />
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="h-12 w-full bg-slate-100/80 rounded-[var(--ui-radius-small)] mb-2" />
          ))}
        </div>
      </div>
    }>
      {renderContent()}
    </Suspense>
  );
}

export { AdminContentRouter };
