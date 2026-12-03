import { printLetterhead, printPageStyle, waitForPrintImages } from '../../../utils/letterhead.js';
import { drawKopSurat } from '../../../utils/pdfHelpers.js';
import { useDataStore } from '../../../store/useDataStore.js';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import useAuthStore from '../../../store/monitoring/authStore';
import { useAuthToken } from '../../../hooks/useAuthToken.js';
import { FileText, UserX, FileSpreadsheet, Search, UserCheck, AlertTriangle, X, CheckCircle2, ChevronLeft, ChevronRight, PieChart, Users, Wand2, ArrowUpDown, Printer, Calendar, Edit2, ExternalLink, Clock, Eye, Trash2, RefreshCw, Zap, AlertCircle, Award, Trophy, Settings2, Sparkles, Info, Shield, ShieldAlert, Filter, LayoutGrid, Table, Activity, Check, Sunrise, Mail, PlusCircle, BookOpen, Briefcase, Bell, FileCheck, Minus } from 'lucide-react';
import { useAppStore } from '../../../store/useAppStore';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import { UISelect, Button, TablePagination, Modal } from '../../../components/ui.jsx';
import { getDatabaseSnapshot } from '../../../utils/dataSource.js';
import { compareTableValues, formatAttendanceTime, getHolidayInfoForDate } from '../../../utils/adminHelpers.js';
import AbsensiSiswa from '../../kedisiplinan/AbsensiSiswa.jsx';
import { isSuperAdminRole } from '../../../utils/constants.js';
import { fetchAttendancePresets, DEFAULT_STUDENT_ATTENDANCE_NOTES } from '../../../utils/attendancePresets.js';
import ManageAttendanceNotesModal from '../../../components/admin/attendance/ManageAttendanceNotesModal.jsx';
import { logWalasAttendanceCheck } from '../../../utils/auditLogger.js';
import SuperAdminAttendanceOverrideModal from '../../../components/admin/SuperAdminAttendanceOverrideModal.jsx';
import StudentAttendanceReconciliation from '../../../components/admin/hikvision/StudentAttendanceReconciliation.jsx';

const KeteranganMasalAbsensi = React.lazy(() => import('../../KeteranganMasalAbsensi.jsx'));
const SiswaTerajinPanel = React.lazy(() => import('../../../components/admin/hikvision/SiswaTerajinPanel.jsx'));

