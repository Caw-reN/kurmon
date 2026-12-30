import { useMemo, useState, useEffect, Suspense, lazy } from 'react';
import {
  Settings, ShieldCheck, Users, Shield, SlidersHorizontal,
  Palette, MessageSquare, KeyRound, DatabaseBackup, History,
  LayoutDashboard,
  Lock, CloudUpload
} from '../../../components/ui/publicIconComponents.js';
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
const PasswordResetRequests = lazy(() => import('../tabs/PasswordResetRequests.jsx'));
const AdminTwoFactorCard = lazy(() => import('../tabs/AdminTwoFactorCard.jsx'));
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
    description: 'Ringkasan data utama dan status layanan.',
    icon: LayoutDashboard,
    defaultSub: 'ringkasan',
    tabs: []
  },
  pengguna_akses: {
    id: 'pengguna_akses',
    title: 'Pengguna & Keamanan',
    description: 'Kelola pengguna, jabatan, sandi, dan riwayat aktivitas.',
    icon: ShieldCheck,
    defaultSub: 'pengaturanuser',
    tabs: [
      { id: 'pengaturanuser', label: 'Akun Pengguna', description: 'Tambah, edit, dan aktifkan akun.', icon: Users, tone: 'sky' },
      { id: 'manajemen_role', label: 'Jabatan & Hak Akses', description: 'Tetapkan jabatan dan izin menu.', icon: Shield, tone: 'violet' },
      { id: 'keamanan', label: 'Sandi & Keamanan', description: 'Ubah sandi dan pantau status akun.', icon: Lock, tone: 'amber' },
      { id: 'audit_log', label: 'Aktivitas', description: 'Telusuri tindakan pengguna.', icon: History, tone: 'rose' }
    ]
  },
  modul_tampilan: {
    id: 'modul_tampilan',
    title: 'Fitur & Tampilan',
    description: 'Kelola modul fitur dan tampilan web.',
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
    description: 'Kelola layanan terhubung dan backup data.',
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

  if (raw === 'hak_akses') return { sectionKey: 'pengguna_akses', subTabId: 'manajemen_role' };
  if (raw === 'log_password' || raw === 'status_password') return { sectionKey: 'pengguna_akses', subTabId: 'keamanan' };
  if (raw === 'pengaturanuser' || raw === 'manajemen_role' || raw === 'keamanan' || raw === 'audit_log') {
    return { sectionKey: 'pengguna_akses', subTabId: raw };
  }
  if (raw === 'fitur' || raw === 'tampilan') {
    return { sectionKey: 'modul_tampilan', subTabId: raw };
  }
  if (raw === 'api_keys') return { sectionKey: 'integrasi_cloud', subTabId: 'whatsapp' };
  if (raw === 'whatsapp' || raw === 'gdrive_backup') {
    return { sectionKey: 'integrasi_cloud', subTabId: raw };
  }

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
  const [resetTarget, setResetTarget] = useState(null);
  const [positionPane, setPositionPane] = useState('assignment');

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
        <nav aria-label="Pengguna dan keamanan" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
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
                <TabPengaturanUser {...props} hideHeader onResetPasswordUser={user => {
                  setResetTarget(user);
                  setActiveTab('keamanan');
                }} />
              )}
              {subTabId === 'manajemen_role' && (
                <div className="space-y-4">
                  <div className="rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-4 sm:p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-base font-bold text-slate-800">Jabatan & Hak Akses</h2>
                        <p className="mt-1 text-xs text-slate-500">Kelola penugasan personel, lihat struktur, dan atur izin jabatan di satu tempat.</p>
                      </div>
                      <div className={`grid ${isSuper ? 'grid-cols-3' : 'grid-cols-2'} gap-1 rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 p-1`} aria-label="Bagian jabatan dan hak akses">
                        {[
                          { id: 'assignment', label: 'Personel', icon: Users },
                          { id: 'structure', label: 'Struktur', icon: Shield },
                          ...(isSuper ? [{ id: 'permissions', label: 'Hak akses', icon: ShieldCheck }] : []),
                        ].map(pane => {
                          const PaneIcon = pane.icon;
                          return (
                            <button key={pane.id} type="button" aria-pressed={positionPane === pane.id} onClick={() => setPositionPane(pane.id)} className={`flex min-h-9 items-center justify-center gap-1.5 rounded-[var(--ui-radius-small)] px-2 text-[11px] font-semibold transition-colors sm:text-xs ${positionPane === pane.id ? 'bg-white text-[var(--ui-primary)] shadow-xs' : 'text-slate-600 hover:bg-white/70'}`}>
                              <PaneIcon size={14} /><span>{pane.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  {(positionPane !== 'permissions' || !isSuper) && <ManajemenRole {...props} hideHeader embeddedView={!isSuper && positionPane === 'permissions' ? 'assignment' : positionPane} onManageCustomPosition={isSuper ? () => setPositionPane('permissions') : undefined} />}
                  {isSuper && positionPane === 'permissions' && <TabHakAkses {...props} hideHeader embedded />}
                </div>
              )}
              {subTabId === 'keamanan' && (
                <div className="space-y-6">
                  <TabKeamanan {...props} hideHeader />
                  {isSuper && <AdminTwoFactorCard showNotification={props.showNotification} />}
                  {isSuper && <PasswordResetRequests {...props} />}
                  {isSuper && <ConfigDisclosure title="Status sandi pengguna" description="Pantau akun dan reset sandi pengguna dari satu tempat." icon={KeyRound} tone="amber" defaultOpen={Boolean(resetTarget)}>
                    <TabLogPassword {...props} hideHeader resetTarget={resetTarget} onResetTargetHandled={() => setResetTarget(null)} />
                  </ConfigDisclosure>}
                </div>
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
