import { Button } from '../../../components/ui.jsx';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import { X, Calendar, Loader2, CheckCircle2, XCircle, ChevronRight, FileText, Search } from '../../../components/ui/publicIconComponents.js';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Avatar, Badge, EmptyState } from '../../../components/monitoring/ui/index.js';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';

const STATUS_LABELS = {
  pending: 'Menunggu Validasi',
  approved: 'Disetujui',
  revision: 'Perlu Revisi',
  all: 'Semua',
};


/**
 * teacher/ValidasiJurnal.jsx
 * Halaman validasi jurnal harian siswa oleh Guru Pembimbing.
 * Fitur: Card list jurnal, tombol Approve / Reject dengan modal catatan.
 */






const getSessionId = () => {
  try {
    const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw)?.sessionId || null : null;
  } catch {
    return null;
  }
};

const formatDateId = (dateStr) => {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? new Date(`${clean}T12:00:00Z`) : new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

// ──────────────────────────────────────────
// Modal Reject dengan field catatan
// ──────────────────────────────────────────
const RejectModal = ({ jurnal, siswa, onConfirm, onCancel }) => {
  const [catatan, setCatatan] = useState('');

  return (
    <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onCancel} />

      {/* Modal */}
      <div className="relative bg-white w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-[var(--ui-radius-card)] shadow-xl px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 z-10">
        {/* Handle bar (mobile) */}
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-5 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-800">Tolak / Minta Revisi</h3>
          <Button variant="outline" onClick={onCancel} aria-label="Tutup formulir revisi"><X className="h-[18px] w-[18px]" /></Button>
        </div>

        <div className="bg-rose-50 border border-rose-200 rounded-[var(--ui-radius-small)] p-3 mb-4">
          <p className="text-xs text-rose-700 font-semibold">{siswa?.nama}</p>
          <p className="text-xs text-rose-500 mt-0.5">Jurnal: {jurnal.tanggal}</p>
          <p className="text-xs text-rose-600 mt-1 line-clamp-2">{jurnal.kegiatan}</p>
        </div>

        <label className="text-sm font-semibold text-slate-800 mb-1.5 block">
          Catatan untuk Siswa *
        </label>
        <textarea
          rows={4}
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          placeholder="Tulis alasan penolakan atau petunjuk revisi yang jelas untuk siswa..."
          className="w-full border border-slate-200 rounded-[var(--ui-radius-small)] px-3 py-2.5 text-sm resize-none
            focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500"
        />

        <div className="flex gap-3 mt-4">
          <Button variant="ghost"
            onClick={onCancel}
            className="flex-1"
          >
            Batal
          </Button>
          <Button variant="danger"
            onClick={() =>catatan.trim() && onConfirm(catatan)}
            disabled={!catatan.trim()}
            className="flex-1"
          >
            Kirim Revisi</Button>
        </div>
      </div>
    </div>
  );
};

