import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, CloudUpload, DatabaseBackup, History, KeyRound,
  Lock, Palette, RefreshCw, Server,
  ShieldCheck, SlidersHorizontal, Users, UserCog, GraduationCap
} from 'lucide-react';
import { FITUR_CONFIG } from '../../../store/monitoring/fiturStore.js';
import useFiturStore from '../../../store/monitoring/fiturStore.js';

const SECTIONS = [
  {
    title: 'Pengguna & Keamanan',
    description: 'Akun, jabatan, izin, dan jejak aktivitas.',
    icon: ShieldCheck,
    color: 'border-sky-200 bg-sky-50 text-sky-800',
    iconColor: 'bg-sky-100 text-sky-700',
    links: [
      { label: 'Akun', tab: 'pengaturanuser', icon: Users },
      { label: 'Jabatan & Role', tab: 'manajemen_role', icon: UserCog },
      { label: 'Hak Akses', tab: 'hak_akses', icon: ShieldCheck },
      { label: 'Keamanan Akun', tab: 'keamanan', icon: Lock },
      { label: 'Status Sandi', tab: 'log_password', icon: KeyRound },
      { label: 'Log Aktivitas', tab: 'audit_log', icon: History }
    ]
  },
  {
    title: 'Fitur & Tampilan',
    description: 'Atur modul yang tersedia dan identitas visual.',
    icon: SlidersHorizontal,
    color: 'border-violet-200 bg-violet-50 text-violet-800',
    iconColor: 'bg-violet-100 text-violet-700',
    links: [
      { label: 'Kontrol Fitur', tab: 'fitur', icon: SlidersHorizontal },
      { label: 'Tampilan Web', tab: 'tampilan', icon: Palette }
    ]
  },
  {
    title: 'Integrasi & Cloud',
    description: 'Layanan pesan, penyimpanan, dan pemulihan.',
    icon: CloudUpload,
    color: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    iconColor: 'bg-emerald-100 text-emerald-700',
    links: [
      { label: 'Layanan Terhubung', tab: 'whatsapp', icon: CloudUpload },
      { label: 'Backup & Pemulihan', tab: 'gdrive_backup', icon: DatabaseBackup }
    ]
  }
];

const formatCheckedAt = date => new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit'
}).format(date);