export default function HikvisionStudentReport({ classes = [], students = [], isNested = false, activeTab: routeTab = "" }) {
  const { authToken, user: tokenUser } = useAuthToken();
  const authStoreUser = useAuthStore(state => state.user);
  const user = tokenUser || authStoreUser;
  const isWalasReportRoute = routeTab === "walas_report" || routeTab === "laporan_rekap_walas";
  const [activeTab, setActiveTab] = useState(() => {
    if (isWalasReportRoute) return "matriks";
    if (routeTab === "keterangan_massal") return "keterangan";
    return "matriks";
  }); // "matriks" | "surat" | "keterangan"
  const [exportMode, setExportMode] = useState("summary");
  const [isSuperAdminModalOpen, setIsSuperAdminModalOpen] = useState(false);


  const [data, setData] = useState([]);
  const [loadedReport, setLoadedReport] = useState(null);
  const reportRequest = useRef(0);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };
  const [daysInMonth, setDaysInMonth] = useState(31);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const roleStr = String(user?.role || '').toLowerCase();
  const subroleStr = String(user?.subrole || '').toLowerCase();
  const divisionStr = String(user?.division || '').toLowerCase();

  const isSuperAdmin = React.useMemo(() => {
    return isSuperAdminRole(roleStr) || isSuperAdminRole(subroleStr) || ['admin', 'superadmin', 'super_admin'].includes(roleStr) || String(user?.username || '').toLowerCase() === 'admin' || Boolean(user?.isSuperAdmin) || Boolean(user?.isAdmin);
  }, [roleStr, subroleStr, user]);

  const [studentNotes, setStudentNotes] = useState(DEFAULT_STUDENT_ATTENDANCE_NOTES);
  const [isManageNotesOpen, setIsManageNotesOpen] = useState(false);

  useEffect(() => {
    fetchAttendancePresets(authToken).then(({ studentAttendanceNotes }) => {
      if (Array.isArray(studentAttendanceNotes) && studentAttendanceNotes.length > 0) {
        setStudentNotes(studentAttendanceNotes);
      }
    }).catch(() => { });
  }, [authToken]);

  const getNoteChipClass = (color) => {
    switch (color) {
      case 'amber':
        return 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 hover:border-amber-400';
      case 'purple':
        return 'bg-purple-50 text-purple-800 border-purple-300 hover:bg-purple-100 hover:border-purple-400';
      case 'teal':
        return 'bg-teal-50 text-teal-800 border-teal-300 hover:bg-teal-100 hover:border-teal-400';
      case 'indigo':
        return 'bg-indigo-50 text-indigo-800 border-indigo-300 hover:bg-indigo-100 hover:border-indigo-400';
      case 'rose':
        return 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100 hover:border-rose-400';
      case 'emerald':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 hover:border-emerald-400';
      case 'slate':
        return 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200 hover:border-slate-400';
      case 'sky':
      default:
        return 'bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100 hover:border-sky-400';
    }
  };

  const isKesiswaanOrAdmin =
    ['admin', 'superadmin', 'super_admin', 'tu', 'tata_usaha', 'kepala_tu', 'staf_tu', 'sekretaris_tu', 'kepsek'].includes(roleStr) ||
    roleStr === 'kesiswaan' || roleStr === 'waka_kesiswaan' ||
    roleStr.includes('bk') || roleStr.includes('bpbk') ||
    subroleStr.includes('kesiswaan') || subroleStr.includes('bk') || subroleStr.includes('bpbk') || subroleStr.includes('osis') ||
    subroleStr === 'tu' || subroleStr.includes('tata_usaha') || subroleStr.includes('_tu') ||
    (roleStr === 'waka' && (divisionStr.includes('kesiswaan') || divisionStr.includes('bk'))) ||
    divisionStr.includes('kesiswaan') || divisionStr.includes('bk') || divisionStr.includes('bpbk') || divisionStr.includes('osis') ||
    divisionStr === 'tu' || divisionStr === 'tata_usaha' ||
    Boolean(user?.isBK || user?.isBPBK || user?.isKesiswaan);

  const canManageBulkRemarks = isKesiswaanOrAdmin;

  const defaultClassName =
    (routeTab === "walas_report" && user?.walasClass)
      ? user.walasClass
      : (user?.isWalas && user.walasClass)
        ? user.walasClass
        : "all";

  const [filter, setFilter] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    class_name: defaultClassName
  });

  // Calculate lists for today if selected month/year is current month/year
  const today = React.useMemo(() => new Date(), []);
  const todayNum = today.getDate();
  const isCurrentMonthYear = Boolean(filter.month === (today.getMonth() + 1) && filter.year === today.getFullYear());

  const academicCalendarRaw = useAppStore(state => state.academicCalendar);
  const calendarCategoriesRaw = useAppStore(state => state.calendarCategories);
  const academicCalendar = academicCalendarRaw || [];
  const calendarCategories = calendarCategoriesRaw || [];

  const [dailyDetailModal, setDailyDetailModal] = useState(null); // 'present' | 'late' | 'absent' | null
  const [dailySearchQuery, setDailySearchQuery] = useState('');

  React.useEffect(() => {
    if (routeTab === "walas_report" && user?.walasClass) {
      setFilter(f => ({ ...f, class_name: user.walasClass }));
    } else if (!filter.class_name || filter.class_name === "none") {
      setFilter(f => ({ ...f, class_name: user?.walasClass || "all" }));
    }
  }, [routeTab, user?.walasClass, filter.class_name]);

  // ─── Validasi Harian Absensi oleh Wali Kelas ───
  const isWalasUser = Boolean(user?.isWalas || user?.walasClass || roleStr === 'walas' || roleStr === 'walikelas' || subroleStr === 'walikelas');
  const isWalasReport = routeTab === "walas_report" || routeTab === "laporan_rekap_walas" || (isWalasUser && !isKesiswaanOrAdmin && routeTab !== "keterangan_massal");
  const activeWalasClass = user?.walasClass || (filter.class_name !== 'all' && filter.class_name !== 'none' ? filter.class_name : '');
  const todayIsoKey = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const walasValidationKey = `walas_attendance_validated_${user?.id || user?.username || 'user'}_${activeWalasClass}_${todayIsoKey}`;

  // Sinkronisasi tab saat navigasi menu sidebar dipanggil
  React.useEffect(() => {
    if (isWalasReport) {
      setActiveTab("matriks");
    } else if (routeTab === "keterangan_massal") {
      setActiveTab("keterangan");
    }
  }, [routeTab, isWalasReport]);

  // Fallback pengamanan hak akses tab keterangan massal
  React.useEffect(() => {
    if (activeTab === "keterangan" && !canManageBulkRemarks) {
      setActiveTab("matriks");
    }
  }, [activeTab, canManageBulkRemarks]);

  const [viewMode, setViewMode] = useState("monthly"); //"monthly" |"weekly"
  const [selectedWeek, setSelectedWeek] = useState(1); // 1 to 5
  const [showAllLegend, setShowAllLegend] = useState(false);
  const [showMobileFilterOptions, setShowMobileFilterOptions] = useState(false);

  const [isAttendanceValidated, setIsAttendanceValidated] = useState(() => {
    try {
      return localStorage.getItem(walasValidationKey) === 'true';
    } catch {
      return false;
    }
  });

  const [attendanceValidatedTime, setAttendanceValidatedTime] = useState(() => {
    try {
      return localStorage.getItem(`${walasValidationKey}_time`) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(walasValidationKey) === 'true';
      setIsAttendanceValidated(saved);
      if (saved) {
        setAttendanceValidatedTime(localStorage.getItem(`${walasValidationKey}_time`) || '');
      }
    } catch {
      setIsAttendanceValidated(false);
    }
  }, [walasValidationKey]);

  const handleConfirmWalasAttendance = () => {
    const targetClass = activeWalasClass || filter.class_name || 'Kelas';
    if (!targetClass || targetClass === 'all' || targetClass === 'none') {
      showToast('Silakan pilih kelas Anda terlebih dahulu untuk validasi absensi', 'error');
      return;
    }

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';
    const dateFormatted = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    // Calculate quick stats summary for detail
    let statsDetail = '';
    if (data && data.length > 0) {
      const todayDay = now.getDate();
      let h = 0, t = 0, i = 0, s = 0, a = 0;
      data.forEach(st => {
        const dStat = st.dates?.[todayDay]?.status;
        if (dStat === 'H') h++;
        else if (dStat === 'T') t++;
        else if (dStat === 'I') i++;
        else if (dStat === 'S') s++;
        else if (dStat === 'A') a++;
      });
      statsDetail = `Total ${data.length} siswa: ${h} Hadir, ${t} Telat, ${i} Izin, ${s} Sakit, ${a} Alpa`;
    }

    try {
      localStorage.setItem(walasValidationKey, 'true');
      localStorage.setItem(`${walasValidationKey}_time`, timeFormatted);
    } catch (err) {
      console.warn('Error writing validation to localStorage:', err);
    }

    setIsAttendanceValidated(true);
    setAttendanceValidatedTime(timeFormatted);

    // Record into in-app telemetry audit log
    logWalasAttendanceCheck(targetClass, dateFormatted, statsDetail);

    showToast(`Validasi absensi kelas ${targetClass} berhasil dicatat ke sistem dan log aktivitas.`, 'success');
  };

  const daysToRender = React.useMemo(() => {
    let list = [];
    if (viewMode === "monthly") {
      list = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    } else {
      const startDay = (selectedWeek - 1) * 7 + 1;
      const endDay = Math.min(selectedWeek * 7, daysInMonth);
      for (let d = startDay; d <= endDay; d++) {
        list.push(d);
      }
    }

    if (isCurrentMonthYear && viewMode === "monthly") {
      const currentDay = today.getDate();
      const pastDays = [];
      for (let i = currentDay; i >= 1; i--) pastDays.push(i);
      const futureDays = [];
      for (let i = daysInMonth; i > currentDay; i--) futureDays.push(i);
      return [...pastDays, ...futureDays];
    }

    return list.reverse();
  }, [viewMode, selectedWeek, daysInMonth, isCurrentMonthYear, today]);

  const [mobileViewMode, setMobileViewMode] = useState('card');
  const [todayCardFilter, setTodayCardFilter] = useState('all'); // 'all' | 'hadir' | 'terlambat' | 'tidak_masuk'
  const [selectedStudentDetail, setSelectedStudentDetail] = useState(null);
  const [detailModalTab, setDetailModalTab] = useState('calendar'); // 'calendar' | 'list' | 'sp_violations'
  const [selectedDayInModal, setSelectedDayInModal] = useState(null);
  const [historyFilterType, setHistoryFilterType] = useState('all'); // 'all' | 'hadir' | 'terlambat' | 'absen' | 'libur'

  // Data Surat Peringatan (SP) dan Riwayat Pelanggaran Siswa untuk Wali Kelas
  const [bkLetters, setBkLetters] = useState([]);
  const [studentViolations, setStudentViolations] = useState([]);
  const [loadingViolations, setLoadingViolations] = useState(false);

  const fetchBkLetters = useCallback(async () => {
    if (!authToken) return;
    try {
      const res = await fetch("/api/kedisiplinan/bk/letters", {
        headers: { "Authorization": `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.ok) setBkLetters(data.data || []);
    } catch (e) {
      console.warn("Gagal memuat surat BK:", e);
    }
  }, [authToken]);

  useEffect(() => {
    fetchBkLetters();
  }, [fetchBkLetters]);

  const fetchStudentViolations = useCallback(async (nis) => {
    if (!authToken || !nis) return;
    setLoadingViolations(true);
    try {
      const res = await fetch(`/api/kedisiplinan/riwayat?siswa_nis=${encodeURIComponent(nis)}`, {
        headers: { "Authorization": `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.ok) {
        setStudentViolations(data.data || []);
      } else {
        setStudentViolations([]);
      }
    } catch {
      setStudentViolations([]);
    } finally {
      setLoadingViolations(false);
    }
  }, [authToken]);

  const getStudentSpInfo = useCallback((studentNis) => {
    if (!studentNis || !Array.isArray(bkLetters) || bkLetters.length === 0) return null;
    const sNis = String(studentNis).trim();
    const letters = bkLetters.filter(l => {
      const lNis = String(l.student_nis || '').trim();
      const match = lNis === sNis || (lNis.length === 8 && sNis.length === 9 && sNis.endsWith(lNis)) || (sNis.length === 8 && lNis.length === 9 && lNis.endsWith(sNis));
      return match && (String(l.letter_type || '').toUpperCase().includes('SP') || String(l.letter_type || '').toUpperCase().includes('PERINGATAN'));
    });
    if (letters.length === 0) return null;
    return letters[0];
  }, [bkLetters]);

  const selectedStudentSpLetters = React.useMemo(() => {
    if (!selectedStudentDetail?.nis || !Array.isArray(bkLetters)) return [];
    const sNis = String(selectedStudentDetail.nis).trim();
    return bkLetters.filter(l => {
      const lNis = String(l.student_nis || '').trim();
      const match = lNis === sNis || (lNis.length === 8 && sNis.length === 9 && sNis.endsWith(lNis)) || (sNis.length === 8 && lNis.length === 9 && lNis.endsWith(sNis));
      return match && (String(l.letter_type || '').toUpperCase().includes('SP') || String(l.letter_type || '').toUpperCase().includes('PERINGATAN'));
    });
  }, [selectedStudentDetail, bkLetters]);

  const openStudentDetail = useCallback((student) => {
    setSelectedStudentDetail(student);
    setSelectedDayInModal(isCurrentMonthYear ? todayNum : Math.min(new Date().getDate(), daysInMonth));
    setDetailModalTab('calendar');
    setHistoryFilterType('all');
    if (student?.nis) {
      fetchStudentViolations(student.nis);
    }
  }, [isCurrentMonthYear, todayNum, daysInMonth, fetchStudentViolations]);

  const [selectedCell, setSelectedCell] = useState(null); // { nis, name, day }
  const [permissionForm, setPermissionForm] = useState({ status: "Sakit", keterangan: "", fileData: null, fileName: null, fileSizeKB: null });
  const [isSubmittingCell, setIsSubmittingCell] = useState(false);
  const [showPermissionPreviewModal, setShowPermissionPreviewModal] = useState(false);

  const handleCellClick = (d, dayNum) => {
    if (user?.role === "siswa") return; // Siswa cannot edit their own or others' data

    const dayData = d.days[dayNum];
    let pd = dayData?.pending_permission || dayData;

    // Strict Role Integrity: Hanya Kesiswaan/BK/TU/Admin atau Walikelas untuk kelas binaannya
    const isWalas = Boolean(user?.isWalas || user?.walasClass || subroleStr === 'walikelas');
    const userWalasClass = String(user?.walasClass || '').trim().toLowerCase();
    const canEditGlobal = isKesiswaanOrAdmin && roleStr !== 'kepsek';
    const canEditThisStudent = canEditGlobal || (isWalas && userWalasClass && String(d.class_name || '').trim().toLowerCase() === userWalasClass);

    if (!canEditThisStudent) {
      if (pd && (pd.gdrive_url || pd.fileData)) {
        setShowPermissionPreviewModal(true);
        return;
      }
      showToast(isWalas ? "Anda hanya berwenang menginput data kehadiran untuk kelas binaan Anda." : "Akses ditolak: Anda tidak memiliki wewenang untuk menginput presensi siswa.", "error");
      return;
    }

    let initialStatus = "Sakit";
    let initialKet = "";
    let initialUrl = null;
    let initialId = null;

    if (pd && (["Sakit", "Izin", "Alpa", "Terlambat", "PraPKL", "Hadir"].includes(pd.status) || String(pd.status || '').startsWith("PKL"))) {
      initialStatus = pd.status;
      initialKet = pd.keterangan || pd.note || "";
      initialUrl = pd.gdrive_url || null;
      initialId = pd.id || null;
    } else if (pd && (pd.in || pd.out)) {
      initialStatus = pd.isLate ? "Terlambat" : "Hadir";
      initialKet = pd.keterangan || pd.note || "";
      initialUrl = pd.gdrive_url || null;
      initialId = pd.id || null;
    }

    setPermissionForm({
      id: initialId,
      action: initialId ? 'update' : 'create',
      status: initialStatus,
      keterangan: initialKet,
      gdriveUrl: initialUrl,
      fileData: null,
      fileName: null,
      fileSizeKB: null,
      replaceImage: !initialUrl
    });

    const inTimeVal = formatAttendanceTime(dayData?.in);
    const outTimeVal = formatAttendanceTime(dayData?.out);
    setSelectedCell({
      nis: d.nis,
      name: d.name,
      day: dayNum,
      inTime: inTimeVal,
      outTime: outTimeVal,
      isMissingIn: !inTimeVal && Boolean(outTimeVal)
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;
        const MAX_WIDTH = 600;
        const MAX_HEIGHT = 600;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.5);
        const stringLength = dataUrl.length - 'data:image/jpeg;base64,'.length;
        const sizeInBytes = 4 * Math.ceil(stringLength / 3) * 0.5624896334383812;
        const sizeInKB = Math.round(sizeInBytes / 1024);

        setPermissionForm(prev => ({
          ...prev,
          fileData: dataUrl,
          fileName: file.name,
          fileSizeKB: sizeInKB
        }));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleCellSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCell) return;
    setIsSubmittingCell(true);
    try {
      const dateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(selectedCell.day).padStart(2, '0')}`;
      const res = await fetch("/api/kedisiplinan/absensi", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${authToken}`, "Content-Type": "application/json"
        },
        body: JSON.stringify({
          id: permissionForm.id,
          action: permissionForm.action,
          siswa_nis: selectedCell.nis,
          tanggal: dateStr,
          status: permissionForm.status,
          keterangan: permissionForm.keterangan,
          fileData: permissionForm.fileData,
          fileName: permissionForm.fileName,
          gdrive_url: permissionForm.gdriveUrl
        })
      });
      const json = await res.json();
      if (json.ok) {
        showToast("Pengajuan ketidakhadiran berhasil disimpan.");
        setSelectedCell(null);
        setPermissionForm({ status: "Sakit", keterangan: "", fileData: null, fileName: null, fileSizeKB: null });
        fetchData(true);
      } else {
        showToast(json.error || "Gagal menyimpan pengajuan.", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Terjadi kesalahan jaringan.", "error");
    }
    setIsSubmittingCell(false);
  };

  const getCellStyle = (dayData, studentClass = "", dateStr = "") => {
    const rawNote = String(dayData.note || dayData.keterangan || '').trim();
    const isInternalNote = rawNote.toLowerCase().includes("mesin") ||
      rawNote.startsWith("Dari mesin") ||
      rawNote.startsWith("Alpa Otomatis") ||
      rawNote.startsWith("Hadir (Hari Libur") ||
      rawNote === "-";
    const isCorrection = /koreksi|override|super\s*admin/i.test(rawNote);
    const cleanNote = (!isInternalNote && (isSuperAdmin || !isCorrection)) ? rawNote : '';
    const noteLower = cleanNote.toLowerCase();

    const holidayInfo = dateStr ? getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, studentClass) : null;

    const isMesinError = noteLower.includes('mesin error') ||
      noteLower.includes('tidak terbaca') ||
      noteLower.includes('mesin rusak') ||
      noteLower.includes('alat error') ||
      noteLower.includes('mesin offline') ||
      noteLower.includes('mati listrik');

    const isLupaAbsen = noteLower.includes('lupa absen') ||
      noteLower.includes('lupa tap') ||
      noteLower.includes('lupa bawa') ||
      noteLower.includes('ketinggalan kartu') ||
      (noteLower.includes('lupa') && !isMesinError);

    const isDispensasi = noteLower.includes('dispensasi') ||
      noteLower.includes('tugas sekolah') ||
      noteLower.includes('dinas luar') ||
      noteLower.includes('lomba');

    const status = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : ""));
    const inTime = formatAttendanceTime(dayData.in);
    const outTime = formatAttendanceTime(dayData.out);
    const hasRealTaps = Boolean(inTime && inTime !== "Libur") || Boolean(outTime && outTime !== "Libur");

    // Status Libur / Bebas Absensi (Kalender Akademik / Rotasi)
    // HANYA jika statusnya Libur ATAU (ada jadwal holidayInfo untuk kelas ini DAN siswa tidak memiliki tap scan masuk/pulang)
    const isExplicitHoliday = status === "Libur" || dayData.isHoliday || dayData.in === "Libur";
    const isScheduledHoliday = Boolean(holidayInfo) && !hasRealTaps;

    if (isExplicitHoliday || isScheduledHoliday) {
      const explicitReason = (cleanNote && !cleanNote.toLowerCase().startsWith("hadir") && !cleanNote.toLowerCase().startsWith("mesin")) ? cleanNote : (holidayInfo?.reason || (dayData.title ? `Diliburkan karena ${dayData.title}` : "Libur Kalender Akademik"));
      return {
        className: "bg-[#F3E8FF] text-[#6B21A8] font-bold border border-[#6B21A8]/20",
        style: { color: "#6B21A8" },
        isHoliday: true,
        hasCustomNote: Boolean(cleanNote || holidayInfo),
        noteText: explicitReason
      };
    }

    if (status === "Mutasi" || dayData.isMutasi) {
      return {
        className: "bg-[#F1F5F9] text-[#475569] font-bold border border-[#475569]/20",
        style: { color: "#475569" },
        noteText: cleanNote
      };
    }

    // Catatan Khusus: Mesin Error / Tidak Terbaca (Magenta)
    if (isMesinError) {
      return {
        className: "bg-[#FAE8FF] text-[#86198F] font-black border border-[#86198F]/30",
        style: { color: "#86198F" },
        isMesinError: true,
        noteText: cleanNote
      };
    }

    // Catatan Khusus: Lupa Absen / Lupa Tap (Merah muda)
    if (isLupaAbsen) {
      return {
        className: "bg-[#FCE7F3] text-[#9D174D] font-black border border-[#9D174D]/30",
        style: { color: "#9D174D" },
        isLupaAbsen: true,
        noteText: cleanNote
      };
    }

    // Catatan Khusus: Dispensasi (Indigo)
    if (isDispensasi) {
      return {
        className: "bg-[#E0E7FF] text-[#3730A3] font-black border border-[#3730A3]/25",
        style: { color: "#3730A3" },
        isDispensasi: true,
        noteText: cleanNote
      };
    }

    if (status === "PKL" || String(status || '').startsWith("PKL") || dayData.isPkl) {
      return {
        className: "bg-[#DFF4FF] text-[#075985] font-black border border-[#075985]/20",
        style: { color: "#075985" },
        hasCustomNote: Boolean(cleanNote),
        noteText: cleanNote
      };
    }
    if (status === "PraPKL" || status === "Pra-PKL" || status === "Pra PKL") {
      return {
        className: "bg-[#F4E8D0] text-[#5C4423] font-black border border-[#5C4423]/20",
        style: { color: "#5C4423" },
        hasCustomNote: Boolean(cleanNote),
        noteText: cleanNote
      };
    }
    if (status === "Alpa") {
      return {
        className: "bg-[#FEE2E2] text-[#991B1B] font-bold border border-[#991B1B]/20",
        style: { color: "#991B1B", backgroundColor: "#FEE2E2" },
        hasCustomNote: Boolean(cleanNote),
        noteText: cleanNote
      };
    }
    if (status === "Sakit") {
      return {
        className: "bg-[#FEF9C3] text-[#854D0E] font-bold border border-[#854D0E]/20",
        style: { color: "#854D0E" },
        hasCustomNote: Boolean(cleanNote),
        noteText: cleanNote
      };
    }
    if (status === "Izin") {
      return {
        className: "bg-[#DBEAFE] text-[#1E40AF] font-bold border border-[#1E40AF]/20",
        style: { color: "#1E40AF" },
        hasCustomNote: Boolean(cleanNote),
        noteText: cleanNote
      };
    }
    if (status === "Terlambat" || dayData.isLate) {
      return {
        className: "bg-[#FFEDD5] text-[#9A3412] font-bold border border-[#9A3412]/20",
        style: { color: "#9A3412" },
        hasCustomNote: Boolean(cleanNote),
        noteText: cleanNote
      };
    }
    if (!inTime && Boolean(outTime)) {
      return {
        className: "bg-[#EADACB] text-[#633B24] font-bold border border-[#633B24]/20",
        style: { color: "#633B24" },
        hasCustomNote: Boolean(cleanNote),
        noteText: cleanNote
      };
    }
    if (cleanNote) {
      return {
        className: "bg-[#CCFBF1] text-[#115E59] font-bold border border-[#115E59]/20",
        style: { color: "#115E59" },
        hasCustomNote: true,
        noteText: cleanNote
      };
    }
    return {
      className: "bg-[#DCFCE7] text-[#166534] font-bold border border-[#166534]/20",
      style: { color: "#166534" },
      hasCustomNote: false,
      noteText: ""
    };
  };

  const fetchData = useCallback(async (isManualRefresh = false) => {
    const request = ++reportRequest.current;
    setLoadedReport(null);
    setLoading(true);
    try {
      const targetClass = (!filter.class_name || filter.class_name === 'none') ? (user?.walasClass || 'all') : filter.class_name;
      const res = await fetch("/api/hikvision/report/matrix", {
        method: 'POST',
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type": "application/json",
          ...(isManualRefresh ? { "Cache-Control": "no-cache" } : {})
        },
        body: JSON.stringify({ ...filter, class_name: targetClass, type: 'siswa', force: Boolean(isManualRefresh) })
      });
      const json = await res.json();
      if (request !== reportRequest.current) return;
      if (res.ok && json.ok) {
        setData(json.data || []);
        setDaysInMonth(json.daysInMonth || 31);
        setLoadedReport({ filter, time: Date.now() });
        if (isManualRefresh) {
          showToast("Data matriks kehadiran siswa berhasil diperbarui!", "success");
        }
      } else {
        showToast(json.error || "Gagal memuat laporan matrix", "error");
      }
    } catch (err) {
      if (request !== reportRequest.current) return;
      console.error(err);
      showToast("Terjadi kesalahan jaringan.", "error");
    }
    setLoading(false);
  }, [authToken, filter, user?.walasClass]);

  useEffect(() => {
    if (user?.isWalas && !user.walasClass) {
      // Walas with no class mapped
      return;
    }
    fetchData();
  }, [fetchData, user?.isWalas, user?.walasClass]);

  const [sortBy, setSortBy] = useState("class_nis");
  const [sortDir, setSortDir] = useState("asc");
  const [studentStatusFilter, setStudentStatusFilter] = useState("active"); // 'active' | 'all' | 'mutasi'
  const [targetDeleteStudent, setTargetDeleteStudent] = useState(null);
  const [isDeletingStudent, setIsDeletingStudent] = useState(false);

  const executeDeleteStudent = async () => {
    if (!targetDeleteStudent) return;
    setIsDeletingStudent(true);
    try {
      const res = await fetch(`/api/hikvision/students/${targetDeleteStudent.nis}?delete_master=true`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.ok) {
        showToast(`Siswa "${targetDeleteStudent.name}" berhasil dihapus dari laporan dan mesin absensi.`);
        setTargetDeleteStudent(null);
        fetchData(true);
      } else {
        showToast(data.error || 'Gagal menghapus siswa', 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Gagal menghapus siswa', 'error');
    } finally {
      setIsDeletingStudent(false);
    }
  };

  const filteredData = React.useMemo(() => {
    const list = data.filter(d => {
      if (studentStatusFilter === "active" && d.is_mutasi) return false;
      if (studentStatusFilter === "mutasi" && !d.is_mutasi) return false;
      if (search && !d.name?.toLowerCase().includes(search.toLowerCase()) && !d.nis?.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === "class_nis") {
        const classComp = compareTableValues(a.class_name, b.class_name, sortDir);
        if (classComp !== 0) return classComp;
        return compareTableValues(a.nis, b.nis, sortDir);
      }
      let av, bv;
      if (sortBy === "nis") {
        av = a.nis;
        bv = b.nis;
      } else if (sortBy === "name") {
        av = a.name;
        bv = b.name;
      } else if (sortBy === "class_name") {
        av = a.class_name;
        bv = b.class_name;
      } else if (sortBy === "hadir") {
        av = a.total_hadir || 0;
        bv = b.total_hadir || 0;
      } else if (sortBy === "alpa") {
        av = a.total_alpa || 0;
        bv = b.total_alpa || 0;
      } else {
        av = a.nis;
        bv = b.nis;
      }
      return compareTableValues(av, bv, sortDir);
    });
  }, [data, search, sortBy, sortDir, studentStatusFilter]);

  const isExportingRef = useRef(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async (isDetailed = false) => {
    if (isExportingRef.current) return;
    isExportingRef.current = true;
    setIsExporting(true);

    try {
      if (!filteredData || filteredData.length === 0) return showToast("Tidak ada data untuk diekspor", "warning");

      const ExcelJS = (await import('exceljs')).default;
      const { saveAs } = await import('file-saver');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Laporan Absensi Siswa');

      let exportDays = [];
      if (viewMode === "monthly") {
        for (let i = 1; i <= daysInMonth; i++) exportDays.push(i);
      } else {
        const startDay = (selectedWeek - 1) * 7 + 1;
        const endDay = Math.min(selectedWeek * 7, daysInMonth);
        for (let i = startDay; i <= endDay; i++) exportDays.push(i);
      }

      // Define columns
      const columns = [
        { header: 'NIS', key: 'nis', width: 15 },
        { header: 'Nama Siswa', key: 'name', width: 35 },
        { header: 'Kelas', key: 'class_name', width: 12 },
        { header: 'H', key: 'h', width: 5 },
        { header: 'T', key: 't', width: 5 },
        { header: 'I', key: 'i', width: 5 },
        { header: 'S', key: 's', width: 5 },
        { header: 'A', key: 'a', width: 5 }
      ];
      exportDays.forEach(i => {
        columns.push({ header: i.toString(), key: `d${i}`, width: isDetailed ? 10 : 5 });
      });
      sheet.columns = columns;

      // Style Header Row
      sheet.getRow(1).eachCell((cell) => {
        cell.font = { bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF1F5F9' }
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
        };
      });

      filteredData.forEach(item => {
        const rowData = {
          nis: item.nis,
          name: item.name,
          class_name: item.class_name || "-",
          h: item.total_hadir,
          t: item.total_terlambat,
          i: item.total_izin,
          s: item.total_sakit,
          a: item.total_alpa
        };

        const row = sheet.addRow(rowData);
        row.getCell('nis').alignment = { vertical: 'middle', wrapText: true };
        row.getCell('name').alignment = { vertical: 'middle', wrapText: true };
        row.getCell('class_name').alignment = { vertical: 'middle', wrapText: true };
        row.getCell('h').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('t').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('i').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('s').alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell('a').alignment = { horizontal: 'center', vertical: 'middle' };

        exportDays.forEach(i => {
          const dayData = item.days[i];
          const cell = row.getCell(`d${i}`);

          cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
          };

          const dateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
          const holidayInfo = getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, item.class_name);
          const effectiveDayData = dayData || (holidayInfo ? { isHoliday: true, status: "Libur", note: holidayInfo.reason } : null);

          if (effectiveDayData) {
            const status = effectiveDayData.status || (effectiveDayData.isLate ? "Terlambat" : (effectiveDayData.in || effectiveDayData.out ? "Hadir" : (holidayInfo ? "Libur" : "Alpa")));
            let content = "-";
            let fgColor = "FFFFFFFF";
            let fontColor = "FF334155";
            const hasRealTaps = Boolean(
              (dayData?.in && !["Libur", "Alpa", "Izin", "Sakit", "Mutasi"].includes(dayData.in)) ||
              (dayData?.out && !["Libur", "Alpa", "Izin", "Sakit", "Mutasi"].includes(dayData.out)) ||
              (Array.isArray(dayData?.taps) && dayData.taps.length > 0)
            );

            if ((status === "Libur" || effectiveDayData.isHoliday || Boolean(holidayInfo)) && !hasRealTaps) {
              const note = effectiveDayData.note || holidayInfo?.reason || 'Libur Kalender Akademik';
              content = isDetailed ? `LIBUR\n(${note})` : `LIBUR (${note})`;
              fgColor = "FFFFE4E6"; fontColor = "FF9F1239";
            } else if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)" || effectiveDayData.in === "Alpa") {
              content = "A";
              fgColor = "FF4C0519"; fontColor = "FFFFE4E6";
            } else if (status === "Sakit") {
              content = "S";
              fgColor = "FFFEF3C7"; fontColor = "FF92400E";
            } else if (status === "Izin") {
              content = "I";
              fgColor = "FFDBEAFE"; fontColor = "FF1E3A8A";
            } else if (status === "PKL" || String(status || '').startsWith("PKL") || effectiveDayData.isPkl) {
              content = "PKL";
              fgColor = "FFE0F2FE"; fontColor = "FF0369A1";
            } else if (status === "PraPKL" || status === "Pra-PKL") {
              content = "PRA";
              fgColor = "FFCCFBF1"; fontColor = "FF115E59";
            } else if (status === "Terlambat" || dayData.isLate) {
              if (isDetailed && (dayData.in || dayData.out)) {
                const tIn = formatAttendanceTime(dayData.in) || '--:--';
                const tOut = formatAttendanceTime(dayData.out) || '--:--';
                content = `${tIn}\n${tOut}`;
              } else {
                content = "T";
              }
              fgColor = "FFFEE2E2"; fontColor = "FF991B1B";
            } else if (dayData.in || dayData.out || status === "Hadir") {
              const inTimeVal = formatAttendanceTime(dayData.in);
              const outTimeVal = formatAttendanceTime(dayData.out);
              const isMissingIn = !inTimeVal && Boolean(outTimeVal);
              if (isDetailed && (dayData.in || dayData.out)) {
                const tIn = inTimeVal || '--:--';
                const tOut = outTimeVal || '--:--';
                content = `${tIn}\n${tOut}`;
              } else {
                content = isMissingIn ? "TM" : "H";
              }
              if (isMissingIn) {
                fgColor = "FFFEF3C7"; fontColor = "FFB45309";
              } else {
                fgColor = "FFDCFCE7"; fontColor = "FF166534";
              }
            }

            cell.value = content;
            cell.font = { color: { argb: fontColor }, bold: true, size: isDetailed ? 8 : 10 };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgColor } };
          } else {
            cell.value = "";
          }
        });
      });

      // Summary Rows for Excel
      sheet.addRow([]);
      sheet.addRow(['TOTAL HADIR (HDR)', '', '', filteredData.reduce((a, s) => a + (s.total_hadir || 0), 0), String(filteredData.reduce((a, s) => a + (s.total_terlambat || 0), 0)), ...exportDays.map(day => dailyTotals.hadir[day] || 0)]).font = { bold: true };
      sheet.addRow(['TOTAL TERLAMBAT (TLT)', '', '', '-', '-', ...exportDays.map(day => dailyTotals.terlambat[day] || 0)]).font = { bold: true };
      sheet.addRow(['TOTAL IZIN (IZN)', '', '', '-', '-', ...exportDays.map(day => dailyTotals.izin[day] || 0)]).font = { bold: true };
      sheet.addRow(['TOTAL SAKIT (SKT)', '', '', '-', '-', ...exportDays.map(day => dailyTotals.sakit[day] || 0)]).font = { bold: true };
      sheet.addRow(['TOTAL ALPA (ALP)', '', '', '-', '-', ...exportDays.map(day => dailyTotals.alpa[day] || 0)]).font = { bold: true };

      const legendRow = sheet.addRow([]);
      const legendRow2 = sheet.addRow(['Keterangan:']);
      legendRow2.font = { bold: true };
      const legendRow3 = sheet.addRow(['Hadir (H)', 'Terlambat (T)', 'Sakit (S)', 'Izin (I)', 'Alpa (A)']);

      sheet.eachRow((row) => row.commit());

      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer]), `Laporan_Absensi_Siswa_${filter.class_name}_${filter.year}_${filter.month}.xlsx`);
    } catch (err) {
      console.error(err);
      showToast("Gagal mengunduh Excel Siswa: " + err.message, "error");
    } finally {
      setTimeout(() => {
        isExportingRef.current = false;
        setIsExporting(false);
      }, 1000);
    }
  };

  const handleExportPDF = async () => {
    if (isExportingRef.current) return;
    isExportingRef.current = true;
    setIsExporting(true);

    try {
      if (!filteredData || filteredData.length === 0) return showToast("Tidak ada data untuk diekspor", "warning");

      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      const isDetailed = exportMode === "detailed";
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: getDatabaseSnapshot()?.appSettings?.defaultPaperSize === 'F4' ? [215, 330] : 'a4'
      });

      const monthName = new Date(filter.year, filter.month - 1).toLocaleString('id-ID', { month: 'long' });
      const startY = drawKopSurat(doc);

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(14);
      doc.text(`LAPORAN KINERJA & KEHADIRAN SISWA`, 14, startY + 6);

      doc.setFontSize(10);
      doc.setFont("Helvetica", "normal");
      doc.text(`Kelas: ${filter.class_name === 'all' ? 'Semua Kelas' : filter.class_name} | Periode: ${monthName} ${filter.year}`, 14, startY + 12);

      let exportDays = [];
      if (viewMode === "monthly") {
        for (let i = 1; i <= daysInMonth; i++) exportDays.push(i);
      } else {
        const startDay = (selectedWeek - 1) * 7 + 1;
        const endDay = Math.min(selectedWeek * 7, daysInMonth);
        for (let i = startDay; i <= endDay; i++) exportDays.push(i);
      }

      const headers = [["NIS", "Nama Siswa", "Kelas", "H", "T"]];
      exportDays.forEach(i => {
        headers[0].push(i.toString());
      });

      const body = filteredData.map(item => {
        const row = [
          item.nis || "-",
          (item.name || "").substring(0, 25),
          item.class_name || "-",
          String(item.total_hadir ?? 0),
          String(item.total_terlambat ?? 0)
        ];

        exportDays.forEach(i => {
          const dateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
          const holidayInfo = getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, item.class_name);
          const dayData = (item.days || {})[i];
          const effectiveDayData = dayData || (holidayInfo ? { isHoliday: true, status: "Libur", note: holidayInfo.reason } : null);

          if (!effectiveDayData) {
            row.push("-");
          } else {
            const status = effectiveDayData.status || (effectiveDayData.isLate ? "Terlambat" : (effectiveDayData.in || effectiveDayData.out ? "Hadir" : (holidayInfo ? "Libur" : "Alpa")));
            let content = "-";
            let fillColor = [255, 255, 255];
            let textColor = [51, 65, 85];
            const hasRealTaps = Boolean(
              (dayData?.in && !["Libur", "Alpa", "Izin", "Sakit", "Mutasi"].includes(dayData.in)) ||
              (dayData?.out && !["Libur", "Alpa", "Izin", "Sakit", "Mutasi"].includes(dayData.out)) ||
              (Array.isArray(dayData?.taps) && dayData.taps.length > 0)
            );

            if ((status === "Libur" || effectiveDayData.isHoliday || Boolean(holidayInfo)) && !hasRealTaps) {
              const note = effectiveDayData.note || holidayInfo?.reason || 'Libur';
              content = isDetailed ? `LIBUR\n${note}` : "L";
              fillColor = [243, 232, 255]; textColor = [107, 33, 168];
            } else if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)" || effectiveDayData.in === "Alpa") {
              content = "A";
              fillColor = [254, 226, 226]; textColor = [153, 27, 27];
            } else if (status === "Sakit") {
              content = "S";
              fillColor = [254, 249, 195]; textColor = [133, 77, 14];
            } else if (status === "Izin") {
              content = "I";
              fillColor = [219, 234, 254]; textColor = [30, 64, 175];
            } else if (status === "PKL" || String(status || '').startsWith("PKL") || effectiveDayData.isPkl) {
              content = "PKL";
              fillColor = [223, 244, 255]; textColor = [7, 89, 133];
            } else if (status === "PraPKL" || status === "Pra-PKL") {
              content = "PRA";
              fillColor = [244, 232, 208]; textColor = [92, 68, 35];
            } else if (status === "Terlambat" || dayData.isLate) {
              if (isDetailed && (dayData.in || dayData.out)) {
                const tIn = formatAttendanceTime(dayData.in) || '--:--';
                const tOut = formatAttendanceTime(dayData.out) || '--:--';
                content = `${tIn}\n${tOut}`;
              } else {
                content = "T";
              }
              fillColor = [255, 237, 213]; textColor = [154, 52, 18];
            } else if (dayData.in || dayData.out || status === "Hadir") {
              const inTimeVal = formatAttendanceTime(dayData.in);
              const outTimeVal = formatAttendanceTime(dayData.out);
              const isMissingIn = !inTimeVal && Boolean(outTimeVal);
              if (isDetailed && (dayData.in || dayData.out)) {
                const tIn = inTimeVal || '--:--';
                const tOut = outTimeVal || '--:--';
                content = `${tIn}\n${tOut}`;
              } else {
                content = isMissingIn ? "TM" : "H";
              }
              if (isMissingIn) {
                fillColor = [234, 218, 203]; textColor = [99, 59, 36];
              } else {
                fillColor = [220, 252, 231]; textColor = [22, 101, 52];
              }
            }

            if (content.includes(':')) {
              row.push({
                content,
                styles: { fillColor, textColor, fontSize: 4, cellPadding: 0.5 }
              });
            } else {
              row.push({
                content,
                styles: { fillColor, textColor }
              });
            }
          }
        });
        return row;
      });

      const pdfFooters = [
        ["TOTAL HADIR (HDR)", "", "", String(filteredData.reduce((a, s) => a + (s.total_hadir || 0), 0)), String(filteredData.reduce((a, s) => a + (s.total_terlambat || 0), 0)), ...exportDays.map(day => String(dailyTotals.hadir[day] || 0))],
        ["TOTAL TERLAMBAT (TLT)", "", "", "-", "-", ...exportDays.map(day => String(dailyTotals.terlambat[day] || 0))],
        ["TOTAL IZIN (IZN)", "", "", "-", "-", ...exportDays.map(day => String(dailyTotals.izin[day] || 0))],
        ["TOTAL SAKIT (SKT)", "", "", "-", "-", ...exportDays.map(day => String(dailyTotals.sakit[day] || 0))],
        ["TOTAL ALPA (ALP)", "", "", "-", "-", ...exportDays.map(day => String(dailyTotals.alpa[day] || 0))]
      ];

      autoTable(doc, {
        startY: startY + 16,
        head: headers,
        body: body,
        foot: pdfFooters,
        showFoot: 'lastPage',
        theme: 'grid',
        styles: { fontSize: 6, cellPadding: 1, halign: 'center', valign: 'middle', lineColor: [203, 213, 225], lineWidth: 0.1 },
        headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: 'bold' },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 5 },
        columnStyles: {
          0: { halign: 'left', cellWidth: 15 },
          1: { halign: 'left', cellWidth: 35 },
          2: { halign: 'left', cellWidth: 12 },
          3: { cellWidth: 6 },
          4: { cellWidth: 6 },
        },
        didParseCell: function (data) {
          if (data.section === 'body') {
            const rowItem = filteredData[data.row.index];
            if (rowItem) {
              const v = checkViolation(rowItem, daysToRender);
              if (v.level === 4) {
                data.cell.styles.fillColor = [136, 19, 55];
                data.cell.styles.textColor = [255, 255, 255];
                data.cell.styles.fontStyle = 'bold';
              } else if (v.level === 3) {
                data.cell.styles.fillColor = [248, 113, 113];
                data.cell.styles.textColor = [255, 255, 255];
                data.cell.styles.fontStyle = 'bold';
              } else if (v.level === 2) {
                data.cell.styles.fillColor = [253, 186, 116];
                data.cell.styles.textColor = [124, 45, 18];
              } else if (v.level === 1) {
                data.cell.styles.fillColor = [254, 240, 138];
                data.cell.styles.textColor = [113, 63, 18];
              }
            }

            if (data.column.index >= 5 && typeof data.cell.raw === 'string') {
              const val = data.cell.raw;
              if (val === 'H') {
                data.cell.styles.fillColor = [220, 252, 231];
                data.cell.styles.textColor = [22, 101, 52];
              } else if (val === 'T') {
                data.cell.styles.fillColor = [255, 237, 213];
                data.cell.styles.textColor = [154, 52, 18];
              } else if (val === 'S') {
                data.cell.styles.fillColor = [254, 249, 195];
                data.cell.styles.textColor = [133, 77, 14];
              } else if (val === 'I') {
                data.cell.styles.fillColor = [219, 234, 254];
                data.cell.styles.textColor = [30, 64, 175];
              } else if (val === 'A') {
                data.cell.styles.fillColor = [254, 226, 226];
                data.cell.styles.textColor = [153, 27, 27];
              }
            }
          } else if (data.section === 'foot') {
            data.cell.styles.fontStyle = 'bold';
            if (data.row.index === 0) {
              data.cell.styles.fillColor = [220, 252, 231];
              data.cell.styles.textColor = [22, 101, 52];
            } else if (data.row.index === 1) {
              data.cell.styles.fillColor = [255, 237, 213];
              data.cell.styles.textColor = [154, 52, 18];
            } else if (data.row.index === 2) {
              data.cell.styles.fillColor = [219, 234, 254];
              data.cell.styles.textColor = [30, 64, 175];
            } else if (data.row.index === 3) {
              data.cell.styles.fillColor = [254, 249, 195];
              data.cell.styles.textColor = [133, 77, 14];
            } else if (data.row.index === 4) {
              data.cell.styles.fillColor = [254, 226, 226];
              data.cell.styles.textColor = [153, 27, 27];
            }
          }
        }
      });

      let finalY = (doc.lastAutoTable?.finalY || 120) + 6;
      const pageHeight = doc.internal.pageSize.getHeight();
      if (finalY + 18 > pageHeight) {
        doc.addPage();
        finalY = 16;
      }

      doc.setFontSize(7.5);
      doc.setFont("Helvetica", "bold");
      doc.setTextColor(30, 41, 59);
      doc.text("Keterangan Status & Sorotan Peringatan:", 14, finalY);

      doc.setFont("Helvetica", "normal");
      doc.setFontSize(7);
      const drawLegendRow = (items, yPos) => {
        let curX = 14;
        items.forEach(([rgb, label]) => {
          doc.setFillColor(rgb[0], rgb[1], rgb[2]);
          doc.setDrawColor(203, 213, 225);
          doc.rect(curX, yPos - 2.6, 3.2, 3.2, 'FD');
          doc.setTextColor(51, 65, 85);
          doc.text(label, curX + 4.5, yPos);
          curX += doc.getTextWidth(label) + 12;
        });
      };

      drawLegendRow([
        [[220, 252, 231], "Hadir (H)"],
        [[255, 237, 213], "Terlambat (T)"],
        [[219, 234, 254], "Izin (I)"],
        [[254, 249, 195], "Sakit (S)"],
        [[254, 226, 226], "Alpa (A)"],
      ], finalY + 5);

      drawLegendRow([
        [[254, 240, 138], "Kuning: Peringatan (>= 3x)"],
        [[253, 186, 116], "Oranye: Pelanggaran Sedang (>= 5x)"],
        [[248, 113, 113], "Merah: Pelanggaran Berat (>= 7x)"],
        [[136, 19, 55], "Merah Gelap: SP (>= 10x)"],
      ], finalY + 10.5);

      doc.save(`Laporan_Absensi_Siswa_${filter.class_name}_${filter.year}_${filter.month}.pdf`);
      showToast("Laporan PDF Siswa berhasil diunduh!", "success");
    } catch (err) {
      console.error("Gagal mengekspor PDF Siswa:", err);
      showToast("Gagal mengunduh PDF Siswa: " + err.message, "error");
    } finally {
      setTimeout(() => {
        isExportingRef.current = false;
        setIsExporting(false);
      }, 1000);
    }
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  // Reset page when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, filter.month, filter.year, filter.class_name, sortBy, sortDir, todayCardFilter]);

  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printPeriod, setPrintPeriod] = useState("bulanan"); // "harian" | "mingguan" | "bulanan" | "semester"
  const [printDate, setPrintDate] = useState(new Date().getDate());
  const [printWeek, setPrintWeek] = useState(1);
  const [printSemester, setPrintSemester] = useState("ganjil");

  const currentPageData = React.useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, currentPage, itemsPerPage]);
  const paginatedData = currentPageData;
  const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;

  const dailyTotals = React.useMemo(() => {
    const totals = {
      hadir: {},
      terlambat: {},
      izin: {},
      sakit: {},
      alpa: {},
      pkl: {}
    };
    daysToRender.forEach(d => {
      totals.hadir[d] = 0;
      totals.terlambat[d] = 0;
      totals.izin[d] = 0;
      totals.sakit[d] = 0;
      totals.alpa[d] = 0;
      totals.pkl[d] = 0;
    });

    filteredData.forEach(student => {
      daysToRender.forEach(dayNum => {
        const dayData = (student.days || {})[dayNum];
        if (dayData) {
          const status = dayData.status;
          if (status === "Sakit") totals.sakit[dayNum]++;
          else if (status === "Izin") totals.izin[dayNum]++;
          else if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)") totals.alpa[dayNum]++;
          else if (status === "PKL" || String(status || '').startsWith("PKL") || dayData.isPkl) {
            totals.pkl[dayNum]++;
            totals.hadir[dayNum]++;
          }
          else if (dayData.isLate || status === "Terlambat") {
            totals.terlambat[dayNum]++;
            totals.hadir[dayNum]++;
          }
          else if (dayData.in || dayData.out || status === "Hadir") totals.hadir[dayNum]++;
        }
      });
    });

    return totals;
  }, [filteredData, daysToRender]);

  const checkViolation = useCallback((d, daysList = []) => {
    if (d?.is_mutasi) {
      return {
        isLateViolation: false,
        isAlpaViolation: false,
        level: 0,
        bgClass: "bg-slate-50/70 border-slate-200 text-slate-500",
        stickyBgClass: "bg-slate-50 border-slate-200 text-slate-500 shadow-xs",
        textClass: "text-slate-600 font-medium",
        subTextClass: "text-slate-400 font-normal"
      };
    }

    let maxConsecutiveLate = 0;
    let currConsecutiveLate = 0;
    let maxConsecutiveAlpa = 0;
    let currConsecutiveAlpa = 0;

    daysList.forEach(dayNum => {
      const dayData = (d.days || {})[dayNum];
      if (dayData && (dayData.isLate || dayData.status === "Terlambat")) {
        currConsecutiveLate++;
        if (currConsecutiveLate > maxConsecutiveLate) {
          maxConsecutiveLate = currConsecutiveLate;
        }
      } else if (dayData && (dayData.in || dayData.out || dayData.status)) {
        const isLibur = dayData.isHoliday || dayData.status === "Libur" || dayData.in === "Libur";
        if (!isLibur) {
          currConsecutiveLate = 0;
        }
      }

      if (dayData && (dayData.status === "Alpa" || dayData.status === "Alpa (Tanpa Keterangan)" || dayData.in === "Alpa")) {
        currConsecutiveAlpa++;
        if (currConsecutiveAlpa > maxConsecutiveAlpa) {
          maxConsecutiveAlpa = currConsecutiveAlpa;
        }
      } else if (dayData && (dayData.in || dayData.out || dayData.status)) {
        const isLibur = dayData.isHoliday || dayData.status === "Libur" || dayData.in === "Libur";
        if (!isLibur) {
          currConsecutiveAlpa = 0;
        }
      }
    });

    const totalLate = d.total_terlambat || 0;
    const totalAlpa = d.total_alpa || 0;
    const isLateViolation = maxConsecutiveLate >= 3 || totalLate >= 3;
    const isAlpaViolation = maxConsecutiveAlpa >= 3 || totalAlpa >= 3;

    let level = 0;
    let bgClass = "border-slate-100 hover:bg-slate-50/50";
    let stickyBgClass = "bg-white border-slate-100 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]";
    let textClass = "text-slate-800";
    let subTextClass = "text-slate-400";

    if (totalLate >= 10 || totalAlpa >= 10) {
      level = 4; // Dark Red
      bgClass = "bg-rose-50/90 hover:bg-rose-100/90 border-rose-200 text-rose-950 font-medium";
      stickyBgClass = "bg-rose-50 border-rose-200 text-rose-950 shadow-xs";
      textClass = "text-rose-950 font-bold";
      subTextClass = "text-rose-700 font-semibold";
    } else if (totalLate >= 7 || totalAlpa >= 8) {
      level = 3; // Red
      bgClass = "bg-rose-50/60 hover:bg-rose-100/70 border-rose-200 text-rose-900 font-medium";
      stickyBgClass = "bg-rose-50/80 border-rose-200 text-rose-900 shadow-xs";
      textClass = "text-rose-900 font-bold";
      subTextClass = "text-rose-700 font-semibold";
    } else if (totalLate >= 5 || totalAlpa >= 6) {
      level = 2; // Orange
      bgClass = "bg-orange-50/60 hover:bg-orange-100/70 border-orange-200 text-slate-800 font-medium";
      stickyBgClass = "bg-orange-50/80 border-orange-200 text-slate-800 shadow-xs";
      textClass = "text-slate-800 font-bold";
      subTextClass = "text-orange-700 font-semibold";
    } else if (isLateViolation || isAlpaViolation) {
      level = 1; // Yellow
      bgClass = "bg-amber-50/40 hover:bg-amber-50/80 border-slate-100 text-slate-800 font-medium";
      stickyBgClass = "bg-amber-50/60 border-slate-100 text-slate-800 shadow-xs";
      textClass = "text-slate-800 font-bold";
      subTextClass = "text-amber-800 font-semibold";
    }

    return {
      isLateViolation,
      isAlpaViolation,
      level,
      bgClass,
      stickyBgClass,
      textClass,
      subTextClass
    };
  }, []);


  const handlePrintPeriod = async () => {
    try {
      const monthName = monthOptions.find(m => m.value === filter.month)?.label || "";
      const className = filter.class_name === "all" ? "Semua Kelas" : filter.class_name;
      const todayDateStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

      let periodTitle = "";
      let periodSubTitle = "";
      let printDays = [];

      if (printPeriod === "harian") {
        periodTitle = `LAPORAN ABSENSI HARIAN SISWA (${printDate} ${monthName.toUpperCase()} ${filter.year})`;
        periodSubTitle = `Tanggal: ${printDate} ${monthName} ${filter.year} | Kelas: ${className}`;
        printDays = [printDate];
      } else if (printPeriod === "mingguan") {
        const startDay = (printWeek - 1) * 7 + 1;
        const endDay = Math.min(printWeek * 7, daysInMonth);
        periodTitle = `LAPORAN ABSENSI MINGGUAN SISWA (MINGGU KE-${printWeek})`;
        periodSubTitle = `Periode: Tanggal ${startDay} - ${endDay} ${monthName} ${filter.year} | Kelas: ${className}`;
        printDays = [];
        for (let i = startDay; i <= endDay; i++) printDays.push(i);
      } else if (printPeriod === "bulanan") {
        periodTitle = `LAPORAN MATRIKS ABSENSI BULANAN SISWA`;
        periodSubTitle = `Bulan: ${monthName} ${filter.year} | Kelas: ${className}`;
        printDays = daysToRender;
      } else if (printPeriod === "semester") {
        const semMonths = printSemester === "ganjil" ? "Juli - Desember" : "Januari - Juni";
        periodTitle = `REKAPAN ABSENSI SISWA 1 SEMESTER (${printSemester.toUpperCase()})`;
        periodSubTitle = `Tahun Ajaran ${filter.year}/${filter.year + 1} (${semMonths}) | Kelas: ${className}`;
      }

      const printWindow = window.open('', '_blank');
      if (!printWindow) return showToast("Pop-up diblokir browser, izinkan pop-up untuk mencetak.", "warning");

      let tableHtml = "";

      if (printPeriod === "semester") {
        tableHtml = `
          <table class="table-data">
            <thead>
              <tr>
                <th style="width: 25px;">NO</th>
                <th style="width: 85px;">NIS</th>
                <th style="text-align: left;">NAMA SISWA</th>
                <th style="width: 80px;">KELAS</th>
                <th style="width: 50px;">HADIR</th>
                <th style="width: 50px;">TERLAMBAT</th>
                <th style="width: 50px;">IZIN</th>
                <th style="width: 50px;">SAKIT</th>
                <th style="width: 50px;">ALPA</th>
                <th style="width: 60px;">% HADIR</th>
              </tr>
            </thead>
            <tbody>
              ${filteredData.map((s, idx) => {
          const totalH = s.total_hadir || 0;
          const totalT = s.total_terlambat || 0;
          const totalI = s.total_izin || 0;
          const totalS = s.total_sakit || 0;
          const totalA = s.total_alpa || 0;
          const totalEff = totalH + totalT + totalI + totalS + totalA;
          const pct = totalEff > 0 ? Math.round(((totalH + totalT) / totalEff) * 100) : 100;
          return `
                  <tr>
                    <td>${idx + 1}</td>
                    <td>${s.nis || '-'}</td>
                    <td style="text-align: left; font-weight: bold;">${s.name}</td>
                    <td>${s.class_name || '-'}</td>
                    <td class="bg-hadir">${totalH}</td>
                    <td class="bg-terlambat">${totalT}</td>
                    <td class="bg-izin">${totalI}</td>
                    <td class="bg-sakit">${totalS}</td>
                    <td class="bg-alpa">${totalA}</td>
                    <td style="font-weight: bold;">${pct}%</td>
                  </tr>
                `;
        }).join('')}
            </tbody>
            <tfoot>
              <tr style="background-color: #f8fafc; font-weight: bold;">
                <td colspan="4" style="text-align: right; font-weight: bold;">TOTAL KESELURUHAN KELAS:</td>
                <td class="bg-hadir">${filteredData.reduce((acc, s) => acc + (s.total_hadir || 0), 0)}</td>
                <td class="bg-terlambat">${filteredData.reduce((acc, s) => acc + (s.total_terlambat || 0), 0)}</td>
                <td class="bg-izin">${filteredData.reduce((acc, s) => acc + (s.total_izin || 0), 0)}</td>
                <td class="bg-sakit">${filteredData.reduce((acc, s) => acc + (s.total_sakit || 0), 0)}</td>
                <td class="bg-alpa">${filteredData.reduce((acc, s) => acc + (s.total_alpa || 0), 0)}</td>
                <td>-</td>
              </tr>
            </tfoot>
          </table>
        `;
      } else {
        tableHtml = `
          <table class="table-data">
            <thead>
              <tr>
                <th style="width: 25px;">NO</th>
                <th style="text-align: left; min-width: 140px;">NAMA SISWA</th>
                <th style="width: 32px;">HDR</th>
                <th style="width: 32px;">TLT</th>
                <th style="width: 32px;">IZN</th>
                <th style="width: 32px;">SKT</th>
                <th style="width: 32px;">ALP</th>
                ${printDays.map(d => `<th style="width: 26px;">${d}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${filteredData.map((s, idx) => {
          const v = checkViolation(s, printDays);
          let warnClass = "";
          if (v.level === 4) warnClass = "row-warn-4";
          else if (v.level === 3) warnClass = "row-warn-3";
          else if (v.level === 2) warnClass = "row-warn-2";
          else if (v.level === 1) warnClass = "row-warn-1";

          return `
                  <tr class="${warnClass}">
                    <td>${idx + 1}</td>
                    <td style="text-align: left; font-weight: bold;">
                      <div>${s.name}</div>
                      <div style="font-size: 8px; opacity: 0.8;">${s.class_name || ''}</div>
                    </td>
                    <td class="bg-hadir">${s.total_hadir || 0}</td>
                    <td class="bg-terlambat">${s.total_terlambat || 0}</td>
                    <td class="bg-izin">${s.total_izin || 0}</td>
                    <td class="bg-sakit">${s.total_sakit || 0}</td>
                    <td class="bg-alpa">${s.total_alpa || 0}</td>
                    ${printDays.map(d => {
            const dayData = (s.days || {})[d];
            if (!dayData) return `<td>-</td>`;
            const status = dayData.status;
            if (status === "Sakit") return `<td class="bg-sakit">S</td>`;
            if (status === "Izin") return `<td class="bg-izin">I</td>`;
            if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)") return `<td class="bg-alpa">A</td>`;
            if (status === "PKL" || String(status || '').startsWith("PKL")) return `<td style="background:#DFF4FF; color:#075985; font-weight:bold;">PKL</td>`;
            if (status === "PraPKL" || status === "Pra-PKL" || status === "Pra PKL") return `<td style="background:#F4E8D0; color:#5C4423; font-weight:bold;">PraPKL</td>`;
            if (status === "Libur" || dayData.isHoliday) return `<td style="background:#F3E8FF; color:#6B21A8; font-weight:bold;" title="${dayData.note || 'Libur'}">L</td>`;
            if (dayData.isLate || status === "Terlambat") return `<td class="bg-terlambat">T</td>`;
            if (dayData.in || dayData.out || status === "Hadir") return `<td class="bg-hadir">H</td>`;
            return `<td>-</td>`;
          }).join('')}
                  </tr>
                `;
        }).join('')}
            </tbody>
            <tfoot>
              <tr class="bg-hadir" style="background-color: #f0fdf4;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #166534;">TOTAL HADIR (HDR):</td>
                <td>${filteredData.reduce((acc, s) => acc + (s.total_hadir || 0), 0)}</td>
                <td>-</td><td>-</td><td>-</td><td>-</td>
                ${printDays.map(d => `<td>${dailyTotals.hadir[d] || 0}</td>`).join('')}
              </tr>
              <tr class="bg-terlambat" style="background-color: #FFEDD5;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #9A3412;">TOTAL TERLAMBAT (TLT):</td>
                <td>-</td><td>${filteredData.reduce((acc, s) => acc + (s.total_terlambat || 0), 0)}</td>
                <td>-</td><td>-</td><td>-</td>
                ${printDays.map(d => `<td>${dailyTotals.terlambat[d] || 0}</td>`).join('')}
              </tr>
              <tr class="bg-izin" style="background-color: #DBEAFE;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #1E40AF;">TOTAL IZIN (IZN):</td>
                <td>-</td><td>-</td><td>${filteredData.reduce((acc, s) => acc + (s.total_izin || 0), 0)}</td>
                <td>-</td><td>-</td>
                ${printDays.map(d => `<td>${dailyTotals.izin[d] || 0}</td>`).join('')}
              </tr>
              <tr class="bg-sakit" style="background-color: #FEF9C3;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #854D0E;">TOTAL SAKIT (SKT):</td>
                <td>-</td><td>-</td><td>-</td><td>${filteredData.reduce((acc, s) => acc + (s.total_sakit || 0), 0)}</td>
                <td>-</td>
                ${printDays.map(d => `<td>${dailyTotals.sakit[d] || 0}</td>`).join('')}
              </tr>
              <tr class="bg-alpa" style="background-color: #FEE2E2; color: #991B1B;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #991B1B;">TOTAL ALPA (ALP):</td>
                <td>-</td><td>-</td><td>-</td><td>-</td>
                <td style="color: #991B1B; font-weight: bold;">${filteredData.reduce((acc, s) => acc + (s.total_alpa || 0), 0)}</td>
                ${printDays.map(d => `<td>${dailyTotals.alpa[d] || 0}</td>`).join('')}
              </tr>
            </tfoot>
          </table>
        `;
      }

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>${periodTitle}</title>
          <style>
            @media print {
              @page { size: landscape; margin: 10mm; }
              body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10px; }
            }
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 15px; color: #0f172a; background: #fff; }
            .kop-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px double #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
            .kop-title { text-align: center; flex: 1; }
            .kop-title h2 { margin: 0; font-size: 15px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; }
            .kop-title h3 { margin: 2px 0; font-size: 12px; font-weight: 700; color: #334155; }
            .kop-title p { margin: 2px 0; font-size: 9.5px; color: #64748b; }
            .meta-info { margin-bottom: 10px; font-size: 10.5px; font-weight: 600; display: flex; justify-content: space-between; background: #f8fafc; padding: 6px 10px; border-radius: 6px; border: 1px solid #e2e8f0; }
            .table-data { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 9px; }
            .table-data th, .table-data td { border: 1px solid #cbd5e1; padding: 3px 4px; text-align: center; }
            .table-data th { background-color: #f1f5f9; font-weight: 800; color: #1e293b; text-transform: uppercase; font-size: 8.5px; }
            .bg-hadir { background-color: #DCFCE7 !important; color: #166534 !important; font-weight: bold; }
            .bg-terlambat { background-color: #FFEDD5 !important; color: #9A3412 !important; font-weight: bold; }
            .bg-izin { background-color: #DBEAFE !important; color: #1E40AF !important; font-weight: bold; }
            .bg-sakit { background-color: #FEF9C3 !important; color: #854D0E !important; font-weight: bold; }
            .bg-alpa { background-color: #FEE2E2 !important; color: #991B1B !important; font-weight: bold; }
            .row-warn-1 td { background-color: #fef3c7 !important; color: #92400e !important; }
            .row-warn-2 td { background-color: #ffedd5 !important; color: #c2410c !important; }
            .row-warn-3 td { background-color: #fee2e2 !important; color: #991b1b !important; }
            .row-warn-4 td { background-color: #9f1239 !important; color: #ffffff !important; font-weight: bold; }
            .sig-section { display: flex; justify-content: space-between; margin-top: 20px; page-break-inside: avoid; }
            .sig-box { text-align: center; width: 220px; font-size: 10px; font-weight: 600; }
            .sig-space { height: 50px; }
            ${printPageStyle(useDataStore.getState().appSettings)}
          </style>
        </head>
        <body>
          ${printLetterhead(useDataStore.getState().appSettings)}
          <h3 style="text-align:center;break-after:avoid">${periodTitle}</h3>

          <div class="meta-info">
            <span>${periodSubTitle}</span>
            <span>Dicetak Pada: ${todayDateStr}</span>
          </div>

          ${tableHtml}

          <div style="margin-top: 10px; font-size: 8.5px; border-top: 1px solid #cbd5e1; padding-top: 6px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; color: #475569;">
            <span style="font-weight: bold;">Keterangan Sorotan Peringatan:</span>
            <span><span style="display:inline-block; width:9px; height:9px; background:#fef08a; border:1px solid #eab308; border-radius:2px; vertical-align:middle; margin-right:3px;"></span> Kuning: Peringatan (Telat ≥3x / Alpa ≥3x)</span>
            <span><span style="display:inline-block; width:9px; height:9px; background:#fdba74; border:1px solid #f97316; border-radius:2px; vertical-align:middle; margin-right:3px;"></span> Orange: Pelanggaran Sedang (≥5x)</span>
            <span><span style="display:inline-block; width:9px; height:9px; background:#f87171; border:1px solid #ef4444; border-radius:2px; vertical-align:middle; margin-right:3px;"></span> Merah: Pelanggaran Berat (≥7x)</span>
            <span><span style="display:inline-block; width:9px; height:9px; background:#881337; border-radius:2px; vertical-align:middle; margin-right:3px;"></span> Merah Gelap: Pelanggaran SP (≥10x)</span>
          </div>

          <div class="sig-section">
            <div class="sig-box">
              <p>Mengetahui,<br>Wali Kelas / Guru Piket</p>
              <div class="sig-space"></div>
              <p style="text-decoration: underline; font-weight: bold;">( ________________________ )</p>
              <p style="font-size: 9px; color: #64748b;">NIP. -</p>
            </div>
            <div class="sig-box">
              <p>Dicetak Oleh,<br>Petugas / Pengelola Kesiswaan</p>
              <div class="sig-space"></div>
              <p style="text-decoration: underline; font-weight: bold;">( ${user?.name || 'Administrator'} )</p>
              <p style="font-size: 9px; color: #64748b;">Tanggal: ${todayDateStr}</p>
            </div>
          </div>
        </body>
        </html>
      `);

      printWindow.document.close();
      printWindow.focus();
      await waitForPrintImages(printWindow.document);
      printWindow.print();
      setShowPrintModal(false);
    } catch (err) {
      console.error("Gagal melakukan pencetakan laporan:", err);
      showToast("Gagal mencetak laporan: " + err.message, "error");
    }
  };

  const monthOptions = [
    { value: 1, label: "Januari" }, { value: 2, label: "Februari" }, { value: 3, label: "Maret" },
    { value: 4, label: "April" }, { value: 5, label: "Mei" }, { value: 6, label: "Juni" },
    { value: 7, label: "Juli" }, { value: 8, label: "Agustus" }, { value: 9, label: "September" },
    { value: 10, label: "Oktober" }, { value: 11, label: "November" }, { value: 12, label: "Desember" }
  ];
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];



  const isWeekendToday = (() => {
    const day = today.getDay();
    return day === 0 || day === 6;
  })();

  const isHolidayToday = React.useMemo(() => {
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const todayStr = `${yyyy}-${mm}-${dd}`;
    const selectedClass = String(filter.class_name || "all").trim().toUpperCase();

    return academicCalendar.some(evt => {
      const start = evt.dateStart;
      const end = evt.dateEnd || evt.dateStart;
      if (todayStr >= start && todayStr <= end) {
        const isEventHoliday = evt.isHoliday === true || evt.isHoliday === "true";
        const cat = calendarCategories.find(c => c.id === evt.categoryId);
        const catName = cat ? String(cat.name).toLowerCase() : "";
        const title = String(evt.title).toLowerCase();
        const isLegacyHoliday = catName.includes("libur") || title.includes("libur");

        if (isEventHoliday || isLegacyHoliday) {
          let targetClasses = "";
          if (evt.dailyClassSchedule && evt.dailyClassSchedule[todayStr]) {
            const dayTarget = evt.dailyClassSchedule[todayStr];
            targetClasses = (Array.isArray(dayTarget) ? dayTarget.join(',') : String(dayTarget)).toUpperCase();
          } else {
            targetClasses = String(evt.applicableClasses || "Semua").toUpperCase();
          }
          if (targetClasses === "SEMUA" || targetClasses === "ALL" || selectedClass === "ALL") return true;

          let pGrade = "";
          if (selectedClass.startsWith("X ") || selectedClass.startsWith("10 ")) pGrade = "X";
          else if (selectedClass.startsWith("XI ") || selectedClass.startsWith("11 ")) pGrade = "XI";
          else if (selectedClass.startsWith("XII ") || selectedClass.startsWith("12 ")) pGrade = "XII";

          if (pGrade && targetClasses.split(',').map(g => g.trim()).includes(pGrade)) return true;
          if (targetClasses.split(',').map(c => c.trim()).includes(selectedClass)) return true;
        }
      }
      return false;
    });
  }, [academicCalendar, calendarCategories, today, filter.class_name]);

  const isHolidayOrWeekendToday = isWeekendToday || isHolidayToday;

  const lateStudentsToday = React.useMemo(() => {
    if (!isCurrentMonthYear || isHolidayOrWeekendToday) return [];
    return data.filter(student => {
      const dayData = student.days[todayNum];
      return dayData && (dayData.isLate || dayData.status === "Terlambat");
    });
  }, [data, isCurrentMonthYear, todayNum, isHolidayOrWeekendToday]);

  const absentStudentsToday = React.useMemo(() => {
    if (!isCurrentMonthYear) return [];
    // Pada hari libur / weekend, siswa yang tidak scan tidak dianggap alpa/belum hadir
    if (isHolidayOrWeekendToday) {
      return data.filter(student => {
        const dayData = student.days[todayNum];
        return dayData && ["Sakit", "Izin"].includes(dayData.status);
      });
    }
    return data.filter(student => {
      const dayData = student.days[todayNum];
      if (!dayData) return true; // No scan yet pada hari sekolah
      return ["Sakit", "Izin", "Alpa"].includes(dayData.status) || dayData.in === "Alpa" || dayData.in === "Sakit" || dayData.in === "Izin";
    });
  }, [data, isCurrentMonthYear, todayNum, isHolidayOrWeekendToday]);

  const presentStudentsToday = React.useMemo(() => {
    if (!isCurrentMonthYear) return [];
    // USER REQUIREMENT: Walau libur/weekend dan mereka absen, TETAP TERBACA DAN TERHITUNG SEBAGAI TANDA MEREKA ADA DI SEKOLAH!
    return data.filter(student => {
      const dayData = student.days[todayNum];
      if (!dayData) return false;
      // Hadir jika punya scan tap (in/out) atau status Hadir, bukan Sakit/Izin/Alpa/Mutasi
      return !["Sakit", "Izin", "Alpa", "Mutasi"].includes(dayData.status)
        && dayData.in !== "Alpa" && dayData.in !== "Sakit" && dayData.in !== "Izin"
        && (Boolean(dayData.in) || Boolean(dayData.out) || dayData.status === "Hadir");
    });
  }, [data, isCurrentMonthYear, todayNum]);

  const getTodayAttendanceSummary = useCallback((student) => {
    if (!student || !student.days) return null;
    const todayDateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(todayNum).padStart(2, '0')}`;
    const holidayInfo = getHolidayInfoForDate(academicCalendar, calendarCategories, todayDateStr, student.class_name);
    const dayData = student.days[todayNum];

    // Cek jika hari ini libur sekolah resmi / kalender
    const isHoliday = Boolean(holidayInfo) || isHolidayOrWeekendToday || dayData?.isHoliday || dayData?.status === "Libur" || dayData?.in === "Libur";

    if (!dayData) {
      if (isHoliday) {
        return {
          type: 'holiday',
          label: 'HARI LIBUR SEKOLAH',
          detail: holidayInfo?.reason || 'Bebas KBM / Kalender Akademik',
          badgeText: 'Libur',
          badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
          dotClass: 'bg-slate-400',
          inTime: null
        };
      }
      return {
        type: 'absent',
        label: 'BELUM MASUK / TIDAK HADIR',
        detail: 'Belum ada data scan masuk hari ini',
        badgeText: 'Belum Masuk',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        dotClass: 'bg-rose-500',
        inTime: null
      };
    }

    const inTime = formatAttendanceTime(dayData.in);
    const outTime = formatAttendanceTime(dayData.out);
    const status = String(dayData.status || '').trim();

    if (isHoliday && !inTime && !outTime) {
      return {
        type: 'holiday',
        label: 'HARI LIBUR SEKOLAH',
        detail: holidayInfo?.reason || dayData.note || 'Bebas KBM / Kalender Akademik',
        badgeText: 'Libur',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        dotClass: 'bg-slate-400',
        inTime: null
      };
    }

    if (status === 'Sakit') {
      return {
        type: 'sakit',
        label: 'SAKIT HARI INI',
        detail: dayData.note ? `Ket: ${dayData.note}` : 'Surat / keterangan sakit tercatat',
        badgeText: 'Sakit',
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
        dotClass: 'bg-sky-500',
        inTime: null
      };
    }

    if (status === 'Izin') {
      return {
        type: 'izin',
        label: 'IZIN HARI INI',
        detail: dayData.note ? `Ket: ${dayData.note}` : 'Izin resmi tercatat di sistem',
        badgeText: 'Izin',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotClass: 'bg-indigo-500',
        inTime: null
      };
    }

    if (status === 'Dispensasi' || String(dayData.note || '').toLowerCase().includes('dispensasi')) {
      return {
        type: 'dispensasi',
        label: 'DISPENSASI SEKOLAH',
        detail: dayData.note || 'Tugas / kegiatan perwakilan sekolah',
        badgeText: 'Dispensasi',
        badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
        dotClass: 'bg-teal-500',
        inTime: inTime || null
      };
    }

    if (status === 'PKL' || status === 'PraPKL' || dayData.isPkl) {
      return {
        type: 'pkl',
        label: status === 'PraPKL' ? 'PRA-PKL' : 'PKL (PRAKTIK INDUSTRI)',
        detail: dayData.note || 'Praktik Kerja Lapangan di industri',
        badgeText: 'PKL',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotClass: 'bg-indigo-500',
        inTime: inTime || null
      };
    }

    if (status === 'Alpa' || dayData.in === 'Alpa') {
      return {
        type: 'absent',
        label: 'ALPA (TIDAK MASUK)',
        detail: dayData.note || 'Tidak hadir tanpa keterangan',
        badgeText: 'Alpa',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        dotClass: 'bg-rose-500',
        inTime: null
      };
    }

    if (dayData.isLate || status === 'Terlambat') {
      return {
        type: 'terlambat',
        label: inTime ? `TERLAMBAT MASUK (${inTime} WIB)` : 'TERLAMBAT MASUK',
        detail: outTime ? `Scan Pulang: ${outTime} WIB` : 'Sudah tap masuk mesin biometrik',
        badgeText: 'Terlambat',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
        dotClass: 'bg-amber-500',
        inTime: inTime || null
      };
    }

    if (inTime || status === 'Hadir') {
      return {
        type: 'hadir',
        label: inTime ? `HADIR MASUK (${inTime} WIB)` : 'HADIR TEPAT WAKTU',
        detail: outTime ? `Scan Pulang: ${outTime} WIB` : 'Tap masuk biometrik berhasil',
        badgeText: 'Masuk Tepat',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        dotClass: 'bg-emerald-500',
        inTime: inTime || null
      };
    }

    if (!inTime && outTime) {
      return {
        type: 'terlambat',
        label: `TAP PULANG SAJA (${outTime} WIB)`,
        detail: 'Tidak ada data tap masuk pagi',
        badgeText: 'Tdk Absen Pagi',
        badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
        dotClass: 'bg-amber-500',
        inTime: null
      };
    }

    return {
      type: 'absent',
      label: 'BELUM MASUK / TIDAK HADIR',
      detail: 'Belum ada data scan masuk hari ini',
      badgeText: 'Belum Masuk',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      dotClass: 'bg-rose-500',
      inTime: null
    };
  }, [filter.year, filter.month, todayNum, academicCalendar, calendarCategories, isHolidayOrWeekendToday]);

  const activeDisplayData = React.useMemo(() => {
    if (!isCurrentMonthYear || todayCardFilter === 'all') return filteredData;
    return filteredData.filter(d => {
      const summary = getTodayAttendanceSummary(d);
      if (!summary) return true;
      if (todayCardFilter === 'hadir') return summary.type === 'hadir';
      if (todayCardFilter === 'terlambat') return summary.type === 'terlambat';
      if (todayCardFilter === 'tidak_masuk') return summary.type === 'absent' || summary.type === 'sakit' || summary.type === 'izin' || summary.type === 'alpa';
      return true;
    });
  }, [filteredData, isCurrentMonthYear, todayCardFilter, getTodayAttendanceSummary]);

  const cardPaginatedData = React.useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return activeDisplayData.slice(startIndex, startIndex + itemsPerPage);
  }, [activeDisplayData, currentPage, itemsPerPage]);

  const cardTotalPages = Math.ceil(activeDisplayData.length / itemsPerPage) || 1;

  const handleKpiCardClick = (type) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setTodayCardFilter(prev => prev === type ? 'all' : type);
      setCurrentPage(1);
    } else {
      setDailyDetailModal(type === 'hadir' ? 'present' : type === 'terlambat' ? 'late' : 'absent');
      setDailySearchQuery('');
    }
  };

  if (user?.isWalas && !user.walasClass && !isKesiswaanOrAdmin) {
    return (
      <div className="p-8 text-center bg-rose-50 rounded-[var(--ui-radius-small)] border border-rose-200">
        <AlertTriangle size={48} className="mx-auto text-rose-500 mb-4" />
        <h3 className="text-xl font-bold text-rose-700">Data Wali Kelas Belum Lengkap</h3>
        <p className="text-rose-600 mt-2">Anda terdeteksi sebagai wali kelas, tetapi kelas yang Anda ampu tidak ditemukan atau sudah dihapus.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 sm:gap-6 animate-fade-in w-full pb-20 sm:pb-6">
      {/* Mobile Segmented Tabs */}
      {!isNested && (
        <div className="sm:hidden shrink-0 p-1 bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)]">
          {/* Segmented Pill Tabs */}
          <div className="bg-slate-100/90 rounded-[var(--ui-radius-control)] p-1 flex items-center gap-1 border border-slate-200/60">
            <button
              type="button"
              onClick={() => setActiveTab('matriks')}
              className={`flex-1 py-1.5 px-2 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-wider transition-all border-none cursor-pointer text-center truncate ${activeTab === 'matriks'
                ? 'bg-white text-[var(--ui-primary)]'
                : 'text-slate-500 hover:text-slate-700 bg-transparent'
                }`}
            >
              MATRIKS
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('terajin')}
              className={`flex-1 py-1.5 px-2 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-wider transition-all border-none cursor-pointer text-center truncate ${activeTab === 'terajin'
                ? 'bg-white text-[var(--ui-primary)]'
                : 'text-slate-500 hover:text-slate-700 bg-transparent'
                }`}
            >
              TERAJIN
            </button>
            {canManageBulkRemarks && !isWalasReport && (
              <button
                type="button"
                onClick={() => setActiveTab('keterangan')}
                className={`flex-1 py-1.5 px-2 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-wider transition-all border-none cursor-pointer text-center truncate ${activeTab === 'keterangan'
                  ? 'bg-white text-[var(--ui-primary)]'
                  : 'text-slate-500 hover:text-slate-700 bg-transparent'
                  }`}
              >
                KETERANGAN
              </button>
            )}
          </div>
        </div>
      )}

      {/* Desktop Header */}
      {!isNested && (
        <div className="hidden sm:block">
          <PageHeader
            title={
              isWalasReport
                ? (user?.walasClass ? `Laporan Rekap Wali Kelas (${user.walasClass})` : "Laporan Rekap Wali Kelas")
                : activeTab === 'matriks'
                  ? "Laporan Kehadiran Siswa"
                  : activeTab === 'keterangan'
                    ? "Keterangan Massal Absensi"
                    : "Manajemen Surat Izin/Sakit"
            }
            icon={
              isWalasReport
                ? FileText
                : activeTab === 'matriks'
                  ? FileText
                  : activeTab === 'keterangan'
                    ? Sparkles
                    : UserX
            }
            description={
              activeTab === 'terajin'
                ? "Peringkat siswa paling rajin & tepat waktu per bulan berdasarkan data presensi resmi."
                : isWalasReport
                  ? (user?.walasClass ? `Rekap presensi bulanan siswa kelas ${user.walasClass} dalam bentuk matriks.` : "Rekap kehadiran siswa per bulan dalam bentuk matriks.")
                  : activeTab === 'matriks'
                    ? "Rekap kehadiran siswa per bulan dalam bentuk matriks."
                    : activeTab === 'keterangan'
                      ? "Kelola penandaan keterangan massal presensi siswa per kelas dan rentang tanggal kegiatan."
                      : "Rekap data ketidakhadiran harian siswa dan manajemen file surat izin/sakit."
            }
            tabs={
              isWalasReport
                ? [
                    { id: 'matriks', label: 'Rekap Matriks Kehadiran', icon: FileText },
                    { id: 'terajin', label: 'Siswa Terajin Bulanan', icon: Trophy }
                  ]
                : [
                    { id: 'matriks', label: 'Rekap Matriks Kehadiran', icon: FileText },
                    { id: 'terajin', label: 'Siswa Terajin Bulanan', icon: Trophy },
                    ...(canManageBulkRemarks ? [{ id: 'keterangan', label: 'Keterangan Massal', icon: Sparkles }] : [])
                  ]
            }
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
        </div>
      )}

      {activeTab === 'terajin' ? (
        <React.Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat Peringkat Siswa Terajin...</div>}>
          <SiswaTerajinPanel
            data={data}
            classes={classes}
            filter={filter}
            setFilter={setFilter}
            isWalasReport={isWalasReport}
            isKesiswaanOrAdmin={isKesiswaanOrAdmin}
            user={user}
            onSelectStudent={(student) => setSelectedStudentDetail(student)}
            showToast={showToast}
            loading={loading}
          />
        </React.Suspense>
      ) : activeTab === 'keterangan' && canManageBulkRemarks ? (
        <React.Suspense fallback={<div className="p-12 text-center text-slate-500 font-bold animate-pulse">Memuat Keterangan Massal Absensi...</div>}>
          <KeteranganMasalAbsensi authToken={authToken} classes={classes} isNested={true} />
        </React.Suspense>
      ) : activeTab === 'surat' ? (
        <AbsensiSiswa students={students} classes={classes} hideTabs={true} externalSearch={search} onExternalSearchChange={setSearch} />
      ) : (
        <>
          {/* Sticky Top Section on Mobile (KPI + Validasi + Search/Filter + Matriks Header) */}
          <div className="sticky -top-1.5 z-30 bg-[var(--ui-bg,#f8fafc)] pt-1.5 -mt-1.5 -mx-4 px-4 pb-2 flex flex-col gap-2 md:static md:p-0 md:m-0 md:bg-transparent md:gap-4">
          {/* Daily Attendance KPI Summary Cards (Ramping & 3 Kolom Sejajar) */}
          {isCurrentMonthYear && data.length > 0 && (!isHolidayOrWeekendToday || presentStudentsToday.length > 0) && (
            <div className="grid grid-cols-3 gap-1.5 sm:gap-4 shrink-0">
              {/* Card 1: Siswa Hadir */}
              <div
                onClick={() => handleKpiCardClick('hadir')}
                className={`group relative bg-white rounded-xl sm:rounded-2xl p-2 sm:p-4 border shadow-2xs hover:shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden touch-manipulation ${
                  todayCardFilter === 'hadir'
                    ? 'border-emerald-500 ring-2 ring-emerald-500/80 bg-emerald-50/30'
                    : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-center sm:items-start justify-between gap-1 sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="text-[8px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-600 block mb-0.5 truncate">
                      <span className="sm:hidden">{isHolidayOrWeekendToday ? "Hadir (Libur)" : "Hadir"}</span>
                      <span className="hidden sm:inline">{isHolidayOrWeekendToday ? "Siswa Hadir di Sekolah (Hari Libur / Ekskul)" : "Total Siswa Hadir (Hari Ini)"}</span>
                    </span>
                    <div className="flex items-baseline gap-1">
                      <h3 className="text-base sm:text-3xl font-black text-slate-800 tracking-tight leading-none">
                        {presentStudentsToday.length}
                      </h3>
                      <span className="text-[8px] sm:text-xs font-bold text-slate-400">
                        {isHolidayOrWeekendToday ? "Siswa" : `/${data.length}`}
                      </span>
                    </div>
                    {/* Compact badge mobile */}
                    <div className="sm:hidden mt-1">
                      <span className={`font-extrabold px-1.5 py-0.2 rounded-full border text-[8px] inline-block truncate ${
                        todayCardFilter === 'hadir'
                          ? 'bg-emerald-600 text-white border-emerald-600 font-black'
                          : 'text-emerald-700 bg-emerald-50 border-emerald-200/60'
                      }`}>
                        {todayCardFilter === 'hadir' ? 'Aktif' : (isHolidayOrWeekendToday ? "Libur" : `${data.length > 0 ? Math.round((presentStudentsToday.length / data.length) * 100) : 0}% Hadir`)}
                      </span>
                    </div>
                  </div>
                  <div className="w-6 h-6 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0 shadow-2xs self-center sm:self-start">
                    <UserCheck size={13} className="sm:w-5 sm:h-5" strokeWidth={2.5} />
                  </div>
                </div>

                {/* Desktop detail bar */}
                <div className="hidden sm:flex mt-3 pt-3 border-t border-slate-100 items-center justify-between text-[11px]">
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60 text-[10px] truncate">
                    {isHolidayOrWeekendToday ? "Libur" : `${data.length > 0 ? Math.round((presentStudentsToday.length / data.length) * 100) : 0}% Hadir`}
                  </span>
                  <span className="font-bold text-slate-400 group-hover:text-emerald-700 items-center gap-1 transition-colors">
                    Lihat &rarr;
                  </span>
                </div>
              </div>

              {/* Card 2: Siswa Terlambat */}
              <div
                onClick={() => handleKpiCardClick('terlambat')}
                className={`group relative bg-white rounded-xl sm:rounded-2xl p-2 sm:p-4 border shadow-2xs hover:shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden touch-manipulation ${
                  todayCardFilter === 'terlambat'
                    ? 'border-amber-500 ring-2 ring-amber-500/80 bg-amber-50/30'
                    : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-center sm:items-start justify-between gap-1 sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="text-[8px] sm:text-[11px] font-black uppercase tracking-wider text-amber-600 block mb-0.5 truncate">
                      Terlambat
                    </span>
                    <div className="flex items-baseline gap-1">
                      <h3 className="text-base sm:text-3xl font-black text-slate-800 tracking-tight leading-none">
                        {lateStudentsToday.length}
                      </h3>
                      <span className="text-[8px] sm:text-xs font-bold text-slate-400">Siswa</span>
                    </div>
                    {/* Compact badge mobile */}
                    <div className="sm:hidden mt-1">
                      <span className={`font-extrabold px-1.5 py-0.2 rounded-full border text-[8px] inline-block truncate ${
                        todayCardFilter === 'terlambat'
                          ? 'bg-amber-600 text-white border-amber-600 font-black'
                          : lateStudentsToday.length > 0
                          ? 'text-amber-700 bg-amber-50 border-amber-200/60'
                          : 'text-slate-500 bg-slate-50 border-slate-200/60'
                      }`}>
                        {todayCardFilter === 'terlambat' ? 'Aktif' : (lateStudentsToday.length > 0 ? `${lateStudentsToday.length} Telat` : 'Nihil')}
                      </span>
                    </div>
                  </div>
                  <div className="w-6 h-6 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0 shadow-2xs self-center sm:self-start">
                    <Clock size={13} className="sm:w-5 sm:h-5" strokeWidth={2.5} />
                  </div>
                </div>

                {/* Desktop detail bar */}
                <div className="hidden sm:flex mt-3 pt-3 border-t border-slate-100 items-center justify-between text-[11px]">
                  <span className={`font-bold px-2 py-0.5 rounded-full border text-[10px] truncate ${lateStudentsToday.length > 0
                    ? 'text-amber-700 bg-amber-50 border-amber-200/60'
                    : 'text-slate-500 bg-slate-50 border-slate-200/60'
                    }`}>
                    {lateStudentsToday.length > 0 ? `${lateStudentsToday.length} Telat` : 'Nihil'}
                  </span>
                  <span className="font-bold text-slate-400 group-hover:text-amber-600 items-center gap-1 transition-colors">
                    Lihat &rarr;
                  </span>
                </div>
              </div>

              {/* Card 3: Siswa Belum Scan / Tidak Masuk */}
              <div
                onClick={() => handleKpiCardClick('tidak_masuk')}
                className={`group relative bg-white rounded-xl sm:rounded-2xl p-2 sm:p-4 border shadow-2xs hover:shadow-xs hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden touch-manipulation ${
                  todayCardFilter === 'tidak_masuk'
                    ? 'border-rose-500 ring-2 ring-rose-500/80 bg-rose-50/30'
                    : 'border-slate-200/80'
                }`}
              >
                <div className="flex items-center sm:items-start justify-between gap-1 sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="text-[8px] sm:text-[11px] font-black uppercase tracking-wider text-rose-600 block mb-0.5 truncate">
                      <span className="sm:hidden">Tidak Hadir</span>
                      <span className="hidden sm:inline">Belum Hadir / Izin / Sakit (Hari Ini)</span>
                    </span>
                    <div className="flex items-baseline gap-1">
                      <h3 className="text-base sm:text-3xl font-black text-slate-800 tracking-tight leading-none">
                        {absentStudentsToday.length}
                      </h3>
                      <span className="text-[8px] sm:text-xs font-bold text-slate-400">Siswa</span>
                    </div>
                    {/* Compact badge mobile */}
                    <div className="sm:hidden mt-1">
                      <span className={`font-extrabold px-1.5 py-0.2 rounded-full border text-[8px] inline-block truncate ${
                        todayCardFilter === 'tidak_masuk'
                          ? 'bg-rose-600 text-white border-rose-600 font-black'
                          : 'text-rose-700 bg-rose-50 border-rose-200/60'
                      }`}>
                        {todayCardFilter === 'tidak_masuk' ? 'Aktif' : (absentStudentsToday.length > 0 ? `${absentStudentsToday.length} Siswa` : 'Nihil')}
                      </span>
                    </div>
                  </div>
                  <div className="w-6 h-6 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-rose-50 text-rose-600 border border-rose-200/60 flex items-center justify-center shrink-0 shadow-2xs self-center sm:self-start">
                    <UserX size={13} className="sm:w-5 sm:h-5" strokeWidth={2.5} />
                  </div>
                </div>

                {/* Desktop detail bar */}
                <div className="hidden sm:flex mt-3 pt-3 border-t border-slate-100 items-center justify-between text-[11px]">
                  <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200/60 text-[10px] truncate">
                    {absentStudentsToday.length > 0 ? `${absentStudentsToday.length} Siswa` : 'Nihil'}
                  </span>
                  <span className="font-bold text-slate-400 group-hover:text-rose-600 items-center gap-1 transition-colors">
                    Kelola &rarr;
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Banner Validasi Wali Kelas (In-Page, Rapi & Mengikuti Tema Kustomisasi) */}
          {(isWalasUser || (activeWalasClass && activeWalasClass !== 'all')) && (
            <div className="w-full shrink-0">
              {isAttendanceValidated ? (
                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl sm:rounded-2xl p-2 sm:p-3.5 flex items-center justify-between gap-2 shadow-2xs">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div
                      className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-2xs bg-emerald-600"
                    >
                      <CheckCircle2 size={14} strokeWidth={2.5} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-black text-slate-800 truncate leading-snug">
                        Absensi Kelas {activeWalasClass || filter.class_name} Tervalidasi
                      </h4>
                      <p className="text-[9px] sm:text-[11px] text-slate-500 font-medium truncate mt-0.5">
                        Diverifikasi: {attendanceValidatedTime || 'Hari ini'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[8px] sm:text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                    Terverifikasi
                  </span>
                </div>
              ) : (
                <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl sm:rounded-2xl p-2 sm:p-3.5 shadow-2xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                      <UserCheck size={14} strokeWidth={2.5} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs sm:text-sm font-black text-slate-800 truncate leading-snug">
                          Validasi Wali Kelas
                        </h4>
                        <span className="text-[7.5px] sm:text-[9.5px] font-extrabold text-amber-700 bg-amber-100/90 border border-amber-200/80 px-1.5 py-0.2 rounded-full shrink-0">
                          Perlu Validasi
                        </span>
                      </div>
                      <p className="text-[9px] sm:text-[11px] text-slate-500 font-medium truncate mt-0.5">
                        Kelas: <span className="font-bold text-slate-700">{activeWalasClass || filter.class_name || 'Pilih Kelas'}</span>
                        <span className="hidden sm:inline"> &bull; Konfirmasi absensi hari ini.</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmWalasAttendance}
                    className="shrink-0 py-1.5 px-2.5 sm:py-2 sm:px-4 rounded-xl text-white text-[11px] sm:text-xs font-black shadow-2xs hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5 touch-manipulation bg-emerald-600 whitespace-nowrap"
                  >
                    <CheckCircle2 size={13} strokeWidth={2.5} />
                    <span className="hidden sm:inline">Konfirmasi Absensi Hari Ini</span>
                    <span className="sm:hidden">Konfirmasi</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Interactive Modal for Daily Attendance Lists */}
          {dailyDetailModal && (
            <Modal
              isOpen={Boolean(dailyDetailModal)}
              onClose={() => { setDailyDetailModal(null); setDailySearchQuery(''); }}
              title="Monitoring Kehadiran Siswa Hari Ini"
              maxWidth="max-w-2xl"
            >
              <div className="space-y-3.5">
                {/* Segmented Filter Tabs inside Modal */}
                <div className="flex items-center gap-1.5 p-1 bg-[var(--ui-surface-muted)] rounded-[var(--ui-radius-control)] border border-[var(--ui-border-muted)] overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setDailyDetailModal('present')}
                    className={`flex-1 min-w-[120px] py-1.5 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${dailyDetailModal === 'present'
                      ? 'bg-white text-emerald-700 border-emerald-200 shadow-xs'
                      : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                  >
                    <UserCheck size={14} className="shrink-0 text-emerald-600" />
                    <span>Masuk ({presentStudentsToday.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDailyDetailModal('late')}
                    className={`flex-1 min-w-[120px] py-1.5 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${dailyDetailModal === 'late'
                      ? 'bg-white text-amber-700 border-amber-200 shadow-xs'
                      : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                  >
                    <Clock size={14} className="shrink-0 text-amber-600" />
                    <span>Terlambat ({lateStudentsToday.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDailyDetailModal('absent')}
                    className={`flex-1 min-w-[140px] py-1.5 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${dailyDetailModal === 'absent'
                      ? 'bg-white text-rose-700 border-rose-200 shadow-xs'
                      : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                      }`}
                  >
                    <UserX size={14} className="shrink-0 text-rose-600" />
                    <span>Belum Hadir ({absentStudentsToday.length})</span>
                  </button>
                </div>

                {/* Search Input in Modal */}
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={dailySearchQuery}
                    onChange={e => setDailySearchQuery(e.target.value)}
                    placeholder="Cari nama siswa, NIS, atau kelas..."
                    className="w-full h-9 pl-9 pr-3 text-xs font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[var(--ui-primary)] focus:shadow-[var(--ui-focus-ring)] transition-all"
                  />
                  {dailySearchQuery && (
                    <button
                      type="button"
                      onClick={() => setDailySearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600 bg-transparent border-none cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>

                {/* List Container */}
                <div className="border border-[var(--ui-border-muted)] rounded-[var(--ui-radius-card)] overflow-hidden divide-y divide-[var(--ui-border-muted)] max-h-[340px] overflow-y-auto custom-scrollbar bg-white">
                  {(() => {
                    const currentList = dailyDetailModal === 'present'
                      ? presentStudentsToday
                      : dailyDetailModal === 'late'
                        ? lateStudentsToday
                        : absentStudentsToday;

                    const filtered = currentList.filter(s => {
                      if (!dailySearchQuery) return true;
                      const q = dailySearchQuery.toLowerCase();
                      const name = String(s.name || '').toLowerCase();
                      const nis = String(s.nis || '').toLowerCase();
                      const cls = String(s.class_name || '').toLowerCase();
                      return name.includes(q) || nis.includes(q) || cls.includes(q);
                    });

                    if (filtered.length === 0) {
                      return (
                        <div className="p-8 text-center text-xs text-slate-400 font-bold flex flex-col items-center justify-center gap-2">
                          <Users size={28} className="text-slate-300 stroke-[1.5]" />
                          <span>{dailySearchQuery ? 'Tidak ada siswa yang sesuai pencarian.' : 'Tidak ada data siswa untuk kategori ini.'}</span>
                        </div>
                      );
                    }

                    return filtered.map((s, idx) => {
                      const dayData = s.days[todayNum] || {};
                      const isLate = dayData.isLate || dayData.status === "Terlambat";
                      const status = dayData?.status || dayData?.in || "Alpa";
                      const displayNote = dayData?.note && !dayData.note.includes("Alpa Otomatis") ? dayData.note : null;

                      let avatarColor = 'bg-emerald-100 text-emerald-700 border-emerald-200/60';
                      if (dailyDetailModal === 'late') avatarColor = 'bg-amber-100 text-amber-700 border-amber-200/60';
                      if (dailyDetailModal === 'absent') avatarColor = 'bg-rose-100 text-rose-700 border-rose-200/60';

                      return (
                        <div key={s.nis || idx} className="p-2.5 px-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--ui-surface-muted)] transition-colors">
                          <div className="min-w-0 flex-1 flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-full text-xs font-black flex items-center justify-center shrink-0 border ${avatarColor}`}>
                              {s.name ? s.name.charAt(0).toUpperCase() : '?'}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-slate-800 truncate text-[12px]" title={s.name}>{s.name}</div>
                              <div className="text-[10px] text-slate-400 font-semibold flex items-center gap-1.5 truncate">
                                <span>{s.nis}</span>
                                {s.class_name && <span className="text-slate-600 font-bold">• {s.class_name}</span>}
                                {displayNote && <span className="text-slate-500 font-normal truncate" title={displayNote}>({displayNote})</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {dailyDetailModal === 'present' && (
                              (!dayData.in && dayData.out) ? (
                                <span className="px-2 py-0.5 font-extrabold rounded-[var(--ui-radius-control)] text-[10px] border shadow-xs bg-orange-50 text-orange-900 border-orange-300">
                                  Tdk Absen Pagi (Plg {formatAttendanceTime(dayData.out) || '--:--'})
                                </span>
                              ) : (
                                <span className={`px-2 py-0.5 font-extrabold rounded-[var(--ui-radius-control)] text-[10px] border shadow-xs ${isLate ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}>
                                  {formatAttendanceTime(dayData.in) || "Hadir"} {isLate && "(T)"}
                                </span>
                              )
                            )}

                            {dailyDetailModal === 'late' && (
                              <>
                                <span className="px-2 py-0.5 bg-amber-50 text-amber-700 font-extrabold rounded-[var(--ui-radius-control)] text-[10px] border border-amber-200 shadow-xs">
                                  {formatAttendanceTime(dayData.in) || "Terlambat"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDailyDetailModal(null);
                                    handleCellClick(s, todayNum);
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-extrabold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 rounded-[var(--ui-radius-control)] transition-all cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
                                  title="Ubah Status"
                                >
                                  <Edit2 size={12} />
                                  <span>Ubah</span>
                                </button>
                              </>
                            )}

                            {dailyDetailModal === 'absent' && (
                              <>
                                <span className={`px-2 py-0.5 font-extrabold rounded-[var(--ui-radius-control)] text-[10px] border shadow-xs ${status === "Sakit" ? "bg-amber-50 text-amber-700 border-amber-200" :
                                  status === "Izin" ? "bg-indigo-50 text-indigo-700 border-indigo-200" :
                                    "bg-rose-50 text-rose-700 border-rose-200"
                                  }`}>
                                  {status === "Alpa" ? "Belum Scan" : status}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDailyDetailModal(null);
                                    handleCellClick(s, todayNum);
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-extrabold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-[var(--ui-radius-control)] transition-all cursor-pointer flex items-center gap-1 shadow-xs active:scale-95 whitespace-nowrap"
                                  title="Input Surat Izin/Sakit"
                                >
                                  <FileText size={12} />
                                  <span>Input Surat</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </Modal>
          )}

          {/* Mobile Compact Unified Filter & Search Card */}
          <div className="sm:hidden shrink-0 ui-card bg-white rounded-xl border border-slate-200/80 p-2 flex flex-col gap-1.5">
            {/* Single Row: Search Input + Filter Options Toggle + Export Buttons */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama siswa..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-8 pr-6 py-1.5 bg-slate-50 border border-slate-200/80 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 focus:bg-white transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer p-0.5"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowMobileFilterOptions(prev => !prev)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-all cursor-pointer shrink-0 ${showMobileFilterOptions
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                title="Filter Periode, Bulan, & Kelas"
              >
                <Filter size={12} />
                <span>Filter</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportPDF(exportMode === 'detailed')}
                disabled={loading || data.length === 0}
                className="px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/60 font-black text-[9.5px] transition-all cursor-pointer disabled:opacity-50 active:scale-95 shadow-2xs"
                title="Export PDF"
              >
                PDF
              </button>
              <button
                type="button"
                onClick={() => handleExport(exportMode === 'detailed')}
                disabled={loading || data.length === 0}
                className="px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200/60 font-black text-[9.5px] transition-all cursor-pointer disabled:opacity-50 active:scale-95 shadow-2xs"
                title="Export Excel"
              >
                XLS
              </button>
            </div>

            {/* Collapsible Advanced Filter Options */}
            {showMobileFilterOptions && (
              <div className="flex flex-col gap-2 pt-2 border-t border-slate-100 animate-in fade-in duration-200">
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block mb-1">Bulan</label>
                    <CustomSelect
                      value={filter.month}
                      onChange={val => setFilter({ ...filter, month: parseInt(val) })}
                      options={monthOptions}
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block mb-1">Tahun</label>
                    <CustomSelect
                      value={filter.year}
                      onChange={val => setFilter({ ...filter, year: parseInt(val) })}
                      options={yearOptions.map(y => ({ value: y, label: y.toString() }))}
                    />
                  </div>
                </div>
                {(routeTab !== "walas_report" || !user?.walasClass || isKesiswaanOrAdmin) && (
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block mb-1">Pilih Kelas</label>
                    <CustomSelect
                      value={filter.class_name || "all"}
                      onChange={val => setFilter({ ...filter, class_name: val })}
                      options={[
                        { value: "all", label: "Semua Kelas" },
                        ...(user?.walasClass ? [{ value: user.walasClass, label: `[Kelas Saya] ${user.walasClass}` }] : []),
                        ...((classes && classes.length > 0)
                          ? classes.map(c => ({ value: c.name || c.kelas || c.id, label: c.name || c.kelas || c.id })).filter(c => c.value && c.value !== user?.walasClass)
                          : Array.from(new Set(data.map(d => d.class_name).filter(Boolean))).sort().map(c => ({ value: c, label: c })).filter(c => c.value !== user?.walasClass)
                        )
                      ]}
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block mb-1">Tipe Laporan</label>
                    <CustomSelect
                      value={viewMode}
                      onChange={val => setViewMode(val)}
                      options={[
                        { value: "monthly", label: "Bulanan" },
                        { value: "weekly", label: "Mingguan" }
                      ]}
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block mb-1">Format</label>
                    <CustomSelect
                      value={exportMode}
                      onChange={val => setExportMode(val)}
                      options={[
                        { value: "summary", label: "Ringkas" },
                        { value: "detailed", label: "Lengkap" }
                      ]}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block mb-1">Urutan</label>
                    <div className="flex items-center gap-1">
                      <div className="flex-1 min-w-0">
                        <CustomSelect
                          value={sortBy}
                          onChange={val => setSortBy(val)}
                          options={[
                            { value: "class_nis", label: "Per Kelas & NIS" },
                            { value: "nis", label: "NIS / No. Absen" },
                            { value: "name", label: "Nama (A-Z)" },
                            { value: "class_name", label: "Kelas" },
                            { value: "hadir", label: "Total Hadir" },
                            { value: "alpa", label: "Total Alpa" }
                          ]}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setSortDir(prev => prev === "asc" ? "desc" : "asc")}
                        className={`shrink-0 w-8 h-8 flex items-center justify-center rounded-xl border text-xs font-bold transition-all cursor-pointer ${sortDir === 'desc'
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                      >
                        <ArrowUpDown size={13} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-wider block mb-1">Status Siswa</label>
                    <CustomSelect
                      value={studentStatusFilter}
                      onChange={val => setStudentStatusFilter(val)}
                      options={[
                        { value: "active", label: "Siswa Aktif" },
                        { value: "all", label: "Semua Siswa" },
                        { value: "mutasi", label: "Mutasi Saja" }
                      ]}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={fetchData}
                  className="w-full py-2 rounded-xl font-black text-xs text-white flex items-center justify-center gap-1.5 transition-all shadow-2xs active:scale-98 cursor-pointer bg-emerald-600 hover:bg-emerald-700 mt-1"
                >
                  <Wand2 size={14} strokeWidth={2.2} />
                  Terapkan & Muat Ulang
                </button>
              </div>
            )}
          </div>

          <StudentAttendanceReconciliation
            students={filteredData}
            days={daysToRender}
            period={`${filter.year}-${String(filter.month).padStart(2, '0')}`}
            loadedAt={loadedReport?.filter === filter ? loadedReport.time : null}
            loading={loading}
            onReview={(student, day) => {
              openStudentDetail(student);
              setSelectedDayInModal(day);
            }}
          />

          {/* Mobile Sticky Matriks Header Bar */}
          <div className="md:hidden px-3 py-2 rounded-xl border border-slate-200/80 bg-white flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-700 shrink-0 flex items-center gap-2">
              <span className="text-[11px] font-black text-slate-800">Matriks Kehadiran Siswa</span>
              <span className="px-1.5 py-0.2 rounded-md bg-slate-50 border border-slate-200 text-slate-800 font-black text-[9.5px]">
                {filteredData.length} Siswa
              </span>
            </div>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 border border-slate-300/60 shrink-0">
              <button
                type="button"
                onClick={() => setMobileViewMode('card')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-black flex items-center gap-1 transition-all ${mobileViewMode === 'card'
                  ? 'bg-white text-emerald-800'
                  : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <LayoutGrid size={11} strokeWidth={2.5} />
                <span>Kartu</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileViewMode('table')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-black flex items-center gap-1 transition-all ${mobileViewMode === 'table'
                  ? 'bg-white text-emerald-800'
                  : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <Table size={11} strokeWidth={2.5} />
                <span>Tabel</span>
              </button>
            </div>
          </div>
          </div>

          {/* Desktop Filter Container */}
          <div className="hidden sm:flex ui-card p-4 sm:p-5 flex-col gap-4 relative z-30 border-none">
            {/* Top Filter Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              <div className="min-w-0">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Cari Siswa</label>
                <div className="relative w-full">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Nama / NIS..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-none focus:bg-white focus:border-[var(--ui-primary)] transition-all"
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Status Siswa</label>
                <CustomSelect
                  value={studentStatusFilter}
                  onChange={val => setStudentStatusFilter(val)}
                  options={[
                    { value: "active", label: "Siswa Aktif" },
                    { value: "all", label: "Semua Siswa" },
                    { value: "mutasi", label: "Mutasi Keluar" }
                  ]}
                />
              </div>
              <div className="min-w-0">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Bulan</label>
                <CustomSelect
                  value={filter.month}
                  onChange={val => setFilter({ ...filter, month: parseInt(val) })}
                  options={monthOptions}
                />
              </div>
              <div className="min-w-0">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Tahun</label>
                <CustomSelect
                  value={filter.year}
                  onChange={val => setFilter({ ...filter, year: parseInt(val) })}
                  options={yearOptions.map(y => ({ value: y, label: y.toString() }))}
                />
              </div>
              <div className="min-w-0">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Tipe</label>
                <CustomSelect
                  value={viewMode}
                  onChange={val => setViewMode(val)}
                  options={[
                    { value: "monthly", label: "Bulanan" },
                    { value: "weekly", label: "Mingguan" }
                  ]}
                />
              </div>
              {!user?.isWalas && (
                <div className="min-w-0">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Kelas</label>
                  <CustomSelect
                    value={filter.class_name}
                    onChange={val => setFilter({ ...filter, class_name: val })}
                    options={[
                      { value: "all", label: "-- Semua --" },
                      ...classes.map(c => ({ value: c.name || c.kelas, label: c.name || c.kelas }))
                    ]}
                  />
                </div>
              )}
              <div className="min-w-0">
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Urutkan</label>
                <div className="flex items-center gap-1 w-full min-w-0">
                  <div className="flex-1 min-w-0">
                    <CustomSelect
                      value={sortBy}
                      onChange={val => setSortBy(val)}
                      options={[
                        { value: "class_nis", label: "Kelas & NIS" },
                        { value: "nis", label: "NIS" },
                        { value: "name", label: "Nama (A-Z)" },
                        { value: "hadir", label: "Total Hadir" },
                        { value: "alpa", label: "Total Alpa" }
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSortDir(prev => prev === "asc" ? "desc" : "asc")}
                    title={sortDir === "asc" ? "Naik" : "Turun"}
                    className={`shrink-0 w-9 h-9 p-0 flex items-center justify-center rounded-[var(--ui-radius-small)] border text-xs font-bold transition-all cursor-pointer ${sortDir === 'desc'
                      ? 'bg-slate-800 text-white border-slate-800 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                  >
                    <ArrowUpDown size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Action Bar: Mode Select + Export Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest shrink-0">Opsi Tampilan:</label>
                <UISelect
                  value={exportMode}
                  onChange={(e) => setExportMode(e.target.value)}
                  className="text-xs py-1.5 h-9 px-3 border-slate-200 rounded-[var(--ui-radius-small)] bg-slate-50 font-bold focus:bg-white"
                >
                  <option value="summary">Ringkas (Status H/T/I/S/A)</option>
                  <option value="detailed">Lengkap (Jam Masuk / Pulang)</option>
                </UISelect>
              </div>

              <div className="flex items-center gap-2 shrink-0 justify-end">
                {isSuperAdmin && (
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setIsSuperAdminModalOpen(true)}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white border-slate-900 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shadow-xs"
                    title="Koreksi Jam Absensi Siswa (Khusus Super Admin)"
                  >
                    <Shield size={14} className="shrink-0 text-amber-400" />
                    <span>Koreksi Jam</span>
                  </Button>
                )}

                <Button
                  variant="outline"
                  type="button"
                  onClick={() => fetchData(true)}
                  disabled={loading}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border-slate-200 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shadow-xs transition-all"
                  title="Segarkan data terbaru dari mesin absensi & database"
                >
                  <RefreshCw size={14} className={`shrink-0 text-slate-600 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? "Memuat..." : "Segarkan"}</span>
                </Button>

                <Button
                  variant="outline"
                  type="button"
                  onClick={() => handleExport(exportMode === 'detailed')}
                  disabled={loading || data.length === 0}
                  className="px-3.5 py-2 bg-emerald-50/90 hover:bg-emerald-100 text-emerald-700 border-emerald-200/90 flex items-center justify-center gap-1.5 text-xs font-black cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <FileSpreadsheet size={14} className="shrink-0 text-emerald-600" />
                  <span>Excel</span>
                </Button>

                <Button
                  variant="outline"
                  type="button"
                  onClick={() => handleExportPDF(exportMode === 'detailed')}
                  disabled={loading || data.length === 0}
                  className="px-3.5 py-2 bg-rose-50/90 hover:bg-rose-100 text-rose-700 border-rose-200/90 flex items-center justify-center gap-1.5 text-xs font-black cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <FileText size={14} className="shrink-0 text-rose-600" />
                  <span>PDF</span>
                </Button>

                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setShowPrintModal(true)}
                  disabled={loading || data.length === 0}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600 flex items-center justify-center gap-1.5 text-xs font-black cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <Printer size={14} className="shrink-0" />
                  <span>Cetak Per Periode</span>
                </Button>
              </div>
            </div>
          </div>

          <div className="ui-card border-none overflow-hidden relative z-10">
            <div className="hidden md:flex px-3 sm:px-4 py-2 sm:py-2.5 border-b border-slate-200/80 bg-slate-50/80 flex-col xl:flex-row xl:items-center justify-between gap-1.5 sm:gap-2.5">
              <div className="flex items-center justify-between w-full xl:w-auto gap-2">
                <div className="text-xs font-bold text-slate-700 shrink-0 flex items-center gap-2">
                  <span className="text-[11px] sm:text-xs font-black text-slate-800">Matriks Kehadiran Siswa</span>
                  <span className="px-1.5 py-0.2 rounded-md bg-white border border-slate-200 text-slate-800 font-black text-[9.5px] sm:text-[10px] shadow-2xs">
                    {filteredData.length} Siswa
                  </span>
                </div>

                {/* Mobile View Mode Segmented Toggle (Kartu vs Tabel) */}
                <div className="flex items-center gap-1 md:hidden shrink-0">
                  <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 border border-slate-300/60 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setMobileViewMode('card')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black flex items-center gap-1 transition-all ${mobileViewMode === 'card'
                        ? 'bg-white text-emerald-800 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <LayoutGrid size={11} strokeWidth={2.5} />
                      <span>Kartu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileViewMode('table')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black flex items-center gap-1 transition-all ${mobileViewMode === 'table'
                        ? 'bg-white text-emerald-800 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      <Table size={11} strokeWidth={2.5} />
                      <span>Tabel</span>
                    </button>
                  </div>
                </div>
              </div>
              <div className={`${mobileViewMode === 'card' ? 'hidden xl:flex' : 'flex'} items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 whitespace-nowrap xl:flex-wrap xl:overflow-visible`}>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#DCFCE7] text-[#166534] font-bold text-[9.5px] border border-[#166534]/20 shadow-2xs shrink-0">
                  <Check size={10} strokeWidth={2.6} className="shrink-0" /> Hadir Normal
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FFEDD5] text-[#9A3412] font-bold text-[9.5px] border border-[#9A3412]/20 shadow-2xs shrink-0">
                  <Clock size={10} strokeWidth={2.5} className="shrink-0" /> Terlambat (TLT)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#DBEAFE] text-[#1E40AF] font-bold text-[9.5px] border border-[#1E40AF]/20 shadow-2xs shrink-0">
                  <Mail size={10} strokeWidth={2.5} className="shrink-0" /> Izin (IZN)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FEF9C3] text-[#854D0E] font-bold text-[9.5px] border border-[#854D0E]/20 shadow-2xs shrink-0">
                  <PlusCircle size={10} strokeWidth={2.5} className="shrink-0" /> Sakit (SKT)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FEE2E2] text-[#991B1B] font-bold text-[9.5px] border border-[#991B1B]/20 shadow-2xs shrink-0">
                  <X size={10} strokeWidth={2.6} className="shrink-0" /> Alpa (ALP)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#F3E8FF] text-[#6B21A8] font-bold text-[9.5px] border border-[#6B21A8]/20 shadow-2xs shrink-0">
                  <Calendar size={10} strokeWidth={2.5} className="shrink-0" /> Libur
                </span>

                {showAllLegend && (
                  <>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#EADACB] text-[#633B24] font-bold text-[9.5px] border border-[#633B24]/20 shadow-2xs shrink-0">
                      <Sunrise size={10} strokeWidth={2.5} className="shrink-0" /> Tdk Absen Pagi
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#F4E8D0] text-[#5C4423] font-bold text-[9.5px] border border-[#5C4423]/20 shadow-2xs shrink-0">
                      <BookOpen size={10} strokeWidth={2.5} className="shrink-0" /> PraPKL
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#DFF4FF] text-[#075985] font-bold text-[9.5px] border border-[#075985]/20 shadow-2xs shrink-0">
                      <Briefcase size={10} strokeWidth={2.5} className="shrink-0" /> PKL
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FAE8FF] text-[#86198F] font-bold text-[9.5px] border border-[#86198F]/20 shadow-2xs shrink-0">
                      <Zap size={10} strokeWidth={2.5} className="shrink-0" /> Mesin Error
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FCE7F3] text-[#9D174D] font-bold text-[9.5px] border border-[#9D174D]/20 shadow-2xs shrink-0">
                      <Bell size={10} strokeWidth={2.5} className="shrink-0" /> Lupa Absen
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#E0E7FF] text-[#3730A3] font-bold text-[9.5px] border border-[#3730A3]/20 shadow-2xs shrink-0">
                      <FileText size={10} strokeWidth={2.5} className="shrink-0" /> Catatan Khusus
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#CCFBF1] text-[#115E59] font-bold text-[9.5px] border border-[#115E59]/20 shadow-2xs shrink-0">
                      <FileCheck size={10} strokeWidth={2.5} className="shrink-0" /> Hadir + Ket
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#F1F5F9] text-[#475569] font-bold text-[9.5px] border border-[#475569]/20 shadow-2xs shrink-0">
                      <Minus size={10} strokeWidth={2.5} className="shrink-0" /> Kosong (-)
                    </span>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowAllLegend((prev) => !prev)}
                  className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-white hover:bg-[#f7f7f7] text-[#777777] hover:text-[#4b4b4b] font-bold text-[9.5px] border border-[#e5e5e5] cursor-pointer shrink-0 transition-colors"
                >
                  {showAllLegend ? 'Ringkas' : '+8 Lainnya'}
                </button>
              </div>
            </div>

            {/* Mobile Compact Card View */}
            {mobileViewMode === 'card' && (
              <div className="md:hidden flex flex-col bg-slate-50/50">
                {/* Active Filter Pill if filtered by top KPI */}
                {isCurrentMonthYear && todayCardFilter !== 'all' && (
                  <div className="px-3 py-1.5 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between text-xs animate-in fade-in">
                    <span className="text-[10px] font-bold text-slate-700">
                      Filter: <strong className="text-emerald-800 font-black">{todayCardFilter === 'hadir' ? 'Siswa Hadir' : todayCardFilter === 'terlambat' ? 'Siswa Terlambat' : 'Siswa Belum Masuk'}</strong> ({activeDisplayData.length} Siswa)
                    </span>
                    <button
                      type="button"
                      onClick={() => { setTodayCardFilter('all'); setCurrentPage(1); }}
                      className="text-[10px] font-black text-rose-600 hover:text-rose-700 flex items-center gap-0.5 bg-transparent border-none cursor-pointer"
                    >
                      <X size={11} strokeWidth={2.5} />
                      <span>Reset</span>
                    </button>
                  </div>
                )}

                <div className="p-2 sm:p-2.5 space-y-2">
                  {loading ? (
                    <div className="py-12 text-center text-slate-500 font-bold text-xs bg-white rounded-xl border border-slate-200">
                      Memuat data absen...
                    </div>
                  ) : cardPaginatedData.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 font-bold text-xs bg-white rounded-xl border border-slate-200">
                      Tidak ada data siswa untuk filter ini.
                    </div>
                  ) : (
                    cardPaginatedData.map((d, idx) => {
                      const v = checkViolation(d, daysToRender);
                      const todaySummary = getTodayAttendanceSummary(d);
                      const isTodayPresent = todaySummary?.type === 'hadir';
                      const isTodayLate = todaySummary?.type === 'terlambat';
                      const isTodayAbsent = todaySummary?.type === 'absent';

                      return (
                        <div
                          key={d.nis}
                          onClick={() => openStudentDetail(d)}
                          className={`p-2.5 rounded-xl border transition-all duration-150 active:scale-[0.99] cursor-pointer shadow-2xs bg-white ${
                            isTodayPresent ? 'border-emerald-200/90 hover:border-emerald-300' :
                            isTodayLate ? 'border-amber-200/90 hover:border-amber-300 bg-amber-50/10' :
                            isTodayAbsent ? 'border-rose-200/80 hover:border-rose-300 bg-rose-50/10' :
                            'border-slate-200/80 hover:border-slate-300'
                          }`}
                        >
                          {/* Row 1: Student Identity (Left) & Today Attendance Hero Badge (Right) */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-black text-slate-400 shrink-0">
                                  #{(currentPage - 1) * itemsPerPage + idx + 1}
                                </span>
                                <h4 className="font-black text-xs text-slate-900 truncate">
                                  {d.name}
                                </h4>
                                {d.is_mutasi && (
                                  <span className="px-1.5 py-0.2 text-[8px] font-black uppercase rounded bg-rose-100 text-rose-700 border border-rose-200">
                                    MUTASI
                                  </span>
                                )}
                                {(() => {
                                  const sp = getStudentSpInfo(d.nis);
                                  return sp ? (
                                    <span className="px-1.5 py-0.2 text-[8px] font-black uppercase rounded bg-rose-600 text-white shrink-0 shadow-2xs flex items-center gap-0.5" title={`Surat Peringatan Resmi BK: ${sp.letter_type} (No: ${sp.letter_no || '-'})`}>
                                      <ShieldAlert size={8} />
                                      <span>{sp.letter_type || 'SP'}</span>
                                    </span>
                                  ) : null;
                                })()}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500 font-semibold truncate">
                                <span>{d.class_name || 'Tanpa Kelas'}</span>
                                {d.nis && <span>• NIS {d.nis}</span>}
                                {v.level > 0 && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[8px] font-black bg-amber-50 text-amber-700 border border-amber-200/80 shrink-0">
                                    <AlertTriangle size={9} className="shrink-0 text-amber-600" />
                                    <span>{v.level === 4 ? 'SP' : v.level === 3 ? 'Pel. Berat' : v.level === 2 ? 'Pel. Sedang' : 'Peringatan'}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Hero Status Hari Ini (Kanan Atas) */}
                            {todaySummary && (
                              <div className="shrink-0 flex flex-col items-end">
                                <div className={`px-2 py-0.5 rounded-lg border font-black text-[10.5px] flex items-center gap-1 shadow-2xs ${
                                  todaySummary.type === 'hadir' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                                  todaySummary.type === 'terlambat' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                                  todaySummary.type === 'sakit' ? 'bg-sky-50 text-sky-800 border-sky-200' :
                                  todaySummary.type === 'izin' ? 'bg-indigo-50 text-indigo-800 border-indigo-200' :
                                  todaySummary.type === 'dispensasi' || todaySummary.type === 'pkl' ? 'bg-teal-50 text-teal-800 border-teal-200' :
                                  todaySummary.type === 'holiday' ? 'bg-slate-100 text-slate-700 border-slate-200' :
                                  'bg-rose-50 text-rose-700 border-rose-200'
                                }`}>
                                  {todaySummary.type === 'hadir' && <CheckCircle2 size={12} strokeWidth={2.5} className="text-emerald-600 shrink-0" />}
                                  {todaySummary.type === 'terlambat' && <Clock size={12} strokeWidth={2.5} className="text-amber-600 shrink-0" />}
                                  {todaySummary.type === 'sakit' && <Activity size={12} strokeWidth={2.5} className="text-sky-600 shrink-0" />}
                                  {todaySummary.type === 'izin' && <FileText size={12} strokeWidth={2.5} className="text-indigo-600 shrink-0" />}
                                  {(todaySummary.type === 'dispensasi' || todaySummary.type === 'pkl') && <Zap size={12} strokeWidth={2.5} className="text-teal-600 shrink-0" />}
                                  {todaySummary.type === 'holiday' && <Calendar size={12} strokeWidth={2.5} className="text-slate-500 shrink-0" />}
                                  {todaySummary.type === 'absent' && <UserX size={12} strokeWidth={2.5} className="text-rose-600 shrink-0" />}

                                  <span className="truncate max-w-[125px]">
                                    {todaySummary.type === 'hadir' ? (todaySummary.inTime ? `Hadir ${todaySummary.inTime}` : 'Hadir Tepat') :
                                     todaySummary.type === 'terlambat' ? (todaySummary.inTime ? `Telat ${todaySummary.inTime}` : 'Terlambat') :
                                     todaySummary.badgeText}
                                  </span>
                                </div>
                                <span className="text-[8px] font-bold text-slate-400 mt-0.5 truncate max-w-[125px]">
                                  {todaySummary.type === 'hadir' ? 'Tepat Waktu' :
                                   todaySummary.type === 'terlambat' ? 'Terlambat Masuk' :
                                   todaySummary.type === 'absent' ? 'Belum Scan' :
                                   todaySummary.detail}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            <div className={`${mobileViewMode === 'card' ? 'hidden md:block' : 'block'} overflow-x-auto relative`}>
              <table className="w-full text-left border-collapse min-w-max">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] uppercase tracking-wider">
                    <th className="px-2 py-2.5 sm:px-2.5 sm:py-3 w-10 sm:w-12 font-black text-center border-r border-slate-200">NO</th>
                    <th className="px-2.5 sm:px-4 py-2.5 sm:py-3 font-black sticky left-0 bg-slate-50 z-10 border-r border-slate-200 min-w-[125px] sm:min-w-[190px]">NAMA SISWA</th>
                    <th className="px-2 sm:px-3 py-2.5 sm:py-3 font-black text-center border-r border-slate-200">HDR</th>
                    <th className="px-2 sm:px-3 py-2.5 sm:py-3 font-black text-center border-r border-slate-200">TLT</th>
                    <th className="px-2 sm:px-3 py-2.5 sm:py-3 font-black text-center border-r border-slate-200">IZN</th>
                    <th className="px-2 sm:px-3 py-2.5 sm:py-3 font-black text-center border-r border-slate-200">SKT</th>
                    <th className="px-2 sm:px-3 py-2.5 sm:py-3 font-black text-center border-r border-slate-200">ALP</th>
                    {daysToRender.map((dayNum) => {
                      const isTodayCol = isCurrentMonthYear && dayNum === todayNum;
                      const colDate = new Date(filter.year, filter.month - 1, dayNum);
                      const dayOfWeek = colDate.getDay();
                      const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
                      const dayName = dayNames[dayOfWeek] || '';
                      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

                      return (
                        <th
                          key={dayNum}
                          className={`px-1 py-2 font-black text-center min-w-[70px] border-r border-slate-200 transition-colors select-none ${
                            isTodayCol 
                              ? 'bg-emerald-100/95 text-emerald-950 font-black' 
                              : isWeekend
                              ? 'bg-rose-50/60 text-rose-700'
                              : 'bg-slate-50/80 text-slate-700'
                          }`}
                        >
                          <div className="flex flex-col items-center justify-center leading-none">
                            <span className={`text-[8.5px] uppercase font-bold tracking-tight mb-0.5 ${
                              isTodayCol ? 'text-emerald-800' : isWeekend ? 'text-rose-500 font-extrabold' : 'text-slate-400'
                            }`}>
                              {dayName}
                            </span>
                            <span className={`text-xs ${isTodayCol ? 'font-black text-emerald-950 text-sm' : 'font-extrabold'}`}>
                              {dayNum}
                            </span>
                            {isTodayCol && (
                              <span className="text-[7px] uppercase font-black tracking-tight text-emerald-800 bg-emerald-200/90 px-1 py-0.2 rounded mt-0.5 shadow-2xs">
                                Hari Ini
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="text-sm font-medium text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={7 + daysToRender.length} className="px-6 py-12 text-center text-slate-500 font-bold">Memuat data absen...</td>
                    </tr>
                  ) : paginatedData.length === 0 ? (
                    <tr>
                      <td colSpan={7 + daysToRender.length} className="px-6 py-12 text-center text-slate-500 font-bold">Tidak ada data untuk filter ini.</td>
                    </tr>
                  ) : (
                    paginatedData.map((d, idx) => {
                      const v = checkViolation(d, daysToRender);
                      return (
                        <tr
                          key={d.nis}
                          className={`border-b transition-colors ${v.bgClass}`}
                        >
                          <td className="px-2 sm:px-2.5 py-2 sm:py-2.5 text-center text-slate-400 font-bold text-xs border-r border-slate-200">
                            {(currentPage - 1) * itemsPerPage + idx + 1}
                          </td>
                          <td className={`px-2.5 sm:px-3.5 py-2 sm:py-2.5 sticky left-0 border-r z-10 min-w-[125px] sm:min-w-[190px] ${v.stickyBgClass}`}>
                            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                              <span onClick={() => openStudentDetail(d)} className={`font-bold text-xs truncate max-w-[95px] sm:max-w-[140px] ${v.textClass} cursor-pointer hover:underline hover:text-emerald-700 transition-colors`} title={`Klik untuk melihat detail & kalender presensi: ${d.name}`}>{d.name}</span>
                              {d.is_mutasi && (
                                <span className="px-1 py-0.2 text-[8px] font-black uppercase rounded-[var(--ui-radius-small)] bg-rose-100 text-rose-700 border border-rose-200 shrink-0">
                                  MUTASI
                                </span>
                              )}
                              {(() => {
                                const sp = getStudentSpInfo(d.nis);
                                return sp ? (
                                  <span className="px-1 py-0.2 text-[8px] font-black uppercase rounded-[var(--ui-radius-small)] bg-rose-600 text-white shrink-0 shadow-2xs flex items-center gap-0.5" title={`Surat Peringatan Resmi BK: ${sp.letter_type} (No: ${sp.letter_no || '-'})`}>
                                    <ShieldAlert size={8} />
                                    <span>{sp.letter_type || 'SP'}</span>
                                  </span>
                                ) : null;
                              })()}
                              {v.level > 0 && (
                                <span title={v.level === 4 ? "Pelanggaran SP (≥10x)" : v.level === 3 ? "Pelanggaran Berat (Telat ≥7x / Alpa ≥8x)" : v.level === 2 ? "Pelanggaran Sedang (Telat ≥5x / Alpa ≥6x)" : "Peringatan (Telat ≥3x / Alpa ≥3x)"}>
                                  <AlertTriangle
                                    size={12}
                                    className={`shrink-0 ${v.level === 4 ? "text-amber-500 animate-pulse" : v.level === 3 ? "text-rose-600" : v.level === 2 ? "text-orange-500" : "text-amber-500"}`}
                                  />
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-1 mt-0.5">
                              <div className={`text-[8.5px] sm:text-[9px] ${v.subTextClass} font-semibold truncate`}>
                                {d.class_name || 'Tanpa Kelas'} {d.nis ? `• ${d.nis}` : ''}
                              </div>
                              {isKesiswaanOrAdmin && (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setTargetDeleteStudent(d); }}
                                  title="Hapus data siswa dari mesin absensi / sistem"
                                  className="text-slate-400 hover:text-rose-600 transition-colors p-0.5 rounded cursor-pointer shrink-0"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-2 sm:px-3 py-2 sm:py-3 text-center font-black text-emerald-600 border-r border-slate-100">{d.total_hadir}</td>
                          <td className="px-2 sm:px-3 py-2 sm:py-3 text-center font-black text-amber-600 border-r border-slate-100">
                            <div>{d.total_terlambat || 0}</div>
                          </td>
                          <td className="px-2 sm:px-3 py-2 sm:py-3 text-center font-black text-indigo-600 border-r border-slate-100">{d.total_izin || 0}</td>
                          <td className="px-2 sm:px-3 py-2 sm:py-3 text-center font-black text-amber-500 border-r border-slate-100">{d.total_sakit || 0}</td>
                          <td className="px-2 sm:px-3 py-2 sm:py-3 text-center font-black text-rose-600 border-r border-slate-100">
                            <div>{d.total_alpa || 0}</div>
                          </td>
                          {daysToRender.map((dayNum) => {
                            const dateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                            const holidayInfo = getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, d.class_name);
                            const dayData = d.days[dayNum] || (holidayInfo ? { isHoliday: true, status: "Libur", note: holidayInfo.reason } : null);
                            if (!dayData) {
                              return (
                                <td 
                                  key={dayNum} 
                                  onClick={() => handleCellClick(d, dayNum)}
                                  className="px-1 py-3 text-center border-r border-slate-100 text-[10px] text-slate-300 cursor-pointer hover:bg-emerald-50/50 hover:text-emerald-700 transition-colors select-none"
                                  title={`Klik untuk input izin/sakit/alpa (Tgl ${dayNum})`}
                                >
                                  -
                                </td>
                              );
                            }
                            const cellColors = getCellStyle(dayData, d.class_name, dateStr);
                            return (
                              <td
                                key={dayNum}
                                onClick={() => handleCellClick(d, dayNum)}
                                className="px-1 py-2 text-center border-r border-slate-100 cursor-pointer hover:bg-emerald-50/60 hover:ring-1 hover:ring-emerald-300 transition-all relative group select-none"
                                title={`Klik untuk lihat detail & kelola status (Tgl ${dayNum})`}
                              >
                                {dayData?.pending_permission && (
                                  <div className="absolute top-1 right-1 w-2 h-2 bg-amber-400 rounded-full border border-white shadow-sm" title="Menunggu Persetujuan"></div>
                                )}
                                  <div className={`text-[9px] font-black leading-tight p-1 rounded-[var(--ui-radius-small)] relative ${cellColors.className}`} style={cellColors.style}>
                                    {cellColors.isHoliday || dayData.status === "Libur" || dayData.isHoliday ? (
                                      <div className="py-1 flex flex-col items-center justify-center min-h-[34px] gap-0.5" title={`Libur: ${cellColors.noteText || "Bebas Absensi / Kalender Akademik"}`}>
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-[var(--ui-radius-pill)] bg-rose-200/90 text-rose-900 text-[7px] font-black uppercase tracking-tight shadow-2xs border border-rose-300">
                                          <span>LIBUR</span>
                                        </span>
                                        {Boolean(cellColors.noteText) && (
                                          <span className="text-[7px] font-extrabold text-rose-900 block truncate max-w-[50px] leading-tight text-center" title={cellColors.noteText}>
                                            {cellColors.noteText}
                                          </span>
                                        )}
                                      </div>
                                    ) : ["Sakit", "Izin", "Alpa", "Mutasi", "PraPKL"].includes(dayData.status) || dayData.isPkl || String(dayData.status || '').startsWith("PKL") ? (
                                      <div className="py-1 flex flex-col items-center justify-center min-h-[34px] gap-0.5">
                                        {cellColors.isMesinError && (
                                          <span className="mb-0.5 inline-flex items-center px-1 py-0.2 rounded-[var(--ui-radius-pill)] bg-sky-200/90 text-sky-950 text-[7px] font-black uppercase tracking-tight">
                                            Mesin
                                          </span>
                                        )}
                                        {cellColors.isLupaAbsen && (
                                          <span className="mb-0.5 inline-flex items-center px-1 py-0.2 rounded-[var(--ui-radius-pill)] bg-amber-200/90 text-amber-950 text-[7px] font-black uppercase tracking-tight">
                                            Lupa
                                          </span>
                                        )}
                                        <span className="font-extrabold">{dayData.status === "Mutasi" ? "MUTASI" : dayData.status === "PraPKL" ? "PraPKL" : dayData.isPkl || String(dayData.status || '').startsWith("PKL") ? "PKL" : dayData.status.toUpperCase()}</span>
                                        {Boolean(cellColors.noteText) && !cellColors.isMesinError && !cellColors.isLupaAbsen && (
                                          <span className="inline-flex items-center px-1 py-0.2 rounded-[var(--ui-radius-pill)] bg-white/90 border border-slate-300/80 text-[6.5px] font-black text-slate-800 max-w-[50px] truncate shadow-2xs" title={`Keterangan: ${cellColors.noteText}`}>
                                            <span className="truncate">{cellColors.noteText}</span>
                                          </span>
                                        )}
                                      </div>
                                    ) : (() => {
                                      const inTime = formatAttendanceTime(dayData.in);
                                      const outTime = formatAttendanceTime(dayData.out);
                                      const noteText = cellColors.noteText || '';
                                      const isMissingIn = !inTime && Boolean(outTime);

                                      const titleSegments = [];
                                      if (cellColors.isMesinError) titleSegments.push("Mesin Error / Tidak Terbaca");
                                      if (cellColors.isLupaAbsen) titleSegments.push("Lupa Absen / Lupa Tap");
                                      if (cellColors.isDispensasi) titleSegments.push("Dispensasi");
                                      if (noteText) titleSegments.push(`Catatan: ${noteText}`);
                                      if (isMissingIn) titleSegments.push(`Tidak Absen Pagi (Hanya Pulang: ${outTime})`);
                                      const titleAttr = titleSegments.length > 0 ? titleSegments.join(" | ") : undefined;

                                      if (!inTime && !outTime && noteText) {
                                        return (
                                          <div title={titleAttr} className="py-0.5 px-0.5 flex flex-col items-center justify-center min-h-[34px] w-full gap-0.5">
                                            <span className="inline-flex items-center px-1.5 py-0.2 rounded-[var(--ui-radius-pill)] bg-indigo-100 text-indigo-900 border border-indigo-300 text-[7px] font-black uppercase tracking-tight shadow-2xs">
                                              <span>KET</span>
                                            </span>
                                            <span className="text-[7.5px] font-extrabold text-indigo-950 text-center leading-tight line-clamp-2 max-w-[62px] break-words">
                                              {noteText}
                                            </span>
                                          </div>
                                        );
                                      }

                                      if (!inTime && !outTime) {
                                        return (
                                          <div title={titleAttr} className="flex flex-col items-center py-1">
                                            <div className="text-slate-400 font-semibold text-[8px]">--:--</div>
                                            <div className="border-t border-black/10 my-0.5 w-full"></div>
                                            <div className="text-slate-400 font-semibold text-[8px]">--:--</div>
                                          </div>
                                        );
                                      }

                                      return (
                                        <div title={titleAttr} className="flex flex-col items-center">
                                          {cellColors.isMesinError && (
                                            <div className="mb-0.5 inline-flex items-center justify-center px-1 py-0.2 rounded-[var(--ui-radius-pill)] bg-sky-200/90 text-sky-950 text-[7px] font-black uppercase tracking-tight shadow-2xs">
                                              <span>Mesin Err</span>
                                            </div>
                                          )}
                                          {cellColors.isLupaAbsen && (
                                            <div className="mb-0.5 inline-flex items-center justify-center px-1 py-0.2 rounded-[var(--ui-radius-pill)] bg-amber-200/90 text-amber-950 text-[7px] font-black uppercase tracking-tight shadow-2xs">
                                              <span>Lupa Tap</span>
                                            </div>
                                          )}
                                          {cellColors.isDispensasi && (
                                            <div className="mb-0.5 inline-flex items-center justify-center px-1 py-0.2 rounded-[var(--ui-radius-pill)] bg-teal-200/90 text-teal-950 text-[7px] font-black uppercase tracking-tight shadow-2xs">
                                              <span>Dispen</span>
                                            </div>
                                          )}
                                          {Boolean(noteText) && !cellColors.isMesinError && !cellColors.isLupaAbsen && !cellColors.isDispensasi && (
                                            <div className="mb-0.5 inline-flex items-center justify-center px-1 py-0.2 rounded-[var(--ui-radius-pill)] bg-indigo-100 text-indigo-950 border border-indigo-300 text-[7px] font-black uppercase tracking-tight shadow-2xs max-w-full" title={`Keterangan: ${noteText}`}>
                                              <span className="truncate max-w-[42px]">{noteText}</span>
                                            </div>
                                          )}
                                          {isMissingIn ? (
                                            <div className="text-rose-600 font-extrabold flex items-center justify-center text-[7.5px] leading-tight py-0.5">
                                              <span className="tracking-tight">Tdk Absen</span>
                                            </div>
                                          ) : (
                                            <div>{inTime || '--:--'}</div>
                                          )}
                                          <div className="border-t border-black/10 my-0.5 w-full"></div>
                                          <div className={isMissingIn ? "font-extrabold text-slate-800 text-[9px]" : ""}>{outTime || '--:--'}</div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </td>
                              );
                            })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="bg-slate-50 font-black text-xs border-t-2 border-slate-300">
                  {/* JML HADIR */}
                  <tr className="bg-emerald-100/90 border-b border-emerald-200 text-emerald-950">
                    <td className="px-2.5 py-2 text-center border-r border-emerald-300 text-emerald-300 font-bold text-xs">-</td>
                    <td className="px-4 py-2 sticky left-0 bg-emerald-100 z-10 border-r border-emerald-300 font-black text-[10px] uppercase">TOTAL HADIR (HDR)</td>
                    <td className="px-3 py-2 text-center border-r border-emerald-300 text-emerald-800 font-extrabold text-xs">{filteredData.reduce((acc, s) => acc + (s.total_hadir || 0), 0)}</td>
                    <td className="px-3 py-2 text-center border-r border-emerald-300 text-emerald-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-emerald-300 text-emerald-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-emerald-300 text-emerald-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-emerald-300 text-emerald-300 font-bold">-</td>
                    {daysToRender.map(d => (
                      <td key={d} className="px-1 py-1.5 text-center border-r border-emerald-200/80">
                        {dailyTotals.hadir[d] > 0 ? (
                          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-emerald-600 text-white font-black text-[10px] shadow-xs">
                            {dailyTotals.hadir[d]}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-400">0</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  {/* JML TERLAMBAT */}
                  <tr className="bg-rose-100/90 border-b border-rose-200 text-rose-950">
                    <td className="px-2.5 py-2 text-center border-r border-rose-300 text-rose-300 font-bold text-xs">-</td>
                    <td className="px-4 py-2 sticky left-0 bg-rose-100 z-10 border-r border-rose-300 font-black text-[10px] uppercase">TOTAL TERLAMBAT (TLT)</td>
                    <td className="px-3 py-2 text-center border-r border-rose-300 text-rose-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-rose-300 text-rose-800 font-extrabold text-xs">{filteredData.reduce((acc, s) => acc + (s.total_terlambat || 0), 0)}</td>
                    <td className="px-3 py-2 text-center border-r border-rose-300 text-rose-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-rose-300 text-rose-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-rose-300 text-rose-300 font-bold">-</td>
                    {daysToRender.map(d => (
                      <td key={d} className="px-1 py-1.5 text-center border-r border-rose-200/80">
                        {dailyTotals.terlambat[d] > 0 ? (
                          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-rose-600 text-white font-black text-[10px] shadow-xs">
                            {dailyTotals.terlambat[d]}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-rose-300">0</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  {/* JML IZIN */}
                  <tr className="bg-indigo-100/90 border-b border-indigo-200 text-indigo-950">
                    <td className="px-2.5 py-2 text-center border-r border-indigo-300 text-indigo-300 font-bold text-xs">-</td>
                    <td className="px-4 py-2 sticky left-0 bg-indigo-100 z-10 border-r border-indigo-300 font-black text-[10px] uppercase">TOTAL IZIN (IZN)</td>
                    <td className="px-3 py-2 text-center border-r border-indigo-300 text-indigo-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-indigo-300 text-indigo-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-indigo-300 text-indigo-800 font-extrabold text-xs">{filteredData.reduce((acc, s) => acc + (s.total_izin || 0), 0)}</td>
                    <td className="px-3 py-2 text-center border-r border-indigo-300 text-indigo-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-indigo-300 text-indigo-300 font-bold">-</td>
                    {daysToRender.map(d => (
                      <td key={d} className="px-1 py-1.5 text-center border-r border-indigo-200/80">
                        {dailyTotals.izin[d] > 0 ? (
                          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-[var(--ui-primary)] text-white font-black text-[10px] shadow-xs">
                            {dailyTotals.izin[d]}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-indigo-300">0</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  {/* JML SAKIT */}
                  <tr className="bg-amber-100/90 border-b border-amber-200 text-amber-950">
                    <td className="px-2.5 py-2 text-center border-r border-amber-300 text-amber-300 font-bold text-xs">-</td>
                    <td className="px-4 py-2 sticky left-0 bg-amber-100 z-10 border-r border-amber-300 font-black text-[10px] uppercase">TOTAL SAKIT (SKT)</td>
                    <td className="px-3 py-2 text-center border-r border-amber-300 text-amber-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-amber-300 text-amber-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-amber-300 text-amber-300 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-amber-300 text-amber-800 font-extrabold text-xs">{filteredData.reduce((acc, s) => acc + (s.total_sakit || 0), 0)}</td>
                    <td className="px-3 py-2 text-center border-r border-amber-300 text-amber-300 font-bold">-</td>
                    {daysToRender.map(d => (
                      <td key={d} className="px-1 py-1.5 text-center border-r border-amber-200/80">
                        {dailyTotals.sakit[d] > 0 ? (
                          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-amber-500 text-white font-black text-[10px] shadow-xs">
                            {dailyTotals.sakit[d]}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-400">0</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  {/* JML ALPA */}
                  <tr className="bg-slate-900 text-white border-b border-slate-800">
                    <td className="px-2.5 py-2 text-center border-r border-slate-700 text-slate-500 font-bold text-xs">-</td>
                    <td className="px-4 py-2 sticky left-0 bg-slate-900 z-10 border-r border-slate-700 font-black text-[10px] uppercase text-white">TOTAL ALPA (ALP)</td>
                    <td className="px-3 py-2 text-center border-r border-slate-700 text-slate-500 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-slate-700 text-slate-500 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-slate-700 text-slate-500 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-slate-700 text-slate-500 font-bold">-</td>
                    <td className="px-3 py-2 text-center border-r border-slate-700 text-rose-400 font-black text-xs">{filteredData.reduce((acc, s) => acc + (s.total_alpa || 0), 0)}</td>
                    {daysToRender.map(d => (
                      <td key={d} className="px-1 py-1.5 text-center border-r border-slate-800">
                        {dailyTotals.alpa[d] > 0 ? (
                          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-rose-600 text-white font-black text-[10px] shadow-xs">
                            {dailyTotals.alpa[d]}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-600">0</span>
                        )}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>

            <TablePagination
              currentPage={currentPage}
              totalPages={mobileViewMode === 'card' && isCurrentMonthYear && todayCardFilter !== 'all' ? cardTotalPages : totalPages}
              totalItems={mobileViewMode === 'card' && isCurrentMonthYear && todayCardFilter !== 'all' ? activeDisplayData.length : filteredData.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={(val) => { setItemsPerPage(val); setCurrentPage(1); }}
            />

            {/* Legenda Indikator Matriks Kehadiran */}
            <div className="mt-3.5 p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-[var(--ui-radius-card)] flex flex-col gap-2.5 text-xs shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-slate-200/70">
                <div className="flex items-center gap-1.5 font-black uppercase text-slate-500 text-[10px] tracking-wider shrink-0">
                  <Info size={13} className="text-slate-400" />
                  <span>Keterangan Tanda &amp; Warna Sel Matriks Kehadiran:</span>
                </div>
                <span className="text-[10px] text-slate-400 font-medium">Klik pada sel siswa untuk memasukkan izin, sakit, dinas, atau catatan khusus</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Presensi Utama */}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#DCFCE7] text-[#166534] font-bold text-[10px] border border-[#166534]/20 shadow-2xs">
                  <Check size={11} strokeWidth={2.6} className="shrink-0" /> Hadir Normal
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#FFEDD5] text-[#9A3412] font-bold text-[10px] border border-[#9A3412]/20 shadow-2xs">
                  <Clock size={11} strokeWidth={2.5} className="shrink-0" /> Terlambat (TLT)
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#DBEAFE] text-[#1E40AF] font-bold text-[10px] border border-[#1E40AF]/20 shadow-2xs">
                  <Mail size={11} strokeWidth={2.5} className="shrink-0" /> Izin (IZN)
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#FEF9C3] text-[#854D0E] font-bold text-[10px] border border-[#854D0E]/20 shadow-2xs">
                  <PlusCircle size={11} strokeWidth={2.5} className="shrink-0" /> Sakit (SKT)
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#FEE2E2] text-[#991B1B] font-bold text-[10px] border border-[#991B1B]/20 shadow-2xs">
                  <X size={11} strokeWidth={2.6} className="shrink-0" /> Alpa (ALP)
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#F3E8FF] text-[#6B21A8] font-bold text-[10px] border border-[#6B21A8]/20 shadow-2xs">
                  <Calendar size={11} strokeWidth={2.5} className="shrink-0" /> Libur Kalender Akademik
                </span>

                {showAllLegend && (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#EADACB] text-[#633B24] font-bold text-[10px] border border-[#633B24]/20 shadow-2xs">
                      <Sunrise size={11} strokeWidth={2.5} className="shrink-0" /> Tdk Absen Pagi
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#F4E8D0] text-[#5C4423] font-bold text-[10px] border border-[#5C4423]/20 shadow-2xs">
                      <BookOpen size={11} strokeWidth={2.5} className="shrink-0" /> PraPKL
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#DFF4FF] text-[#075985] font-bold text-[10px] border border-[#075985]/20 shadow-2xs">
                      <Briefcase size={11} strokeWidth={2.5} className="shrink-0" /> PKL
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#FAE8FF] text-[#86198F] font-bold text-[10px] border border-[#86198F]/20 shadow-2xs">
                      <Zap size={11} strokeWidth={2.5} className="shrink-0" /> Mesin Error
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#FCE7F3] text-[#9D174D] font-bold text-[10px] border border-[#9D174D]/20 shadow-2xs">
                      <Bell size={11} strokeWidth={2.5} className="shrink-0" /> Lupa Absen
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#E0E7FF] text-[#3730A3] font-bold text-[10px] border border-[#3730A3]/20 shadow-2xs">
                      <FileText size={11} strokeWidth={2.5} className="shrink-0" /> Catatan Khusus
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#CCFBF1] text-[#115E59] font-bold text-[10px] border border-[#115E59]/20 shadow-2xs">
                      <FileCheck size={11} strokeWidth={2.5} className="shrink-0" /> Hadir + Ket
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#F1F5F9] text-[#475569] font-bold text-[10px] border border-[#475569]/20 shadow-2xs">
                      <Minus size={11} strokeWidth={2.5} className="shrink-0" /> Kosong (-)
                    </span>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowAllLegend((prev) => !prev)}
                  className="inline-flex items-center px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-white hover:bg-[#f7f7f7] text-[#777777] hover:text-[#4b4b4b] font-bold text-[10px] border border-[#e5e5e5] cursor-pointer transition-colors"
                >
                  {showAllLegend ? 'Ringkas' : '+8 Lainnya'}
                </button>
              </div>
            </div>
          </div>

          {/* Input Ketidakhadiran Modal */}
          {selectedCell && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
              <div className="bg-white rounded-[var(--ui-radius-card)] shadow-sm max-w-sm w-full overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between p-4 border-b border-slate-100">
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Input Ketidakhadiran</h3>
                  <Button variant="outline"
                    type="button"
                    onClick={() => setSelectedCell(null)}

                  >
                    <X size={16} /></Button>
                </div>

                <form onSubmit={handleCellSubmit} className="p-4 space-y-4">
                  {selectedCell?.isMissingIn && (
                    <div className="bg-orange-50 border border-orange-200 rounded-[var(--ui-radius-small)] p-2.5 flex items-start gap-2 text-orange-950 text-xs shadow-xs">
                      <AlertTriangle size={15} className="shrink-0 mt-0.5 text-orange-600" />
                      <div>
                        <p className="font-black text-orange-900">Catatan: Tidak Absen Pagi</p>
                        <p className="text-[11px] text-orange-800 mt-0.5">
                          Siswa tercatat hadir hanya saat absen pulang ({selectedCell.outTime || '--:--'}) tanpa melakukan scan masuk pagi.
                        </p>
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Nama Siswa</label>
                    <div className="text-xs font-black text-slate-800">{selectedCell.name} ({selectedCell.nis})</div>
                  </div>

                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Tanggal</label>
                    <div className="text-xs font-black text-slate-800">
                      {String(selectedCell.day).padStart(2, '0')} / {String(filter.month).padStart(2, '0')} / {filter.year}
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Status Kehadiran</label>
                    <UISelect
                      value={permissionForm.status}
                      onChange={(e) => setPermissionForm({ ...permissionForm, status: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-[var(--ui-radius-small)] text-xs font-black focus:outline-[var(--ui-primary)]"
                    >
                      <option value="Hadir">Hadir (Tepat Waktu / Hadir di Kelas)</option>
                      <option value="Sakit">Sakit</option>
                      <option value="Izin">Izin</option>
                      <option value="PraPKL">PraPKL</option>
                      <option value="PKL">PKL (Sedang PKL / Magang)</option>
                      <option value="Terlambat">Terlambat (Tetap Masuk)</option>
                      <option value="Alpa">Alpa (Tanpa Keterangan)</option>
                    </UISelect>
                  </div>

                  {["Sakit", "Izin", "Terlambat", "PraPKL", "PKL"].includes(permissionForm.status) && (
                    <div>
                      <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">
                        Upload Surat / Bukti (Gambar)
                      </label>
                      {permissionForm.gdriveUrl && !permissionForm.replaceImage ? (
                        <div className="bg-slate-50 p-2.5 border border-slate-200 rounded-[var(--ui-radius-small)] text-center">
                          <button type="button" onClick={() => setShowPermissionPreviewModal(true)} className="w-full bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border border-indigo-200 font-bold px-3 py-2 rounded-[var(--ui-radius-small)] transition-all cursor-pointer text-xs flex justify-center items-center gap-2">
                            <Eye size={14} /> Lihat Surat / Foto
                          </button>
                        </div>
                      ) : (
                        <>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleFileChange}
                            className="w-full bg-slate-50 border border-slate-200 p-2 rounded-[var(--ui-radius-small)] text-xs font-semibold"
                          />
                          {permissionForm.fileData && (
                            <div className="inline-flex items-center gap-1 text-[9px] text-emerald-600 font-bold mt-1">
                              <CheckCircle2 size={11} className="shrink-0 text-emerald-600" />
                              <span>Gambar siap diupload ({permissionForm.fileSizeKB} KB)</span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block">Keterangan / Catatan Absen</label>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] text-slate-400 font-bold">Pilih Cepat Catatan:</span>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => setIsManageNotesOpen(true)}
                            className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-600 hover:text-amber-700 bg-amber-50 hover:bg-amber-100 px-1.5 py-0.5 rounded-[var(--ui-radius-small)] border border-amber-200 cursor-pointer shadow-2xs"
                            title="Kelola Pilihan Catatan & Kegiatan (Super Admin)"
                          >
                            <Settings2 size={10} />
                            <span>Kelola Pilihan</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Preset Quick Note Chips */}
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {studentNotes.map((note) => {
                        const toneClass = getNoteChipClass(note.color);
                        return (
                          <button
                            key={note.id || note.label}
                            type="button"
                            onClick={() => setPermissionForm(prev => ({
                              ...prev,
                              keterangan: note.keterangan || note.label,
                              status: note.status && (prev.status === "Alpa" || !prev.status) ? note.status : prev.status
                            }))}
                            className={`px-2 py-1 text-[10px] font-black rounded-[var(--ui-radius-pill)] border transition-all flex items-center gap-1 shadow-2xs cursor-pointer ${toneClass}`}
                          >
                            {note.category === 'kegiatan' ? <Award size={10} className="shrink-0" /> : <Zap size={10} className="shrink-0" />}
                            <span>{note.label}</span>
                          </button>
                        );
                      })}
                      {permissionForm.keterangan && (
                        <button
                          type="button"
                          onClick={() => setPermissionForm(prev => ({ ...prev, keterangan: "" }))}
                          className="px-2 py-1 text-[10px] font-bold rounded-[var(--ui-radius-pill)] text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <X size={10} className="text-rose-500" /> Kosongkan
                        </button>
                      )}
                    </div>

                    <textarea
                      required
                      rows={3}
                      value={permissionForm.keterangan}
                      onChange={(e) => setPermissionForm({ ...permissionForm, keterangan: e.target.value })}
                      placeholder="Tulis catatan (misal: Mesin error tidak terbaca, siswa hadir di kelas)..."
                      className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-[var(--ui-primary)]"
                    />
                  </div>

                  <div className="text-[9px] font-bold text-amber-600 bg-amber-50 p-2.5 rounded-[var(--ui-radius-small)] border border-amber-100 leading-normal flex items-start gap-1.5">
                    <AlertTriangle size={13} className="shrink-0 text-amber-600 mt-0.5" />
                    <span>Catatan: Pengajuan ketidakhadiran dari halaman ini memerlukan persetujuan dari Tata Usaha atau Kesiswaan sebelum aktif di laporan rekapitulasi.</span>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <Button variant="outline"
                      type="button"
                      onClick={() => setSelectedCell(null)}
                      disabled={isSubmittingCell}

                    >
                      Batal</Button>
                    <Button variant="outline"
                      type="submit"
                      disabled={isSubmittingCell}
                    >{isSubmittingCell ? "Menyimpan..." : "Simpan Pengajuan"}</Button>
                  </div>
                </form>
              </div>
            </div>
          )}
          {/* Modal Preview Surat / Foto */}
          {showPermissionPreviewModal && (
            <Modal isOpen={true} onClose={() => setShowPermissionPreviewModal(false)} title="Lihat Surat / Bukti" maxWidth="max-w-md">
              <div className="p-2 flex flex-col gap-4">
                <div className="bg-slate-900/90 rounded-[var(--ui-radius-card)] p-4 min-h-[250px] flex flex-col items-center justify-center relative overflow-hidden border border-slate-700">
                  {(permissionForm.gdriveUrl && !permissionForm.gdriveUrl.startsWith('data:image/')) ? (
                    <div className="text-center">
                      <p className="text-sm font-bold text-white mb-3">Dokumen tersimpan di Google Drive</p>
                      <a href={permissionForm.gdriveUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 px-4 rounded-[var(--ui-radius-small)] shadow-sm transition-colors">
                        <ExternalLink size={16} /> Buka Link Foto/Surat
                      </a>
                    </div>
                  ) : permissionForm.gdriveUrl?.startsWith('data:image/') ? (
                    <img src={permissionForm.gdriveUrl} alt="Bukti" className="max-h-[380px] w-auto max-w-full object-contain rounded-[var(--ui-radius-small)] shadow-xs border border-slate-700" />
                  ) : (
                    <p className="text-slate-400 font-medium text-sm">Tidak ada foto.</p>
                  )}
                </div>

                <div className="flex justify-between items-center gap-3 pt-4 border-t border-slate-100">
                  <Button type="button" variant="outline" className="text-xs text-rose-600 hover:bg-rose-50 border-rose-200" onClick={() => {
                    setPermissionForm({...permissionForm, replaceImage: true, gdriveUrl: null});
                    setShowPermissionPreviewModal(false);
                  }}>
                    Ganti Foto/Berkas
                  </Button>
                  <Button type="button" onClick={() => setShowPermissionPreviewModal(false)}>
                    Tutup
                  </Button>
                </div>
              </div>
            </Modal>
          )}
      {/* Modal Detail Siswa Bulanan (Revamped: 7-Kolom Kalender & Riwayat Harian) */}
      {selectedStudentDetail && (() => {
        // Kalender 7-kolom (Senin s/d Minggu)
        const firstDayIndex = new Date(filter.year, filter.month - 1, 1).getDay();
        const startPadding = (firstDayIndex + 6) % 7;
        const paddingSlots = Array(startPadding).fill(null);
        const dayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);
        const calendarGrid = [...paddingSlots, ...dayNumbers];

        const getModalDayDetails = (dayNum) => {
          if (!dayNum) return null;
          const dateObj = new Date(filter.year, filter.month - 1, dayNum);
          const dateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const dayIndex = dateObj.getDay();
          const isWeekend = dayIndex === 0 || dayIndex === 6;
          const dayName = dateObj.toLocaleDateString('id-ID', { weekday: 'long' });
          const holidayInfo = getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, selectedStudentDetail.class_name);
          const isHoliday = Boolean(holidayInfo) || selectedStudentDetail.days?.[dayNum]?.isHoliday;
          const dayData = selectedStudentDetail.days?.[dayNum];
          const inTime = formatAttendanceTime(dayData?.in);
          const outTime = formatAttendanceTime(dayData?.out);
          const status = String(dayData?.status || dayData?.in || '').trim();
          const isLate = dayData?.isLate || status === 'Terlambat';
          const note = dayData?.note || holidayInfo?.reason || '';

          let type = 'empty';
          let label = '-';
          let badgeColor = 'bg-slate-100 text-slate-500 border-slate-200';
          let dotColor = 'bg-slate-300';
          let bgCell = 'bg-slate-50/70 border-slate-200/70 text-slate-400';

          if (isHoliday) {
            type = 'holiday';
            label = holidayInfo?.reason || 'Libur Kalender';
            badgeColor = 'bg-rose-100 text-rose-800 border-rose-200';
            dotColor = 'bg-rose-500';
            bgCell = 'bg-rose-50 text-rose-800 border-rose-200';
          } else if (isWeekend && !inTime && !outTime) {
            type = 'weekend';
            label = dayIndex === 0 ? 'Libur Akhir Pekan (Minggu)' : 'Libur Akhir Pekan (Sabtu)';
            badgeColor = 'bg-slate-100 text-slate-600 border-slate-200';
            dotColor = 'bg-slate-300';
            bgCell = 'bg-slate-100/70 text-slate-400 border-slate-200/60';
          } else if (status === 'Sakit') {
            type = 'sakit';
            label = 'Sakit';
            badgeColor = 'bg-sky-50 text-sky-800 border-sky-200';
            dotColor = 'bg-sky-500';
            bgCell = 'bg-sky-50 text-sky-800 border-sky-200';
          } else if (status === 'Izin') {
            type = 'izin';
            label = 'Izin';
            badgeColor = 'bg-indigo-50 text-indigo-800 border-indigo-200';
            dotColor = 'bg-indigo-500';
            bgCell = 'bg-indigo-50 text-indigo-800 border-indigo-200';
          } else if (status === 'Dispensasi' || String(note).toLowerCase().includes('dispensasi')) {
            type = 'dispensasi';
            label = 'Dispensasi';
            badgeColor = 'bg-teal-50 text-teal-800 border-teal-200';
            dotColor = 'bg-teal-500';
            bgCell = 'bg-teal-50 text-teal-800 border-teal-200';
          } else if (status === 'PKL' || status === 'PraPKL' || dayData?.isPkl) {
            type = 'pkl';
            label = status === 'PraPKL' ? 'Pra-PKL' : 'PKL';
            badgeColor = 'bg-teal-50 text-teal-800 border-teal-200';
            dotColor = 'bg-teal-500';
            bgCell = 'bg-teal-50 text-teal-800 border-teal-200';
          } else if (status === 'Alpa' || dayData?.in === 'Alpa') {
            type = 'alpa';
            label = 'Alpa (Tidak Hadir)';
            badgeColor = 'bg-rose-50 text-rose-700 border-rose-200';
            dotColor = 'bg-rose-500';
            bgCell = 'bg-rose-50 text-rose-700 border-rose-200';
          } else if (isLate) {
            type = 'terlambat';
            label = inTime ? `Telat (${inTime} WIB)` : 'Terlambat';
            badgeColor = 'bg-amber-50 text-amber-800 border-amber-300';
            dotColor = 'bg-amber-500';
            bgCell = 'bg-amber-50 text-amber-800 border-amber-300';
          } else if (inTime || status === 'Hadir') {
            type = 'hadir';
            label = inTime ? `Hadir (${inTime} WIB)` : 'Hadir Tepat';
            badgeColor = 'bg-emerald-50 text-emerald-800 border-emerald-200';
            dotColor = 'bg-emerald-500';
            bgCell = 'bg-emerald-50 text-emerald-800 border-emerald-200';
          } else if (!inTime && outTime) {
            type = 'terlambat';
            label = `Pulang Saja (${outTime} WIB)`;
            badgeColor = 'bg-orange-50 text-orange-800 border-orange-200';
            dotColor = 'bg-orange-500';
            bgCell = 'bg-orange-50 text-orange-800 border-orange-200';
          }

          return {
            dayNum,
            dateStr,
            dayName,
            isWeekend,
            isHoliday,
            holidayInfo,
            dayData,
            inTime,
            outTime,
            status,
            isLate,
            note,
            type,
            label,
            badgeColor,
            dotColor,
            bgCell
          };
        };

        const activeDayInfo = getModalDayDetails(selectedDayInModal);

        return (
          <Modal
            isOpen={Boolean(selectedStudentDetail)}
            onClose={() => { setSelectedStudentDetail(null); setSelectedDayInModal(null); }}
            title="Rekap Kehadiran Siswa"
            maxWidth="max-w-lg"
          >
            <div className="p-3 sm:p-4 flex flex-col gap-3">
              {/* Profile Card Siswa */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-200/80 flex items-center justify-center font-black text-sm shrink-0 shadow-2xs">
                    {selectedStudentDetail.name?.charAt(0).toUpperCase() || 'S'}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                      {selectedStudentDetail.name}
                    </h3>
                    <p className="text-[10px] sm:text-xs font-semibold text-slate-500 mt-0.5 truncate">
                      {selectedStudentDetail.class_name || 'Tanpa Kelas'} {selectedStudentDetail.nis ? `• NIS ${selectedStudentDetail.nis}` : ''}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[8.5px] font-black uppercase text-slate-400 tracking-wider block">Periode</span>
                  <span className="text-xs font-black text-slate-800">
                    {monthOptions.find(m => m.value === filter.month)?.label || `Bulan ${filter.month}`} {filter.year}
                  </span>
                </div>
              </div>

              {/* 5 KPI Summary Badges */}
              <div className="grid grid-cols-5 gap-1.5">
                <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl py-1.5 px-1 text-center shadow-2xs">
                  <span className="text-[8px] font-black uppercase tracking-wider text-emerald-700 block">Hadir</span>
                  <span className="text-sm font-black text-emerald-900">{selectedStudentDetail.total_hadir || 0}</span>
                </div>
                <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl py-1.5 px-1 text-center shadow-2xs">
                  <span className="text-[8px] font-black uppercase tracking-wider text-amber-700 block">Telat</span>
                  <span className="text-sm font-black text-amber-900">{selectedStudentDetail.total_terlambat || 0}</span>
                </div>
                <div className="bg-indigo-50/80 border border-indigo-200/80 rounded-xl py-1.5 px-1 text-center shadow-2xs">
                  <span className="text-[8px] font-black uppercase tracking-wider text-indigo-700 block">Izin</span>
                  <span className="text-sm font-black text-indigo-900">{selectedStudentDetail.total_izin || 0}</span>
                </div>
                <div className="bg-sky-50/80 border border-sky-200/80 rounded-xl py-1.5 px-1 text-center shadow-2xs">
                  <span className="text-[8px] font-black uppercase tracking-wider text-sky-700 block">Sakit</span>
                  <span className="text-sm font-black text-sky-900">{selectedStudentDetail.total_sakit || 0}</span>
                </div>
                <div className="bg-rose-50/80 border border-rose-200/80 rounded-xl py-1.5 px-1 text-center shadow-2xs">
                  <span className="text-[8px] font-black uppercase tracking-wider text-rose-700 block">Alpa</span>
                  <span className="text-sm font-black text-rose-900">{selectedStudentDetail.total_alpa || 0}</span>
                </div>
              </div>

              {/* Alert Peringatan SP jika siswa menerima SP */}
              {(() => {
                const spInfo = getStudentSpInfo(selectedStudentDetail?.nis);
                const totalPoin = studentViolations.reduce((sum, v) => sum + (parseInt(v.poin) || 0), 0);
                if (spInfo || totalPoin >= 75) {
                  return (
                    <div 
                      onClick={() => setDetailModalTab('sp_violations')}
                      className="p-2.5 rounded-xl bg-rose-50/90 border border-rose-200/90 text-rose-900 flex items-center justify-between gap-2 shadow-2xs cursor-pointer hover:bg-rose-100/80 transition-all"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ShieldAlert size={16} className="text-rose-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[11px] font-black truncate block">
                            {spInfo ? `Peringatan: Siswa Menerima ${spInfo.letter_type || 'SP'}` : `Peringatan: Akumulasi ${totalPoin} Poin (Ambang Batas SP 1)`}
                          </span>
                          <span className="text-[9.5px] font-semibold text-rose-700 truncate block">
                            {spInfo ? `No. Surat: ${spInfo.letter_no || '-'} • Alasan: ${spInfo.reason || 'Pelanggaran Kedisiplinan'}` : 'Klik untuk melihat rincian pelanggaran yang diterima siswa.'}
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-rose-600 text-white text-[9.5px] font-black uppercase shrink-0">
                        Lihat SP
                      </span>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Segmented View Switcher: Kalender vs Riwayat vs Detail SP */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <span className="text-xs font-black text-slate-800">
                  {detailModalTab === 'calendar' ? 'Kalender Presensi Siswa' : detailModalTab === 'sp_violations' ? 'Detail SP & Pelanggaran' : 'Riwayat Harian Siswa'}
                </span>

                <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setDetailModalTab('calendar')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                      detailModalTab === 'calendar' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Calendar size={11} strokeWidth={2.4} />
                    <span>Kalender</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailModalTab('list')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                      detailModalTab === 'list' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <FileText size={11} strokeWidth={2.4} />
                    <span>Riwayat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailModalTab('sp_violations')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                      detailModalTab === 'sp_violations' ? 'bg-white text-rose-800 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ShieldAlert size={11} strokeWidth={2.4} className={getStudentSpInfo(selectedStudentDetail?.nis) ? 'text-rose-600' : 'text-slate-400'} />
                    <span>Detail SP</span>
                    {(getStudentSpInfo(selectedStudentDetail?.nis) || studentViolations.length > 0) && (
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* Tab Content 1: Kalender 7-Kolom */}
              {detailModalTab === 'calendar' && (
                <div className="flex flex-col gap-2.5 animate-in fade-in duration-200">
                  {/* Calendar 7 Header Columns */}
                  <div className="bg-white border border-slate-200/80 rounded-xl p-2.5 shadow-2xs">
                    <div className="grid grid-cols-7 gap-1 text-center font-black text-[10px] uppercase text-slate-400 pb-1.5 mb-1.5 border-b border-slate-100">
                      <span>Sen</span>
                      <span>Sel</span>
                      <span>Rab</span>
                      <span>Kam</span>
                      <span>Jum</span>
                      <span className="text-rose-400">Sab</span>
                      <span className="text-rose-400">Min</span>
                    </div>

                    {/* 7-Kolom Calendar Grid */}
                    <div className="grid grid-cols-7 gap-1">
                      {calendarGrid.map((dayNum, i) => {
                        if (!dayNum) {
                          return <div key={`pad-${i}`} className="h-10 rounded-lg bg-slate-50/40 border border-transparent" />;
                        }

                        const dInfo = getModalDayDetails(dayNum);
                        const isSelected = selectedDayInModal === dayNum;
                        const isToday = isCurrentMonthYear && dayNum === todayNum;

                        return (
                          <button
                            key={dayNum}
                            type="button"
                            onClick={() => setSelectedDayInModal(dayNum)}
                            className={`h-10 sm:h-11 rounded-xl border flex flex-col items-center justify-between p-1 transition-all cursor-pointer relative ${
                              isSelected
                                ? `ring-2 ring-emerald-500 shadow-xs z-10 font-black ${dInfo.bgCell}`
                                : `${dInfo.bgCell} hover:opacity-80 active:scale-95`
                            }`}
                          >
                            <div className="flex items-center justify-center w-full">
                              <span className={`text-[11px] leading-tight ${
                                isToday ? 'font-black text-emerald-950 underline decoration-emerald-500 decoration-2' :
                                dInfo.isWeekend ? 'font-bold text-slate-400' : 'font-extrabold'
                              }`}>
                                {dayNum}
                              </span>
                            </div>

                            <div className="flex items-center justify-center w-full pb-0.5">
                              <span className={`w-1.5 h-1.5 rounded-full ${dInfo.dotColor}`} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Hero Selected Day Card */}
                  {activeDayInfo && (
                    <div className={`p-3 rounded-xl border transition-all shadow-2xs ${
                      activeDayInfo.type === 'hadir' ? 'bg-emerald-50/60 border-emerald-200' :
                      activeDayInfo.type === 'terlambat' ? 'bg-amber-50/60 border-amber-300' :
                      activeDayInfo.type === 'sakit' ? 'bg-sky-50/60 border-sky-200' :
                      activeDayInfo.type === 'izin' ? 'bg-indigo-50/60 border-indigo-200' :
                      activeDayInfo.type === 'alpa' ? 'bg-rose-50/60 border-rose-200' :
                      activeDayInfo.type === 'holiday' ? 'bg-rose-50/60 border-rose-200' :
                      'bg-slate-50 border-slate-200'
                    }`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                              {activeDayInfo.dayName}, {activeDayInfo.dayNum} {monthOptions.find(m => m.value === filter.month)?.label || ''} {filter.year}
                            </span>
                            {isCurrentMonthYear && activeDayInfo.dayNum === todayNum && (
                              <span className="px-1.5 py-0.2 rounded text-[7.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                                HARI INI
                              </span>
                            )}
                          </div>
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">
                            {activeDayInfo.type === 'hadir' ? 'Hadir Tepat Waktu' :
                             activeDayInfo.type === 'terlambat' ? 'Terlambat Masuk' :
                             activeDayInfo.type === 'sakit' ? 'Sakit (Ada Keterangan)' :
                             activeDayInfo.type === 'izin' ? 'Izin (Ada Keterangan)' :
                             activeDayInfo.type === 'alpa' ? 'Alpa / Tidak Hadir' :
                             activeDayInfo.type === 'weekend' ? activeDayInfo.label :
                             activeDayInfo.type === 'holiday' ? `Libur: ${activeDayInfo.label}` :
                             'Bebas Absensi / Belum Ada Data'}
                          </h4>
                        </div>

                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border shrink-0 ${activeDayInfo.badgeColor}`}>
                          {activeDayInfo.label}
                        </span>
                      </div>

                      {/* Detail Jam Masuk & Pulang */}
                      {(activeDayInfo.inTime || activeDayInfo.outTime || activeDayInfo.note) && (
                        <div className="mt-2 pt-2 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                          <div className="flex items-center gap-3 text-slate-600 font-semibold">
                            {activeDayInfo.inTime && (
                              <span className="flex items-center gap-1">
                                <Clock size={11} className="text-emerald-600" />
                                <span>Masuk: <strong className="text-slate-800 font-black">{activeDayInfo.inTime} WIB</strong></span>
                              </span>
                            )}
                            {activeDayInfo.outTime && (
                              <span className="flex items-center gap-1">
                                <Clock size={11} className="text-slate-500" />
                                <span>Pulang: <strong className="text-slate-800 font-black">{activeDayInfo.outTime} WIB</strong></span>
                              </span>
                            )}
                          </div>
                          {activeDayInfo.note && (
                            <p className="text-[10px] text-slate-500 italic">
                              Ket: {activeDayInfo.note}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Tombol Ubah / Input Surat */}
                      {user?.role !== "siswa" && !activeDayInfo.isWeekend && (
                        <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              const student = selectedStudentDetail;
                              const day = activeDayInfo.dayNum;
                              setSelectedStudentDetail(null);
                              handleCellClick(student, day);
                            }}
                            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
                          >
                            <Edit2 size={12} />
                            <span>Ubah Status / Input Surat</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Tab Content 2: Riwayat Harian (Timeline List) */}
              {detailModalTab === 'list' && (
                <div className="flex flex-col gap-2 animate-in fade-in duration-200">
                  {/* Filter Status Chips inside Modal */}
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                    {[
                      { id: 'all', label: 'Semua Hari' },
                      { id: 'hadir', label: 'Hadir' },
                      { id: 'terlambat', label: 'Telat' },
                      { id: 'absen', label: 'Alpa / Izin / Sakit' },
                      { id: 'libur', label: 'Libur / Weekend' }
                    ].map(fTab => (
                      <button
                        key={fTab.id}
                        type="button"
                        onClick={() => setHistoryFilterType(fTab.id)}
                        className={`px-2.5 py-1 rounded-lg text-[9.5px] font-black border transition-all shrink-0 cursor-pointer ${
                          historyFilterType === fTab.id
                            ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {fTab.label}
                      </button>
                    ))}
                  </div>

                  {/* List Container */}
                  <div className="space-y-1.5 max-h-[300px] overflow-y-auto no-scrollbar pr-0.5">
                    {Array.from({ length: daysInMonth }, (_, i) => daysInMonth - i)
                      .filter(dayNum => {
                        if (historyFilterType === 'all') return true;
                        const info = getModalDayDetails(dayNum);
                        if (historyFilterType === 'hadir') return info.type === 'hadir';
                        if (historyFilterType === 'terlambat') return info.type === 'terlambat';
                        if (historyFilterType === 'absen') return info.type === 'alpa' || info.type === 'sakit' || info.type === 'izin' || info.type === 'dispensasi';
                        if (historyFilterType === 'libur') return info.type === 'weekend' || info.type === 'holiday';
                        return true;
                      })
                      .map(dayNum => {
                        const info = getModalDayDetails(dayNum);
                        const isToday = isCurrentMonthYear && dayNum === todayNum;

                        return (
                          <div
                            key={dayNum}
                            className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition-all shadow-2xs ${
                              info.type === 'hadir' ? 'bg-white border-emerald-200/80 hover:border-emerald-300' :
                              info.type === 'terlambat' ? 'bg-amber-50/20 border-amber-200/80 hover:border-amber-300' :
                              info.type === 'sakit' ? 'bg-sky-50/20 border-sky-200/80 hover:border-sky-300' :
                              info.type === 'izin' ? 'bg-indigo-50/20 border-indigo-200/80 hover:border-indigo-300' :
                              info.type === 'alpa' ? 'bg-rose-50/20 border-rose-200/80 hover:border-rose-300' :
                              'bg-slate-50/80 border-slate-200/80 text-slate-500'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`w-9 h-9 rounded-lg border flex flex-col items-center justify-center shrink-0 ${
                                isToday ? 'bg-emerald-600 text-white border-emerald-600 font-black' :
                                info.isWeekend ? 'bg-slate-100 text-slate-500 border-slate-200' :
                                info.type === 'hadir' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                                info.type === 'terlambat' ? 'bg-amber-50 text-amber-800 border-amber-200' :
                                info.type === 'alpa' ? 'bg-rose-50 text-rose-800 border-rose-200' :
                                'bg-slate-100 text-slate-700 border-slate-200'
                              }`}>
                                <span className="text-[11px] font-black leading-none">{dayNum}</span>
                                <span className="text-[7.5px] uppercase font-bold tracking-tight mt-0.5">
                                  {info.dayName.slice(0, 3)}
                                </span>
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`px-2 py-0.2 rounded-full text-[9px] font-black border ${info.badgeColor}`}>
                                    {info.label}
                                  </span>
                                  {isToday && (
                                    <span className="px-1.5 py-0.2 rounded text-[7.5px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                                      HARI INI
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500 font-medium truncate">
                                  {info.inTime && <span>Masuk: <strong className="text-slate-700">{info.inTime}</strong></span>}
                                  {info.outTime && <span>• Pulang: <strong className="text-slate-700">{info.outTime}</strong></span>}
                                  {info.note && <span className="italic truncate">({info.note})</span>}
                                  {!info.inTime && !info.outTime && !info.note && (
                                    <span>{info.isWeekend ? 'Akhir Pekan' : info.isHoliday ? 'Bebas KBM' : 'Tanpa data scan'}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {user?.role !== "siswa" && !info.isWeekend && (
                              <button
                                type="button"
                                onClick={() => {
                                  const s = selectedStudentDetail;
                                  setSelectedStudentDetail(null);
                                  handleCellClick(s, dayNum);
                                }}
                                className="px-2 py-1 text-[10px] font-black text-slate-700 hover:text-emerald-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shrink-0 shadow-2xs transition-all cursor-pointer active:scale-95"
                                title="Ubah data kehadiran"
                              >
                                Ubah &rsaquo;
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Tab Content 3: Detail SP & Riwayat Pelanggaran Siswa */}
              {detailModalTab === 'sp_violations' && (
                <div className="flex flex-col gap-3 animate-in fade-in duration-200">
                  {/* Status SP Banner / Summary */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                    <div>
                      <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Status Kedisiplinan Siswa</span>
                      <h4 className="text-xs sm:text-sm font-black text-slate-800 mt-0.5">
                        {selectedStudentSpLetters.length > 0
                          ? `Siswa Memiliki ${selectedStudentSpLetters.length} Surat Peringatan (SP)`
                          : 'Tidak Ada Surat Peringatan Resmi Aktif'}
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-rose-50 text-rose-800 border border-rose-200 font-black text-xs shadow-2xs">
                        Total {studentViolations.reduce((sum, v) => sum + (parseInt(v.poin) || 0), 0)} Poin
                      </span>
                      <span className="px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs shadow-2xs">
                        {studentViolations.length} Pelanggaran
                      </span>
                    </div>
                  </div>

                  {/* Section 1: Surat Peringatan (SP) Resmi dari BP/BK */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                        <ShieldAlert size={12} className="text-rose-600" />
                        <span>Surat Peringatan Resmi (SP 1 / SP 2 / SP 3)</span>
                      </label>
                      <span className="text-[10px] font-bold text-slate-400">{selectedStudentSpLetters.length} Surat Diterbitkan</span>
                    </div>

                    {selectedStudentSpLetters.length === 0 ? (
                      <div className="p-4 rounded-xl border border-slate-200/80 bg-white text-center text-slate-400">
                        <Shield size={22} className="mx-auto mb-1 text-slate-300 opacity-60" />
                        <p className="text-xs font-bold text-slate-600">Belum Ada Surat Peringatan Resmi</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Siswa belum pernah diterbitkan surat peringatan resmi oleh BP/BK.</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedStudentSpLetters.map((letter) => (
                          <div
                            key={letter.id}
                            className="p-3 rounded-xl border border-rose-200/90 bg-rose-50/40 shadow-2xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-rose-600 text-white font-black text-[10px] shadow-2xs">
                                  {letter.letter_type}
                                </span>
                                <h5 className="font-extrabold text-xs text-slate-900 mt-1">
                                  No. Surat: {letter.letter_no || '-'}
                                </h5>
                                <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                  Tanggal Terbit: {letter.issue_date ? new Date(letter.issue_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'} • Oleh: {letter.created_by_name || 'Guru BK'}
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-white border border-rose-200 text-rose-700 font-bold text-[9.5px]">
                                {letter.status || 'Diterbitkan'}
                              </span>
                            </div>

                            <div className="p-2 rounded-lg bg-white border border-rose-100 text-slate-700 text-xs">
                              <span className="text-[9px] font-black uppercase tracking-wider text-rose-600 block mb-0.5">Alasan / Penyebab Penerbitan SP:</span>
                              <p className="font-semibold leading-relaxed">{letter.reason || 'Pelanggaran tata tertib dan kedisiplinan sekolah.'}</p>
                            </div>

                            {(letter.appointment_date || letter.appointment_time || letter.appointment_place) && (
                              <div className="p-2 rounded-lg bg-amber-50/80 border border-amber-200/80 text-[10.5px] text-amber-900">
                                <span className="font-black block text-[9.5px] text-amber-800 uppercase tracking-wider mb-0.5">Jadwal Pemanggilan Orang Tua:</span>
                                <div className="grid grid-cols-2 gap-1 text-[10px] font-semibold">
                                  <span>Tanggal: {letter.appointment_date ? new Date(letter.appointment_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</span>
                                  <span>Waktu: {letter.appointment_time || '-'}</span>
                                  <span>Tempat: {letter.appointment_place || 'Ruang BK'}</span>
                                  <span>Menghadap: {letter.appointed_person || 'Guru BK / Wali Kelas'}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Section 2: Rincian Pelanggaran yang Diterima Siswa */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                        <AlertCircle size={12} className="text-amber-500" />
                        <span>Rincian Pelanggaran yang Diterima</span>
                      </label>
                      <span className="text-[10px] font-bold text-slate-400">
                        {studentViolations.length} Catatan Kejadian
                      </span>
                    </div>

                    {loadingViolations ? (
                      <div className="p-6 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
                        <RefreshCw size={18} className="animate-spin mx-auto mb-1 text-slate-400" />
                        <span className="text-xs font-bold">Memuat rincian pelanggaran...</span>
                      </div>
                    ) : studentViolations.length === 0 ? (
                      <div className="p-4 rounded-xl border border-slate-200/80 bg-white text-center text-slate-400">
                        <p className="text-xs font-bold text-slate-600">Bersih dari Pelanggaran Tata Tertib</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Tidak ada riwayat pelanggaran atau poin kedisiplinan yang tercatat.</p>
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-[260px] overflow-y-auto no-scrollbar pr-0.5">
                        {studentViolations.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="p-2.5 rounded-xl border border-slate-200/90 bg-white shadow-2xs hover:border-slate-300 transition-all"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h5 className="font-black text-xs text-slate-800 leading-snug">
                                  {item.tindakan_nama || 'Pelanggaran Kedisiplinan'}
                                </h5>
                                <div className="flex items-center gap-2 mt-0.5 text-[9.5px] text-slate-400 font-semibold">
                                  <span>{item.tanggal_kejadian ? new Date(item.tanggal_kejadian).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}</span>
                                  <span>• Pelapor: {item.pelapor_nama || 'Petugas Piket'}</span>
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-rose-50 text-rose-700 border border-rose-200 font-black text-xs shrink-0 shadow-2xs">
                                +{item.poin || 0} Poin
                              </span>
                            </div>
                            {item.catatan && (
                              <p className="mt-1.5 p-1.5 rounded-lg bg-slate-50 border border-slate-100 text-[10px] text-slate-600 font-medium italic">
                                "{item.catatan}"
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-bold">
                  Total {daysInMonth} Hari Kalender
                </span>
                <Button type="button" onClick={() => { setSelectedStudentDetail(null); setSelectedDayInModal(null); }}>
                  Tutup
                </Button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* Modal Preview Surat / Foto */}
      {showPermissionPreviewModal && (
        <Modal isOpen={true} onClose={() => setShowPermissionPreviewModal(false)} title="Lihat Surat / Bukti" maxWidth="max-w-md">
          <div className="p-2 flex flex-col gap-4">
            <div className="bg-slate-900/90 rounded-[var(--ui-radius-card)] p-4 min-h-[250px] flex flex-col items-center justify-center relative overflow-hidden border border-slate-700">
              {(permissionForm.gdriveUrl && !permissionForm.gdriveUrl.startsWith('data:image/')) ? (
                <div className="text-center">
                  <p className="text-sm font-bold text-white mb-3">Dokumen tersimpan di Google Drive</p>
                  <a href={permissionForm.gdriveUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 px-4 rounded-[var(--ui-radius-small)] shadow-sm transition-colors">
                    <ExternalLink size={16} /> Buka Link Foto/Surat
                  </a>
                </div>
              ) : permissionForm.gdriveUrl?.startsWith('data:image/') ? (
                <img src={permissionForm.gdriveUrl} alt="Bukti" className="max-h-[380px] w-auto max-w-full object-contain rounded-[var(--ui-radius-small)] shadow-xs border border-slate-700" />
              ) : (
                <p className="text-slate-400 font-medium text-sm">Tidak ada foto.</p>
              )}
            </div>

            <div className="flex justify-between items-center gap-3 pt-4 border-t border-slate-100">
              <Button type="button" variant="outline" className="text-xs text-rose-600 hover:bg-rose-50 border-rose-200" onClick={() => {
                setPermissionForm({ ...permissionForm, replaceImage: true, gdriveUrl: null });
                setShowPermissionPreviewModal(false);
              }}>
                Ganti Foto/Berkas
              </Button>
              <Button type="button" onClick={() => setShowPermissionPreviewModal(false)}>
                Tutup
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {/* Modal Cetak Laporan Per Periode */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 p-4">
          <div className="bg-white rounded-[var(--ui-radius-card)] shadow-sm max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/80">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                  <Printer size={18} />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Cetak Laporan Kehadiran</h3>
                  <p className="text-[10px] text-slate-500 font-medium">Pilih periode dan format pencetakan laporan</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="w-7 h-7 rounded-[var(--ui-radius-small)] hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1.5">1. Pilih Periode Laporan</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'harian', label: 'Harian (Per Hari)', desc: 'Cetak presensi 1 hari', icon: Calendar },
                    { id: 'mingguan', label: 'Mingguan', desc: 'Per minggu (7 hari)', icon: Calendar },
                    { id: 'bulanan', label: 'Bulanan (Matriks)', desc: 'Matriks 1 bulan penuh', icon: FileSpreadsheet },
                    { id: 'semester', label: '1 Semester', desc: 'Rekap total 6 bulan', icon: Wand2 },
                  ].map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPrintPeriod(item.id)}
                      className={`p-3 rounded-[var(--ui-radius-card)] text-left border transition-all cursor-pointer flex flex-col justify-between min-h-[70px] ${printPeriod === item.id
                        ? 'bg-indigo-50/80 border-indigo-500/80 text-indigo-950 shadow-xs font-bold ring-2 ring-indigo-500/20'
                        : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-white'
                        }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-black text-xs">{item.label}</span>
                        <item.icon size={14} className={printPeriod === item.id ? 'text-indigo-600' : 'text-slate-400'} />
                      </div>
                      <span className="text-[9.5px] opacity-75 font-semibold mt-1">{item.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {printPeriod === 'harian' && (
                <div className="p-3 bg-slate-50 rounded-[var(--ui-radius-card)] border border-slate-200/80 space-y-2">
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block">Pilih Tanggal</label>
                  <UISelect
                    value={printDate}
                    onChange={e => setPrintDate(parseInt(e.target.value))}
                    className="w-full bg-white border border-slate-200 p-2 rounded-[var(--ui-radius-small)] text-xs font-bold focus:outline-indigo-500"
                  >
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(d => (
                      <option key={d} value={d}>Tanggal {d} ({filter.month}/{filter.year})</option>
                    ))}
                  </UISelect>
                </div>
              )}

              {printPeriod === 'mingguan' && (
                <div className="p-3 bg-slate-50 rounded-[var(--ui-radius-card)] border border-slate-200/80 space-y-2">
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block">Pilih Minggu Ke-</label>
                  <UISelect
                    value={printWeek}
                    onChange={e => setPrintWeek(parseInt(e.target.value))}
                    className="w-full bg-white border border-slate-200 p-2 rounded-[var(--ui-radius-small)] text-xs font-bold focus:outline-indigo-500"
                  >
                    <option value={1}>Minggu ke-1 (Tgl 1 - 7)</option>
                    <option value={2}>Minggu ke-2 (Tgl 8 - 14)</option>
                    <option value={3}>Minggu ke-3 (Tgl 15 - 21)</option>
                    <option value={4}>Minggu ke-4 (Tgl 22 - 28)</option>
                    <option value={5}>Minggu ke-5 (Tgl 29 - {daysInMonth})</option>
                  </UISelect>
                </div>
              )}

              {printPeriod === 'semester' && (
                <div className="p-3 bg-slate-50 rounded-[var(--ui-radius-card)] border border-slate-200/80 space-y-2">
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block">Pilih Semester</label>
                  <UISelect
                    value={printSemester}
                    onChange={e => setPrintSemester(e.target.value)}
                    className="w-full bg-white border border-slate-200 p-2 rounded-[var(--ui-radius-small)] text-xs font-bold focus:outline-indigo-500"
                  >
                    <option value="ganjil">Semester Ganjil (Juli - Desember)</option>
                    <option value="genap">Semester Genap (Januari - Juni)</option>
                  </UISelect>
                </div>
              )}

              <div className="p-3 bg-indigo-50/60 rounded-[var(--ui-radius-card)] border border-indigo-100 flex items-start gap-2 text-[10.5px] text-indigo-900 font-semibold leading-relaxed">
                <CheckCircle2 size={15} className="shrink-0 text-indigo-600 mt-0.5" />
                <span>Laporan akan dicetak lengkap dengan Kop Surat Sekolah, Rekapan Jumlah Harian (Hadir/Telat/Izin/Sakit/Alpa), serta Kolom Tanda Tangan Wali Kelas.</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100">
              <Button
                variant="outline"
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="px-4 py-2 rounded-[var(--ui-radius-small)] text-xs font-bold"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handlePrintPeriod}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-[var(--ui-radius-small)] text-xs font-black shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={15} />
                <span>Cetak Sekarang</span>
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Hapus Siswa dari Mesin & Data */}
      {targetDeleteStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 p-4">
          <div className="bg-white rounded-[var(--ui-radius-card)] shadow-xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="p-5">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4">
                <Trash2 size={24} />
              </div>
              <h3 className="text-sm font-black text-slate-800 text-center mb-1">
                Hapus Data Siswa dari Mesin Absensi?
              </h3>
              <p className="text-xs text-slate-600 text-center leading-relaxed mb-4">
                Apakah Anda yakin ingin menghapus data absensi siswa <span className="font-bold text-slate-800">{targetDeleteStudent.name}</span> (NIS: {targetDeleteStudent.nis})? Tindakan ini akan menghapus siswa dari mesin Hikvision serta sinkronisasi data master.
              </p>
              {targetDeleteStudent.is_mutasi && (
                <div className="p-3 bg-amber-50 rounded-[var(--ui-radius-small)] border border-amber-200 text-[11px] text-amber-800 font-medium mb-4 flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0 text-amber-600" />
                  <span>Siswa ini sudah berstatus <strong>Mutasi Keluar</strong> (Tgl: {targetDeleteStudent.tanggal_keluar || '-'}).</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isDeletingStudent}
                  onClick={() => setTargetDeleteStudent(null)}
                  className="flex-1 py-2.5 px-4 rounded-[var(--ui-radius-small)] border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isDeletingStudent}
                  onClick={executeDeleteStudent}
                  className="flex-1 py-2.5 px-4 rounded-[var(--ui-radius-small)] bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-xs transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isDeletingStudent ? 'Menghapus...' : 'Ya, Hapus Siswa'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}

      {toast && (
        <div className={`fixed bottom-20 right-6 px-4 py-3 rounded-[var(--ui-radius-small)] shadow-lg font-medium text-sm flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'}`}>
          {toast.message}
        </div>
      )}

      {/* Super Admin Exclusive Attendance Override Modal */}
      {isSuperAdmin && isSuperAdminModalOpen && (
        <SuperAdminAttendanceOverrideModal
          isOpen={isSuperAdminModalOpen}
          onClose={() => setIsSuperAdminModalOpen(false)}
          onSuccess={(msg) => {
            showToast(msg || "Koreksi jam berhasil disimpan!");
            fetchData(true);
          }}
          currentUser={user}
        />
      )}

      {isSuperAdmin && (
        <ManageAttendanceNotesModal
          isOpen={isManageNotesOpen}
          onClose={() => setIsManageNotesOpen(false)}
          token={authToken}
          notes={studentNotes}
          onNotesChange={setStudentNotes}
          showToast={showToast}
        />
      )}
    </div>
  );
}
