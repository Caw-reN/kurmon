import '../../../components/monitoring/ui/student-pages.css';
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../../store/monitoring/authStore';
import useFiturStore from '../../../store/monitoring/fiturStore.js';
import { ArrowRight, BookOpenCheck, Building2, CalendarDays, CreditCard, Fingerprint, GraduationCap, PieChart } from 'lucide-react';
import { getStudentDashboardAttendance } from './dashboardAttendance.mjs';
import { attendanceStatus } from './attendanceStatus.mjs';

const StudentDashboard = () => {
  const { user } = useAuthStore();
  const { isFiturAktif } = useFiturStore();
  const attendanceEnabled = isFiturAktif('absensi');
  const navigate = useNavigate();

  const [pklData, setPklData] = useState(null);
  const [studentProfile, setStudentProfile] = useState(null);
  const [logbooks, setLogbooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attendanceRecord, setAttendanceRecord] = useState(null);
  const [attendanceRecords, setAttendanceRecords] = useState({});
  const [attendanceLoading, setAttendanceLoading] = useState(true);
  const [attendanceError, setAttendanceError] = useState(false);

  const todayDate = new Date();
  const hari = todayDate.toLocaleDateString('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' });
  const tanggal = todayDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
  const dateFormatted = `${hari}, ${tanggal}`;

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setLoadError('');

    const token = user?.authToken || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;

    Promise.all([
      fetch('/api/student/profile', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      }).then(async r => {
        const payload = await r.json();
        if (!r.ok || !payload.ok) throw new Error(payload.error || 'Profil siswa gagal dimuat.');
        return payload;
      }),
      fetch('/api/monitoring/pkl-students', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      }).then(async r => {
        const payload = await r.json();
        if (!r.ok || !payload.ok) throw new Error(payload.error || 'Penempatan PKL gagal dimuat.');
        return payload;
      }),
      fetch('/api/pkl/logbooks/student', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      }).then(async r => {
        const payload = await r.json();
        if (!r.ok || !payload.ok) throw new Error(payload.error || 'Jurnal PKL gagal dimuat.');
        return payload;
      })
    ])
    .then(([profileRes, studentsRes, logbooksRes]) => {
      setStudentProfile(profileRes.data || null);
      if (studentsRes.ok && Array.isArray(studentsRes.data)) {
        const myNis = String(profileRes?.data?.nis || user?.nis || user?.username || '').trim();
        const myRecord = studentsRes.data.find(s => String(s.nis || '').trim() === myNis);
        setPklData(myRecord || null);
      }
      setLogbooks(logbooksRes.ok && Array.isArray(logbooksRes.data) ? logbooksRes.data : []);
      setLoading(false);
    })
    .catch(error => {
      setPklData(null);
      setStudentProfile(null);
      setLogbooks([]);
      setLoadError(error.message || 'Data dashboard tidak dapat dimuat.');
      setLoading(false);
    });
  }, [user]);

  useEffect(() => {
    if (!user || !attendanceEnabled) return;
    const controller = new AbortController();
    let token = user?.authToken;
    try {
      token ||= JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
    } catch { /* Token dari user tetap digunakan jika sesi browser tidak valid. */ }
    if (!token) {
      setAttendanceError(true);
      setAttendanceLoading(false);
      return;
    }
    const today = new Date();
    const dateKey = today.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    const [year, month] = dateKey.split('-');
    setAttendanceLoading(true);
    setAttendanceError(false);
    setAttendanceRecord(null);
    setAttendanceRecords({});
    fetch(`/api/monitoring/absensi/siswa?month=${month}&year=${year}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Absensi belum tersedia.');
      const records = payload.data?.records && typeof payload.data.records === 'object' ? payload.data.records : {};
      setAttendanceRecords(records);
      setAttendanceRecord(records[dateKey] || null);
    }).catch(error => {
      if (error.name !== 'AbortError') {
        setAttendanceRecord(null);
        setAttendanceRecords({});
        setAttendanceError(true);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setAttendanceLoading(false);
    });
    return () => controller.abort();
  }, [user, attendanceEnabled]);

  const quickActionModules = [
    { label: 'Absensi', Icon: Fingerprint, route: '/student/absensi', fiturKey: 'absensi' },
    { label: 'Riwayat', Icon: PieChart, route: '/student/riwayat', fiturKey: 'absensi' },
    { label: 'Kartu Pelajar', Icon: CreditCard, route: '/student/kartu-pelajar', fiturKey: 'kartu_pelajar' },
    { label: 'Jurnal PKL', Icon: BookOpenCheck, route: '/student/logbook', fiturKey: 'jurnal' },
  ].filter(item => !item.fiturKey || isFiturAktif(item.fiturKey));

  const rawName = studentProfile?.name || studentProfile?.nama || user?.name || user?.nama || user?.username || 'Siswa';
  const firstName = rawName.split(' ')[0] || 'Siswa';
  const studentNis = studentProfile?.nis || user?.nis || user?.username || '-';
  const studentClass = studentProfile?.class_name || studentProfile?.kelas || user?.class_name || user?.kelas || '-';
  const pklLocationName = pklData?.company_name || pklData?.nama_perusahaan || 'Belum ada penempatan PKL';
  const isPklActive = ['aktif', 'active'].includes(String(pklData?.status || '').toLowerCase());
  const todayKey = todayDate.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const isPklAttendanceToday = isPklActive &&
    (!pklData?.start_date || todayKey >= String(pklData.start_date).slice(0, 10)) &&
    (!pklData?.end_date || todayKey <= String(pklData.end_date).slice(0, 10));
  const attendancePresentation = getStudentDashboardAttendance(attendanceRecord, {
    loading: attendanceLoading,
    error: attendanceError,
    isPklActive: isPklAttendanceToday,
  });
  const formatPklDate = value => value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';
  const journalStats = useMemo(() => ({
    total: logbooks.length,
    approved: logbooks.filter(item => item.status === 'approved').length,
    pending: logbooks.filter(item => item.status === 'pending').length,
  }), [logbooks]);
  const attendanceSummary = useMemo(() => {
    const counts = { hadir: 0, terlambat: 0, izin: 0, absen: 0 };
    const recent = Object.entries(attendanceRecords)
      .filter(([date, record]) => date <= todayKey && record && typeof record === 'object')
      .map(([date, record]) => ({ date, status: attendanceStatus(record) }))
      .filter(item => Object.hasOwn(counts, item.status))
      .sort((a, b) => b.date.localeCompare(a.date));
    recent.forEach(item => { counts[item.status] += 1; });
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    return { counts, total, recent: recent.slice(0, 3) };
  }, [attendanceRecords, todayKey]);
  const sidePanelsEnabled = isFiturAktif('lokasi_pkl') || isFiturAktif('jurnal');

  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4 pb-6 text-slate-800">
      {loadError && <div role="alert" className="rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{loadError}</div>}

      <div className="flex items-center gap-3 pr-20 pt-1 sm:hidden">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ui-radius-control)] bg-[var(--ui-primary)] text-xs font-bold text-white">{firstName.slice(0, 2).toUpperCase()}</span>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold text-slate-900">Hai, {rawName}</h1>
          <p className="truncate text-xs text-slate-500">Kelas {studentClass} · NIS {studentNis}</p>
        </div>
      </div>

      <section aria-label="Sapaan dan status siswa" className="relative overflow-hidden rounded-[var(--ui-radius-card)] bg-[var(--ui-primary)] p-4 text-white sm:px-5">
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/15" />
        <div className="pointer-events-none absolute bottom-0 right-16 h-20 w-20 translate-y-1/2 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3 sm:gap-4">
          <div className="min-w-0 flex-1 sm:order-2">
            <h2 className="text-lg font-bold leading-tight sm:hidden">{attendanceEnabled ? attendancePresentation.headline : 'Semangat belajar hari ini'}</h2>
            <h2 className="hidden truncate text-lg font-bold leading-tight sm:block">Selamat Datang, {rawName}!</h2>
            <p className="mt-1 line-clamp-2 text-xs text-white/85 sm:hidden">{attendanceEnabled ? attendancePresentation.detail : 'Lihat kegiatan sekolah dan PKL dari dashboardmu.'}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className={attendancePresentation.tone === 'late' && attendanceEnabled ? 'rounded-[var(--ui-radius-small)] bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-950' : 'rounded-[var(--ui-radius-small)] bg-white/20 px-2 py-1 text-[11px] font-bold text-white'}>{attendanceEnabled ? attendancePresentation.label : 'Siswa'}</span>
              <span className="hidden rounded-[var(--ui-radius-small)] bg-white/15 px-2 py-1 text-[11px] font-bold sm:inline-flex"><GraduationCap size={13} className="mr-1" /> Kelas {studentClass}</span>
              <span className="inline-flex items-center rounded-[var(--ui-radius-small)] bg-black/20 px-2 py-1 text-[11px] font-bold"><CalendarDays size={12} className="mr-1" />{dateFormatted}</span>
            </div>
          </div>
          <img src={attendanceEnabled ? '/maskot/05-Ekspresi/' + attendancePresentation.mascot : '/maskot/05-Ekspresi/kara-antusias.svg'} alt="" className="order-last h-20 w-20 shrink-0 object-contain sm:order-first sm:h-16 sm:w-16" onError={event => { event.currentTarget.src = '/maskot/07-Adaptasi/kara-avatar.svg'; }} />
          {attendanceEnabled && <button type="button" onClick={() => navigate('/student/absensi')} className="relative order-3 hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--ui-radius-control)] border border-white/25 bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 sm:inline-flex">Lihat absensi <ArrowRight size={14} /></button>}
        </div>
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-12 lg:gap-4">
        {attendanceEnabled && <section aria-label="Kehadiran hari ini" className="ui-card min-w-0 bg-white p-3.5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><Fingerprint size={16} className="text-[var(--ui-primary)]" /> Kehadiran Hari Ini</h2>
          </div>
          <p className="hidden text-xs font-semibold text-slate-700 sm:block">{attendancePresentation.headline}</p>
          <p className="mt-1 hidden text-xs leading-snug text-slate-500 sm:block">{attendancePresentation.detail}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 p-2">
              <p className="text-[11px] text-slate-500">Masuk</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">{attendanceRecord?.timeIn || '--:--'}</p>
            </div>
            <div className="rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 p-2">
              <p className="text-[11px] text-slate-500">Pulang</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">{attendanceRecord?.timeOut || '--:--'}</p>
            </div>
          </div>
          <button type="button" onClick={() => navigate('/student/absensi')} className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)] px-3 py-2 text-xs font-bold text-white hover:opacity-90">Detail absensi <ArrowRight size={13} /></button>
        </section>}

        <section aria-label="Menu utama siswa" className={attendanceEnabled ? (sidePanelsEnabled ? 'ui-card min-w-0 bg-white p-3.5 lg:col-span-6' : 'ui-card min-w-0 bg-white p-3.5 lg:col-span-9') : (sidePanelsEnabled ? 'ui-card min-w-0 bg-white p-3.5 lg:col-span-8' : 'ui-card min-w-0 bg-white p-3.5 lg:col-span-12')}>
          <h2 className="mb-3 text-sm font-bold text-slate-900">Menu Utama</h2>
          <div className={quickActionModules.length === 1 ? 'grid grid-cols-1 gap-2' : quickActionModules.length === 2 ? 'grid grid-cols-2 gap-2' : quickActionModules.length === 3 ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-4 gap-2'}>
            {quickActionModules.map(({ label, Icon, route }) => (
              <button key={route} type="button" onClick={() => navigate(route)} className="group flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-[var(--ui-radius-small)] p-1 text-center transition active:scale-95 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)]">
                <span className="flex h-11 w-11 items-center justify-center rounded-[var(--ui-radius-control)] border border-slate-200 bg-[color-mix(in_srgb,var(--ui-primary)_8%,white)] text-[var(--ui-primary)]"><Icon size={20} aria-hidden="true" /></span>
                <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-700">{label}</span>
              </button>
            ))}
          </div>
          {quickActionModules.length === 0 && <p className="text-xs text-slate-500">Menu belum tersedia.</p>}
        </section>

        {sidePanelsEnabled && <div className={attendanceEnabled ? 'flex min-w-0 flex-col gap-3 lg:col-span-3' : 'flex min-w-0 flex-col gap-3 lg:col-span-4'}>
          {isFiturAktif('lokasi_pkl') && <section aria-label="Penempatan PKL" className="ui-card min-w-0 bg-white p-3.5">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><Building2 size={16} className="text-sky-600" /> Penempatan PKL</h2>
            <p className="mt-2 truncate text-sm font-semibold text-slate-800" title={pklLocationName}>{loading ? 'Memuat penempatan…' : pklLocationName}</p>
            <p className="mt-1 text-xs text-slate-500">{isPklActive ? 'Aktif' : 'Belum aktif'}{pklData?.teacher_name ? ' · ' + pklData.teacher_name : ''}</p>
            {pklData?.start_date && pklData?.end_date && <p className="mt-1 text-xs text-slate-500">{formatPklDate(pklData.start_date)} – {formatPklDate(pklData.end_date)}</p>}
            <button type="button" onClick={() => navigate('/student/lokasi')} className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--ui-primary)] hover:underline">Lihat lokasi <ArrowRight size={13} /></button>
          </section>}

          {isFiturAktif('jurnal') && <section aria-label="Ringkasan jurnal PKL" className="ui-card min-w-0 bg-white p-3.5">
            <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><BookOpenCheck size={16} className="text-violet-600" /> Jurnal PKL</h2><button type="button" onClick={() => navigate('/student/logbook')} className="cursor-pointer text-xs font-bold text-[var(--ui-primary)] hover:underline">Buka</button></div>
            <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
              {[['Total', journalStats.total], ['Disetujui', journalStats.approved], ['Menunggu', journalStats.pending]].map(([label, value]) => <div key={label} className="rounded-[var(--ui-radius-small)] bg-slate-50 px-1 py-2"><p className="text-sm font-bold text-slate-900">{value}</p><p className="text-[10px] text-slate-500">{label}</p></div>)}
            </div>
          </section>}
        </div>}
      </div>
      {attendanceEnabled && <section aria-label="Ringkasan kehadiran bulan ini" className="ui-card bg-white p-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900"><PieChart size={16} className="text-[var(--ui-primary)]" /> Kehadiran Bulan Ini</h2>
          <button type="button" onClick={() => navigate('/student/riwayat')} className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-bold text-[var(--ui-primary)] hover:underline">Riwayat lengkap <ArrowRight size={13} /></button>
        </div>
        {attendanceLoading || attendanceError || attendanceSummary.total === 0 ? (
          <p className="mt-2 text-xs text-slate-500">{attendanceLoading ? 'Memuat rekap kehadiran…' : attendanceError ? 'Rekap belum dapat dimuat.' : 'Belum ada catatan kehadiran bulan ini.'}</p>
        ) : <>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {[
              ['Tepat', attendanceSummary.counts.hadir, 'text-emerald-700'],
              ['Telat', attendanceSummary.counts.terlambat, 'text-amber-700'],
              ['Izin', attendanceSummary.counts.izin, 'text-sky-700'],
              ['Alpa', attendanceSummary.counts.absen, 'text-rose-700'],
            ].map(([label, value, color]) => <div key={label} className="rounded-[var(--ui-radius-small)] bg-slate-50 p-2"><p className="text-[11px] text-slate-500">{label}</p><p className={'mt-0.5 text-base font-bold tabular-nums ' + color}>{value}</p></div>)}
          </div>
          <div className="mt-3 hidden grid-cols-3 gap-2 border-t border-slate-100 pt-3 sm:grid">
            {attendanceSummary.recent.map(({ date, status }) => <div key={date} className="flex min-w-0 items-center justify-between gap-2 rounded-[var(--ui-radius-small)] border border-slate-100 px-2.5 py-2 text-xs"><span className="truncate text-slate-600">{new Date(date + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span><span className="shrink-0 font-semibold capitalize text-slate-800">{status}</span></div>)}
          </div>
        </>}
      </section>}
    </div>
  );
};

export default StudentDashboard;
