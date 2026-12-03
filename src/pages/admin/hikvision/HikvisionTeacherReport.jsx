import { getSchoolDate } from '../../../utils/schoolDate.js';
import { printLetterhead, printPageStyle, waitForPrintImages } from '../../../utils/letterhead.js';
import { drawKopSurat } from '../../../utils/pdfHelpers.js';
import { Button, TablePagination } from '../../../components/ui.jsx';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import useAuthStore from'../../../store/monitoring/authStore';
import { Users, Filter, Search, Printer, FileText, X, Calendar, Award, Plus, Download, FileSpreadsheet, Share2, ArrowUpDown, AlertTriangle, UserX, UserCheck, Clock, Edit2, Eye, CheckCircle2, RefreshCw, Sparkles, Info, Check, Sunrise, Mail, PlusCircle, FileCheck, Minus } from 'lucide-react';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { Modal } from'../../../components/ui.jsx';
import { UISelect } from'../../../components/ui.jsx';
import { getDatabaseSnapshot } from '../../../utils/dataSource.js';
import { useAppStore } from '../../../store/useAppStore';
import { useDataStore } from '../../../store/useDataStore.js';
import { compareTableValues, formatAttendanceTime, getHolidayInfoForDate } from '../../../utils/adminHelpers.js';
import SuperAdminAttendanceOverrideModal from '../../../components/admin/SuperAdminAttendanceOverrideModal.jsx';
import AbsensiGuruStaff from './AbsensiGuruStaff.jsx';
import { Shield } from 'lucide-react';


