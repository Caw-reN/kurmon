import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, BadgeCheck, BookOpen, CalendarDays, Camera, CheckCircle2,
  ClipboardCheck, CreditCard, FileBarChart2, FileSpreadsheet, FolderOpen,
  LayoutDashboard, MapPin, MessageSquare, QrCode, RotateCcw, Search,
  Settings, SlidersHorizontal, UserCog, X,
} from 'lucide-react';
import useFiturStore, { FITUR_CONFIG } from '../../../store/monitoring/fiturStore.js';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { Button } from '../../../components/ui.jsx';

const ICONS = {
  BadgeCheck, BookOpen, CalendarDays, Camera, CheckCircle2, ClipboardCheck,
  CreditCard, FileBarChart2, FileSpreadsheet, FolderOpen, LayoutDashboard,
  MapPin, MessageSquare, QrCode, UserCog,
};
const CATEGORIES = ['Semua', 'Presensi', 'PKL Siswa', 'Guru & Admin', 'Layanan Publik'];

export default function FiturManagement({ hideHeader = false, activeTab, setActiveTab, currentUser }) {
  const { fitur, syncStatus, fetchFiturFromServer, toggleFitur, resetFitur } = useFiturStore();
  const [category, setCategory] = useState('Semua');
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmKey, setConfirmKey] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const canManage = ['admin', 'superadmin', 'super_admin'].includes(String(currentUser?.role || '').toLowerCase());

  useEffect(() => { fetchFiturFromServer(); }, [fetchFiturFromServer]);

  const activeCount = FITUR_CONFIG.filter(({ key }) => fitur[key] !== false).length;
  const filtered = useMemo(() => FITUR_CONFIG.filter((item) => {
    const matchesCategory = category === 'Semua' || item.category === category;
    const term = query.trim().toLocaleLowerCase('id-ID');
    return matchesCategory && (!term || [item.label, item.description, item.category].join(' ').toLocaleLowerCase('id-ID').includes(term));
  }), [category, query]);
  const shownCategories = category === 'Semua' ? CATEGORIES.slice(1) : [category];

  const saveChange = async (change) => {
    setPending(true);
    setError('');
    setMessage('');
    try {
      await change();
      setMessage('Perubahan tersimpan di server.');
    } catch (cause) {
      setError(cause?.message || 'Perubahan gagal disimpan. Coba lagi.');
    } finally {
      setPending(false);
    }
  };

  const handleToggle = (item) => {
    if (pending || syncStatus !== 'ready' || !canManage) return;
    if (item.critical && fitur[item.key] !== false) {
      setConfirmKey(item.key);
      return;
    }
    saveChange(() => toggleFitur(item.key));
  };

  const disabled = pending || syncStatus !== 'ready' || !canManage;

  return (
    <div className="space-y-4">
      {!hideHeader && <PageHeader icon={SlidersHorizontal} title="Kontrol Fitur" description="Atur modul yang tersedia untuk pengguna." activeTab={activeTab} onTabChange={setActiveTab} />}

      <section className="ui-card rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[var(--ui-radius-small)] bg-sky-50 text-sky-700"><SlidersHorizontal size={18} /></span>
              <div>
                <h2 className="text-base font-bold text-slate-900">Kontrol Fitur</h2>
                <p className="text-xs text-slate-500">Pengaturan berlaku setelah tersimpan di server.</p>
              </div>
            </div>
          </div>
          <div className="flex items-baseline gap-2 rounded-[var(--ui-radius-small)] bg-slate-50 px-3 py-2">
            <strong className="text-lg text-slate-900">{activeCount}</strong><span className="text-xs text-slate-500">aktif dari {FITUR_CONFIG.length} fitur</span>
          </div>
        </div>
      </section>

      {syncStatus === 'error' && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--ui-radius-small)] border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><span>Pengaturan dari server belum dapat dimuat.</span><Button variant="outline" onClick={fetchFiturFromServer}>Muat Ulang</Button></div>}
      {!canManage && <p className="rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">Hanya admin yang dapat mengubah kontrol fitur.</p>}
      {error && <div role="alert" className="rounded-[var(--ui-radius-small)] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</div>}
      {(pending || message) && <p role="status" className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">{pending ? 'Menyimpan perubahan...' : <><CheckCircle2 size={14} className="text-emerald-600" />{message}</>}</p>}
      {confirmKey && (
        <div role="alertdialog" aria-label="Konfirmasi nonaktifkan fitur utama" className="flex flex-col gap-3 rounded-[var(--ui-radius-card)] border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-900"><AlertTriangle size={17} /> Nonaktifkan {FITUR_CONFIG.find((item) => item.key === confirmKey)?.label} untuk pengguna?</p>
          <div className="flex gap-2"><Button variant="outline" onClick={() => setConfirmKey(null)}>Batal</Button><Button variant="outline" className="border-rose-300 text-rose-700" onClick={() => { const key = confirmKey; setConfirmKey(null); saveChange(() => toggleFitur(key)); }}>Nonaktifkan</Button></div>
        </div>
      )}

      <section className="ui-card overflow-hidden rounded-[var(--ui-radius-card)] border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="text-sm font-bold text-slate-900">Daftar modul</h3><p className="text-xs text-slate-500">Pilih kategori atau cari fitur yang ingin diatur.</p></div>
            <label className="relative block w-full sm:max-w-64">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari fitur..." aria-label="Cari fitur" className="h-10 w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm outline-none focus:border-[var(--ui-primary)]" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="Hapus pencarian" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400"><X size={15} /></button>}
            </label>
          </div>
          <nav aria-label="Kategori fitur" className="mt-4 flex flex-wrap gap-2">
            {CATEGORIES.map((name) => <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)} className={`rounded-[var(--ui-radius-control)] border px-3 py-1.5 text-xs font-semibold transition-colors ${category === name ? 'border-[var(--ui-primary)] bg-[var(--ui-primary)] text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{name}</button>)}
          </nav>
        </div>

        {filtered.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Tidak ada fitur yang cocok dengan pencarian.</p> : shownCategories.map((name) => {
          const items = filtered.filter((item) => item.category === name);
          if (!items.length) return null;
          return <div key={name} className="border-b border-slate-100 last:border-b-0">
            <div className="flex items-center justify-between bg-slate-50/70 px-4 py-2.5 sm:px-5"><h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">{name}</h4><span className="text-xs text-slate-400">{items.length} fitur</span></div>
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const Icon = ICONS[item.icon] || Settings;
                const enabled = fitur[item.key] !== false;
                return <div key={item.key} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ${enabled ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-400'}`}><Icon size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h5 className="text-sm font-semibold text-slate-900">{item.label}</h5>{item.critical && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Fitur utama</span>}</div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{item.description}</p>
                    <p className="mt-1 text-[11px] text-slate-400">Akses: {item.affectedRoles.map((role) => ({ siswa: 'Siswa', guru: 'Guru', admin: 'Admin', publik: 'Publik' })[role] || role).join(', ')}</p>
                  </div>
                  <button type="button" role="switch" aria-checked={enabled} aria-label={`${enabled ? 'Nonaktifkan' : 'Aktifkan'} ${item.label}`} disabled={disabled} onClick={() => handleToggle(item)} className={`relative mt-1 inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${enabled ? 'bg-[var(--ui-primary)]' : 'bg-slate-300'}`}><span className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0'}`} /></button>
                </div>;
              })}
            </div>
          </div>;
        })}
      </section>

      <div className="flex flex-col gap-3 rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-semibold text-slate-900">Kembalikan fitur bawaan</p><p className="text-xs text-slate-500">Mengaktifkan semua fitur di daftar ini. Pengaturan integrasi tetap tersimpan.</p></div>
        {confirmReset ? <div className="flex items-center gap-2"><Button variant="outline" onClick={() => setConfirmReset(false)}>Batal</Button><Button variant="outline" className="border-rose-300 text-rose-700" disabled={disabled} onClick={() => { setConfirmReset(false); saveChange(resetFitur); }}>Ya, aktifkan semua</Button></div> : <Button variant="outline" disabled={disabled} onClick={() => setConfirmReset(true)} className="flex items-center gap-2"><RotateCcw size={15} /> Reset fitur</Button>}
      </div>
    </div>
  );
}
