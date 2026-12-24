import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Trash2, FileText, XCircle, CheckCircle2, Printer, Award, Building2, MapPin } from '../../../components/ui/publicIconComponents.js';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { getDatabaseSnapshot } from '../../../utils/dataSource.js';
import { buildSuratPengantarHtml, buildSertifikatPklHtml, openPrintDocument } from '../../../utils/pklDocuments.js';

/**
 * AdministrasiSiswa.jsx — Dedicated PKL Administration Portal.
 * Clean, modern, responsive, matches Student Dashboard Header Banner, Theme Colors, Radius & Shadows.
 */

const getSessionId = (user) => {
  if (user?.sessionId) return user.sessionId;
  try {
    const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw)?.sessionId || null : null;
  } catch {
    return null;
  }
};

const resolveMutasiDisplayStatus = (item) => {
  const finalStatus = String(item?.final_status || '').trim().toLowerCase();
  if (finalStatus === 'acc' || finalStatus === 'disetujui' || finalStatus === 'rejected' || finalStatus === 'ditolak') {
    return finalStatus;
  }
  const hubin = String(item?.acc_hubin || '').trim().toLowerCase();
  if (hubin === 'acc' || hubin === 'rejected') return hubin;
  const kaprog = String(item?.acc_kaprog || '').trim().toLowerCase();
  if (kaprog === 'rejected') return 'rejected';
  if (kaprog === 'acc') return 'acc_kaprog';
  const pembimbing = String(item?.acc_pembimbing || '').trim().toLowerCase();
  if (pembimbing === 'rejected') return 'rejected';
  if (pembimbing === 'acc') return 'acc_pembimbing';
  const walas = String(item?.acc_walas || '').trim().toLowerCase();
  if (walas === 'rejected') return 'rejected';
  if (walas === 'acc') return 'acc_walas';
  return 'pending';
};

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
  const [verifiedLocations, setVerifiedLocations] = useState([]);
  const [pklRecord, setPklRecord] = useState(null);
  const [myGrade, setMyGrade] = useState(null);
  const [pklSettings, setPklSettings] = useState({});

  // Form Pengajuan Surat
  const [formSurat, setFormSurat] = useState({ 
    pt_name: "", 
    pt_address: "", 
    students: [{ nis: user?.username || user?.nis || "", nama: user?.name || user?.nama || "", kelas: user?.class_name || user?.kelas || "", nisn: "" }] 
  });
  
  // Form Mutasi
  const [mutasiMode, setMutasiMode] = useState('verified'); // 'verified' | 'custom'
  const [formMutasi, setFormMutasi] = useState({ new_location_id: "", new_pt_name: "", alasan: "" });
  const [suratError, setSuratError] = useState("");
  const [mutasiError, setMutasiError] = useState("");
  const [toast, setToast] = useState(null);


  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchSurat = useCallback(async () => {
    try {
      const token = getSessionId(user);
      const res = await fetch("/api/pkl/surat-pengantar", {
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && Array.isArray(data.data)) {
        setSuratList(data.data);
      } else {
        setSuratList([]);
      }
    } catch {
      setSuratList([]);
    }
  }, [user]);

  const fetchMutasi = useCallback(async () => {
    try {
      const token = getSessionId(user);
      const res = await fetch("/api/pkl/mutasi", {
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && Array.isArray(data.data)) setMutasiList(data.data);
    } catch (e) { console.error(e); }
  }, [user]);

  const fetchPklRecord = useCallback(async () => {
    try {
      const token = getSessionId(user);
      const res = await fetch('/api/monitoring/pkl-students', {
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      const nis = String(user?.nis || user?.username || '').trim();
      setPklRecord(res.ok && data.ok && Array.isArray(data.data) && nis
        ? (data.data.find((record) => String(record.nis || '').trim() === nis) || null)
        : null);
    } catch {
      setPklRecord(null);
    }
  }, [user]);

  const fetchMyGradeAndSettings = useCallback(async () => {
    const token = getSessionId(user);
    const headers = token ? { 'X-Session-Id': `${token}` } : {};
    try {
      const [gRes, sRes] = await Promise.all([
        fetch('/api/pkl/grades', { headers }).catch(() => null),
        fetch('/api/settings/pkl', { headers }).catch(() => null),
      ]);
      if (gRes && gRes.ok) {
        const gJson = await gRes.json().catch(() => ({}));
        const nis = String(user?.nis || user?.username || '').trim();
        const found = gJson?.ok && gJson.data ? (gJson.data[nis] || Object.values(gJson.data)[0] || null) : null;
        setMyGrade(found);
      }
      if (sRes && sRes.ok) {
        const sJson = await sRes.json().catch(() => ({}));
        if (sJson?.ok && sJson.data) setPklSettings(sJson.data);
      }
    } catch {}
  }, [user]);

  const fetchLocations = useCallback(async () => {
    try {
      const token = getSessionId(user);
      const res = await fetch('/api/pkl/locations', {
        headers: token ? { 'X-Session-Id': `${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok && Array.isArray(data.data)) {
        const activeVerified = data.data.filter(
          (loc) => Boolean(loc.verified) && String(loc.status || '').toLowerCase() === 'aktif'
        );
        setVerifiedLocations(activeVerified);
      } else {
        setVerifiedLocations([]);
      }
    } catch {
      setVerifiedLocations([]);
    }
  }, [user]);

  useEffect(() => {
    fetchSurat();
    fetchMutasi();
    fetchPklRecord();
    fetchMyGradeAndSettings();
    fetchLocations();
  }, [fetchSurat, fetchMutasi, fetchPklRecord, fetchMyGradeAndSettings, fetchLocations]);

  const verifiedLocationOptions = useMemo(() => {
    const currentLocId = pklRecord?.location_id ? String(pklRecord.location_id) : '';
    return verifiedLocations
      .filter((loc) => String(loc.id) !== currentLocId)
      .map((loc) => {
        const kuota = Number(loc.kuota) || 0;
        const placed = Number(loc.placed_count) || 0;
        const isFull = kuota > 0 && placed >= kuota;
        const quotaTag = kuota > 0 ? (isFull ? '[PENUH]' : `[Sisa ${kuota - placed}/${kuota}]`) : '[Kuota fleksibel]';
        const cityPart = loc.kota ? ` · ${loc.kota}` : '';
        return {
          value: String(loc.id),
          label: `${loc.nama_perusahaan}${cityPart} ${quotaTag}`,
          searchText: `${loc.nama_perusahaan || ''} ${loc.kota || ''} ${loc.jurusan || ''}`,
          disabled: isFull,
        };
      });
  }, [verifiedLocations, pklRecord?.location_id]);

  const selectedVerifiedLocation = useMemo(
    () => verifiedLocations.find((loc) => String(loc.id) === String(formMutasi.new_location_id)) || null,
    [verifiedLocations, formMutasi.new_location_id]
  );

  const handlePrintSurat = async (item) => {
    try {
      const snapshot = getDatabaseSnapshot() || {};
      const html = buildSuratPengantarHtml({ surat: item, appSettings: snapshot.appSettings || {}, pklSettings });
      await openPrintDocument(html);
    } catch (err) {
      showToast(err?.message || 'Gagal membuka pratinjau cetak surat.', 'error');
    }
  };

  const handlePrintSertifikat = async () => {
    if (!myGrade) return;
    try {
      const snapshot = getDatabaseSnapshot() || {};
      const studentObj = {
        nis: user?.nis || user?.username || pklRecord?.nis || '-',
        nama: user?.name || user?.nama || pklRecord?.name || '-',
        kelas: user?.class_name || user?.kelas || pklRecord?.class_name || '-',
        jurusan: user?.jurusan || user?.major || pklRecord?.major || '-',
        perusahaan: pklRecord?.company_name || 'Mitra DUDI',
        guruPembimbing: pklRecord?.teacher_name || pklRecord?.teacher_code || 'Pembimbing PKL',
      };
      const html = buildSertifikatPklHtml({
        student: studentObj,
        grade: myGrade,
        appSettings: snapshot.appSettings || {},
        pklSettings,
      });
      await openPrintDocument(html);
    } catch (err) {
      showToast(err?.message || 'Gagal membuka cetak sertifikat PKL.', 'error');
    }
  };

  useEffect(() => {
    const defaultNis = user?.nis || user?.username || "";
    const defaultNama = user?.name || user?.nama || "";
    const defaultKelas = user?.class_name || user?.kelas || "";
    if (!defaultNis && !defaultNama && !defaultKelas) return;
    setFormSurat(prev => {
      if (!prev.students.length) return prev;
      const first = prev.students[0];
      if (first.nis || first.nama || first.kelas) return prev;
      return {
        ...prev,
        students: [{ ...first, nis: defaultNis, nama: defaultNama, kelas: defaultKelas }, ...prev.students.slice(1)]
      };
    });
  }, [user?.nis, user?.username, user?.name, user?.nama, user?.class_name, user?.kelas]);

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
    setFormSurat(prev => ({
      ...prev,
      students: prev.students.map((st, idx) => (idx === index ? { ...st, [field]: value } : st))
    }));
  };

  const handleCreateSurat = async (e) => {
    e.preventDefault();
    if (loading) return;
    setSuratError("");

    if (formSurat.pt_name.trim().length < 2 || formSurat.pt_address.trim().length < 5) {
      setSuratError("Nama PT minimal 2 karakter dan Alamat PT minimal 5 karakter.");
      return;
    }

    setLoading(true);
    try {
      const token = getSessionId(user);
      const res = await fetch("/api/pkl/surat-pengantar", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          ...(token ? { 'X-Session-Id': `${token}` } : {})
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
          students: [{ nis: user?.nis || user?.username || "", nama: user?.name || user?.nama || "", kelas: user?.class_name || user?.kelas || "", nisn: "" }]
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

    const useVerified = mutasiMode === 'verified' && verifiedLocationOptions.length > 0;
    if (useVerified) {
      if (!formMutasi.new_location_id) {
        setMutasiError("Pilih perusahaan mitra terverifikasi tujuan terlebih dahulu.");
        return;
      }
    } else if (formMutasi.new_pt_name.trim().length < 2) {
      setMutasiError("Nama Perusahaan Baru minimal 2 karakter.");
      return;
    }
    if (formMutasi.alasan.trim().length < 10) {
      setMutasiError("Alasan mutasi minimal 10 karakter agar dapat ditinjau sekolah.");
      return;
    }

    const payload = useVerified
      ? { new_location_id: Number(formMutasi.new_location_id), alasan: formMutasi.alasan.trim() }
      : { new_pt_name: formMutasi.new_pt_name.trim(), alasan: formMutasi.alasan.trim() };

    setLoading(true);
    try {
      const token = getSessionId(user);
      const res = await fetch("/api/pkl/mutasi", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          ...(token ? { 'X-Session-Id': `${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        showToast("Pengajuan Mutasi PKL berhasil dikirimkan!");
        setShowMutasiModal(false);
        setFormMutasi({ new_location_id: "", new_pt_name: "", alasan: "" });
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
      case 'acc_kaprog':
        return <span className="bg-indigo-100 text-indigo-800 border border-indigo-300 px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-black">ACC KAPROG</span>;
      case 'acc_pembimbing':
        return <span className="bg-sky-100 text-sky-800 border border-sky-300 px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-black">ACC PEMBIMBING</span>;
      case 'acc_walas':
        return <span className="bg-teal-100 text-teal-800 border border-teal-300 px-3 py-1 rounded-[var(--ui-radius-small)] text-xs font-black">ACC WALAS</span>;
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
          {toast.type === 'error' ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ── 1. HEADER BANNER MATCHING DASHBOARD DESIGN ── */}
      <PageHeader showOnMobile title="Administrasi PKL" icon={FileText} />
      <div className="ui-card flex gap-1 overflow-x-auto p-1.5" role="tablist" aria-label="Layanan administrasi PKL">
        {[
          ['surat', 'Surat pengantar'],
          ['konfirmasi', 'Penempatan'],
          ['mutasi', 'Pindah PKL'],
          ['nilai', 'Nilai & Sertifikat'],
        ].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)}
            className={`flex min-w-max flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--ui-radius-small)] px-2.5 py-2 text-xs font-semibold transition-colors ${activeTab === id ? 'bg-[var(--ui-primary)] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}>
            <span>{label}</span>
          </button>
        ))}
      </div>

      {activeTab === 'surat' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold leading-snug text-slate-900 flex items-center gap-2">
              Pengajuan surat pengantar
            </h2>

            <button
              type="button"
              onClick={() => { setSuratError(''); setShowSuratModal(true); }}
              className="px-4 py-2.5 rounded-[var(--ui-radius-control,16px)] bg-[var(--ui-primary,#064e3b)] hover:opacity-90 text-white text-xs font-black flex items-center gap-2 border-none cursor-pointer shadow-sm transition-all active:scale-[0.98]"
            >
              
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
                      <h3 className="break-words text-sm font-semibold text-slate-900">{item.nama_perusahaan || item.pt_name_temp || item.pt_name || 'Perusahaan Mitra'}</h3>
                      <p className="mt-0.5 break-words text-xs text-slate-600">{item.pt_address || 'Alamat belum tercatat'}</p>
                      {item.nomor_surat && (
                        <p className="mt-1 font-mono text-[11px] font-bold text-indigo-700">No. Surat: {item.nomor_surat}</p>
                      )}
                    </div>
                    {getStatusBadge(item.status)}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">Diajukan {item.created_at
                          ? new Date(item.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
                          : 'Belum tersedia'}
                    </p>
                    {['acc_hubin', 'stempel_selesai', 'stamped', 'disetujui'].includes(String(item.status || '').toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() => handlePrintSurat(item)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Cetak Surat</span>
                      </button>
                    )}
                  </div>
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
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">Penempatan saya</h2>
            <span className="rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">{pklRecord?.status ? String(pklRecord.status).replaceAll('_', ' ') : 'Belum ditetapkan'}</span>
          </div>
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-[var(--ui-radius-small)] bg-slate-50 p-3"><p className="text-slate-500">Perusahaan</p><p className="mt-1 break-words font-semibold text-slate-900">{pklRecord?.company_name || 'Belum ditetapkan'}</p></div>
            <div className="rounded-[var(--ui-radius-small)] bg-slate-50 p-3"><p className="text-slate-500">Pembimbing</p><p className="mt-1 font-semibold text-slate-900">{pklRecord?.teacher_name || pklRecord?.teacher_code || 'Belum ditetapkan'}</p></div>
          </div>
          <p className="text-xs text-slate-600">{pklRecord?.start_date || pklRecord?.end_date || pklSettings.startDate || pklSettings.endDate
            ? `Periode: ${pklRecord?.start_date || pklSettings.startDate || 'belum ditentukan'} – ${pklRecord?.end_date || pklSettings.endDate || 'belum ditentukan'}`
            : 'Periode pelaksanaan belum ditentukan.'}</p>
          <p className="border-t border-slate-100 pt-2 text-xs text-slate-600">Sudah menerima surat balasan perusahaan? Hubungi pembimbing atau Hubin untuk memperbarui penempatan.</p>
        </div>
      )}

      {/* TAB 3: MUTASI PKL */}
      {activeTab === 'mutasi' && (() => {
        const hasActivePlacement = Boolean(pklRecord?.location_id) && ['aktif', 'active'].includes(String(pklRecord?.raw_status || pklRecord?.status || '').toLowerCase());
        const hasPendingMutasi = mutasiList.some(m => String(m.final_status || 'pending').toLowerCase() === 'pending');
        const canSubmitMutasi = hasActivePlacement && !hasPendingMutasi;
        return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold leading-snug text-slate-900 flex items-center gap-2">
                Pengajuan pindah tempat
              </h2>
              {!canSubmitMutasi && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {hasPendingMutasi ? 'Pengajuan sebelumnya masih menunggu persetujuan.' : 'Mutasi hanya dapat diajukan saat penempatan PKL sudah aktif.'}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={!canSubmitMutasi}
              onClick={() => {
                setMutasiError('');
                setMutasiMode(verifiedLocationOptions.length > 0 ? 'verified' : 'custom');
                setShowMutasiModal(true);
              }}
              className="px-4 py-2.5 rounded-[var(--ui-radius-control,16px)] bg-amber-600 hover:opacity-90 text-white text-xs font-black flex items-center gap-2 border-none cursor-pointer shadow-sm transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Ajukan pindah</span>
            </button>
          </div>

          {mutasiList.length === 0 ? (
            <DataStateNotice state="empty" title="Belum ada pengajuan pindah PKL" description="Ajukan setelah mendapat persetujuan dari sekolah." />
          ) : (
            <div className="space-y-3">
              {mutasiList.map((item) => (
                <div key={item.id} className="ui-card space-y-2.5 p-3.5 sm:p-4">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div>
                      <span className="text-xs font-semibold text-slate-500">
                        {item.old_pt_name ? `Dari ${item.old_pt_name} ke` : 'Perusahaan tujuan'}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">{item.new_pt_name || item.new_pt_name_temp || 'Lokasi Baru'}</h3>
                      <p className="text-xs text-slate-500 font-semibold mt-1">Alasan: {item.alasan}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {getStatusBadge(resolveMutasiDisplayStatus(item))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                    {[
                      { label: 'Walas', val: item.acc_walas },
                      { label: 'Pembimbing', val: item.acc_pembimbing },
                      { label: 'Kaprog', val: item.acc_kaprog },
                      { label: 'Hubin', val: item.acc_hubin },
                    ].map(stage => {
                      const st = String(stage.val || 'pending').toLowerCase();
                      const cls = st === 'acc'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : st === 'rejected'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-slate-50 text-slate-500 border-slate-200';
                      return (
                        <span key={stage.label} className={`px-2 py-0.5 rounded-[var(--ui-radius-small)] border text-[10px] font-bold ${cls}`}>
                          {stage.label}: {st === 'acc' ? 'ACC' : st === 'rejected' ? 'Tolak' : 'Menunggu'}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        );
      })()}

      {/* TAB 4: NILAI & SERTIFIKAT PKL */}
      {activeTab === 'nilai' && (
        <div className="ui-card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[var(--ui-primary)]" />
              <div>
                <h2 className="text-sm font-bold text-slate-900">Nilai &amp; Sertifikat PKL</h2>
                <p className="text-xs text-slate-500">Hasil evaluasi pembimbing industri &amp; sekolah</p>
              </div>
            </div>
            {myGrade && (
              <button
                type="button"
                onClick={handlePrintSertifikat}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary)] hover:opacity-90 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak Sertifikat PKL</span>
              </button>
            )}
          </div>

          {!myGrade ? (
            <DataStateNotice
              state="empty"
              title="Nilai PKL belum diterbitkan"
              description="Nilai akhir dan sertifikat akan tampil di sini setelah pembimbing atau Hubin menginput penilaian PKL Anda."
            />
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Sikap (30%)', val: myGrade.sikap },
                  { label: 'Teknis (50%)', val: myGrade.teknis },
                  { label: 'Laporan (20%)', val: myGrade.laporan },
                  { label: 'Nilai Akhir', val: `${myGrade.nilaiAkhir} (${myGrade.huruf})`, highlight: true },
                ].map(item => (
                  <div
                    key={item.label}
                    className={`rounded-[var(--ui-radius-small)] border p-3 text-center ${
                      item.highlight
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200/80 text-slate-800'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase text-slate-500">{item.label}</p>
                    <p className="text-lg font-black font-mono mt-1">{item.val}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1">
                <p><span className="text-slate-500">Predikat:</span> <strong className="text-emerald-700">{myGrade.predikat} ({myGrade.huruf})</strong></p>
                {myGrade.nomorSertifikat && <p><span className="text-slate-500">No. Sertifikat:</span> <strong className="font-mono text-slate-800">{myGrade.nomorSertifikat}</strong></p>}
                {myGrade.catatan && <p><span className="text-slate-500">Catatan:</span> <span className="text-slate-700">{myGrade.catatan}</span></p>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Form Surat Pengantar */}
      {showSuratModal && (
        <div className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4" onClick={() => setShowSuratModal(false)}>
          <div className="max-h-[90dvh] w-full max-w-lg space-y-5 overflow-y-auto rounded-t-3xl border border-slate-100 bg-white px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-[var(--ui-shadow-modal)] sm:rounded-[var(--ui-radius-card)] sm:p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
                Form Surat Pengantar PKL
              </h3>
              <button type="button" onClick={() => setShowSuratModal(false)} aria-label="Tutup formulir surat pengantar" className="text-slate-600 hover:text-slate-600 border-none bg-transparent cursor-pointer">
                <X className="h-[18px] w-[18px]" />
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
                  <div key={idx} className="p-3 rounded-[var(--ui-radius-control,16px)] bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500">
                        Anggota #{idx + 1}{idx === 0 ? ' (Anda)' : ''}
                      </span>
                      {idx > 0 && formSurat.students.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveStudent(idx)}
                          aria-label={`Hapus anggota tim ${idx + 1}`}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 border-none bg-transparent cursor-pointer px-1.5 py-0.5 rounded"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        readOnly={idx === 0}
                        placeholder="Nama Siswa"
                        value={st.nama}
                        onChange={(e) => handleStudentChange(idx, 'nama', e.target.value)}
                        className={`w-full border border-slate-200 rounded-[var(--ui-radius-small,12px)] px-3 py-2 text-xs font-bold text-slate-800 ${idx === 0 ? 'bg-slate-100' : 'bg-white'}`}
                      />
                      <input
                        type="text"
                        required
                        readOnly={idx === 0}
                        placeholder="NIS (satu kelas)"
                        value={st.nis}
                        onChange={(e) => handleStudentChange(idx, 'nis', e.target.value)}
                        className={`w-full border border-slate-200 rounded-[var(--ui-radius-small,12px)] px-3 py-2 text-xs font-bold text-slate-800 ${idx === 0 ? 'bg-slate-100' : 'bg-white'}`}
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
        <div className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4" onClick={() => setShowMutasiModal(false)}>
          <div className="max-h-[90dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-t-3xl border border-slate-100 bg-white px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-[var(--ui-shadow-modal)] sm:rounded-[var(--ui-radius-card)] sm:p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
                Ajukan pindah tempat PKL
              </h3>
              <button type="button" onClick={() => setShowMutasiModal(false)} aria-label="Tutup formulir pindah PKL" className="text-slate-600 hover:text-slate-600 border-none bg-transparent cursor-pointer">
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>

            {mutasiError && (
              <div className="p-3 rounded-[var(--ui-radius-control,16px)] bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                {mutasiError}
              </div>
            )}

            <form onSubmit={handleCreateMutasi} className="space-y-4">
              {verifiedLocationOptions.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-[var(--ui-radius-control)] border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => { setMutasiMode('verified'); setMutasiError(''); }}
                    className={`py-2 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-bold transition-all cursor-pointer border-none flex items-center justify-center gap-1.5 ${
                      mutasiMode === 'verified' ? 'bg-white text-slate-900 shadow-xs' : 'bg-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    <span>Mitra Terverifikasi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMutasiMode('custom'); setMutasiError(''); }}
                    className={`py-2 px-2.5 rounded-[var(--ui-radius-small)] text-xs font-bold transition-all cursor-pointer border-none ${
                      mutasiMode === 'custom' ? 'bg-white text-slate-900 shadow-xs' : 'bg-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Ajukan PT Baru
                  </button>
                </div>
              )}

              {mutasiMode === 'verified' && verifiedLocationOptions.length > 0 ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700">Pilih Perusahaan Mitra Terverifikasi</label>
                  <CustomSelect
                    ariaLabel="Pilih perusahaan mitra terverifikasi"
                    value={formMutasi.new_location_id}
                    onChange={(val) => setFormMutasi(prev => ({ ...prev, new_location_id: val }))}
                    options={verifiedLocationOptions}
                    placeholder="Cari & pilih mitra PKL terverifikasi..."
                    searchable
                  />
                  {selectedVerifiedLocation && (
                    <div className="rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600 space-y-0.5">
                      <p className="font-bold text-slate-800">{selectedVerifiedLocation.nama_perusahaan}</p>
                      {selectedVerifiedLocation.alamat && <p className="text-slate-500">{selectedVerifiedLocation.alamat}</p>}
                      <p className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <MapPin className="h-3 w-3" />
                        <span>
                          {selectedVerifiedLocation.lat && selectedVerifiedLocation.lng
                            ? 'Koordinat GPS mitra sudah tersedia'
                            : 'Koordinat GPS akan dilengkapi oleh Hubin'}
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              ) : (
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
              )}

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