export default function HikvisionTeacherReport({ isNested = false }) {
  const academicCalendar = useAppStore(state => state.academicCalendar) || [];
  const calendarCategories = useAppStore(state => state.calendarCategories) || [];
  const user = useAuthStore(state => state.user);
  const roleStr = String(user?.role || '').toLowerCase().trim();
  const isSuperAdmin = ['admin', 'superadmin', 'super_admin'].includes(roleStr) ||
    roleStr.includes('admin') ||
    String(user?.username || '').toLowerCase().trim() === 'admin' ||
    Boolean(user?.isSuperAdmin) ||
    Boolean(user?.isAdmin);
  const authToken = user?.authToken;
  const userSubrole = String(user?.subrole || '').toLowerCase().trim();
  const userDivision = String(user?.division || '').toLowerCase().trim();
  const canManageGuru = isSuperAdmin || 
    roleStr.includes('kurikulum') || 
    userSubrole.includes('kurikulum') || 
    userDivision.includes('kurikulum') ||
    (roleStr === 'waka' && (userDivision.includes('kurikulum') || !userDivision));
  
  const storeTeachers = useDataStore(state => state.teachers) || [];
  const [teachers, setTeachers] = useState(storeTeachers);
  const [showAllLegend, setShowAllLegend] = useState(false);

  useEffect(() => {
    if (storeTeachers && storeTeachers.length > 0 && (!teachers || teachers.length === 0)) {
      setTeachers(storeTeachers);
    }
  }, [storeTeachers]);

  const [data, setData] = useState([]);
  const [toast, setToast] = useState(null);
  const [subTab, setSubTab] = useState("matriks"); //"matriks" |"perguru"
  const [selectedTeacherForRapor, setSelectedTeacherForRapor] = useState(null);
  const [raporPaperSize, setRaporPaperSize] = useState(() => getDatabaseSnapshot()?.appSettings?.defaultPaperSize || 'A4');


  const storeAppSettings = useAppStore((state) => state.appSettings) || {};
  const appSettings = storeAppSettings;

  const showToast = (message, type ='success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };
  const [daysInMonth, setDaysInMonth] = useState(31);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  
  const [filter, setFilter] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
  });

  const [viewMode, setViewMode] = useState("monthly"); //"monthly" |"weekly"
  const [selectedWeek, setSelectedWeek] = useState(1); // 1 to 5

  const today = useMemo(() => new Date(), []);
  const todayNum = today.getDate();
  const isCurrentMonthYear = filter.month === (today.getMonth() + 1) && filter.year === today.getFullYear();

  const [dailyDetailModal, setDailyDetailModal] = useState(null); // 'present' | 'late' | 'absent' | null
  const [dailySearchQuery, setDailySearchQuery] = useState('');

  const lateTeachersToday = useMemo(() => {
    if (!isCurrentMonthYear) return [];
    return data.filter(teacher => {
      const dayData = (teacher.days || {})[todayNum];
      return dayData && (dayData.isLate || dayData.status === "Terlambat");
    });
  }, [data, isCurrentMonthYear, todayNum]);

  const absentTeachersToday = useMemo(() => {
    if (!isCurrentMonthYear) return [];
    return data.filter(teacher => {
      const dayData = (teacher.days || {})[todayNum];
      if (!dayData) return true;
      return ["Sakit", "Izin", "Dinas Luar", "Cuti", "Alpa"].includes(dayData.status) || dayData.in === "Alpa" || dayData.in === "Sakit" || dayData.in === "Izin";
    });
  }, [data, isCurrentMonthYear, todayNum]);

  const presentTeachersToday = useMemo(() => {
    if (!isCurrentMonthYear) return [];
    return data.filter(teacher => {
      const dayData = (teacher.days || {})[todayNum];
      if (!dayData) return false;
      return !["Sakit", "Izin", "Dinas Luar", "Cuti", "Alpa"].includes(dayData.status) 
        && dayData.in !== "Alpa" && dayData.in !== "Sakit" && dayData.in !== "Izin";
    });
  }, [data, isCurrentMonthYear, todayNum]);

  const daysToRender = React.useMemo(() => {
    let list = [];
    if (viewMode ==="monthly") {
      list = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    } else {
      const startDay = (selectedWeek - 1) * 7 + 1;
      const endDay = Math.min(selectedWeek * 7, daysInMonth);
      for (let d = startDay; d <= endDay; d++) {
        list.push(d);
      }
    }

    const today = new Date();
    const isCurrentMonthYear = filter.month === (today.getMonth() + 1) && filter.year === today.getFullYear();

    if (isCurrentMonthYear && viewMode ==="monthly") {
      const currentDay = today.getDate();
      const pastDays = [];
      for (let i = currentDay; i >= 1; i--) pastDays.push(i);
      const futureDays = [];
      for (let i = daysInMonth; i > currentDay; i--) futureDays.push(i);
      return [...pastDays, ...futureDays];
    }

    return list.reverse();
  }, [viewMode, selectedWeek, daysInMonth, filter.month, filter.year]);

  const [selectedCell, setSelectedCell] = useState(null); // { nis, name, day, inTime, outTime, isMissingIn }
  const [permissionForm, setPermissionForm] = useState({ status: "Sakit", keterangan: "", fileData: null, fileName: null, fileSizeKB: null, gdriveUrl: null, replaceImage: true });
  const [isSubmittingCell, setIsSubmittingCell] = useState(false);
  const [showPermissionPreviewModal, setShowPermissionPreviewModal] = useState(false);

  const handleCellClick = (d, dayNum) => {
    const dayData = d.days?.[dayNum];
    let pd = dayData?.pending_permission || dayData;

    // Strict Role Integrity: Hanya Kurikulum & Admin yang berwenang menginput/mengubah izin guru
    if (!canManageGuru) {
      if (pd && (pd.gdrive_url || pd.gdriveUrl || pd.fileData)) {
        setPermissionForm({ 
          status: pd.status || "Izin", 
          keterangan: pd.keterangan || pd.note || "", 
          gdriveUrl: pd.gdrive_url || pd.gdriveUrl || pd.fileData || null, 
          fileData: null, 
          fileName: null, 
          fileSizeKB: null,
          replaceImage: false
        });
        setSelectedCell({
          nis: d.nis,
          name: d.name,
          day: dayNum,
          inTime: formatAttendanceTime(dayData?.in),
          outTime: formatAttendanceTime(dayData?.out),
          isMissingIn: false
        });
        setShowPermissionPreviewModal(true);
        return;
      }
      showToast("Hanya Tim Kurikulum atau Administrator yang berwenang menginput surat izin/sakit guru.", "error");
      return;
    }

    let initialStatus = "Sakit";
    let initialKet = "";
    let initialUrl = null;

    if (pd && (["Sakit", "Izin", "Dinas Luar", "Alpa"].includes(pd.status))) {
        initialStatus = pd.status;
        initialKet = pd.keterangan || pd.note || "";
        initialUrl = pd.gdrive_url || pd.gdriveUrl || null;
    }

    setPermissionForm({ 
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
      const dateStr = `${filter.year}-${String(filter.month).padStart(2,'0')}-${String(selectedCell.day).padStart(2,'0')}`;
      const res = await fetch("/api/hikvision/manual-attendance", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          personType: "guru",
          teacherCode: selectedCell.nis,
          startDate: dateStr,
          endDate: dateStr,
          status: permissionForm.status,
          note: permissionForm.keterangan,
          fileData: permissionForm.fileData,
          gdrive_url: permissionForm.gdriveUrl
        })
      });
      const json = await res.json();
      if (json.ok) {
        showToast(`Berhasil menyimpan perizinan ${permissionForm.status} untuk ${selectedCell.name}.`);
        setSelectedCell(null);
        setPermissionForm({ status: "Sakit", keterangan: "", fileData: null, fileName: null, fileSizeKB: null, gdriveUrl: null, replaceImage: true });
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

  const [isSuperAdminModalOpen, setIsSuperAdminModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingWA, setSendingWA] = useState(false);
  const [waDropdownOpen, setWaDropdownOpen] = useState(false);

  const handleBlastWA = async (type) => {
    setSendingWA(true);
    setWaDropdownOpen(false);
    try {
      const payload = {
        target:'guru',
        type: type,
        month: filter.month,
        year: filter.year,
        date: getSchoolDate()
      };
      
      const res = await fetch("/api/whatsapp/send-rekap", {
        method:"POST",
        headers: {"Authorization": `Bearer ${authToken}`,"Content-Type":"application/json"
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        showToast(`Berhasil mengirim rekap ${type ==='daily' ?'harian' :'bulanan'} guru ke WhatsApp!`);
      } else {
        showToast(json.error || `Gagal mengirim rekap ke WhatsApp.`,"error");
      }
    } catch (err) {
      console.error(err);
      showToast("Terjadi kesalahan koneksi saat mengirim WhatsApp.","error");
    }
    setSendingWA(false);
  };

  const fetchData = useCallback(async (isManualRefresh = false) => {
    setLoading(true);
    try {
      const res = await fetch("/api/hikvision/report/matrix", {
        method:'POST',
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type":"application/json",
          ...(isManualRefresh ? { "Cache-Control": "no-cache" } : {})
        },
        body: JSON.stringify({ ...filter, type:'guru', force: Boolean(isManualRefresh) })
      });
      const json = await res.json();
      if (json.ok) {
        setData(json.data || []);
        setDaysInMonth(json.daysInMonth || 31);
        if (isManualRefresh) {
          showToast("Data matriks kehadiran berhasil diperbarui!", "success");
        }
      } else {
        showToast(json.error ||"Gagal memuat laporan","error");
      }
    } catch (err) {
      console.error(err);
      showToast("Terjadi kesalahan jaringan.","error");
    }
    setLoading(false);
  }, [authToken, filter]);

  const fetchTeachers = useCallback(async () => {
    try {
      const res = await fetch("/api/data/load", {
        headers: {"Authorization": `Bearer ${authToken}` }
      });
      const json = await res.json();
      if (json.ok && json.payload && json.payload.teachers) {
        setTeachers(json.payload.teachers || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, [authToken]);

  useEffect(() => {
    fetchData();
    fetchTeachers();
  }, [fetchData, fetchTeachers]);

  const [sortBy, setSortBy] = useState("code");
  const [sortDir, setSortDir] = useState("asc");

  const filteredData = React.useMemo(() => {
    const list = data.filter(d => {
      if (search && !d.name?.toLowerCase().includes(search.toLowerCase()) && !d.nis?.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });

    return list.sort((a, b) => {
      let av, bv;
      if (sortBy === "code" || sortBy === "nis") {
        av = a.nis || a.code;
        bv = b.nis || b.code;
      } else if (sortBy === "name") {
        av = a.name;
        bv = b.name;
      } else if (sortBy === "hadir") {
        av = a.total_hadir || 0;
        bv = b.total_hadir || 0;
      } else if (sortBy === "terlambat") {
        av = a.total_terlambat || 0;
        bv = b.total_terlambat || 0;
      } else if (sortBy === "alpa") {
        av = a.total_alpa || 0;
        bv = b.total_alpa || 0;
      } else {
        av = a.nis || a.code;
        bv = b.nis || b.code;
      }
      return compareTableValues(av, bv, sortDir);
    });
  }, [data, search, sortBy, sortDir]);

  const isExportingRef = useRef(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    if (isExportingRef.current) return;
    isExportingRef.current = true;
    setIsExporting(true);

    try {
      if (!filteredData || filteredData.length === 0) return showToast("Tidak ada data untuk diekspor", "warning");

      const ExcelJS = (await import('exceljs')).default;
      const { saveAs } = await import('file-saver');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Laporan Absensi Guru');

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
        { header: 'NIP / ID', key: 'nis', width: 20 },
        { header: 'Nama Guru', key: 'name', width: 35 },
        { header: 'H', key: 'h', width: 5 },
        { header: 'T', key: 't', width: 5 },
        { header: 'I', key: 'i', width: 5 },
        { header: 'S', key: 's', width: 5 },
        { header: 'A', key: 'a', width: 5 }
      ];
      exportDays.forEach(i => {
        columns.push({ header: i.toString(), key: `d${i}`, width: 10 });
      });
      sheet.columns = columns;

      // Style Header Row
      sheet.getRow(1).eachCell((cell) => {
        cell.font = { bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF1F5F9' } // slate-100
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
        };
      });

      // Populate data
      filteredData.forEach((item, rowIndex) => {
        const rowData = {
          nis: item.nis,
          name: item.name,
          h: item.total_hadir,
          t: item.total_terlambat,
          i: item.total_izin,
          s: item.total_sakit,
          a: item.total_alpa
        };
        
        const row = sheet.addRow(rowData);
        row.getCell('nis').alignment = { vertical: 'middle', wrapText: true };
        row.getCell('name').alignment = { vertical: 'middle', wrapText: true };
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

          if (dayData) {
            let content = "-";
            let fgColor = "FFFFFFFF"; // white
            let fontColor = "FF334155"; // slate-700

            const isHolidayCell = dayData.isHoliday || dayData.status === "Libur" || dayData.in === "Libur" || dayData.out === "Libur";
            if (isHolidayCell) {
              const rawNote = dayData.note || '';
              const cleanNote = (!rawNote.startsWith("Dari mesin") && !rawNote.startsWith("Mesin")) ? rawNote : '';
              content = cleanNote ? `LIBUR\n(${cleanNote})` : "LIBUR";
            } else if (dayData.taps && dayData.taps.length > 0 && !dayData.isManual) {
              const t0 = formatAttendanceTime(dayData.taps[0]);
              const tLast = formatAttendanceTime(dayData.taps[dayData.taps.length - 1]);
              content = dayData.taps.length === 1 
                ? (t0 || "--:--")
                : (t0 || "--:--") + '\n' + (tLast || "--:--");
            } else {
              const status = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : ""));
              if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)") content = "A";
              else if (status === "Sakit") content = "S";
              else if (status === "Izin" || status === "Dinas Luar") content = "I";
              else if (status === "Terlambat" || status === "Hadir") {
                if (dayData.in || dayData.out) {
                  const tIn = formatAttendanceTime(dayData.in) || '--:--';
                  const tOut = formatAttendanceTime(dayData.out) || '--:--';
                  content = `${tIn}\n${tOut}`;
                } else {
                  content = status === "Terlambat" ? "T" : "H";
                }
              }
            }

            const status = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : "Alpa"));
            const isMissingIn = !dayData.in && Boolean(dayData.out);
            
            if (isHolidayCell) {
              fgColor = "FFFFE4E6"; // rose-100
              fontColor = "FF9F1239"; // rose-800
            } else if (isMissingIn) {
              fgColor = "FFFEF3C7"; // amber-100
              fontColor = "FFB45309"; // amber-800
            } else if (status === 'Hadir') {
              fgColor = "FFDCFCE7"; // emerald-100
              fontColor = "FF166534"; // emerald-800
            } else if (status === 'Terlambat') {
              fgColor = "FFFEE2E2"; // red-100
              fontColor = "FF991B1B"; // red-800
            } else if (status === 'Sakit') {
              fgColor = "FFFEF3C7"; // amber-100
              fontColor = "FF92400E"; // amber-800
            } else if (status === 'Izin' || status === 'Dinas Luar') {
              fgColor = "FFDBEAFE"; // blue-100
              fontColor = "FF1E3A8A"; // blue-800
            } else if (status === 'Alpa' || status === 'Alpa (Tanpa Keterangan)') {
              fgColor = "FF4C0519"; // dark-red / maroon
              fontColor = "FFFFE4E6"; // rose-100
            }

            cell.value = content;
            cell.font = { color: { argb: fontColor }, bold: true, size: 8 };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgColor } };
          } else {
            cell.value = "";
          }
        });
      });

      // Legend
      const legendRow = sheet.addRow([]);
      const legendRow2 = sheet.addRow(['Keterangan:']);
      legendRow2.font = { bold: true };
      const legendRow3 = sheet.addRow(['Hadir (H)', 'Terlambat (T)', 'Sakit (S)', 'Izin (I)', 'Alpa (A)']);
      
      // Auto fit rows
      sheet.eachRow((row) => {
        row.commit();
      });

      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer]), `Laporan_Absensi_Guru_${filter.year}_${filter.month}.xlsx`);
    } catch (err) {
      console.error(err);
      showToast("Gagal mengunduh Excel Guru: " + err.message, "error");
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
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: getDatabaseSnapshot()?.appSettings?.defaultPaperSize === 'F4' ? [215, 330] : 'a4'
      });
      
      const months = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
      const monthName = months[filter.month - 1] || "Bulan";
      const startY = drawKopSurat(doc);

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.text(`LAPORAN KINERJA & KEHADIRAN GURU`, 14, startY + 6);
      
      doc.setFontSize(9);
      doc.setFont("Helvetica", "normal");
      doc.text(`Periode: ${monthName} ${filter.year}`, 14, startY + 12);
      
      let exportDays = [];
      if (viewMode === "monthly") {
        for (let i = 1; i <= daysInMonth; i++) exportDays.push(i);
      } else {
        const startDay = (selectedWeek - 1) * 7 + 1;
        const endDay = Math.min(selectedWeek * 7, daysInMonth);
        for (let i = startDay; i <= endDay; i++) exportDays.push(i);
      }

      const headers = [["NIP / Kode", "Nama Guru", "H", "T"]];
      exportDays.forEach(i => {
        headers[0].push(i.toString());
      });

      const body = filteredData.map(item => {
        const row = [
          item.nis || "-",
          (item.name || "").substring(0, 30),
          String(item.total_hadir ?? 0),
          String(item.total_terlambat ?? 0)
        ];
        
        exportDays.forEach(i => {
          const dayData = (item.days || {})[i];
          if (!dayData) {
            row.push("-");
          } else {
            let content = "-";
            const isHolidayCell = dayData.isHoliday || dayData.status === "Libur" || dayData.in === "Libur" || dayData.out === "Libur";
            if (isHolidayCell) {
              content = "LIBUR";
            } else if (dayData.taps && dayData.taps.length > 0 && !dayData.isManual) {
              const t0 = formatAttendanceTime(dayData.taps[0]);
              const tLast = formatAttendanceTime(dayData.taps[dayData.taps.length - 1]);
              content = dayData.taps.length === 1 
                ? (t0 || "--:--")
                : (t0 || "--:--") + '\n' + (tLast || "--:--");
            } else {
              const status = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : ""));
              if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)") content = "A";
              else if (status === "Sakit") content = "S";
              else if (status === "Izin" || status === "Dinas Luar") content = "I";
              else if (status === "Terlambat" || status === "Hadir") {
                if (dayData.in || dayData.out) {
                  const tIn = formatAttendanceTime(dayData.in) || '--:--';
                  const tOut = formatAttendanceTime(dayData.out) || '--:--';
                  content = `${tIn}\n${tOut}`;
                } else {
                  content = status === "Terlambat" ? "T" : "H";
                }
              }
            } // Close if (dayData.taps && ...)
            
            const statusForColor = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : "Alpa"));
            const isMissingIn = !dayData.in && Boolean(dayData.out);
            let fillColor = [255, 255, 255];
            let textColor = [51, 65, 85];
            
            if (isHolidayCell) {
              fillColor = [243, 232, 255];
              textColor = [107, 33, 168];
            } else if (isMissingIn) {
              fillColor = [234, 218, 203];
              textColor = [99, 59, 36];
            } else if (statusForColor === 'Hadir') {
              fillColor = [220, 252, 231]; 
              textColor = [22, 101, 52];
            } else if (statusForColor === 'Terlambat') {
              fillColor = [255, 237, 213]; 
              textColor = [154, 52, 18];
            } else if (statusForColor === 'Sakit') {
              fillColor = [254, 249, 195]; 
              textColor = [133, 77, 14];
            } else if (statusForColor === 'Izin' || statusForColor === 'Dinas Luar') {
              fillColor = [219, 234, 254]; 
              textColor = [30, 64, 175];
            } else if (statusForColor === 'Alpa' || statusForColor === 'Alpa (Tanpa Keterangan)') {
              fillColor = [254, 226, 226]; 
              textColor = [153, 27, 27];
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
        ["TOTAL HADIR (HDR)", "", String(filteredData.reduce((a, s) => a + (s.total_hadir || 0), 0)), String(filteredData.reduce((a, s) => a + (s.total_terlambat || 0), 0)), ...exportDays.map(day => String(dailyTotals.hadir[day] || 0))],
        ["TOTAL TERLAMBAT (TLT)", "", "-", "-", ...exportDays.map(day => String(dailyTotals.terlambat[day] || 0))],
        ["TOTAL IZIN (IZN)", "", "-", "-", ...exportDays.map(day => String(dailyTotals.izin[day] || 0))],
        ["TOTAL SAKIT (SKT)", "", "-", "-", ...exportDays.map(day => String(dailyTotals.sakit[day] || 0))],
        ["TOTAL ALPA (ALP)", "", "-", "-", ...exportDays.map(day => String(dailyTotals.alpa[day] || 0))]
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
          0: { halign: 'left', cellWidth: 20 },
          1: { halign: 'left', cellWidth: 40 },
          2: { cellWidth: 6 },
          3: { cellWidth: 6 },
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

            if (data.column.index >= 4 && typeof data.cell.raw === 'string') {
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
      
      doc.save(`Laporan_Absensi_Guru_${filter.year}_${filter.month}.pdf`);
      showToast("Laporan PDF Guru berhasil diunduh!", "success");
    } catch (err) {
      console.error("Gagal mengekspor PDF Guru:", err);
      showToast("Gagal mengunduh PDF Guru: " + err.message, "error");
    } finally {
      setTimeout(() => {
        isExportingRef.current = false;
        setIsExporting(false);
      }, 1000);
    }
  };

  const printRaporGuruPDF = async (teacher, size = 'A4', action = 'download') => {
    if (!teacher) return;
    try {
      const jsPDF = (await import('jspdf')).default;
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: size === 'A4' ? 'a4' : [215, 330]
      });

      const pageWidth = size === 'A4' ? 210 : 215;

      const contentTop = drawKopSurat(doc);

      // Header laporan, ditempatkan setelah tinggi kop aktual.
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(14);
      doc.text("RAPOR KINERJA & KEHADIRAN GURU", pageWidth / 2, contentTop, { align: "center" });

      doc.setFontSize(10);
      doc.setFont("Helvetica", "normal");
      doc.text(`Tahun Ajaran: ${filter.year} / ${filter.year + 1}`, pageWidth / 2, contentTop + 5, { align: "center" });
      doc.line(15, contentTop + 8, pageWidth - 15, contentTop + 8);

      // Identitas Guru
      doc.setFont("Helvetica", "bold");
      doc.text("IDENTITAS GURU", 15, contentTop + 16);
      doc.setFont("Helvetica", "normal");

      doc.text(`Nama Guru`, 15, contentTop + 22);
      doc.text(`: ${teacher.name || teacher.nama || "Guru"}`, 45, contentTop + 22);
      doc.text(`NIP / Kode`, 15, contentTop + 27);
      doc.text(`: ${teacher.nis || teacher.code || "-"}`, 45, contentTop + 27);
      doc.text(`Kategori`, 15, contentTop + 32);
      doc.text(`: ${teacher.class_name || 'Guru'}`, 45, contentTop + 32);

      // I. Kehadiran Section
      doc.setFont("Helvetica", "bold");
      doc.text("I. REKAPITULASI KEHADIRAN FINGERPRINT", 15, contentTop + 42);
      doc.setFont("Helvetica", "normal");

      doc.rect(15, contentTop + 46, pageWidth - 30, 16);
      doc.line(15, contentTop + 54, pageWidth - 15, contentTop + 54);

      const colWidth = (pageWidth - 30) / 5;
      doc.line(15 + colWidth, contentTop + 46, 15 + colWidth, contentTop + 62);
      doc.line(15 + colWidth * 2, contentTop + 46, 15 + colWidth * 2, contentTop + 62);
      doc.line(15 + colWidth * 3, contentTop + 46, 15 + colWidth * 3, contentTop + 62);
      doc.line(15 + colWidth * 4, contentTop + 46, 15 + colWidth * 4, contentTop + 62);

      doc.setFont("Helvetica", "bold");
      doc.text("Hadir", 15 + colWidth / 2, contentTop + 51, { align: "center" });
      doc.text("Telat", 15 + colWidth * 1.5, contentTop + 51, { align: "center" });
      doc.text("Izin", 15 + colWidth * 2.5, contentTop + 51, { align: "center" });
      doc.text("Sakit", 15 + colWidth * 3.5, contentTop + 51, { align: "center" });
      doc.text("Alpa", 15 + colWidth * 4.5, contentTop + 51, { align: "center" });

      doc.setFont("Helvetica", "normal");
      doc.text(`${teacher.total_hadir || 0} hari`, 15 + colWidth / 2, contentTop + 59, { align: "center" });
      doc.text(`${teacher.total_terlambat || 0} kali`, 15 + colWidth * 1.5, contentTop + 59, { align: "center" });
      doc.text(`${teacher.total_izin || 0} hari`, 15 + colWidth * 2.5, contentTop + 59, { align: "center" });
      doc.text(`${teacher.total_sakit || 0} hari`, 15 + colWidth * 3.5, contentTop + 59, { align: "center" });
      doc.text(`${teacher.total_alpa || 0} hari`, 15 + colWidth * 4.5, contentTop + 59, { align: "center" });

      // II. Kinerja Mengajar Section
      doc.setFont("Helvetica", "bold");
      doc.text("II. BEBAN MENGAJAR & TUGAS (JP)", 15, contentTop + 72);
      doc.setFont("Helvetica", "normal");

      // Find teaching stats
      const matchedGuruObj = (teachers || []).find(g => String(g.code).trim().toLowerCase() === String(teacher.nis).trim().toLowerCase());
      const targetJP = matchedGuruObj?.targetWeeklyJp || 24;
      const preferredGrade = matchedGuruObj?.preferredGrade || "Semua";
      const preferredMajor = matchedGuruObj?.preferredMajor || "Semua";

      doc.text(`Target JP Mingguan`, 15, contentTop + 78);
      doc.text(`: ${targetJP} JP`, 55, contentTop + 78);
      doc.text(`Prioritas Tingkat`, 15, contentTop + 83);
      doc.text(`: ${preferredGrade !== 'Semua' ? 'Tingkat ' + preferredGrade : 'Semua Tingkat'}`, 55, contentTop + 83);
      doc.text(`Prioritas Jurusan`, 15, contentTop + 88);
      doc.text(`: ${preferredMajor !== 'Semua' ? preferredMajor : 'Semua Jurusan'}`, 55, contentTop + 88);

      // III. Skor Kredit & Kinerja Guru
      doc.setFont("Helvetica", "bold");
      doc.text("III. EVALUASI AKHIR SKOR KINERJA & KREDIT GURU", 15, contentTop + 100);
      
      const alpaDeduction = (teacher.total_alpa || 0) * 5;
      const lateDeduction = (teacher.total_terlambat || 0) * 1;
      const totalDeductions = alpaDeduction + lateDeduction;
      const finalScore = Math.max(0, 100 - totalDeductions);

      doc.rect(15, contentTop + 104, pageWidth - 30, 20);
      doc.line(15, contentTop + 114, pageWidth - 15, contentTop + 114);
      doc.line(pageWidth / 2, contentTop + 104, pageWidth / 2, contentTop + 124);

      doc.text("Skor Kinerja Awal: 100 Poin", 15 + (pageWidth - 30) / 4, contentTop + 110.5, { align: "center" });
      doc.text(`Total Poin Pengurangan: -${totalDeductions} Poin`, 15 + (pageWidth - 30) * 0.75, contentTop + 110.5, { align: "center" });

      doc.text("SKOR KINERJA AKHIR", 15 + (pageWidth - 30) / 4, contentTop + 120.5, { align: "center" });
      doc.text(`${finalScore} / 100 Poin`, 15 + (pageWidth - 30) * 0.75, contentTop + 120.5, { align: "center" });

      // Predicate
      let predikat = "SANGAT BAIK";
      if (finalScore < 70) {
        predikat = "CUKUP / PERLU PEMBINAAN";
      } else if (finalScore < 85) {
        predikat = "BAIK";
      }

      doc.setFont("Helvetica", "bold");
      doc.text(`PREDIKAT EVALUASI: ${predikat}`, pageWidth / 2, contentTop + 133, { align: "center" });

      // Signature Block
      let currentY = contentTop + 150;
      doc.text("Mengetahui,", 20, currentY);
      doc.text("Guru Bersangkutan,", pageWidth - 60, currentY);

      currentY += 25;
      doc.line(20, currentY, 70, currentY);
      doc.line(pageWidth - 60, currentY, pageWidth - 20, currentY);

      doc.setFont("Helvetica", "normal");
      doc.text("Kepala Sekolah / Waka", 20, currentY + 4);
      doc.text(teacher.name || "Guru", pageWidth - 60, currentY + 4);

      if (action === 'download') {
        doc.save(`Rapor_Kinerja_Guru_${String(teacher.name || 'Guru').replace(/\s+/g, '_')}.pdf`);
        showToast(`Rapor kinerja ${teacher.name} berhasil diunduh!`);
      } else {
        doc.autoPrint();
        window.open(doc.output('bloburl'), '_blank');
        showToast('Jendela cetak dibuka!');
      }
    } catch (err) {
      console.error(err);
      showToast('Gagal mencetak rapor PDF guru', 'error');
    }
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  // Reset page when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, filter.month, filter.year, sortBy, sortDir]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
  const paginatedData = React.useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, currentPage, itemsPerPage]);

  const checkViolation = useCallback((d, daysList = []) => {
    if (!d) return {};
    let maxConsecutiveLate = 0;
    let currConsecutiveLate = 0;
    let maxConsecutiveAlpa = 0;
    let currConsecutiveAlpa = 0;

    let computedTotalAlpa = 0;
    let computedTotalLate = 0;

    daysList.forEach(dayNum => {
      const dayData = (d.days || {})[dayNum];
      if (dayData) {
        const status = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : ""));
        if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)" || dayData.in === "Alpa") {
          computedTotalAlpa++;
        }
        if (dayData.isLate || status === "Terlambat") {
          computedTotalLate++;
        }
      }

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

    const totalLate = Math.max(computedTotalLate, d.total_terlambat || 0);
    const totalAlpa = Math.max(computedTotalAlpa, d.total_alpa || 0);
    const isLateViolation = maxConsecutiveLate >= 3 || totalLate >= 3;
    const isAlpaViolation = maxConsecutiveAlpa >= 3 || totalAlpa >= 3;

    let level = 0;
    let bgClass = "border-slate-100 hover:bg-slate-50/50";
    let stickyBgClass = "bg-white border-slate-100 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]";
    let textClass = "text-slate-800";
    let subTextClass = "text-slate-400";

    if (totalLate >= 10 || totalAlpa >= 10) {
      level = 4; // Dark Red
      bgClass = "bg-rose-900 text-white hover:bg-rose-950 border-rose-950 font-bold";
      stickyBgClass = "bg-rose-900 border-rose-950 text-white shadow-xs";
      textClass = "text-white font-extrabold";
      subTextClass = "text-rose-200 font-semibold";
    } else if (totalLate >= 7 || totalAlpa >= 8) {
      level = 3; // Red
      bgClass = "bg-rose-100/90 hover:bg-rose-200/90 border-rose-300 font-semibold text-rose-950";
      stickyBgClass = "bg-rose-100 border-rose-300 text-rose-950 shadow-[2px_0_5px_-2px_rgba(225,29,72,0.25)]";
      textClass = "text-rose-950 font-extrabold";
      subTextClass = "text-rose-700 font-semibold";
    } else if (totalLate >= 5 || totalAlpa >= 6) {
      level = 2; // Orange
      bgClass = "bg-orange-100/90 hover:bg-orange-200/90 border-orange-300 font-semibold text-orange-950";
      stickyBgClass = "bg-orange-100 border-orange-300 text-orange-950 shadow-[2px_0_5px_-2px_rgba(234,88,12,0.25)]";
      textClass = "text-orange-950 font-extrabold";
      subTextClass = "text-orange-700 font-semibold";
    } else if (isLateViolation || isAlpaViolation) {
      level = 1; // Yellow
      bgClass = "bg-amber-100/90 hover:bg-amber-200/90 border-amber-300 font-semibold text-amber-950";
      stickyBgClass = "bg-amber-100 border-amber-300 text-amber-950 shadow-[2px_0_5px_-2px_rgba(217,119,6,0.25)]";
      textClass = "text-amber-950 font-extrabold";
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

  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printPeriod, setPrintPeriod] = useState("bulanan");
  const [printDate, setPrintDate] = useState(new Date().getDate());
  const [printWeek, setPrintWeek] = useState(1);
  const [printSemester, setPrintSemester] = useState("ganjil");

  const dailyTotals = React.useMemo(() => {
    const totals = { hadir: {}, terlambat: {}, izin: {}, sakit: {}, alpa: {} };
    daysToRender.forEach(d => {
      totals.hadir[d] = 0; totals.terlambat[d] = 0; totals.izin[d] = 0; totals.sakit[d] = 0; totals.alpa[d] = 0;
    });

    filteredData.forEach(item => {
      daysToRender.forEach(dayNum => {
        const dayData = (item.days || {})[dayNum];
        if (dayData) {
          const status = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : ""));
          if (status === "Sakit") totals.sakit[dayNum]++;
          else if (status === "Izin" || status === "Dinas Luar" || status === "Cuti") totals.izin[dayNum]++;
          else if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)" || status === "Belum Scan") totals.alpa[dayNum]++;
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


  const handlePrintPeriod = async () => {
    try {
      const monthName = monthOptions.find(m => m.value === filter.month)?.label || "";
      const todayDateStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

      let periodTitle = "";
      let periodSubTitle = "";
      let printDays = [];

      if (printPeriod === "harian") {
        periodTitle = `LAPORAN ABSENSI HARIAN GURU (${printDate} ${monthName.toUpperCase()} ${filter.year})`;
        periodSubTitle = `Tanggal: ${printDate} ${monthName} ${filter.year} | Target: Rekap Tenaga Pendidik`;
        printDays = [printDate];
      } else if (printPeriod === "mingguan") {
        const startDay = (printWeek - 1) * 7 + 1;
        const endDay = Math.min(printWeek * 7, daysInMonth);
        periodTitle = `LAPORAN ABSENSI MINGGUAN GURU (MINGGU KE-${printWeek})`;
        periodSubTitle = `Periode: Tanggal ${startDay} - ${endDay} ${monthName} ${filter.year}`;
        printDays = [];
        for (let i = startDay; i <= endDay; i++) printDays.push(i);
      } else if (printPeriod === "bulanan") {
        periodTitle = `LAPORAN MATRIKS ABSENSI BULANAN GURU`;
        periodSubTitle = `Bulan: ${monthName} ${filter.year}`;
        printDays = daysToRender;
      } else if (printPeriod === "semester") {
        const semMonths = printSemester === "ganjil" ? "Juli - Desember" : "Januari - Juni";
        periodTitle = `REKAPAN ABSENSI GURU 1 SEMESTER (${printSemester.toUpperCase()})`;
        periodSubTitle = `Tahun Ajaran ${filter.year}/${filter.year + 1} (${semMonths})`;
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
                <th style="width: 85px;">KODE / NIP</th>
                <th style="text-align: left;">NAMA GURU</th>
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
                <td colspan="3" style="text-align: right; font-weight: bold;">TOTAL KESELURUHAN GURU:</td>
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
                <th style="text-align: left; min-width: 140px;">NAMA GURU</th>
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
                      <div style="font-size: 8px; opacity: 0.8;">${s.nis || ''}</div>
                    </td>
                    <td class="bg-hadir">${s.total_hadir || 0}</td>
                    <td class="bg-terlambat">${s.total_terlambat || 0}</td>
                    <td class="bg-izin">${s.total_izin || 0}</td>
                    <td class="bg-sakit">${s.total_sakit || 0}</td>
                    <td class="bg-alpa">${s.total_alpa || 0}</td>
                    ${printDays.map(d => {
                      const dayData = (s.days || {})[d];
                      if (!dayData) return `<td>-</td>`;
                      if (dayData.isHoliday || dayData.status === "Libur" || dayData.in === "Libur" || dayData.out === "Libur") {
                        return `<td class="bg-sakit" style="background-color: #ffe4e6; color: #9f1239; font-weight: bold;">L</td>`;
                      }
                      const status = dayData.status || (dayData.isLate ? "Terlambat" : (dayData.in || dayData.out ? "Hadir" : ""));
                      if (status === "Sakit") return `<td class="bg-sakit">S</td>`;
                      if (status === "Izin" || status === "Dinas Luar") return `<td class="bg-izin">I</td>`;
                      if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)" || status === "Belum Scan") return `<td class="bg-alpa">A</td>`;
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
              <tr class="bg-terlambat" style="background-color: #fef2f2;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #991b1b;">TOTAL TERLAMBAT (TLT):</td>
                <td>-</td><td>${filteredData.reduce((acc, s) => acc + (s.total_terlambat || 0), 0)}</td>
                <td>-</td><td>-</td><td>-</td>
                ${printDays.map(d => `<td>${dailyTotals.terlambat[d] || 0}</td>`).join('')}
              </tr>
              <tr class="bg-izin" style="background-color: #eff6ff;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #1e3a8a;">TOTAL IZIN (IZN):</td>
                <td>-</td><td>-</td><td>${filteredData.reduce((acc, s) => acc + (s.total_izin || 0), 0)}</td>
                <td>-</td><td>-</td>
                ${printDays.map(d => `<td>${dailyTotals.izin[d] || 0}</td>`).join('')}
              </tr>
              <tr class="bg-sakit" style="background-color: #fffbeb;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: #92400e;">TOTAL SAKIT (SKT):</td>
                <td>-</td><td>-</td><td>-</td><td>${filteredData.reduce((acc, s) => acc + (s.total_sakit || 0), 0)}</td>
                <td>-</td>
                ${printDays.map(d => `<td>${dailyTotals.sakit[d] || 0}</td>`).join('')}
              </tr>
              <tr class="bg-alpa" style="background-color: #0f172a; color: white;">
                <td colspan="2" style="text-align: right; font-weight: bold; color: white;">TOTAL ALPA (ALP):</td>
                <td style="color:white;">-</td><td style="color:white;">-</td><td style="color:white;">-</td><td style="color:white;">-</td>
                <td style="color: #ef4444; font-weight: bold;">${filteredData.reduce((acc, s) => acc + (s.total_alpa || 0), 0)}</td>
                ${printDays.map(d => `<td style="color:white;">${dailyTotals.alpa[d] || 0}</td>`).join('')}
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
              <p>Mengetahui,<br>Kepala Sekolah</p>
              <div class="sig-space"></div>
              <p style="text-decoration: underline; font-weight: bold;">( ________________________ )</p>
              <p style="font-size: 9px; color: #64748b;">NIP. -</p>
            </div>
            <div class="sig-box">
              <p>Dicetak Oleh,<br>Pengelola Kepegawaian / SDM</p>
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
    { value: 1, label:"Januari" }, { value: 2, label:"Februari" }, { value: 3, label:"Maret" },
    { value: 4, label:"April" }, { value: 5, label:"Mei" }, { value: 6, label:"Juni" },
    { value: 7, label:"Juli" }, { value: 8, label:"Agustus" }, { value: 9, label:"September" },
    { value: 10, label:"Oktober" }, { value: 11, label:"November" }, { value: 12, label:"Desember" }
  ];
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

  const getDayBadge = (dayData, personRole = "guru", dateStr = "") => {
    const holidayInfo = dateStr ? getHolidayInfoForDate(academicCalendar, calendarCategories, dateStr, personRole) : null;
    if (!dayData && !holidayInfo) return <span className="text-[10px] text-slate-300 font-bold">-</span>;

    const effectiveData = dayData || { isHoliday: true, status: "Libur", note: holidayInfo?.reason || "Libur Kalender Akademik" };
    const status = effectiveData.status || (effectiveData.isLate ? "Terlambat" : (effectiveData.in || effectiveData.out ? "Hadir" : ""));
    const inTime = formatAttendanceTime(effectiveData.in);
    const outTime = formatAttendanceTime(effectiveData.out);
    const hasRealTaps = Boolean(inTime && inTime !== "Libur") || Boolean(outTime && outTime !== "Libur");

    const isExplicitHoliday = effectiveData.isHoliday || status === "Libur" || effectiveData.in === "Libur" || effectiveData.out === "Libur";
    const isScheduledHoliday = Boolean(holidayInfo) && !hasRealTaps;

    if (isExplicitHoliday || isScheduledHoliday) {
      const rawNote = effectiveData.note || '';
      const isInternal = rawNote.toLowerCase().includes("mesin") || rawNote.startsWith("Dari mesin") || rawNote.startsWith("Alpa Otomatis") || rawNote.startsWith("Hadir (Hari Libur");
      const cleanNote = (!isInternal && rawNote !== "-") ? rawNote : '';
      const noteText = cleanNote || holidayInfo?.reason || "Libur Kalender Akademik";
      return (
        <div 
          className="text-[9px] font-black leading-tight p-1 rounded-[var(--ui-radius-small)] bg-rose-100 text-rose-800 border border-rose-300 text-center flex flex-col items-center justify-center min-h-[36px] shadow-2xs"
          style={{ color: "#9f1239" }}
          title={`Libur: ${noteText}`}
        >
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-[var(--ui-radius-pill)] bg-rose-200 text-rose-800 text-[7.5px] font-black uppercase tracking-tight">
            <span>LIBUR</span>
          </span>
          <span className="text-[7.5px] font-extrabold text-rose-800 block leading-tight text-center line-clamp-2 max-w-[62px] break-words" title={noteText}>
            {noteText}
          </span>
        </div>
      );
    }
    
    if (status === "Alpa" || status === "Alpa (Tanpa Keterangan)" || status === "Belum Scan") {
      return (
        <span 
          className="px-1.5 py-1 rounded-[var(--ui-radius-small)] text-[8px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200/90 block truncate text-center shadow-2xs" 
          title={dayData?.note || 'Alpa'}
        >
          ALPA
        </span>
      );
    }
    if (status === "Sakit") {
      return (
        <span 
          className="px-1.5 py-1 rounded-[var(--ui-radius-small)] text-[8px] font-black uppercase bg-yellow-50 text-amber-700 border border-yellow-200 block truncate text-center" 
          title={dayData?.note || 'Sakit'}
        >
          SAKIT
        </span>
      );
    }
    if (status === "Izin") {
      return (
        <span 
          className="px-1.5 py-1 rounded-[var(--ui-radius-small)] text-[8px] font-black uppercase bg-indigo-50 text-indigo-700 border border-indigo-200 block truncate text-center" 
          title={dayData?.note || 'Izin'}
        >
          IZIN
        </span>
      );
    }
    if (status === "Dinas Luar") {
      return (
        <span 
          className="px-1.5 py-1 rounded-[var(--ui-radius-small)] text-[8px] font-black uppercase bg-indigo-50 text-indigo-700 border border-indigo-200 block truncate text-center" 
          title={dayData?.note || 'Dinas Luar'}
        >
          DINAS
        </span>
      );
    }
    const renderTaps = (dayData) => {
      const inTime = formatAttendanceTime(dayData.in);
      const outTime = formatAttendanceTime(dayData.out);
      const rawNote = dayData.note || '';
      const isCorrection = /koreksi|override|super\s*admin/i.test(rawNote);
      const noteText = (!isSuperAdmin && isCorrection) ? '' : ((!rawNote.startsWith("Dari mesin") && !rawNote.startsWith("Mesin")) ? rawNote : '');
      const isMissingIn = !inTime && Boolean(outTime);

      const titleAttr = isMissingIn 
        ? (noteText ? `Catatan: ${noteText} (Tidak Absen Pagi - Hanya Pulang: ${outTime})` : `Tidak Absen Pagi (Hanya Tap Pulang: ${outTime})`)
        : (noteText ? `Catatan: ${noteText}` : undefined);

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
        <div className="flex flex-col items-center gap-0.5" title={titleAttr}>
          {Boolean(noteText) && (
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
          <div className="border-t border-black/10 w-full my-0.5"></div>
          <div className={isMissingIn ? "font-extrabold text-slate-800 text-[9px]" : ""}>{outTime || '--:--'}</div>
        </div>
      );
    };

    if (status === "Terlambat" || dayData.isLate) {
      return (
        <div 
          className="text-[9px] font-black leading-tight p-1 rounded-[var(--ui-radius-small)] bg-rose-100 text-rose-900 border border-rose-300 text-center flex flex-col items-center justify-center min-h-[36px]" 
        >
          {renderTaps(dayData)}
        </div>
      );
    }
    const isMissingIn = !inTime && Boolean(outTime);

    if (isMissingIn) {
      return (
        <div 
          className="text-[9px] font-black leading-tight p-1 rounded-[var(--ui-radius-small)] bg-amber-50/90 text-amber-950 border border-amber-300 text-center flex flex-col items-center justify-center min-h-[36px] shadow-2xs" 
        >
          {renderTaps(dayData)}
        </div>
      );
    }

    const rawNote = dayData.note || '';
    const noteText = (!rawNote.startsWith("Dari mesin") && !rawNote.startsWith("Mesin")) ? rawNote : '';
    if (noteText && !noteText.toLowerCase().includes("mesin")) {
      return (
        <div 
          className="text-[9px] font-black leading-tight p-1 rounded-[var(--ui-radius-small)] bg-emerald-100 text-emerald-900 border border-emerald-300 text-center flex flex-col items-center justify-center min-h-[36px]" 
        >
          {renderTaps(dayData)}
        </div>
      );
    }

    return (
      <div 
        className="text-[9px] font-black leading-tight p-1 rounded-[var(--ui-radius-small)] bg-emerald-100 text-emerald-800 border border-emerald-200 text-center flex flex-col items-center justify-center min-h-[36px]" 
      >
        {renderTaps(dayData)}
      </div>
    );
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {!isNested && (
        <PageHeader 
          title={subTab === 'surat' ? "Manajemen Surat Izin/Sakit Guru" : "Laporan & Rekap Absensi Guru"}
          description={subTab === 'surat' ? "Kelola permohonan izin, sakit, dan dinas luar guru serta proses persetujuan (ACC)." : "Pantau laporan kehadiran bulanan dan cetak rapor evaluasi kinerja guru."}
          icon={subTab === 'surat' ? UserX : Users}
          tabs={[
            { id: 'matriks', label: 'Rekap Matriks Kehadiran', icon: Calendar },
            { id: 'surat', label: 'Manajemen Surat Izin/Sakit', icon: UserX },
            { id: 'perguru', label: 'Data Kinerja & Rapor Guru', icon: Award }
          ]}
          activeTab={subTab}
          onTabChange={setSubTab}
        />
      )}

      {/* When isNested, show Segmented Tabs at top so user can switch between Matriks and Surat */}
      {isNested && (
        <div className="bg-white p-1.5 rounded-xl border border-slate-200/80 shadow-xs">
          <div className="bg-slate-100/90 p-1.5 rounded-[var(--ui-radius-control)] flex items-center gap-1.5 border border-slate-200/70 shadow-2xs">
            {[
              { id: 'matriks', label: 'Rekap Matriks Kehadiran', icon: Calendar },
              { id: 'surat', label: 'Manajemen Surat Izin/Sakit', icon: UserX },
              { id: 'perguru', label: 'Rapor Kinerja Guru', icon: Award }
            ].map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`flex-1 py-2.5 px-3.5 rounded-[var(--ui-radius-small)] text-xs font-bold transition-all border-none cursor-pointer flex items-center justify-center gap-2 ${
                  subTab === t.id
                    ? 'bg-white text-emerald-700 font-black shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900 bg-transparent hover:bg-white/60'
                }`}
              >
                <t.icon size={15} className={subTab === t.id ? 'text-emerald-600' : 'text-slate-400'} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {subTab === 'surat' ? (
        <AbsensiGuruStaff personType="guru" />
      ) : (
        <>
          <div className="ui-card p-4 sm:p-5 flex flex-col gap-4 relative z-30 shadow-xs border border-slate-200/80">
            {/* Top Filter Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="min-w-0">
            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Cari Guru</label>
            <div className="relative w-full">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Nama / NIP..." 
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-none focus:bg-white focus:border-[var(--ui-primary)] transition-all"
              />
            </div>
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
                { value:"monthly", label:"Bulanan" },
                { value:"weekly", label:"Mingguan" }
              ]}
            />
          </div>
          <div className="min-w-0">
            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Urutkan</label>
            <div className="flex items-center gap-1 w-full min-w-0">
              <div className="flex-1 min-w-0">
                <CustomSelect
                  value={sortBy}
                  onChange={val => setSortBy(val)}
                  options={[
                    { value: "code", label: "Kode Guru" },
                    { value: "name", label: "Nama (A-Z)" },
                    { value: "hadir", label: "Total Hadir" },
                    { value: "terlambat", label: "Total Terlambat" },
                    { value: "alpa", label: "Total Alpa" }
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => setSortDir(prev => prev === "asc" ? "desc" : "asc")}
                title={sortDir === "asc" ? "Naik" : "Turun"}
                className={`shrink-0 w-9 h-9 p-0 flex items-center justify-center rounded-[var(--ui-radius-small)] border text-xs font-bold transition-all cursor-pointer ${
                  sortDir === 'desc' 
                    ? 'bg-slate-800 text-white border-slate-800 shadow-xs' 
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <ArrowUpDown size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Button 
                variant="outline"
                type="button"
                onClick={() => setWaDropdownOpen(!waDropdownOpen)}
                disabled={sendingWA}
                className="px-3.5 py-2 bg-emerald-50/90 hover:bg-emerald-100 text-emerald-800 border-emerald-200 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <Share2 size={14} className="shrink-0 text-emerald-600" />
                <span>{sendingWA ?"Kirim..." :"Kirim WA"}</span>
              </Button>
              {waDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-[var(--ui-radius-small)] shadow-sm z-50 py-1 overflow-hidden animate-in fade-in duration-150">
                  <button 
                    type="button"
                    onClick={() =>handleBlastWA("daily")}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer border-none bg-transparent"
                  >
                    Rekap Harian
                  </button>
                  <button 
                    type="button"
                    onClick={() =>handleBlastWA("monthly")}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer border-none bg-transparent"
                  >
                    Rekap Bulanan
                  </button>
                </div>
              )}
            </div>

            {isSuperAdmin && (
              <Button 
                variant="outline"
                type="button"
                onClick={() => setIsSuperAdminModalOpen(true)}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white border-slate-900 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shadow-xs"
                title="Koreksi Jam Absensi (Khusus Super Admin)"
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
          </div>

          <div className="flex items-center gap-2 shrink-0 justify-end">
            <Button 
              variant="outline"
              type="button"
              onClick={handleExport}
              disabled={loading || data.length === 0}
              className="px-3.5 py-2 bg-emerald-50/90 hover:bg-emerald-100 text-emerald-700 border-emerald-200/90 flex items-center justify-center gap-1.5 text-xs font-black cursor-pointer shadow-xs disabled:opacity-50"
            >
              <FileSpreadsheet size={14} className="shrink-0 text-emerald-600" />
              <span>Excel</span>
            </Button>

            <Button 
              variant="outline"
              type="button"
              onClick={handleExportPDF}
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



      {/* ── TAB CONTENT: MATRIKS ── */}
      {subTab ==='matriks' && (
        <>
          {/* Daily Attendance KPI Summary Cards (Guru) */}
          {isCurrentMonthYear && data.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4">
              {/* Card 1: Guru Hadir */}
              <div 
                onClick={() => { setDailyDetailModal('present'); setDailySearchQuery(''); }}
                className="group relative bg-white rounded-[var(--ui-radius-card)] p-2.5 sm:p-4 border border-[var(--ui-border-soft)] shadow-[var(--ui-shadow-card)] hover:shadow-[var(--ui-shadow-card-hover)] hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden touch-manipulation"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
                  <div className="min-w-0">
                    <span className="text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-600 block mb-0.5 truncate">
                      <span className="sm:hidden">Hadir (Hari Ini)</span>
                      <span className="hidden sm:inline">Total Guru Hadir (Hari Ini)</span>
                    </span>
                    <div className="flex items-baseline gap-1">
                      <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight leading-none">
                        {presentTeachersToday.length}
                      </h3>
                      <span className="text-[10px] sm:text-xs font-bold text-slate-400">/{data.length}</span>
                    </div>
                  </div>
                  <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-[var(--ui-radius-control)] bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-xs self-end sm:self-start">
                    <UserCheck size={16} className="sm:w-5 sm:h-5" strokeWidth={2.5} />
                  </div>
                </div>
                
                <div className="mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px]">
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-pill)] border border-emerald-200/60 text-[9px] sm:text-[10px] truncate">
                    {data.length > 0 ? Math.round((presentTeachersToday.length / data.length) * 100) : 0}% Hadir
                  </span>
                  <span className="hidden sm:flex font-bold text-slate-400 group-hover:text-emerald-700 items-center gap-1 transition-colors">
                    Lihat &rarr;
                  </span>
                </div>
              </div>

              {/* Card 2: Guru Terlambat */}
              <div 
                onClick={() => { setDailyDetailModal('late'); setDailySearchQuery(''); }}
                className="group relative bg-white rounded-[var(--ui-radius-card)] p-2.5 sm:p-4 border border-[var(--ui-border-soft)] shadow-[var(--ui-shadow-card)] hover:shadow-[var(--ui-shadow-card-hover)] hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden touch-manipulation"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
                  <div className="min-w-0">
                    <span className="text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider text-amber-600 block mb-0.5 truncate">
                      Terlambat (Hari Ini)
                    </span>
                    <div className="flex items-baseline gap-1">
                      <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight leading-none">
                        {lateTeachersToday.length}
                      </h3>
                      <span className="text-[10px] sm:text-xs font-bold text-slate-400">Guru</span>
                    </div>
                  </div>
                  <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-[var(--ui-radius-control)] bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-amber-500 group-hover:text-white transition-all shadow-xs self-end sm:self-start">
                    <Clock size={16} className="sm:w-5 sm:h-5" strokeWidth={2.5} />
                  </div>
                </div>
                
                <div className="mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px]">
                  <span className={`font-bold px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-pill)] border text-[9px] sm:text-[10px] truncate ${
                    lateTeachersToday.length > 0 
                      ? 'text-amber-700 bg-amber-50 border-amber-200/60' 
                      : 'text-slate-500 bg-slate-50 border-slate-200/60'
                  }`}>
                    {lateTeachersToday.length > 0 ? `${lateTeachersToday.length} Telat` : 'Nihil'}
                  </span>
                  <span className="hidden sm:flex font-bold text-slate-400 group-hover:text-amber-600 items-center gap-1 transition-colors">
                    Lihat &rarr;
                  </span>
                </div>
              </div>

              {/* Card 3: Guru Belum Hadir / Izin / Sakit */}
              <div 
                onClick={() => { setDailyDetailModal('absent'); setDailySearchQuery(''); }}
                className="group relative bg-white rounded-[var(--ui-radius-card)] p-2.5 sm:p-4 border border-[var(--ui-border-soft)] shadow-[var(--ui-shadow-card)] hover:shadow-[var(--ui-shadow-card-hover)] hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer flex flex-col justify-between overflow-hidden touch-manipulation"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3">
                  <div className="min-w-0">
                    <span className="text-[9.5px] sm:text-[11px] font-black uppercase tracking-wider text-rose-600 block mb-0.5 truncate">
                      <span className="sm:hidden">Tidak Hadir (Hari Ini)</span>
                      <span className="hidden sm:inline">Belum Hadir / Izin / Sakit (Hari Ini)</span>
                    </span>
                    <div className="flex items-baseline gap-1">
                      <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight leading-none">
                        {absentTeachersToday.length}
                      </h3>
                      <span className="text-[10px] sm:text-xs font-bold text-slate-400">Guru</span>
                    </div>
                  </div>
                  <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-[var(--ui-radius-control)] bg-rose-50 text-rose-600 border border-rose-200/60 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-rose-600 group-hover:text-white transition-all shadow-xs self-end sm:self-start">
                    <UserX size={16} className="sm:w-5 sm:h-5" strokeWidth={2.5} />
                  </div>
                </div>
                
                <div className="mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px]">
                  <span className="font-bold text-rose-700 bg-rose-50 px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-pill)] border border-rose-200/60 text-[9px] sm:text-[10px] truncate">
                    {absentTeachersToday.length > 0 ? `${absentTeachersToday.length} Guru` : 'Nihil'}
                  </span>
                  <span className="hidden sm:flex font-bold text-slate-400 group-hover:text-rose-600 items-center gap-1 transition-colors">
                    Kelola &rarr;
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="ui-card shadow-xs border border-slate-200/80 overflow-hidden relative z-10">
          <div className="px-4 py-2.5 border-b border-slate-200/80 bg-slate-50/80 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
             <div className="text-xs font-bold text-slate-700 shrink-0 flex items-center gap-2">
               <span>Menampilkan Matriks Kehadiran</span>
               <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-white border border-slate-200 text-slate-800 font-black text-[10px] shadow-2xs">
                 {filteredData.length} Guru
               </span>
             </div>
             <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#DCFCE7] text-[#166534] font-bold text-[9.5px] border border-[#166534]/20 shadow-2xs">
                  <Check size={10} strokeWidth={2.6} className="shrink-0" /> Hadir Normal
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FFEDD5] text-[#9A3412] font-bold text-[9.5px] border border-[#9A3412]/20 shadow-2xs">
                  <Clock size={10} strokeWidth={2.5} className="shrink-0" /> Terlambat (TLT)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#DBEAFE] text-[#1E40AF] font-bold text-[9.5px] border border-[#1E40AF]/20 shadow-2xs">
                  <Mail size={10} strokeWidth={2.5} className="shrink-0" /> Izin / Dinas
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FEF9C3] text-[#854D0E] font-bold text-[9.5px] border border-[#854D0E]/20 shadow-2xs">
                  <PlusCircle size={10} strokeWidth={2.5} className="shrink-0" /> Sakit (SKT)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#FEE2E2] text-[#991B1B] font-bold text-[9.5px] border border-[#991B1B]/20 shadow-2xs">
                  <X size={10} strokeWidth={2.6} className="shrink-0" /> Alpa (ALP)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#F3E8FF] text-[#6B21A8] font-bold text-[9.5px] border border-[#6B21A8]/20 shadow-2xs">
                  <Calendar size={10} strokeWidth={2.5} className="shrink-0" /> Libur
                </span>

                {showAllLegend && (
                  <>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#EADACB] text-[#633B24] font-bold text-[9.5px] border border-[#633B24]/20 shadow-2xs">
                      <Sunrise size={10} strokeWidth={2.5} className="shrink-0" /> Tdk Absen Pagi
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#CCFBF1] text-[#115E59] font-bold text-[9.5px] border border-[#115E59]/20 shadow-2xs">
                      <FileCheck size={10} strokeWidth={2.5} className="shrink-0" /> Hadir + Ket
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-[#F1F5F9] text-[#475569] font-bold text-[9.5px] border border-[#475569]/20 shadow-2xs">
                      <Minus size={10} strokeWidth={2.5} className="shrink-0" /> Kosong (-)
                    </span>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowAllLegend((prev) => !prev)}
                  className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-white hover:bg-[#f7f7f7] text-[#777777] hover:text-[#4b4b4b] font-bold text-[9.5px] border border-[#e5e5e5] cursor-pointer transition-colors"
                >
                  {showAllLegend ? 'Ringkas' : '+3 Lainnya'}
                </button>
             </div>
          </div>
          
          <div className="overflow-x-auto relative">
            <table className="w-full text-left border-collapse min-w-max">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] uppercase tracking-wider">
                  <th className="px-2.5 py-3 w-12 font-black text-center border-r border-slate-200">No</th>
                  <th className="px-4 py-3 font-black sticky left-0 bg-slate-50 z-10 border-r border-slate-200">Nama Guru</th>
                  <th className="px-3 py-3 font-black text-center border-r border-slate-200">Hdr</th>
                  <th className="px-3 py-3 font-black text-center border-r border-slate-200">Tlt</th>
                  <th className="px-3 py-3 font-black text-center border-r border-slate-200">Izn</th>
                  <th className="px-3 py-3 font-black text-center border-r border-slate-200">Skt</th>
                  <th className="px-3 py-3 font-black text-center border-r border-slate-200">Alp</th>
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
                         <td className="px-2.5 py-2.5 text-center text-slate-400 font-bold text-xs border-r border-slate-200">
                            {(currentPage - 1) * itemsPerPage + idx + 1}
                         </td>
                         <td className={`px-3.5 py-2.5 sticky left-0 border-r z-10 min-w-[190px] ${v.stickyBgClass}`}>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`font-bold text-xs truncate max-w-[140px] ${v.textClass}`} title={d.name}>{d.name}</span>
                              {v.level > 0 && (
                                <span title={v.level === 4 ? "Pelanggaran SP (≥10x)" : v.level === 3 ? "Pelanggaran Berat (Telat ≥7x / Alpa ≥8x)" : v.level === 2 ? "Pelanggaran Sedang (Telat ≥5x / Alpa ≥6x)" : "Peringatan (Telat ≥3x / Alpa ≥3x)"}>
                                  <AlertTriangle 
                                    size={13} 
                                    className={`shrink-0 ${v.level === 4 ? "text-amber-300 animate-pulse" : v.level === 3 ? "text-rose-600" : v.level === 2 ? "text-orange-500" : "text-amber-500"}`} 
                                  />
                                </span>
                              )}
                            </div>
                            <div className={`text-[9px] ${v.subTextClass} font-semibold truncate`}>{d.nis || d.class_name || 'Guru'}</div>
                         </td>
                         <td className="px-3 py-3 text-center font-black text-emerald-600 border-r border-slate-100">{d.total_hadir}</td>
                         <td className="px-3 py-3 text-center font-black text-rose-600 border-r border-slate-100">{d.total_terlambat}</td>
                         <td className="px-3 py-3 text-center font-black text-indigo-600 border-r border-slate-100">{d.total_izin}</td>
                         <td className="px-3 py-3 text-center font-black text-amber-700 border-r border-slate-100">{d.total_sakit}</td>
                         <td className="px-3 py-3 text-center font-black text-slate-800 border-r border-slate-100">{d.total_alpa}</td>
                         {daysToRender.map((dayNum) => {
                             const dayData = d.days[dayNum];
                             return (
                                <td 
                                  key={dayNum} 
                                  onClick={() => handleCellClick(d, dayNum)}
                                  className="px-1 py-2 text-center border-r border-slate-100 min-w-[70px] cursor-pointer hover:bg-emerald-50/60 hover:ring-1 hover:ring-emerald-300 transition-all relative select-none"
                                  title={`Klik untuk input/edit surat izin atau sakit (Tgl ${dayNum})`}
                                >
                                   {dayData?.pending_permission && (
                                     <div className="absolute top-1 right-1 w-2 h-2 bg-amber-400 rounded-full border border-white shadow-sm" title="Menunggu Persetujuan"></div>
                                   )}
                                   {getDayBadge(dayData, d.role || "guru", `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`)}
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
            totalPages={totalPages}
            totalItems={filteredData.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(val) => { setItemsPerPage(val); setCurrentPage(1); }}
          />

          {/* Legenda Indikator Matriks Kehadiran Guru */}
          <div className="mt-3.5 p-3.5 bg-slate-50/90 border border-slate-200/80 rounded-[var(--ui-radius-card)] flex flex-col gap-2.5 text-xs shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-slate-200/70">
              <div className="flex items-center gap-1.5 font-black uppercase text-slate-500 text-[10px] tracking-wider shrink-0">
                <Info size={13} className="text-slate-400" />
                <span>Keterangan Tanda &amp; Warna Sel Matriks Kehadiran Guru:</span>
              </div>
              <span className="text-[10px] text-slate-400 font-medium">Klik pada sel guru untuk melihat log detail atau input keterangan presensi</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#DCFCE7] text-[#166534] font-bold text-[10px] border border-[#166534]/20 shadow-2xs">
                <Check size={11} strokeWidth={2.6} className="shrink-0" /> Hadir Normal
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#FFEDD5] text-[#9A3412] font-bold text-[10px] border border-[#9A3412]/20 shadow-2xs">
                <Clock size={11} strokeWidth={2.5} className="shrink-0" /> Terlambat (TLT)
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-[#DBEAFE] text-[#1E40AF] font-bold text-[10px] border border-[#1E40AF]/20 shadow-2xs">
                <Mail size={11} strokeWidth={2.5} className="shrink-0" /> Izin / Dinas Luar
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
                {showAllLegend ? 'Ringkas' : '+3 Lainnya'}
              </button>
            </div>
          </div>
        </div>
        </>
      )}

      {/* Interactive Modal for Daily Attendance Lists (Guru) */}
      {dailyDetailModal && (
        <Modal
          isOpen={Boolean(dailyDetailModal)}
          onClose={() => { setDailyDetailModal(null); setDailySearchQuery(''); }}
          title="Monitoring Kehadiran Guru Hari Ini"
          maxWidth="max-w-2xl"
        >
          <div className="space-y-3.5">
            {/* Segmented Filter Tabs inside Modal */}
            <div className="flex items-center gap-1.5 p-1 bg-[var(--ui-surface-muted)] rounded-[var(--ui-radius-control)] border border-[var(--ui-border-muted)] overflow-x-auto">
              <button
                type="button"
                onClick={() => setDailyDetailModal('present')}
                className={`flex-1 min-w-[120px] py-1.5 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                  dailyDetailModal === 'present'
                    ? 'bg-white text-emerald-700 border-emerald-200 shadow-xs'
                    : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                }`}
              >
                <UserCheck size={14} className="shrink-0 text-emerald-600" />
                <span>Masuk ({presentTeachersToday.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDailyDetailModal('late')}
                className={`flex-1 min-w-[120px] py-1.5 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                  dailyDetailModal === 'late'
                    ? 'bg-white text-amber-700 border-amber-200 shadow-xs'
                    : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                }`}
              >
                <Clock size={14} className="shrink-0 text-amber-600" />
                <span>Terlambat ({lateTeachersToday.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDailyDetailModal('absent')}
                className={`flex-1 min-w-[140px] py-1.5 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                  dailyDetailModal === 'absent'
                    ? 'bg-white text-rose-700 border-rose-200 shadow-xs'
                    : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                }`}
              >
                <UserX size={14} className="shrink-0 text-rose-600" />
                <span>Belum Hadir ({absentTeachersToday.length})</span>
              </button>
            </div>

            {/* Search Input in Modal */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={dailySearchQuery}
                onChange={e => setDailySearchQuery(e.target.value)}
                placeholder="Cari nama guru, NIP, atau mata pelajaran..."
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
                  ? presentTeachersToday 
                  : dailyDetailModal === 'late' 
                    ? lateTeachersToday 
                    : absentTeachersToday;

                const filtered = currentList.filter(t => {
                  if (!dailySearchQuery) return true;
                  const q = dailySearchQuery.toLowerCase();
                  const name = String(t.name || '').toLowerCase();
                  const code = String(t.nis || t.code || '').toLowerCase();
                  const subj = String(t.class_name || t.subject || '').toLowerCase();
                  return name.includes(q) || code.includes(q) || subj.includes(q);
                });

                if (filtered.length === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-slate-400 font-bold flex flex-col items-center justify-center gap-2">
                      <Users size={28} className="text-slate-300 stroke-[1.5]" />
                      <span>{dailySearchQuery ? 'Tidak ada guru yang sesuai pencarian.' : 'Tidak ada data guru untuk kategori ini.'}</span>
                    </div>
                  );
                }

                return filtered.map((t, idx) => {
                  const dayData = (t.days || {})[todayNum] || {};
                  const isLate = dayData.isLate || dayData.status === "Terlambat";
                  const status = dayData?.status || dayData?.in || "Belum Scan";
                  const isCorrection = /koreksi|override|super\s*admin/i.test(dayData?.note || '');
                  const displayNote = dayData?.note && !dayData.note.includes("Alpa Otomatis") && (isSuperAdmin || !isCorrection) ? dayData.note : null;

                  let avatarColor = 'bg-emerald-100 text-emerald-700 border-emerald-200/60';
                  if (dailyDetailModal === 'late') avatarColor = 'bg-amber-100 text-amber-700 border-amber-200/60';
                  if (dailyDetailModal === 'absent') avatarColor = 'bg-rose-100 text-rose-700 border-rose-200/60';

                  return (
                    <div key={t.nis || t.code || idx} className="p-2.5 px-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--ui-surface-muted)] transition-colors">
                      <div className="min-w-0 flex-1 flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-full text-xs font-black flex items-center justify-center shrink-0 border ${avatarColor}`}>
                          {t.name ? t.name.charAt(0).toUpperCase() : 'G'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-800 truncate text-[12px]" title={t.name}>{t.name}</div>
                          <div className="text-[10px] text-slate-400 font-semibold flex items-center gap-1.5 truncate">
                            <span>Kode: {t.nis || t.code || '-'}</span>
                            {(t.class_name || t.subject) && <span className="text-slate-600 font-bold">• {t.class_name || t.subject}</span>}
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
                            <span className={`px-2 py-0.5 font-extrabold rounded-[var(--ui-radius-control)] text-[10px] border shadow-xs ${
                              isLate ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}>
                              {formatAttendanceTime(dayData.in) || "Hadir"} {isLate && "(T)"}
                            </span>
                          )
                        )}

                        {dailyDetailModal === 'late' && (
                          <span className="px-2 py-0.5 bg-rose-50 text-rose-700 font-extrabold rounded-[var(--ui-radius-control)] text-[10px] border border-rose-200 shadow-xs">
                            {formatAttendanceTime(dayData.in) || "Terlambat"}
                          </span>
                        )}

                        {dailyDetailModal === 'absent' && (
                          <span className={`px-2 py-0.5 font-extrabold rounded-[var(--ui-radius-control)] text-[10px] border shadow-xs ${
                            status === "Sakit" ? "bg-amber-50 text-amber-700 border-amber-200" :
                            status === "Izin" ? "bg-indigo-50 text-indigo-700 border-indigo-200" :
                            status === "Dinas Luar" ? "bg-teal-50 text-teal-700 border-teal-200" :
                            status === "Cuti" ? "bg-sky-50 text-sky-700 border-sky-200" :
                            "bg-rose-50 text-rose-700 border-rose-200"
                          }`}>
                            {status === "Alpa" || status === "Alpa (Tanpa Keterangan)" ? "Belum Scan" : status}
                          </span>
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

      {/* ── TAB CONTENT: DATA PER GURU ── */}
      {subTab ==='perguru' && (
        <div className="relative z-10 ui-card bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] shadow-xs overflow-hidden">
          <div className="p-3.5 sm:p-4 border-b border-slate-200/80 bg-slate-50/70 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h4 className="text-xs font-black text-slate-800">Rekap Kinerja &amp; Rapor Evaluasi Guru</h4>
              <p className="text-[11px] text-slate-500 font-medium">Beban mengajar (JP), akumulasi poin kinerja, dan evaluasi ketidakhadiran per guru</p>
            </div>
            <span className="text-xs text-slate-600 font-bold bg-white px-3 py-1 rounded-[var(--ui-radius-pill)] border border-slate-200 shadow-2xs">
              Total: <strong className="text-emerald-700">{filteredData.length} Guru</strong>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[10px] text-slate-500 uppercase bg-slate-50/80 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-black text-center w-12">No</th>
                  <th className="px-4 py-3 font-black">Nama Guru</th>
                  <th className="px-4 py-3 font-black text-center">Hadir</th>
                  <th className="px-4 py-3 font-black text-center">Telat</th>
                  <th className="px-4 py-3 font-black text-center">Izin</th>
                  <th className="px-4 py-3 font-black text-center">Sakit</th>
                  <th className="px-4 py-3 font-black text-center">Alpa</th>
                  <th className="px-4 py-3 font-black text-center">Target JP</th>
                  <th className="px-4 py-3 font-black text-center">Skor Kinerja</th>
                  <th className="px-4 py-3 font-black text-center w-28">Rapor</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="text-center py-8 text-slate-400 font-bold">
                      Guru tidak ditemukan atau belum ada data absensi.
                    </td>
                  </tr>
                ) : (
                  paginatedData.map((d, idx) => {
                    const matchedGuru = (teachers || []).find(g => String(g.code).trim().toLowerCase() === String(d.nis).trim().toLowerCase());
                    const targetJP = matchedGuru?.targetWeeklyJp || 24;
                    const deductions = (d.total_alpa || 0) * 5 + (d.total_terlambat || 0) * 1;
                    const score = Math.max(0, 100 - deductions);

                    return (
                      <tr key={d.nis} className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3 text-center text-slate-400 font-bold">
                          {(currentPage - 1) * itemsPerPage + idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-extrabold text-slate-900">{d.name}</p>
                          <p className="text-[10px] text-slate-400 font-bold mt-0.5">{d.nis ||"-"} • {d.class_name ||"Guru"}</p>
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-600">{d.total_hadir}</td>
                        <td className="px-4 py-3 text-center font-bold text-amber-600">{d.total_terlambat}</td>
                        <td className="px-4 py-3 text-center font-bold text-indigo-600">{d.total_izin}</td>
                        <td className="px-4 py-3 text-center font-bold text-yellow-600">{d.total_sakit}</td>
                        <td className="px-4 py-3 text-center font-bold text-rose-500">{d.total_alpa}</td>
                        <td className="px-4 py-3 text-center font-bold text-slate-600">{targetJP} JP</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-2.5 py-1 rounded-[var(--ui-radius-pill)] font-black text-xs border shadow-2xs ${
                            score >= 85 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : score >= 70 ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-rose-50 text-rose-600 border-rose-200'
                          }`}>
                            {score} Poin
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Button 
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedTeacherForRapor(d)}
                            className="flex items-center justify-center gap-1 mx-auto cursor-pointer text-xs font-bold"
                          >
                            <Printer size={12} /> Cetak Rapor
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination 
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredData.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(val) => { setItemsPerPage(val); setCurrentPage(1); }}
          />
        </div>
      )}
      </>
      )}

      {/* Modal Cetak Rapor Guru */}
      {selectedTeacherForRapor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[var(--ui-radius-card)] shadow-sm w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                <FileText size={16} className="text-rose-500" />
                <span>Cetak Rapor Evaluasi Kinerja Guru</span>
              </h3>
              <button 
                type="button" 
                onClick={() => setSelectedTeacherForRapor(null)} 
                className="w-7 h-7 rounded-[var(--ui-radius-small)] hover:bg-slate-200/80 text-slate-500 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div className="p-3 bg-slate-50 rounded-[var(--ui-radius-small)] border border-slate-200/60 text-xs space-y-1">
                <p className="text-slate-500 font-semibold">Nama Guru:</p>
                <p className="font-extrabold text-slate-800 text-sm">{selectedTeacherForRapor.name}</p>
                <p className="text-slate-600 font-medium">NIP / Kode: <strong className="font-mono text-slate-800">{selectedTeacherForRapor.nis || "-"}</strong></p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-2 uppercase tracking-wider">Pilih Ukuran Kertas</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRaporPaperSize('A4')}
                    className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-extrabold transition-all border cursor-pointer ${
                      raporPaperSize === 'A4'
                        ? 'border-[var(--ui-primary)] text-[var(--ui-primary)] bg-[var(--ui-primary)]/10 shadow-xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    A4 (Standar)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRaporPaperSize('F4')}
                    className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-extrabold transition-all border cursor-pointer ${
                      raporPaperSize === 'F4'
                        ? 'border-[var(--ui-primary)] text-[var(--ui-primary)] bg-[var(--ui-primary)]/10 shadow-xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    F4 (Folio/HVS)
                  </button>
                </div>
              </div>
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <Button 
                  variant="outline" 
                  type="button" 
                  onClick={() => setSelectedTeacherForRapor(null)} 
                  className="px-3 py-1.5 text-xs font-bold rounded-[var(--ui-radius-small)] cursor-pointer"
                >
                  Batal
                </Button>
                <Button 
                  variant="outline" 
                  type="button" 
                  onClick={() => {
                    printRaporGuruPDF(selectedTeacherForRapor, raporPaperSize, 'download');
                    setSelectedTeacherForRapor(null);
                  }} 
                  className="px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 rounded-[var(--ui-radius-small)] border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Download size={13} /> Unduh PDF
                </Button>
                <Button 
                  type="button" 
                  onClick={() => {
                    printRaporGuruPDF(selectedTeacherForRapor, raporPaperSize, 'print');
                    setSelectedTeacherForRapor(null);
                  }} 
                  className="px-3.5 py-1.5 text-xs font-black bg-[var(--ui-primary)] hover:opacity-90 text-white flex items-center gap-1.5 rounded-[var(--ui-radius-small)] shadow-xs cursor-pointer border-none"
                >
                  <Printer size={13} /> Cetak Rapor
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Exclusive Attendance Override Modal */}
      {isSuperAdminModalOpen && (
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
                   <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Cetak Laporan Kehadiran Guru</h3>
                   <p className="text-[10px] text-slate-500 font-medium">Pilih periode dan format pencetakan laporan guru</p>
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
                     { id: 'harian', label: 'Harian (Per Hari)', desc: 'Presensi guru 1 hari', icon: Calendar },
                     { id: 'mingguan', label: 'Mingguan', desc: 'Per minggu (7 hari)', icon: Calendar },
                     { id: 'bulanan', label: 'Bulanan (Matriks)', desc: 'Matriks 1 bulan penuh', icon: FileSpreadsheet },
                     { id: 'semester', label: '1 Semester', desc: 'Rekap total 6 bulan', icon: Users },
                   ].map(item => (
                     <button
                       key={item.id}
                       type="button"
                       onClick={() => setPrintPeriod(item.id)}
                       className={`p-3 rounded-[var(--ui-radius-card)] text-left border transition-all cursor-pointer flex flex-col justify-between min-h-[70px] ${
                         printPeriod === item.id 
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
                 <Printer size={15} className="shrink-0 text-indigo-600 mt-0.5" />
                 <span>Laporan akan dicetak lengkap dengan Kop Surat Sekolah, Rekapan Jumlah Harian (Hadir/Telat/Izin/Sakit/Alpa), serta Kolom Tanda Tangan Kepala Sekolah.</span>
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

      {/* MODAL INPUT / EDIT SURAT IZIN / SAKIT GURU */}
      <Modal 
        isOpen={Boolean(selectedCell)} 
        onClose={() => setSelectedCell(null)}
        title="Input Surat Izin / Sakit Guru"
      >
        {selectedCell && (
          <div className="p-4 space-y-4">
            <form onSubmit={handleCellSubmit} className="space-y-4">
              {selectedCell?.isMissingIn && (
                <div className="bg-amber-50 border border-amber-200 rounded-[var(--ui-radius-small)] p-2.5 flex items-start gap-2 text-amber-950 text-xs shadow-xs">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                  <div>
                    <p className="font-black text-amber-900">Catatan: Tidak Absen Pagi</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Guru tercatat hadir hanya saat absen pulang ({selectedCell.outTime || '--:--'}) tanpa scan masuk pagi.
                    </p>
                  </div>
                </div>
              )}
              <div>
                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Nama Guru</label>
                <div className="text-xs font-black text-slate-800">{selectedCell.name} ({selectedCell.nis})</div>
              </div>

              <div>
                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Tanggal</label>
                <div className="text-xs font-black text-slate-800">
                  {String(selectedCell.day).padStart(2,'0')} / {String(filter.month).padStart(2,'0')} / {filter.year}
                </div>
              </div>

              <div>
                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Status Kehadiran</label>
                <UISelect
                  value={permissionForm.status}
                  onChange={(e) => setPermissionForm({ ...permissionForm, status: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-[var(--ui-radius-small)] text-xs font-black focus:outline-[var(--ui-primary)]"
                >
                  <option value="Sakit">Sakit</option>
                  <option value="Izin">Izin</option>
                  <option value="Dinas Luar">Dinas Luar</option>
                  <option value="Alpa">Alpa (Tanpa Keterangan)</option>
                </UISelect>
              </div>

              {["Sakit", "Izin", "Dinas Luar"].includes(permissionForm.status) && (
                <div>
                  <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">
                    Upload Surat / Bukti (Gambar)
                  </label>
                  {permissionForm.gdriveUrl && !permissionForm.replaceImage ? (
                    <div className="bg-slate-50 p-2.5 border border-slate-200 rounded-[var(--ui-radius-small)] text-center space-y-2">
                      <button 
                        type="button" 
                        onClick={() => setShowPermissionPreviewModal(true)} 
                        className="w-full bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border border-indigo-200 font-bold px-3 py-2 rounded-[var(--ui-radius-small)] transition-all cursor-pointer text-xs flex justify-center items-center gap-2"
                      >
                        <Eye size={14} /> Lihat Surat / Foto
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermissionForm(prev => ({ ...prev, replaceImage: true }))}
                        className="text-[10px] text-slate-500 hover:text-slate-800 underline font-semibold"
                      >
                        Ganti Foto Surat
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
                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest block mb-1">Keterangan / Alasan</label>
                <textarea
                  required
                  rows={3}
                  value={permissionForm.keterangan}
                  onChange={(e) => setPermissionForm({ ...permissionForm, keterangan: e.target.value })}
                  placeholder="Tulis alasan izin/sakit guru di sini..."
                  className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-[var(--ui-primary)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <Button 
                  variant="outline" 
                  type="button" 
                  onClick={() => setSelectedCell(null)}
                  disabled={isSubmittingCell}
                >
                  Batal
                </Button>
                <Button 
                  type="submit" 
                  disabled={isSubmittingCell}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  {isSubmittingCell ? "Menyimpan..." : "Simpan Perizinan"}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      {/* PREVIEW MODAL DOKUMEN / FOTO */}
      <Modal
        isOpen={showPermissionPreviewModal}
        onClose={() => setShowPermissionPreviewModal(false)}
        title="Dokumen Surat Izin / Sakit"
      >
        <div className="p-4 flex flex-col items-center justify-center">
          {permissionForm.gdriveUrl ? (
            <img 
              src={permissionForm.gdriveUrl} 
              alt="Surat Izin/Sakit" 
              className="max-w-full max-h-[70vh] rounded-[var(--ui-radius-small)] object-contain border border-slate-200 shadow-sm"
            />
          ) : (
            <p className="text-xs text-slate-500">Tidak ada gambar yang ditampilkan</p>
          )}
        </div>
      </Modal>

      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-small)] shadow-sm font-medium text-sm flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${toast.type ==='error' ?'bg-rose-600' :'bg-emerald-600'}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
