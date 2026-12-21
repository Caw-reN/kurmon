import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText, Loader2, ChevronRight, Search, Award, PenLine,
  GitMerge, CheckCircle2, XCircle, ArrowRight, AlertCircle
} from '../../../components/ui/publicIconComponents.js';
import { Avatar } from '../../../components/monitoring/ui/index.js';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import { Button, Modal } from '../../../components/ui.jsx';
import { calculatePklGradeSummary } from '../../../utils/pklDocuments.js';
import useAuthStore from '../../../store/monitoring/authStore.js';

const getAuthToken = (user) => {
  if (user?.authToken) return user.authToken;
  try {
    const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw)?.authToken || null : null;
  } catch {
    return null;
  }
};

const getStatusBadgeStyle = (status) => {
  const st = String(status || 'aktif').toLowerCase();
  if (st === 'aktif' || st === 'active') return { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Aktif' };
  if (st === 'selesai') return { cls: 'bg-sky-50 text-sky-700 border-sky-200', label: 'Selesai' };
  if (st === 'belum_mulai') return { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Belum Mulai' };
  if (st === 'menunggu_verifikasi') return { cls: 'bg-indigo-50 text-indigo-700 border-indigo-200', label: 'Menunggu Verifikasi' };
  return { cls: 'bg-slate-100 text-slate-600 border-slate-200', label: st.replaceAll('_', ' ') };
};

const SiswaCard = ({ siswa, grade, onOpenGrade }) => {
  const [expanded, setExpanded] = useState(false);
  const badge = getStatusBadgeStyle(siswa.status);
  const hadir = Number(siswa.total_hadir || 0);
  const izin = Number(siswa.total_izin || 0);
  const sakit = Number(siswa.total_sakit || 0);
  const alpa = Number(siswa.total_absen || 0);

  return (
    <div className="bg-white border border-slate-200/80 shadow-xs rounded-[var(--ui-radius-card)] overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center gap-3.5 text-left p-4 bg-transparent hover:bg-slate-50 transition-colors cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <Avatar name={siswa.name || siswa.nis || '?'} size="lg" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <p className="font-bold text-slate-800 truncate">{siswa.name || siswa.username || 'Siswa'}</p>
            <span className={`px-2 py-0.5 rounded-[var(--ui-radius-small)] border text-[10px] font-bold ${badge.cls}`}>
              {badge.label}
            </span>
            {grade && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] border bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold">
                <Award className="h-3 w-3" />
                <span>Nilai {grade.nilaiAkhir} ({grade.huruf})</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 truncate">
            {siswa.class_name || siswa.kelas || siswa.class || '-'} · NIS {siswa.nis} · {siswa.company_name || 'Belum ditempatkan'}
          </p>
        </div>
        <div className="text-slate-400 shrink-0">
          <ChevronRight className={`h-4 w-4 transition-transform ${expanded ? '-rotate-90' : 'rotate-90'}`} />
        </div>
      </button>

      {expanded && (
        <div className="border-t border-slate-200/80 p-4 space-y-3 bg-slate-50/70">
          <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-small)] p-3">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Tempat PKL</p>
            <p className="text-sm font-semibold text-slate-800">
              {siswa.company_name || (siswa.location_id ? `Lokasi #${siswa.location_id}` : 'Belum ditentukan')}
            </p>
            {siswa.company_address && (
              <p className="text-xs text-slate-500 mt-0.5">{siswa.company_address}</p>
            )}
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'Hadir', value: hadir, cls: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
              { label: 'Izin', value: izin, cls: 'text-sky-700 bg-sky-50 border-sky-200/80' },
              { label: 'Sakit', value: sakit, cls: 'text-amber-700 bg-amber-50 border-amber-200/80' },
              { label: 'Alpa', value: alpa, cls: 'text-rose-700 bg-rose-50 border-rose-200/80' },
            ].map(stat => (
              <div key={stat.label} className={`rounded-[var(--ui-radius-small)] border px-2.5 py-2 text-center ${stat.cls}`}>
                <p className="text-[10px] font-bold uppercase opacity-80">{stat.label}</p>
                <p className="text-base font-black font-mono">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-small)] p-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Periode PKL</p>
              <p className="text-xs font-semibold text-slate-700">
                {siswa.start_date || siswa.end_date ? `${siswa.start_date || '-'} s.d. ${siswa.end_date || '-'}` : 'Mengikuti jadwal sekolah'}
              </p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-small)] p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Penilaian PKL</p>
                {grade ? (
                  <p className="text-xs font-bold text-emerald-700">
                    {grade.nilaiAkhir} · {grade.huruf} ({grade.predikat})
                  </p>
                ) : (
                  <p className="text-xs text-slate-400">Belum dinilai</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenGrade(siswa)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>{grade ? 'Edit Nilai' : 'Input Nilai'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SiswaBinaan = () => {
  const { user } = useAuthStore();
  const [activeSubTab, setActiveSubTab] = useState('siswa');
  const [siswas, setSiswas] = useState([]);
  const [gradesMap, setGradesMap] = useState({});
  const [mutasiList, setMutasiList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [submittingMutasiId, setSubmittingMutasiId] = useState(null);
  const [toast, setToast] = useState(null);
  const [gradeModal, setGradeModal] = useState({
    open: false,
    student: null,
    sikap: 85,
    teknis: 85,
    laporan: 85,
    nomorSertifikat: '',
    catatan: '',
    saving: false,
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const token = getAuthToken(user);
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    try {
      const [stuRes, gradesRes, mutasiRes] = await Promise.all([
        fetch('/api/monitoring/pkl-students', { headers }),
        fetch('/api/pkl/grades', { headers }).catch(() => null),
        fetch('/api/pkl/mutasi', { headers }).catch(() => null),
      ]);
      const stuData = await stuRes.json().catch(() => ({}));
      if (!stuRes.ok || !stuData?.ok || !Array.isArray(stuData.data)) {
        throw new Error(stuData?.error || 'Gagal memuat daftar siswa bimbingan.');
      }
      setSiswas(stuData.data);

      if (gradesRes && gradesRes.ok) {
        const gJson = await gradesRes.json().catch(() => ({}));
        if (gJson?.ok && gJson.data && typeof gJson.data === 'object') setGradesMap(gJson.data);
      }
      if (mutasiRes && mutasiRes.ok) {
        const mJson = await mutasiRes.json().catch(() => ({}));
        if (mJson?.ok && Array.isArray(mJson.data)) setMutasiList(mJson.data);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const filteredSiswas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return siswas;
    return siswas.filter(s =>
      String(s.name || s.username || '').toLowerCase().includes(q) ||
      String(s.nis || '').toLowerCase().includes(q) ||
      String(s.class_name || s.kelas || '').toLowerCase().includes(q) ||
      String(s.company_name || '').toLowerCase().includes(q)
    );
  }, [siswas, searchTerm]);

  const pendingMutasiCount = useMemo(
    () => mutasiList.filter(m => String(m.final_status || 'pending') === 'pending' && String(m.acc_pembimbing || 'pending') === 'pending').length,
    [mutasiList]
  );

  const openGradeModal = (student) => {
    const existing = gradesMap[student.nis] || {};
    setGradeModal({
      open: true,
      student,
      sikap: existing.sikap ?? 85,
      teknis: existing.teknis ?? 85,
      laporan: existing.laporan ?? 85,
      nomorSertifikat: existing.nomorSertifikat || `SERT-PKL/${student.nis}/${new Date().getFullYear()}`,
      catatan: existing.catatan || '',
      saving: false,
    });
  };

  const handleSaveGrade = async (e) => {
    e.preventDefault();
    if (!gradeModal.student) return;
    setGradeModal(prev => ({ ...prev, saving: true }));
    const token = getAuthToken(user);
    try {
      const res = await fetch(`/api/pkl/grades/${encodeURIComponent(gradeModal.student.nis)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          sikap: gradeModal.sikap,
          teknis: gradeModal.teknis,
          laporan: gradeModal.laporan,
          nomorSertifikat: gradeModal.nomorSertifikat,
          catatan: gradeModal.catatan,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setGradesMap(prev => ({ ...prev, [gradeModal.student.nis]: data.data }));
        setGradeModal({ open: false, student: null, sikap: 85, teknis: 85, laporan: 85, nomorSertifikat: '', catatan: '', saving: false });
        showToast(`Nilai PKL ${gradeModal.student.name || gradeModal.student.nis} berhasil disimpan!`);
      } else {
        showToast(data?.error || 'Gagal menyimpan nilai PKL.', 'error');
        setGradeModal(prev => ({ ...prev, saving: false }));
      }
    } catch {
      showToast('Gagal terhubung ke server.', 'error');
      setGradeModal(prev => ({ ...prev, saving: false }));
    }
  };

  const handleMutasiAction = async (id, status) => {
    const label = status === 'acc' ? 'MENYETUJUI (ACC Pembimbing)' : 'MENOLAK';
    const msg = `Yakin ingin ${label} pengajuan mutasi siswa ini?`;
    const ok = typeof window !== 'undefined' && typeof window.confirmAsync === 'function'
      ? await window.confirmAsync(msg)
      : (typeof window !== 'undefined' && typeof window.confirm === 'function' ? await Promise.resolve(window.confirm(msg)) : true);
    if (!ok) return;
    setSubmittingMutasiId(id);
    const token = getAuthToken(user);
    try {
      const res = await fetch(`/api/pkl/mutasi/${id}/acc`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        showToast(status === 'acc' ? 'Mutasi disetujui oleh Pembimbing.' : 'Pengajuan mutasi ditolak.');
        fetchAll();
      } else {
        showToast(data?.error || 'Gagal memproses mutasi.', 'error');
      }
    } catch {
      showToast('Gagal terhubung ke server.', 'error');
    } finally {
      setSubmittingMutasiId(null);
    }
  };

  const previewSummary = calculatePklGradeSummary({
    sikap: gradeModal.sikap,
    teknis: gradeModal.teknis,
    laporan: gradeModal.laporan,
  });

  return (
    <div className="space-y-4 sm:space-y-5">
      {toast && (
        <div className={`fixed bottom-20 md:bottom-6 right-5 z-[110] px-4 py-3 rounded-[var(--ui-radius-control)] shadow-md text-xs font-bold text-white flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Siswa Bimbingan</h1>
          {!loading && !loadError && (
            <p className="text-sm text-slate-500 mt-0.5">
              {siswas.length} siswa PKL · {Object.keys(gradesMap).length} sudah dinilai
            </p>
          )}
        </div>
        <div className="flex items-center p-1 bg-white border border-slate-200/80 rounded-[var(--ui-radius-control)] shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveSubTab('siswa')}
            className={`px-3 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-bold transition-colors cursor-pointer ${
              activeSubTab === 'siswa' ? 'bg-[var(--ui-primary)] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Binaan ({siswas.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('mutasi')}
            className={`px-3 py-1.5 rounded-[var(--ui-radius-small)] text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'mutasi' ? 'bg-[var(--ui-primary)] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <GitMerge className="h-3.5 w-3.5" />
            <span>Mutasi ({mutasiList.length})</span>
            {pendingMutasiCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-900 text-[10px] font-black">
                {pendingMutasiCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {loading ? (
        <div role="status" aria-label="Memuat siswa bimbingan" className="flex items-center justify-center bg-white border border-slate-200/80 p-8 rounded-[var(--ui-radius-card)]">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--ui-primary)]" />
        </div>
      ) : loadError ? (
        <DataStateNotice
          state="error"
          title="Gagal memuat data bimbingan"
          description="Periksa koneksi Anda lalu coba muat ulang."
          onRetry={fetchAll}
        />
      ) : activeSubTab === 'siswa' ? (
        <div className="space-y-3">
          {siswas.length > 0 && (
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Cari nama siswa, NIS, kelas, atau perusahaan..."
                className="w-full h-10 pl-9 pr-3 text-xs font-medium bg-white border border-slate-200/80 rounded-[var(--ui-radius-control)] focus:outline-none focus:border-[var(--ui-primary)]"
              />
            </div>
          )}

          {filteredSiswas.length === 0 ? (
            <div className="p-10 text-center text-slate-500 bg-white border border-dashed border-slate-300 rounded-[var(--ui-radius-card)]">
              <FileText className="mx-auto mb-3 h-10 w-10 opacity-50" />
              <p className="font-semibold">
                {searchTerm ? 'Tidak ada siswa bimbingan yang cocok.' : 'Belum ada siswa PKL yang terdaftar.'}
              </p>
              <p className="text-xs mt-1 text-slate-400">
                {searchTerm ? 'Coba kata kunci pencarian lain.' : 'Data akan muncul otomatis setelah Hubin menugaskan siswa.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSiswas.map(s => (
                <SiswaCard
                  key={s.id || s.nis}
                  siswa={s}
                  grade={gradesMap[s.nis]}
                  onOpenGrade={openGradeModal}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {mutasiList.length === 0 ? (
            <div className="p-10 text-center text-slate-500 bg-white border border-dashed border-slate-300 rounded-[var(--ui-radius-card)]">
              <GitMerge className="mx-auto mb-3 h-10 w-10 opacity-50" />
              <p className="font-semibold">Belum ada pengajuan mutasi dari siswa binaan.</p>
              <p className="text-xs mt-1 text-slate-400">Permohonan pindah tempat PKL siswa akan muncul di sini untuk persetujuan pembimbing.</p>
            </div>
          ) : (
            mutasiList.map(m => {
              const isPendingPembimbing = String(m.final_status || 'pending') === 'pending' && String(m.acc_pembimbing || 'pending') === 'pending';
              const isBusy = submittingMutasiId === m.id;
              return (
                <div key={m.id} className="bg-white border border-slate-200/80 shadow-xs rounded-[var(--ui-radius-card)] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={m.student_name || m.nis || 'S'} size="sm" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-800 truncate">{m.student_name || m.nis}</p>
                        <p className="text-[11px] text-slate-500">{m.nis} · {m.class_name || '-'}</p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-[var(--ui-radius-small)] border text-[10px] font-bold uppercase shrink-0 ${
                      m.final_status === 'acc'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : m.final_status === 'rejected'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {m.final_status === 'acc' ? 'Disetujui Final' : m.final_status === 'rejected' ? 'Ditolak' : 'Proses'}
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-small)] p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-bold text-slate-400 block uppercase">Lokasi Lama</span>
                      <span className="font-semibold text-slate-700 truncate block">{m.old_pt_name || '-'}</span>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                    <div className="min-w-0 flex-1 text-right">
                      <span className="text-[10px] font-bold text-[var(--ui-primary)] block uppercase">Lokasi Baru</span>
                      <span className="font-semibold text-[var(--ui-primary)] truncate block">{m.new_pt_name || m.new_pt_name_temp || '-'}</span>
                    </div>
                  </div>

                  {m.alasan && (
                    <p className="text-xs text-slate-600 bg-amber-50/60 border border-amber-100 rounded-[var(--ui-radius-small)] p-2.5">
                      Alasan: {m.alasan}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'Walas', val: m.acc_walas },
                        { label: 'Pembimbing', val: m.acc_pembimbing },
                        { label: 'Kaprog', val: m.acc_kaprog },
                        { label: 'Hubin', val: m.acc_hubin },
                      ].map(st => {
                        const v = String(st.val || 'pending').toLowerCase();
                        const cls = v === 'acc'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : v === 'rejected'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200';
                        return (
                          <span key={st.label} className={`px-2 py-0.5 rounded-[var(--ui-radius-small)] border text-[10px] font-bold ${cls}`}>
                            {st.label}: {v === 'acc' ? 'ACC' : v === 'rejected' ? 'Tolak' : 'Pending'}
                          </span>
                        );
                      })}
                    </div>

                    {isPendingPembimbing && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMutasiAction(m.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ui-radius-control)] bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMutasiAction(m.id, 'acc')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>ACC Pembimbing</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {gradeModal.open && gradeModal.student && (
        <Modal
          isOpen={gradeModal.open}
          onClose={() => !gradeModal.saving && setGradeModal(prev => ({ ...prev, open: false }))}
          title={`Input Nilai PKL — ${gradeModal.student.name || gradeModal.student.nis}`}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveGrade} className="space-y-4">
            <div className="p-3 rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200/80 text-xs space-y-0.5">
              <div className="font-bold text-slate-800">
                {gradeModal.student.name || gradeModal.student.nis} ({gradeModal.student.class_name || '-'})
              </div>
              <div className="text-slate-500">
                NIS: {gradeModal.student.nis} · Mitra: {gradeModal.student.company_name || 'Belum ditempatkan'}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Sikap (30%)</label>
                <input
                  type="number" min={0} max={100} required
                  value={gradeModal.sikap}
                  onChange={e => setGradeModal(prev => ({ ...prev, sikap: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Teknis (50%)</label>
                <input
                  type="number" min={0} max={100} required
                  value={gradeModal.teknis}
                  onChange={e => setGradeModal(prev => ({ ...prev, teknis: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Laporan (20%)</label>
                <input
                  type="number" min={0} max={100} required
                  value={gradeModal.laporan}
                  onChange={e => setGradeModal(prev => ({ ...prev, laporan: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs font-mono font-bold rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
                />
              </div>
            </div>

            <div className="p-3 rounded-[var(--ui-radius-small)] bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-800">Pratinjau Nilai Akhir</span>
              <span className="font-black font-mono text-emerald-900 text-sm">
                {previewSummary.nilaiAkhir} · {previewSummary.huruf} ({previewSummary.predikat})
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Catatan Pembimbing (Opsional)</label>
              <textarea
                rows={2}
                value={gradeModal.catatan}
                onChange={e => setGradeModal(prev => ({ ...prev, catatan: e.target.value }))}
                placeholder="Catatan capaian kompetensi siswa selama PKL..."
                className="w-full p-2.5 text-xs rounded-[var(--ui-radius-control)] border border-slate-200 focus:outline-none focus:border-[var(--ui-primary)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={gradeModal.saving} onClick={() => setGradeModal(prev => ({ ...prev, open: false }))}>
                Batal
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={gradeModal.saving}>
                {gradeModal.saving ? 'Menyimpan...' : 'Simpan Nilai'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default SiswaBinaan;
