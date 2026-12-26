import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  CheckCircle2, 
  Clock, 
  Search, 
  FileText, 
  Eye, 
  Trash2, 
  Edit2,
  UploadCloud, 
  X, 
  AlertTriangle,
  Briefcase,
  Download,
  Check,
  RefreshCw,
  ShieldCheck
} from '../../../components/ui/publicIconComponents.js';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { useDataStore } from '../../../store/useDataStore';
import { TablePagination } from '../../../components/ui.jsx';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import AttendanceStatusBadge from '../../../components/monitoring/ui/AttendanceStatusBadge.jsx';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import { attendanceStatusKey } from '../../../components/monitoring/ui/attendanceStatusVisuals.mjs';

import { saveAs } from 'file-saver';
import { compressImageFromFile } from '../../../utils/imageUtils.js';
import { groupConsecutivePermits, formatPermitDateRange } from '../../../utils/guruPermitGrouping.mjs';

export default function AbsensiGuruStaff({ personType = 'guru' }) {
  const currentUser = useAuthStore(state => state.user) || {};
  const teachers = useDataStore(state => state.teachers) || [];
  const staffs = useDataStore(state => state.staffs) || [];

  const userRole = String(currentUser?.role || '').toLowerCase().trim();
  const userSubrole = String(currentUser?.subrole || '').toLowerCase().trim();
  const userDivision = String(currentUser?.division || '').toLowerCase().trim();
  const userJabatan = String(currentUser?.jabatan || '').toLowerCase().trim();

  const isAdminOnly = ['admin', 'superadmin', 'super_admin'].includes(userRole) || currentUser?.username === 'admin' || Boolean(currentUser?.isSuperAdmin) || Boolean(currentUser?.isAdmin);
  const isSuperAdmin = isAdminOnly || ['kepsek'].includes(userRole);

  // Wewenang persetujuan (ACC):
  // Guru -> Wewenang Bagian Kurikulum
  const canApproveGuru = isSuperAdmin || 
    userRole.includes('kurikulum') || 
    userSubrole.includes('kurikulum') || 
    userDivision.includes('kurikulum') || 
    userJabatan.includes('kurikulum') ||
    (userRole === 'waka' && (userDivision.includes('kurikulum') || !userDivision));

  // Karyawan -> Wewenang Bagian Tata Usaha (TU)
  const canApproveKaryawan = isSuperAdmin || 
    ['tu', 'tata_usaha', 'tata usaha', 'kepala_tu', 'staf_tu'].includes(userRole) || 
    userSubrole.includes('tu') || userSubrole.includes('tata_usaha') || userSubrole.includes('tata usaha') ||
    userDivision.includes('tu') || userDivision.includes('tata_usaha') || userDivision.includes('tata usaha') ||
    userJabatan.includes('tu') || userJabatan.includes('tata_usaha') || userJabatan.includes('tata usaha');

  const canApproveItem = (item) => {
    const isKaryawan = item.person_type === 'karyawan';
    return isKaryawan ? canApproveKaryawan : canApproveGuru;
  };

  const canInputForGuru = isSuperAdmin || canApproveGuru;
  const canInputForKaryawan = isSuperAdmin || canApproveKaryawan;

  const getApproverRoleName = (itemOrType) => {
    const pType = typeof itemOrType === 'string' ? itemOrType : itemOrType?.person_type;
    return pType === 'karyawan' ? 'Tata Usaha' : 'Kurikulum';
  };

  // Filters
  const [activePersonType, setActivePersonType] = useState(personType);
  const [filterStatus, setFilterStatus] = useState('all'); // all | pending | Izin | Sakit | Dinas Luar | Cuti | Alpa | rejected
  const [search, setSearch] = useState('');
  const [filterTanggal, setFilterTanggal] = useState('');
  const [filterMonth, setFilterMonth] = useState('all');
  const [filterYear, setFilterYear] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    setActivePersonType(personType);
  }, [personType]);

  const canBulkManage = canApproveGuru || canApproveKaryawan || isSuperAdmin;
  
  // Data state
  const [items, setItems] = useState([]);
  const [customCategories, setCustomCategories] = useState([]);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [categorySaving, setCategorySaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);

  // Modals
  const [showInputModal, setShowInputModal] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [editItem, setEditItem] = useState(null);

  // Form Input State
  const [formPersonType, setFormPersonType] = useState(personType === 'karyawan' ? 'karyawan' : 'guru');
  const [selectedPersonCode, setSelectedPersonCode] = useState('');
  const [personSearchQuery, setPersonSearchQuery] = useState('');
  const [isSelectingPerson, setIsSelectingPerson] = useState(false);
  const [formStatus, setFormStatus] = useState('Izin');
  const [formDateMode, setFormDateMode] = useState('single'); // 'single' | 'range'
  const [formStartDate, setFormStartDate] = useState(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }));
  const [formEndDate, setFormEndDate] = useState(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }));
  const [formNote, setFormNote] = useState('');
  const [formAdminNote, setFormAdminNote] = useState('');
  const [formFileData, setFormFileData] = useState('');
  const [formFileName, setFormFileName] = useState('');
  const [formError, setFormError] = useState('');

  // Edit State
  const [editStatus, setEditStatus] = useState('Izin');
  const [editNote, setEditNote] = useState('');
  const [editAdminNote, setEditAdminNote] = useState('');
  const [editFileData, setEditFileData] = useState('');
  const [editFileName, setEditFileName] = useState('');

  const canInputActiveType = activePersonType === 'karyawan' ? canInputForKaryawan : (activePersonType === 'all' ? (canInputForGuru || canInputForKaryawan) : canInputForGuru);
  const openInputModal = () => {
    if (!canInputActiveType) return;
    const todayWib = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    setFormPersonType(activePersonType === 'karyawan' ? 'karyawan' : 'guru');
    setSelectedPersonCode('');
    setPersonSearchQuery('');
    setFormStartDate(todayWib);
    setFormEndDate(todayWib);
    setFormNote('');
    setFormAdminNote('');
    setFormFileData('');
    setFormFileName('');
    setFormError('');
    setFormDateMode('single');
    setShowInputModal(true);
  };

  const showToast = (msg, type = 'success') => {
    setToastMsg({ text: msg, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const getSessionId = () => {
    return currentUser?.sessionId
      || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.sessionId
      || JSON.parse(localStorage.getItem('school_schedule_session_v1') || '{}')?.sessionId
      || localStorage.getItem('token')
      || sessionStorage.getItem('token')
      || '';
  };


  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const token = getSessionId();
      let url = `/api/hikvision/guru-permits?person_type=${activePersonType}&month=${filterMonth}&year=${filterYear}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;

      const res = await fetch(url, {
        headers: {
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        }
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setItems(json.data || []);
        if (Array.isArray(json.customCategories)) {
          setCustomCategories(json.customCategories);
        }
      } else {
        setItems([]);
        setLoadError(json.error || 'Gagal memuat surat izin/sakit.');
      }
    } catch (err) {
      console.error('Gagal mengambil data perizinan:', err);
      setItems([]);
      setLoadError('Terjadi kesalahan jaringan saat memuat surat izin/sakit.');
    } finally {
      setLoading(false);
    }
  }, [activePersonType, filterMonth, filterYear, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Filtering on client side (search & specific date)
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      if (filterTanggal && String(item.tanggal).slice(0, 10) !== filterTanggal) {
        return false;
      }
      if (filterStatus === 'all') return true;
      if (filterStatus === 'pending') return item.approval_status === 'pending';
      if (filterStatus === 'rejected') return item.approval_status === 'rejected';
      return item.status === filterStatus;
    });
  }, [items, filterStatus, filterTanggal]);

  const allStatusOptions = useMemo(() => {
    const base = [
      { id: 'Izin', label: 'Izin', activeClass: 'bg-emerald-600 text-white shadow-xs', isCustom: false },
      { id: 'Sakit', label: 'Sakit', activeClass: 'bg-amber-600 text-white shadow-xs', isCustom: false },
      { id: 'Dinas Luar', label: 'Dinas Luar', activeClass: 'bg-teal-600 text-white shadow-xs', isCustom: false },
      { id: 'Cuti', label: 'Cuti', activeClass: 'bg-sky-600 text-white shadow-xs', isCustom: false },
      { id: 'Alpa', label: 'Alpa', activeClass: 'bg-rose-600 text-white shadow-xs', isCustom: false },
    ];
    const custom = customCategories.map((label) => ({
      id: label,
      label,
      activeClass: 'bg-emerald-600 text-white shadow-xs',
      isCustom: true,
    }));
    return [...base, ...custom];
  }, [customCategories]);

  const handleAddCustomCategory = async (target = 'input') => {
    const label = newCategoryInput.replace(/\s+/g, ' ').trim();
    if (!isAdminOnly || !label || categorySaving) return;
    setCategorySaving(true);
    try {
      const token = getSessionId();
      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({ action: 'add_category', label })
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setCustomCategories(Array.isArray(json.customCategories) ? json.customCategories : [...customCategories, json.added || label]);
        if (target === 'edit') setEditStatus(json.added || label);
        else setFormStatus(json.added || label);
        setNewCategoryInput('');
        showToast(json.message || `Kategori "${json.added || label}" ditambahkan.`);
      } else {
        showToast(json.error || 'Gagal menambah kategori.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan jaringan.', 'error');
    } finally {
      setCategorySaving(false);
    }
  };

  const handleDeleteCustomCategory = async (label) => {
    if (!isAdminOnly || !label || categorySaving) return;
    if (!(await window.confirmAsync(`Hapus kategori "${label}" dari daftar pilihan status?`))) return;
    setCategorySaving(true);
    try {
      const token = getSessionId();
      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({ action: 'delete_category', label })
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setCustomCategories(Array.isArray(json.customCategories) ? json.customCategories : customCategories.filter(c => c !== label));
        if (formStatus === label) setFormStatus('Izin');
        if (editStatus === label) setEditStatus('Izin');
        if (filterStatus === label) setFilterStatus('all');
        showToast(`Kategori "${label}" dihapus.`);
      } else {
        showToast(json.error || 'Gagal menghapus kategori.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan jaringan.', 'error');
    } finally {
      setCategorySaving(false);
    }
  };

  // Kelompokkan rentang hari berurutan menjadi 1 baris agar ringkas (misal 10 hari -> 1 data + badge "10 Hari")
  const groupedAllItems = useMemo(() => groupConsecutivePermits(items), [items]);
  const groupedFilteredItems = useMemo(() => groupConsecutivePermits(filteredItems), [filteredItems]);

  // Status Counts (berdasarkan data yang sudah dikelompokkan per rentang)
  const counts = useMemo(() => {
    return {
      all: groupedAllItems.length,
      pending: groupedAllItems.filter(i => i.approval_status === 'pending').length,
      Izin: groupedAllItems.filter(i => i.status === 'Izin' && i.approval_status !== 'rejected').length,
      Sakit: groupedAllItems.filter(i => i.status === 'Sakit' && i.approval_status !== 'rejected').length,
      DinasLuar: groupedAllItems.filter(i => (i.status === 'Dinas Luar' || i.status === 'Dinas') && i.approval_status !== 'rejected').length,
      Cuti: groupedAllItems.filter(i => i.status === 'Cuti' && i.approval_status !== 'rejected').length,
      Alpa: groupedAllItems.filter(i => (i.status === 'Alpa' || i.status === 'Alpha') && i.approval_status !== 'rejected').length,
      rejected: groupedAllItems.filter(i => i.approval_status === 'rejected').length,
    };
  }, [groupedAllItems]);

  // Pagination State (Maksimal 20 data per halaman dengan tombol Next/Prev)
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [search, filterTanggal, filterStatus, activePersonType, filterMonth, filterYear]);

  // Bersihkan selectedIds jika item sudah terhapus/berubah
  useEffect(() => {
    const validSet = new Set(items.map(i => i.record_id));
    setSelectedIds(prev => prev.filter(id => validSet.has(id)));
  }, [items]);

  const totalPages = Math.ceil(groupedFilteredItems.length / itemsPerPage) || 1;
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return groupedFilteredItems.slice(start, start + itemsPerPage);
  }, [groupedFilteredItems, currentPage, itemsPerPage]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const getGroupRecordIds = (item) => (Array.isArray(item?.recordIds) && item.recordIds.length > 0 ? item.recordIds : (item?.record_id ? [item.record_id] : []));
  const isGroupSelected = (item) => {
    const ids = getGroupRecordIds(item);
    return ids.length > 0 && ids.every(id => selectedSet.has(id));
  };
  const allPageSelected = paginatedItems.length > 0 && paginatedItems.every(isGroupSelected);
  const allFilteredSelected = groupedFilteredItems.length > 0 && groupedFilteredItems.every(isGroupSelected);
  const selectedGroupCount = useMemo(() => groupedFilteredItems.filter(isGroupSelected).length, [groupedFilteredItems, selectedSet]);

  const toggleSelectGroup = (item) => {
    const ids = getGroupRecordIds(item);
    if (ids.length === 0) return;
    const allIn = ids.every(id => selectedSet.has(id));
    if (allIn) {
      const dropSet = new Set(ids);
      setSelectedIds(prev => prev.filter(id => !dropSet.has(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...ids])));
    }
  };

  const toggleSelectPage = () => {
    const pageIds = paginatedItems.flatMap(getGroupRecordIds);
    if (allPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds(prev => prev.filter(id => !pageSet.has(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const selectAllFiltered = () => {
    setSelectedIds(Array.from(new Set(groupedFilteredItems.flatMap(getGroupRecordIds))));
  };

  const handleBulkDelete = async () => {
    if (!canBulkManage || selectedIds.length === 0) return;
    if (!(await window.confirmAsync(`Hapus ${selectedIds.length} data surat izin/sakit yang dipilih secara permanen?`))) return;
    setActionLoading(true);
    try {
      const token = getSessionId();
      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({ action: 'bulk_delete', recordIds: selectedIds })
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        showToast(json.message || `${selectedIds.length} data izin/sakit berhasil dihapus.`);
        setSelectedIds([]);
        fetchData();
      } else {
        showToast(json.error || 'Gagal menghapus data terpilih.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan jaringan.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Approve / ACC (mendukung 1 hari maupun rentang beberapa hari)
  const handleApprove = async (itemOrId) => {
    const ids = typeof itemOrId === 'object' ? getGroupRecordIds(itemOrId) : [itemOrId];
    setActionLoading(true);
    try {
      const token = getSessionId();
      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({ action: 'approve', recordId: ids[0], recordIds: ids })
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        showToast(json.message || 'Surat izin/sakit berhasil disetujui (ACC).');
        if (filterStatus === 'pending' && counts.pending <= 1) setFilterStatus('all');
        fetchData();
      } else {
        showToast(json.error || 'Gagal menyetujui izin.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan jaringan.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Reject (mendukung 1 hari maupun rentang beberapa hari)
  const handleReject = async (itemOrId) => {
    const ids = typeof itemOrId === 'object' ? getGroupRecordIds(itemOrId) : [itemOrId];
    const msg = ids.length > 1 ? `Yakin ingin menolak surat izin/sakit ini (${ids.length} hari)?` : 'Yakin ingin menolak surat izin/sakit ini?';
    if (!(await window.confirmAsync(msg))) return;
    setActionLoading(true);
    try {
      const token = getSessionId();
      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({ action: 'reject', recordId: ids[0], recordIds: ids })
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        showToast(json.message || 'Surat izin/sakit telah ditolak.');
        fetchData();
      } else {
        showToast(json.error || 'Gagal menolak izin.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan jaringan.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Delete (mendukung 1 hari maupun rentang beberapa hari)
  const handleDelete = async (itemOrId) => {
    const ids = typeof itemOrId === 'object' ? getGroupRecordIds(itemOrId) : [itemOrId];
    const msg = ids.length > 1 ? `Hapus seluruh rentang izin/sakit ini (${ids.length} hari)?` : 'Hapus riwayat izin/sakit ini?';
    if (!(await window.confirmAsync(msg))) return;
    setActionLoading(true);
    try {
      const token = getSessionId();
      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify(ids.length > 1 ? { action: 'bulk_delete', recordIds: ids } : { action: 'delete', recordId: ids[0] })
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        showToast(ids.length > 1 ? `Data izin/sakit (${ids.length} hari) berhasil dihapus.` : 'Data izin/sakit berhasil dihapus.');
        fetchData();
      } else {
        showToast(json.error || 'Gagal menghapus data.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan jaringan.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Form File Handler dengan kompresi otomatis
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('Ukuran file maksimal 5 MB');
      return;
    }
    setFormFileName(file.name);
    if (file.type.startsWith('image/')) {
      try {
        const { dataUrl } = await compressImageFromFile(file, { maxWidth: 700, maxHeight: 700, quality: 0.7 });
        setFormFileData(dataUrl);
      } catch (err) {
        console.error('Gagal kompresi gambar:', err);
      }
    } else {
      const reader = new FileReader();
      reader.onload = () => setFormFileData(reader.result);
      reader.readAsDataURL(file);
    }
  };

  // Handle Form Submit (Input Baru)
  const handleSubmitInput = async (e) => {
    e.preventDefault();
    if (!selectedPersonCode) {
      setFormError('Pilih pegawai / pendidik yang bersangkutan.');
      return;
    }
    const resolvedEndDate = formDateMode === 'range' ? (formEndDate || formStartDate) : formStartDate;
    if (formDateMode === 'range' && resolvedEndDate < formStartDate) {
      setFormError('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    setFormError('');
    setActionLoading(true);

    try {
      const token = getSessionId();
      const payload = {
        personType: formPersonType,
        teacherCode: selectedPersonCode,
        startDate: formStartDate,
        endDate: resolvedEndDate,
        status: formStatus,
        note: formNote.trim(),
        ...(isAdminOnly ? { adminNote: formAdminNote.trim() } : {}),
        fileData: formFileData || null
      };

      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (res.ok && json.ok) {
        showToast(json.message || 'Surat izin/sakit berhasil disimpan.');
        setShowInputModal(false);
        // Sinkronkan filter agar data baru langsung terlihat (tetap pertahankan 'all' bila sudah menampilkan semua)
        const savedYear = Number(String(formStartDate || '').slice(0, 4));
        const savedMonth = Number(String(formStartDate || '').slice(5, 7));
        const endMonth = Number(String(resolvedEndDate || formStartDate || '').slice(5, 7));
        const endYear = Number(String(resolvedEndDate || formStartDate || '').slice(0, 4));
        const spansMultipleMonths = Boolean(savedMonth && endMonth && (savedMonth !== endMonth || savedYear !== endYear));
        const nextYear = filterYear === 'all' ? 'all' : (savedYear && savedYear !== filterYear ? (spansMultipleMonths && savedYear !== endYear ? 'all' : savedYear) : filterYear);
        const nextMonth = filterMonth === 'all' ? 'all' : (spansMultipleMonths ? 'all' : (savedMonth && savedMonth !== filterMonth ? savedMonth : filterMonth));
        const nextPersonType = activePersonType === 'all' ? 'all' : formPersonType;
        const filterChanged =
          nextYear !== filterYear ||
          nextMonth !== filterMonth ||
          nextPersonType !== activePersonType ||
          Boolean(filterTanggal);
        if (filterStatus !== 'all') setFilterStatus('all');
        if (nextPersonType !== activePersonType) setActivePersonType(nextPersonType);
        if (nextYear !== filterYear) setFilterYear(nextYear);
        if (nextMonth !== filterMonth) setFilterMonth(nextMonth);
        if (filterTanggal) setFilterTanggal('');

        // Reset form
        setSelectedPersonCode('');
        setPersonSearchQuery('');
        setFormNote('');
        setFormAdminNote('');
        setFormFileData('');
        setFormFileName('');
        if (!filterChanged) fetchData();
      } else {
        setFormError(json.error || 'Gagal menyimpan data.');
      }
    } catch (err) {
      console.error(err);
      setFormError('Terjadi kesalahan jaringan.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Edit Submit
  const handleEditOpen = (item) => {
    setEditItem(item);
    setEditStatus(item.status || 'Izin');
    setEditNote(item.note || '');
    setEditAdminNote(item.admin_note || '');
    setEditFileData(item.gdrive_url || '');
    setEditFileName('');
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editItem) return;
    setActionLoading(true);

    try {
      const token = getSessionId();
      const res = await fetch('/api/hikvision/guru-permits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({
          action: 'update',
          recordId: editItem.record_id,
          recordIds: getGroupRecordIds(editItem),
          status: editStatus,
          note: editNote.trim(),
          ...(isAdminOnly ? { adminNote: editAdminNote.trim() } : {}),
          fileData: editFileData || null
        })
      });

      const json = await res.json();
      if (res.ok && json.ok) {
        showToast('Data izin/sakit berhasil diperbarui.');
        setEditItem(null);
        fetchData();
      } else {
        showToast(json.error || 'Gagal mengupdate data.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Terjadi kesalahan jaringan.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Export ke Excel
  const exportExcel = async () => {
    try {
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      const sheetName = `Surat Izin ${activePersonType === 'karyawan' ? 'Karyawan' : 'Guru'}`;
      const worksheet = workbook.addWorksheet(sheetName);

      worksheet.columns = [
        { header: 'No', key: 'no', width: 6 },
        { header: 'Tanggal', key: 'tanggal', width: 14 },
        { header: 'Nama Pegawai', key: 'name', width: 28 },
        { header: 'NIP / Kode', key: 'nip', width: 18 },
        { header: 'Kategori', key: 'kategori', width: 14 },
        { header: 'Status Ketidakhadiran', key: 'status', width: 20 },
        { header: 'Alasan / Keterangan', key: 'note', width: 35 },
        { header: 'Status ACC', key: 'approval_status', width: 16 },
        { header: 'Disetujui / Ditolak Oleh', key: 'approved_by', width: 25 },
        { header: 'Lampiran Dokumen', key: 'has_file', width: 18 },
      ];

      // Header styling
      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: activePersonType === 'karyawan' ? 'FF6B21A8' : 'FF047857' }
      };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
      headerRow.height = 24;

      filteredItems.forEach((item, idx) => {
        const row = worksheet.addRow({
          no: idx + 1,
          tanggal: item.tanggal,
          name: item.name || item.teacher_code,
          nip: item.nip || item.teacher_code,
          kategori: item.person_type === 'karyawan' ? 'Karyawan' : 'Guru',
          status: item.status,
          note: (!isSuperAdmin && (/koreksi|override|super\s*admin/i.test(item.note || '') || item.mode === 'override')) ? '' : (item.note || '-'),
          approval_status: item.approval_status === 'approved' ? 'DISETUJUI' : item.approval_status === 'rejected' ? 'DITOLAK' : 'MENUNGGU',
          approved_by: item.approved_by_name || '-',
          has_file: item.gdrive_url ? 'Ada Lampiran' : 'Tidak Ada',
        });

        row.alignment = { vertical: 'middle' };
        row.getCell('no').alignment = { horizontal: 'center' };
        row.getCell('tanggal').alignment = { horizontal: 'center' };
        row.getCell('kategori').alignment = { horizontal: 'center' };
        row.getCell('status').alignment = { horizontal: 'center' };
        row.getCell('approval_status').alignment = { horizontal: 'center' };
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const fileName = `Rekap_Surat_Izin_${activePersonType}_${filterYear}_${String(filterMonth).padStart(2, '0')}.xlsx`;
      saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName);
      showToast('File Excel berhasil diunduh.');
    } catch (err) {
      console.error(err);
      showToast('Gagal mengunduh Excel.', 'error');
    }
  };

  // List of people for the modal dropdown
  const availablePeople = useMemo(() => {
    const list = formPersonType === 'karyawan' ? staffs : teachers;
    if (!personSearchQuery.trim()) return list.slice(0, 60);
    const q = personSearchQuery.toLowerCase();
    return list.filter(p => {
      const name = String(p.name || p.nama || '').toLowerCase();
      const code = String(p.code || p.nip || p.id || '').toLowerCase();
      const div = String(p.division || p.type || '').toLowerCase();
      return name.includes(q) || code.includes(q) || div.includes(q);
    }).slice(0, 60);
  }, [formPersonType, teachers, staffs, personSearchQuery]);

  const selectedPersonObj = useMemo(() => {
    const list = formPersonType === 'karyawan' ? staffs : teachers;
    return list.find(p => String(p.code || p.nip || p.id) === selectedPersonCode);
  }, [formPersonType, teachers, staffs, selectedPersonCode]);

  const monthOptions = [
    { value: 'all', label: 'Semua Bulan' },
    { value: 1, label: 'Januari' }, { value: 2, label: 'Februari' },
    { value: 3, label: 'Maret' }, { value: 4, label: 'April' },
    { value: 5, label: 'Mei' }, { value: 6, label: 'Juni' },
    { value: 7, label: 'Juli' }, { value: 8, label: 'Agustus' },
    { value: 9, label: 'September' }, { value: 10, label: 'Oktober' },
    { value: 11, label: 'November' }, { value: 12, label: 'Desember' }
  ];

  const yearOptions = [
    { value: 'all', label: 'Semua Tahun' },
    { value: 2025, label: '2025' },
    { value: 2026, label: '2026' },
    { value: 2027, label: '2027' }
  ];

  return (
    <div className="flex flex-col w-full gap-4 animate-in fade-in duration-300 relative z-10 pb-10">
      <PageHeader
        title={!canApproveGuru && !canApproveKaryawan ? "Absen Mandiri Guru & Staf" : "Presensi & Surat Izin Guru/Staf"}
        icon={CheckCircle2}
        description={!canApproveGuru && !canApproveKaryawan ? "Rekap kehadiran dan permohonan izin/sakit mandiri tenaga pendidik dan kependidikan." : "Kelola data kehadiran harian, dispensasi, dan verifikasi izin/sakit guru dan staf sekolah."}
      />
      
      {/* Toast Notification */}
      {toastMsg && (
        <div className={`fixed top-5 right-5 z-[200] px-4 py-3 rounded-[var(--ui-radius-small)] shadow-md border text-xs font-black flex items-center gap-2 animate-in slide-in-from-top-2 duration-200 ${
          toastMsg.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toastMsg.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Info Wewenang Persetujuan (Sleek Modern Header) */}
      <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-3.5 sm:px-4 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shrink-0 shadow-2xs">
            <ShieldCheck size={20} strokeWidth={2.4} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-black text-slate-800 tracking-tight">Alur Verifikasi Surat Izin &amp; Sakit</h4>
              <span className="text-[9px] px-2 py-0.5 bg-emerald-600 text-white rounded-full font-extrabold uppercase tracking-wide">
                Resmi
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium leading-normal mt-0.5">
              Surat <strong>Guru</strong> diverifikasi oleh <strong>Bagian Kurikulum</strong> • Surat <strong>Karyawan</strong> diverifikasi oleh <strong>Bagian Tata Usaha (TU)</strong>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <span className="text-[10px] font-bold text-slate-400">Hak Akses:</span>
          <span className={`text-[10.5px] font-black px-3 py-1 rounded-[var(--ui-radius-pill)] border shadow-2xs flex items-center gap-1.5 ${
            canApproveGuru && canApproveKaryawan
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : canApproveGuru
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : canApproveKaryawan
              ? 'bg-purple-50 text-purple-700 border-purple-200'
              : 'bg-slate-50 text-slate-600 border-slate-200'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              canApproveGuru || canApproveKaryawan ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
            }`} />
            {canApproveGuru && canApproveKaryawan
              ? 'Admin / Pimpinan (Semua Hak)'
              : canApproveGuru
              ? 'Penyetujui Kurikulum (Guru)'
              : canApproveKaryawan
              ? 'Penyetujui Tata Usaha (Karyawan)'
              : 'Pegawai (Pengaju Surat)'}
          </span>
        </div>
      </div>

      {/* 4 Rich KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Total Pengajuan */}
        <button
          type="button"
          onClick={() => setFilterStatus('all')}
          className={`bg-white border rounded-[var(--ui-radius-card)] p-4 text-left transition-all hover:shadow-sm hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer flex flex-col justify-between ${
            filterStatus === 'all'
              ? 'border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
              : 'border-slate-200/80 shadow-2xs hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Total Pengajuan
            </span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0">
              <FileText size={16} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
              {counts.all}
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1">
              Semua permohonan izin/sakit
            </p>
          </div>
        </button>

        {/* Card 2: Menunggu ACC */}
        <button
          type="button"
          onClick={() => setFilterStatus('pending')}
          className={`bg-white border rounded-[var(--ui-radius-card)] p-4 text-left transition-all hover:shadow-sm hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer flex flex-col justify-between ${
            filterStatus === 'pending'
              ? 'border-amber-500 ring-2 ring-amber-500/20 shadow-xs'
              : 'border-slate-200/80 shadow-2xs hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Menunggu ACC
            </span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0 relative">
              <Clock size={16} />
              {counts.pending > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full ring-2 ring-white animate-pulse" />
              )}
            </div>
          </div>
          <div className="mt-2.5">
            <div className={`text-2xl sm:text-3xl font-black tracking-tight leading-none ${
              counts.pending > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}>
              {counts.pending}
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1">
              {counts.pending > 0 ? `${counts.pending} surat perlu verifikasi` : 'Tidak ada antrean pending'}
            </p>
          </div>
        </button>

        {/* Card 3: Izin & Sakit */}
        <button
          type="button"
          onClick={() => setFilterStatus(filterStatus === 'Izin' ? 'Sakit' : 'Izin')}
          className={`bg-white border rounded-[var(--ui-radius-card)] p-4 text-left transition-all hover:shadow-sm hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer flex flex-col justify-between ${
            filterStatus === 'Izin' || filterStatus === 'Sakit'
              ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
              : 'border-slate-200/80 shadow-2xs hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Izin &amp; Sakit
            </span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-blue-50 text-blue-600 border border-blue-200/60 flex items-center justify-center shrink-0">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
              {counts.Izin + counts.Sakit}
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1">
              {counts.Izin} Izin • {counts.Sakit} Sakit
            </p>
          </div>
        </button>

        {/* Card 4: Dinas Luar & Cuti */}
        <button
          type="button"
          onClick={() => setFilterStatus(filterStatus === 'Dinas Luar' ? 'Cuti' : 'Dinas Luar')}
          className={`bg-white border rounded-[var(--ui-radius-card)] p-4 text-left transition-all hover:shadow-sm hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer flex flex-col justify-between ${
            filterStatus === 'Dinas Luar' || filterStatus === 'Cuti'
              ? 'border-purple-500 ring-2 ring-purple-500/20 shadow-xs'
              : 'border-slate-200/80 shadow-2xs hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Dinas Luar &amp; Cuti
            </span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-purple-50 text-purple-600 border border-purple-200/60 flex items-center justify-center shrink-0">
              <Briefcase size={16} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
              {counts.DinasLuar + counts.Cuti}
            </div>
            <p className="text-[11px] font-medium text-slate-500 mt-1">
              {counts.DinasLuar} Dinas • {counts.Cuti} Cuti
            </p>
          </div>
        </button>
      </div>

      {/* Main Card Container */}
      <div className="ui-card bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] shadow-xs overflow-hidden flex flex-col">
        
        {/* Quick Filter Status Pills Row */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'Semua Record', count: counts.all, activeBg: 'bg-slate-800 text-white border-slate-800' },
              { id: 'pending', label: 'Menunggu ACC', count: counts.pending, activeBg: 'bg-amber-500 text-white border-amber-500' },
              { id: 'Izin', label: 'Izin', count: counts.Izin, activeBg: 'bg-indigo-600 text-white border-indigo-600' },
              { id: 'Sakit', label: 'Sakit', count: counts.Sakit, activeBg: 'bg-rose-600 text-white border-rose-600' },
              { id: 'Dinas Luar', label: 'Dinas Luar', count: counts.DinasLuar, activeBg: 'bg-amber-600 text-white border-amber-600' },
              { id: 'Cuti', label: 'Cuti', count: counts.Cuti, activeBg: 'bg-purple-600 text-white border-purple-600' },
              ...customCategories.map((cat) => ({
                id: cat,
                label: cat,
                count: items.filter(i => i.status === cat && i.approval_status !== 'rejected').length,
                activeBg: 'bg-emerald-600 text-white border-emerald-600',
              })),
              { id: 'rejected', label: 'Ditolak', count: counts.rejected, activeBg: 'bg-slate-600 text-white border-slate-600' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`px-3 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-extrabold transition-all cursor-pointer border flex items-center gap-2 active:scale-95 ${
                  filterStatus === tab.id
                    ? `${tab.activeBg} font-black shadow-xs`
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100/80'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                  filterStatus === tab.id ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchData}
              title="Refresh Data"
              className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 flex items-center justify-center cursor-pointer transition-colors shadow-xs"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-emerald-600' : ''} />
            </button>
          </div>
        </div>

        {/* Toolbar Row */}
        <div className="p-3.5 sm:p-4 bg-white border-b border-slate-100 flex flex-col md:flex-row gap-3 justify-between items-start md:items-center">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto flex-1">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
              <input
                type="text"
                placeholder="Cari nama pegawai, NIP, atau keterangan..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-small)] text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600 focus:bg-white transition-all"
              />
            </div>

            {/* Filter Person Type */}
            <div className="w-full sm:w-[150px]">
              <CustomSelect
                options={[
                  { value: 'all', label: 'Guru & Karyawan' },
                  { value: 'guru', label: 'Hanya Guru' },
                  { value: 'karyawan', label: 'Hanya Karyawan' }
                ]}
                value={activePersonType}
                onChange={val => setActivePersonType(val)}
              />
            </div>

            {/* Filter Specific Date */}
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <input 
                type="date"
                value={filterTanggal}
                onChange={e => setFilterTanggal(e.target.value)}
                title="Filter tanggal spesifik"
                className="w-full sm:w-[145px] py-1.5 px-3 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-small)] text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600 focus:bg-white transition-all"
              />
              {filterTanggal && (
                <button
                  type="button"
                  onClick={() => setFilterTanggal('')}
                  title="Hapus filter tanggal"
                  className="px-2 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-[var(--ui-radius-small)] border border-rose-200 font-bold cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Month & Year Selectors */}
            <div className="w-full sm:w-[130px]">
              <CustomSelect
                options={monthOptions}
                value={filterMonth}
                onChange={val => setFilterMonth(val === 'all' ? 'all' : parseInt(val))}
              />
            </div>
            <div className="w-full sm:w-[100px]">
              <CustomSelect
                options={yearOptions}
                value={filterYear}
                onChange={val => setFilterYear(val === 'all' ? 'all' : parseInt(val))}
              />
            </div>
          </div>

          {/* Action CTA Buttons */}
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0 justify-end">
            {canBulkManage && filteredItems.length > 0 && (
              <button
                type="button"
                onClick={allFilteredSelected ? () => setSelectedIds([]) : selectAllFiltered}
                className="px-3 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs rounded-[var(--ui-radius-small)] shadow-xs flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <span>{allFilteredSelected ? 'Batal Pilih Semua' : `Pilih Semua (${filteredItems.length})`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={exportExcel}
              className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs rounded-[var(--ui-radius-small)] shadow-xs flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              
              <span>Export Excel</span>
            </button>

            {canInputActiveType && (
              <button
                type="button"
                onClick={openInputModal}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-[var(--ui-radius-small)] shadow-xs flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer border-none"
              >
                
                <span>Input Surat Izin/Sakit</span>
              </button>
            )}
          </div>
        </div>

        {/* Bulk Action Bar */}
        {canBulkManage && selectedIds.length > 0 && (
          <div className="px-4 py-2.5 bg-rose-50/80 border-b border-rose-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-rose-800">{selectedGroupCount} data ({selectedIds.length} hari) dipilih</span>
              {!allFilteredSelected && groupedFilteredItems.length > selectedGroupCount && (
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="text-[11px] font-extrabold text-indigo-700 hover:underline cursor-pointer"
                >
                  Pilih semua {groupedFilteredItems.length} data
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-3 py-1.5 rounded-[var(--ui-radius-small)] border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={actionLoading}
                className="px-3.5 py-1.5 rounded-[var(--ui-radius-small)] bg-rose-600 hover:bg-rose-700 text-white font-extrabold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Hapus Terpilih ({selectedIds.length})</span>
              </button>
            </div>
          </div>
        )}

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                {canBulkManage && (
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectPage}
                      aria-label="Pilih semua data di halaman ini"
                      className="rounded border-slate-300 accent-emerald-600 cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-3 px-4 w-12 text-center">No</th>
                <th className="py-3 px-4 w-28">Tanggal</th>
                <th className="py-3 px-4">Nama & NIP</th>
                <th className="py-3 px-4 w-28 text-center">Kategori</th>
                <th className="py-3 px-4 w-28 text-center">Status</th>
                <th className="py-3 px-4 min-w-[200px]">Alasan / Bukti Surat</th>
                <th className="py-3 px-4 w-36 text-center">Persetujuan</th>
                <th className="py-3 px-4 w-28 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs font-medium text-slate-700 divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={canBulkManage ? 9 : 8} className="p-3"><DataStateNotice state="loading" title="Memuat surat izin/sakit" /></td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={canBulkManage ? 9 : 8} className="p-3"><DataStateNotice state="error" title="Surat izin/sakit gagal dimuat" description={loadError} onRetry={fetchData} /></td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={canBulkManage ? 9 : 8} className="p-3">
                    <DataStateNotice
                      state="empty"
                      title={items.length > 0 ? 'Tidak ada data pada filter status ini' : 'Belum ada surat izin/sakit'}
                      description={
                        items.length > 0
                          ? `Terdapat ${items.length} data lain pada periode ini. Klik tombol di bawah untuk menampilkan semua.`
                          : (canInputActiveType ? 'Coba ubah periode atau filter, atau catat permohonan baru.' : 'Coba ubah periode atau filter.')
                      }
                      onAction={items.length > 0 ? () => { setFilterStatus('all'); setFilterTanggal(''); } : (canInputActiveType ? openInputModal : undefined)}
                      actionLabel={items.length > 0 ? `Tampilkan Semua (${items.length})` : 'Input surat izin/sakit'}
                    />
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item, idx) => {
                  const isPending = item.approval_status === 'pending';
                  const isApproved = item.approval_status === 'approved';
                  const isRejected = item.approval_status === 'rejected';
                  const hasFile = Boolean(item.gdrive_url);
                  const isKaryawan = item.person_type === 'karyawan';
                  const approverLabel = isKaryawan ? 'Tata Usaha' : 'Kurikulum';
                  const canApprove = canApproveItem(item);
                  const isOwn = String(item.teacher_code) === String(currentUser?.code || currentUser?.id);
                  const isSelected = isGroupSelected(item);

                  return (
                    <tr key={item.groupKey || item.record_id || idx} className={`transition-colors ${isSelected ? 'bg-rose-50/40' : 'hover:bg-slate-50/80'}`}>
                      {canBulkManage && (
                        <td className="py-3.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectGroup(item)}
                            aria-label={`Pilih ${item.name || item.teacher_code}`}
                            className="rounded border-slate-300 accent-emerald-600 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3.5 px-4 text-center font-bold text-slate-400">
                        {(currentPage - 1) * itemsPerPage + idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-800 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span>{formatPermitDateRange(item.startDate || item.tanggal, item.endDate || item.tanggal)}</span>
                          {item.isRange && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-700 text-[10px] font-extrabold">
                              {item.dayCount} Hari
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-extrabold text-slate-900">{item.name || item.teacher_code}</p>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">NIP/Kode: {item.nip || item.teacher_code} {item.division ? `• ${item.division}` : ''}</p>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[9.5px] font-extrabold uppercase border ${
                          isKaryawan
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}>
                          {isKaryawan ? 'Karyawan' : 'Guru'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <AttendanceStatusBadge status={item.status} label={attendanceStatusKey(item.status) === 'unknown' ? item.status : undefined} />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="text-slate-700 font-medium leading-relaxed">
                            {(() => {
                              const isCorrection = /koreksi|override|super\s*admin/i.test(item.note || '') || item.mode === 'override';
                              const displayNote = (!isSuperAdmin && isCorrection) ? '' : (item.note || '');
                              return displayNote || <span className="text-slate-400 italic">Tanpa catatan</span>;
                            })()}
                          </span>
                          {isAdminOnly && item.admin_note && (
                            <div className="mt-1 inline-flex items-start gap-1.5 rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-2 py-1 text-[10.5px] text-indigo-800">
                              <ShieldCheck size={12} className="text-indigo-600 shrink-0 mt-0.5" />
                              <span className="font-semibold leading-snug">
                                <span className="font-black uppercase tracking-wider text-[9.5px] mr-1">Catatan Admin:</span>
                                {item.admin_note}
                              </span>
                            </div>
                          )}
                          {hasFile && (
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className="text-[10.5px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100/80 px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-indigo-200 flex items-center gap-1 cursor-pointer transition-colors shadow-2xs mt-0.5"
                            >
                              
                              <span>Lihat Surat</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {isPending ? (
                          <div className="flex flex-col items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black uppercase tracking-wider shadow-2xs">
                              <Clock size={11} />
                              <span>Menunggu</span>
                            </span>

                            {canApprove ? (
                              <div className="flex items-center gap-1 mt-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleApprove(item)}
                                  disabled={actionLoading}
                                  title={`Setujui Surat Izin (Sebagai ${approverLabel})`}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-[var(--ui-radius-small)] font-bold text-[10px] flex items-center gap-1 shadow-xs cursor-pointer border-none active:scale-95 transition-all"
                                >
                                  
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReject(item)}
                                  disabled={actionLoading}
                                  title={`Tolak Surat Izin (Sebagai ${approverLabel})`}
                                  className="px-2 py-1 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-[var(--ui-radius-small)] font-bold text-[10px] flex items-center gap-1 shadow-xs cursor-pointer active:scale-95 transition-all"
                                >
                                  <X size={11} strokeWidth={3} />
                                  <span>Tolak</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                Butuh ACC {approverLabel}
                              </span>
                            )}
                          </div>
                        ) : isApproved ? (
                          <div className="flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase tracking-wider shadow-2xs">
                              <Check size={11} strokeWidth={3} />
                              <span>Disetujui</span>
                            </span>
                            {item.approved_by_name && (
                              <span className="text-[8.5px] text-slate-500 font-semibold mt-0.5 max-w-[140px] truncate" title={item.approved_by_name}>
                                oleh {item.approved_by_name}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-black uppercase tracking-wider shadow-2xs">
                              <X size={11} strokeWidth={3} />
                              <span>Ditolak</span>
                            </span>
                            {item.approved_by_name && (
                              <span className="text-[8.5px] text-rose-600 font-semibold mt-0.5 max-w-[140px] truncate" title={item.approved_by_name}>
                                oleh {item.approved_by_name}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {(canApprove || (isPending && isOwn)) && (
                            <button
                              type="button"
                              onClick={() => handleEditOpen(item)}
                              title="Edit Data"
                              className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200/60 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                            >
                              <Edit2 size={13} />
                            </button>
                          )}

                          {(canApprove || (isPending && isOwn)) && (
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              disabled={actionLoading}
                              title="Hapus Data"
                              className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200/60 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Responsive Cards View */}
        <div className="md:hidden p-3 space-y-3">
          {loading ? (
            <DataStateNotice state="loading" title="Memuat surat izin/sakit" />
          ) : loadError ? (
            <DataStateNotice state="error" title="Surat izin/sakit gagal dimuat" description={loadError} onRetry={fetchData} />
          ) : filteredItems.length === 0 ? (
            <DataStateNotice
              state="empty"
              title={items.length > 0 ? 'Tidak ada data pada filter status ini' : 'Belum ada surat izin/sakit'}
              description={
                items.length > 0
                  ? `Terdapat ${items.length} data lain pada periode ini. Klik tombol di bawah untuk menampilkan semua.`
                  : (canInputActiveType ? 'Coba ubah periode atau filter, atau catat permohonan baru.' : 'Coba ubah periode atau filter.')
              }
              onAction={items.length > 0 ? () => { setFilterStatus('all'); setFilterTanggal(''); } : (canInputActiveType ? openInputModal : undefined)}
              actionLabel={items.length > 0 ? `Tampilkan Semua (${items.length})` : 'Input surat izin/sakit'}
            />
          ) : (
            paginatedItems.map((item, idx) => {
              const isPending = item.approval_status === 'pending';
              const isApproved = item.approval_status === 'approved';
              const hasFile = Boolean(item.gdrive_url);
              const isKaryawan = item.person_type === 'karyawan';
              const approverLabel = isKaryawan ? 'Tata Usaha' : 'Kurikulum';
              const canApprove = canApproveItem(item);
              const isOwn = String(item.teacher_code) === String(currentUser?.code || currentUser?.id);
              const isSelected = isGroupSelected(item);

              return (
                <div key={item.groupKey || item.record_id || idx} className={`p-3.5 bg-white border rounded-[var(--ui-radius-card)] shadow-xs flex flex-col gap-2.5 ${isSelected ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200/80'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {canBulkManage && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectGroup(item)}
                          aria-label={`Pilih ${item.name || item.teacher_code}`}
                          className="rounded border-slate-300 accent-emerald-600 cursor-pointer"
                        />
                      )}
                      <span className="text-xs font-black text-slate-800">
                        {formatPermitDateRange(item.startDate || item.tanggal, item.endDate || item.tanggal)}
                      </span>
                      {item.isRange && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-700 text-[10px] font-extrabold">
                          {item.dayCount} Hari
                        </span>
                      )}
                    </div>
                    <AttendanceStatusBadge status={item.status} label={attendanceStatusKey(item.status) === 'unknown' ? item.status : undefined} compact />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <p className="font-extrabold text-slate-900 text-xs">{item.name || item.teacher_code}</p>
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                        isKaryawan ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {isKaryawan ? 'Karyawan' : 'Guru'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">NIP/Kode: {item.nip || item.teacher_code}</p>
                  </div>

                  {(() => {
                    const isCorrection = /koreksi|override|super\s*admin/i.test(item.note || '') || item.mode === 'override';
                    const displayNote = (!isSuperAdmin && isCorrection) ? '' : (item.note || '');
                    return displayNote ? (
                      <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-[var(--ui-radius-small)] font-medium leading-relaxed">
                        {displayNote}
                      </p>
                    ) : null;
                  })()}

                  {isAdminOnly && item.admin_note && (
                    <div className="flex items-start gap-1.5 rounded-[var(--ui-radius-small)] border border-indigo-200/80 bg-indigo-50/70 p-2 text-[11px] text-indigo-900">
                      <ShieldCheck size={13} className="text-indigo-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">
                        <span className="font-black uppercase tracking-wider text-[9.5px] mr-1">Catatan Admin:</span>
                        {item.admin_note}
                      </span>
                    </div>
                  )}

                  {/* Status & Actions Footer */}
                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                    <div>
                      {isPending ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-700 uppercase">
                          <Clock size={12} />
                          <span>Menunggu ACC {approverLabel}</span>
                        </span>
                      ) : isApproved ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 uppercase">
                          <Check size={12} strokeWidth={3} />
                          <span>Disetujui ({approverLabel})</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-700 uppercase">
                          <X size={12} strokeWidth={3} />
                          <span>Ditolak ({approverLabel})</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {hasFile && (
                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="px-2.5 py-1 text-xs font-bold text-indigo-600 bg-indigo-50 rounded-[var(--ui-radius-small)] flex items-center gap-1 border border-indigo-200"
                        >
                          <Eye size={12} />
                          <span>Bukti</span>
                        </button>
                      )}

                      {isPending && canApprove && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApprove(item)}
                            className="px-3 py-1 bg-emerald-600 text-white rounded-[var(--ui-radius-small)] font-black text-xs shadow-xs"
                          >
                            ACC
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(item)}
                            className="px-2 py-1 bg-rose-50 text-rose-600 border border-rose-200 rounded-[var(--ui-radius-small)] font-black text-xs"
                          >
                            Tolak
                          </button>
                        </>
                      )}

                      {(canApprove || (isPending && isOwn)) && (
                        <button
                          type="button"
                          onClick={() => handleEditOpen(item)}
                          className="p-1 text-slate-400 hover:text-emerald-600"
                        >
                          <Edit2 size={14} />
                        </button>
                      )}

                      {(canApprove || (isPending && isOwn)) && (
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Controls (Max 20 data per page) */}
        <TablePagination 
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={groupedFilteredItems.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(val) => { setItemsPerPage(val); setCurrentPage(1); }}
          isLoading={loading}
        />

      </div>

      {/* ── MODAL INPUT SURAT IZIN / SAKIT GURU & KARYAWAN ── */}
      {showInputModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[var(--ui-radius-card)] shadow-2xl max-w-3xl w-full overflow-hidden border border-slate-200/80 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shadow-xs shrink-0">
                  <FileText size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-800 tracking-tight">
                      Input Surat Izin / Sakit Pegawai
                    </h3>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                      {formPersonType === 'karyawan' ? 'Tata Usaha' : 'Kurikulum'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                    Verifikasi persetujuan: Guru oleh Kurikulum, Karyawan oleh Tata Usaha
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInputModal(false)}
                className="w-8 h-8 rounded-[var(--ui-radius-small)] hover:bg-slate-100 text-slate-400 hover:text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmitInput} className="flex flex-col flex-1 overflow-hidden">
              {formError && (
                <div className="mx-5 sm:mx-6 mt-4 p-3 bg-rose-50 border border-rose-200/80 rounded-[var(--ui-radius-small)] text-rose-700 flex items-center gap-2.5 font-bold text-xs">
                  <AlertTriangle size={15} className="shrink-0 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Scrollable Form Body (2-Column Grid) */}
              <div className="p-5 sm:p-6 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 text-xs">
                
                {/* ══ KOLOM KIRI: Identitas & Status ══ */}
                <div className="space-y-4">
                  
                  {/* 1. Kategori Pegawai */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                      1. Kategori Pegawai
                    </label>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100/90 rounded-[var(--ui-radius-control)] border border-slate-200/80">
                      <button
                        type="button"
                        disabled={!canInputForGuru}
                        title={!canInputForGuru ? "Wewenang khusus Tim Kurikulum & Admin" : ""}
                        onClick={() => {
                          if (!canInputForGuru) return;
                          setFormPersonType('guru');
                          setSelectedPersonCode('');
                          setPersonSearchQuery('');
                          setIsSelectingPerson(true);
                        }}
                        className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-black transition-all flex items-center justify-center gap-2 ${
                          !canInputForGuru
                            ? 'opacity-40 cursor-not-allowed bg-transparent text-slate-400'
                            : formPersonType === 'guru'
                              ? 'bg-white text-emerald-700 shadow-xs border border-emerald-200/70 cursor-pointer'
                              : 'text-slate-600 hover:text-slate-900 border border-transparent cursor-pointer'
                        }`}
                      >
                        
                        <span>Guru Pendidik</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canInputForKaryawan}
                        title={!canInputForKaryawan ? "Wewenang khusus Bagian Tata Usaha (TU) & Admin" : ""}
                        onClick={() => {
                          if (!canInputForKaryawan) return;
                          setFormPersonType('karyawan');
                          setSelectedPersonCode('');
                          setPersonSearchQuery('');
                          setIsSelectingPerson(true);
                        }}
                        className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-black transition-all flex items-center justify-center gap-2 ${
                          !canInputForKaryawan
                            ? 'opacity-40 cursor-not-allowed bg-transparent text-slate-400'
                            : formPersonType === 'karyawan'
                              ? 'bg-white text-teal-700 shadow-xs border border-teal-200/70 cursor-pointer'
                              : 'text-slate-600 hover:text-slate-900 border border-transparent cursor-pointer'
                        }`}
                      >
                        
                        <span>Staf / Karyawan</span>
                      </button>
                    </div>
                  </div>

                  {/* 2. Pilih Pegawai */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider">
                        2. Pilih {formPersonType === 'karyawan' ? 'Staf Karyawan' : 'Guru Pendidik'}
                      </label>
                      {selectedPersonObj && !isSelectingPerson && (
                        <button
                          type="button"
                          onClick={() => setIsSelectingPerson(true)}
                          className="text-[11px] font-extrabold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                        >
                          
                          <span>Ganti Pegawai</span>
                        </button>
                      )}
                      {selectedPersonObj && isSelectingPerson && (
                        <button
                          type="button"
                          onClick={() => setIsSelectingPerson(false)}
                          className="text-[10.5px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          Batal Ganti
                        </button>
                      )}
                    </div>

                    {/* Jika pegawai sudah dipilih dan tidak sedang mengganti */}
                    {selectedPersonObj && !isSelectingPerson ? (
                      <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-[var(--ui-radius-card)] flex items-center justify-between gap-3 shadow-xs">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                            {(selectedPersonObj.name || selectedPersonObj.nama || 'P').charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-black text-slate-900 truncate">
                              {selectedPersonObj.name || selectedPersonObj.nama}
                            </h4>
                            <p className="text-[10.5px] font-bold text-slate-500 mt-0.5">
                              Kode: <span className="font-mono text-emerald-800">{selectedPersonObj.code || selectedPersonObj.id}</span>
                              {selectedPersonObj.division ? ` • ${selectedPersonObj.division}` : (selectedPersonObj.mapel ? ` • ${selectedPersonObj.mapel}` : (formPersonType === 'karyawan' ? ' • Tenaga Kependidikan' : ' • Guru Pendidik'))}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                          <Check size={14} strokeWidth={3} />
                        </span>
                      </div>
                    ) : (
                      /* Pencarian & List Pegawai */
                      <div className="space-y-2">
                        <div className="relative">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            placeholder={`Ketik nama atau kode ${formPersonType}...`}
                            value={personSearchQuery}
                            onChange={e => setPersonSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-7 py-2 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs font-semibold focus:outline-none focus:bg-white focus:border-emerald-600 transition-all"
                            autoFocus
                          />
                          {personSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setPersonSearchQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>

                        <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-[var(--ui-radius-small)] divide-y divide-slate-100 bg-white shadow-xs">
                          {availablePeople.length === 0 ? (
                            <div className="p-4 text-center text-slate-400 text-xs font-semibold">
                              Tidak ada data {formPersonType} ditemukan
                            </div>
                          ) : (
                            availablePeople.map(p => {
                              const code = String(p.code || p.id);
                              const isSelected = selectedPersonCode === code;
                              const hasDistinctNip = p.nip && p.nip !== '198501152010011000' && String(p.nip).length > 5;
                              return (
                                <div
                                  key={code}
                                  onClick={() => {
                                    setSelectedPersonCode(code);
                                    setIsSelectingPerson(false);
                                    setFormError('');
                                  }}
                                  className={`p-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                                    isSelected ? 'bg-emerald-50/80 text-emerald-900 font-black' : 'hover:bg-slate-50/80 text-slate-700'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-black text-xs text-slate-700 shrink-0">
                                      {(p.name || p.nama || 'P').charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-extrabold text-xs truncate">{p.name || p.nama}</p>
                                      <p className="text-[10px] text-slate-400 font-medium">
                                        Kode: <span className="font-mono text-slate-700 font-bold">{code}</span>
                                        {hasDistinctNip ? ` • NIP: ${p.nip}` : ''}
                                        {p.division ? ` • ${p.division}` : (p.mapel ? ` • ${p.mapel}` : '')}
                                      </p>
                                    </div>
                                  </div>
                                  {isSelected && <Check size={14} strokeWidth={3} className="text-emerald-600 shrink-0" />}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Status Izin / Ketidakhadiran */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                      3. Status Izin / Ketidakhadiran
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {allStatusOptions.map(st => {
                        const isChosen = formStatus === st.id;
                        return (
                          <div key={st.id} className="inline-flex items-center">
                            <button
                              type="button"
                              onClick={() => setFormStatus(st.id)}
                              className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                                isChosen
                                  ? st.activeClass
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                              }`}
                            >
                              <span>{st.label}</span>
                              {st.isCustom && isAdminOnly && (
                                <span
                                  role="button"
                                  tabIndex={0}
                                  title={`Hapus kategori ${st.label}`}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    handleDeleteCustomCategory(st.label);
                                  }}
                                  onKeyDown={(ev) => {
                                    if (ev.key === 'Enter' || ev.key === ' ') {
                                      ev.preventDefault();
                                      ev.stopPropagation();
                                      handleDeleteCustomCategory(st.label);
                                    }
                                  }}
                                  className={`ml-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full transition-colors ${
                                    isChosen ? 'hover:bg-white/25 text-white' : 'hover:bg-rose-100 text-slate-400 hover:text-rose-600'
                                  }`}
                                >
                                  <X size={10} />
                                </span>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {isAdminOnly && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newCategoryInput}
                          onChange={(e) => setNewCategoryInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustomCategory('input');
                            }
                          }}
                          maxLength={36}
                          placeholder="Tambah kategori baru (Khusus Admin), mis: Dispensasi / Diklat..."
                          className="flex-1 h-8 px-2.5 bg-slate-50 rounded-[var(--ui-radius-small)] text-[11px] font-semibold text-slate-800 focus:outline-none transition-all"
                        />
                        <button
                          type="button"
                          disabled={categorySaving || !newCategoryInput.trim()}
                          onClick={() => handleAddCustomCategory('input')}
                          className="h-8 px-3 rounded-[var(--ui-radius-small)] bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-45 shrink-0 transition-all"
                        >
                          {categorySaving ? '...' : '+ Tambah'}
                        </button>
                      </div>
                    )}
                  </div>

                </div>

                {/* ══ KOLOM KANAN: Tanggal, Keterangan & Lampiran ══ */}
                <div className="space-y-4">
                  
                  {/* 4. Tanggal Absensi */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider">
                        4. Tanggal Absensi
                      </label>
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-[var(--ui-radius-small)] border border-slate-200/80">
                        <button
                          type="button"
                          onClick={() => setFormDateMode('single')}
                          className={`text-[10px] font-black px-2 py-0.5 rounded-[var(--ui-radius-small)] transition-all cursor-pointer ${
                            formDateMode === 'single'
                              ? 'bg-white text-slate-800 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          1 Hari
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormDateMode('range');
                            if (!formEndDate || formEndDate < formStartDate) {
                              setFormEndDate(formStartDate);
                            }
                          }}
                          className={`text-[10px] font-black px-2 py-0.5 rounded-[var(--ui-radius-small)] transition-all cursor-pointer ${
                            formDateMode === 'range'
                              ? 'bg-white text-slate-800 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Rentang Tanggal
                        </button>
                      </div>
                    </div>

                    <div className={`grid gap-2.5 ${formDateMode === 'range' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      <div>
                        {formDateMode === 'range' && (
                          <span className="text-[10px] font-bold text-slate-400 block mb-1">Mulai Dari</span>
                        )}
                        <input
                          type="date"
                          value={formStartDate}
                          onChange={e => {
                            const nextStart = e.target.value;
                            setFormStartDate(nextStart);
                            if (formDateMode === 'single' || !formEndDate || formEndDate < nextStart) {
                              setFormEndDate(nextStart);
                            }
                          }}
                          required
                          className="w-full h-9 bg-slate-50 border border-slate-200 px-3 rounded-[var(--ui-radius-small)] text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-600 transition-all"
                        />
                      </div>
                      {formDateMode === 'range' && (
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 block mb-1">Sampai Dengan</span>
                          <input
                            type="date"
                            value={formEndDate}
                            onChange={e => setFormEndDate(e.target.value)}
                            min={formStartDate}
                            required
                            className="w-full h-9 bg-slate-50 border border-slate-200 px-3 rounded-[var(--ui-radius-small)] text-xs font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-600 transition-all"
                          />
                        </div>
                      )}
                    </div>
                    {formDateMode === 'range' && formStartDate && formEndDate && formEndDate >= formStartDate && (
                      <p className="text-[10.5px] font-bold text-emerald-700">
                        Total rentang terpilih: {Math.floor((new Date(`${formEndDate}T00:00:00Z`) - new Date(`${formStartDate}T00:00:00Z`)) / 86400000) + 1} hari ({formStartDate} s/d {formEndDate})
                      </p>
                    )}
                  </div>

                  {/* 5. Keterangan / Alasan */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                      5. Keterangan / Alasan
                    </label>
                    <textarea
                      value={formNote}
                      onChange={e => setFormNote(e.target.value)}
                      rows={2}
                      placeholder="Contoh: Mengikuti kegiatan MGMP / Sakit flu surat dokter terlampir / Dinas luar koordinasi"
                      className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-[var(--ui-radius-small)] text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-600 transition-all resize-none"
                    />
                  </div>

                  {/* Catatan Khusus Admin (hanya tampil untuk role Admin) */}
                  {isAdminOnly && (
                    <div className="space-y-1.5 rounded-[var(--ui-radius-small)] border border-indigo-200/80 bg-indigo-50/50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-black text-indigo-800 uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck size={13} className="text-indigo-600" />
                          <span>Catatan Khusus Admin (Internal)</span>
                        </label>
                        <span className="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-indigo-100 text-indigo-700 border border-indigo-200">
                          Khusus Admin
                        </span>
                      </div>
                      <textarea
                        value={formAdminNote}
                        onChange={e => setFormAdminNote(e.target.value)}
                        rows={2}
                        placeholder="Catatan internal hanya terlihat oleh role Admin (opsional)..."
                        className="w-full bg-white border border-indigo-200 p-2.5 rounded-[var(--ui-radius-small)] text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500 transition-all resize-none"
                      />
                    </div>
                  )}

                  {/* 6. Upload Bukti Surat / Foto */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-slate-600 uppercase tracking-wider block">
                      6. Upload Surat / Bukti (Foto/PDF)
                    </label>
                    
                    {formFileData ? (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {formFileData.startsWith('data:image') ? (
                            <img src={formFileData} alt="Bukti" className="w-10 h-10 object-cover rounded shadow-xs border border-slate-200 shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
                              <FileText size={18} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-800 truncate">
                              {formFileName || 'File Lampiran'}
                            </p>
                            <p className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                              <Check size={11} className="text-emerald-600 shrink-0" />
                              <span>Siap diunggah</span>
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setFormFileData(''); setFormFileName(''); }}
                          className="px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-[var(--ui-radius-small)] font-bold cursor-pointer transition-colors"
                        >
                          Hapus
                        </button>
                      </div>
                    ) : (
                      <label className="border-2 border-dashed border-slate-200 hover:border-emerald-500 rounded-[var(--ui-radius-small)] p-3.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer bg-slate-50/80 hover:bg-emerald-50/30 transition-all group">
                        <UploadCloud size={22} className="text-slate-400 group-hover:text-emerald-600 transition-colors" />
                        <span className="text-xs font-black text-slate-700 group-hover:text-emerald-800 transition-colors">
                          Pilih file dokumen atau foto surat
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          PNG, JPG, PDF (Otomatis dikompres &lt; 80 KB)
                        </span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                </div>

              </div>

              {/* ══ FOOTER MODAL ══ */}
              <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/90 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full border ${
                    canApproveItem({ person_type: formPersonType })
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                      : 'bg-amber-50 text-amber-800 border-amber-200/80'
                  }`}>
                    {canApproveItem({ person_type: formPersonType }) ? (
                      <>
                        <Check size={13} strokeWidth={3} className="text-emerald-600" />
                        <span>Disetujui Otomatis (Anda Berwenang)</span>
                      </>
                    ) : (
                      <>
                        <Clock size={13} className="text-amber-600" />
                        <span>Alur Persetujuan: {getApproverRoleName(formPersonType)}</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => setShowInputModal(false)}
                    className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-[var(--ui-radius-small)] border border-slate-200 shadow-xs cursor-pointer transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-[var(--ui-radius-small)] shadow-xs cursor-pointer border-none flex items-center gap-1.5 active:scale-95 transition-all"
                  >
                    {actionLoading && <RefreshCw size={13} className="animate-spin" />}
                    <span>{actionLoading ? 'Menyimpan...' : 'Simpan Surat Izin'}</span>
                  </button>
                </div>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ── MODAL EDIT SURAT IZIN ── */}
      {editItem && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[var(--ui-radius-card)] shadow-lg max-w-md w-full max-h-[90dvh] overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-black text-slate-800">Edit Data Surat Izin / Sakit</h3>
                <p className="text-[10px] text-slate-400 font-medium">
                  {editItem.name} • {formatPermitDateRange(editItem.startDate || editItem.tanggal, editItem.endDate || editItem.tanggal)}
                  {editItem.isRange ? ` (${editItem.dayCount} Hari)` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="w-7 h-7 rounded hover:bg-slate-200 text-slate-400 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-3.5 text-xs overflow-y-auto flex-1 min-h-0">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">Status</label>
                <div className="flex flex-wrap gap-1.5">
                  {allStatusOptions.map(st => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setEditStatus(st.id)}
                      className={`py-2 px-3 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer text-center flex items-center gap-1.5 ${
                        editStatus === st.id
                          ? st.activeClass
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                      }`}
                    >
                      <span>{st.label}</span>
                      {st.isCustom && isAdminOnly && (
                        <span
                          role="button"
                          tabIndex={0}
                          title={`Hapus kategori ${st.label}`}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            handleDeleteCustomCategory(st.label);
                          }}
                          className="ml-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full hover:bg-white/25"
                        >
                          <X size={10} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                {isAdminOnly && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomCategory('edit');
                        }
                      }}
                      maxLength={36}
                      placeholder="Tambah kategori baru (Khusus Admin)..."
                      className="flex-1 h-8 px-2.5 bg-slate-50 rounded-[var(--ui-radius-small)] text-[11px] font-semibold text-slate-800 focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      disabled={categorySaving || !newCategoryInput.trim()}
                      onClick={() => handleAddCustomCategory('edit')}
                      className="h-8 px-3 rounded-[var(--ui-radius-small)] bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-45 shrink-0 transition-all"
                    >
                      {categorySaving ? '...' : '+ Tambah'}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Keterangan / Alasan</label>
                <textarea
                  value={editNote}
                  onChange={e => setEditNote(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-[var(--ui-radius-small)] text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-emerald-600 resize-none transition-all"
                />
              </div>

              {isAdminOnly && (
                <div className="rounded-[var(--ui-radius-small)] border border-indigo-200/80 bg-indigo-50/50 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-black text-indigo-800 uppercase tracking-wider flex items-center gap-1">
                      <ShieldCheck size={12} className="text-indigo-600" />
                      <span>Catatan Khusus Admin</span>
                    </label>
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-indigo-100 text-indigo-700 border border-indigo-200">
                      Khusus Admin
                    </span>
                  </div>
                  <textarea
                    value={editAdminNote}
                    onChange={e => setEditAdminNote(e.target.value)}
                    rows={2}
                    placeholder="Catatan internal khusus role Admin..."
                    className="w-full bg-white border border-indigo-200 p-2 rounded-[var(--ui-radius-small)] text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-500 resize-none transition-all"
                  />
                </div>
              )}

              <div>
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1">Perbarui Lampiran Surat</label>
                <label className="border-2 border-dashed border-slate-200 hover:border-emerald-500 rounded-[var(--ui-radius-small)] p-3 flex items-center justify-center gap-2 cursor-pointer bg-slate-50/80 hover:bg-slate-100 transition-all">
                  <UploadCloud size={18} className="text-slate-400" />
                  <span className="text-xs font-bold text-slate-600">
                    {editFileName ? editFileName : editFileData ? 'Ganti file lampiran' : 'Upload file baru'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setEditFileName(file.name);
                      if (file.type.startsWith('image/')) {
                        compressImageFromFile(file, { maxWidth: 700, maxHeight: 700, quality: 0.7 })
                          .then(({ dataUrl }) => setEditFileData(dataUrl))
                          .catch(err => console.error('Gagal kompresi gambar:', err));
                      } else {
                        const reader = new FileReader();
                        reader.onload = () => setEditFileData(reader.result);
                        reader.readAsDataURL(file);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditItem(null)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-[var(--ui-radius-small)] border border-slate-200 shadow-xs cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-[var(--ui-radius-small)] shadow-xs cursor-pointer border-none flex items-center gap-1.5 active:scale-95 transition-all"
                >
                  {actionLoading && <RefreshCw size={13} className="animate-spin" />}
                  <span>{actionLoading ? 'Menyimpan...' : 'Perbarui'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL PREVIEW SURAT BUKTI ── */}
      {previewItem && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[var(--ui-radius-card)] shadow-lg max-w-xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h4 className="font-extrabold text-slate-800 text-sm">Bukti Surat {previewItem.status}</h4>
                <p className="text-[10px] text-slate-400 font-medium">{previewItem.name} ({previewItem.tanggal})</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="w-7 h-7 rounded-[var(--ui-radius-small)] hover:bg-slate-200 text-slate-400 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-slate-100/50 min-h-[300px]">
              {previewItem.gdrive_url?.startsWith('data:image') ? (
                <img
                  src={previewItem.gdrive_url}
                  alt="Bukti Surat"
                  className="max-w-full max-h-[70vh] rounded-[var(--ui-radius-small)] shadow-xs object-contain"
                />
              ) : previewItem.gdrive_url?.startsWith('data:application/pdf') ? (
                <iframe
                  src={previewItem.gdrive_url}
                  title="PDF Preview"
                  className="w-full h-[60vh] rounded-[var(--ui-radius-small)] border border-slate-200"
                />
              ) : previewItem.gdrive_url ? (
                <a
                  href={previewItem.gdrive_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-emerald-600 text-white rounded-[var(--ui-radius-small)] font-bold text-xs flex items-center gap-2 shadow-xs"
                >
                  <Download size={14} />
                  <span>Buka Dokumen di Tab Baru</span>
                </a>
              ) : (
                <div className="text-slate-400 text-xs font-bold">Tidak ada file lampiran</div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
