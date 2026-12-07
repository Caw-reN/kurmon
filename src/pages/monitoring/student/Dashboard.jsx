import '../../../components/monitoring/ui/student-pages.css';
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../../store/monitoring/authStore';
import useFiturStore from '../../../store/monitoring/fiturStore.js';
import { ArrowRight, BookOpenCheck, Building2, Clock3, CreditCard, FileText, Fingerprint, MapPin, PieChart, UserRound } from 'lucide-react';
import { getStudentDashboardAttendance } from './dashboardAttendance.mjs';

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
    fetch(`/api/monitoring/absensi/siswa?month=${month}&year=${year}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Absensi belum tersedia.');
      setAttendanceRecord(payload.data?.records?.[dateKey] || null);
    }).catch(error => {
      if (error.name !== 'AbortError') {
        setAttendanceRecord(null);
        setAttendanceError(true);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setAttendanceLoading(false);
    });
    return () => controller.abort();
  }, [user, attendanceEnabled]);

  const quickActionModules = [
    { label: 'Absensi', Icon: Fingerprint, route: '/student/absensi', fiturKey: 'absensi', tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Riwayat', Icon: PieChart, route: '/student/riwayat', fiturKey: 'absensi', tone: 'bg-amber-50 text-amber-700' },
    { label: 'Kartu Pelajar', Icon: CreditCard, route: '/student/kartu-pelajar', fiturKey: 'kartu_pelajar', tone: 'bg-indigo-50 text-indigo-700' },
    { label: 'Lokasi PKL', Icon: MapPin, route: '/student/lokasi', fiturKey: 'lokasi_pkl', tone: 'bg-sky-50 text-sky-700' },
    { label: 'Jurnal PKL', Icon: BookOpenCheck, route: '/student/logbook', fiturKey: 'jurnal', tone: 'bg-violet-50 text-violet-700' },
    { label: 'Administrasi', Icon: FileText, route: '/student/administrasi', fiturKey: 'administrasi_pkl', tone: 'bg-teal-50 text-teal-700' },
    { label: 'Profil', Icon: UserRound, route: '/student/profil', fiturKey: 'profil_siswa', tone: 'bg-slate-100 text-slate-700' },
  ].filter(item => !item.fiturKey || isFiturAktif(item.fiturKey));

  const rawName = studentProfile?.name || studentProfile?.nama || user?.name || user?.nama || user?.username || 'Siswa';
  const firstName = rawName.split(' ')[0] || 'Siswa';
  const studentNis = studentProfile?.nis || user?.nis || user?.username || '-';
  const studentClass = studentProfile?.class_name || studentProfile?.kelas || user?.class_name || user?.kelas || '-';
  const studentPhoto = studentProfile?.photo || studentProfile?.foto || user?.photo || user?.foto || pklData?.photo_url || null;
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

  return (
    <div className="w-full space-y-5 pb-20 pt-1 text-slate-800">
      {loadError && <div role="alert" className="rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{loadError}</div>}

      <section aria-label="Sapaan dan kehadiran siswa" className="relative overflow-hidden rounded-[var(--ui-radius-card)] p-5 text-white shadow-[var(--ui-shadow-card)] sm:p-6" style={{ backgroundColor: 'var(--ui-primary, #064e3b)' }}>
        <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3 sm:gap-6">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white/80">{dateFormatted}</p>
            <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">Halo, {firstName}!</h1>
            <p className="mt-3 text-sm font-semibold">{attendanceEnabled ? attendancePresentation.headline : 'Semangat belajar hari ini'}</p>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-white/85 sm:text-sm">{attendanceEnabled ? attendancePresentation.detail : 'Lihat informasi sekolah dan kegiatanmu dari halaman ini.'}</p>
            {attendanceEnabled && <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className={attendancePresentation.tone === 'late' ? 'rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-950' : 'rounded-full bg-white/20 px-2.5 py-1 font-semibold'}>{attendancePresentation.label}</span>
              {attendanceRecord?.timeIn && <span className="rounded-full bg-white/15 px-2.5 py-1">Masuk {attendanceRecord.timeIn}</span>}
              {attendanceRecord?.timeOut && <span className="rounded-full bg-white/15 px-2.5 py-1">Pulang {attendanceRecord.timeOut}</span>}
            </div>}
            {attendanceEnabled && <button type="button" onClick={() => navigate('/student/absensi')} className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--ui-radius-control)] bg-white px-3 py-2 text-xs font-bold text-[var(--ui-primary)] hover:bg-white/90">Lihat absensi <ArrowRight size={14} /></button>}
          </div>
          <img src={attendanceEnabled ? '/maskot/05-Ekspresi/' + attendancePresentation.mascot : '/maskot/05-Ekspresi/kara-antusias.svg'} alt="" className="h-24 w-24 shrink-0 object-contain sm:h-32 sm:w-32" onError={event => { event.currentTarget.src = '/maskot/07-Adaptasi/kara-avatar.svg'; }} />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Identitas siswa" className="ui-card min-w-0 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-base font-bold text-slate-900">Profil siswa</h2><UserRound size={18} className="text-slate-400" aria-hidden="true" /></div>
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[var(--ui-radius-control)] bg-slate-100"><img src={studentPhoto || '/maskot/07-Adaptasi/gana-bust.svg'} alt={studentPhoto ? 'Foto siswa' : ''} className={studentPhoto ? 'h-full w-full object-cover' : 'h-full w-full object-contain'} /></div>
            <div className="min-w-0"><p className="truncate font-bold text-slate-900" title={rawName}>{rawName}</p><p className="text-sm text-slate-600">Kelas {studentClass}</p><p className="text-xs text-slate-500">NIS {studentNis}</p></div>
          </div>
          {isFiturAktif('profil_siswa') && <button type="button" onClick={() => navigate('/student/profil')} className="mt-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[var(--ui-primary)] hover:underline">Lihat profil <ArrowRight size={14} /></button>}
        </section>

        {isFiturAktif('lokasi_pkl') && <section aria-label="Penempatan PKL" className="ui-card min-w-0 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-base font-bold text-slate-900">Penempatan PKL</h2><span className={isPklActive ? 'rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700' : 'rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600'}>{isPklActive ? 'Aktif' : 'Belum aktif'}</span></div>
          <div className="flex items-start gap-3"><span className="rounded-[var(--ui-radius-control)] bg-sky-50 p-2.5 text-sky-700"><Building2 size={20} /></span><div className="min-w-0 text-sm"><p className="font-bold text-slate-900">{loading ? 'Memuat penempatan…' : pklLocationName}</p>{pklData && <p className="mt-1 text-slate-600">Pembimbing: {pklData.teacher_name || pklData.teacher_code || 'Belum ditetapkan'}</p>}{pklData?.start_date && pklData?.end_date && <p className="mt-1 text-xs text-slate-500">{formatPklDate(pklData.start_date)} – {formatPklDate(pklData.end_date)}</p>}</div></div>
          <button type="button" onClick={() => navigate('/student/lokasi')} className="mt-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[var(--ui-primary)] hover:underline">Lihat penempatan <ArrowRight size={14} /></button>
        </section>}
      </div>

      {quickActionModules.length > 0 && <section aria-label="Pintasan siswa" className="ui-card p-4 sm:p-5">
        <div className="mb-4"><h2 className="text-base font-bold text-slate-900">Pintasan</h2><p className="text-xs text-slate-500">Akses cepat kebutuhan sekolahmu.</p></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {quickActionModules.map(({ label, Icon, route, tone }) => <button key={route} type="button" onClick={() => navigate(route)} className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-[var(--ui-radius-control)] border border-slate-200 bg-white p-3 text-left transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)]"><span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ' + tone}><Icon size={18} aria-hidden="true" /></span><span className="min-w-0 text-xs font-semibold leading-tight text-slate-800 sm:text-sm">{label}</span></button>)}
        </div>
      </section>}

      {isFiturAktif('jurnal') && <section aria-label="Ringkasan jurnal PKL" className="ui-card p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-base font-bold text-slate-900">Jurnal PKL</h2><p className="text-xs text-slate-500">Ringkasan catatan kegiatanmu.</p></div><button type="button" onClick={() => navigate('/student/logbook')} className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-bold text-[var(--ui-primary)] hover:underline">Lihat semua <ArrowRight size={14} /></button></div>
        <div className="grid grid-cols-3 gap-2">
          {[{ label: 'Total', value: journalStats.total, Icon: BookOpenCheck, tone: 'text-slate-700' }, { label: 'Disetujui', value: journalStats.approved, Icon: BookOpenCheck, tone: 'text-emerald-700' }, { label: 'Menunggu', value: journalStats.pending, Icon: Clock3, tone: 'text-amber-700' }].map(({ label, value, Icon, tone }) => <div key={label} className="rounded-[var(--ui-radius-control)] bg-slate-50 p-3"><Icon size={17} className={tone} aria-hidden="true" /><p className="mt-2 text-lg font-bold text-slate-900">{value}</p><p className="text-xs text-slate-600">{label}</p></div>)}
        </div>
      </section>}
    </div>
  );
};

export default StudentDashboard;
