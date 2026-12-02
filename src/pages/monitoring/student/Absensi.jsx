import { useState, useEffect, useCallback, useMemo } from 'react';
import useAuthStore from '../../../store/monitoring/authStore';
import useAbsensiStore from '../../../store/monitoring/absensiStore';
import { useAppStore } from '../../../store/useAppStore.js';
import { 
  CheckCircle2, Clock, Calendar, AlertCircle, Fingerprint, MapPin, Camera, 
  Navigation, Crosshair, ArrowRight, Check, X, Building2, User, RefreshCw, 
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
  const [showFormModal, setShowFormModal] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [loadError, setLoadError] = useState('');

  const todayDate = new Date();
  const hari = todayDate.toLocaleDateString('id-ID', { weekday: 'long' });
  const tanggal = todayDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const dateFormatted = `${hari}, ${tanggal}`;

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
    setLoading(true);
    setLoadError('');
    const token = user?.authToken || JSON.parse(sessionStorage.getItem('school_schedule_session_v1') || '{}')?.authToken;
    const url = `/api/monitoring/absensi/siswa?month=${filter.month}&year=${filter.year}&nis=${user?.username || user?.nis || ''}`;

    fetch(url, {
      headers: token ? { 'Authorization': `Bearer ${token}` } : {}
    })
      .then(async res => {
        const payload = await res.json();
        if (!res.ok || !payload.ok) throw new Error(payload.error || 'Riwayat absensi gagal dimuat.');
        return payload;
      })
      .then(resData => {
        if (resData.data) {
          setData(resData.data);
          setDaysInMonth(resData.daysInMonth || 31);
          const todayKey = new Date().toLocaleDateString('en-CA');
          const current = resData.data.records?.[todayKey];
          setTodayStatus(current && !current.isLibur ? {
            status: current.status,
            time: current.timeIn || current.timeOut || null,
          } : null);
        }
      })
      .catch((error) => {
        setData(null);
        setTodayStatus(null);
        setLoadError(error.message || 'Riwayat absensi tidak dapat dimuat dari server.');
      })
      .finally(() => setLoading(false));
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
      setTodayStatus({
        mode: type,
        time: serverTime,
        status: resData.status,
        method: payload.method,
      });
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
  const attendanceMode = data?.attendanceMode || (isPklActive ? 'pkl' : 'school');

  return (
    <div className="space-y-6 w-full pb-20 font-sans text-slate-800">
      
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
        <div className="flex items-center justify-between">
          <h2 className="font-black text-slate-900 text-base sm:text-lg">Presensi &amp; Kehadiran Siswa</h2>
          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-3.5 py-1.5 rounded-[var(--ui-radius-pill)] text-xs font-bold flex items-center gap-1.5">
            <Calendar size={14} className="text-emerald-600" /> Hari Ini, {dateFormatted}
          </span>
        </div>

        {/* Dynamic Theme Banner Hero Card */}
        <div 
          className="rounded-[var(--ui-radius-card)] p-5 sm:p-6 text-white space-y-4 relative overflow-hidden transition-all shadow-[var(--ui-shadow-card)]"
          style={{ backgroundColor: themeColorCSS }}
        >
          {/* Top Row: Method Badge & Live Status Pill */}
          <div className="flex items-center justify-between gap-2 relative z-10 flex-wrap">
            <span className="bg-white/15 border border-white/20 backdrop-blur-md rounded-full px-3 py-1 text-xs font-bold text-white inline-flex items-center gap-1.5">
              <Fingerprint size={14} /> Presensi GPS &amp; Mesin Tap
            </span>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-white/70 font-semibold uppercase tracking-wider">STATUS PRESENSI:</span>
              <span className={`font-black text-xs px-3 py-1 rounded-[var(--ui-radius-pill)] uppercase tracking-wider ${
                todayStatus 
                  ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/40' 
                  : 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
              }`}>
                {todayStatus ? `TERCATAT (${todayStatus.time})` : 'BELUM PRESENSI'}
              </span>
            </div>
          </div>

          {/* Student Profile Info */}
          <div className="flex items-center gap-3.5 relative z-10 pt-1">
            <div 
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-[var(--ui-radius-card)] bg-white flex items-center justify-center shrink-0 shadow-sm font-black text-lg overflow-hidden p-1"
              style={{ color: themeColorCSS }}
            >
              <User size={30} className="text-slate-400" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="font-extrabold text-base sm:text-xl text-white tracking-wide truncate leading-tight uppercase">
                {studentName}
              </h3>
              <div className="flex items-center gap-2 text-xs text-white/90 flex-wrap">
                <span className="bg-white/15 border border-white/20 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] font-semibold">
                  NIS: <strong className="font-extrabold text-white">{studentNis}</strong>
                </span>
                <span className="bg-white/15 border border-white/20 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] font-semibold">
                  Kelas: <strong className="font-extrabold text-white">{studentClass}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Inset Company & GPS Status Box */}
          <div className="bg-white/10 rounded-[var(--ui-radius-control)] p-3.5 sm:p-4 border border-white/15 space-y-2.5 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-white/90">
              <div className="flex items-center gap-2 truncate">
                {attendanceMode === 'pkl' ? <Building2 size={16} className="text-white/80 shrink-0" /> : <Fingerprint size={16} className="text-white/80 shrink-0" />}
                <span className="truncate">
                  {attendanceMode === 'pkl' ? 'Perusahaan' : 'Sumber presensi'}:{' '}
                  <strong className="font-bold text-white">{attendanceMode === 'pkl' ? companyName : 'Mesin Fingerprint Sekolah'}</strong>
                </span>
              </div>
              {attendanceMode === 'pkl' && <div className="flex items-center gap-2 shrink-0">
                <Navigation size={14} className="text-white/80 shrink-0" />
                <span>Radius Max: <strong className="font-bold text-white">{allowedRadius}m</strong></span>
                {userCoords && distanceMeters !== null && (
                  <span className={`px-2 py-0.5 rounded-[var(--ui-radius-small)] font-bold text-[11px] ${withinRadius ? 'bg-emerald-500/30 text-emerald-200' : 'bg-rose-500/30 text-rose-200'}`}>
                    ({distanceMeters}m {withinRadius ? 'di radius' : 'di luar'})
                  </span>
                )}
              </div>}
            </div>
          </div>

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
            <ArrowRight size={16} className="ml-auto text-slate-400 group-hover:translate-x-1 transition-transform" />
          </button> : (
            <div className="w-full bg-white/10 border border-white/20 rounded-[var(--ui-radius-control)] py-3 px-4 text-xs font-bold text-white text-center relative z-10">
              Presensi masuk dan pulang dibaca otomatis dari mesin fingerprint sekolah.
            </div>
          )}
        </div>
      </div>

      {/* ── 2. SUMMARY STAT CARDS ── */}
      {loadError && (
        <div className="ui-card p-4 border-rose-200 bg-rose-50 text-rose-800 flex items-start gap-2 text-xs font-semibold" role="alert">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{loadError} Data lokal tidak digunakan agar rekap tetap konsisten dengan server.</span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-[var(--ui-radius-card)] border border-slate-100 shadow-xs flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Tepat Waktu</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <h4 className="text-xl font-black text-emerald-700 leading-none">{totalHadir} <span className="text-xs font-bold text-slate-400">Hari</span></h4>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-[var(--ui-radius-card)] border border-slate-100 shadow-xs flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Terlambat</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
              <Clock size={16} />
            </div>
          </div>
          <h4 className="text-xl font-black text-amber-700 leading-none">{totalTerlambat} <span className="text-xs font-bold text-slate-400">Kali</span></h4>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-[var(--ui-radius-card)] border border-slate-100 shadow-xs flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Izin / Sakit</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
              <Calendar size={16} />
            </div>
          </div>
          <h4 className="text-xl font-black text-sky-700 leading-none">{totalIzinSakit} <span className="text-xs font-bold text-slate-400">Hari</span></h4>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-[var(--ui-radius-card)] border border-slate-100 shadow-xs flex flex-col justify-between h-24">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Alpa</span>
            <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <AlertCircle size={16} />
            </div>
          </div>
          <h4 className="text-xl font-black text-rose-700 leading-none">{totalAlpa} <span className="text-xs font-bold text-slate-400">Hari</span></h4>
        </div>
      </div>

      {/* ── 3. CALENDAR & HISTORY GRID CONTAINER ── */}
      <div className="bg-white p-5 sm:p-6 rounded-[var(--ui-radius-card)] border border-slate-100 shadow-xs space-y-4">
        {/* Header & Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              Kalender Absensi Bulan {months.find(m => m.value === filter.month)?.label || ''} {filter.year}
            </h3>
            <p className="text-xs text-slate-400 font-medium">Rekapitulasi riwayat presensi harian siswa</p>
          </div>

          <div className="flex items-center gap-2">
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

        {/* Legend Badges */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap text-[11px] font-bold text-slate-600 pb-2">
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
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-slate-50 text-slate-500 border border-slate-100">
            <span className="w-2 h-2 rounded-full bg-slate-300" /> Libur
          </span>
        </div>

        {/* Weekday Columns Header */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center border-b border-slate-100 pb-2.5">
          {['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((dayName, idx) => (
            <div 
              key={dayName} 
              className={`text-[10px] sm:text-xs font-black uppercase tracking-wider py-1 ${
                idx === 0 || idx === 6 ? 'text-rose-500 font-extrabold' : 'text-slate-600'
              }`}
            >
              <span className="hidden sm:inline">{dayName}</span>
              <span className="sm:hidden">{dayName.slice(0, 3)}</span>
            </div>
          ))}
        </div>

        {/* 7-Column Real Calendar Grid with Weekday Offsets */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {/* Empty Slots before the 1st of the month */}
          {Array.from({ length: firstDayIndex }).map((_, idx) => (
            <div 
              key={`empty-${idx}`} 
              className="p-2 sm:p-3 rounded-[var(--ui-radius-small)] border border-dashed border-slate-100 bg-slate-50/40 min-h-[72px] sm:min-h-[88px] opacity-30" 
            />
          ))}

          {/* Days of Month */}
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const dateStr = `${filter.year}-${String(filter.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const record = records[dateStr];
            const isToday = todayDate.getDate() === day && todayDate.getMonth() + 1 === filter.month && todayDate.getFullYear() === filter.year;

            let tileStyle = "bg-white border-slate-200/80 hover:border-slate-300";
            if (isToday) {
              tileStyle = "bg-white border-2 border-emerald-500 ring-4 ring-emerald-500/10 shadow-xs";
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
            } else if (record?.isLibur) {
              tileStyle = "bg-slate-50/80 border-slate-100 opacity-60";
            }

            return (
              <div 
                key={day}
                className={`p-2 sm:p-3 rounded-[var(--ui-radius-small)] border transition-all flex flex-col justify-between min-h-[72px] sm:min-h-[88px] ${tileStyle}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-black text-xs sm:text-sm ${isToday ? 'text-emerald-700 font-extrabold' : 'text-slate-800'}`}>
                    {day}
                  </span>
                  {isToday && (
                    <span className="text-[8px] sm:text-[9px] font-black uppercase px-1.5 py-0.5 rounded-[var(--ui-radius-small)] bg-emerald-600 text-white tracking-tight">
                      Hari Ini
                    </span>
                  )}
                  {!isToday && record?.isHadir && <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />}
                  {!isToday && record?.isLate && <Clock size={14} className="text-amber-600 shrink-0" />}
                </div>

                <div className="mt-1">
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
              </div>
            );
          })}
        </div>
      </div>

      {/* ── SHARELOK ABSEN MODAL ── */}
      {showFormModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowFormModal(false)}>
          <div className="bg-white w-full max-w-lg rounded-[var(--ui-radius-card)] p-5 sm:p-6 space-y-5 shadow-sm border border-slate-100" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="text-[var(--ui-primary,#064e3b)]" size={20} />
                <h3 className="font-black text-slate-800 text-base">Konfirmasi Absen Sharelok</h3>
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
                    <span className={`font-bold px-2 py-0.5 rounded text-[11px] ${withinRadius ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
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
                    <Camera size={24} className="text-slate-400 mb-1" />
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
