import { useMemo, useState, useEffect, Suspense, lazy } from 'react';
import {
  Settings, ShieldCheck, Users, Shield, SlidersHorizontal,
  Palette, MessageSquare, KeyRound, DatabaseBackup, History,
  LayoutDashboard,
  Lock, CloudUpload
} from 'lucide-react';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import ConfigDisclosure from '../../../components/admin/ConfigDisclosure.jsx';
import RingkasanKonfigurasi from './RingkasanKonfigurasi.jsx';

// Lazy load sub-modul konfigurasi untuk performa optimal
const TabHakAkses = lazy(() => import('../tabs/TabHakAkses.jsx'));
const TabPengaturanUser = lazy(() => import('../tabs/TabPengaturanUser.jsx'));
const ManajemenRole = lazy(() => import('../tabs/ManajemenRole.jsx'));
const FiturManagement = lazy(() => import('./FiturManagement.jsx'));
const TabTampilan = lazy(() => import('../tabs/TabTampilan.jsx'));
const IntegrasiWhatsApp = lazy(() => import('./IntegrasiWhatsApp.jsx'));
const BackupGDrive = lazy(() => import('./BackupGDrive.jsx'));
const ManajemenAPIKey = lazy(() => import('./ManajemenAPIKey.jsx'));
const TabLogPassword = lazy(() => import('../tabs/TabLogPassword.jsx'));
const TabKeamanan = lazy(() => import('../tabs/TabKeamanan.jsx'));
const AuditLog = lazy(() => import('./AuditLog.jsx'));

const ACCESS_TONES = {
  sky: 'border-sky-200 bg-sky-50 text-sky-700',
  violet: 'border-violet-200 bg-violet-50 text-violet-700',
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-700',
  cyan: 'border-cyan-200 bg-cyan-50 text-cyan-700',
  rose: 'border-rose-200 bg-rose-50 text-rose-700'
};

// Kategori konfigurasi yang terhubung ke sidebar utama
export const CONFIG_SECTIONS = {
  ringkasan: {
    id: 'konfigurasi_sistem',
    title: 'Ringkasan Sistem',
    description: 'Lihat data utama, buka pengaturan, dan periksa status layanan sekolah.',
    icon: LayoutDashboard,
    defaultSub: 'ringkasan',
    tabs: []
  },
  pengguna_akses: {
    id: 'pengguna_akses',
    title: 'Pengguna & Keamanan',
    description: 'Kelola akun, peran, izin akses, keamanan sandi, dan riwayat aktivitas dalam satu tempat.',
    icon: ShieldCheck,
    defaultSub: 'pengaturanuser',
    tabs: [
      { id: 'pengaturanuser', label: 'Akun Pengguna', description: 'Kelola akun admin, guru, dan staf.', icon: Users, tone: 'sky' },
      { id: 'manajemen_role', label: 'Jabatan Pengguna', description: 'Tetapkan jabatan guru dan staf.', icon: Shield, tone: 'violet' },
      { id: 'hak_akses', label: 'Hak Akses Jabatan', description: 'Tambah jabatan kustom dan atur izin menunya.', icon: ShieldCheck, tone: 'emerald' },
      { id: 'keamanan', label: 'Keamanan Akun', description: 'Perbarui sandi akun Anda.', icon: Lock, tone: 'amber' },
      { id: 'log_password', label: 'Status Sandi', description: 'Pantau perubahan sandi pengguna.', icon: KeyRound, tone: 'cyan' },
      { id: 'audit_log', label: 'Log Aktivitas', description: 'Telusuri perubahan dan tindakan.', icon: History, tone: 'rose' }
    ]
  },
  modul_tampilan: {
    id: 'modul_tampilan',
    title: 'Fitur & Tampilan',
    description: 'Aktifkan/nonaktifkan modul fitur sistem dan sesuaikan identitas visual serta tema web.',
    icon: SlidersHorizontal,
    defaultSub: 'fitur',
    tabs: [
      { id: 'fitur', label: 'Kontrol Fitur', icon: SlidersHorizontal },
      { id: 'tampilan', label: 'Tampilan Web', icon: Palette }
    ]
  },
  integrasi_cloud: {
    id: 'integrasi_cloud',
    title: 'Integrasi & Cloud',
    description: 'Atur layanan terhubung dan backup sekolah dari dua halaman yang ringkas.',
    icon: CloudUpload,
    defaultSub: 'whatsapp',
    tabs: [
      { id: 'whatsapp', label: 'Layanan Terhubung', icon: MessageSquare },
      { id: 'gdrive_backup', label: 'Backup & Pemulihan', icon: DatabaseBackup }
    ]
  }
};

