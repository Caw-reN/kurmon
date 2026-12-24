import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, User, GraduationCap, Clock, CheckCircle2, XCircle } from '../../../components/ui/publicIconComponents.js';
import useAuthStore from'../../../store/monitoring/authStore.js';
import { Badge, StatCard, Avatar, PageHeader, SharedDashboardLogs } from'../../../components/monitoring/ui/index.js';


/**
 * teacher/Dashboard.jsx
 * Dashboard Guru Pembimbing — Monitoring siswa bimbingan.
 * Data real dari API, bukan dummy.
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

const TeacherDashboard = ({ embedded = false, onSelectSection } = {}) => {
  const [siswas, setSiswas] = useState([]);
  const [jurnalPending, setJurnalPending] = useState([]);
  const [jadwalPiket, setJadwalPiket] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const today = new Date().toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta'
  });

  useEffect(() => {
    const sessionId = getSessionId(user);
    const headers = sessionId ? { 'X-Session-Id': `${sessionId}` } : {};
    const teacherIdentifiers = new Set(
      [user?.code, user?.id, user?.username]
        .filter(Boolean)
        .map(v => String(v).trim().toLowerCase())
    );
    const role = String(user?.role || '').toLowerCase();
    const isTeacherOnly = ['guru', 'teacher', 'pembimbing'].includes(role);

    Promise.all([
      fetch('/api/monitoring/pkl-students', { headers }).then(r => r.json()).catch(() => ({ ok: false, data: [] })),
      fetch('/api/pkl/logbooks', { headers }).then(r => r.json()).catch(() => ({ ok: false, data: [] })),
      fetch('/api/kedisiplinan/jadwal', { headers }).then(r => r.json()).catch(() => ({ ok: false, data: [] })),
    ]).then(([studData, logData, jadwalData]) => {
      if (studData?.ok && Array.isArray(studData.data)) {
        const list = isTeacherOnly && teacherIdentifiers.size > 0
          ? studData.data.filter(s => teacherIdentifiers.has(String(s.teacher_code || '').trim().toLowerCase()))
          : studData.data;
        setSiswas(list);
      }
      if (logData?.ok && Array.isArray(logData.data)) {
        setJurnalPending(logData.data.filter(j => j.status === 'pending'));
      }
      if (jadwalData?.ok && Array.isArray(jadwalData.data) && teacherIdentifiers.size > 0) {
        const myJadwal = jadwalData.data.filter(s =>
          Array.isArray(s.guru_ids) && s.guru_ids.some(gid => teacherIdentifiers.has(String(gid).trim().toLowerCase()))
        );
        setJadwalPiket(myJadwal);
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [user]);

  return (
    <div className="space-y-6">
      {/* Header (omitted when embedded inside unified Bimbingan PKL page) */}
      {!embedded && (
        <PageHeader
          icon={User}
          title="Dashboard Guru"
          description={today}
        >
          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 sm:gap-0 mt-1 sm:mt-0 text-left sm:text-right bg-slate-50 sm:bg-transparent p-2.5 sm:p-0 rounded-[var(--ui-radius-small)] border sm:border-none border-slate-100">
            <div>
              <p className="text-xs md:text-sm font-black text-[var(--ui-primary)]">{user?.name || user?.username ||'Guru'}</p>
              <p className="text-[10px] md:text-xs text-slate-400 sm:mt-0.5">Guru Pembimbing PKL</p>
            </div>
          </div>
        </PageHeader>
      )}

        {jadwalPiket.length > 0 && (
          <div className="bg-amber-600 rounded-[var(--ui-radius-small)] p-4 md:p-6 text-white shadow-xs flex items-center justify-between border border-amber-500">
             <div>
                <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
                   Pengingat Jadwal Piket
                </h2>
                <p className="text-white/90 text-sm">
                   Anda memiliki jadwal piket mingguan pada hari: <strong className="font-black bg-white/20 px-2 py-0.5 rounded-[var(--ui-radius-small)] ml-1">{jadwalPiket.map(j => j.hari).join(', ')}</strong>
                </p>
             </div>
          </div>
        )}


      {/* ─────── Stat Cards ─────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => (onSelectSection ? onSelectSection('siswa') : navigate('/pkl-teacher/siswa'))}
          onKeyDown={e => e.key === 'Enter' && (onSelectSection ? onSelectSection('siswa') : navigate('/pkl-teacher/siswa'))}
          className="cursor-pointer"
        >
          <StatCard
            label="Siswa Bimbingan"
            value={loading ? '-' : siswas.length}
            icon={GraduationCap}
            iconBg="bg-[var(--ui-primary)]/10"
            iconColor="text-[var(--ui-primary)]"
          />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => (onSelectSection ? onSelectSection('validasi') : navigate('/pkl-teacher/validasi'))}
          onKeyDown={e => e.key === 'Enter' && (onSelectSection ? onSelectSection('validasi') : navigate('/pkl-teacher/validasi'))}
          className="cursor-pointer"
        >
          <StatCard
            label="Jurnal Pending"
            value={loading ? '-' : jurnalPending.length}
            sub="perlu divalidasi"
            icon={Clock}
            iconBg="bg-amber-100"
            iconColor="text-amber-600"
          />
        </div>
        <StatCard
          label="Siswa Aktif"
          value={loading ? '-' : siswas.filter(s => ['aktif', 'active'].includes(String(s.status || '').toLowerCase())).length}
          icon={CheckCircle2}
          iconBg="bg-emerald-100"
          iconColor="text-emerald-600"
        />
        <StatCard
          label="Selesai / Nonaktif"
          value={loading ? '-' : siswas.filter(s => !['aktif', 'active'].includes(String(s.status || '').toLowerCase())).length}
          icon={XCircle}
          iconBg="bg-slate-100"
          iconColor="text-slate-600"
        />
      </div>

      {/* ─────── List Siswa Bimbingan ─────── */}
      <div className="ui-card bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-800">Siswa PKL Terdaftar</h2>
            <p className="text-xs text-slate-400 mt-0.5">Status berdasarkan data database</p>
          </div>
          <Badge variant="default" label={`${siswas.length} siswa`} withDot={false} />
        </div>

        {loading ? (
          <div role="status" aria-label="Memuat siswa PKL" className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : siswas.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            <p className="font-medium">Belum ada siswa PKL terdaftar.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {siswas.map((s) => (
              <div key={s.id || s.nis}
                className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors">
                <Avatar name={s.name || s.nis ||'?'} size="md" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-slate-800">{s.name || s.username || 'Siswa'}</p>
                  <p className="text-xs text-slate-400">
                    {s.class_name || s.kelas || s.class || '-'} · NIS: {s.nis}{s.company_name ? ` · ${s.company_name}` : ''}
                  </p>
                </div>
                <div className="text-right flex-shrink-0 space-y-1.5">
                  <Badge variant={s.status ||'aktif'} label={s.status ||'Aktif'} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─────── Shared Activity Logs ─────── */}
      <div className="mt-4">
        <SharedDashboardLogs />
      </div>
    </div>
  );
};

export default TeacherDashboard;
