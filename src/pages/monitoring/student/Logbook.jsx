import { useState, useEffect, useCallback } from 'react';
import { Lock, CheckCircle2, Clock, Calendar, XCircle, FileText, Loader2, RefreshCw, ClipboardList, PenLine, AlertCircle, Trash2, Plus } from '../../../components/ui/publicIconComponents.js';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import useFiturStore from '../../../store/monitoring/fiturStore';

/**
 * student/Logbook.jsx
 * Halaman Logbook & Jurnal Kegiatan Harian PKL Siswa.
 * Form dan riwayat jurnal memakai ikon SVG publik tanpa emoji.
 */

const getSessionId = () => {
  try {
    const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw)?.sessionId || null : null;
  } catch {
    return null;
  }
};

const formatDateId = (dateStr, withWeekday = false) => {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? new Date(`${clean}T12:00:00Z`) : new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString('id-ID', {
    ...(withWeekday ? { weekday: 'long' } : {}),
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const getLogbookStatusMeta = (item) => {
  const status = String(item?.status || (item?.validated ? 'approved' : 'pending')).toLowerCase();
  if (status === 'approved') {
    return {
      key: 'approved',
      label: 'Disetujui Guru',
      className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      Icon: CheckCircle2,
    };
  }
  if (status === 'revision') {
    return {
      key: 'revision',
      label: 'Perlu Revisi',
      className: 'bg-rose-50 text-rose-800 border border-rose-200',
      Icon: AlertCircle,
    };
  }
  return {
    key: 'pending',
    label: 'Menunggu Validasi',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
    Icon: Clock,
  };
};

const Logbook = () => {
  const { isFiturAktif } = useFiturStore();
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

  const [activeSubTab, setActiveSubTab] = useState('write'); // 'write' | 'history'
  const [editingEntry, setEditingEntry] = useState(null); // { id, catatanGuru }

  const [form, setForm] = useState({
    tanggal: todayStr,
    kegiatan: '',
    kendala: '',
    solusi: '',
    jamMasuk: '',
    jamKeluar: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitDone, setSubmitDone] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [toast, setToast] = useState(null);

  // History Data State
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError('');
    try {
      const sessionId = getSessionId();
      const res = await fetch('/api/pkl/logbooks/student', {
        headers: sessionId ? { 'X-Session-Id': `${sessionId}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && Array.isArray(data.data)) {
        setHistoryList(data.data);
      } else {
        setHistoryError(data.error || 'Gagal memuat riwayat jurnal PKL.');
      }
    } catch (e) {
      console.error(e);
      setHistoryError('Tidak dapat terhubung ke server untuk memuat riwayat jurnal.');
    }
    setLoadingHistory(false);
  }, []);

  useEffect(() => {
    if (activeSubTab === 'history') {
      fetchHistory();
    }
  }, [activeSubTab, fetchHistory]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const next = { ...prev };
      if (next[field]) next[field] = '';
      if ((field === 'jamMasuk' || field === 'jamKeluar') && next.jam) next.jam = '';
      return next;
    });
  };

  const startEditLogbook = (item) => {
    setEditingEntry({ id: item.id, catatanGuru: item.catatanGuru || '' });
    setForm({
      tanggal: String(item.tanggal || todayStr).slice(0, 10),
      kegiatan: item.kegiatan || '',
      kendala: item.kendala || '',
      solusi: item.solusi || '',
      jamMasuk: item.jamMasuk || '',
      jamKeluar: item.jamKeluar || '',
    });
    setErrors({});
    setSubmitError('');
    setSubmitDone(false);
    setActiveSubTab('write');
  };

  const cancelEdit = () => {
    setEditingEntry(null);
    setForm({
      tanggal: todayStr,
      kegiatan: '',
      kendala: '',
      solusi: '',
      jamMasuk: '',
      jamKeluar: '',
    });
    setErrors({});
    setSubmitError('');
  };

  const validate = () => {
    const errs = {};
    if (!form.tanggal || !/^\d{4}-\d{2}-\d{2}$/.test(form.tanggal) || form.tanggal > todayStr)
      errs.tanggal = 'Tanggal kegiatan tidak valid atau melebihi hari ini.';
    if (!form.kegiatan.trim() || form.kegiatan.trim().length < 20)
      errs.kegiatan = 'Deskripsi kegiatan minimal 20 karakter.';
    if (!form.kendala.trim())
      errs.kendala = 'Isi kolom kendala (tulis "Tidak ada kendala" jika lancar).';
    if (!form.solusi.trim())
      errs.solusi = 'Isi kolom solusi.';
    if (!/^\d{2}:\d{2}$/.test(form.jamMasuk) || !/^\d{2}:\d{2}$/.test(form.jamKeluar))
      errs.jam = 'Jam masuk dan pulang wajib diisi.';
    else if (form.jamKeluar <= form.jamMasuk)
      errs.jam = 'Jam pulang harus setelah jam masuk.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const sessionId = getSessionId();
      const isEdit = Boolean(editingEntry?.id);
      const url = isEdit ? `/api/pkl/logbooks/student/${editingEntry.id}` : '/api/pkl/logbooks/student';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'X-Session-Id': `${sessionId}` } : {})
        },
        body: JSON.stringify(form)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setEditingEntry(null);
        setSubmitDone(true);
        showToast(isEdit ? 'Revisi jurnal berhasil dikirim ulang' : 'Jurnal berhasil disimpan');
      } else {
        setSubmitError(data.error || 'Gagal menyimpan logbook');
      }
    } catch {
      setSubmitError('Terjadi kesalahan saat menyimpan');
    }
    setIsSubmitting(false);
  };

  const handleDeleteLogbook = async (item) => {
    if (!item?.id) return;
    const confirmed = typeof window !== 'undefined' && typeof window.confirmAsync === 'function'
      ? await window.confirmAsync(`Hapus jurnal tanggal ${formatDateId(item.tanggal)}?`)
      : (typeof window !== 'undefined' && window.confirm ? await window.confirm(`Hapus jurnal tanggal ${formatDateId(item.tanggal)}?`) : true);
    if (!confirmed) return;
    try {
      const sessionId = getSessionId();
      const res = await fetch(`/api/pkl/logbooks/${item.id}`, {
        method: 'DELETE',
        headers: sessionId ? { 'X-Session-Id': `${sessionId}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setHistoryList(prev => prev.filter(h => h.id !== item.id));
        showToast('Jurnal berhasil dihapus.');
      } else {
        showToast(data.error || 'Gagal menghapus jurnal.', 'error');
      }
    } catch {
      showToast('Gagal terhubung ke server.', 'error');
    }
  };

  if (!isFiturAktif('jurnal')) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
        <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mb-4 border border-slate-200">
          <Lock className="h-9 w-9 opacity-60" />
        </div>
        <h2 className="text-xl font-black text-slate-800 mb-2">Fitur Jurnal Dinonaktifkan</h2>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
          Pengisian jurnal harian PKL saat ini dinonaktifkan oleh Admin/Sekolah.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      
      {/* ── UNIFIED HERO HEADER ──────────────────────────────────────── */}
      <PageHeader showOnMobile title="Jurnal PKL" icon={ClipboardList} />
      <div className="ui-card grid grid-cols-2 gap-1.5 p-1.5" role="group" aria-label="Tampilan jurnal PKL">
        {[
          ['write', 'Tulis jurnal'],
          ['history', 'Riwayat jurnal'],
        ].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={activeSubTab === id}
            onClick={() => {
              setActiveSubTab(id);
              setEditingEntry(null);
              if (id === 'write') setSubmitDone(false);
            }}
            className={`cursor-pointer rounded-[var(--ui-radius-small)] px-3 py-2 text-sm font-semibold ${activeSubTab === id ? 'bg-[var(--ui-primary)] text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
            {label}
          </button>
        ))}
      </div>
      {submitDone && activeSubTab === 'write' && (
        <div className="ui-card p-8 md:p-10 max-w-xl mx-auto text-center space-y-4 border border-slate-200/80">
          <div className="w-16 h-16 rounded-[var(--ui-radius-card)] bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200 shadow-inner">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="text-xl font-black text-slate-800">Jurnal Hari Ini Tersimpan!</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Laporan kegiatan tanggal <span className="font-bold text-slate-800">{formatDateId(form.tanggal)}</span> telah berhasil dikirim.
          </p>

          <div className="p-3.5 rounded-[var(--ui-radius-control)] bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center justify-center gap-2">
            <Clock className="h-[15px] w-[15px] shrink-0" />
            <span>Menunggu validasi dan tinjauan Guru Pembimbing PKL.</span>
          </div>

          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSubmitDone(false);
                setEditingEntry(null);
                setSubmitError('');
                setForm({ tanggal: '', kegiatan: '', kendala: '', solusi: '', jamMasuk: '', jamKeluar: '' });
              }}
              className="w-full sm:w-auto px-5 py-2.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black hover:opacity-95 border-none cursor-pointer shadow-xs"
            >
              + Tulis Jurnal Lainnya
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('history')}
              className="w-full sm:w-auto px-5 py-2.5 rounded-[var(--ui-radius-control)] bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 border-none cursor-pointer"
            >
              Lihat Riwayat Jurnal &rarr;
            </button>
          </div>
        </div>
      )}

      {/* ── WRITE JOURNAL FORM ───────────────────────────────────────── */}
      {!submitDone && activeSubTab === 'write' && (
        <div className="space-y-3 sm:space-y-4">
          {editingEntry && (
            <div className="ui-card border border-rose-200 bg-rose-50/70 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-black text-rose-800 flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Mode Perbaikan / Revisi Jurnal ({formatDateId(form.tanggal)})</span>
                </p>
                {editingEntry.catatanGuru && (
                  <p className="text-xs font-medium text-rose-700">
                    Catatan Guru: &ldquo;{editingEntry.catatanGuru}&rdquo;
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={cancelEdit}
                className="px-3 py-1.5 rounded-[var(--ui-radius-control)] bg-white border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 cursor-pointer shrink-0"
              >
                Batal Edit
              </button>
            </div>
          )}

          {/* Waktu & Tanggal Card */}
          <div className="ui-card space-y-3 border border-slate-200/80 p-3.5 sm:p-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Calendar className="h-[18px] w-[18px]" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-800">Waktu &amp; Tanggal Kegiatan PKL</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1">
                  <Calendar className="h-[13px] w-[13px]" /> Tanggal Kegiatan
                </label>
                <input
                  type="date"
                  value={form.tanggal}
                  max={todayStr}
                  disabled={Boolean(editingEntry)}
                  onChange={(e) => handleChange('tanggal', e.target.value)}
                  className="w-full p-3 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)] disabled:bg-slate-100 disabled:text-slate-500"
                />
                {errors.tanggal && <p className="text-rose-600 text-[11px] font-bold">{errors.tanggal}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1">
                  <Clock className="h-[13px] w-[13px]" /> Jam Masuk
                </label>
                <input
                  type="time"
                  required
                  value={form.jamMasuk}
                  onChange={(e) => handleChange('jamMasuk', e.target.value)}
                  className="w-full p-3 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1">
                  <Clock className="h-[13px] w-[13px]" /> Jam Keluar
                </label>
                <input
                  type="time"
                  required
                  value={form.jamKeluar}
                  onChange={(e) => handleChange('jamKeluar', e.target.value)}
                  className="w-full p-3 rounded-[var(--ui-radius-control)] border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)]"
                />
              </div>
            </div>
            {errors.jam && <p className="text-rose-600 text-[11px] font-bold flex items-center gap-1"><XCircle className="h-[13px] w-[13px]" /> {errors.jam}</p>}
          </div>

          {/* Form Content Cards */}
          <div className="ui-card space-y-4 border border-slate-200/80 p-3.5 sm:p-4">
            {/* Deskripsi */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1">
                <FileText className="h-[15px] w-[15px]" /> Deskripsi Kegiatan Hari Ini *
              </label>
              <textarea
                rows={5}
                value={form.kegiatan}
                onChange={(e) => handleChange('kegiatan', e.target.value)}
                placeholder="Tuliskan secara rinci pekerjaan atau tugas yang Anda laksanakan hari ini..."
                className={`w-full p-3.5 rounded-[var(--ui-radius-control)] border text-xs font-medium text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)] transition-all ${
                  errors.kegiatan ? 'border-rose-500 bg-rose-50' : 'border-slate-200'
                }`}
              />
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                {errors.kegiatan ? (
                  <span className="text-rose-600 font-bold flex items-center gap-1">
                    <XCircle className="h-[13px] w-[13px]" /> {errors.kegiatan}
                  </span>
                ) : (
                  <span>{form.kegiatan.trim().length} Karakter (Min. 20 Karakter)</span>
                )}
              </div>
            </div>

            {/* Kendala */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1">
                <Clock className="h-[15px] w-[15px]" /> Kendala yang Dihadapi *
              </label>
              <textarea
                rows={2}
                value={form.kendala}
                onChange={(e) => handleChange('kendala', e.target.value)}
                placeholder="Tuliskan kendala atau hambatan. Jika tidak ada, tulis 'Tidak ada kendala'."
                className={`w-full p-3.5 rounded-[var(--ui-radius-control)] border text-xs font-medium text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)] transition-all ${
                  errors.kendala ? 'border-rose-500 bg-rose-50' : 'border-slate-200'
                }`}
              />
              {errors.kendala && (
                <span className="text-rose-600 text-[11px] font-bold flex items-center gap-1">
                  <XCircle className="h-[13px] w-[13px]" /> {errors.kendala}
                </span>
              )}
            </div>

            {/* Solusi */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1">
                <CheckCircle2 className="h-[15px] w-[15px]" /> Solusi / Langkah Penyelesaian *
              </label>
              <textarea
                rows={2}
                value={form.solusi}
                onChange={(e) => handleChange('solusi', e.target.value)}
                placeholder="Bagaimana langkah Anda mengatasi kendala di atas?"
                className={`w-full p-3.5 rounded-[var(--ui-radius-control)] border text-xs font-medium text-slate-800 focus:outline-none focus:border-[var(--ui-primary,#064e3b)] transition-all ${
                  errors.solusi ? 'border-rose-500 bg-rose-50' : 'border-slate-200'
                }`}
              />
              {errors.solusi && (
                <span className="text-rose-600 text-[11px] font-bold flex items-center gap-1">
                  <XCircle className="h-[13px] w-[13px]" /> {errors.solusi}
                </span>
              )}
            </div>

            {submitError && (
              <div className="p-3.5 rounded-[var(--ui-radius-control)] bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <XCircle className="h-4 w-4" /> {submitError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black hover:opacity-95 border-none cursor-pointer shadow-xs flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> {editingEntry ? 'Mengirim Revisi Jurnal...' : 'Menyimpan Jurnal Hari Ini...'}
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" /> {editingEntry ? 'Simpan & Kirim Ulang Jurnal' : 'Kirim Jurnal Hari Ini'}
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ── HISTORY LOGBOOK VIEW ──────────────────────────────────────── */}
      {activeSubTab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
              Riwayat Logbook Jurnal PKL
            </h2>
            <button
              type="button"
              onClick={fetchHistory}
              className="px-3 py-1.5 rounded-[var(--ui-radius-control)] bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border-none cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className={`h-[13px] w-[13px] ${loadingHistory ? 'animate-spin' : ''}`} /> Muat Ulang
            </button>
          </div>

          {loadingHistory ? (
            <DataStateNotice state="loading" title="Memuat riwayat jurnal" />
          ) : historyError ? (
            <DataStateNotice state="error" title="Gagal memuat riwayat jurnal" description={historyError} onAction={fetchHistory} actionLabel="Coba lagi" />
          ) : historyList.length === 0 ? (
            <DataStateNotice state="empty" title="Belum ada riwayat jurnal" description="Jurnal kegiatan harian yang dikirim akan tampil di sini." onAction={() => setActiveSubTab('write')} actionLabel="Tulis jurnal" />
          ) : (
            <div className="space-y-3">
              {historyList.map((item) => {
                const statusMeta = getLogbookStatusMeta(item);
                const StatusIcon = statusMeta.Icon;
                const canEdit = statusMeta.key === 'revision' || statusMeta.key === 'pending';
                return (
                <div key={item.id || item.tanggal} className="ui-card p-5 border border-slate-200/80 space-y-3 hover:border-slate-300 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        <span className="font-black text-slate-800 text-sm">
                          {formatDateId(item.tanggal, true)}
                        </span>
                      </div>
                      {(item.jamMasuk || item.jamKeluar) && (
                        <p className="text-[11px] font-semibold text-slate-500 pl-6">
                          Jam kerja: {item.jamMasuk || '--:--'} – {item.jamKeluar || '--:--'} WIB
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-wider ${statusMeta.className}`}>
                        <StatusIcon className="h-3 w-3" />
                        <span>{statusMeta.label}</span>
                      </span>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditLogbook(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold border border-slate-200 cursor-pointer"
                          >
                            <PenLine className="h-3 w-3" />
                            <span>{statusMeta.key === 'revision' ? 'Perbaiki' : 'Edit'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLogbook(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--ui-radius-small)] bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold border border-rose-200 cursor-pointer"
                            title="Hapus Jurnal"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Hapus</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {item.catatanGuru && (
                    <div className={`p-3 rounded-[var(--ui-radius-small)] border text-xs ${
                      statusMeta.key === 'revision'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}>
                      <p className="font-black uppercase text-[9.5px] tracking-wider mb-0.5">Catatan Guru Pembimbing</p>
                      <p className="font-medium leading-relaxed">{item.catatanGuru}</p>
                    </div>
                  )}

                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="font-black text-slate-500 uppercase text-[9.5px]">Kegiatan</p>
                      <p className="font-medium text-slate-800 leading-relaxed mt-0.5">{item.kegiatan}</p>
                    </div>

                    {item.kendala && (
                      <div>
                        <p className="font-black text-amber-700 uppercase text-[9.5px]">Kendala</p>
                        <p className="font-medium text-slate-700 mt-0.5">{item.kendala}</p>
                      </div>
                    )}

                    {item.solusi && (
                      <div>
                        <p className="font-black text-emerald-700 uppercase text-[9.5px]">Solusi</p>
                        <p className="font-medium text-slate-700 mt-0.5">{item.solusi}</p>
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Contextual Mobile FAB: Tulis Jurnal Baru saat melihat Riwayat */}
      {activeSubTab === 'history' && (
        <button
          type="button"
          onClick={() => {
            setActiveSubTab('write');
            setEditingEntry(null);
            setSubmitDone(false);
          }}
          aria-label="Tulis jurnal PKL"
          title="Tulis Jurnal PKL"
          className="md:hidden fixed bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] right-4 z-[80] w-13 h-13 rounded-full bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] text-white shadow-lg border border-white/25 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 px-4 py-3 rounded-[var(--ui-radius-control)] shadow-lg font-bold text-xs flex items-center gap-2 text-white z-[160] ${toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'}`}>
          {toast.type === 'error' ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} {toast.message}
        </div>
      )}
    </div>
  );
};

export default Logbook;
