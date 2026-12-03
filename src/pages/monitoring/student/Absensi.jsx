import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import StudentPageHeader from '../../../components/monitoring/ui/StudentPageHeader.jsx';
import { isAcademicWeekend } from '../../../utils/academicCalendar.js';
import useAuthStore from '../../../store/monitoring/authStore';
import useAbsensiStore from '../../../store/monitoring/absensiStore';
import { useAppStore } from '../../../store/useAppStore.js';
import { 
  CheckCircle2, Clock, Calendar, AlertCircle, Fingerprint, MapPin, Camera, 
  Crosshair, ArrowRight, Check, X, RefreshCw,
  History, Target, ShieldAlert, HelpCircle, Loader2 
} from 'lucide-react';
import { compressImage } from '../../../utils/imageUtils.js';
import { CustomSelect } from '../../../components/CustomSelect.jsx';

/**
 * student/Absensi.jsx
 * Halaman Presensi & Kehadiran Siswa dengan UI/UX Modern & Intuitive Calendar.
 * Matches Theme Settings, Primary Color Tokens, and Clean Card Layout.
 */

// Calculate distance in meters between two GPS coordinates (Haversine formula)
const calculateDistanceMeters = (lat1, lon1, lat2, lon2) => {
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return null;
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
};

const StudentAbsensi = () => {
  const { user } = useAuthStore();
  const appSettings = useAppStore((state) => state.appSettings) || {};
  const primaryColor = appSettings.primaryColor || appSettings.themeColor || 'var(--ui-primary, #064e3b)';
  const themeColorCSS = primaryColor.startsWith('var') ? 'var(--ui-primary, #064e3b)' : primaryColor;

  // Settings from Hubin Absensi Store
  const { metode, gpsConfig, hydrateFromServer } = useAbsensiStore();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [daysInMonth, setDaysInMonth] = useState(31);
  const [attendanceView, setAttendanceView] = useState(() => {
    try {
      const saved = localStorage.getItem('student_attendance_view');
      if (saved === 'calendar' || saved === 'list') return saved;
    } catch {
      // The view still works when storage is unavailable.
    }
    return 'calendar';
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(null);
  const [filter, setFilter] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
  });

  // Live Sharelok GPS States
  const [userCoords, setUserCoords] = useState(null);
  const [locatingGPS, setLocatingGPS] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [companyCoords, setCompanyCoords] = useState(null);
  const [pklData, setPklData] = useState(null);
  const [selfiePhoto, setSelfiePhoto] = useState(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [todayStatus, setTodayStatus] = useState(null);
  const attendanceRequest = useRef(0);
  const [showFormModal, setShowFormModal] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [loadError, setLoadError] = useState('');

  const todayDate = new Date();
  const dateFormatted = todayDate.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric',
  });

  const months = [
    { value: 1, label: "Januari" },
    { value: 2, label: "Februari" },
    { value: 3, label: "Maret" },
    { value: 4, label: "April" },
    { value: 5, label: "Mei" },
    { value: 6, label: "Juni" },
    { value: 7, label: "Juli" },
    { value: 8, label: "Agustus" },
    { value: 9, label: "September" },
    { value: 10, label: "Oktober" },
    { value: 11, label: "November" },
    { value: 12, label: "Desember" }
  ];

  const years = Array.from({ length: 5 }, (_, i) => ({
    value: new Date().getFullYear() - 2 + i,
    label: (new Date().getFullYear() - 2 + i).toString()
  }));

  const [toastType, setToastType] = useState('success'); // 'success' | 'error'

  const showToast = (msg, type = 'success') => {
    setToastMsg(msg);
    setToastType(type);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const allowedRadius = Number(gpsConfig?.radiusMeters) || 150;

  useEffect(() => {
    const token = user?.authToken || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
    fetch('/api/settings/pkl', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(response => response.json())
      .then(result => {
        if (result.ok && result.data) {
          hydrateFromServer({
            metode: result.data.metode,
            gpsConfig: { radiusMeters: result.data.radiusMeters },
          });
        }
      })
      .catch(() => {});
  }, [hydrateFromServer, user]);

  // Fetch PKL company location coordinates for this student
  useEffect(() => {
    if (!user) return;
    const token = user?.authToken || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
    fetch('/api/monitoring/pkl-students', {
      headers: token ? { 'Authorization': `Bearer ${token}` } : {}
    })
      .then(r => r.json())
      .then(res => {
        if (res.ok && Array.isArray(res.data)) {
          const myRecord = res.data.find(s => s.nis === user?.username || s.nis === user?.nis);
          if (myRecord) {
            setPklData(myRecord);
            if (myRecord.lat && myRecord.lng) {
              setCompanyCoords({ lat: parseFloat(myRecord.lat), lng: parseFloat(myRecord.lng) });
            }
          }
        }
      })
      .catch(() => {});
  }, [user]);

  // Request browser Geolocation
  const getLiveLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation tidak didukung oleh browser Anda.');
      return;
    }
    setLocatingGPS(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
        setLocatingGPS(false);
      },
      (err) => {
        setLocatingGPS(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Izin GPS ditolak. Silakan aktifkan izin lokasi di browser.');
        } else {
          setGpsError('Gagal mendapatkan posisi GPS terbaru.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  const distanceMeters = (userCoords && companyCoords) 
    ? calculateDistanceMeters(userCoords.lat, userCoords.lng, companyCoords.lat, companyCoords.lng) 
    : null;

  const withinRadius = distanceMeters !== null ? distanceMeters <= allowedRadius : false;

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedDataUrl = await compressImage(file, { maxWidth: 600, maxHeight: 600, quality: 0.8 });
      setSelfiePhoto(compressedDataUrl);
    } catch (err) {
      console.error("Gagal kompresi:", err);
    }
  };




  const fetchAbsensiData = useCallback(() => {
    const request = ++attendanceRequest.current;
    setLoading(true);
    setLoadError('');
    const token = user?.authToken || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
    const todayKey = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    const [year, month] = todayKey.split('-').map(Number);
    const fetchMonth = (period) => fetch(`/api/monitoring/absensi/siswa?${new URLSearchParams(period)}`, {
      headers: token ? { 'Authorization': `Bearer ${token}` } : {}
    })
      .then(async res => {
        const payload = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 403) {
          throw new Error(payload?.error || 'Sesi atau akses absensi tidak tersedia. Silakan masuk kembali.');
        }
        if (!res.ok || !payload?.ok || !payload.data?.records) {
          throw new Error(payload?.error || 'Data absensi belum dapat dimuat dari server.');
        }
        return payload;
      });
    const selected = fetchMonth(filter);
    const current = filter.month === month && filter.year === year ? selected : fetchMonth({ month, year });
    Promise.all([selected, current])
      .then(([resData, todayData]) => {
        if (request !== attendanceRequest.current) return;
        if (resData.data) {
          setData(resData.data);
          setDaysInMonth(resData.daysInMonth || 31);
          setTodayStatus(todayData.data?.records?.[todayKey] || null);
        }
      })
      .catch((error) => {
        if (request !== attendanceRequest.current) return;
        setData(null);
        setTodayStatus(null);
        setLoadError(error instanceof TypeError ? 'Koneksi ke server absensi terputus.' : error.message || 'Riwayat absensi belum dapat dimuat.');
      })
      .finally(() => {
        if (request === attendanceRequest.current) setLoading(false);
      });
  }, [filter, user]);

  // BUG-01 + BUG-05 FIX: handleDoAbsen sekarang menyimpan absensi ke database melalui API.
  // Catch block tidak lagi menampilkan "berhasil" saat terjadi error.
  const handleDoAbsen = async (type = 'masuk') => {
    // Validasi GPS radius jika dikonfigurasi
    if (metode?.gps && !companyCoords) {
      alert('Koordinat tempat PKL belum tersedia. Absensi berbasis radius belum dapat dilakukan. Hubungi pembimbing atau admin Hubin.');
      return;
    }
    if (metode?.gps && !userCoords) {
      alert('Posisi GPS belum diperoleh. Aktifkan izin lokasi lalu coba kembali.');
      return;
    }
    if (metode?.gps && distanceMeters !== null && !withinRadius) {
      alert(`Posisi Anda (${distanceMeters}m) melebihi batas radius absensi (${allowedRadius}m) dari tempat PKL.`);
      return;
    }

    // Validasi selfie jika diperlukan
    if (metode?.selfie && !selfiePhoto) {
      alert('Metode Selfie aktif. Silakan upload / ambil foto selfie terlebih dahulu.');
      return;
    }

    setCheckingIn(true);
    try {
      const token = user?.authToken || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;

      const payload = {
        type,
        nis: user?.username || user?.nis,
        lat: userCoords?.lat || null,
        lng: userCoords?.lng || null,
        selfiePhoto: metode?.selfie ? selfiePhoto : null,
        method: metode?.gps ? 'GPS' : (metode?.selfie ? 'Selfie' : 'Manual'),
      };

      const res = await fetch('/api/monitoring/absensi/checkin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();

      if (!resData.ok) {
        // BUG-05 FIX: Tampilkan pesan error yang akurat dari server
        throw new Error(resData.error || 'Gagal melakukan absensi. Coba lagi.');
      }

      // Sukses — perbarui status hari ini dan tampilkan toast sukses
      const serverTime = resData.time || new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      setTodayStatus(previous => ({
        ...previous,
        [type === 'masuk' ? 'timeIn' : 'timeOut']: serverTime,
        status: resData.status,
        method: payload.method,
      }));
      showToast(`Absen ${type === 'masuk' ? 'Masuk' : 'Pulang'} berhasil dicatat pukul ${serverTime} — Status: ${resData.status}`, 'success');
      setShowFormModal(false);
      setSelfiePhoto(null);
      // Refresh kalender absensi
      fetchAbsensiData();
    } catch (err) {
      // BUG-05 FIX: Catch block menampilkan error yang sebenarnya, bukan "berhasil"
      const errMsg = err.message || 'Terjadi kesalahan saat melakukan absensi.';
      showToast(errMsg, 'error');
      console.error('[handleDoAbsen] Error:', err);
    } finally {
      setCheckingIn(false);
    }
  };

  useEffect(() => {
    fetchAbsensiData();
  }, [fetchAbsensiData]);

  const records = data?.records || {};
  const period = `${filter.year}-${String(filter.month).padStart(2, '0')}`;
  const selectedDate = selectedCalendarDate?.startsWith(`${period}-`) ? selectedCalendarDate : null;
  const selectedRecord = selectedDate ? records[selectedDate] : null;
  const totalHadir = data?.summary?.hadir || 0;
  const totalTerlambat = data?.summary?.terlambat || 0;
  const totalIzinSakit = data?.summary?.izinSakit || 0;
  const totalAlpa = data?.summary?.alpa || 0;

  // Day offset for 1st day of the selected month (0 = Sun, 1 = Mon, ..., 6 = Sat)
  const firstDayIndex = useMemo(() => {
    return new Date(filter.year, filter.month - 1, 1).getDay();
  }, [filter.year, filter.month]);

  const studentName = user?.name || user?.nama || user?.username || 'Siswa';
  const studentNis = user?.username || user?.nis || '-';
  const studentClass = user?.class_name || user?.kelas || '-';
  const companyName = pklData?.nama_perusahaan || pklData?.company_name || 'Belum Diplot Perusahaan';
  const isPklActive = ['aktif', 'active'].includes(String(pklData?.status || '').toLowerCase());
  const attendanceMode = data?.attendanceMode;

  return (
    <div className="student-page w-full min-w-0 space-y-5 font-sans text-slate-800">
      
      {/* Toast Notification */}
      {toastMsg && (
        <div className={`p-4 rounded-[var(--ui-radius-card)] text-white font-bold text-xs flex items-center justify-between shadow-sm fixed top-5 right-5 z-[110] animate-in fade-in slide-in-from-top-3 max-w-xs sm:max-w-sm ${toastType === 'error' ? 'bg-rose-600' : 'bg-emerald-600'}`}>
          <div className="flex items-center gap-2">
            {toastType === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{toastMsg}</span>
          </div>
          <button type="button" onClick={() => setToastMsg(null)} className="text-white/80 hover:text-white border-none bg-transparent cursor-pointer ml-2 shrink-0">
            <X size={16} />
          </button>
        </div>
      )}

      {/* ── 1. HEADER & TOP BANNER (MATCHES THEME SETTINGS) ── */}
      <div className="space-y-3">
        <StudentPageHeader title="Absensi"><span>{dateFormatted}</span></StudentPageHeader>
        <section className="ui-card student-surface-primary min-w-0 space-y-3 p-4 sm:p-5" aria-label="Presensi hari ini">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-semibold leading-snug break-words text-slate-900">{studentName}</h3>
              <p className="text-xs text-slate-600">NIS {studentNis} · {studentClass}</p>
            </div>
          </div>
          <p className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Fingerprint size={15} className="shrink-0 text-[var(--ui-primary)]" />
            {attendanceMode === 'pkl' ? companyName : attendanceMode === 'school' ? 'Fingerprint sekolah' : 'Sumber presensi belum tersedia'}
          </p>
          <dl className="grid grid-cols-2 gap-2">
            {[['Masuk', todayStatus?.timeIn], ['Pulang', todayStatus?.timeOut]].map(([label, time]) => (
              <div key={label} className="min-w-0 rounded-[var(--ui-radius-small)] bg-slate-50 px-3 py-2">
                <dt className="text-xs text-slate-600">{label}</dt>
                <dd className="text-base font-semibold tabular-nums text-slate-900">{time || (loading ? 'Memuat…' : loadError ? 'Tidak tersedia' : todayStatus?.isLibur ? 'Libur' : 'Belum tercatat')}</dd>
              </div>
            ))}
          </dl>
          {attendanceMode === 'pkl' && (
            <p className="text-xs text-slate-600">
              Radius presensi {allowedRadius} m{userCoords && distanceMeters !== null ? ` · Jarak ${distanceMeters} m (${withinRadius ? 'dalam radius' : 'di luar radius'})` : ''}
            </p>
          )}
          {/* Primary Action Button */}
          {attendanceMode === 'pkl' ? <button
            type="button"
            disabled={!isPklActive || loading}
            onClick={() => {
              if (!userCoords) getLiveLocation();
              setShowFormModal(true);
            }}
            className="w-full bg-white hover:bg-slate-50 text-[var(--ui-primary,#064e3b)] rounded-[var(--ui-radius-control)] py-3.5 px-4 text-xs sm:text-sm font-black flex items-center justify-center gap-2.5 shadow-sm cursor-pointer border-none transition-all active:scale-[0.99] group relative z-10 disabled:opacity-60 disabled:cursor-not-allowed"
            style={{ color: themeColorCSS }}
          >
            <Fingerprint size={20} className="transition-transform group-hover:scale-110" />
            <span>{isPklActive ? 'Presensi Sekarang' : 'Penempatan PKL belum aktif'}</span>
            <ArrowRight size={16} className="ml-auto text-slate-600 group-hover:translate-x-1 transition-transform" />
          </button> : null}
        </section>
      </div>

      {/* ── 2. SUMMARY STAT CARDS ── */}
      {loadError && (
        <div className="ui-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-rose-800">
          <p className="flex items-start gap-2" role="alert">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            {loadError}
          </p>
          <button type="button" onClick={fetchAbsensiData}
            className="rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 font-semibold text-slate-800 hover:bg-slate-50">
            Coba lagi
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="student-stat student-stat-present ui-card p-4 sm:p-5 flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-600 uppercase tracking-wider">Tepat Waktu</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <h4 className="text-xl font-bold tabular-nums text-emerald-700 leading-none">{totalHadir} <span className="text-xs font-bold text-slate-600">Hari</span></h4>
        </div>

        <div className="student-stat student-stat-late ui-card p-4 sm:p-5 flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-600 uppercase tracking-wider">Terlambat</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
              <Clock size={16} />
            </div>
          </div>
          <h4 className="text-xl font-bold tabular-nums text-amber-700 leading-none">{totalTerlambat} <span className="text-xs font-bold text-slate-600">Kali</span></h4>
        </div>

        <div className="student-stat student-stat-permission ui-card p-4 sm:p-5 flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-600 uppercase tracking-wider">Izin / Sakit</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
              <Calendar size={16} />
            </div>
          </div>
          <h4 className="text-xl font-bold tabular-nums text-sky-700 leading-none">{totalIzinSakit} <span className="text-xs font-bold text-slate-600">Hari</span></h4>
        </div>

        <div className="student-stat student-stat-absent ui-card p-4 sm:p-5 flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-600 uppercase tracking-wider">Alpa</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <AlertCircle size={16} />
            </div>
          </div>
          <h4 className="text-xl font-bold tabular-nums text-rose-700 leading-none">{totalAlpa} <span className="text-xs font-bold text-slate-600">Hari</span></h4>
        </div>
      </div>

      {/* ── 3. CALENDAR & HISTORY GRID CONTAINER ── */}
      <div className="ui-card p-4 sm:p-5 space-y-4">
        {/* Header & Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-semibold leading-snug text-slate-900">
              Absensi {months.find(m => m.value === filter.month)?.label || ''} {filter.year}
            </h3>
            <p className="text-xs text-slate-600 font-medium">Rekapitulasi riwayat presensi harian siswa</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CustomSelect
              options={months}
              value={filter.month}
              onChange={(val) => setFilter(f => ({ ...f, month: Number(val) }))}
              placeholder="Bulan"
              className="w-32"
            />
            <CustomSelect
              options={years}
              value={filter.year}
              onChange={(val) => setFilter(f => ({ ...f, year: Number(val) }))}
              placeholder="Tahun"
              className="w-28"
            />
          </div>
        </div>
        <div role="group" aria-label="Tampilan absensi" className="inline-flex gap-1 rounded-[var(--ui-radius-control)] bg-slate-100 p-1">
          {[['calendar', 'Kalender'], ['list', 'Daftar']].map(([view, label]) => (
            <button key={view} type="button" aria-pressed={attendanceView === view}
              className={`rounded-[var(--ui-radius-small)] px-3 py-2 text-sm font-semibold ${attendanceView === view ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              onClick={() => {
                setAttendanceView(view);
                try { localStorage.setItem('student_attendance_view', view); } catch { /* Storage is optional. */ }
              }}>
              {label}
            </button>
          ))}
        </div>

        {/* Legend Badges */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap text-xs font-bold text-slate-600 pb-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-700 border border-emerald-100">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Tepat Waktu
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-amber-50 text-amber-700 border border-amber-100">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Terlambat
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-sky-50 text-sky-700 border border-sky-100">
            <span className="w-2 h-2 rounded-full bg-sky-500" /> Izin / Sakit
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-rose-50 text-rose-700 border border-rose-100">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Alpa
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-700 border border-indigo-100">
            <span className="w-2 h-2 rounded-full bg-indigo-500" /> Ujian / Khusus
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-rose-50 text-rose-900 border border-rose-200">
            <span className="w-2 h-2 rounded-full bg-rose-700" /> Libur (tanggal merah)
          </span>
        </div>

        {/* Weekday Columns Header */}
        <div className={`${attendanceView === 'calendar' ? 'grid' : 'hidden'} grid-cols-7 gap-1 border-b border-slate-100 pb-2.5 text-center`}>
          {['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((dayName, idx) => (
            <div 
              key={dayName} 
              className={`text-xs font-semibold py-1 ${
                idx === 0 || idx === 6 ? 'text-rose-500 font-extrabold' : 'text-slate-600'
              }`}
            >
              <span className="hidden sm:inline">{dayName}</span>
              <span className="sm:hidden">{dayName.slice(0, 3)}</span>
            </div>
          ))}
        </div>

        {/* 7-Column Real Calendar Grid with Weekday Offsets */}
        <div className={attendanceView === 'list' ? 'block' : 'hidden'}>
          <h4 className="mb-2 text-sm font-semibold text-slate-900">Rincian per tanggal</h4>
          {!loading && !loadError && !Object.keys(records).length && (
            <p className="text-sm text-slate-600">Belum ada catatan absensi pada bulan ini.</p>
          )}
          <ul className="divide-y divide-slate-200">
            {Object.entries(records).sort(([a], [b]) => b.localeCompare(a)).map(([date, record]) => {
              const statusStyle = record.isLibur ? 'bg-rose-50 text-rose-900'
                : record.isLate ? 'bg-amber-100 text-amber-900'
                : record.isHadir ? 'bg-emerald-100 text-emerald-950'
                : record.isIzin ? 'bg-sky-100 text-sky-900'
                : record.isAlpa ? 'bg-rose-100 text-rose-900'
                : 'bg-slate-100 text-slate-800';
              return (
                <li key={date} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <time dateTime={date} className="text-sm font-semibold text-slate-900">
                      {new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { dateStyle: 'full', timeZone: 'UTC' })}
                    </time>
                    <span className={`max-w-full break-words rounded-[var(--ui-radius-small)] px-2 py-1 text-xs font-semibold ${statusStyle}`}>{record.status}</span>
                  </div>
                  {!record.isLibur && (record.timeIn || record.timeOut) && (
                    <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
                      <div><dt className="text-slate-600">Masuk</dt><dd className="font-semibold">{record.timeIn || 'Belum tercatat'}</dd></div>
                      <div><dt className="text-slate-600">Pulang</dt><dd className="font-semibold">{record.timeOut || 'Belum tercatat'}</dd></div>
                    </dl>
                  )}
                  {(record.source || record.keterangan) && (
                    <p className="break-words text-xs text-slate-600">{record.source || record.keterangan}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <div className={`${attendanceView === 'calendar' ? 'grid' : 'hidden'} grid-cols-7 gap-1 lg:gap-2.5`}>
          {/* Empty Slots before the 1st of the month */}
          {Array.from({ length: firstDayIndex }).map((_, idx) => (
            <div 
              key={`empty-${idx}`} 
              className="min-h-10 rounded-[var(--ui-radius-small)] bg-slate-50 lg:min-h-[88px]"
            />
          ))}

          {/* Days of Month */}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const dateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const record = records[dateStr];
            const isClosed = record ? Boolean(record.isLibur) : isAcademicWeekend(dateStr);
            const isToday = todayDate.getDate() === day && todayDate.getMonth() + 1 === filter.month && todayDate.getFullYear() === filter.year;

            let tileStyle = "bg-white border-slate-200/80 hover:border-slate-300";
            if (isClosed) {
              tileStyle = "bg-rose-50 border-rose-200";
            } else if (record?.isHadir) {
              tileStyle = "bg-emerald-50/60 border-emerald-200/80";
            } else if (record?.isLate) {
              tileStyle = "bg-amber-50/60 border-amber-200/80";
            } else if (record?.isIzin) {
              tileStyle = "bg-sky-50/60 border-sky-200/80";
            } else if (record?.isAlpa) {
              tileStyle = "bg-rose-50/60 border-rose-200/80";
            } else if (record?.isExempt) {
              tileStyle = "bg-indigo-50/70 border-indigo-200/90 shadow-2xs";
            }

            return (
              <button
                key={day} type="button" aria-pressed={selectedDate === dateStr}
                aria-label={`${day} ${months.find(m => m.value === filter.month)?.label}, ${record?.status || (isClosed ? 'libur akhir pekan' : 'hari masuk, belum tercatat')}`}
                onClick={() => setSelectedCalendarDate(dateStr)}
                className={`flex min-h-10 min-w-0 flex-col justify-between rounded-[var(--ui-radius-small)] border p-1 text-left lg:min-h-[88px] lg:p-2 ${tileStyle} ${isToday ? 'ring-1 ring-inset ring-[var(--ui-primary)]' : ''} ${selectedDate === dateStr ? 'outline-2 outline-[var(--ui-primary)]' : ''}`}
              >
                <div className="flex w-full items-center justify-center lg:justify-between">
                  <span className={`text-xs font-bold sm:text-sm ${isClosed ? 'text-rose-800' : 'text-slate-900'}`}>
                    {day}
                  </span>
                  {isToday && (
                    <span className="hidden text-[10px] font-semibold text-emerald-800 lg:inline">
                      Hari Ini
                    </span>
                  )}
                  {!isToday && record?.isHadir && <CheckCircle2 size={14} className="hidden shrink-0 text-emerald-600 lg:block" />}
                  {!isToday && record?.isLate && <Clock size={14} className="hidden shrink-0 text-amber-600 lg:block" />}
                </div>

                <div className="mt-1 hidden max-w-full lg:block">
                  {record?.isHadir && (
                    <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-emerald-200/60 truncate max-w-full">
                      Hadir
                    </span>
                  )}
                  {record?.isLate && (
                    <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-amber-700 bg-amber-100/80 px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-amber-200/60 truncate max-w-full">
                      Terlambat
                    </span>
                  )}
                  {record?.isIzin && (
                    <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-sky-700 bg-sky-100/80 px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-sky-200/60 truncate max-w-full">
                      Izin/Sakit
                    </span>
                  )}
                  {record?.isAlpa && (
                    <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-rose-700 bg-rose-100/80 px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-rose-200/60 truncate max-w-full">
                      Alpa
                    </span>
                  )}
                  {record?.isExempt && (
                    <span className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-bold text-indigo-700 bg-indigo-100/90 px-1.5 sm:px-2 py-0.5 rounded-[var(--ui-radius-small)] border border-indigo-200/80 truncate max-w-full" title={record.keterangan || record.status}>
                      {record.status || 'Khusus'}
                    </span>
                  )}
                  {record?.isLibur && !record?.isExempt && (
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tight block truncate" title={record.keterangan || record.status}>
                      {record.status || 'Libur'}
                    </span>
                  )}
                  {record && !record.isLibur && (record.timeIn || record.timeOut) && (
                    <div className="mt-1 text-[8px] sm:text-[9px] font-semibold text-slate-500 leading-tight">
                      <span>Masuk {record.timeIn || '-'}</span>
                      <span className="block">Pulang {record.timeOut || '-'}</span>
                      {record.source && <span className="block text-slate-400 truncate" title={record.source}>{record.source}</span>}
                    </div>
                  )}
                  {!record && !isToday && (
                    <span className="text-[9px] font-medium text-slate-300 block truncate">
                      -
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
        {attendanceView === 'calendar' && selectedDate && (
          <section aria-live="polite" className="space-y-2 rounded-[var(--ui-radius-small)] border border-slate-200 p-3">
            <h4 className="text-sm font-semibold">
              {new Date(`${selectedDate}T00:00:00Z`).toLocaleDateString('id-ID', { dateStyle: 'full', timeZone: 'UTC' })}
            </h4>
            <p className="break-words text-sm text-slate-700">
              {loading ? 'Memuat catatan…' : loadError ? 'Catatan tidak tersedia' : selectedRecord?.status || (isAcademicWeekend(selectedDate) ? 'Libur akhir pekan' : 'Hari masuk · belum ada catatan')}
            </p>
            {selectedRecord && !selectedRecord.isLibur && (selectedRecord.timeIn || selectedRecord.timeOut) && (
              <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
                <div><dt className="text-slate-600">Masuk</dt><dd className="font-semibold">{selectedRecord.timeIn || 'Belum tercatat'}</dd></div>
                <div><dt className="text-slate-600">Pulang</dt><dd className="font-semibold">{selectedRecord.timeOut || 'Belum tercatat'}</dd></div>
              </dl>
            )}
            {(selectedRecord?.source || selectedRecord?.keterangan) && (
              <p className="break-words text-xs text-slate-600">{selectedRecord.source || selectedRecord.keterangan}</p>
            )}
          </section>
        )}
      </div>

      {/* ── SHARELOK ABSEN MODAL ── */}
      {showFormModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowFormModal(false)}>
          <div className="bg-white w-full max-w-lg rounded-[var(--ui-radius-card)] p-5 sm:p-6 space-y-5 shadow-sm border border-slate-100" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="text-[var(--ui-primary,#064e3b)]" size={20} />
                <h3 className="text-base font-semibold leading-snug text-slate-800">Konfirmasi Absen Sharelok</h3>
              </div>
              <button type="button" onClick={() => setShowFormModal(false)} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 border-none cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {/* GPS Location Status Box */}
            <div className="bg-slate-50 p-4 rounded-[var(--ui-radius-small)] border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600 flex items-center gap-1.5">
                  <Crosshair size={14} className="text-emerald-600" /> Posisi GPS Anda:
                </span>
                <button type="button" onClick={getLiveLocation} className="text-xs text-emerald-700 font-bold hover:underline bg-transparent border-none cursor-pointer flex items-center gap-1">
                  <RefreshCw size={12} className={locatingGPS ? 'animate-spin' : ''} /> {locatingGPS ? 'Mencari...' : 'Refresh GPS'}
                </button>
              </div>

              {userCoords ? (
                <div className="text-xs text-slate-700 font-mono bg-white p-2.5 rounded-[var(--ui-radius-small)] border border-slate-200 flex items-center justify-between">
                  <span>{userCoords.lat.toFixed(5)}, {userCoords.lng.toFixed(5)}</span>
                  {distanceMeters !== null && (
                    <span className={`font-bold px-2 py-0.5 rounded text-xs ${withinRadius ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                      {distanceMeters}m ({withinRadius ? 'Di Radius' : 'Di Luar Radius'})
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-amber-700 font-medium bg-amber-50 p-2.5 rounded-[var(--ui-radius-small)] border border-amber-200">
                  {gpsError || 'Sedang mengambil posisi GPS terbaru...'}
                </p>
              )}
            </div>

            {metode?.selfie && (
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1">
                  <Camera size={14} className="text-sky-600" /> Foto Selfie Mandatory
                </label>
                {selfiePhoto ? (
                  <div className="relative w-full h-36 rounded-[var(--ui-radius-small)] overflow-hidden border border-slate-200">
                    <img src={selfiePhoto} alt="Selfie" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => setSelfiePhoto(null)} className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-900/70 text-white border-none cursor-pointer">
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center h-28 rounded-[var(--ui-radius-small)] border-2 border-dashed border-slate-200 bg-slate-50/50 cursor-pointer hover:bg-slate-100/50 transition-colors">
                    <Camera size={24} className="text-slate-600 mb-1" />
                    <span className="text-xs font-bold text-slate-600">Ambil / Upload Foto Selfie</span>
                    <input type="file" accept="image/*" capture="user" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button 
                type="button" 
                onClick={() => handleDoAbsen('masuk')} 
                disabled={checkingIn} 
                className="py-3 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black shadow-xs border-none cursor-pointer hover:opacity-90 transition-opacity"
                style={{ backgroundColor: themeColorCSS }}
              >
                Absen Masuk
              </button>
              <button 
                type="button" 
                onClick={() => handleDoAbsen('pulang')} 
                disabled={checkingIn} 
                className="py-3 rounded-[var(--ui-radius-small)] bg-slate-800 text-white text-xs font-black shadow-xs border-none cursor-pointer hover:bg-slate-900 transition-colors"
              >
                Absen Pulang
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default StudentAbsensi;
