import React, { useState, useMemo, useEffect } from 'react';
import { 
  BookOpen, CheckCircle2, XCircle, Clock, Search, 
  ChevronUp, ChevronDown, Building2, Calendar, MessageSquare, AlertCircle,
  PieChart, FileText, Settings
} from '../../../components/ui/publicIconComponents.js';
import { saveAs } from 'file-saver';
import { PageHeader, Avatar } from '../../../components/monitoring/ui/index.js';
import { Button, Modal } from '../../../components/ui.jsx';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import { usePagination } from '../../../components/ui/PaginationControls.jsx';

const getToken = () => {
  try {
    const raw = sessionStorage.getItem("school_schedule_session_v1") || localStorage.getItem("school_schedule_session_v1");
    if (raw) return JSON.parse(raw)?.sessionId || null;
  } catch (e) {}
  return null;
};

const STATUS_MAP = {
  pending:  { label: 'Menunggu', cls: 'bg-amber-50 text-amber-700 border-amber-200/80' },
  approved: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
  revision: { label: 'Revisi', cls: 'bg-rose-50 text-rose-700 border-rose-200/80' }
};

const JurnalAdmin = ({ readOnly, activeTab = 'pkl_jurnal', setActiveTab }) => {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState(() =>
    new URLSearchParams(window.location.search).get('pklReview') === 'jurnal' ? 'pending' : 'Semua'
  );
  const [filterClass, setFilterClass] = useState('Semua');
  const [filterCompany, setFilterCompany] = useState('Semua');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [localJurnal, setLocalJurnal] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [revisionModal, setRevisionModal] = useState({ open: false, jurnal: null, note: '' });
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchLogbooks = () => {
    setLoading(true);
    const token = getToken();

    fetch('/api/pkl/logbooks?limit=1000', {
      headers: token ? { 'X-Session-Id': `${token}` } : {}
    })
      .then(res => res.json())
      .then(data => {
        if (data.ok) setLocalJurnal(Array.isArray(data.data) ? data.data : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchLogbooks();
  }, []);

  const classOptions = useMemo(() => {
    const unique = Array.from(new Set(localJurnal.map(j => String(j.class_name || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
    return [{ value: 'Semua', label: 'Semua Kelas' }, ...unique.map(c => ({ value: c, label: c }))];
  }, [localJurnal]);

  const companyOptions = useMemo(() => {
    const unique = Array.from(new Set(localJurnal.map(j => String(j.company_name || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
    return [{ value: 'Semua', label: 'Semua Perusahaan' }, ...unique.map(c => ({ value: c, label: c }))];
  }, [localJurnal]);

  const hasExtraFilters = filterClass !== 'Semua' || filterCompany !== 'Semua' || Boolean(filterDateFrom) || Boolean(filterDateTo);

  const filtered = useMemo(() => {
    return localJurnal.filter(j => {
      const q = search.toLowerCase();
      const matchSearch = !search || 
        (j.student_name && j.student_name.toLowerCase().includes(q)) ||
        (j.kegiatan && j.kegiatan.toLowerCase().includes(q)) ||
        (j.student_nis && String(j.student_nis).includes(q)) ||
        (j.class_name && j.class_name.toLowerCase().includes(q)) ||
        (j.company_name && j.company_name.toLowerCase().includes(q));
      
      const matchStatus = filterStatus === 'Semua' || j.status === filterStatus;
      const matchClass = filterClass === 'Semua' || String(j.class_name || '').trim() === filterClass;
      const matchCompany = filterCompany === 'Semua' || String(j.company_name || '').trim() === filterCompany;
      const dateStr = String(j.tanggal || (j.created_at ? new Date(j.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '')).slice(0, 10);
      const matchFrom = !filterDateFrom || (dateStr && dateStr >= filterDateFrom);
      const matchTo = !filterDateTo || (dateStr && dateStr <= filterDateTo);
      return matchSearch && matchStatus && matchClass && matchCompany && matchFrom && matchTo;
    });
  }, [localJurnal, search, filterStatus, filterClass, filterCompany, filterDateFrom, filterDateTo]);

  const { paginatedData: currentJurnals, PaginationBar } = usePagination(filtered, 12);

  const selectableOnPage = useMemo(
    () => currentJurnals.filter(j => j.status !== 'approved'),
    [currentJurnals]
  );
  const allPageSelected = selectableOnPage.length > 0 && selectableOnPage.every(j => selectedIds.includes(j.id));

  const toggleSelectId = (id, e) => {
    if (e) e.stopPropagation();
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectPage = () => {
    const pageIds = selectableOnPage.map(j => j.id);
    if (!pageIds.length) return;
    setSelectedIds(prev =>
      allPageSelected
        ? prev.filter(id => !pageIds.includes(id))
        : Array.from(new Set([...prev, ...pageIds]))
    );
  };

  const handleBulkApprove = async () => {
    if (readOnly || bulkApproving) return;
    const targets = selectedIds
      .map(id => localJurnal.find(j => j.id === id))
      .filter(j => j && j.status !== 'approved');
    if (targets.length === 0) {
      setSelectedIds([]);
      return;
    }
    const confirmed = await window.confirmAsync(
      `Setujui ${targets.length} jurnal siswa yang dipilih sekaligus?`
    );
    if (!confirmed) return;

    setBulkApproving(true);
    const token = getToken();
    try {
      const results = await Promise.allSettled(
        targets.map(async (item) => {
          const response = await fetch(`/api/pkl/logbooks/${item.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'X-Session-Id': `${token}` } : {})
            },
            body: JSON.stringify({ status: 'approved', catatanGuru: item.catatanGuru || '' })
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || !result.ok) {
            throw new Error(result.error || 'Gagal menyetujui jurnal');
          }
          return item.id;
        })
      );
      const succeededIds = results
        .filter(r => r.status === 'fulfilled')
        .map(r => r.value);
      const failedCount = results.length - succeededIds.length;
      if (succeededIds.length > 0) {
        const succeededSet = new Set(succeededIds);
        setLocalJurnal(prev => prev.map(j => (succeededSet.has(j.id) ? { ...j, status: 'approved' } : j)));
        setSelectedIds(prev => prev.filter(id => !succeededSet.has(id)));
      }
      if (failedCount === 0) {
        showToast(`${succeededIds.length} jurnal siswa berhasil disetujui sekaligus!`);
      } else if (succeededIds.length > 0) {
        showToast(`${succeededIds.length} jurnal disetujui, ${failedCount} gagal diproses.`, 'error');
      } else {
        showToast('Semua jurnal terpilih gagal disetujui. Coba ulangi.', 'error');
      }
    } finally {
      setBulkApproving(false);
    }
  };

  const handleApprove = async (id, e) => {
    if (e) e.stopPropagation();
    const targetItem = localJurnal.find(j => j.id === id);
    const prevStatus = targetItem?.status || 'pending';
    setLocalJurnal(prev => prev.map(j => j.id === id ? { ...j, status: 'approved' } : j));
    setSelectedIds(prev => prev.filter(x => x !== id));
    const token = getToken();
    try {
      const response = await fetch(`/api/pkl/logbooks/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({ status: 'approved', catatanGuru: targetItem?.catatanGuru || '' })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Jurnal gagal disetujui.');
      showToast('Jurnal siswa berhasil disetujui!');
    } catch (err) {
      console.error(err);
      setLocalJurnal(prev => prev.map(j => j.id === id ? { ...j, status: prevStatus } : j));
      showToast(err.message || 'Jurnal gagal disetujui.', 'error');
    }
  };

  const openRejectModal = (jurnal, e) => {
    if (e) e.stopPropagation();
    setRevisionModal({ open: true, jurnal, note: jurnal.catatanGuru || '' });
  };

  const handleRejectConfirm = async (e) => {
    if (e) e.preventDefault();
    const target = revisionModal.jurnal;
    if (!target) return;
    const prevStatus = target.status;
    const prevNote = target.catatanGuru || '';
    const note = revisionModal.note.trim();

    setLocalJurnal(prev => prev.map(j => j.id === target.id ? { ...j, status: 'revision', catatanGuru: note } : j));
    setRevisionModal({ open: false, jurnal: null, note: '' });

    const token = getToken();
    try {
      const response = await fetch(`/api/pkl/logbooks/${target.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify({ status: 'revision', catatanGuru: note })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Status jurnal gagal diperbarui.');
      showToast('Status jurnal diubah menjadi Perlu Revisi.');
    } catch (err) {
      console.error(err);
      setLocalJurnal(prev => prev.map(j => j.id === target.id ? { ...j, status: prevStatus, catatanGuru: prevNote } : j));
      showToast(err.message || 'Status jurnal gagal diperbarui.', 'error');
    }
  };

  const handleExport = async () => {
    if (!filtered.length) {
      showToast('Tidak ada jurnal untuk diekspor.', 'error');
      return;
    }
    const ExcelJS = (await import('exceljs')).default;
    const exportData = filtered.map(j => ({
      Tanggal: j.tanggal || (j.created_at ? new Date(j.created_at).toLocaleDateString('id-ID') : '-'),
      NIS: j.student_nis,
      Nama_Siswa: j.student_name,
      Kelas: j.class_name,
      Perusahaan: j.company_name || '-',
      Kegiatan: j.kegiatan,
      Kendala: j.kendala || '-',
      Solusi: j.solusi || '-',
      Status: STATUS_MAP[j.status]?.label || j.status,
      Catatan_Guru: j.catatanGuru || '-'
    }));
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Jurnal_PKL");
    if (exportData.length > 0) {
      const keys = Object.keys(exportData[0]);
      ws.addRow(keys);
      exportData.forEach(item => ws.addRow(keys.map(k => item[k])));
    }
    wb.xlsx.writeBuffer().then(buf => {
      saveAs(new Blob([buf]), "Data_Jurnal_Siswa_PKL.xlsx");
    });
  };

  const pendingCount = localJurnal.filter(j => j.status === 'pending').length;
  const approvedCount = localJurnal.filter(j => j.status === 'approved').length;
  const revisionCount = localJurnal.filter(j => j.status === 'revision').length;

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-300 pb-10">
      <PageHeader
        icon={BookOpen}
        title="Jurnal Siswa PKL"
        description="Monitoring dan validasi jurnal aktivitas harian kerja industri siswa."
        tabs={[
          { id: 'pkl_jurnal', label: 'Jurnal Siswa PKL', icon: BookOpen },
          { id: 'pkl_laporan', label: 'Laporan PKL', icon: PieChart },
          { id: 'pkl_administrasi', label: 'Administrasi PKL', icon: FileText },
          { id: 'pkl_absensi_setting', label: 'Pengaturan GPS PKL', icon: Settings },
        ]}
        activeTab={activeTab || 'pkl_jurnal'}
        onTabChange={setActiveTab}
        rightContent={
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            className="flex items-center gap-1.5 font-bold shadow-[var(--ui-shadow-control)]"
          >
            Ekspor Excel
          </Button>
        }
      />

      {/* 4 Responsive Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div 
          onClick={() => setFilterStatus('Semua')}
          className={`bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border cursor-pointer transition-all duration-200 flex items-center justify-between shadow-[var(--ui-shadow-card)] hover:shadow-[var(--ui-shadow-card-hover)] ${
            filterStatus === 'Semua' ? 'border-[var(--ui-primary)] ring-2 ring-[var(--ui-primary)]/20' : 'border-slate-200/80'
          }`}
        >
          <div>
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-slate-400 block mb-1">
              TOTAL JURNAL
            </span>
            <div className="flex items-baseline gap-1.5">
              <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight">{localJurnal.length}</h3>
              <span className="text-[10px] text-slate-400 font-bold hidden sm:inline">Logbook</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-[var(--ui-radius-control)] bg-indigo-50 text-indigo-600 border border-indigo-200/60 flex items-center justify-center shrink-0 shadow-xs">
            <BookOpen size={20} strokeWidth={2.2} />
          </div>
        </div>

        <div 
          onClick={() => setFilterStatus('pending')}
          className={`bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border cursor-pointer transition-all duration-200 flex items-center justify-between shadow-[var(--ui-shadow-card)] hover:shadow-[var(--ui-shadow-card-hover)] ${
            filterStatus === 'pending' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-slate-200/80'
          }`}
        >
          <div>
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-amber-600 block mb-1">
              MENUNGGU VALIDASI
            </span>
            <div className="flex items-baseline gap-1.5">
              <h3 className="text-xl sm:text-3xl font-black text-amber-700 tracking-tight">{pendingCount}</h3>
              <span className="text-[10px] text-amber-600 font-bold hidden sm:inline">Review</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-[var(--ui-radius-control)] bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0 shadow-xs">
            <Clock size={20} strokeWidth={2.2} />
          </div>
        </div>

        <div 
          onClick={() => setFilterStatus('approved')}
          className={`bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border cursor-pointer transition-all duration-200 flex items-center justify-between shadow-[var(--ui-shadow-card)] hover:shadow-[var(--ui-shadow-card-hover)] ${
            filterStatus === 'approved' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200/80'
          }`}
        >
          <div>
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-600 block mb-1">
              DISETUJUI
            </span>
            <div className="flex items-baseline gap-1.5">
              <h3 className="text-xl sm:text-3xl font-black text-emerald-700 tracking-tight">{approvedCount}</h3>
              <span className="text-[10px] text-emerald-600 font-bold hidden sm:inline">Valid</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-[var(--ui-radius-control)] bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0 shadow-xs">
            <CheckCircle2 size={20} strokeWidth={2.2} />
          </div>
        </div>

        <div 
          onClick={() => setFilterStatus('revision')}
          className={`bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-5 border cursor-pointer transition-all duration-200 flex items-center justify-between shadow-[var(--ui-shadow-card)] hover:shadow-[var(--ui-shadow-card-hover)] ${
            filterStatus === 'revision' ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200/80'
          }`}
        >
          <div>
            <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-rose-600 block mb-1">
              PERLU REVISI
            </span>
            <div className="flex items-baseline gap-1.5">
              <h3 className="text-xl sm:text-3xl font-black text-rose-700 tracking-tight">{revisionCount}</h3>
              <span className="text-[10px] text-rose-500 font-bold hidden sm:inline">Revisi</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-[var(--ui-radius-control)] bg-rose-50 text-rose-600 border border-rose-200/60 flex items-center justify-center shrink-0 shadow-xs">
            <XCircle size={20} strokeWidth={2.2} />
          </div>
        </div>
      </div>

      {/* Main Filter & Search Control Panel */}
      <div className="bg-white rounded-[var(--ui-radius-card)] p-3.5 sm:p-4 border border-slate-200/80 shadow-[var(--ui-shadow-card)] space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NIS, kelas, atau kegiatan jurnal..."
              className="w-full pl-10 pr-4 py-2 bg-[var(--ui-surface-muted)] hover:bg-white border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:shadow-[var(--ui-focus-ring)] focus:border-[var(--ui-primary)] transition-all"
            />
          </div>

          {/* Status Pill Tabs */}
          <div className="flex items-center gap-1 bg-[var(--ui-surface-muted)] p-1 rounded-[var(--ui-radius-control)] border border-[var(--ui-border-muted)] shrink-0 overflow-x-auto">
            {[
              { id: 'Semua', label: 'Semua Status', count: localJurnal.length },
              { id: 'pending', label: 'Menunggu', count: pendingCount },
              { id: 'approved', label: 'Disetujui', count: approvedCount },
              { id: 'revision', label: 'Revisi', count: revisionCount },
            ].map(st => (
              <button
                key={st.id}
                type="button"
                onClick={() => setFilterStatus(st.id)}
                className={`px-3 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border-none whitespace-nowrap flex items-center gap-1.5 ${
                  filterStatus === st.id
                    ? 'bg-white text-slate-800 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 bg-transparent'
                }`}
              >
                <span>{st.label}</span>
                {st.count > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200/80 font-mono text-slate-700">
                    {st.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Filter Kelas, Perusahaan & Rentang Tanggal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2.5 border-t border-[var(--ui-border-muted)]">
          <CustomSelect
            ariaLabel="Filter kelas jurnal PKL"
            value={filterClass}
            onChange={setFilterClass}
            options={classOptions}
            placeholder="Semua Kelas"
            searchable={classOptions.length > 6}
          />
          <CustomSelect
            ariaLabel="Filter perusahaan jurnal PKL"
            value={filterCompany}
            onChange={setFilterCompany}
            options={companyOptions}
            placeholder="Semua Perusahaan"
            searchable={companyOptions.length > 6}
          />
          <input
            type="date"
            aria-label="Dari tanggal jurnal"
            value={filterDateFrom}
            onChange={e => setFilterDateFrom(e.target.value)}
            className="h-9 px-3 bg-[var(--ui-surface)] border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] text-xs font-semibold text-slate-700 focus:outline-none focus:border-[var(--ui-primary)]"
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Sampai tanggal jurnal"
              value={filterDateTo}
              onChange={e => setFilterDateTo(e.target.value)}
              className="flex-1 min-w-0 h-9 px-3 bg-[var(--ui-surface)] border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] text-xs font-semibold text-slate-700 focus:outline-none focus:border-[var(--ui-primary)]"
            />
            {hasExtraFilters && (
              <button
                type="button"
                onClick={() => {
                  setFilterClass('Semua');
                  setFilterCompany('Semua');
                  setFilterDateFrom('');
                  setFilterDateTo('');
                }}
                className="h-9 px-2.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-[var(--ui-radius-control)] border border-slate-200 cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Table View (Desktop) + Card List (Mobile) */}
      <div className="bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-[var(--ui-shadow-card)] overflow-hidden">
        {!readOnly && (selectedIds.length > 0 || selectableOnPage.length > 0) && (
          <div className={`px-3.5 sm:px-4 py-2.5 border-b border-[var(--ui-border-muted)] flex flex-wrap items-center justify-between gap-2 ${
            selectedIds.length > 0 ? 'bg-emerald-50/70' : 'bg-slate-50/60 md:hidden'
          }`}>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allPageSelected}
                onChange={toggleSelectPage}
                disabled={selectableOnPage.length === 0 || bulkApproving}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--ui-primary)] cursor-pointer"
              />
              <span>
                {selectedIds.length > 0
                  ? `${selectedIds.length} jurnal terpilih`
                  : `Pilih semua di halaman ini (${selectableOnPage.length})`}
              </span>
            </label>
            {selectedIds.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  disabled={bulkApproving}
                  className="px-2.5 py-1.5 text-[11px] font-bold text-slate-600 bg-white hover:bg-slate-100 rounded-[var(--ui-radius-control)] border border-slate-200 cursor-pointer disabled:opacity-50"
                >
                  Batal Pilih
                </button>
                <button
                  type="button"
                  onClick={handleBulkApprove}
                  disabled={bulkApproving}
                  className="px-3 py-1.5 text-[11px] font-bold text-white bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] rounded-[var(--ui-radius-control)] shadow-xs cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <CheckCircle2 size={13} />
                  <span>{bulkApproving ? 'Memproses...' : `Setujui Terpilih (${selectedIds.length})`}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-[var(--ui-border-muted)]">
          {currentJurnals.map(j => {
            const st = STATUS_MAP[j.status] || { label: j.status, cls: 'bg-slate-100 text-slate-600 border-slate-200' };
            const isSelected = selectedIds.includes(j.id);
            return (
              <div key={`m-${j.id}`} className={`p-3.5 space-y-2.5 ${isSelected ? 'bg-emerald-50/40' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {!readOnly && j.status !== 'approved' && (
                      <input
                        type="checkbox"
                        aria-label={`Pilih jurnal ${j.student_name || j.student_nis || j.id}`}
                        checked={isSelected}
                        onChange={(e) => toggleSelectId(j.id, e)}
                        disabled={bulkApproving}
                        className="h-4 w-4 rounded border-slate-300 accent-[var(--ui-primary)] cursor-pointer shrink-0"
                      />
                    )}
                    <Avatar name={j.student_name || "Siswa"} size="sm" />
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800 text-xs truncate">{j.student_name || "Siswa"}</p>
                      <p className="text-[10px] font-semibold text-slate-400">{j.student_nis} • {j.class_name} • {j.tanggal || '-'}</p>
                    </div>
                  </div>
                  <span className={`shrink-0 px-2 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-black border ${st.cls}`}>{st.label}</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{j.kegiatan}</p>
                {j.company_name && <p className="text-xs text-slate-600">{j.company_name}</p>}
                {(j.kendala || j.solusi) && (
                  <details className="text-xs text-slate-600">
                    <summary className="cursor-pointer font-semibold">Kendala dan solusi</summary>
                    {j.kendala && <p className="mt-1">Kendala: {j.kendala}</p>}
                    {j.solusi && <p className="mt-1">Solusi: {j.solusi}</p>}
                  </details>
                )}
                {j.catatanGuru && (
                  <p className="text-[11px] bg-indigo-50/70 text-indigo-800 border border-indigo-200/60 rounded-[var(--ui-radius-small)] px-2.5 py-1.5">
                    Catatan: {j.catatanGuru}
                  </p>
                )}
                {!readOnly && j.status !== 'approved' && (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => openRejectModal(j, e)}
                      className="px-3 py-1.5 text-[11px] font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-[var(--ui-radius-control)] border border-rose-200 cursor-pointer"
                    >
                      Revisi
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleApprove(j.id, e)}
                      className="px-3 py-1.5 text-[11px] font-bold text-white bg-[var(--ui-primary)] rounded-[var(--ui-radius-control)] cursor-pointer"
                    >
                      Setujui
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-[var(--ui-surface-muted)] border-b border-[var(--ui-border-muted)] text-slate-500 text-[11px] font-black uppercase tracking-wider">
                {!readOnly && (
                  <th className="pl-4 pr-1 py-3.5 w-9">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua jurnal belum disetujui di halaman ini"
                      checked={allPageSelected}
                      onChange={toggleSelectPage}
                      disabled={selectableOnPage.length === 0 || bulkApproving}
                      className="h-4 w-4 rounded border-slate-300 accent-[var(--ui-primary)] cursor-pointer align-middle"
                    />
                  </th>
                )}
                <th className="px-4 py-3.5">SISWA</th>
                <th className="px-4 py-3.5">TANGGAL</th>
                <th className="px-4 py-3.5">KEGIATAN PKL</th>
                <th className="px-4 py-3.5 text-center">STATUS</th>
                <th className="px-4 py-3.5 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ui-border-muted)]">
              {currentJurnals.map(j => {
                const isExpanded = expandedId === j.id;
                const isSelected = selectedIds.includes(j.id);
                const st = STATUS_MAP[j.status] || { label: j.status, cls: 'bg-slate-100 text-slate-600 border-slate-200' };
                
                // Format Indonesian Date
                let formattedDate = '-';
                if (j.tanggal) {
                  const d = new Date(j.tanggal);
                  formattedDate = isNaN(d.getTime()) ? j.tanggal : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
                } else if (j.created_at) {
                  formattedDate = new Date(j.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
                }

                return (
                  <React.Fragment key={j.id}>
                    <tr 
                      className={`hover:bg-[var(--ui-surface-muted)] transition-colors cursor-pointer ${isSelected ? 'bg-emerald-50/40' : ''}`}
                      onClick={() => setExpandedId(isExpanded ? null : j.id)}
                    >
                      {!readOnly && (
                        <td className="pl-4 pr-1 py-3 align-middle" onClick={e => e.stopPropagation()}>
                          {j.status !== 'approved' ? (
                            <input
                              type="checkbox"
                              aria-label={`Pilih jurnal ${j.student_name || j.student_nis || j.id}`}
                              checked={isSelected}
                              onChange={(e) => toggleSelectId(j.id, e)}
                              disabled={bulkApproving}
                              className="h-4 w-4 rounded border-slate-300 accent-[var(--ui-primary)] cursor-pointer align-middle"
                            />
                          ) : (
                            <span className="inline-block w-4" aria-hidden="true" />
                          )}
                        </td>
                      )}
                      {/* Siswa info */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={j.student_name || "Siswa"} size="sm" />
                          <div className="min-w-0">
                            <p className="font-extrabold text-slate-800 text-xs truncate max-w-[170px]" title={j.student_name}>
                              {j.student_name || "Siswa"}
                            </p>
                            <p className="text-[10.5px] font-semibold text-slate-400 mt-0.5">
                              {j.student_nis} • <span className="text-slate-600 font-bold">{j.class_name}</span>
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Tanggal */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-slate-700 text-xs flex items-center gap-1.5">
                          <Calendar size={13} className="text-slate-400" />
                          {formattedDate}
                        </span>
                        {j.jamMasuk && (
                          <span className="text-[10px] font-medium text-slate-400 block mt-0.5">
                            {j.jamMasuk} - {j.jamKeluar || 'Selesai'}
                          </span>
                        )}
                      </td>

                      {/* Kegiatan */}
                      <td className="px-4 py-3 max-w-[280px]">
                        <p className="font-medium text-slate-700 text-xs line-clamp-2 leading-relaxed" title={j.kegiatan}>
                          {j.kegiatan}
                        </p>
                        {j.company_name && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-indigo-700 font-bold mt-1">
                            <Building2 size={11} />
                            <span className="truncate max-w-[200px]">{j.company_name}</span>
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] text-[10px] font-black border shadow-xs ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {j.status !== 'approved' && !readOnly && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => openRejectModal(j, e)}
                                className="px-2.5 py-1 text-[11px] font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-[var(--ui-radius-control)] border border-rose-200 transition-all cursor-pointer shadow-xs"
                                title="Minta Revisi Jurnal dengan Catatan"
                              >
                                {j.status === 'revision' ? 'Ubah Catatan' : 'Tolak'}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleApprove(j.id, e)}
                                className="px-2.5 py-1 text-[11px] font-bold text-white bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] rounded-[var(--ui-radius-control)] shadow-xs transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                                title="Setujui Jurnal"
                              >
                                <span>Setujui</span>
                              </button>
                            </>
                          )}
                          {j.status === 'approved' && (
                            <span className="p-1 rounded bg-emerald-50 text-emerald-600 border border-emerald-200/60 inline-flex" title="Jurnal telah diverifikasi">
                              <CheckCircle2 size={16} />
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : j.id)}
                            className="p-1 text-slate-400 hover:text-slate-700 rounded bg-slate-100 hover:bg-slate-200 border border-slate-200 cursor-pointer ml-1"
                          >
                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Expanded Detail Accordion */}
                    {isExpanded && (
                      <tr className="bg-slate-50/70 border-b border-[var(--ui-border-muted)]">
                        <td colSpan={readOnly ? 5 : 6} className="p-4 sm:px-6 space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="bg-white p-3 rounded-[var(--ui-radius-control)] border border-slate-200/80 space-y-1">
                              <span className="font-bold text-slate-400 uppercase text-[10px] block">Kendala yang Dihadapi:</span>
                              <p className="text-slate-700 font-medium italic">{j.kendala || 'Tidak ada kendala yang dilaporkan.'}</p>
                            </div>
                            <div className="bg-white p-3 rounded-[var(--ui-radius-control)] border border-slate-200/80 space-y-1">
                              <span className="font-bold text-slate-400 uppercase text-[10px] block">Solusi / Penanganan:</span>
                              <p className="text-slate-700 font-medium">{j.solusi || 'Telah diselesaikan secara mandiri / dibimbing instruktur.'}</p>
                            </div>
                          </div>
                          {j.catatanGuru && (
                            <div className="bg-indigo-50/80 p-3 rounded-[var(--ui-radius-control)] border border-indigo-200/70 text-xs text-indigo-900 flex items-start gap-2">
                              <MessageSquare size={14} className="text-indigo-600 mt-0.5 shrink-0" />
                              <div>
                                <span className="font-bold block">Catatan dari Guru Pembimbing:</span>
                                <p className="mt-0.5">{j.catatanGuru}</p>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {loading && <p role="status" className="p-4 text-center text-sm text-slate-600">Memuat jurnal PKL…</p>}
        {!loading && filtered.length === 0 && (
          <div className="p-12 text-center">
            <BookOpen size={36} className="mx-auto text-slate-300 mb-2" />
            <h4 className="text-sm font-bold text-slate-700">Tidak ada data jurnal siswa</h4>
            <p className="text-xs text-slate-400 mt-1">Coba sesuaikan kata kunci pencarian atau filter status.</p>
          </div>
        )}

        <PaginationBar />
      </div>

      {/* Modal Catatan Revisi Jurnal */}
      {revisionModal.open && revisionModal.jurnal && (
        <Modal
          isOpen={revisionModal.open}
          onClose={() => setRevisionModal({ open: false, jurnal: null, note: '' })}
          title="Minta Revisi Jurnal Siswa"
          maxWidth="max-w-md"
        >
          <form onSubmit={handleRejectConfirm} className="space-y-4">
            <div className="p-3 rounded-[var(--ui-radius-small)] bg-rose-50 border border-rose-200 text-xs">
              <p className="font-bold text-rose-800">{revisionModal.jurnal.student_name || 'Siswa'} ({revisionModal.jurnal.class_name || '-'})</p>
              <p className="text-rose-600 mt-1 line-clamp-2">{revisionModal.jurnal.kegiatan}</p>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Catatan Perbaikan untuk Siswa</label>
              <textarea
                rows={3}
                value={revisionModal.note}
                onChange={e => setRevisionModal(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Tuliskan bagian yang perlu dilengkapi atau diperbaiki siswa..."
                className="w-full p-3 text-xs rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setRevisionModal({ open: false, jurnal: null, note: '' })}>
                Batal
              </Button>
              <Button type="submit" variant="danger" size="sm">
                Kirim Revisi
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-control)] shadow-[var(--ui-shadow-modal)] font-bold text-xs flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} 
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default JurnalAdmin;