// Backward-compatible exports
export const CONFIG_NAV_GROUPS = Object.values(CONFIG_SECTIONS);
export const CONFIG_NAV_ITEMS = CONFIG_NAV_GROUPS;

// Pemeta ID tab (lama maupun baru) ke sectionKey dan subTabId yang tepat
const resolveSectionAndSub = (rawId) => {
  const raw = String(rawId || '').toLowerCase().trim();
  if (!raw || raw === 'konfigurasi_sistem' || raw === 'pengaturan_sistem' || raw === 'dashboard_sistem' || raw === 'ringkasan') {
    return { sectionKey: 'ringkasan', subTabId: 'ringkasan' };
  }
  if (raw === 'pengguna_akses') return { sectionKey: 'pengguna_akses', subTabId: 'pengaturanuser' };
  if (raw === 'modul_tampilan' || raw === 'fitur_tampilan') return { sectionKey: 'modul_tampilan', subTabId: 'fitur' };
  if (raw === 'integrasi_cloud') return { sectionKey: 'integrasi_cloud', subTabId: 'whatsapp' };
  if (raw === 'keamanan_audit') return { sectionKey: 'pengguna_akses', subTabId: 'keamanan' };

  if (raw === 'pengaturanuser' || raw === 'manajemen_role' || raw === 'hak_akses' || raw === 'keamanan' || raw === 'log_password' || raw === 'audit_log') {
    return { sectionKey: 'pengguna_akses', subTabId: raw };
  }
  if (raw === 'fitur' || raw === 'tampilan') {
    return { sectionKey: 'modul_tampilan', subTabId: raw };
  }
  if (raw === 'api_keys') return { sectionKey: 'integrasi_cloud', subTabId: 'whatsapp' };
  if (raw === 'whatsapp' || raw === 'gdrive_backup') {
    return { sectionKey: 'integrasi_cloud', subTabId: raw };
  }
  if (raw === 'status_password') return { sectionKey: 'pengguna_akses', subTabId: 'log_password' };

  return { sectionKey: 'ringkasan', subTabId: 'ringkasan' };
};

