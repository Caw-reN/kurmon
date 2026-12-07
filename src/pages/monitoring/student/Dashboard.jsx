import '../../../components/monitoring/ui/student-pages.css';
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../../store/monitoring/authStore';
import useFiturStore from '../../../store/monitoring/fiturStore.js';
import { ArrowRight, BookOpenCheck, Building2, CheckCircle2, Clock3 } from 'lucide-react';
import { getStudentDashboardAttendance } from './dashboardAttendance.mjs';

/**
 * student/Dashboard.jsx
 * Exact 100% match with User Reference Screenshot:
 * - Top Greeting Row: Date + "Halo, Adam!" + Notification Bell & Mobile Logout Button
 * - Section Title: "Kartu Pelajar"
 * - Compact Green Hero Card: White Avatar Box + Student Info + Inset Status Lokasi Box (PT. Astra Motor / Real Company Name)
 */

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

  // Pintasan Cepat Modules Grid
  const quickActionModules = [
    { label: 'Absensi', iconSrc: '/icons/084-fingerprint scan.svg', route: '/student/absensi', fiturKey: 'absensi', bg: 'bg-emerald-50 border-emerald-100/80' },
    { label: 'Lokasi PKL', iconSrc: '/icons/016-map pin.svg', route: '/student/lokasi', fiturKey: 'lokasi_pkl', bg: 'bg-sky-50 border-sky-100/80' },
    { label: 'Administrasi', iconSrc: '/icons/092-file.svg', route: '/student/administrasi', fiturKey: 'administrasi_pkl', bg: 'bg-emerald-50 border-emerald-100/80' },
    { label: 'Kartu Pelajar', iconSrc: '/icons/045-account.svg', route: '/student/kartu-pelajar', fiturKey: 'kartu_pelajar', bg: 'bg-indigo-50 border-indigo-100/80' },
    { label: 'Jurnal', iconSrc: '/icons/023-pencil.svg', route: '/student/logbook', fiturKey: 'jurnal', bg: 'bg-purple-50 border-purple-100/80' },
    { label: 'Riwayat', iconSrc: '/icons/035-graph bar.svg', route: '/student/riwayat', fiturKey: 'absensi', bg: 'bg-amber-50 border-amber-100/80' },
    { label: 'Profil', iconSrc: '/icons/045-account.svg', route: '/student/profil', fiturKey: 'profil_siswa', bg: 'bg-sky-50 border-sky-100/80' },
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
  const hasPklCoordinates = pklData?.lat !== null && pklData?.lat !== undefined && pklData?.lat !== ''
    && pklData?.lng !== null && pklData?.lng !== undefined && pklData?.lng !== ''
    && Number.isFinite(Number(pklData.lat)) && Number.isFinite(Number(pklData.lng));
  const formatPklDate = value => value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';
  const journalStats = useMemo(() => ({
    total: logbooks.length,
    approved: logbooks.filter(item => item.status === 'approved').length,
    pending: logbooks.filter(item => item.status === 'pending').length,
  }), [logbooks]);

  return (
    <div className="space-y-5 w-full pb-20 font-sans text-slate-800 pt-1">

      {/* ── 1. TOP GREETING & MOBILE CONTROLS ROW ── */}
      <div className="flex min-h-12 items-start justify-between gap-3 pt-1 pb-1 pr-24">
        <div className="space-y-1">
          <p className="text-xs font-bold text-slate-500">{dateFormatted}</p>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            Halo, {firstName}! 
            <span className="w-7 h-7 inline-flex items-center justify-center shrink-0">
              <img 
                src={`/maskot/05-Ekspresi/${attendanceEnabled ? attendancePresentation.mascot : 'kara-antusias.svg'}`}
                alt="" 
                className="w-6 h-6 object-contain select-none" 
                onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/kara-avatar.svg"; }}
              />
            </span>
          </h1>
        </div>

        {loading && <span className="text-[10px] font-bold text-slate-400">Memuat data…</span>}
      </div>

      {loadError && (
        <div className="rounded-[var(--ui-radius-control)] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
          {loadError}
        </div>
      )}

      {attendanceEnabled && (
        <section
          aria-label="Kehadiran hari ini"
          className="relative overflow-hidden rounded-[var(--ui-radius-card)] p-4 sm:p-5 text-white"
          style={{ backgroundColor: 'var(--ui-primary, #064e3b)' }}
        >
          <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15 pointer-events-none" />
          <div className="absolute right-16 -bottom-10 h-24 w-24 rounded-full bg-white/10 pointer-events-none" />
          <div className="relative z-10 flex items-center gap-3 sm:gap-5">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-white/80">Kehadiran Hari Ini</p>
              <h2 className="mt-1 text-lg sm:text-xl font-black leading-tight">{attendancePresentation.headline}</h2>
              <p className="mt-1 text-xs sm:text-sm text-white/90 leading-snug">{attendancePresentation.detail}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center rounded-[var(--ui-radius-small)] border px-2.5 py-1 text-[11px] font-bold ${attendancePresentation.tone === 'late' ? 'border-amber-200 bg-amber-100 text-amber-950' : 'border-white/25 bg-white/20 text-white'}`}>
                  {attendancePresentation.label}
                </span>
                {attendanceRecord?.timeIn && (
                  <span className="inline-flex items-center gap-1 rounded-[var(--ui-radius-small)] border border-white/20 bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                    <Clock3 size={12} /> Masuk {attendanceRecord.timeIn}
                  </span>
                )}
                {attendanceRecord?.timeOut && (
                  <span className="inline-flex items-center gap-1 rounded-[var(--ui-radius-small)] border border-white/20 bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                    <Clock3 size={12} /> Pulang {attendanceRecord.timeOut}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('/student/absensi')}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-white underline underline-offset-4 hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
              >
                Lihat absensi <ArrowRight size={13} />
              </button>
            </div>
            <img
              src={`/maskot/05-Ekspresi/${attendancePresentation.mascot}`}
              alt=""
              className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 object-contain select-none"
              onError={event => { event.currentTarget.src = '/maskot/07-Adaptasi/kara-avatar.svg'; }}
            />
          </div>
        </section>
      )}

      {/* ── 2. SECTION HEADING & COMPACT HERO CARD (DYNAMICALY MATCHED TO WEB APPEARANCE SETTINGS) ── */}
      <div className="space-y-3">
        {/* Section Heading: "Kartu Pelajar" */}
        <div className="flex items-center gap-2">
          <h2 className="font-black text-slate-900 text-base sm:text-lg">Kartu Pelajar</h2>
          <CheckCircle2 size={18} className="text-[var(--ui-primary)]" />
        </div>

        {/* Compact Dynamic Theme Hero Card */}
        <div 
          className="rounded-[var(--ui-radius-card)] p-5 text-white space-y-4 relative overflow-hidden transition-all shadow-[var(--ui-shadow-card)]"
          style={{ backgroundColor: 'var(--ui-primary, #064e3b)' }}
        >

          {/* Top Row: Avatar Box + Student Info */}
          <div className="flex items-center gap-3.5 relative z-10">
            {/* White Rounded Square Avatar Container */}
            <div 
              className="w-16 h-16 rounded-[var(--ui-radius-card)] bg-white flex items-center justify-center shrink-0 shadow-sm font-black text-xl overflow-hidden p-1"
              style={{ color: 'var(--ui-primary, #064e3b)' }}
            >
              {studentPhoto ? (
                <img src={studentPhoto} alt="Foto Siswa" className="w-full h-full object-cover rounded-[var(--ui-radius-small)]" />
              ) : (
                <img 
                  src="/maskot/07-Adaptasi/gana-bust.svg" 
                  alt="Gana Siswa" 
                  className="w-full h-full object-contain select-none" 
                  onError={(e) => { e.currentTarget.src = "/maskot/07-Adaptasi/gana-avatar.svg"; }}
                />
              )}
            </div>

            {/* Student Details Column */}
            <div className="min-w-0 flex-1 space-y-0.5">
              <h3 className="font-bold text-base sm:text-lg text-white tracking-wide truncate leading-tight">
                {rawName}
              </h3>
              <p className="text-xs text-white/90 font-medium truncate">
                NIS: <strong className="font-extrabold text-white">{studentNis}</strong>
              </p>
              <p className="text-xs text-white/90 font-medium truncate">
                Kelas: <strong className="font-extrabold text-white">{studentClass}</strong>
              </p>
            </div>
          </div>

          {/* Inset Status Lokasi Box (Bottom of Card) */}
          <div 
            onClick={() => navigate('/student/lokasi')}
            className="bg-white/20 backdrop-blur-md border border-white/25 rounded-[var(--ui-radius-card)] p-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/25 transition-all relative z-10"
          >
            <div className="flex items-center gap-3 min-w-0">
              {/* Round White Icon Container */}
              <div 
                className="w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs"
                style={{ color: 'var(--ui-primary, #064e3b)' }}
              >
                <Building2 size={18} />
              </div>

              {/* Status Lokasi Typography */}
              <div className="min-w-0">
                <span className="text-[9px] font-black text-white/80 uppercase tracking-widest block leading-none">
                  STATUS LOKASI
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-white truncate mt-0.5">
                  {pklLocationName}
                </p>
              </div>
            </div>

            {/* Right Pill Badge — conditional on PKL status */}
            <span className={`px-3 py-1 rounded-[var(--ui-radius-pill)] text-[10px] font-black uppercase tracking-wider shrink-0 border ${isPklActive ? 'bg-white/20 border-white/30 text-white' : 'bg-white/10 border-white/20 text-white/70'}`}>
              {isPklActive ? 'Aktif PKL' : 'Belum Aktif'}
            </span>
          </div>

        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: 'Penempatan', ready: Boolean(pklData?.location_id), value: pklData?.location_id ? 'Tersedia' : 'Belum tersedia' },
            { label: 'Pembimbing', ready: Boolean(pklData?.teacher_name || pklData?.teacher_code), value: pklData?.teacher_name || pklData?.teacher_code || 'Belum ditetapkan' },
            { label: 'Periode', ready: Boolean(pklData?.start_date && pklData?.end_date), value: pklData?.start_date && pklData?.end_date ? `${formatPklDate(pklData.start_date)} – ${formatPklDate(pklData.end_date)}` : 'Belum ditetapkan' },
            { label: 'Koordinat', ready: hasPklCoordinates, value: hasPklCoordinates ? 'Tersedia' : 'Belum tersedia' },
          ].map(item => (
            <div key={item.label} className="ui-card p-2.5 min-w-0">
              <p className="text-[9px] font-black uppercase tracking-wide text-slate-400">{item.label}</p>
              <p className={`text-[11px] font-bold truncate mt-0.5 ${item.ready ? 'text-emerald-700' : 'text-amber-700'}`} title={item.value}>{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── 3. PINTASAN CEPAT SECTION (Responsive Grid) ── */}
      <div className="space-y-3 pt-1">
        <h2 className="font-black text-slate-900 text-base sm:text-lg">Pintasan Cepat</h2>

        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.ceil(quickActionModules.length / 2))}, minmax(0, 1fr))` }}>
          {quickActionModules.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => navigate(item.route)}
              className="ui-card min-w-0 bg-white rounded-[var(--ui-radius-card)] px-2 py-3 border border-slate-200/80 hover:border-slate-300 hover:shadow-xs cursor-pointer transition-all flex flex-col items-center justify-center text-center gap-2 group"
            >
              <div className={`w-9 h-9 rounded-[var(--ui-radius-small)] flex items-center justify-center border p-2 transition-transform group-hover:scale-105 ${item.bg}`}>
                <img src={item.iconSrc} alt={item.label} className="w-full h-full object-contain" />
              </div>
              <span className="text-xs leading-4 font-semibold text-slate-800 group-hover:text-[var(--ui-primary)] transition-colors">
                {item.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── 4. LIVE LOGS & AKTIVITAS PEMANTAUAN SYSTEM ── */}
      <div className="student-page student-summary space-y-3 pt-1">
        <h2 className="font-black text-slate-900 text-base sm:text-lg">Ringkasan Saya</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button type="button" onClick={() => navigate('/student/logbook')} className="ui-card student-summary-card p-4 text-left cursor-pointer">
            <BookOpenCheck size={18} className="text-[var(--ui-primary)] mb-2" />
            <p className="text-xl font-black text-slate-900">{journalStats.total}</p>
            <p className="text-xs font-medium text-slate-600">Total jurnal</p>
          </button>
          <button type="button" onClick={() => navigate('/student/logbook')} className="ui-card student-summary-card p-4 text-left cursor-pointer">
            <CheckCircle2 size={18} className="text-emerald-600 mb-2" />
            <p className="text-xl font-black text-slate-900">{journalStats.approved}</p>
            <p className="text-xs font-medium text-slate-600">Jurnal disetujui</p>
          </button>
          <button type="button" onClick={() => navigate('/student/logbook')} className="ui-card student-summary-card p-4 text-left cursor-pointer">
            <Clock3 size={18} className="text-amber-600 mb-2" />
            <p className="text-xl font-black text-slate-900">{journalStats.pending}</p>
            <p className="text-xs font-medium text-slate-600">Menunggu validasi</p>
          </button>
          <button type="button" onClick={() => navigate('/student/lokasi')} className="ui-card student-summary-card p-4 text-left cursor-pointer">
            <Building2 size={18} className="text-sky-600 mb-2" />
            <p className="text-sm font-black text-slate-900 truncate">{isPklActive ? 'Aktif' : 'Belum aktif'}</p>
            <p className="text-xs font-medium text-slate-600">Penempatan PKL</p>
          </button>
        </div>
      </div>

    </div>
  );
};

export default StudentDashboard;