export default function RingkasanKonfigurasi({ teachers = [], staffs = [], students = [], adminUser = {}, rolePermissions = {}, currentUser, setActiveTab, syncAuthSnapshotNow }) {
  const fitur = useFiturStore(state => state.fitur);
  const authToken = currentUser?.authToken;
  const [status, setStatus] = useState({ database: null, schedule: null, drive: null, checkedAt: null, loading: false });

  const refreshStatus = useCallback(async (signal) => {
    setStatus(previous => ({ ...previous, loading: true }));
    const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
    const paths = ['/api/auth/ping', '/api/backup/schedule', '/api/backup-gdrive/status'];
    const results = await Promise.allSettled(paths.map(async (path, index) => {
      const response = await fetch(path, { signal, headers: index === 0 ? {} : headers });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const body = await response.json();
      if (!body.ok) throw new Error('Status tidak tersedia');
      return body;
    }));
    if (signal?.aborted) return;
    setStatus({
      database: results[0].status === 'fulfilled' ? results[0].value.database : null,
      schedule: results[1].status === 'fulfilled' ? results[1].value.data : null,
      drive: results[2].status === 'fulfilled' ? results[2].value.data : null,
      checkedAt: new Date(),
      loading: false
    });
  }, [authToken]);

  useEffect(() => {
    const controller = new AbortController();
    refreshStatus(controller.signal);
    return () => controller.abort();
  }, [refreshStatus]);

  const metrics = useMemo(() => {
    const totalFeatures = FITUR_CONFIG.length;
    const activeFeatures = FITUR_CONFIG.filter(item => fitur?.[item.key] !== false).length;
    return [
      { label: 'Akun pegawai', value: teachers.length + staffs.length + (adminUser?.username ? 1 : 0), detail: `${teachers.length} guru · ${staffs.length} staf · ${adminUser?.username ? '1 admin' : 'admin belum tercatat'}`, icon: Users, color: 'border-sky-200 bg-sky-50 text-sky-700' },
      { label: 'Data siswa', value: students.length, detail: 'Tercatat pada data sekolah', icon: GraduationCap, color: 'border-cyan-200 bg-cyan-50 text-cyan-700' },
      { label: 'Role terdaftar', value: Object.keys(rolePermissions).filter(key => !key.startsWith('__')).length, detail: 'Periksa izin pada Hak Akses', icon: ShieldCheck, color: 'border-violet-200 bg-violet-50 text-violet-700' },
      { label: 'Fitur aktif', value: `${activeFeatures}/${totalFeatures}`, detail: 'Berdasarkan kontrol fitur', icon: SlidersHorizontal, color: 'border-amber-200 bg-amber-50 text-amber-700' }
    ];
  }, [teachers.length, staffs.length, students.length, adminUser?.username, rolePermissions, fitur]);

  const unknownStatus = status.checkedAt ? 'Status tidak tersedia' : 'Belum diperiksa';
  const serviceStatuses = [
    { label: 'Basis data', icon: Server, value: status.database?.ok === true ? 'Tersambung' : status.database?.ok === false ? 'Perlu diperiksa' : unknownStatus, good: status.database?.ok === true, known: status.database !== null },
    { label: 'Jadwal backup', icon: DatabaseBackup, value: status.schedule ? (status.schedule.enabled ? `Harian · ${String(status.schedule.hour).padStart(2, '0')}.00 WIB` : 'Dijeda') : unknownStatus, good: status.schedule?.enabled === true, known: status.schedule !== null },
    { label: 'Google Drive', icon: CloudUpload, value: status.drive ? (status.drive.ready ? 'Siap backup' : status.drive.paused ? 'Dijeda' : status.drive.configured ? 'Perlu diperiksa' : 'Belum diatur') : unknownStatus, good: status.drive?.ready === true, known: status.drive !== null }
  ];

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div>
        <h2 className="text-sm font-bold text-slate-800">Gambaran data</h2>
        <p className="mt-0.5 text-xs text-slate-500">Angka mengikuti data yang sedang dimuat aplikasi.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(metric => <div key={metric.label} className="rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-4 shadow-xs">
          <span className={`mb-3 flex h-9 w-9 items-center justify-center rounded-[var(--ui-radius-small)] border ${metric.color}`}><metric.icon size={18} /></span>
          <p className="text-[11px] font-semibold text-slate-500">{metric.label}</p>
          <p className="mt-0.5 text-xl font-bold text-slate-800">{metric.value}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{metric.detail}</p>
        </div>)}
      </div>

      <div>
        <h2 className="text-sm font-bold text-slate-800">Area pengaturan</h2>
        <p className="mt-0.5 text-xs text-slate-500">Pilih tugas yang ingin dikerjakan.</p>
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        {SECTIONS.map(section => <section key={section.title} className="overflow-hidden rounded-[var(--ui-radius-card)] border border-slate-200 bg-white shadow-xs">
          <div className={`flex items-start gap-3 border-b p-4 ${section.color}`}>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ${section.iconColor}`}><section.icon size={18} /></span>
            <div><h3 className="text-sm font-bold text-slate-800">{section.title}</h3><p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{section.description}</p></div>
          </div>
          <div className="grid grid-cols-1 gap-1 p-2 sm:grid-cols-2 xl:grid-cols-1">
            {section.links.map(link => <button key={link.tab} type="button" onClick={() => setActiveTab(link.tab)} className="flex w-full items-center gap-2 rounded-[var(--ui-radius-small)] px-3 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)]">
              <link.icon size={15} className="shrink-0 text-slate-500" /><span className="min-w-0 flex-1">{link.label}</span><ArrowRight size={14} className="shrink-0 text-slate-400" />
            </button>)}
          </div>
        </section>)}
      </div>

      <section className="rounded-[var(--ui-radius-card)] border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="text-sm font-bold text-slate-800">Status layanan</h3><p className="mt-0.5 text-[11px] text-slate-500">{status.checkedAt ? `Terakhir diperiksa ${formatCheckedAt(status.checkedAt)} WIB.` : 'Memeriksa layanan...'} Status ini bukan pemantauan langsung.</p></div>
          <button type="button" onClick={() => refreshStatus()} disabled={status.loading} className="inline-flex items-center gap-1.5 rounded-[var(--ui-radius-small)] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} className={status.loading ? 'animate-spin' : ''} />Periksa ulang</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {serviceStatuses.map(item => <div key={item.label} className="flex items-center gap-3 rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50/60 p-3">
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ${item.good ? 'bg-emerald-100 text-emerald-700' : item.known ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-600'}`}><item.icon size={16} /></span>
            <div><p className="text-[11px] text-slate-500">{item.label}</p><p className="text-xs font-bold text-slate-800">{status.loading && !status.checkedAt ? 'Memeriksa...' : item.value}</p></div>
          </div>)}
        </div>
      </section>

      {typeof syncAuthSnapshotNow === 'function' && <div className="flex flex-col gap-3 rounded-[var(--ui-radius-card)] border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-xs font-bold text-slate-800">Sinkronisasi data akun</p><p className="mt-0.5 text-[11px] text-slate-600">Perbarui snapshot autentikasi setelah perubahan data guru atau staf.</p></div>
        <button type="button" onClick={() => syncAuthSnapshotNow()} className="inline-flex items-center justify-center gap-2 rounded-[var(--ui-radius-small)] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"><RefreshCw size={14} />Sinkronkan akun</button>
      </div>}
    </div>
  );
}
