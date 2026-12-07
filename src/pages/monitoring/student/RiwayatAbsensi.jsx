import { useState, useEffect, useCallback } from 'react';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import { studentIcons } from '../../../components/monitoring/ui/studentIcons.js';
import { attendanceStatus } from './attendanceStatus.mjs';
import AttendanceStatusBadge from '../../../components/monitoring/ui/AttendanceStatusBadge.jsx';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import { getAttendanceStatusVisual } from '../../../components/monitoring/ui/attendanceStatusVisuals.mjs';
import { 
  CheckCircle2, XCircle, Clock, Calendar, CalendarDays, Search, Sparkles
} from 'lucide-react';
import useAuthStore from '../../../store/monitoring/authStore';
import { useAppStore } from '../../../store/useAppStore.js';

/**
 * student/RiwayatAbsensi.jsx — Overhauled Attendance History & Analytics.
 * Ultra-clean, modern, responsive mobile UI with full theme color & database sync.
 */

const STATUS_ICONS = { libur: CalendarDays, unknown: Clock, hadir: CheckCircle2, terlambat: Clock, izin: Calendar, sakit: Calendar, alpa: XCircle, khusus: Sparkles };

const RiwayatAbsensi = () => {
  const { user } = useAuthStore();
  const appSettings = useAppStore((state) => state.appSettings) || {};
  const primaryColor = appSettings.primaryColor || appSettings.themeColor || 'var(--ui-primary, #059669)';
  const themeColorCSS = primaryColor.startsWith('var') ? 'var(--ui-primary, #059669)' : primaryColor;

  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [loadError, setLoadError] = useState('');

  const studentName = user?.name || user?.nama || user?.username || 'Siswa';
  const studentNis = user?.username || user?.nis || '-';
  const studentClass = user?.class_name || user?.kelas || '-';

  const fetchAttendanceHistory = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const sessionData = JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}');
      const authToken = sessionData?.authToken;

      const now = new Date();
      const params = new URLSearchParams({
        month: String(now.getMonth() + 1),
        year: String(now.getFullYear()),
      });
      const res = await fetch(`/api/monitoring/absensi/siswa?${params}`, {
        headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {}
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Riwayat absensi gagal dimuat.');
      
      const records = data.ok && data.data?.records && typeof data.data.records === 'object'
        ? Object.entries(data.data.records).map(([date, record]) => ({ date, ...record }))
        : [];
      setAttendance(records);
    } catch (error) {
      setAttendance([]);
      setLoadError(error.message || 'Riwayat absensi tidak dapat dimuat dari server.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchAttendanceHistory();
  }, [fetchAttendanceHistory]);

  const counts = attendance.reduce((acc, a) => {
    const status = attendanceStatus(a);
    if (Object.hasOwn(acc, status)) acc[status] += 1;
    return acc;
  }, { hadir: 0, terlambat: 0, izin: 0, absen: 0 });

  const totalRecordCount = counts.hadir + counts.terlambat + counts.izin + counts.absen;
  const attendanceRate = totalRecordCount > 0 
    ? Math.round(((counts.hadir + counts.terlambat) / totalRecordCount) * 100) 
    : 0;

  const filteredAttendance = attendance.filter(item => {
    const dStr = item.date || item.created_at || '';
    const stStr = item.status || '';
    const query = searchTerm.toLowerCase();
    return dStr.toLowerCase().includes(query) || stStr.toLowerCase().includes(query);
  });

  return (
    <div className="w-full min-w-0 space-y-3 sm:space-y-4 font-sans text-slate-800">
      
      {/* ── 1. HEADER TITLE & HERO REKAP CARD ── */}
      <PageHeader showOnMobile title="Riwayat" iconSrc={studentIcons.riwayat} />
      <section className="ui-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5" aria-label="Rekap kehadiran">
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-snug break-words">{studentName}</h2>
          <p className="mt-1 text-xs text-slate-600">NIS {studentNis} · {studentClass}</p>
        </div>
        <p className="text-xs text-slate-600">Kehadiran <strong className="ml-1 text-base text-[var(--ui-primary)]">{loading ? '…' : loadError ? '—' : `${attendanceRate}%`}</strong></p>
      </section>

      <section aria-label="Rekap status kehadiran" className="ui-card grid grid-cols-4 bg-white p-2">
        {[
          { label: 'Hadir', value: counts.hadir, Icon: CheckCircle2, color: 'text-emerald-700' },
          { label: 'Terlambat', value: counts.terlambat, Icon: Clock, color: 'text-amber-700' },
          { label: 'Izin/Sakit', value: counts.izin, Icon: Calendar, color: 'text-sky-700' },
          { label: 'Alpa', value: counts.absen, Icon: XCircle, color: 'text-rose-700' },
        ].map(({ label, value, Icon, color }, index) => (
          <div key={label} className={index === 3 ? 'min-w-0 px-2 py-1' : 'min-w-0 border-r border-slate-100 px-2 py-1'}>
            <p className={'flex items-center gap-1 text-[10px] font-semibold ' + color}><Icon size={13} aria-hidden="true" />{label}</p>
            <p className="mt-1 text-lg font-bold leading-none tabular-nums text-slate-900">{loading ? '…' : loadError ? '—' : value}</p>
          </div>
        ))}
      </section>

      {/* ── 3. ATTENDANCE HISTORY LOG LIST & FILTER SEARCH ── */}
      <div className="ui-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
            <Clock size={16} style={{ color: themeColorCSS }} /> Histori Absensi Harian
          </h2>

          {/* Search Box */}
          <div className="relative w-full sm:w-56">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-600" />
            <input
              type="text"
              placeholder="Cari tanggal atau status..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-medium"
            />
          </div>
        </div>

        {loading ? (
          <DataStateNotice state="loading" title="Memuat riwayat absensi" />
        ) : loadError ? (
          <DataStateNotice state="error" description={loadError} onRetry={fetchAttendanceHistory} />
        ) : filteredAttendance.length === 0 ? (
          <DataStateNotice state="empty" title={searchTerm ? 'Tidak ada hasil pencarian' : 'Belum ada catatan riwayat absensi'} description={searchTerm ? 'Coba kata kunci tanggal atau status lain.' : 'Catatan absensi harian akan tampil di sini setelah tersedia.'} />
        ) : (
          <div className="space-y-3">
            {[...filteredAttendance].reverse().map((item, idx) => {
              const cfgKey = attendanceStatus(item);
              const visualKey = cfgKey === 'absen' ? 'alpa' : cfgKey === 'izin' && /sakit/i.test(item.status || '') ? 'sakit' : cfgKey;
              const cfg = getAttendanceStatusVisual(visualKey);
              const IconComp = STATUS_ICONS[visualKey] || Clock;

              const dateVal = item.date || item.timestamp || item.created_at;
              const dateDisplay = dateVal 
                ? new Date(dateVal).toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' })
                : '-';

              return (
                <div key={item.id || idx} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ui-radius-small)] border border-[var(--ui-border-soft)] bg-[var(--ui-card-bg)] p-3 transition-colors hover:bg-[var(--ui-surface-muted)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-[var(--ui-radius-small)] flex items-center justify-center shrink-0 border ${cfg.surface}`}>
                      <IconComp size={18} className={cfg.text} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{dateDisplay}</p>
                      <p className="text-xs text-slate-600 font-medium mt-1">
                        Masuk: {item.jam_masuk || item.timeIn || '-'} • Pulang: {item.jam_keluar || item.timeOut || '-'}
                      </p>
                      {item.source && <p className="text-xs text-slate-600 font-semibold mt-0.5">Sumber: {item.source}</p>}
                    </div>
                  </div>

                  <AttendanceStatusBadge status={visualKey} className="shrink-0" />
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};

export default RiwayatAbsensi;
