import { Button } from '../../../components/ui.jsx';
import { useState, useEffect, useMemo } from 'react';
import { BookOpen, ShieldAlert, Award, HelpCircle, Search, Plus, Edit2, Trash2, X, Save, AlertCircle, CheckCircle2, Upload, Download, Calendar, Settings2, ChevronDown, ChevronUp, FileText, Filter } from 'lucide-react';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { useDataStore } from '../../../store/useDataStore.js';
import { useAppStore } from '../../../store/useAppStore.js';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { UISelect, Modal } from '../../../components/ui.jsx';
import { CustomSelect } from '../../../components/CustomSelect.jsx';

export default function TatibSkorKredit({
  currentUser,
  getTabPermissionLevel,
  isSuperAdminRole
} = {}) {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all','pelanggaran','penghargaan'
  const [sortOption, setSortOption] = useState('nama_asc'); // 'nama_asc', 'nama_desc', 'poin_desc', 'poin_asc'
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [toast, setToast] = useState(null);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false); // Collapsible on mobile

  const [form, setForm] = useState({ judul: '', keterangan: '', jenis: 'pelanggaran', nilai_poin: 10 });
  const sessionUser = useDataStore(state => state.currentUser);
  const authUser = useAuthStore(state => state.user);
  const rawSession = useMemo(() => {
    if (typeof window === 'undefined') return {};
    try {
      return JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1') || '{}');
    } catch {
      return {};
    }
  }, []);

  const user = currentUser || sessionUser || authUser || rawSession || {};
  const authToken = user?.authToken || authUser?.authToken || sessionUser?.authToken || rawSession?.authToken || '';
  const userRole = String(user?.role || authUser?.role || sessionUser?.role || rawSession?.role || 'guru').toLowerCase().trim();
  const division = String(user?.division || '').toLowerCase().trim();
  const subrole = String(user?.subrole || '').toLowerCase().trim();

  const isSuperAdmin = ['admin', 'superadmin'].includes(userRole) ||
    (typeof isSuperAdminRole === 'function' && isSuperAdminRole(userRole));

  const isKesiswaan = userRole === 'waka_kesiswaan' ||
    userRole === 'kesiswaan' ||
    subrole === 'waka_kesiswaan' ||
    (userRole === 'waka' && division === 'kesiswaan');

  const permLevel = typeof getTabPermissionLevel === 'function' ? getTabPermissionLevel('tatib_skor') : null;
  const hasPermEdit = permLevel === 'edit' || permLevel === 'full' || permLevel === 'otomatis';

  const isAdmin = isSuperAdmin || isKesiswaan || hasPermEdit;

  const { kedisiplinanSettings, updateKedisiplinanSettings } = useAppStore();
  const [batasPoin, setBatasPoin] = useState(100);
  const [batasAlpa, setBatasAlpa] = useState(5);
  const [poinAlpa, setPoinAlpa] = useState(15);
  const [batasTerlambat, setBatasTerlambat] = useState(3);
  const [poinTerlambat, setPoinTerlambat] = useState(10);
  // S-08 FIX: Hitung awal tahun ajaran secara dinamis berdasarkan bulan saat ini
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    const month = now.getMonth(); // 0-indexed
    const year  = now.getFullYear();
    // Juli-Des = semester ganjil (mulai 1 Juli), Jan-Jun = semester genap (mulai 1 Jan)
    return month >= 6 ? `${year}-07-01` : `${year}-01-01`;
  });

  const fetchStartDate = async () => {
    try {
      const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      const res = await fetch('/api/kedisiplinan/attendance-start-date', { headers });
      const data = await res.json();
      if (data.ok && data.startDate) setStartDate(data.startDate);
    } catch (e) {}
  };

  useEffect(() => {
    fetchStartDate();
  }, [authToken]);

  const handleUpdateStartDate = async (val) => {
    setStartDate(val);
    try {
      const response = await fetch('/api/kedisiplinan/attendance-start-date', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ startDate: val })
      });
      if (!response.ok) throw new Error('Gagal menyimpan tanggal');
      showToast('Tanggal awal perhitungan semester diperbarui!');
    } catch (e) {
      showToast('Gagal mengubah tanggal awal perhitungan semester', 'error');
    }
  };

  useEffect(() => {
    if (kedisiplinanSettings?.batasPoinSiswaBermasalah !== undefined) {
      setBatasPoin(kedisiplinanSettings.batasPoinSiswaBermasalah);
    }
    if (kedisiplinanSettings?.batasAlpa !== undefined) setBatasAlpa(kedisiplinanSettings.batasAlpa);
    if (kedisiplinanSettings?.poinAlpa !== undefined) setPoinAlpa(kedisiplinanSettings.poinAlpa);
    if (kedisiplinanSettings?.batasTerlambat !== undefined) setBatasTerlambat(kedisiplinanSettings.batasTerlambat);
    if (kedisiplinanSettings?.poinTerlambat !== undefined) setPoinTerlambat(kedisiplinanSettings.poinTerlambat);
  }, [kedisiplinanSettings]);

  const handleUpdateBatasPoin = (val) => {
    setBatasPoin(val);
    updateKedisiplinanSettings({ batasPoinSiswaBermasalah: val });
  };

  const handleUpdateSetting = (key, val) => {
    if (key === 'batasAlpa') setBatasAlpa(val);
    if (key === 'poinAlpa') setPoinAlpa(val);
    if (key === 'batasTerlambat') setBatasTerlambat(val);
    if (key === 'poinTerlambat') setPoinTerlambat(val);
    updateKedisiplinanSettings({ [key]: val });
  };

  const [hasPdf, setHasPdf] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const checkPdfExists = async () => {
    try {
      const res = await fetch('/api/kedisiplinan/rules.pdf', { method: 'HEAD' });
      setHasPdf(res.ok);
    } catch {
      setHasPdf(false);
    }
  };

  useEffect(() => {
    checkPdfExists();
  }, []);

  const handlePdfUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      showToast('File harus format PDF!', 'error');
      return;
    }
    
    setIsUploading(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const fileData = evt.target.result;
        const res = await fetch('/api/kedisiplinan/upload-rules', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({
            fileData,
            fileName: file.name
          })
        });
        const data = await res.json();
        if (data.ok) {
          showToast('Dokumen PDF Peraturan berhasil diunggah!');
          setHasPdf(true);
          updateKedisiplinanSettings({ hasRulesPdf: true });
        } else {
          showToast('Gagal mengunggah PDF: ' + (data.error || 'error'), 'error');
        }
      } catch (err) {
        console.error(err);
        showToast('Gagal mengunggah PDF', 'error');
      } finally {
        setIsUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePdfDelete = async () => {
    if (!await window.confirmAsync('Hapus dokumen PDF peraturan ini?')) return;
    try {
      const res = await fetch('/api/kedisiplinan/delete-rules', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        showToast('Dokumen PDF Peraturan dihapus.');
        setHasPdf(false);
        updateKedisiplinanSettings({ hasRulesPdf: false });
      }
    } catch (e) {
      console.error(e);
      showToast('Gagal menghapus PDF', 'error');
    }
  };

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      const res = await fetch('/api/kedisiplinan/master', { headers });
      const data = await res.json();
      if (data.ok) {
        setItems(data.data || []);
      }
    } catch (e) {
      console.error(e);
      showToast('Gagal memuat tata tertib', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [authToken]);

  const isItemPelanggaran = (jenis) => String(jenis || '').toLowerCase() === 'pelanggaran';
  const isItemPrestasi = (jenis) => {
    const j = String(jenis || '').toLowerCase();
    return j === 'penghargaan' || j === 'prestasi';
  };

  // Counts for summary tabs
  const countTotal = items.length;
  const countPelanggaran = useMemo(() => items.filter(i => isItemPelanggaran(i.jenis)).length, [items]);
  const countPrestasi = useMemo(() => items.filter(i => isItemPrestasi(i.jenis)).length, [items]);

  const filteredItems = useMemo(() => {
    let result = items.filter(item => {
      const matchSearch = !searchTerm || item.nama_tindakan?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchType = filterType === 'all' 
        || (filterType === 'pelanggaran' && isItemPelanggaran(item.jenis))
        || (filterType === 'penghargaan' && isItemPrestasi(item.jenis));
      return matchSearch && matchType;
    });

    result.sort((a, b) => {
      const namaA = String(a.nama_tindakan || '');
      const namaB = String(b.nama_tindakan || '');
      const poinA = a.nilai_poin || 0;
      const poinB = b.nilai_poin || 0;

      if (sortOption === 'nama_asc') return namaA.localeCompare(namaB, undefined, { numeric: true, sensitivity: 'base' });
      if (sortOption === 'nama_desc') return namaB.localeCompare(namaA, undefined, { numeric: true, sensitivity: 'base' });
      if (sortOption === 'poin_desc') return poinB - poinA;
      if (sortOption === 'poin_asc') return poinA - poinB;
      return 0;
    });

    return result;
  }, [items, searchTerm, filterType, sortOption]);

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(filteredItems.map(item => item.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!await window.confirmAsync(`Hapus ${selectedIds.length} aturan tata tertib terpilih?`)) return;
    try {
      await Promise.all(selectedIds.map(id => 
        fetch('/api/kedisiplinan/master', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify({ action: 'delete', id })
        })
      ));
      showToast(`${selectedIds.length} aturan berhasil dihapus!`);
      setSelectedIds([]);
      fetchData();
    } catch (e) {
      console.error(e);
      showToast('Terjadi kesalahan saat menghapus', 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.judul?.trim()) return showToast('Judul pelanggaran wajib diisi', 'error');
    if (form.nilai_poin <= 0) return showToast('Skor poin harus lebih besar dari 0', 'error');

    const nama_tindakan = form.keterangan?.trim() ? `${form.judul.trim()} - ${form.keterangan.trim()}` : form.judul.trim();

    try {
      const payload = {
        nama_tindakan,
        jenis: form.jenis,
        nilai_poin: form.nilai_poin,
      };
      if (editingItem) payload.id = editingItem.id;

      const res = await fetch('/api/kedisiplinan/master', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.ok) {
        showToast(editingItem ? 'Tata tertib diperbarui!' : 'Tata tertib ditambahkan!');
        setShowModal(false);
        fetchData();
      } else {
        showToast('Gagal menyimpan: ' + (data.error || ''), 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Terjadi kesalahan', 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!await window.confirmAsync('Hapus aturan tata tertib ini?')) return;
    try {
      const res = await fetch('/api/kedisiplinan/master', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ action: 'delete', id })
      });
      const data = await res.json();
      if (data.ok) {
        showToast('Aturan berhasil dihapus!');
        fetchData();
      } else {
        showToast('Gagal menghapus', 'error');
      }
    } catch (e) {
      console.error(e);
      showToast('Terjadi kesalahan', 'error');
    }
  };

  const openAdd = () => {
    setEditingItem(null);
    setForm({ judul: '', keterangan: '', jenis: 'pelanggaran', nilai_poin: 10 });
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingItem(item);
    const parts = String(item.nama_tindakan || '').split(' - ');
    const isPrestasi = isItemPrestasi(item.jenis);
    setForm({ 
      judul: parts[0] || '', 
      keterangan: parts.slice(1).join(' - ') || '', 
      jenis: isPrestasi ? 'penghargaan' : 'pelanggaran', 
      nilai_poin: item.nilai_poin 
    });
    setShowModal(true);
  };

  return (
    <div className="space-y-5 relative animate-in fade-in duration-300 z-10 pb-12">
      {/* Top Header */}
      <PageHeader 
        title="Aturan & Tatib Skor Kredit"
        description="Daftar tata tertib sekolah beserta skor kredit poin pelanggaran dan penghargaan prestasi siswa."
        icon={BookOpen}
      />

      {/* Settings Bar & Collapsible Trigger for Mobile */}
      <div className="bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <Settings2 size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-800">Parameter & Dokumen Peraturan</h3>
              <p className="text-[11px] text-slate-400 font-medium">Batas poin DO, awal perhitungan semester, dan PDF Tatib</p>
            </div>
          </div>

          <button 
            onClick={() => setShowSettingsPanel(!showSettingsPanel)}
            className="md:hidden flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-[var(--ui-radius-small)] transition-all"
          >
            {showSettingsPanel ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {showSettingsPanel ? 'Sembunyikan' : 'Atur Parameter'}
          </button>
        </div>

        {/* Setting Cards Container (Always visible on Desktop, Collapsible on Mobile) */}
        <div className={`${showSettingsPanel ? 'block' : 'hidden md:grid'} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-slate-100`}>
          {/* Card 1: Tingkat Pelanggaran */}
          <div className="p-3.5 rounded-[var(--ui-radius-small)] bg-rose-50/70 border border-rose-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-500">Tingkat Pelanggaran</span>
              <p className="text-xs font-black text-rose-800 mt-0.5">Maks. {batasPoin} Poin (Drop Out)</p>
            </div>
          </div>

          {/* Card 2: Batas Poin Bermasalah */}
          <div className="p-3.5 rounded-[var(--ui-radius-small)] bg-indigo-50/70 border border-indigo-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <HelpCircle size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-500">Batas Poin DO</span>
              {isAdmin ? (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={batasPoin}
                    onChange={(e) => handleUpdateBatasPoin(parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0)}
                    className="w-16 px-2 py-0.5 text-xs font-black border border-indigo-200 rounded-[var(--ui-radius-small)] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-indigo-900"
                  />
                  <span className="text-[10px] font-bold text-indigo-600">Poin</span>
                </div>
              ) : (
                <p className="text-xs font-black text-indigo-800 mt-0.5">{batasPoin} Poin</p>
              )}
            </div>
          </div>

          {/* Card 3: Mulai Hitung Semester */}
          <div className="p-3.5 rounded-[var(--ui-radius-small)] bg-amber-50/70 border border-amber-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <Calendar size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">Awal Perhitungan Semester</span>
              {isAdmin ? (
                <div className="mt-0.5">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => handleUpdateStartDate(e.target.value)}
                    className="px-2 py-0.5 text-xs font-bold border border-amber-200 rounded-[var(--ui-radius-small)] bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-amber-900"
                  />
                </div>
              ) : (
                <p className="text-xs font-black text-amber-800 mt-0.5">{startDate}</p>
              )}
            </div>
          </div>

          {/* Card 4: PDF Peraturan Sekolah */}
          <div className="p-3.5 rounded-[var(--ui-radius-small)] bg-purple-50/70 border border-purple-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-500">PDF Tatib Sekolah</span>
              <div className="flex items-center gap-2 mt-0.5">
                {hasPdf ? (
                  <>
                    <a
                      href="/api/kedisiplinan/rules.pdf"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-extrabold text-purple-700 hover:underline flex items-center gap-1"
                    >
                      <Download size={12} /> Unduh PDF
                    </a>
                    {isAdmin && (
                      <button
                        onClick={handlePdfDelete}
                        className="text-[10px] text-rose-600 hover:underline font-bold"
                      >
                        Hapus
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-xs font-bold text-slate-400">Belum diunggah</span>
                )}
              </div>
              {isAdmin && (
                <div className="mt-1">
                  <label className="text-[10px] font-black px-2 py-0.5 bg-purple-600 hover:bg-purple-700 text-white rounded-[var(--ui-radius-small)] cursor-pointer inline-block transition-all shadow-xs">
                    {isUploading ? 'Mengunggah...' : hasPdf ? 'Ganti PDF' : 'Unggah PDF'}
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handlePdfUpload}
                      disabled={isUploading}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Card 5: Sanksi Auto Terlambat */}
          <div className="p-3.5 rounded-[var(--ui-radius-small)] bg-orange-50/70 border border-orange-100 flex items-center gap-3 lg:col-span-2">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
              <AlertCircle size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-orange-500">Auto Poin: Terlambat</span>
              {isAdmin ? (
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-600">Jika &gt;</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={batasTerlambat}
                    onChange={(e) => handleUpdateSetting('batasTerlambat', parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0)}
                    className="w-10 px-1 py-0.5 text-xs font-black border border-orange-200 rounded bg-white text-center text-orange-900"
                  />
                  <span className="text-xs font-bold text-slate-600">x, beri</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={poinTerlambat}
                    onChange={(e) => handleUpdateSetting('poinTerlambat', parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0)}
                    className="w-10 px-1 py-0.5 text-xs font-black border border-orange-200 rounded bg-white text-center text-orange-900"
                  />
                  <span className="text-[10px] font-bold text-orange-600">Poin</span>
                </div>
              ) : (
                <p className="text-xs font-black text-orange-800 mt-0.5">
                  &gt; {batasTerlambat} Kali = +{poinTerlambat} Poin
                </p>
              )}
            </div>
          </div>

          {/* Card 6: Sanksi Auto Alpa */}
          <div className="p-3.5 rounded-[var(--ui-radius-small)] bg-rose-50/70 border border-rose-100 flex items-center gap-3 lg:col-span-2">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-500">Auto Poin: Alpa</span>
              {isAdmin ? (
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-600">Jika &gt;</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={batasAlpa}
                    onChange={(e) => handleUpdateSetting('batasAlpa', parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0)}
                    className="w-10 px-1 py-0.5 text-xs font-black border border-rose-200 rounded bg-white text-center text-rose-900"
                  />
                  <span className="text-xs font-bold text-slate-600">hari, beri</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={poinAlpa}
                    onChange={(e) => handleUpdateSetting('poinAlpa', parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0)}
                    className="w-10 px-1 py-0.5 text-xs font-black border border-rose-200 rounded bg-white text-center text-rose-900"
                  />
                  <span className="text-[10px] font-bold text-rose-600">Poin</span>
                </div>
              ) : (
                <p className="text-xs font-black text-rose-800 mt-0.5">
                  &gt; {batasAlpa} Hari = +{poinAlpa} Poin
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Controls Toolbar: Search, Filter Tabs & Add Button */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 self-start sm:self-auto max-w-full">
              <Button
                variant={filterType === 'all' ? 'primary' : 'ghost'}
                onClick={() => setFilterType('all')}
                className={`shrink-0 ${filterType !== 'all' ? 'text-slate-500' : ''}`}
              >
                Semua ({countTotal})
              </Button>
              <Button
                variant={filterType === 'pelanggaran' ? 'primary' : 'ghost'}
                onClick={() => setFilterType('pelanggaran')}
                className={`shrink-0 ${filterType === 'pelanggaran' ? '!bg-rose-600 !text-white !shadow-xs' : 'text-slate-500 hover:text-rose-600'}`}
              >
                Pelanggaran ({countPelanggaran})
              </Button>
              <Button
                variant={filterType === 'penghargaan' ? 'primary' : 'ghost'}
                onClick={() => setFilterType('penghargaan')}
                className={`shrink-0 ${filterType === 'penghargaan' ? '!bg-emerald-600 !text-white !shadow-xs' : 'text-slate-500 hover:text-emerald-600'}`}
              >
                Prestasi ({countPrestasi})
              </Button>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && selectedIds.length > 0 && (
                <Button onClick={handleBulkDelete} className="bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold text-xs px-4 py-2 rounded-[var(--ui-radius-small)] transition-colors flex items-center justify-center gap-1.5 shrink-0">
                  <Trash2 size={16} /> Hapus Terpilih ({selectedIds.length})
                </Button>
              )}
              {isAdmin && (
                <Button onClick={openAdd} className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4 py-2 rounded-[var(--ui-radius-small)] shadow-sm flex items-center justify-center gap-1.5 shrink-0">
                  <Plus size={16} /> Tambah Aturan Baru
                </Button>
              )}
            </div>
          </div>

          {/* Search Bar & Sort */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Cari nama tindakan, aturan, atau pelanggaran..."
                className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-xs sm:text-sm font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all placeholder:text-slate-400"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  <X size={14} />
                </button>
              )}
            </div>
            <div className="w-full sm:w-52 shrink-0">
              <CustomSelect
                value={sortOption}
                onChange={val => setSortOption(val)}
                options={[
                  { value: 'nama_asc', label: 'Urutkan: Nama (A-Z)' },
                  { value: 'nama_desc', label: 'Urutkan: Nama (Z-A)' },
                  { value: 'poin_desc', label: 'Urutkan: Skor Tertinggi' },
                  { value: 'poin_asc', label: 'Urutkan: Skor Terendah' }
                ]}
                searchable={false}
              />
            </div>
          </div>
        </div>

        {/* Desktop View Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50/80 text-slate-400 font-extrabold uppercase tracking-wider text-[11px] border-b border-slate-150">
              <tr>
                {isAdmin && (
                  <th className="px-6 py-3.5 w-12 text-center">
                    <input 
                      type="checkbox" 
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                      checked={filteredItems.length > 0 && selectedIds.length === filteredItems.length}
                      onChange={handleSelectAll}
                    />
                  </th>
                )}
                <th className="px-6 py-3.5">Deskripsi Aturan & Kriteria</th>
                <th className="px-6 py-3.5 text-center w-36">Tipe Poin</th>
                <th className="px-6 py-3.5 text-center w-32">Skor Kredit</th>
                {isAdmin && <th className="px-6 py-3.5 text-right w-28">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={isAdmin ? 4 : 3} className="px-6 py-12 text-center text-slate-400 font-medium">
                    Memuat data tata tertib...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 4 : 3} className="px-6 py-12 text-center text-slate-400 font-medium">
                    Tidak ada aturan tata tertib ditemukan.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => {
                  const isPelanggaran = String(item.jenis || '').toLowerCase() === 'pelanggaran';
                  return (
                    <tr key={item.id} className={`transition-colors ${selectedIds.includes(item.id) ? 'bg-emerald-50/40' : 'hover:bg-slate-50/80'}`}>
                      {isAdmin && (
                        <td className="px-6 py-4 text-center">
                          <input 
                            type="checkbox"
                            className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                            checked={selectedIds.includes(item.id)}
                            onChange={() => handleSelect(item.id)}
                          />
                        </td>
                      )}
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800">
                          {String(item.nama_tindakan || '').split(' - ')[0]}
                        </div>
                        {String(item.nama_tindakan || '').includes(' - ') && (
                          <div className="text-[11px] font-medium text-slate-500 mt-1 max-w-2xl leading-relaxed">
                            {String(item.nama_tindakan || '').split(' - ').slice(1).join(' - ')}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`inline-flex px-3 py-1 rounded-[var(--ui-radius-pill)] text-xs font-black ${
                          isPelanggaran ? 'bg-rose-50 text-rose-700 border border-rose-200/60' : 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                        }`}>
                          {isPelanggaran ? 'Pelanggaran' : 'Prestasi'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center font-black text-sm">
                        <span className={isPelanggaran ? 'text-rose-600' : 'text-emerald-600'}>
                          {isPelanggaran ? `- ${item.nilai_poin}` : `+ ${item.nilai_poin}`}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => openEdit(item)}
                              className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-[var(--ui-radius-small)] transition-colors"
                              title="Edit Aturan"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              onClick={() => handleDelete(item.id)}
                              className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-[var(--ui-radius-small)] transition-colors"
                              title="Hapus Aturan"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile View Card List */}
        <div className="block md:hidden divide-y divide-slate-100">
          {isLoading ? (
            <div className="p-8 text-center text-slate-400 text-xs font-medium">Memuat data tata tertib...</div>
          ) : filteredItems.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs font-medium">Tidak ada aturan tata tertib ditemukan.</div>
          ) : (
            filteredItems.map(item => {
              const isPelanggaran = String(item.jenis || '').toLowerCase() === 'pelanggaran';
              return (
                <div key={item.id} className={`p-4 transition-colors flex flex-col gap-2.5 ${selectedIds.includes(item.id) ? 'bg-emerald-50/60' : 'hover:bg-slate-50/60'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2 flex-1">
                      {isAdmin && (
                        <input 
                          type="checkbox"
                          className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer mt-0.5 shrink-0"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => handleSelect(item.id)}
                        />
                      )}
                      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${isPelanggaran ? 'bg-rose-500' : 'bg-emerald-500'} ${isAdmin ? 'hidden' : ''}`} />
                      <div className="flex flex-col">
                        <span className="font-extrabold text-xs text-slate-800 leading-snug">
                          {String(item.nama_tindakan || '').split(' - ')[0]}
                        </span>
                        {String(item.nama_tindakan || '').includes(' - ') && (
                          <span className="font-medium text-[10px] text-slate-500 mt-1 leading-snug">
                            {String(item.nama_tindakan || '').split(' - ').slice(1).join(' - ')}
                          </span>
                        )}
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-[var(--ui-radius-small)] text-xs font-black shrink-0 ${
                      isPelanggaran ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {isPelanggaran ? `- ${item.nilai_poin} POIN` : `+ ${item.nilai_poin} POIN`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-[var(--ui-radius-small)] ${
                      isPelanggaran ? 'bg-rose-50 text-rose-600 border border-rose-100' : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    }`}>
                      {isPelanggaran ? 'Pelanggaran' : 'Prestasi'}
                    </span>

                    {isAdmin && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEdit(item)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-[var(--ui-radius-small)] transition-colors flex items-center gap-1"
                        >
                          <Edit2 size={12} /> Edit
                        </button>
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold rounded-[var(--ui-radius-small)] transition-colors flex items-center gap-1"
                        >
                          <Trash2 size={12} /> Hapus
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Edit / Add Modal */}
      {showModal && (
        <Modal
          isOpen={true}
          onClose={() => setShowModal(false)}
          title={editingItem ? 'Edit Aturan Tatib' : 'Tambah Aturan Tatib Baru'}
          width="md"
        >
          <form onSubmit={handleSave} className="space-y-4 pt-1">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Judul Tindakan / Pelanggaran</label>
                <input
                  required
                  value={form.judul}
                  onChange={e => setForm({ ...form, judul: e.target.value })}
                  placeholder="Contoh: Terlambat, Atribut Tidak Lengkap..."
                  className="w-full px-3.5 py-2.5 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 rounded-[var(--ui-radius-small)] text-xs font-bold bg-slate-50 text-slate-800 placeholder:text-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Keterangan / Deskripsi Sanksi (Opsional)</label>
                <textarea
                  rows={2}
                  value={form.keterangan}
                  onChange={e => setForm({ ...form, keterangan: e.target.value })}
                  placeholder="Contoh: Push up 20 kali, surat teguran..."
                  className="w-full px-3.5 py-2.5 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 rounded-[var(--ui-radius-small)] text-xs font-medium bg-slate-50 text-slate-800 placeholder:text-slate-400 resize-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Tipe Poin</label>
                <UISelect
                  value={form.jenis}
                  onChange={e => setForm({ ...form, jenis: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 rounded-[var(--ui-radius-small)] text-xs font-bold bg-slate-50 text-slate-800"
                >
                  <option value="pelanggaran">Pelanggaran (Minus)</option>
                  <option value="penghargaan">Prestasi (Plus)</option>
                </UISelect>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Nilai Poin</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={form.nilai_poin}
                  onChange={e => setForm({ ...form, nilai_poin: parseInt(e.target.value.replace(/[^0-9]/g, '')) || 0 })}
                  className="w-full px-3.5 py-2.5 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 rounded-[var(--ui-radius-small)] text-xs font-bold bg-slate-50 text-slate-800"
                />
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 mt-2">
              <Button variant="ghost" type="button" onClick={() => setShowModal(false)} className="rounded-[var(--ui-radius-small)] text-xs font-bold">
                Batal
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-[var(--ui-radius-small)] text-xs font-black px-4 py-2">
                <Save size={14} className="mr-1.5" /> Simpan Aturan
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-card)] shadow-sm font-bold text-xs flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        } z-50`}>
          {toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />} {toast.message}
        </div>
      )}
    </div>
  );
}
