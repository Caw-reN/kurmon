import { useState, useEffect, useCallback, useMemo } from 'react';
import { CheckCircle2, Clock, MapPin, X, Navigation, XCircle } from '../../../components/ui/publicIconComponents.js';
import PageHeader from '../../../components/monitoring/ui/PageHeader.jsx';
import DataStateNotice from '../../../components/monitoring/ui/DataStateNotice.jsx';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Circle, Popup, useMap } from 'react-leaflet';
import useAuthStore from '../../../store/monitoring/authStore';

const getAuthToken = (user) => {
  if (user?.authToken) return user.authToken;
  try {
    const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
    return raw ? JSON.parse(raw)?.authToken || null : null;
  } catch {
    return null;
  }
};

function MapRecenter({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], 15);
    }
  }, [lat, lng, map]);
  return null;
}

/**
 * student/LokasiPKL.jsx
 * Complete Overhaul for Student PKL Location & Map View.
 * Matches Student Dashboard Header Banner, Theme Colors, Radius & Shadows.
 */

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Haversine formula calculation for distance in meters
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

const LokasiPKL = () => {
  const { user } = useAuthStore();

  const [lokasiAktif, setLokasiAktif] = useState(null);
  const [pklRecord, setPklRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [radiusMeters, setRadiusMeters] = useState(150);

  // Live GPS Distance State
  const [userLiveCoords, setUserLiveCoords] = useState(null);
  const [checkingDistance, setCheckingDistance] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  // Form Mandiri & Pilih Mitra State
  const [verifiedLocations, setVerifiedLocations] = useState([]);
  const [updateMode, setUpdateMode] = useState('select'); // 'select' | 'custom'
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [formNamaLokasi, setFormNamaLokasi] = useState('');
  const [formAlamat, setFormAlamat] = useState('');
  const [formLat, setFormLat] = useState('');
  const [formLng, setFormLng] = useState('');
  const [gettingGPS, setGettingGPS] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);


  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchLokasi = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const authToken = getAuthToken(user);
      const headers = authToken ? { 'Authorization': `Bearer ${authToken}` } : {};
      const [res, locRes] = await Promise.all([
        fetch('/api/monitoring/pkl-students', { headers }),
        fetch('/api/pkl/locations', { headers }).catch(() => null),
      ]);
      const data = await res.json().catch(() => ({}));
      if (locRes && locRes.ok) {
        const locJson = await locRes.json().catch(() => ({}));
        if (locJson?.ok && Array.isArray(locJson.data)) {
          setVerifiedLocations(locJson.data.filter(l => l.verified && String(l.status || '').toLowerCase() === 'aktif'));
        }
      }
      if (!res.ok || !data.ok || !Array.isArray(data.data)) throw new Error('Gagal memuat lokasi PKL');
      if (data.ok && Array.isArray(data.data)) {
        const nis = String(user?.nis || user?.username || '').trim();
        const me = nis ? data.data.find(s => String(s.nis || '').trim() === nis) : null;
        if (me) {
          setPklRecord(me);

          const rawLat = me.lat ?? me.location_lat;
          const rawLng = me.lng ?? me.location_lng;
          const hasCoords = rawLat !== null && rawLat !== undefined && rawLat !== '' && rawLng !== null && rawLng !== undefined && rawLng !== '';
          if (me.location_id || hasCoords || me.nama_perusahaan || me.company_name) {
            const latVal = hasCoords ? Number(rawLat) : NaN;
            const lngVal = hasCoords ? Number(rawLng) : NaN;
            const namaVal = me.company_name || me.nama_perusahaan || me.location_name || 'Belum Diplot Perusahaan';
            const rawAlamat = me.company_address || me.address || me.alamat_perusahaan || '';

            setLokasiAktif({
              namaLokasi: namaVal,
              lat: Number.isFinite(latVal) ? latVal : null,
              lng: Number.isFinite(lngVal) ? lngVal : null,
              pembimbing: me.teacher_name || me.pembimbing_nama || 'Pembimbing Sekolah',
              alamat: rawAlamat || 'Alamat perusahaan belum diisi',
              rawAlamat,
              isPlotted: Boolean(me.location_id || me.company_name || me.nama_perusahaan)
            });
          } else {
            setLokasiAktif({
              namaLokasi: 'Belum Diplot Perusahaan',
              lat: null,
              lng: null,
              pembimbing: me.teacher_name || 'Pembimbing Sekolah',
              alamat: 'Lokasi PKL belum ditentukan oleh pihak sekolah',
              rawAlamat: '',
              isPlotted: false
            });
          }
        } else {
          setLokasiAktif({
            namaLokasi: 'Belum Diplot Perusahaan',
            lat: null,
            lng: null,
            pembimbing: 'Pembimbing Sekolah',
            alamat: 'Lokasi PKL belum ditentukan oleh pihak sekolah',
            rawAlamat: '',
            isPlotted: false
          });
        }
      }
    } catch {
      setLoadError(true);
      setLokasiAktif({
        namaLokasi: 'Belum Diplot Perusahaan',
        lat: null,
        lng: null,
        pembimbing: 'Pembimbing Sekolah',
        alamat: 'Lokasi PKL belum ditentukan oleh pihak sekolah',
        rawAlamat: '',
        isPlotted: false
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const authToken = getAuthToken(user);
    if (!authToken) return;
    fetch('/api/settings/pkl', { headers: { Authorization: `Bearer ${authToken}` } })
      .then(async response => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || 'Pengaturan radius gagal dimuat.');
        const configuredRadius = Number(payload.data?.radiusMeters);
        if (Number.isFinite(configuredRadius) && configuredRadius >= 10) setRadiusMeters(configuredRadius);
      })
      .catch(() => showToast('Pengaturan radius belum dapat dimuat. Nilai aman 150 meter digunakan sementara.', 'error'));
  }, [user]);

  useEffect(() => {
    fetchLokasi();
  }, [fetchLokasi]);

  // Handle GPS Check
  const handleCheckLiveDistance = () => {
    if (!navigator.geolocation) {
      showToast('Perangkat tidak mendukung Geolocation GPS.', 'error');
      return;
    }
    setCheckingDistance(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLiveCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setCheckingDistance(false);
        showToast('Lokasi GPS berhasil diperbarui!');
      },
      () => {
        setCheckingDistance(false);
        showToast('Gagal mengambil posisi GPS. Pastikan izin lokasi aktif.', 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Get GPS for Form
  const handleGetFormGPS = () => {
    if (!navigator.geolocation) return;
    setGettingGPS(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormLat(pos.coords.latitude.toFixed(6));
        setFormLng(pos.coords.longitude.toFixed(6));
        setGettingGPS(false);
        showToast('Koordinat GPS berhasil diperoleh!');
      },
      () => {
        setGettingGPS(false);
        showToast('Gagal membaca koordinat GPS.', 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const verifiedOptions = useMemo(() => [
    { value: '', label: '-- Pilih Mitra DUDI Terverifikasi --' },
    ...verifiedLocations.map(l => {
      const kuota = Math.max(0, Number(l.kuota) || 0);
      const placed = Math.max(0, Number(l.placed_count) || 0);
      const isCurrent = String(pklRecord?.location_id || '') === String(l.id);
      const remaining = kuota > 0 ? Math.max(0, kuota - placed) : null;
      const quotaTag = kuota > 0
        ? (remaining === 0 && !isCurrent ? ' [PENUH]' : ` [Sisa ${remaining}/${kuota}]`)
        : '';
      return {
        value: String(l.id),
        disabled: remaining === 0 && !isCurrent,
        label: `${l.nama_perusahaan}${l.kota ? ` (${l.kota})` : ''}${l.jurusan ? ` - ${l.jurusan}` : ''}${quotaTag}`
      };
    })
  ], [verifiedLocations, pklRecord?.location_id]);

  const locationUpdateCount = Number(pklRecord?.location_update_count || 0);
  const canUpdateLocation = locationUpdateCount < 2;

  const handleSaveMandiri = async (e) => {
    e.preventDefault();
    if (!canUpdateLocation) {
      showToast('Batas maksimal perubahan lokasi (2x) telah tercapai. Hubungi Hubin untuk reset.', 'error');
      return;
    }

    let requestBody;
    if (updateMode === 'select') {
      if (!selectedLocationId) {
        showToast('Silakan pilih perusahaan mitra terlebih dahulu.', 'error');
        return;
      }
      requestBody = { location_id: Number(selectedLocationId) };
    } else {
      if (formNamaLokasi.trim().length < 2 || formAlamat.trim().length < 5) {
        showToast('Nama perusahaan minimal 2 karakter dan alamat minimal 5 karakter.', 'error');
        return;
      }
      const lat = Number(formLat);
      const lng = Number(formLng);
      if (!formLat.trim() || !formLng.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        showToast('Koordinat GPS tidak valid. Periksa latitude dan longitude.', 'error');
        return;
      }
      requestBody = {
        namaLokasi: formNamaLokasi.trim(),
        alamat: formAlamat.trim(),
        lat,
        lng
      };
    }

    setSubmitting(true);
    try {
      const token = getAuthToken(user);
      const res = await fetch('/api/pkl/student/location', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(requestBody)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        showToast(data.message || 'Lokasi PKL berhasil disimpan.');
        setShowUpdateModal(false);
        fetchLokasi();
      } else {
        showToast(data.error || 'Lokasi gagal disimpan.', 'error');
      }
    } catch {
      showToast('Tidak dapat terhubung ke server. Lokasi belum tersimpan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const hasValidLocationCoordinates = Number.isFinite(lokasiAktif?.lat) && Number.isFinite(lokasiAktif?.lng);
  const liveDistanceMeters = (hasValidLocationCoordinates && userLiveCoords)
    ? calculateDistanceMeters(userLiveCoords.lat, userLiveCoords.lng, lokasiAktif.lat, lokasiAktif.lng)
    : null;

  const isWithinRadius = liveDistanceMeters !== null ? liveDistanceMeters <= radiusMeters : null;
  const placementStatus = String(pklRecord?.status || '').toLowerCase();
  const isPlacementActive = ['aktif', 'active'].includes(placementStatus);
  const placementLabel = isPlacementActive
    ? 'Aktif dan terverifikasi'
    : placementStatus === 'menunggu_verifikasi'
      ? 'Menunggu verifikasi Hubin'
      : lokasiAktif?.isPlotted ? 'Belum aktif' : 'Belum ada penempatan';

  return (
    <div className="w-full min-w-0 space-y-3 sm:space-y-4 font-sans text-slate-800">
      
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-5 right-5 z-[110] px-4 py-3 rounded-[var(--ui-radius-card)] shadow-sm border text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-3 ${
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.type === 'error' ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ── 1. HEADER BANNER MATCHING DASHBOARD DESIGN ── */}
      <PageHeader showOnMobile title="Lokasi PKL" icon={MapPin} />
      <section className="ui-card space-y-2 bg-white p-3.5 sm:p-4" aria-label="Penempatan PKL">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-semibold text-slate-500">Tempat PKL saya</p>
            <h2 className="text-base font-semibold leading-snug break-words">{loading ? 'Memuat penempatan...' : loadError ? 'Penempatan belum dapat dimuat' : lokasiAktif?.isPlotted ? lokasiAktif.namaLokasi : 'Belum ada penempatan'}</h2>
            {!loading && !loadError && <p className="mt-1 text-xs text-slate-600">{placementLabel}</p>}
          </div>
          {!loading && !loadError && (
            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                disabled={!canUpdateLocation}
                className="rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-xs font-semibold text-[var(--ui-primary)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                onClick={() => {
                  const currentLocId = pklRecord?.location_id ? String(pklRecord.location_id) : '';
                  const isCurrentVerified = currentLocId && verifiedLocations.some(l => String(l.id) === currentLocId);
                  setUpdateMode(verifiedLocations.length > 0 ? 'select' : 'custom');
                  setSelectedLocationId(isCurrentVerified ? currentLocId : '');
                  setFormNamaLokasi(lokasiAktif?.isPlotted ? lokasiAktif.namaLokasi : '');
                  setFormAlamat(lokasiAktif?.rawAlamat || '');
                  setFormLat(Number.isFinite(lokasiAktif?.lat) ? String(lokasiAktif.lat) : '');
                  setFormLng(Number.isFinite(lokasiAktif?.lng) ? String(lokasiAktif.lng) : '');
                  setShowUpdateModal(true);
                }}
              >
                {canUpdateLocation ? (lokasiAktif?.isPlotted ? 'Ajukan perubahan' : 'Pilih / Ajukan lokasi') : 'Batas ubah tercapai (2/2)'}
              </button>
              <span className="text-[10.5px] font-medium text-slate-400">Kuota ubah mandiri: {locationUpdateCount}/2</span>
            </div>
          )}
        </div>
        {!loading && !loadError && lokasiAktif?.isPlotted && <>
          <p className="break-words text-sm text-slate-600">{lokasiAktif.alamat}</p>
          <p className="text-xs text-slate-600">Pembimbing: {lokasiAktif.pembimbing || 'Belum ditugaskan'} · Radius: {radiusMeters} m</p>
        </>}
      </section>

      {loading ? (
        <DataStateNotice state="loading" title="Memuat lokasi PKL" />
      ) : loadError ? (
        <DataStateNotice state="error" title="Lokasi PKL gagal dimuat" description="Coba muat ulang data lokasi." onRetry={fetchLokasi} />
      ) : hasValidLocationCoordinates ? (
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">

          {/* Left Column: GPS Distance Meter (5 cols) */}
          <div className="lg:col-span-5">
            
            {/* GPS Distance Tester Card */}
            <div className="ui-card space-y-3 p-3.5 sm:p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
                  Jarak ke lokasi PKL
                </h3>

                <button
                  type="button"
                  disabled={checkingDistance || !hasValidLocationCoordinates || !isPlacementActive}
                  onClick={handleCheckLiveDistance}
                  className="px-3.5 py-1.5 rounded-[var(--ui-radius-control,16px)] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
                >
                  <Navigation className={`h-[13px] w-[13px] ${checkingDistance ? 'animate-spin' : ''}`} />
                  <span>{checkingDistance ? 'Mengecek...' : 'Cek Posisi Saya'}</span>
                </button>
              </div>

              {liveDistanceMeters !== null ? (
                <div className={`p-4 rounded-[var(--ui-radius-control,16px)] border space-y-1.5 ${
                  isWithinRadius ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase">Jarak Dari Perusahaan:</span>
                    <span className="font-black text-base">{liveDistanceMeters} Meter</span>
                  </div>
                  <p className="text-xs font-semibold flex items-center gap-1.5">
                    {isWithinRadius ? (
                      <>
                        <CheckCircle2 className="h-[13px] w-[13px] shrink-0" />
                        <span>Anda berada dalam radius presensi GPS perusahaan PKL.</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-[13px] w-[13px] shrink-0" />
                        <span>Anda berada di luar radius presensi GPS perusahaan tempat PKL.</span>
                      </>
                    )}
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-[var(--ui-radius-control,16px)] bg-slate-50 border border-slate-100 text-center text-slate-500 text-xs font-semibold">
                  {!isPlacementActive
                    ? 'Pengukuran jarak tersedia setelah lokasi diverifikasi dan penempatan PKL aktif.'
                    : !hasValidLocationCoordinates
                      ? 'Koordinat perusahaan belum tersedia. Hubungi pembimbing atau Hubin.'
                      : 'Klik tombol "Cek Posisi Saya" untuk mengukur jarak GPS langsung dari lokasi Anda ke perusahaan.'}
                </div>
              )}
            </div>

            <p className="mt-2 px-1 text-xs text-slate-600">Aktifkan izin lokasi browser untuk cek jarak. Jika titik perusahaan keliru, ajukan perubahan lokasi.</p>

          </div>

          {/* Right Column: Interactive Leaflet Map (7 cols) */}
          <div className="lg:col-span-7 ui-card flex flex-col justify-between space-y-3 p-3.5 sm:p-4">
            <div className="flex items-center justify-between px-1 pt-1">
              <h2 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
                Peta lokasi
              </h2>
              <span className="text-xs text-slate-500">OpenStreetMap</span>
            </div>

            {/* Map Canvas */}
            <div className={hasValidLocationCoordinates ? 'relative z-0 h-[260px] w-full overflow-hidden rounded-[var(--ui-radius-control)] border border-slate-200 sm:h-[340px]' : 'relative z-0 w-full overflow-hidden rounded-[var(--ui-radius-control)] border border-slate-200'}>
              {hasValidLocationCoordinates ? (
                <MapContainer
                  center={[lokasiAktif.lat, lokasiAktif.lng]}
                  zoom={15}
                  scrollWheelZoom={false}
                  style={{ height: '100%', width: '100%' }}
                >
                  <MapRecenter lat={lokasiAktif.lat} lng={lokasiAktif.lng} />
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Marker position={[lokasiAktif.lat, lokasiAktif.lng]}>
                    <Popup>
                      <div className="text-xs font-sans">
                        <strong className="text-slate-900 font-bold block uppercase">{lokasiAktif.namaLokasi}</strong>
                        <span className="text-slate-600 font-normal">{lokasiAktif.alamat}</span>
                      </div>
                    </Popup>
                  </Marker>
                  <Circle
                    center={[lokasiAktif.lat, lokasiAktif.lng]}
                    radius={radiusMeters}
                    pathOptions={{ color: '#059669', fillColor: '#10b981', fillOpacity: 0.2 }}
                  />

                  {/* Live User Position Marker */}
                  {userLiveCoords && (
                    <Marker position={[userLiveCoords.lat, userLiveCoords.lng]}>
                      <Popup>
                        <div className="text-xs font-sans font-bold text-sky-700">
                          Posisi Anda Saat Ini
                        </div>
                      </Popup>
                    </Marker>
                  )}
                </MapContainer>
              ) : (
                <div className="flex items-center justify-center bg-slate-50 p-4 text-center">
                  <div>
                    <MapPin className="mx-auto mb-2 h-7 w-7 opacity-50" />
                    <p className="text-xs font-bold text-slate-600">Koordinat lokasi PKL belum tersedia</p>
                    <p className="text-xs text-slate-600 mt-1">Hubungi pembimbing atau ajukan pembaruan lokasi.</p>
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>
      ) : (
        <DataStateNotice state="empty" title={lokasiAktif?.isPlotted ? 'Koordinat lokasi belum tersedia' : 'Lokasi PKL belum ditetapkan'} description={lokasiAktif?.isPlotted ? 'Hubungi pembimbing atau Hubin untuk melengkapi titik lokasi.' : 'Ajukan lokasi bila sudah mendapat tempat PKL. Peta dan cek jarak muncul setelah koordinat tersedia.'} />
      )}

      {/* Modal Form Permohonan Pembaruan Lokasi Mandiri */}
      {showUpdateModal && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/60 backdrop-blur-xs sm:items-center sm:p-4" onClick={() => setShowUpdateModal(false)}>
          <div className="max-h-[90dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-t-[var(--ui-radius-card)] border border-slate-100 bg-white p-4 shadow-[var(--ui-shadow-modal)] sm:rounded-[var(--ui-radius-card)] sm:p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold leading-snug text-slate-900 flex items-center gap-2">
                Permohonan Perubahan Lokasi PKL
              </h3>
              <button type="button" onClick={() => setShowUpdateModal(false)} aria-label="Tutup permohonan perubahan lokasi" className="text-slate-600 hover:text-slate-600 border-none bg-transparent cursor-pointer">
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>

            <form onSubmit={handleSaveMandiri} className="space-y-4">
              {verifiedLocations.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 rounded-[var(--ui-radius-control)] bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setUpdateMode('select')}
                    className={`rounded-[var(--ui-radius-small)] py-1.5 text-xs font-bold cursor-pointer border-none transition-all ${
                      updateMode === 'select' ? 'bg-white text-slate-900 shadow-xs' : 'bg-transparent text-slate-500'
                    }`}
                  >
                    Mitra Terverifikasi
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpdateMode('custom')}
                    className={`rounded-[var(--ui-radius-small)] py-1.5 text-xs font-bold cursor-pointer border-none transition-all ${
                      updateMode === 'custom' ? 'bg-white text-slate-900 shadow-xs' : 'bg-transparent text-slate-500'
                    }`}
                  >
                    Ajukan Lokasi Baru
                  </button>
                </div>
              )}

              {updateMode === 'select' && verifiedLocations.length > 0 ? (
                <div className="space-y-2">
                  <label className="text-xs font-black text-slate-700 block">Pilih Perusahaan Mitra Sekolah</label>
                  <CustomSelect
                    value={selectedLocationId}
                    onChange={setSelectedLocationId}
                    options={verifiedOptions}
                    placeholder="-- Pilih Mitra DUDI Terverifikasi --"
                    searchable={true}
                  />
                  <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-[var(--ui-radius-small)] p-2.5">
                    Memilih mitra terverifikasi langsung mengaktifkan penempatan PKL Anda tanpa perlu menunggu verifikasi alamat ulang.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-700">Nama Tempat / Perusahaan PKL</label>
                    <input
                      type="text"
                      value={formNamaLokasi}
                      onChange={(e) => setFormNamaLokasi(e.target.value)}
                      placeholder="Contoh: PT. TELKOM INDONESIA - DIVISI DIGITAL"
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control,16px)] px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-700">Alamat Lengkap Perusahaan</label>
                    <textarea
                      value={formAlamat}
                      onChange={(e) => setFormAlamat(e.target.value)}
                      placeholder="Tuliskan alamat lengkap..."
                      rows={2}
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control,16px)] px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black text-slate-700">Koordinat GPS (Lat, Lng)</label>
                      <button
                        type="button"
                        onClick={handleGetFormGPS}
                        disabled={gettingGPS}
                        className="text-xs font-bold text-emerald-600 hover:underline cursor-pointer border-none bg-transparent flex items-center gap-1"
                      >
                        <span>{gettingGPS ? 'Membaca GPS...' : 'Ambil GPS Sekarang'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Latitude (Lat)"
                        value={formLat}
                        onChange={(e) => setFormLat(e.target.value)}
                        required
                        className="bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small,12px)] px-3 py-2 text-xs font-mono font-bold text-slate-800"
                      />
                      <input
                        type="text"
                        placeholder="Longitude (Lng)"
                        value={formLng}
                        onChange={(e) => setFormLng(e.target.value)}
                        required
                        className="bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small,12px)] px-3 py-2 text-xs font-mono font-bold text-slate-800"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(false)}
                  className="flex-1 py-2.5 rounded-[var(--ui-radius-control,16px)] border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-[var(--ui-radius-control,16px)] bg-[var(--ui-primary,#064e3b)] text-white text-xs font-black hover:opacity-90 disabled:opacity-50 cursor-pointer border-none shadow-sm"
                >
                  {submitting ? 'Menyimpan...' : 'Kirim Permohonan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default LokasiPKL;
