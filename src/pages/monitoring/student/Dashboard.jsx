import { useState, useEffect, useMemo } from 'react';
import StudentPageHeader from '../../../components/monitoring/ui/StudentPageHeader.jsx';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../../store/monitoring/authStore';
import useFiturStore from '../../../store/monitoring/fiturStore.js';

const StudentDashboard = () => {
  const { user } = useAuthStore();
  const { isFiturAktif } = useFiturStore();
  const navigate = useNavigate();

  const [pklData, setPklData] = useState(null);
  const [studentProfile, setStudentProfile] = useState(null);
  const [logbooks, setLogbooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const todayDate = new Date();
  const hari = todayDate.toLocaleDateString('id-ID', { weekday: 'long' });
  const tanggal = todayDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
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


  const rawName = studentProfile?.name || studentProfile?.nama || user?.name || user?.nama || user?.username || 'Siswa';
  const firstName = rawName.split(' ')[0] || 'Siswa';
  const studentNis = studentProfile?.nis || user?.nis || user?.username || '-';
  const studentClass = studentProfile?.class_name || studentProfile?.kelas || user?.class_name || user?.kelas || '-';
  const studentPhoto = studentProfile?.photo || studentProfile?.foto || user?.photo || user?.foto || pklData?.photo_url || null;
  const pklLocationName = pklData?.company_name || pklData?.nama_perusahaan || 'Belum ada penempatan PKL';
  const isPklActive = ['aktif', 'active'].includes(String(pklData?.status || '').toLowerCase());
  const formatPklDate = value => value
    ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';
  const journalStats = useMemo(() => ({
    total: logbooks.length,
    approved: logbooks.filter(item => item.status === 'approved').length,
    pending: logbooks.filter(item => item.status === 'pending').length,
  }), [logbooks]);

  return (
    <div className="min-w-0 space-y-4">
      <StudentPageHeader title={`Halo, ${firstName}`}>
        <img src="/maskot/05-Ekspresi/kara-antusias.svg" alt="" className="h-6 w-6 shrink-0 object-contain" />
        <span>{dateFormatted}</span>
      </StudentPageHeader>
      {loading && <p className="text-sm text-slate-600" role="status">Memuat data siswa…</p>}
      {loadError && <p className="rounded-[var(--ui-radius-small)] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{loadError}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="ui-card min-w-0 p-4 sm:p-5" aria-labelledby="student-overview-identity">
          <h2 id="student-overview-identity" className="mb-4 text-base font-semibold text-slate-900">Identitas siswa</h2>
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[var(--ui-radius-small)] bg-emerald-50 p-1">
              <img src={studentPhoto || '/maskot/07-Adaptasi/gana-avatar.svg'} alt={studentPhoto ? 'Foto siswa' : ''} className="h-full w-full rounded-[var(--ui-radius-small)] object-contain" />
            </div>
            <div className="min-w-0">
              <p className="break-words text-lg font-semibold text-slate-900">{rawName}</p>
              <p className="text-sm text-slate-600">NIS {studentNis} · {studentClass}</p>
            </div>
          </div>
          {isFiturAktif('kartu_pelajar') && (
            <button type="button" onClick={() => navigate('/student/kartu-pelajar')} className="mt-4 rounded-[var(--ui-radius-small)] bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-950">
              Buka kartu pelajar
            </button>
          )}
        </section>

        <section className="ui-card min-w-0 p-4 sm:p-5" aria-labelledby="student-overview-pkl">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="student-overview-pkl" className="text-base font-semibold text-slate-900">Penempatan PKL</h2>
            {pklData && <span className="rounded-[var(--ui-radius-pill)] bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-950">{isPklActive ? 'Aktif' : String(pklData.status || 'Belum aktif')}</span>}
          </div>
          <p className="break-words text-sm font-semibold text-slate-900">{loading ? 'Memuat penempatan…' : loadError ? 'Penempatan belum dapat dimuat' : pklLocationName}</p>
          {pklData && (
            <dl className="mt-3 grid gap-3 border-t border-[var(--ui-border-soft)] pt-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-600">Pembimbing</dt><dd className="break-words font-semibold">{pklData.teacher_name || pklData.teacher_code || 'Belum ditetapkan'}</dd></div>
              <div><dt className="text-xs text-slate-600">Periode</dt><dd className="break-words font-semibold">{pklData.start_date && pklData.end_date ? `${formatPklDate(pklData.start_date)} – ${formatPklDate(pklData.end_date)}` : 'Belum ditetapkan'}</dd></div>
            </dl>
          )}
          {isFiturAktif('lokasi_pkl') && (
            <button type="button" onClick={() => navigate('/student/lokasi')} className="mt-3 rounded-[var(--ui-radius-small)] border border-[var(--ui-border-soft)] px-3 py-2 text-sm font-semibold text-slate-800">Lihat lokasi PKL</button>
          )}
        </section>
      </div>

      {isFiturAktif('jurnal') && !loading && !loadError && (
        <section className="ui-card p-4 sm:p-5" aria-labelledby="student-overview-journal">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="student-overview-journal" className="text-base font-semibold text-slate-900">Ringkasan jurnal PKL</h2>
            <button type="button" onClick={() => navigate('/student/logbook')} className="rounded-[var(--ui-radius-small)] bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-950">Buka jurnal</button>
          </div>
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              ['Total jurnal', journalStats.total, 'bg-slate-50 text-slate-900'],
              ['Disetujui', journalStats.approved, 'bg-emerald-50 text-emerald-950'],
              ['Menunggu validasi', journalStats.pending, 'bg-amber-50 text-amber-950'],
            ].map(([label, count, tone]) => (
              <div key={label} className={`rounded-[var(--ui-radius-small)] p-3 ${tone}`}>
                <dt className="text-xs font-medium">{label}</dt>
                <dd className="text-xl font-bold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
};

export default StudentDashboard;
