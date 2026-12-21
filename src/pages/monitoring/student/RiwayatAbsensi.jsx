import { useState, useEffect, useCallback } from 'react';
import { Search, History, Calendar, HelpCircle, CheckCircle2, Clock, Info, HeartPulse, XCircle, Star } from '../../../components/ui/publicIconComponents.js';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import { attendanceStatus } from './attendanceStatus.mjs';
import AttendanceStatusBadge from '../../../components/monitoring/ui/AttendanceStatusBadge.jsx';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import { getAttendanceStatusVisual } from '../../../components/monitoring/ui/attendanceStatusVisuals.mjs';
import useAuthStore from '../../../store/monitoring/authStore';

const MONTH_OPTIONS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
].map((label, idx) => ({ value: idx + 1, label }));

/**
 * student/RiwayatAbsensi.jsx — Overhauled Attendance History & Analytics.
 * Ultra-clean, modern, responsive mobile UI with full theme color & database sync.
 */

const STATUS_ICONS = {
  libur: Calendar,
  unknown: HelpCircle,
  hadir: CheckCircle2,
  terlambat: Clock,
  izin: Info,
  sakit: HeartPulse,
  alpa: XCircle,
  khusus: Star,
};

const RiwayatAbsensi = () => {
  const { user } = useAuthStore();

  const todayJkt = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const [initYear, initMonth] = todayJkt.split('-').map(Number);
  const [selectedMonth, setSelectedMonth] = useState(initMonth);
  const [selectedYear, setSelectedYear] = useState(initYear);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [loadError, setLoadError] = useState('');

  const studentName = user?.name || user?.nama || user?.username || 'Siswa';
  const studentNis = user?.username || user?.nis || '-';
  const studentClass = user?.class_name || user?.kelas || '-';
  const yearOptions = [initYear - 1, initYear, initYear + 1].map(y => ({ value: y, label: String(y) }));

  const fetchAttendanceHistory = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      let authToken = user?.authToken;
      if (!authToken) {
        const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
        authToken = raw ? JSON.parse(raw)?.authToken : null;
      }

      const params = new URLSearchParams({
        month: String(selectedMonth),
        year: String(selectedYear),
      });
      const res = await fetch(`/api/monitoring/absensi/siswa?${params}`, {
        headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {}
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Riwayat absensi gagal dimuat.');
      
      const records = data.ok && data.data?.records && typeof data.data.records === 'object'
        ? Object.entries(data.data.records)
            .filter(([date]) => date <= todayJkt)
            .map(([date, record]) => ({ date, ...record }))
        : [];
      setAttendance(records);
    } catch (error) {
      setAttendance([]);
      setLoadError(error.message || 'Riwayat absensi tidak dapat dimuat dari server.');
    } finally {
      setLoading(false);
    }
  }, [user, selectedMonth, selectedYear, todayJkt]);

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
      <PageHeader showOnMobile title="Riwayat" icon={History} />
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
          { label: 'Izin/Sakit', value: counts.izin, Icon: Info, color: 'text-sky-700' },
          { label: 'Alpa', value: counts.absen, Icon: XCircle, color: 'text-rose-700' },
        ].map(({ label, value, Icon: StatIcon, color }, index) => (
          <div key={label} className={index === 3 ? 'min-w-0 px-2 py-1' : 'min-w-0 border-r border-slate-100 px-2 py-1'}>
            <p className={'flex items-center gap-1 text-[10px] font-semibold ' + color}><StatIcon className="h-[13px] w-[13px]" />{label}</p>
            <p className="mt-1 text-lg font-bold leading-none tabular-nums text-slate-900">{loading ? '…' : loadError ? '—' : value}</p>
          </div>
        ))}
      </section>

      {/* ── 3. ATTENDANCE HISTORY LOG LIST & FILTER SEARCH ── */}
      <div className="ui-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
            Histori Absensi Harian
          </h2>

          {/* Month/Year Filters + Search Box */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="w-32">
              <CustomSelect
                value={selectedMonth}
                onChange={val => setSelectedMonth(Number(val))}
                options={MONTH_OPTIONS}
                placeholder="Bulan"
              />
            </div>
            <div className="w-24">
              <CustomSelect
                value={selectedYear}
                onChange={val => setSelectedYear(Number(val))}
                options={yearOptions}
                placeholder="Tahun"
              />
            </div>
            <div className="relative flex-1 sm:w-48">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5" />
              <input
                type="text"
                placeholder="Cari tanggal/status..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-medium"
              />
            </div>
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
              const StatusIcon = STATUS_ICONS[visualKey] || Clock;

              const dateVal = item.date || item.timestamp || item.created_at;
              const cleanDate = dateVal ? String(dateVal).slice(0, 10) : '';
              const dateDisplay = cleanDate
                ? (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) ? new Date(`${cleanDate}T12:00:00Z`) : new Date(dateVal))
                    .toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
                : '-';

              return (
                <div key={item.id || idx} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ui-radius-small)] border border-[var(--ui-border-soft)] bg-[var(--ui-card-bg)] p-3 transition-colors hover:bg-[var(--ui-surface-muted)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-[var(--ui-radius-small)] flex items-center justify-center shrink-0 border ${cfg.surface} ${cfg.text}`}>
                      <StatusIcon className="h-[18px] w-[18px]" />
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
