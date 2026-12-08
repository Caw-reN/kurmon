import React, { useState, useEffect, useCallback } from 'react';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import { studentIcons } from '../../../components/monitoring/ui/studentIcons.js';
import { publicIcons } from '../../../components/monitoring/ui/publicIcons.js';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import useAuthStore from '../../../store/monitoring/authStore.js';

/**
 * AdministrasiSiswa.jsx — Dedicated PKL Administration Portal.
 * Clean, modern, responsive, matches Student Dashboard Header Banner, Theme Colors, Radius & Shadows.
 */

const AdministrasiSiswa = () => {
  const { user } = useAuthStore();

  const [activeTab, setActiveTab] = useState('surat'); // 'surat' | 'konfirmasi' | 'mutasi'
  const [loading, setLoading] = useState(false);

  // Modals
  const [showSuratModal, setShowSuratModal] = useState(false);
  const [showMutasiModal, setShowMutasiModal] = useState(false);

  // Data
  const [suratList, setSuratList] = useState([]);
  const [mutasiList, setMutasiList] = useState([]);
  const [pklRecord, setPklRecord] = useState(null);

  // Form Pengajuan Surat
  const [formSurat, setFormSurat] = useState({ 
    pt_name: "", 
    pt_address: "", 
    students: [{ nis: user?.username || user?.nis || "", nama: user?.name || user?.nama || "", kelas: user?.class_name || user?.kelas || "", nisn: "" }] 
  });
  
  // Form Mutasi
  const [formMutasi, setFormMutasi] = useState({ new_pt_name: "", alasan: "" });
  const [suratError, setSuratError] = useState("");
  const [mutasiError, setMutasiError] = useState("");
  const [toast, setToast] = useState(null);


  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchSurat = async () => {
    try {
      const token = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
      const res = await fetch("/api/pkl/surat-pengantar", {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (data.ok && Array.isArray(data.data)) {
        setSuratList(data.data);
      } else {
        setSuratList([]);
      }
    } catch {
      setSuratList([]);
    }
  };

  const fetchMutasi = async () => {
    try {
      const token = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
      const res = await fetch("/api/pkl/mutasi", {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (data.ok && Array.isArray(data.data)) setMutasiList(data.data);
    } catch (e) { console.error(e); }
  };

  const fetchPklRecord = useCallback(async () => {
    try {
      const token = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
      const res = await fetch('/api/monitoring/pkl-students', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json();
      const nis = String(user?.nis || user?.username || '').trim();
      setPklRecord(data.ok && Array.isArray(data.data) && nis
        ? (data.data.find((record) => String(record.nis || '').trim() === nis) || null)
        : null);
    } catch {
      setPklRecord(null);
    }
  }, [user?.nis, user?.username]);

  useEffect(() => {
    fetchSurat();
    fetchMutasi();
    fetchPklRecord();
  }, [fetchPklRecord]);

  const handleAddStudent = () => {
    setFormSurat(prev => ({
      ...prev,
      students: [...prev.students, { nis: "", nama: "", kelas: "", nisn: "" }]
    }));
  };

  const handleRemoveStudent = (index) => {
    if (formSurat.students.length <= 1) return;
    setFormSurat(prev => ({
      ...prev,
      students: prev.students.filter((_, i) => i !== index)
    }));
  };

  const handleStudentChange = (index, field, value) => {
    setFormSurat(prev => {
      const updated = [...prev.students];
      updated[index][field] = value;
      return { ...prev, students: updated };
    });
  };

  const handleCreateSurat = async (e) => {
    e.preventDefault();
    if (loading) return;
    setSuratError("");

    if (!formSurat.pt_name.trim() || !formSurat.pt_address.trim()) {
      setSuratError("Nama PT dan Alamat PT wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const token = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
      const res = await fetch("/api/pkl/surat-pengantar", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(formSurat)
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        showToast("Pengajuan Surat Pengantar berhasil dikirim!");
        setShowSuratModal(false);
        setFormSurat({ 
          pt_name: "", 
          pt_address: "", 
          students: [{ nis: user?.username || "", nama: user?.name || "", kelas: user?.class_name || "", nisn: "" }] 
        });
        fetchSurat();
      } else {
        setSuratError(data?.error || "Server belum mengonfirmasi pengajuan. Periksa riwayat sebelum mengirim ulang.");
      }
    } catch {
      setSuratError('Koneksi terputus. Periksa riwayat sebelum mengirim ulang.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMutasi = async (e) => {
    e.preventDefault();
    if (loading) return;
    setMutasiError("");

    if (!formMutasi.new_pt_name.trim() || !formMutasi.alasan.trim()) {
      setMutasiError("Nama Perusahaan Baru dan Alasan Mutasi wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const token = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
      const res = await fetch("/api/pkl/mutasi", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(formMutasi)
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        showToast("Pengajuan Mutasi PKL berhasil dikirimkan!");
        setShowMutasiModal(false);
        setFormMutasi({ new_pt_name: "", alasan: "" });
        fetchMutasi();
      } else {
        setMutasiError(data?.error || "Server belum mengonfirmasi pengajuan. Periksa riwayat sebelum mengirim ulang.");
      }
    } catch {
      setMutasiError('Koneksi terputus. Periksa riwayat sebelum mengirim ulang.');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const normalized = String(status || '').trim().toLowerCase();
    switch (normalized) {
      case 'stamped':
      case 'stempel_selesai':
        return <span className="rounded-[var(--ui-radius-small)] bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">Sudah distempel</span>;
      case 'disetujui':
      case 'acc':
      case 'acc_hubin':
        return <span className="rounded-[var(--ui-radius-small)] bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">Disetujui</span>;
      case 'acc_pembimbing':
        return <span className="bg-sky-100 text-sky-800 border border-sky-300 px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-black">ACC PEMBIMBING</span>;
      case 'ditolak':
      case 'rejected':
        return <span className="bg-rose-100 text-rose-800 border border-rose-300 px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-black">DITOLAK</span>;
      default:
        return <span className="bg-amber-100 text-amber-800 border border-amber-300 px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-black">MENUNGGU VERIFIKASI</span>;
    }
  };

  return (
    <div className="w-full min-w-0 space-y-3 sm:space-y-4 font-sans text-slate-800">
      
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-5 right-5 z-[110] px-4 py-3 rounded-[var(--ui-radius-card)] shadow-sm border text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-3 ${
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <img src={toast.type === 'error' ? publicIcons.statusDanger : publicIcons.statusSuccess} alt="" className="h-4 w-4 object-contain" />
          <span>{toast.message}</span>
        </div>
      )}

      {/* ── 1. HEADER BANNER MATCHING DASHBOARD DESIGN ── */}
      <PageHeader showOnMobile title="Administrasi PKL" iconSrc={studentIcons.administrasi} />
      <div className="ui-card flex gap-1 overflow-x-auto p-1.5" role="tablist" aria-label="Layanan administrasi PKL">
        {[
          ['surat', 'Surat pengantar', publicIcons.document],
          ['konfirmasi', 'Penempatan', publicIcons.warehouse],
          ['mutasi', 'Pindah PKL', publicIcons.swap],
        ].map(([id, label, iconSrc]) => (
          <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)}
            className={`flex min-w-max flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--ui-radius-small)] px-2.5 py-2 text-xs font-semibold transition-colors ${activeTab === id ? 'bg-[var(--ui-primary)] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}>
            <img src={iconSrc} alt="" className={`h-[15px] w-[15px] object-contain ${activeTab === id ? 'brightness-0 invert' : ''}`} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {activeTab === 'surat' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold leading-snug text-slate-900 flex items-center gap-2">
              <img src={publicIcons.document} alt="" className="h-4 w-4 object-contain" /> Pengajuan surat pengantar
            </h2>

            <button
              type="button"
              onClick={() => { setSuratError(''); setShowSuratModal(true); }}
              className="px-4 py-2.5 rounded-[var(--ui-radius-control,16px)] bg-[var(--ui-primary,#064e3b)] hover:opacity-90 text-white text-xs font-black flex items-center gap-2 border-none cursor-pointer shadow-sm transition-all active:scale-[0.98]"
            >
              <img src={publicIcons.plus} alt="" className="h-4 w-4 object-contain brightness-0 invert" />
              <span>Ajukan surat</span>
            </button>
          </div>

          {suratList.length === 0 ? (
            <DataStateNotice state="empty" title="Belum ada surat pengantar" description="Gunakan tombol di atas untuk mengajukan surat." />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {suratList.map((item) => (
                <div key={item.id} className="ui-card space-y-2.5 p-3.5 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-semibold text-slate-900">{item.pt_name}</h3>
                      <p className="mt-0.5 break-words text-xs text-slate-600">{item.pt_address}</p>
                    </div>
                    {getStatusBadge(item.status)}
                  </div>
                  <p className="text-xs text-slate-500">Diajukan {item.created_at
                        ? new Date(item.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
                        : 'Belum tersedia'}
                  </p>
                  {Array.isArray(item.students) && item.students.length > 0 && <details className="border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <summary className="cursor-pointer font-semibold text-[var(--ui-primary)]">Lihat anggota tim ({item.students.length})</summary>
                    <ul className="mt-2 space-y-1">{item.students.map((st, idx) => <li key={idx} className="break-words">{st.nama} · {st.kelas} · NIS {st.nis}</li>)}</ul>
                  </details>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: KONFIRMASI TEMPAT PKL */}
      {activeTab === 'konfirmasi' && (
        <div className="ui-card space-y-3 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><img src={publicIcons.warehouse} alt="" className="h-4 w-4 object-contain" /> Penempatan saya</h2>
            <span className="rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">{pklRecord?.status ? String(pklRecord.status).replaceAll('_', ' ') : 'Belum ditetapkan'}</span>
          </div>
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-[var(--ui-radius-small)] bg-slate-50 p-3"><p className="text-slate-500">Perusahaan</p><p className="mt-1 break-words font-semibold text-slate-900">{pklRecord?.company_name || 'Belum ditetapkan'}</p></div>
            <div className="rounded-[var(--ui-radius-small)] bg-slate-50 p-3"><p className="text-slate-500">Pembimbing</p><p className="mt-1 font-semibold text-slate-900">{pklRecord?.teacher_name || pklRecord?.teacher_code || 'Belum ditetapkan'}</p></div>
          </div>
          <p className="text-xs text-slate-600">{pklRecord?.start_date || pklRecord?.end_date
            ? `Periode: ${pklRecord.start_date || 'belum ditentukan'} – ${pklRecord.end_date || 'belum ditentukan'}`
            : 'Periode pelaksanaan belum ditentukan.'}</p>
          <p className="border-t border-slate-100 pt-2 text-xs text-slate-600">Sudah menerima surat balasan perusahaan? Hubungi pembimbing atau Hubin untuk memperbarui penempatan.</p>
        </div>
      )}

      {/* TAB 3: MUTASI PKL */}
      {activeTab === 'mutasi' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold leading-snug text-slate-900 flex items-center gap-2">
              <img src={publicIcons.swap} alt="" className="h-4 w-4 object-contain" /> Pengajuan pindah tempat
            </h2>

            <button
              type="button"
              onClick={() => { setMutasiError(''); setShowMutasiModal(true); }}
              className="px-4 py-2.5 rounded-[var(--ui-radius-control,16px)] bg-amber-600 hover:opacity-90 text-white text-xs font-black flex items-center gap-2 border-none cursor-pointer shadow-sm transition-all active:scale-[0.98]"
            >
              <img src={publicIcons.plus} alt="" className="h-4 w-4 object-contain brightness-0 invert" />
              <span>Ajukan pindah</span>
            </button>
          </div>

          {mutasiList.length === 0 ? (
            <DataStateNotice state="empty" title="Belum ada pengajuan pindah PKL" description="Ajukan setelah mendapat persetujuan dari sekolah." />
          ) : (
            <div className="space-y-3">
              {mutasiList.map((item) => (
                <div key={item.id} className="ui-card flex flex-col justify-between gap-2 p-3.5 sm:flex-row sm:items-center sm:p-4">
                  <div>
                    <span className="text-xs font-semibold text-slate-500">Perusahaan tujuan</span>
                    <h3 className="text-sm font-semibold text-slate-900">{item.new_pt_name}</h3>
                    <p className="text-xs text-slate-500 font-semibold mt-1">Alasan: {item.alasan}</p>
                  </div>

                  <div className="flex items-center gap-3">
                    {getStatusBadge(item.final_status || item.status || item.acc_hubin || item.acc_pembimbing)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Form Surat Pengantar */}
      {showSuratModal && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4" onClick={() => setShowSuratModal(false)}>
          <div className="max-h-[90dvh] w-full max-w-lg space-y-5 overflow-y-auto rounded-t-[var(--ui-radius-card)] border border-slate-100 bg-white p-4 shadow-[var(--ui-shadow-modal)] sm:rounded-[var(--ui-radius-card)] sm:p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
                <img src={publicIcons.document} alt="" className="h-[18px] w-[18px] object-contain" /> Form Surat Pengantar PKL
              </h3>
              <button type="button" onClick={() => setShowSuratModal(false)} aria-label="Tutup formulir surat pengantar" className="text-slate-600 hover:text-slate-600 border-none bg-transparent cursor-pointer">
                <img src={publicIcons.close} alt="" className="h-[18px] w-[18px] object-contain" />
              </button>
            </div>

            {suratError && (
              <div className="p-3 rounded-[var(--ui-radius-control,16px)] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                {suratError}
              </div>
            )}

            <form onSubmit={handleCreateSurat} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">Nama Perusahaan / Instansi (PT)</label>
                <input
                  type="text"
                  value={formSurat.pt_name}
                  onChange={(e) => setFormSurat(prev => ({ ...prev, pt_name: e.target.value }))}
                  placeholder="Contoh: PT. TELKOM INDONESIA"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control,16px)] px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">Alamat Lengkap Perusahaan</label>
                <textarea
                  value={formSurat.pt_address}
                  onChange={(e) => setFormSurat(prev => ({ ...prev, pt_address: e.target.value }))}
                  placeholder="Tuliskan alamat lengkap perusahaan..."
                  rows={2}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control,16px)] px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-medium"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-700">Anggota Tim Siswa</label>
                  <button type="button" onClick={handleAddStudent} className="text-xs font-bold text-emerald-600 hover:underline cursor-pointer border-none bg-transparent">
                    + Tambah Anggota
                  </button>
                </div>

                {formSurat.students.map((st, idx) => (
                  <div key={idx} className="p-3 rounded-[var(--ui-radius-control,16px)] bg-slate-50 border border-slate-200 space-y-2 relative">
                    {formSurat.students.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStudent(idx)}
                        aria-label={`Hapus anggota tim ${idx + 1}`}
                        className="absolute top-2 right-2 text-rose-500 hover:text-rose-700 border-none bg-transparent cursor-pointer"
                      >
                        <img src={publicIcons.deleteDanger} alt="" className="h-3.5 w-3.5 object-contain" />
                      </button>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Nama Siswa"
                        value={st.nama}
                        onChange={(e) => handleStudentChange(idx, 'nama', e.target.value)}
                        className="bg-white border border-slate-200 rounded-[var(--ui-radius-small,12px)] px-3 py-1.5 text-xs font-bold text-slate-800"
                      />
                      <input
                        type="text"
                        placeholder="NIS"
                        value={st.nis}
                        onChange={(e) => handleStudentChange(idx, 'nis', e.target.value)}
                        className="bg-white border border-slate-200 rounded-[var(--ui-radius-small,12px)] px-3 py-1.5 text-xs font-bold text-slate-800"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowSuratModal(false)}
                  className="flex-1 py-2.5 rounded-[var(--ui-radius-control,16px)] border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit" disabled={loading}
                  className="flex-1 py-2.5 rounded-[var(--ui-radius-control,16px)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black hover:opacity-90 cursor-pointer border-none shadow-sm"
                >
                  {loading ? 'Mengirim…' : 'Kirim pengajuan surat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Form Mutasi */}
      {showMutasiModal && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4" onClick={() => setShowMutasiModal(false)}>
          <div className="max-h-[90dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-t-[var(--ui-radius-card)] border border-slate-100 bg-white p-4 shadow-[var(--ui-shadow-modal)] sm:rounded-[var(--ui-radius-card)] sm:p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
                <img src={publicIcons.swap} alt="" className="h-[18px] w-[18px] object-contain" /> Ajukan pindah tempat PKL
              </h3>
              <button type="button" onClick={() => setShowMutasiModal(false)} aria-label="Tutup formulir pindah PKL" className="text-slate-600 hover:text-slate-600 border-none bg-transparent cursor-pointer">
                <img src={publicIcons.close} alt="" className="h-[18px] w-[18px] object-contain" />
              </button>
            </div>

            {mutasiError && (
              <div className="p-3 rounded-[var(--ui-radius-control,16px)] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                {mutasiError}
              </div>
            )}

            <form onSubmit={handleCreateMutasi} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">Nama Perusahaan Tujuan Baru</label>
                <input
                  type="text"
                  value={formMutasi.new_pt_name}
                  onChange={(e) => setFormMutasi(prev => ({ ...prev, new_pt_name: e.target.value }))}
                  placeholder="Contoh: PT. PLN INDONESIA"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control,16px)] px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-amber-500 font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">Alasan Pindah / Mutasi</label>
                <textarea
                  value={formMutasi.alasan}
                  onChange={(e) => setFormMutasi(prev => ({ ...prev, alasan: e.target.value }))}
                  placeholder="Tuliskan alasan pengajuan mutasi..."
                  rows={3}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control,16px)] px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-amber-500 font-medium"
                />
              </div>

              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowMutasiModal(false)}
                  className="flex-1 py-2.5 rounded-[var(--ui-radius-control,16px)] border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit" disabled={loading}
                  className="flex-1 py-2.5 rounded-[var(--ui-radius-control,16px)] bg-amber-600 text-white text-xs font-black hover:opacity-90 cursor-pointer border-none shadow-sm"
                >
                  {loading ? 'Mengirim…' : 'Kirim pengajuan pindah'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdministrasiSiswa;