export default function DashboardKonfigurasiSistem(props) {
  const {
    activeTab: rawActiveTab = 'konfigurasi_sistem',
    setActiveTab: rawSetActiveTab,
    currentUser,
    isSuperAdminRole,
    checkIsAllowed
  } = props;

  const isSuper = typeof isSuperAdminRole === 'function'
    ? isSuperAdminRole(currentUser?.role)
    : ['admin', 'superadmin'].includes(String(currentUser?.role || '').toLowerCase());

  const resolved = useMemo(() => resolveSectionAndSub(rawActiveTab), [rawActiveTab]);
  const [subTabId, setSubTabId] = useState(resolved.subTabId);

  useEffect(() => {
    setSubTabId(resolved.subTabId);
  }, [resolved.subTabId]);

  const setActiveTab = (tabId) => {
    if (typeof rawSetActiveTab === 'function') {
      rawSetActiveTab(tabId);
    } else if (typeof window !== 'undefined' && typeof window.__setActiveTab === 'function') {
      window.__setActiveTab(tabId);
    }
  };

  // Jika non-admin membuka ringkasan, arahkan ke tab konfigurasi pertama yang diizinkan (misal: tampilan untuk waka_humas)
  useEffect(() => {
    if (!isSuper && resolved.sectionKey === 'ringkasan' && typeof checkIsAllowed === 'function') {
      const candidateTabs = ['tampilan', 'pengaturanuser', 'manajemen_role', 'hak_akses', 'fitur', 'whatsapp', 'gdrive_backup', 'api_keys'];
      const firstPermitted = candidateTabs.find(t => checkIsAllowed(t));
      if (firstPermitted) {
        setActiveTab(firstPermitted);
      }
    }
  }, [isSuper, resolved.sectionKey, checkIsAllowed]);

  const handleSubTabChange = (nextSubId) => {
    setSubTabId(nextSubId);
    setActiveTab(nextSubId);
  };

  const currentSection = useMemo(() => {
    const base = CONFIG_SECTIONS[resolved.sectionKey] || CONFIG_SECTIONS.ringkasan;
    if (isSuper || typeof checkIsAllowed !== 'function' || !base.tabs?.length) {
      return base;
    }
    return {
      ...base,
      tabs: base.tabs.filter(t => checkIsAllowed(t.id))
    };
  }, [resolved.sectionKey, isSuper, checkIsAllowed]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">

      {/* ── HEADER TUNGGAL DENGAN TAB TERINTEGRASI (TANPA MENU GANDA) ── */}
      <PageHeader
        title={currentSection.title}
        description={currentSection.description}
        icon={currentSection.icon || Settings}
        tabs={resolved.sectionKey === 'pengguna_akses' ? [] : currentSection.tabs}
        activeTab={subTabId}
        onTabChange={handleSubTabChange}
      />

      {resolved.sectionKey === 'pengguna_akses' && (
        <nav aria-label="Pengguna dan keamanan" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {currentSection.tabs.map(tab => {
            const active = subTabId === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSubTabChange(tab.id)}
                className={`min-w-0 rounded-[var(--ui-radius-card)] border p-3 text-left shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)] ${active ? ACCESS_TONES[tab.tone] : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                <span className={`mb-2 flex h-9 w-9 items-center justify-center rounded-[var(--ui-radius-small)] ${active ? 'bg-white/75' : ACCESS_TONES[tab.tone]}`}><Icon size={18} /></span>
                <span className="block text-xs font-bold leading-snug">{tab.label}</span>
                <span className={`mt-1 block text-[11px] leading-snug ${active ? 'text-slate-600' : 'text-slate-500'}`}>{tab.description}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* ── KONTEN LEBAR PENUH ── */}
      <div className="w-full">
        <Suspense fallback={
          <div className="ui-card bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 p-8 text-center text-slate-400 font-bold animate-pulse shadow-xs">
            Memuat modul pengaturan...
          </div>
        }>
          {/* 1. RINGKASAN SISTEM */}
          {resolved.sectionKey === 'ringkasan' && (
            <RingkasanKonfigurasi {...props} setActiveTab={setActiveTab} />
          )}

          {/* 2. PENGGUNA & HAK AKSES */}
          {resolved.sectionKey === 'pengguna_akses' && (
            <>
              {subTabId === 'pengaturanuser' && (
                <TabPengaturanUser {...props} hideHeader={true} />
              )}
              {subTabId === 'manajemen_role' && (
                <ManajemenRole {...props} hideHeader={true} />
              )}
              {subTabId === 'hak_akses' && (
                <TabHakAkses {...props} hideHeader={true} />
              )}
              {subTabId === 'keamanan' && (
                <TabKeamanan {...props} hideHeader={true} />
              )}
              {subTabId === 'log_password' && (
                <TabLogPassword {...props} hideHeader={true} />
              )}
              {subTabId === 'audit_log' && (
                <AuditLog {...props} hideHeader={true} />
              )}
            </>
          )}

          {/* 3. FITUR & TAMPILAN */}
          {resolved.sectionKey === 'modul_tampilan' && (
            <>
              {subTabId === 'fitur' && (
                <FiturManagement {...props} hideHeader={true} />
              )}
              {subTabId === 'tampilan' && (
                <TabTampilan {...props} hideHeader={true} />
              )}
            </>
          )}

          {/* 4. INTEGRASI & CLOUD */}
          {resolved.sectionKey === 'integrasi_cloud' && (
            <>
              {subTabId === 'whatsapp' && (
                <div className="space-y-4">
                  <IntegrasiWhatsApp {...props} hideHeader singlePage />
                  <ConfigDisclosure
                    key={rawActiveTab === 'api_keys' ? 'api-keys-link' : 'services-page'}
                    title="Kredensial layanan"
                    description="Kelola WhatsApp, Telegram, Google Drive, R2, Hikvision, dan API lainnya di sini."
                    icon={KeyRound}
                    tone="violet"
                    defaultOpen={rawActiveTab === 'api_keys'}
                  >
                    <ManajemenAPIKey {...props} hideHeader compact />
                  </ConfigDisclosure>
                </div>
              )}
              {subTabId === 'gdrive_backup' && (
                <BackupGDrive {...props} hideHeader singlePage />
              )}
            </>
          )}

        </Suspense>
      </div>

    </div>
  );
}

export { DashboardKonfigurasiSistem };
