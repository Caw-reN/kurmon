import { useState, useEffect, useMemo, useCallback } from 'react';
import useAuthStore from '../../store/monitoring/authStore.js';
import { useAuthToken } from '../../hooks/useAuthToken.js';
import { getAttendanceStatusTone } from '../../utils/adminHelpers.js';
import { Search, Download, Plus, CheckCircle2, Edit2, Trash2, X, UploadCloud, Eye, FileText, ExternalLink, Clock, Zap, Award, Settings2, AlertTriangle, ShieldAlert, ArrowRight, Calendar } from 'lucide-react';
import { CustomSelect } from '../../components/CustomSelect.jsx';
import { UISelect, Modal, Button } from '../../components/ui.jsx';
import { compressImageFromFile } from '../../utils/imageUtils.js';
import { isSuperAdminRole } from '../../utils/constants.js';
import { fetchAttendancePresets, DEFAULT_STUDENT_ATTENDANCE_NOTES } from '../../utils/attendancePresets.js';
import ManageAttendanceNotesModal from '../../components/admin/attendance/ManageAttendanceNotesModal.jsx';
import { PageHeader } from '../../components/monitoring/ui/index.js';


export default function AbsensiSiswa({ classes = [], students = [], hideTabs = false, externalSearch = undefined, onExternalSearchChange = null }) {
  const { authToken, user: tokenUser } = useAuthToken();
  const authStoreUser = useAuthStore(state => state.user);
  const user = tokenUser || authStoreUser;
  const userRole = user?.role;
  const userDivision = (user?.division || "").toLowerCase();

  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const activeSearch = externalSearch !== undefined ? externalSearch : search;
  const handleSearchChange = (val) => {
    setSearch(val);
    if (onExternalSearchChange) onExternalSearchChange(val);
  };
  const [filterKelas, setFilterKelas] = useState(() => {
    if ((user?.role === "guru" || user?.role === "walas" || user?.role === "walikelas") && (user?.isWalas || user?.walasClass) && user?.walasClass) {
      return user.walasClass;
    }
    return "all";
  });
  const [filterTanggal, setFilterTanggal] = useState("");

  const roleStr = String(user?.role || '').toLowerCase();
  const subroleStr = String(user?.subrole || '').toLowerCase();
  const divisionStr = String(user?.division || '').toLowerCase();
  const jabatanStr = String(user?.jabatan || '').toLowerCase();

  const isSuperAdmin = useMemo(() => {
    return isSuperAdminRole(roleStr) || isSuperAdminRole(subroleStr) || ['admin', 'superadmin', 'super_admin'].includes(roleStr);
  }, [roleStr, subroleStr]);

  const [studentNotes, setStudentNotes] = useState(DEFAULT_STUDENT_ATTENDANCE_NOTES);
  const [isManageNotesOpen, setIsManageNotesOpen] = useState(false);

  useEffect(() => {
    fetchAttendancePresets(authToken).then(({ studentAttendanceNotes }) => {
      if (Array.isArray(studentAttendanceNotes) && studentAttendanceNotes.length > 0) {
        setStudentNotes(studentAttendanceNotes);
      }
    }).catch(() => {});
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

  const isKesiswaanOrBK = 
    roleStr.includes('kesiswaan') || 
    roleStr.includes('bk') || 
    roleStr.includes('bpbk') ||
    subroleStr.includes('kesiswaan') || 
    subroleStr.includes('bk') || 
    subroleStr.includes('bpbk') ||
    divisionStr.includes('kesiswaan') || 
    divisionStr.includes('bk') || 
    divisionStr.includes('bpbk') ||
    jabatanStr.includes('kesiswaan') || 
    jabatanStr.includes('bk') || 
    jabatanStr.includes('bpbk') ||
    ['admin', 'superadmin'].includes(roleStr) ||
    Boolean(user?.isBK || user?.isBPBK || user?.isKesiswaan);

  const hasApprovalPermission = isKesiswaanOrBK;

  const [isLoading, setIsLoading] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);

  // ─── Bulk Selection & 2-Step Verification States ───
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [bulkEditStatus, setBulkEditStatus] = useState("KEEP");
  const [bulkEditKeterangan, setBulkEditKeterangan] = useState("");
  const [bulkEditApproval, setBulkEditApproval] = useState("KEEP");
  const [isBulkLoading, setIsBulkLoading] = useState(false);

  const [isTwoStepDeleteOpen, setIsTwoStepDeleteOpen] = useState(false);
  const [deleteStep, setDeleteStep] = useState(1);
  const [confirmDeleteText, setConfirmDeleteText] = useState("");

  const handleApproveReject = async (id, action) => {
    try {
      const res = await fetch("/api/kedisiplinan/absensi", {
        method: "POST",
        headers: { "Authorization": `Bearer ${authToken}`, "Content-Type": "application/json"
        },
        body: JSON.stringify({ action, id })
      });
      const data = await res.json();
      if (data.ok) {
        showToast(action === 'approve' ? "Pengajuan disetujui" : "Pengajuan ditolak", "success");
        fetchData();
      } else {
        showToast(data.error || "Gagal mengubah status persetujuan.", "error");
      }
    } catch {
      showToast("Gagal menghubungi server.", "error");
    }
  };

  const [showFormModal, setShowFormModal] = useState(false);
  const [form, setForm] = useState({ siswa_nis: [], tanggal: new Date().toISOString().split('T')[0], status: 'Sakit', keterangan: '', fileData: null, fileName: null, fileSizeKB: null });
  const [editForm, setEditForm] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [toast, setToast] = useState(null);


  const [matrixMonth, setMatrixMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2,'0')}`;
  });

  // Fetch dijalankan ulang setiap kali matrixMonth berubah supaya data
  // yang dimuat selalu sesuai bulan yang sedang dilihat
  const fetchData = useCallback(async () => {
    if (!authToken) return;
    setIsLoading(true);
    try {
      // Kirim filter bulan aktif & onlySurat ke backend agar query ultra-cepat dan tidak menarik ribuan scan mesin yang tidak diperlukan
      const bulanParam = matrixMonth ? `&bulan=${matrixMonth}` : '';
      const res = await fetch(`/api/kedisiplinan/absensi?limit=5000${bulanParam}&onlySurat=true`, {
        headers: { "Authorization": `Bearer ${authToken}` }
      });
      const data = await res.json();
      if (data.ok) setItems(data.data || []);
    } catch (e) {
      console.error(e);
    }
    setIsLoading(false);
  }, [authToken, matrixMonth]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const showToast = (message, type ="success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const getItemDateStr = useCallback((dateVal) => {
    if (!dateVal) return "";
    const str = String(dateVal).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return str;
    }
    try {
      const d = new Date(dateVal);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      }
    } catch {}
    return str.slice(0, 10);
  }, []);

  const [filterStatus, setFilterStatus] = useState("all");

  const isWalas = Boolean(user?.isWalas || user?.walasClass);
  const walasClass = user?.walasClass;

  const isFullAccess = 
    isKesiswaanOrBK || 
    ['admin', 'superadmin', 'kepsek', 'tu', 'tata_usaha'].includes(roleStr) ||
    roleStr.startsWith('waka');

  const studentsToSelect = useMemo(() => {
    if (!isFullAccess) {
      if (isWalas && walasClass) {
        return students.filter(s => (s.class_name || s.kelas) === walasClass);
      }
      return [];
    }
    return students;
  }, [students, isFullAccess, isWalas, walasClass]);

  const baseSuratItems = useMemo(() => {
    return items.filter(item => {
      const ket = String(item.keterangan || '').trim();
      // Catatan bermakna (bukan sekadar prefix default scan mesin otomatis "Mesin: ...")
      const hasCatatan = ket.length > 0 && !ket.startsWith("Mesin:");

      // Absensi mesin murni tanpa catatan manual dikecualikan dari manajemen surat
      if (!hasCatatan) {
        if (
          item.pelapor_nama === "Mesin Hikvision" || 
          item.source === "hikvision" || 
          item.is_machine || 
          ket.startsWith("Mesin:") ||
          item.status === 'Terlambat' ||
          item.status === 'Hadir'
        ) {
          return false;
        }
      }

      const studentName = item.student_name || item.siswa_nis;
      const studentClass = item.class_name || "";

      // Pembatasan akses guru biasa non-walas
      if (!isFullAccess) {
        if (isWalas && walasClass) {
          if (studentClass !== walasClass) return false;
        } else {
          // Guru biasa (bukan walas, bukan BK/Kesiswaan):
          // Hanya melihat data izin/sakit yang diinput sendiri
          const isOwnReport = String(item.pelapor_id) === String(user?.id) || 
                              (item.pelapor_nama && user?.name && item.pelapor_nama.toLowerCase() === user.name.toLowerCase());
          if (!isOwnReport) return false;
        }
      }
      
      const itemDateStr = getItemDateStr(item.tanggal);
      const mSearch = activeSearch === "" || studentName.toLowerCase().includes(activeSearch.toLowerCase()) || String(item.siswa_nis).includes(activeSearch);
      const mKelas = filterKelas === "all" || studentClass === filterKelas;
      const mTanggal = filterTanggal === "" || itemDateStr === filterTanggal;

      return mSearch && mKelas && mTanggal;
    });
  }, [items, activeSearch, filterKelas, filterTanggal, students, getItemDateStr, isFullAccess, isWalas, walasClass, user]);

  const filteredItems = useMemo(() => {
    if (filterStatus === "all") return baseSuratItems;
    if (filterStatus === "pending") return baseSuratItems.filter(i => i.approval_status === "pending");
    // Normalize Alpa/Alpha matching
    if (filterStatus === "Alpa") return baseSuratItems.filter(i => i.status === "Alpa" || i.status === "Alpha");
    if (filterStatus === "Terlambat") return baseSuratItems.filter(i => i.status === "Terlambat" || i.status === "Dispensasi");
    return baseSuratItems.filter(i => i.status === filterStatus);
  }, [baseSuratItems, filterStatus]);

  const statusCounts = useMemo(() => {
    return {
      all: baseSuratItems.length,
      pending: baseSuratItems.filter(i => i.approval_status === "pending").length,
      Sakit: baseSuratItems.filter(i => i.status === "Sakit").length,
      Izin: baseSuratItems.filter(i => i.status === "Izin").length,
      // Normalize: Database bisa simpan sebagai "Alpa" atau "Alpha"
      Alpa: baseSuratItems.filter(i => i.status === "Alpa" || i.status === "Alpha").length,
      Terlambat: baseSuratItems.filter(i => i.status === "Terlambat" || i.status === "Dispensasi").length,
    };
  }, [baseSuratItems]);

  const [currentPageSurat, setCurrentPageSurat] = useState(1);
  const [itemsPerPageSurat, setItemsPerPageSurat] = useState(20);

  useEffect(() => {
    setCurrentPageSurat(1);
  }, [search, filterKelas, filterTanggal]);

  const paginatedSuratItems = useMemo(() => {
    const startIndex = (currentPageSurat - 1) * itemsPerPageSurat;
    return filteredItems.slice(startIndex, startIndex + itemsPerPageSurat);
  }, [filteredItems, currentPageSurat, itemsPerPageSurat]);

  const totalPagesSurat = Math.ceil(filteredItems.length / itemsPerPageSurat);

  const isAllCurrentPageSelected = useMemo(() => {
    return (paginatedSuratItems?.length || 0) > 0 && paginatedSuratItems.every(i => selectedIds.has(i.id));
  }, [paginatedSuratItems, selectedIds]);

  const handleToggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAllPage = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (isAllCurrentPageSelected) {
        paginatedSuratItems.forEach(i => next.delete(i.id));
      } else {
        paginatedSuratItems.forEach(i => next.add(i.id));
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const openBulkDeleteTwoStep = () => {
    if (selectedIds.size === 0) return;
    setDeleteStep(1);
    setConfirmDeleteText("");
    setIsTwoStepDeleteOpen(true);
  };

  const handleExecuteBulkDelete = async () => {
    if (confirmDeleteText !== "HAPUS") return;
    setIsBulkLoading(true);
    try {
      const res = await fetch("/api/kedisiplinan/absensi", {
        method: "POST",
        headers: { "Authorization": `Bearer ${authToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          action: 'bulk_delete',
          ids: Array.from(selectedIds)
        })
      });
      const data = await res.json();
      if (data.ok) {
        showToast(data.message || `${selectedIds.size} data absensi berhasil dihapus.`);
        setSelectedIds(new Set());
        setIsTwoStepDeleteOpen(false);
        fetchData();
      } else {
        showToast(data.error || "Gagal menghapus data massal.", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Terjadi kesalahan jaringan saat menghapus massal.", "error");
    } finally {
      setIsBulkLoading(false);
    }
  };

  const openBulkEdit = () => {
    if (selectedIds.size === 0) return;
    setBulkEditStatus("KEEP");
    setBulkEditKeterangan("");
    setBulkEditApproval("KEEP");
    setIsBulkEditOpen(true);
  };

  const handleExecuteBulkEdit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (bulkEditStatus === "KEEP" && !bulkEditKeterangan.trim() && bulkEditApproval === "KEEP") {
      showToast("Pilih setidaknya satu perubahan untuk diterapkan.", "error");
      return;
    }
    setIsBulkLoading(true);
    try {
      const res = await fetch("/api/kedisiplinan/absensi", {
        method: "POST",
        headers: { "Authorization": `Bearer ${authToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          action: 'bulk_update',
          ids: Array.from(selectedIds),
          status: bulkEditStatus !== "KEEP" ? bulkEditStatus : undefined,
          keterangan: bulkEditKeterangan.trim() ? bulkEditKeterangan.trim() : undefined,
          approval_status: bulkEditApproval !== "KEEP" ? bulkEditApproval : undefined
        })
      });
      const data = await res.json();
      if (data.ok) {
        showToast(data.message || `${selectedIds.size} data absensi berhasil diperbarui.`);
        setSelectedIds(new Set());
        setIsBulkEditOpen(false);
        fetchData();
      } else {
        showToast(data.error || "Gagal memperbarui data massal.", "error");
      }
    } catch (err) {
      console.error(err);
      showToast("Terjadi kesalahan jaringan saat memperbarui massal.", "error");
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (form.siswa_nis.length === 0 || !form.tanggal) return showToast('Pilih minimal 1 siswa dan tanggal absensi!','error');
    setIsLoading(true);
    let successCount = 0;
    let failCount = 0;
    try {
      // Loop save for each selected student, cek response per siswa
      for (const nis of form.siswa_nis) {
        try {
          const res = await fetch("/api/kedisiplinan/absensi", {
            method:"POST",
            headers: {"Authorization": `Bearer ${authToken}`,"Content-Type":"application/json" },
            body: JSON.stringify({ 
              siswa_nis: nis, 
              tanggal: form.tanggal, 
              status: form.status, 
              keterangan: form.keterangan,
              fileData: form.fileData,
              fileName: form.fileName
            })
          });
          const json = await res.json();
          if (json.ok) {
            successCount++;
          } else {
            failCount++;
            console.warn(`Gagal simpan NIS ${nis}:`, json.error);
          }
        } catch {
          failCount++;
        }
      }
      if (failCount === 0) {
        showToast(`Absensi berhasil dicatat untuk ${successCount} siswa`);
      } else if (successCount > 0) {
        showToast(`${successCount} berhasil, ${failCount} gagal disimpan`, "error");
      } else {
        showToast("Semua data gagal disimpan ke server", "error");
      }
      setShowFormModal(false);
      setForm({ siswa_nis: [], tanggal: new Date().toISOString().split('T')[0], status:'Sakit', keterangan:'', fileData: null, fileName: null, fileSizeKB: null });
      fetchData();
    } catch {
      showToast("Gagal menyimpan","error");
    }
    setIsLoading(false);
  };

  const handleDelete = async (id) => {
    if (await window.confirmAsync("Hapus catatan absensi ini?")) {
      try {
        const res = await fetch("/api/kedisiplinan/absensi", {
          method:"POST",
          headers: {"Authorization": `Bearer ${authToken}`,"Content-Type":"application/json" },
          body: JSON.stringify({ id, action:'delete' })
        });
        const data = await res.json();
        if (data.ok) {
          showToast("Data dihapus");
          fetchData();
        }
      } catch {
         showToast("Gagal menghapus","error");
      }
    }
  };

  const handleEdit = (item) => {
    setEditForm({ ...item, surat_base64: null, fileName:'', fileSizeKB: null });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setIsUploading(true);
    try {
      await fetch("/api/kedisiplinan/absensi", {
        method:"POST",
        headers: {"Authorization": `Bearer ${authToken}`,"Content-Type":"application/json" },
        body: JSON.stringify({ 
          id: editForm.id, 
          status: editForm.status, 
          keterangan: editForm.keterangan, 
          action:'update', 
          fileData: editForm.surat_base64, 
          fileName: editForm.fileName 
        })
      });
      showToast(editForm.surat_base64 ?"Data diupdate & Surat tersimpan di Google Drive!" :"Data berhasil diupdate!");
      setEditForm(null);
      fetchData();
    } catch {
      showToast("Gagal update data","error");
    }
    setIsUploading(false);
  };

  const openAdd = () => {
    setForm({ siswa_nis: [], tanggal: new Date().toISOString().split('T')[0], status:'Sakit', keterangan:'', fileData: null, fileName: null, fileSizeKB: null });
    setShowFormModal(true);
  };

  const handleAddSiswa = (nis) => {
    if (!nis) return;
    if (form.siswa_nis.includes(nis)) return;
    setForm({...form, siswa_nis: [...form.siswa_nis, nis]});
  };

  const handleRemoveSiswa = (nis) => {
    setForm({...form, siswa_nis: form.siswa_nis.filter(id => id !== nis)});
  };
  
  const exportExcel = async () => {
    const ExcelJS = (await import('exceljs')).default;
    const { saveAs } = await import('file-saver');
    const data = filteredItems.map(item => {
      const student = students.find(s => String(s.nis) === String(item.siswa_nis));
      return {
        Tanggal: new Date(item.tanggal).toLocaleDateString('id-ID'),
        NIS: item.siswa_nis,
        Nama: student ? student.name : 'Unknown',
        Kelas: student ? student.class_name : '-',
        Status: item.status,
        Keterangan: item.keterangan || '-',
        Petugas: item.pelapor_nama
      }
    });
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Rekap_Absensi");
    if (data.length > 0) {
      const keys = Object.keys(data[0]);
      ws.addRow(keys);
      data.forEach(rowItem => ws.addRow(keys.map(k => rowItem[k])));
    }
    wb.xlsx.writeBuffer().then(buf => {
      saveAs(new Blob([buf]), `Rekap_Absensi_${filterTanggal ||'Semua'}.xlsx`);
    });
  };

  const classOptions = useMemo(() => classes.map(c => ({value: c.name, label: c.name})), [classes]);

  const classOptionsToShow = useMemo(() => {
    if (!isFullAccess) {
      if (isWalas && walasClass) {
        return [{ value: walasClass, label: `Kelas Saya (${walasClass})` }];
      }
      return [{ value: 'all', label: 'Pengajuan Saya' }];
    }
    return [{ value: 'all', label: 'Semua Kelas' }, ...classOptions];
  }, [isFullAccess, isWalas, walasClass, classOptions]);

  return (
    <div className="flex flex-col gap-4 w-full animate-in fade-in duration-300 relative z-10 pb-10">
      {!hideTabs && (
        <PageHeader
          title={isWalas && walasClass ? `Izin & Sakit Siswa (${walasClass})` : "Izin & Sakit Siswa"}
          icon={CheckCircle2}
          description="Pencatatan dan validasi surat permohonan izin, sakit, dan dispensasi presensi siswa."
        />
      )}

      <div className="flex flex-col w-full ui-card bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] shadow-xs overflow-hidden">
      
      {/* Unified Header Toolbar (Pills + Controls in 1 Card) */}
      <div className="flex flex-col border-b border-slate-200/80 bg-slate-50/40">
        {/* Quick Filter Status Pills Row */}
        <div className="p-2 sm:p-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 py-0.5 w-full">
            {[
              { id: "all", label: "Semua Record", shortLabel: "Semua", count: statusCounts.all, activeBg: "bg-[var(--ui-primary-btn,var(--ui-primary))] text-white border-[var(--ui-primary-btn,var(--ui-primary))]" },
              { id: "pending", label: "Menunggu Persetujuan", shortLabel: "Pending", count: statusCounts.pending, activeBg: "bg-amber-500 text-white border-amber-500" },
              { id: "Sakit", label: "Sakit", shortLabel: "Sakit", count: statusCounts.Sakit, activeBg: "bg-amber-500 text-white border-amber-500" },
              { id: "Izin", label: "Izin", shortLabel: "Izin", count: statusCounts.Izin, activeBg: "bg-[var(--ui-primary)] text-white border-[var(--ui-primary)]" },
              { id: "Alpa", label: "Alpa", shortLabel: "Alpa", count: statusCounts.Alpa, activeBg: "bg-rose-600 text-white border-rose-600" },
              { id: "Terlambat", label: "Dispensasi", shortLabel: "Dispensasi", count: statusCounts.Terlambat, activeBg: "bg-orange-500 text-white border-orange-500" },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`px-2 py-1.5 sm:px-3 sm:py-1.5 rounded-[var(--ui-radius-control)] text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer border flex items-center justify-center sm:justify-start gap-1.5 shrink-0 active:scale-95 ${
                  filterStatus === tab.id
                    ? `${tab.activeBg} font-black`
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100/80"
                }`}
              >
                <span className="sm:hidden truncate">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                <span className={`text-[9.5px] font-black px-1.5 py-0.2 rounded-[var(--ui-radius-small)] ${
                  filterStatus === tab.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-400 font-bold shrink-0">
            <span>Total:</span>
            <span className="text-slate-800 font-black">{filteredItems.length} Data</span>
          </div>
        </div>

        {/* Filter Controls & Action Bar Row */}
        <div className="p-2.5 sm:p-4 bg-white flex flex-col md:flex-row gap-2 sm:gap-3 justify-between items-start md:items-center">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 w-full md:w-auto flex-1">
            {externalSearch === undefined && (
              <div className="relative flex-1 min-w-[200px] w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                <input
                  type="text"
                  placeholder="Cari siswa atau NIS..."
                  value={activeSearch}
                  onChange={e => handleSearchChange(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 sm:py-2 bg-slate-50 border border-slate-200/80 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500 focus:bg-white transition-all"
                />
              </div>
            )}
            {/* Mobile: 2-column grid for Kelas & Tanggal */}
            <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center sm:gap-2.5">
              <div className="w-full sm:w-[180px]">
                <CustomSelect
                  options={classOptionsToShow}
                  value={filterKelas}
                  onChange={val => setFilterKelas(val)}
                  placeholder="Filter Kelas"
                />
              </div>
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input 
                  type="date"
                  value={filterTanggal}
                  onChange={e => setFilterTanggal(e.target.value)}
                  className="flex-1 sm:flex-none px-2.5 py-1.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500 focus:bg-white transition-all"
                />
                {filterTanggal !== "" && (
                   <Button variant="ghost" size="sm" onClick={() => setFilterTanggal("")} className="shrink-0 text-xs px-2 rounded-xl text-rose-600 hover:bg-rose-50">Clear</Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center shrink-0 justify-end">
            {selectedIds.size > 0 && (
              <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5 mr-1">
                <button 
                  type="button"
                  onClick={openBulkEdit} 
                  className="flex-1 sm:flex-none px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-[var(--ui-radius-small)] shadow-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <Edit2 size={13} /> <span>Edit Massal ({selectedIds.size})</span>
                </button>
                <button 
                  type="button"
                  onClick={openBulkDeleteTwoStep} 
                  className="flex-1 sm:flex-none px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-[var(--ui-radius-small)] shadow-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <Trash2 size={13} /> <span>Hapus ({selectedIds.size})</span>
                </button>
              </div>
            )}
            <button 
              type="button"
              onClick={exportExcel} 
              className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs rounded-[var(--ui-radius-small)] shadow-xs flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
            >
              <Download size={14} /> <span>Export</span>
            </button>
            <button 
              type="button"
              onClick={openAdd} 
              className="px-4 py-2 bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white font-extrabold text-xs rounded-[var(--ui-radius-small)] shadow-xs flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
            >
              <Plus size={15} /> <span>Input Absensi</span>
            </button>
          </div>
        </div>

        {/* Banner Aksi Massal Aktif */}
        {selectedIds.size > 0 && (
          <div className="mx-3.5 sm:mx-4 mb-3 p-3 bg-slate-900 text-white rounded-[var(--ui-radius-card)] shadow-md border border-slate-800 flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center">
                {selectedIds.size}
              </span>
              <span className="text-xs font-bold text-slate-200">
                <strong className="text-white">{selectedIds.size} data absensi</strong> siswa dipilih
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openBulkEdit}
                className="px-3 py-1.5 rounded-[var(--ui-radius-small)] bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
              >
                <Edit2 size={13} />
                <span>Edit Massal</span>
              </button>
              <button
                type="button"
                onClick={openBulkDeleteTwoStep}
                className="px-3 py-1.5 rounded-[var(--ui-radius-small)] bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
              >
                <Trash2 size={13} />
                <span>Hapus Massal</span>
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                className="px-2.5 py-1.5 rounded-[var(--ui-radius-small)] bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs flex items-center gap-1 transition-all cursor-pointer"
              >
                <X size={13} />
                <span>Batal</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Desktop Table View (Integrated with Container) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <th className="px-3.5 py-3.5 text-center w-10">
                <input
                  type="checkbox"
                  checked={Boolean(isAllCurrentPageSelected)}
                  onChange={handleToggleSelectAllPage}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  title="Pilih semua di halaman ini"
                />
              </th>
              <th className="px-3 py-3.5 text-center w-10">No</th>
              <th className="px-4 py-3.5">Tanggal</th>
              <th className="px-5 py-3.5">Siswa &amp; Kelas</th>
              <th className="px-4 py-3.5 text-center">Status</th>
              <th className="px-5 py-3.5">Keterangan &amp; Surat</th>
              <th className="px-4 py-3.5">Petugas Input</th>
              <th className="px-4 py-3.5 text-center">Persetujuan</th>
              <th className="px-4 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="text-xs font-medium text-slate-700 divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan="9" className="px-6 py-12 text-center text-slate-400 font-bold">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                    <span>Memuat data absensi...</span>
                  </div>
                </td>
              </tr>
            ) : paginatedSuratItems.length === 0 ? (
              <tr>
                <td colSpan="9" className="px-6 py-14 text-center text-slate-400 font-medium">
                  <div className="flex flex-col items-center justify-center gap-2.5 max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-xs">
                      <CheckCircle2 size={24} strokeWidth={2.2} />
                    </div>
                    <span className="font-extrabold text-slate-800 text-sm">Tidak ada data surat izin / sakit</span>
                    <span className="text-xs text-slate-400 text-center leading-relaxed">Belum ada pengajuan izin/sakit pada filter ini. Tekan tombol <strong>Input Absensi</strong> untuk menambahkan data baru.</span>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedSuratItems.map((item, idx) => {
                const student = students.find(s => String(s.nis) === String(item.siswa_nis));
                const hasAttachment = item.gdrive_url || item.surat_url || item.fileData || item.surat_base64 || item.surat_path;
                const isSelected = selectedIds.has(item.id);
                return (
                <tr key={item.id} className={`transition-colors group ${isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50/80'}`}>
                  <td className="px-3.5 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelect(item.id)}
                      className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                  </td>
                  <td className="px-3 py-3.5 font-bold text-slate-400 text-center">
                    {(currentPageSurat - 1) * itemsPerPageSurat + idx + 1}
                  </td>
                  <td className="px-4 py-3.5 font-extrabold text-slate-800 whitespace-nowrap">
                    {new Date(item.tanggal).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}
                  </td>
                  <td className="px-5 py-3.5">
                     <p className="font-extrabold text-slate-900">{student ? (student.namaSiswa || student.name) : item.siswa_nis}</p>
                     <p className="text-[10px] font-bold text-slate-500 mt-0.5">{student ? (student.class_name || student.kelas || '-') : '-'}</p>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span className={`inline-flex px-3 py-1 rounded-[var(--ui-radius-pill)] text-[10px] font-extrabold uppercase tracking-wider border shadow-xs ${getAttendanceStatusTone(item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                     <div className="flex flex-col gap-1.5 items-start">
                       <span className="text-slate-700 font-semibold">{item.keterangan || <span className="text-slate-400 italic">Tanpa keterangan</span>}</span>
                       <button 
                         type="button" 
                         onClick={() => setPreviewItem(item)} 
                         className={`text-xs px-3 py-1 rounded-[var(--ui-radius-small)] font-bold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-xs border ${
                           hasAttachment 
                             ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border-indigo-200' 
                             : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200'
                         }`}
                       >
                         <Eye size={13} />
                         <span>{hasAttachment ? 'Lihat Surat' : 'Preview / Upload'}</span>
                       </button>
                     </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">
                     {item.pelapor_nama || '-'}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                     {item.approval_status === "approved" ? (
                        <span className="px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase tracking-wider inline-block">
                          DISETUJUI
                          {item.approved_by_name && (
                            <span className="text-[8px] font-bold text-emerald-700 block lowercase">oleh {item.approved_by_name}</span>
                          )}
                        </span>
                     ) : item.approval_status === "rejected" ? (
                        <span className="px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-black uppercase tracking-wider inline-block">
                          DITOLAK
                        </span>
                     ) : item.approval_status === "otomatis" ? (
                        <span className="px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-black uppercase tracking-wider inline-block">
                          OTOMATIS
                        </span>
                     ) : (
                        <div className="flex flex-col items-center gap-1.5">
                          <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-black uppercase tracking-wider">
                            <Clock size={12} />
                            MENUNGGU
                          </span>
                          {hasApprovalPermission && (
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <button 
                                type="button"
                                onClick={() => handleApproveReject(item.id, 'approve')}
                                className="px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] shadow-xs active:scale-95 transition-all cursor-pointer"
                              >
                                Setujui
                              </button>
                              <button 
                                type="button"
                                onClick={() => handleApproveReject(item.id, 'reject')}
                                className="px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 font-extrabold text-[10px] active:scale-95 transition-all cursor-pointer"
                              >
                                Tolak
                              </button>
                            </div>
                          )}
                        </div>
                     )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {(hasApprovalPermission || (item.approval_status === "pending" && String(item.pelapor_id) === String(user?.id))) && (
                      <div className="flex items-center justify-end gap-1.5">
                        <button 
                          type="button"
                          onClick={() => handleEdit(item)} 
                          className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200/60 flex items-center justify-center active:scale-95 transition-all cursor-pointer" 
                          title="Edit Data"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDelete(item.id)} 
                          className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200/60 flex items-center justify-center active:scale-95 transition-all cursor-pointer" 
                          title="Hapus Data"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              )})
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Card View (Shown on Mobile Screens) */}
      <div className="md:hidden p-3.5 space-y-3">
        {isLoading ? (
          <div className="py-10 text-center text-slate-400 font-bold flex flex-col items-center gap-2">
            <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <span>Memuat data absensi...</span>
          </div>
        ) : paginatedSuratItems.length === 0 ? (
          <div className="py-10 text-center text-slate-400 p-4 border border-dashed border-slate-200 rounded-[var(--ui-radius-card)]">
            <CheckCircle2 size={32} className="text-emerald-500 opacity-60 mx-auto mb-2" />
            <div className="font-extrabold text-slate-700 text-xs">Tidak ada data surat izin / sakit</div>
          </div>
        ) : (
          paginatedSuratItems.map(item => {
            const student = students.find(s => String(s.nis) === String(item.siswa_nis));
            const hasAttachment = item.gdrive_url || item.surat_url || item.fileData || item.surat_base64 || item.surat_path;
            const isSelected = selectedIds.has(item.id);
            const isPending = item.approval_status === "pending" || !item.approval_status;
            const isApproved = item.approval_status === "approved";
            const isRejected = item.approval_status === "rejected";

            return (
              <div key={item.id} className={`p-3 bg-white border rounded-[var(--ui-radius-card)] shadow-2xs flex flex-col gap-2 transition-all ${isSelected ? 'border-emerald-400 bg-emerald-50/20 ring-2 ring-emerald-500/20' : 'border-slate-200/80'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelect(item.id)}
                      className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <span className="text-xs font-black text-slate-800">
                      {new Date(item.tanggal).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`inline-flex px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[9.5px] font-extrabold uppercase border ${getAttendanceStatusTone(item.status)}`}>
                      {item.status}
                    </span>
                    <span className={`inline-flex px-1.5 py-0.2 rounded-full text-[8.5px] font-black border ${
                      isApproved ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                      isRejected ? 'bg-rose-50 text-rose-700 border-rose-200' :
                      'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {isApproved ? 'Disetujui' : isRejected ? 'Ditolak' : 'Pending'}
                    </span>
                  </div>
                </div>
                <div>
                  <p className="font-extrabold text-slate-900 text-xs">{student ? (student.namaSiswa || student.name) : item.siswa_nis}</p>
                  <p className="text-[10px] text-slate-400 font-semibold">{student ? (student.class_name || student.kelas || '-') : '-'}</p>
                </div>
                {(item.keterangan || item.pelapor_nama) && (
                  <div className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100 flex flex-col gap-0.5">
                    {item.keterangan && <p className="font-medium text-slate-700">{item.keterangan}</p>}
                    {item.pelapor_nama && (
                      <p className="text-[9px] text-slate-400 font-semibold">Pelapor: {item.pelapor_nama}</p>
                    )}
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                  <div className="flex items-center gap-1.5">
                    <button 
                      type="button" 
                      onClick={() => setPreviewItem(item)} 
                      className={`text-[11px] px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 border transition-all ${
                        hasAttachment 
                          ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200' 
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      <Eye size={12} />
                      <span>{hasAttachment ? 'Lihat Surat' : 'Upload'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {hasApprovalPermission && isPending && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApproveReject(item.id, 'approve')}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-black rounded-[var(--ui-radius-control)] shadow-2xs flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                          title="Setujui Surat"
                        >
                          <CheckCircle2 size={11} strokeWidth={2.5} />
                          <span>ACC</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveReject(item.id, 'reject')}
                          className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-black rounded-[var(--ui-radius-control)] shadow-2xs flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                          title="Tolak Surat"
                        >
                          <X size={11} strokeWidth={2.5} />
                          <span>Tolak</span>
                        </button>
                      </>
                    )}

                    {(hasApprovalPermission || (item.approval_status === "pending" && String(item.pelapor_id) === String(user?.id))) && (
                      <>
                        <button 
                          type="button"
                          onClick={() => handleEdit(item)} 
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-[var(--ui-radius-small)] transition-all cursor-pointer"
                          title="Edit Data"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDelete(item.id)} 
                          className="p-1.5 bg-slate-100 hover:bg-rose-50 text-rose-600 rounded-[var(--ui-radius-small)] transition-all cursor-pointer"
                          title="Hapus Data"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Seamless Integrated Footer Pagination */}
      <div className="flex flex-col sm:flex-row justify-between items-center p-3.5 px-4 bg-slate-50/60 border-t border-slate-200/80 gap-3">
        <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-slate-500 font-bold whitespace-nowrap">
          <span>Tampilkan</span>
          <UISelect 
            value={itemsPerPageSurat} 
            onChange={e => { setItemsPerPageSurat(Number(e.target.value)); setCurrentPageSurat(1); }}
            className="!w-auto min-w-[68px] px-2.5 py-1 bg-white border border-slate-200/80 rounded-[var(--ui-radius-small)] text-slate-700 text-xs font-bold focus:outline-none focus:border-[var(--ui-primary)] shadow-2xs"
          >
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </UISelect>
          <span>data dari {filteredItems.length}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button 
            variant="outline" 
            size="sm"
            disabled={currentPageSurat === 1}
            onClick={() => setCurrentPageSurat(p => Math.max(1, p - 1))}
            className="text-xs font-bold rounded-[var(--ui-radius-small)]"
          >
            Prev
          </Button>
          <span className="px-3 py-1 bg-white border border-slate-200/80 rounded-[var(--ui-radius-small)] text-xs font-black text-slate-800 shadow-xs">
            {currentPageSurat} / {totalPagesSurat || 1}
          </span>
          <Button 
            variant="outline" 
            size="sm"
            disabled={currentPageSurat >= totalPagesSurat}
            onClick={() => setCurrentPageSurat(p => Math.min(totalPagesSurat, p + 1))}
            className="text-xs font-bold rounded-[var(--ui-radius-small)]"
          >
            Next
          </Button>
        </div>

      {showFormModal && (
        <Modal isOpen={showFormModal} onClose={() => setShowFormModal(false)} title="Input Absensi Siswa" maxWidth="max-w-lg">
          <form onSubmit={handleSave} className="space-y-4">
             <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Tanggal</label>
                  <input type="date" value={form.tanggal} onChange={e=>setForm({...form, tanggal: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border-none rounded-[var(--ui-radius-small)] text-sm font-semibold focus:outline-none focus:border-[var(--ui-primary)]" required />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Status</label>
                  <UISelect value={form.status} onChange={e=>setForm({...form, status: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border-none rounded-[var(--ui-radius-small)] text-sm font-semibold focus:outline-none focus:border-[var(--ui-primary)]">
                    <option value="Hadir">Hadir (Tepat Waktu / Hadir di Kelas)</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Izin">Izin</option>
                    <option value="Dispensasi">Dispensasi</option>
                    <option value="PraPKL">PraPKL</option>
                    <option value="PKL">PKL</option>
                    <option value="Alpa">Alpa</option>
                  </UISelect>
                </div>
             </div>
             <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Cari & Tambah Siswa (Bisa Multiple)</label>
                 <CustomSelect
                   options={studentsToSelect.map(s => ({ value: s.nis, label: `${s.namaSiswa || s.name} (${s.class_name || s.kelas ||'-'})` }))}
                   value=""
                   onChange={val => handleAddSiswa(val)}
                   placeholder="Ketik NIS atau Nama Siswa..."
                 />
                
                {form.siswa_nis.length > 0 && (
                  <div className="mt-3 bg-slate-50 border-none rounded-[var(--ui-radius-small)] p-3 flex flex-wrap gap-2">
                    {form.siswa_nis.map(nis => {
                      const student = students.find(s => String(s.nis) === String(nis));
                      return (
                        <div key={nis} className="bg-white border-none rounded-[var(--ui-radius-small)] px-2.5 py-1.5 text-xs font-bold text-slate-700 flex items-center gap-2 shadow-sm">
                          <span>{student ? (student.namaSiswa || student.name) : nis}</span>
                          <Button variant="outline" type="button" onClick={() =>handleRemoveSiswa(nis)} className="cursor-pointer border-none bg-transparent"><X size={12}/></Button>
                        </div>
                      )
                    })}
                  </div>
                )}
             </div>
             
             {["Sakit","Izin","Dispensasi","PraPKL","PKL"].includes(form.status) && (
               <div>
                 <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Upload Surat / Bukti (Gambar)</label>
                 <label className="flex items-center justify-center w-full px-3 py-4 border-2 border-dashed border-slate-300 rounded-[var(--ui-radius-small)] cursor-pointer hover:border-[var(--ui-primary)] hover:bg-slate-50 transition-all overflow-hidden relative">
                   {form.fileData ? (
                     <div className="relative w-full h-32 flex justify-center items-center group">
                       <img src={form.fileData} alt="Preview" className="max-h-full max-w-full object-contain rounded-[var(--ui-radius-small)]" />
                       <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-[var(--ui-radius-small)]">
                         <span className="text-white text-xs font-bold flex items-center gap-2"><UploadCloud size={16}/> Ganti Surat</span>
                       </div>
                     </div>
                   ) : (
                     <div className="flex flex-col items-center gap-1">
                       <UploadCloud size={24} className="text-slate-400" />
                       <span className="text-xs font-bold text-slate-600">Pilih foto/dokumen surat...</span>
                     </div>
                   )}
                   <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                     const file = e.target.files[0];
                     if (file) {
                       try {
                         const { dataUrl, sizeKB } = await compressImageFromFile(file);
                         setForm(prev => ({ ...prev, fileData: dataUrl, fileName: file.name, fileSizeKB: sizeKB }));
                       } catch (err) {
                         console.error('Gagal kompresi gambar:', err);
                       }
                     }
                   }} />
                 </label>
               </div>
             )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Keterangan / Catatan Absen</label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 font-bold">Pilih Cepat:</span>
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
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {studentNotes.map((note) => {
                    const toneClass = getNoteChipClass(note.color);
                    return (
                      <button
                        key={note.id || note.label}
                        type="button"
                        onClick={() => setForm(prev => ({ 
                          ...prev, 
                          keterangan: note.keterangan || note.label, 
                          status: note.status && prev.status === 'Alpa' ? note.status : prev.status 
                        }))}
                        className={`px-2 py-1 text-[10px] font-black rounded-[var(--ui-radius-pill)] border transition-all flex items-center gap-1 cursor-pointer shadow-2xs ${toneClass}`}
                      >
                        {note.category === 'kegiatan' ? <Award size={10} className="shrink-0" /> : <Zap size={10} className="shrink-0" />}
                        <span>{note.label}</span>
                      </button>
                    );
                  })}
                  {form.keterangan && (
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, keterangan: "" }))}
                      className="px-2 py-1 text-[10px] font-bold rounded-[var(--ui-radius-pill)] text-rose-500 hover:bg-rose-50 transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <X size={10} className="text-rose-500" /> Kosongkan
                    </button>
                  )}
                </div>
                <textarea rows="2" value={form.keterangan} onChange={e=>setForm({...form, keterangan: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border-none rounded-[var(--ui-radius-small)] text-sm font-medium focus:outline-none focus:border-[var(--ui-primary)] resize-none" placeholder="Catatan perizinan, mesin error, atau lupa tap..."></textarea>
              </div>
             <div className="pt-4 flex justify-end gap-3 shrink-0 border-t border-slate-100 mt-2">
               <Button variant="outline" type="button" onClick={() => setShowFormModal(false)}>Batal</Button>
               <Button type="submit">Simpan Data</Button>
             </div>
          </form>
        </Modal>
      )}
      
      {editForm && (
        <Modal isOpen={!!editForm} onClose={() => setEditForm(null)} title="Edit / Update Status Absensi" maxWidth="max-w-lg">
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="bg-slate-50 p-3 rounded-[var(--ui-radius-small)] border-none mb-4">
              <p className="text-xs font-bold text-slate-500 uppercase">Siswa</p>
              <p className="font-bold text-slate-800 text-sm mt-1">{students.find(s => String(s.nis) === String(editForm.siswa_nis))?.namaSiswa || students.find(s => String(s.nis) === String(editForm.siswa_nis))?.name || editForm.siswa_nis}</p>
              <p className="text-xs text-slate-500">{new Date(editForm.tanggal).toLocaleDateString('id-ID')}</p>
            </div>
            <div className="grid grid-cols-1 gap-4">
               <div>
                 <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Ubah Status</label>
                 <UISelect value={editForm.status} onChange={e=>setEditForm({...editForm, status: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border-none rounded-[var(--ui-radius-small)] text-sm font-semibold focus:outline-none focus:border-[var(--ui-primary)]">
                    <option value="Hadir">Hadir (Tepat Waktu / Hadir di Kelas)</option>
                   <option value="Sakit">Sakit</option>
                   <option value="Izin">Izin</option>
                   <option value="Dispensasi">Dispensasi</option>
                   <option value="PraPKL">PraPKL</option>
                   <option value="PKL">PKL</option>
                   <option value="Alpa">Alpa</option>
                 </UISelect>
               </div>
               
               {["Sakit","Izin","Dispensasi","PraPKL","PKL"].includes(editForm.status) && (
                 <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Upload Surat (Otomatis ke GDrive)</label>
                  <label className="flex items-center justify-center w-full px-3 py-4 border-2 border-dashed border-slate-300 rounded-[var(--ui-radius-small)] cursor-pointer hover:border-[var(--ui-primary)] hover:bg-slate-50 transition-all overflow-hidden relative">
                    {editForm.surat_base64 || editForm.surat_url || editForm.gdrive_url ? (
                      <div className="relative w-full h-32 flex justify-center items-center group">
                        <img src={editForm.surat_base64 || editForm.surat_url || editForm.gdrive_url} alt="Preview" className="max-h-full max-w-full object-contain rounded-[var(--ui-radius-small)]" />
                        <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-[var(--ui-radius-small)]">
                          <span className="text-white text-xs font-bold flex items-center gap-2"><UploadCloud size={16}/> Ganti Surat</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1">
                        <UploadCloud size={24} className="text-slate-400" />
                        <span className="text-xs font-bold text-slate-600">Pilih foto/dokumen surat...</span>
                      </div>
                    )}
                    <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                      const file = e.target.files[0];
                      if (file) {
                        try {
                          const { dataUrl, sizeKB } = await compressImageFromFile(file);
                          setEditForm(prev => ({ ...prev, surat_base64: dataUrl, fileName: file.name, fileSizeKB: sizeKB }));
                        } catch (err) {
                          console.error('Gagal kompresi gambar:', err);
                        }
                      }
                    }} />
                  </label>
                 </div>
               )}

                <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Keterangan / Catatan Absen</label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 font-bold">Pilih Cepat:</span>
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
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {studentNotes.map((note) => {
                    const toneClass = getNoteChipClass(note.color);
                    return (
                      <button
                        key={note.id || note.label}
                        type="button"
                        onClick={() => setEditForm(prev => ({ 
                          ...prev, 
                          keterangan: note.keterangan || note.label, 
                          status: note.status && prev.status === 'Alpa' ? note.status : prev.status 
                        }))}
                        className={`px-2 py-1 text-[10px] font-black rounded-[var(--ui-radius-pill)] border transition-all flex items-center gap-1 cursor-pointer shadow-2xs ${toneClass}`}
                      >
                        {note.category === 'kegiatan' ? <Award size={10} className="shrink-0" /> : <Zap size={10} className="shrink-0" />}
                        <span>{note.label}</span>
                      </button>
                    );
                  })}
                  {editForm.keterangan && (
                      <button
                        type="button"
                        onClick={() => setEditForm(prev => ({ ...prev, keterangan: "" }))}
                        className="px-2 py-1 text-[10px] font-bold rounded-[var(--ui-radius-pill)] text-rose-500 hover:bg-rose-50 transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <X size={10} className="text-rose-500" /> Kosongkan
                      </button>
                    )}
                  </div>
                  <textarea rows="2" value={editForm.keterangan} onChange={e=>setEditForm({...editForm, keterangan: e.target.value})} className="w-full px-3 py-2 bg-slate-50 border-none rounded-[var(--ui-radius-small)] text-sm font-medium focus:outline-none focus:border-[var(--ui-primary)] resize-none" placeholder="Catatan perizinan, mesin error, atau lupa tap..."></textarea>
                </div>
            </div>
            <div className="pt-4 flex justify-end gap-3 shrink-0 border-t border-slate-100 mt-2">
              <Button variant="outline" type="button" onClick={() => setEditForm(null)}>Batal</Button>
              <Button type="submit" disabled={isUploading}>{isUploading ?'Mengupload ke GDrive...' :'Update & Simpan'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {previewItem && (
        <Modal isOpen={!!previewItem} onClose={() => setPreviewItem(null)} title="Preview Surat / Bukti Absensi" maxWidth="max-w-xl">
          <div className="space-y-4 p-1">
            {/* Header Info */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Siswa &amp; Tanggal</div>
                <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                  {students.find(s => String(s.nis) === String(previewItem.siswa_nis))?.namaSiswa || students.find(s => String(s.nis) === String(previewItem.siswa_nis))?.name || previewItem.siswa_nis}
                </div>
                <div className="text-xs font-semibold text-slate-500 mt-0.5">
                  Tanggal: {new Date(previewItem.tanggal).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </div>
              </div>
              <span className={`px-3 py-1 rounded-[var(--ui-radius-small)] font-black text-xs uppercase border ${getAttendanceStatusTone(previewItem.status)}`}>
                {previewItem.status}
              </span>
            </div>

            {/* Document Content View */}
            <div className="bg-slate-900/90 rounded-[var(--ui-radius-card)] p-4 min-h-[250px] flex flex-col items-center justify-center relative overflow-hidden border border-slate-700">
              {(previewItem.gdrive_url && !previewItem.gdrive_url.startsWith('data:image')) ? (
                <div className="w-full flex flex-col items-center gap-3 text-white py-6">
                  <FileText className="w-16 h-16 text-indigo-400 animate-pulse" />
                  <p className="text-xs font-semibold text-slate-300">Dokumen tersimpan di Google Drive</p>
                  <a 
                    href={previewItem.gdrive_url} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="px-4 py-2 bg-[var(--ui-primary)] hover:opacity-90 text-white font-extrabold text-xs rounded-[var(--ui-radius-small)] shadow-sm flex items-center gap-2 transition-all"
                  >
                    <ExternalLink size={14} /> Buka Surat di Google Drive
                  </a>
                  <button 
                    type="button" 
                    onClick={() => {
                      const itemToEdit = previewItem;
                      setPreviewItem(null);
                      handleEdit(itemToEdit);
                    }} 
                    className="mt-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs rounded-[var(--ui-radius-small)] shadow-sm inline-flex items-center gap-2 transition-all cursor-pointer"
                  >
                    <UploadCloud size={14} /> Ganti Foto/Berkas
                  </button>
                </div>
              ) : (previewItem.gdrive_url?.startsWith('data:image') || previewItem.fileData || previewItem.surat_base64 || previewItem.surat_url || previewItem.surat_path) ? (
                <div className="flex flex-col items-center gap-2 w-full">
                  <img 
                    src={previewItem.gdrive_url?.startsWith('data:image') ? previewItem.gdrive_url : (previewItem.fileData || previewItem.surat_base64 || previewItem.surat_url || previewItem.surat_path)} 
                    alt="Surat Bukti Absensi" 
                    className="max-h-[380px] w-auto max-w-full object-contain rounded-[var(--ui-radius-small)] shadow-xs border border-slate-700" 
                  />
                </div>
              ) : (
                <div className="text-center py-8 text-slate-400 space-y-3">
                  <FileText className="w-12 h-12 mx-auto text-slate-600" />
                  <div>
                    <p className="font-bold text-sm text-slate-300">Belum Ada Foto / Dokumen Surat</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">Anda dapat mengunggah foto surat sakit/izin untuk melengkapi data absensi ini.</p>
                  </div>
                  <button 
                    type="button" 
                    onClick={() => {
                      const itemToEdit = previewItem;
                      setPreviewItem(null);
                      handleEdit(itemToEdit);
                    }} 
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-[var(--ui-radius-small)] shadow-xs inline-flex items-center gap-2 transition-all cursor-pointer"
                  >
                    <UploadCloud size={14} /> Upload Surat Sekarang
                  </button>
                </div>
              )}
            </div>

            {/* Keterangan */}
            {previewItem.keterangan && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs text-slate-700">
                <span className="font-bold text-slate-400 text-[10px] uppercase block mb-0.5">Catatan Keterangan:</span>
                {previewItem.keterangan}
              </div>
            )}

            {/* Footer */}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button variant="outline" onClick={() => setPreviewItem(null)}>Tutup</Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Floating Action Toolbar untuk Bulk Edit & Bulk Delete */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-slate-900/95 text-white backdrop-blur-md px-4 py-3 rounded-[var(--ui-radius-card)] shadow-2xl border border-slate-700 flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-200">
          <div className="flex items-center gap-2 pr-2 border-r border-slate-700">
            <span className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center">
              {selectedIds.size}
            </span>
            <span className="text-xs font-bold whitespace-nowrap hidden sm:inline">Data Terpilih</span>
          </div>
          <button
            type="button"
            onClick={openBulkEdit}
            className="px-3.5 py-1.5 rounded-[var(--ui-radius-small)] bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
          >
            <Edit2 size={13} />
            <span>Edit Massal</span>
          </button>
          <button
            type="button"
            onClick={openBulkDeleteTwoStep}
            className="px-3.5 py-1.5 rounded-[var(--ui-radius-small)] bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
          >
            <Trash2 size={13} />
            <span>Hapus Massal</span>
          </button>
          <button
            type="button"
            onClick={handleClearSelection}
            className="p-1.5 text-slate-400 hover:text-white rounded-full hover:bg-slate-800 transition-colors cursor-pointer"
            title="Batalkan Seleksi"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Modal Bulk Edit */}
      {isBulkEditOpen && (
        <Modal 
          isOpen={isBulkEditOpen} 
          onClose={() => !isBulkLoading && setIsBulkEditOpen(false)} 
          title={`Edit Massal (${selectedIds.size} Data Terpilih)`} 
          maxWidth="max-w-md"
        >
          <form onSubmit={handleExecuteBulkEdit} className="space-y-4 p-1">
            <div className="p-3 bg-indigo-50/80 border border-indigo-100 rounded-[var(--ui-radius-small)] text-xs text-indigo-900 leading-relaxed">
              Ubah status, persetujuan, atau keterangan serentak untuk <strong>{selectedIds.size}</strong> data absensi yang dicentang. Opsi yang dibiarkan "Tidak Diubah" akan mempertahankan nilai aslinya.
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Ubah Status Kehadiran</label>
              <UISelect 
                value={bulkEditStatus} 
                onChange={(e) => setBulkEditStatus(e.target.value)}
                className="w-full bg-slate-50 font-semibold text-xs"
              >
                <option value="KEEP">-- Biarkan Sama / Tidak Diubah --</option>
                <option value="Sakit">Sakit</option>
                <option value="Izin">Izin</option>
                <option value="Alpa">Alpa</option>
                <option value="Dispensasi">Dispensasi</option>
                <option value="Hadir">Hadir</option>
              </UISelect>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Status Persetujuan (Approval)</label>
              <UISelect 
                value={bulkEditApproval} 
                onChange={(e) => setBulkEditApproval(e.target.value)}
                className="w-full bg-slate-50 font-semibold text-xs"
              >
                <option value="KEEP">-- Biarkan Sama / Tidak Diubah --</option>
                <option value="approved">Setujui Massal (Disetujui)</option>
                <option value="rejected">Tolak Massal (Ditolak)</option>
                <option value="pending">Kembalikan ke Menunggu Persetujuan</option>
              </UISelect>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Keterangan / Catatan Baru (Opsional)</label>
              <textarea 
                rows="2" 
                value={bulkEditKeterangan} 
                onChange={(e) => setBulkEditKeterangan(e.target.value)}
                placeholder="Kosongkan jika tidak ingin mengubah keterangan asli..." 
                className="w-full px-3 py-2 bg-slate-50 border-none rounded-[var(--ui-radius-small)] text-xs font-medium focus:outline-none focus:border-[var(--ui-primary)] resize-none"
              />
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsBulkEditOpen(false)} 
                disabled={isBulkLoading}
              >
                Batal
              </Button>
              <Button 
                type="submit" 
                disabled={isBulkLoading || (bulkEditStatus === "KEEP" && !bulkEditKeterangan.trim() && bulkEditApproval === "KEEP")}
              >
                {isBulkLoading ? 'Menyimpan...' : `Terapkan ke ${selectedIds.size} Data`}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal Verifikasi 2 Langkah Hapus Massal */}
      {isTwoStepDeleteOpen && (
        <Modal 
          isOpen={isTwoStepDeleteOpen} 
          onClose={() => !isBulkLoading && setIsTwoStepDeleteOpen(false)} 
          title={deleteStep === 1 ? "Verifikasi Langkah 1: Konfirmasi Hapus" : "Verifikasi Langkah 2: Ketik HAPUS"} 
          maxWidth="max-w-md"
        >
          <div className="p-1 space-y-4">
            {deleteStep === 1 ? (
              <>
                <div className="flex items-start gap-3 p-3.5 bg-rose-50 border border-rose-200 rounded-[var(--ui-radius-card)] text-rose-900">
                  <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0 text-rose-600">
                    <AlertTriangle size={20} />
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-extrabold text-sm text-rose-900">Perhatian! Hapus Massal Absensi</div>
                    <p className="leading-relaxed">
                      Anda akan menghapus secara permanen <strong className="text-rose-950 font-black">{selectedIds.size} data absensi</strong> yang sedang dipilih.
                    </p>
                    <p className="text-[11px] text-rose-700 mt-1">
                      Data presensi dan berkas lampiran yang dihapus tidak dapat dipulihkan kembali.
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => setIsTwoStepDeleteOpen(false)}
                  >
                    Batalkan
                  </Button>
                  <Button 
                    type="button" 
                    onClick={() => setDeleteStep(2)}
                    className="bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5"
                  >
                    <span>Lanjut ke Konfirmasi</span>
                    <ArrowRight size={14} />
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3 p-3.5 bg-slate-900 text-white border border-slate-800 rounded-[var(--ui-radius-card)]">
                  <div className="w-10 h-10 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                    <ShieldAlert size={20} />
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="font-extrabold text-sm text-rose-400">Verifikasi Terakhir</div>
                    <p className="text-slate-300 leading-relaxed">
                      Untuk mencegah ketidaksengajaan, ketik kata <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white font-mono font-black text-xs">HAPUS</span> pada kolom di bawah ini:
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    Ketik "HAPUS" untuk konfirmasi
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={confirmDeleteText}
                    onChange={(e) => setConfirmDeleteText(e.target.value)}
                    placeholder="Ketik HAPUS"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-sm font-bold text-slate-900 focus:outline-none focus:border-rose-500 font-mono uppercase"
                  />
                </div>

                <div className="pt-2 flex justify-between items-center border-t border-slate-100">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => setDeleteStep(1)} 
                    disabled={isBulkLoading}
                  >
                    Kembali
                  </Button>
                  <Button 
                    type="button" 
                    onClick={handleExecuteBulkDelete}
                    disabled={confirmDeleteText.trim().toUpperCase() !== "HAPUS" || isBulkLoading}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold"
                  >
                    {isBulkLoading ? 'Menghapus...' : `Hapus Permanen ${selectedIds.size} Data`}
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-small)] shadow-sm font-medium text-sm flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}>
           <CheckCircle2 size={18} /> {toast.message}
        </div>
      )}
      {isSuperAdmin && (
        <ManageAttendanceNotesModal
          isOpen={isManageNotesOpen}
          onClose={() => setIsManageNotesOpen(false)}
          token={authToken}
          notes={studentNotes}
          onNotesChange={setStudentNotes}
          showToast={(msg, type) => {
            showToast(msg, type);
          }}
        />
      )}
    </div>
    </div>
    </div>
  );
}