// ──────────────────────────────────────────
// Jurnal Card
// ──────────────────────────────────────────
const JurnalCard = ({ jurnal, siswa, onApprove, onReject, onRejectSuccess, showToast, selectable = false, selected = false, onToggleSelect, bulkDisabled = false }) => {
  const [expanded, setExpanded] = useState(false);
  const [localStatus, setLocalStatus] = useState(jurnal.status);
  const [localCatatan, setLocalCatatan] = useState(jurnal.catatanGuru || '');
  const [loading, setLoading] = useState(null); //'approve' |'reject'

  useEffect(() => {
    setLocalStatus(jurnal.status);
    setLocalCatatan(jurnal.catatanGuru || '');
  }, [jurnal.status, jurnal.catatanGuru]);

  const handleApprove = async () => {
    setLoading('approve');
    try {
      const sessionId = getSessionId();
      const res = await fetch(`/api/pkl/logbooks/${jurnal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'X-Session-Id': `${sessionId}` } : {})
        },
        body: JSON.stringify({ status: 'approved', catatanGuru: '' })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setLocalStatus('approved');
        onApprove?.(jurnal.id);
        showToast('Jurnal berhasil disetujui.', 'success');
      } else {
        showToast(data.error || 'Gagal menyetujui jurnal', 'error');
      }
    } catch {
      showToast('Gagal tersambung ke server', 'error');
    } finally {
      setLoading(null);
    }
  };

  const handleReject = async (catatan) => {
    setLoading('reject');
    try {
      const sessionId = getSessionId();
      const res = await fetch(`/api/pkl/logbooks/${jurnal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'X-Session-Id': `${sessionId}` } : {})
        },
        body: JSON.stringify({ status: 'revision', catatanGuru: catatan })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setLocalStatus('revision');
        setLocalCatatan(catatan);
        onRejectSuccess?.(jurnal.id, catatan);
        showToast('Jurnal dikembalikan untuk revisi.', 'success');
      } else {
        showToast(data.error || 'Gagal mengirim penolakan/revisi', 'error');
      }
    } catch {
      showToast('Gagal tersambung ke server', 'error');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className={`bg-white border rounded-[var(--ui-radius-small)] overflow-hidden transition-all duration-200
      ${selected ? 'border-[var(--ui-primary)] ring-2 ring-[var(--ui-primary)]/15' :
        localStatus === 'approved' ? 'border-emerald-200 opacity-90' :
        localStatus === 'revision' ? 'border-rose-200 opacity-90' : 'border-slate-200/80 hover:shadow-sm'}`}>
      {/* Card header */}
      <div className="w-full flex items-start gap-2 hover:bg-slate-50 transition-colors">
        {selectable && localStatus !== 'approved' && (
          <div className="pl-4 pt-4.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <input
              type="checkbox"
              aria-label={`Pilih jurnal ${siswa?.nama || jurnal.student_nis || jurnal.id}`}
              checked={selected}
              onChange={() => onToggleSelect?.(jurnal.id)}
              disabled={bulkDisabled || loading !== null}
              className="h-4 w-4 rounded border-slate-300 accent-[var(--ui-primary)] cursor-pointer"
            />
          </div>
        )}
        <button
          type="button"
          className={`flex-1 min-w-0 flex items-start gap-4 text-left py-4 pr-4 ${selectable && localStatus !== 'approved' ? 'pl-1.5' : 'pl-4'} bg-transparent border-none cursor-pointer`}
          onClick={() => setExpanded(!expanded)}
        >
          <Avatar name={siswa?.nama ||'?'} size="md" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-0.5">
              <p className="font-bold text-sm text-slate-800">{siswa?.nama}</p>
              <Badge variant={localStatus} />
            </div>
            <p className="text-xs text-slate-400">{siswa?.kelas}</p>
            <p className="text-xs font-semibold text-slate-600 mt-1 flex items-center gap-1.5">
              <Calendar className="h-[13px] w-[13px] shrink-0" />
              <span>{formatDateId(jurnal.tanggal)}</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 pr-4">
              {jurnal.kegiatan}
            </p>
          </div>
          <div className="flex-shrink-0 text-slate-400 mt-1">
            <ChevronRight className={`h-4 w-4 transition-transform ${expanded ? '-rotate-90' : 'rotate-90'}`} />
          </div>
        </button>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-slate-200 pt-4 bg-slate-50/70">
          {/* Kegiatan */}
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Deskripsi Kegiatan
            </p>
            <p className="text-sm text-slate-700 leading-relaxed">{jurnal.kegiatan}</p>
          </div>

          {/* Kendala */}
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Kendala</p>
            <p className="text-sm text-slate-700 leading-relaxed">{jurnal.kendala}</p>
          </div>

          {/* Solusi */}
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Solusi</p>
            <p className="text-sm text-slate-700 leading-relaxed">{jurnal.solusi}</p>
          </div>

          {/* Jam */}
          <div className="flex gap-4">
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Jam Masuk</p>
              <p className="text-sm font-semibold text-slate-800">{jurnal.jamMasuk}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Jam Keluar</p>
              <p className="text-sm font-semibold text-slate-800">{jurnal.jamKeluar}</p>
            </div>
          </div>

          {/* Catatan guru (jika sudah ada) */}
          {localCatatan && (
            <div className={`border rounded-[var(--ui-radius-small)] p-3 ${
              localStatus === 'revision'
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}>
              <p className="text-xs font-bold mb-1">Catatan Guru</p>
              <p className="text-xs">{localCatatan}</p>
            </div>
          )}

          {/* Action buttons — hanya tampil jika pending */}
          {localStatus ==='pending' && (
            <div className="flex gap-3 pt-2">
              <Button variant="danger"
                onClick={() =>onReject?.(jurnal, siswa, handleReject)}
                disabled={loading !== null}
                className="flex-1"
              >
                
                Tolak / Revisi</Button>
              <Button variant="primary"
                onClick={handleApprove}
                disabled={loading !== null}
                className="flex-1"
              >
                {loading ==='approve' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {loading ==='approve' ?'Memuat…' :'Setujui'}
              </Button>
            </div>
          )}

          {/* Already processed indicator */}
          {localStatus ==='approved' && (
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200
              rounded-[var(--ui-radius-small)] px-4 py-3">
              <CheckCircle2 className="h-4 w-4" />
              <p className="text-sm font-semibold text-emerald-700">Jurnal telah disetujui</p>
            </div>
          )}
          {localStatus ==='revision' && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200
              rounded-[var(--ui-radius-small)] px-4 py-3">
              <XCircle className="h-4 w-4" />
              <p className="text-sm font-semibold text-rose-700">Jurnal dikembalikan untuk revisi</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ──────────────────────────────────────────
// MAIN COMPONENT
// ──────────────────────────────────────────
const ValidasiJurnal = () => {
  const [filterStatus, setFilterStatus] = useState('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCompany, setFilterCompany] = useState('Semua');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [rejectModal, setRejectModal] = useState(null);
  const [jurnalList, setJurnalList] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchLogbooks = useCallback(() => {
    setLoading(true);
    setLoadError('');
    const sessionId = getSessionId();
    fetch('/api/pkl/logbooks?limit=1000', {
      headers: sessionId ? { 'X-Session-Id': `${sessionId}` } : {}
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok && Array.isArray(data.data)) {
          setJurnalList(data.data);
        } else {
          setLoadError(data.error || 'Gagal memuat daftar jurnal PKL.');
        }
        setLoading(false);
      })
      .catch(() => {
        setLoadError('Tidak dapat terhubung ke server untuk memuat jurnal.');
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchLogbooks();
  }, [fetchLogbooks]);

  const companyOptions = useMemo(() => {
    const unique = Array.from(new Set(jurnalList.map(j => String(j.company_name || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
    return [{ value: 'Semua', label: 'Semua Perusahaan' }, ...unique.map(c => ({ value: c, label: c }))];
  }, [jurnalList]);

  const hasExtraFilters = filterCompany !== 'Semua' || Boolean(filterDateFrom) || Boolean(filterDateTo);

  const q = searchTerm.trim().toLowerCase();
  const filtered = jurnalList.filter(j => {
    const matchStatus = filterStatus === 'all' ? true : j.status === filterStatus;
    if (!matchStatus) return false;
    if (filterCompany !== 'Semua' && String(j.company_name || '').trim() !== filterCompany) return false;
    const dateStr = String(j.tanggal || (j.created_at ? new Date(j.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '')).slice(0, 10);
    if (filterDateFrom && (!dateStr || dateStr < filterDateFrom)) return false;
    if (filterDateTo && (!dateStr || dateStr > filterDateTo)) return false;
    if (!q) return true;
    return String(j.student_name || '').toLowerCase().includes(q) ||
      String(j.student_nis || '').toLowerCase().includes(q) ||
      String(j.class_name || '').toLowerCase().includes(q) ||
      String(j.company_name || '').toLowerCase().includes(q) ||
      String(j.kegiatan || '').toLowerCase().includes(q);
  });

  const pendingCount = jurnalList.filter(j => j.status ==='pending').length;
  const selectableFiltered = filtered.filter(j => j.status !== 'approved');
  const allFilteredSelected = selectableFiltered.length > 0 && selectableFiltered.every(j => selectedIds.includes(j.id));

  const toggleSelectId = (id) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAllFiltered = () => {
    const ids = selectableFiltered.map(j => j.id);
    if (!ids.length) return;
    setSelectedIds(prev =>
      allFilteredSelected
        ? prev.filter(id => !ids.includes(id))
        : Array.from(new Set([...prev, ...ids]))
    );
  };

  const handleBulkApprove = async () => {
    if (bulkApproving) return;
    const targets = selectedIds
      .map(id => jurnalList.find(j => j.id === id))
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
    const sessionId = getSessionId();
    try {
      const results = await Promise.allSettled(
        targets.map(async (item) => {
          const res = await fetch(`/api/pkl/logbooks/${item.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(sessionId ? { 'X-Session-Id': `${sessionId}` } : {})
            },
            body: JSON.stringify({ status: 'approved', catatanGuru: item.catatanGuru || '' })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) {
            throw new Error(data.error || 'Gagal menyetujui jurnal');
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
        setJurnalList(prev => prev.map(item => (succeededSet.has(item.id) ? { ...item, status: 'approved' } : item)));
        setSelectedIds(prev => prev.filter(id => !succeededSet.has(id)));
      }
      if (failedCount === 0) {
        showToast(`${succeededIds.length} jurnal berhasil disetujui sekaligus.`, 'success');
      } else if (succeededIds.length > 0) {
        showToast(`${succeededIds.length} jurnal disetujui, ${failedCount} gagal.`, 'error');
      } else {
        showToast('Gagal menyetujui jurnal terpilih.', 'error');
      }
    } finally {
      setBulkApproving(false);
    }
  };

  const handleRejectClick = (jurnal, siswa, callback) => {
    setRejectModal({ jurnal, siswa, callback });
  };

  const handleRejectConfirm = (catatan) => {
    rejectModal?.callback?.(catatan);
    setRejectModal(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Validasi Jurnal</h1>
        {!loading && <p className="text-sm text-slate-400 mt-1">
          {pendingCount > 0
            ? `${pendingCount} jurnal menunggu validasi Anda`
            :'Semua jurnal sudah divalidasi'}
        </p>}
      </div>

      {/* Filter tabs */}
      <div className="ui-card bg-white rounded-xl border border-slate-200/80 p-2 sm:p-2.5 shadow-xs flex gap-2 overflow-x-auto hide-scrollbar">
        {[
          { key:'pending', label:'Pending', count: jurnalList.filter((j) => j.status ==='pending').length },
          { key:'approved', label:'Disetujui', count: jurnalList.filter((j) => j.status ==='approved').length },
          { key:'revision', label:'Revisi', count: jurnalList.filter((j) => j.status ==='revision').length },
          { key:'all', label:'Semua', count: jurnalList.length },
        ].map((tab) => (
          <Button variant={filterStatus === tab.key ? "primary" : "outline"}
            key={tab.key}
            onClick={() =>setFilterStatus(tab.key)}
            className="flex items-center gap-2 whitespace-nowrap"
          >
            {tab.label}
            {tab.count > 0 && (
              <span className={`text-xs px-1.5 py-0.5 rounded-[var(--ui-radius-small)] font-bold
                ${filterStatus === tab.key ?'bg-white/20 text-white' :'bg-slate-100 text-slate-600'}`}>
                {tab.count}
              </span>
            )}</Button>
        ))}
      </div>

      {/* Search & Filter Row */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Cari nama siswa, NIS, kelas, perusahaan, atau kegiatan..."
            className="w-full h-10 pl-9 pr-3 text-xs font-medium bg-white border border-slate-200/80 rounded-[var(--ui-radius-control)] focus:outline-none focus:border-[var(--ui-primary)]"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <CustomSelect
            ariaLabel="Filter perusahaan binaan"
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
            className="h-9 px-3 bg-white border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-semibold text-slate-700 focus:outline-none focus:border-[var(--ui-primary)]"
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Sampai tanggal jurnal"
              value={filterDateTo}
              onChange={e => setFilterDateTo(e.target.value)}
              className="flex-1 min-w-0 h-9 px-3 bg-white border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-semibold text-slate-700 focus:outline-none focus:border-[var(--ui-primary)]"
            />
            {hasExtraFilters && (
              <button
                type="button"
                onClick={() => {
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

      {/* Bulk Approve Bar */}
      {!loading && !loadError && (selectableFiltered.length > 0 || selectedIds.length > 0) && (
        <div className={`ui-card rounded-[var(--ui-radius-small)] border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
          selectedIds.length > 0 ? 'bg-emerald-50/70 border-emerald-200/80' : 'bg-white border-slate-200/80'
        }`}>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleSelectAllFiltered}
              disabled={selectableFiltered.length === 0 || bulkApproving}
              className="h-4 w-4 rounded border-slate-300 accent-[var(--ui-primary)] cursor-pointer"
            />
            <span>
              {selectedIds.length > 0
                ? `${selectedIds.length} jurnal terpilih`
                : `Pilih semua belum disetujui (${selectableFiltered.length})`}
            </span>
          </label>
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedIds([])}
                disabled={bulkApproving}
              >
                Batal Pilih
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleBulkApprove}
                disabled={bulkApproving}
                className="flex items-center gap-1.5"
              >
                {bulkApproving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{bulkApproving ? 'Memproses…' : `Setujui Terpilih (${selectedIds.length})`}</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Jurnal list */}
      <div className="space-y-3">
        {loading ? (
          <DataStateNotice state="loading" title="Memuat jurnal untuk validasi" />
        ) : loadError ? (
          <DataStateNotice state="error" title="Gagal memuat jurnal" description={loadError} onRetry={fetchLogbooks} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Tidak ada jurnal"
            description={searchTerm ? 'Tidak ada jurnal yang sesuai dengan pencarian Anda.' : `Belum ada jurnal dengan status "${STATUS_LABELS[filterStatus] || filterStatus}" saat ini.`}
          />
        ) : (
          filtered.map((j) => {
            const siswaObj = {
              nama: j.student_name || `Siswa ${j.student_nis || ""}`,
              kelas: [j.class_name || "-", j.company_name].filter(Boolean).join(" · ")
            };
            return (
              <JurnalCard
                key={j.id}
                jurnal={j}
                siswa={siswaObj}
                showToast={showToast}
                selectable
                selected={selectedIds.includes(j.id)}
                onToggleSelect={toggleSelectId}
                bulkDisabled={bulkApproving}
                onApprove={(id) => {
                  setJurnalList(prev => prev.map(item => item.id === id ? { ...item, status:'approved' } : item));
                  setSelectedIds(prev => prev.filter(x => x !== id));
                }}
                onReject={(jurnalItem, siswaItem, cb) => handleRejectClick(jurnalItem, siswaItem, cb)}
                onRejectSuccess={(id, catatan) => {
                  setJurnalList(prev => prev.map(item => item.id === id ? { ...item, status:'revision', catatanGuru: catatan } : item));
                  setSelectedIds(prev => prev.filter(x => x !== id));
                }}
              />
            );
          })
        )}
      </div>

      {/* Reject Modal */}
      {rejectModal && (
        <RejectModal
          jurnal={rejectModal.jurnal}
          siswa={rejectModal.siswa}
          onConfirm={handleRejectConfirm}
          onCancel={() => setRejectModal(null)}
        />
      )}
      {toast && (
        <div className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 px-4 py-3 rounded-[var(--ui-radius-small)] shadow-lg font-medium text-xs sm:text-sm flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[160] ${toast.type ==='error' ?'bg-rose-600' :'bg-emerald-600'}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default ValidasiJurnal;
