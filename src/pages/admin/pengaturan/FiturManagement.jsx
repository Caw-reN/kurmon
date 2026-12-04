import { useEffect, useState } from 'react';
import { 
  CheckCircle2, BookOpen, MapPin, FileBarChart2, BadgeCheck, UserCog, LayoutDashboard, FolderOpen, CreditCard,
  Users, GraduationCap, Settings, MessageSquare, KeyRound, Palette, 
  DatabaseBackup, AlertTriangle, RotateCcw, ShieldCheck, Layers
} from 'lucide-react';
import useFiturStore, { FITUR_CONFIG } from '../../../store/monitoring/fiturStore';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { Button } from '../../../components/ui.jsx';

/**
 * admin/FiturManagement.jsx
 * Halaman Admin: kontrol fitur mana yang aktif/nonaktif di seluruh sistem.
 * Perubahan langsung berdampak ke Panel Siswa dan Guru.
 */

const ICON_MAP = {
  CheckCircle2, BookOpen, MapPin, FileBarChart2, BadgeCheck, UserCog, LayoutDashboard, FolderOpen, CreditCard,
};

const ROLE_BADGE = {
  siswa:  { label: 'Siswa', bg: 'bg-sky-50 text-sky-700 border-sky-200/80', icon: Users },
  guru:   { label: 'Guru', bg: 'bg-purple-50 text-purple-700 border-purple-200/80', icon: GraduationCap },
  admin:  { label: 'Admin', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', icon: ShieldCheck },
};

const FiturManagement = ({ hideHeader = false, activeTab, setActiveTab }) => {
  const { fitur, syncStatus, fetchFiturFromServer, toggleFitur, resetFitur } = useFiturStore();
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirmKey, setConfirmKey] = useState(null); // fitur key yang perlu konfirmasi disable

  useEffect(() => {
    fetchFiturFromServer();
  }, [fetchFiturFromServer]);

  const totalFitur = FITUR_CONFIG.length;
  const activeCount = FITUR_CONFIG.filter(({ key }) => fitur[key] !== false).length;
  const inactiveCount = totalFitur - activeCount;

  const runChange = async (change) => {
    setPending(true);
    setSaveError('');
    setSavedMsg(false);
    try {
      await change();
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 2500);
    } catch (error) {
      setSaveError(error?.message || 'Perubahan gagal disimpan. Coba lagi.');
    } finally {
      setPending(false);
    }
  };

  const handleToggle = (key, critical) => {
    if (pending || syncStatus !== 'ready') return;
    if (critical && fitur[key]) {
      setConfirmKey(key);
      return;
    }
    runChange(() => toggleFitur(key));
  };

  const handleConfirmDisable = () => {
    const key = confirmKey;
    setConfirmKey(null);
    runChange(() => toggleFitur(key));
  };

  const handleReset = () => {
    setConfirmReset(false);
    runChange(resetFitur);
  };

  return (
    <div className="space-y-6">
      {!hideHeader ? (
        <PageHeader
          icon={Settings}
          title="Manajemen Fitur"
          description="Aktifkan atau nonaktifkan fitur untuk Panel Siswa dan Guru secara real-time."
          tabs={[
            { id: "konfigurasi_sistem", label: "Ringkasan", icon: LayoutDashboard },
            { id: "fitur", label: "Fitur", icon: Settings },
            { id: "tampilan", label: "Tampilan Web", icon: Palette },
            { id: "whatsapp", label: "WhatsApp", icon: MessageSquare },
            { id: "api_keys", label: "API Key", icon: KeyRound },
            { id: "gdrive_backup", label: "Backup", icon: DatabaseBackup }
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />
      ) : (
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Kontrol Fitur</h2>
            <p className="text-xs text-slate-500">Atur akses modul untuk siswa, guru, dan admin.</p>
          </div>
          {savedMsg && (
            <span className="text-xs text-emerald-600 font-extrabold animate-fade-in-up flex items-center gap-1.5 bg-emerald-50 px-3 py-1.5 rounded-md border border-emerald-200">
              <CheckCircle2 size={14} />
              Tersimpan Otomatis
            </span>
          )}
        </div>
      )}

      {saveError && <div role="alert" className="rounded-[var(--ui-radius-small)] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{saveError}</div>}
      {syncStatus === 'error' && <div role="alert" className="rounded-[var(--ui-radius-small)] border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800 flex flex-wrap items-center justify-between gap-2"><span>Status fitur dari server belum dapat dimuat. Periksa koneksi, lalu coba lagi.</span><Button variant="outline" onClick={fetchFiturFromServer}>Coba Lagi</Button></div>}
      {pending && <p role="status" className="text-xs font-semibold text-slate-600">Menyimpan perubahan fitur...</p>}

      <div className="ui-card rounded-[var(--ui-radius-card)] border border-slate-200 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] bg-sky-50 text-sky-700"><Layers size={18} /></span>
          <div>
            <p className="text-sm font-bold text-slate-900">{activeCount} aktif <span className="font-normal text-slate-400">/ {totalFitur} fitur</span></p>
            <p className="text-xs text-slate-500">{inactiveCount} nonaktif · Berlaku untuk panel siswa dan guru setelah tersimpan.</p>
          </div>
        </div>
        <span className="text-xs font-semibold text-slate-600">{pending ? 'Menyimpan ke server...' : savedMsg ? 'Perubahan tersimpan' : syncStatus === 'ready' ? 'Status dari server' : 'Memuat status...'}</span>
      </div>

      {/* Feature Cards Responsive Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {FITUR_CONFIG.map((cfg) => {
          const Icon = ICON_MAP[cfg.icon] || CheckCircle2;
          const isActive = fitur[cfg.key] ?? true;

          return (
            <div
              key={cfg.key}
              className={`group relative bg-white border rounded-xl p-5 transition-all duration-200 flex flex-col justify-between ${
                isActive 
                  ? 'border-slate-200/90 hover:border-slate-300' 
                  : 'border-slate-200/60 bg-slate-50/50 opacity-85'
              }`}
            >
              <div>
                {/* Header Card: Icon + Title + Switch */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      isActive 
                        ? 'bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] border border-[var(--ui-primary)]/20' 
                        : 'bg-slate-100 text-slate-400 border border-slate-200/60'
                    }`}>
                      <Icon size={20} strokeWidth={2.2} />
                    </div>
                    <div>
                      <h3 className={`font-black text-sm tracking-tight leading-snug ${isActive ? 'text-slate-900' : 'text-slate-500'}`}>
                        {cfg.label}
                      </h3>
                      {cfg.critical && (
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase bg-amber-50 text-amber-700 border border-amber-200/80 px-2 py-0.5 rounded-md mt-1">
                          <AlertTriangle size={10} className="text-amber-600" />
                          Fitur Utama
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Real Accessible Custom Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isActive}
                    aria-label={`${isActive ? 'Nonaktifkan' : 'Aktifkan'} ${cfg.label}`}
                    disabled={pending || syncStatus !== 'ready'}
                    onClick={() => handleToggle(cfg.key, cfg.critical)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      isActive ? 'bg-[var(--ui-primary,#064e3b)]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white ring-0 transition duration-200 ease-in-out ${
                        isActive ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Description */}
                <p className="text-xs font-medium text-slate-500 leading-relaxed mb-4 min-h-[36px]">
                  {cfg.description}
                </p>
              </div>

              {/* Footer Metadata: Affected Roles & Warning if disabled */}
              <div className="pt-3 border-t border-slate-100 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Akses Panel:</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {cfg.affectedRoles.map((role) => {
                      const rb = ROLE_BADGE[role];
                      const RoleIcon = rb.icon;
                      return (
                        <span 
                          key={role}
                          className={`inline-flex items-center gap-1 text-[10.5px] font-extrabold px-2.5 py-0.5 rounded-md border ${rb.bg}`}
                        >
                          {RoleIcon && <RoleIcon size={11} />}
                          {rb.label}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {!isActive && (
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-100 rounded-md p-2 leading-tight">
                    <AlertTriangle size={13} className="shrink-0 text-rose-500" />
                    <span>Fitur disembunyikan dari {cfg.affectedRoles.join(' & ')}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Action Footer */}
      <div className="bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[var(--ui-radius-card)] bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <RotateCcw size={16} />
          </div>
          <div>
            <p className="text-xs font-black text-slate-800">Reset Setelan Fitur</p>
            <p className="text-[11px] font-medium text-slate-400">Kembalikan semua modul ke kondisi aktif bawaan pabrik.</p>
          </div>
        </div>

        {confirmReset ? (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-rose-600 font-bold">Yakin reset semua?</span>
            <Button 
              variant="outline" 
              onClick={handleReset}
              className="bg-rose-600 text-white hover:bg-rose-700 border-none font-bold text-xs px-3.5 py-2"
            >
              Ya, Reset
            </Button>
            <Button 
              variant="outline" 
              onClick={() => setConfirmReset(false)}
              className="text-slate-600 hover:bg-slate-100 text-xs px-3.5 py-2"
            >
              Batal
            </Button>
          </div>
        ) : (
          <Button 
            variant="outline" 
            onClick={() => setConfirmReset(true)}
            disabled={pending || syncStatus !== 'ready'}
            className="flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 border-slate-200 hover:bg-slate-50 transition-colors shadow-xs"
          >
            <RotateCcw size={14} />
            Reset ke Kondisi Awal
          </Button>
        )}
      </div>

      {/* Confirm Disable Modal */}
      {confirmKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setConfirmKey(null)} />
          <div className="relative bg-white rounded-[var(--ui-radius-card)] p-6 max-w-sm w-full shadow-[var(--ui-shadow-card)] z-10 border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 bg-amber-50 border border-amber-200/80 rounded-[var(--ui-radius-card)] flex items-center justify-center mb-4 text-amber-600">
              <AlertTriangle size={24} />
            </div>
            <h3 className="font-black text-slate-900 text-base mb-1 tracking-tight">Nonaktifkan Fitur Utama?</h3>
            <p className="text-xs font-medium text-slate-500 leading-relaxed mb-6">
              Mematikan modul <strong>{FITUR_CONFIG.find(f => f.key === confirmKey)?.label}</strong> dapat 
              membatasi fungsi penting bagi pengguna.
            </p>
            <div className="flex gap-2.5">
              <Button 
                variant="outline" 
                onClick={() => setConfirmKey(null)}
                className="flex-1 text-xs font-bold text-slate-600 hover:bg-slate-100 border-slate-200"
              >
                Batal
              </Button>
              <button 
                onClick={handleConfirmDisable}
                className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-[var(--ui-radius-card)] py-2.5 transition-colors border-none cursor-pointer shadow-xs"
              >
                Nonaktifkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FiturManagement;
