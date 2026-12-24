import { Button, Modal, UISelect } from '../../../components/ui.jsx';
import { MapPin, CheckCircle2, Camera, Loader2, Clock, AlertCircle, Eye, ExternalLink } from '../../../components/ui/publicIconComponents.js';
import { useState, useEffect, useCallback } from 'react';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { compressImage } from '../../../utils/imageUtils.js';


// Calculate distance in meters using Haversine formula
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const p1 = lat1 * Math.PI / 180;
  const p2 = lat2 * Math.PI / 180;
  const dp = (lat2 - lat1) * Math.PI / 180;
  const dl = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function KunjunganPKL() {
  const [companies, setCompanies] = useState([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [location, setLocation] = useState(null);
  const [loadingLoc, setLoadingLoc] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [visitResult, setVisitResult] = useState(null);
  const [visitHistory, setVisitHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [allowedRadius, setAllowedRadius] = useState(150);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };
  const storeSessionId = useAuthStore(state => state.user?.sessionId);
  const user = useAuthStore(state => state.user);
  const sessionId = storeSessionId || (() => {
    try {
      const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
      return raw ? JSON.parse(raw)?.sessionId || null : null;
    } catch {
      return null;
    }
  })();

  const fetchVisitHistory = useCallback(() => {
    if (!sessionId) {
      setLoadingHistory(false);
      return;
    }
    setLoadingHistory(true);
    fetch('/api/pkl/kunjungan-guru', {
      headers: { 'X-Session-Id': `${sessionId}` }
    })
      .then(r => r.json())
      .then(res => {
        if (res.ok && Array.isArray(res.data)) {
          setVisitHistory(res.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, [sessionId]);

  useEffect(() => {
    fetchVisitHistory();
  }, [fetchVisitHistory]);

  useEffect(() => {
    if (!sessionId) {
      setLoadingCompanies(false);
      return;
    }
    setLoadingCompanies(true);
    Promise.all([
      fetch('/api/monitoring/pkl-students', {
        headers: { 'X-Session-Id': `${sessionId}` }
      }).then(r => r.json()).catch(() => ({ ok: false })),
      fetch('/api/settings/pkl', {
        headers: { 'X-Session-Id': `${sessionId}` }
      }).then(r => r.json()).catch(() => ({ ok: false }))
    ])
      .then(([res, settingsRes]) => {
        if (settingsRes?.ok && settingsRes.data) {
          const r = Number(settingsRes.data.visitRadiusMeters || settingsRes.data.radiusMeters);
          if (Number.isFinite(r) && r >= 10) setAllowedRadius(r);
        }
        if (res.ok && Array.isArray(res.data)) {
          const teacherIds = new Set(
            [user?.code, user?.id, user?.username]
              .filter(Boolean)
              .map(v => String(v).trim().toLowerCase())
          );
          const assigned = res.data.filter(item =>
            (teacherIds.size === 0 || teacherIds.has(String(item.teacher_code || '').trim().toLowerCase())) &&
            ['aktif', 'active'].includes(String(item.raw_status || item.status || '').toLowerCase())
          );
          const uniqueCompanies = Array.from(new Map(assigned
            .filter(item => item.location_id)
            .map(item => [String(item.location_id), {
              id: item.location_id,
              nama_perusahaan: item.company_name,
              alamat: item.company_address,
              jurusan: item.major,
              lat: item.lat,
              lng: item.lng,
            }])).values());
          setCompanies(uniqueCompanies);
          if (uniqueCompanies.length > 0) {
            setSelectedCompanyId(String(uniqueCompanies[0].id));
          }
        }
      })
      .catch(() => showToast("Gagal memuat daftar lokasi DUDI bimbingan.", "error"))
      .finally(() => setLoadingCompanies(false));
  }, [sessionId, user?.code, user?.username, user?.id]);

  const selectedCompany = companies.find(c => String(c.id) === String(selectedCompanyId));
  const hasCompanyCoords = selectedCompany?.lat !== null && selectedCompany?.lat !== undefined && selectedCompany?.lat !== '' &&
    selectedCompany?.lng !== null && selectedCompany?.lng !== undefined && selectedCompany?.lng !== '';
  const companyLat = hasCompanyCoords ? Number(selectedCompany.lat) : NaN;
  const companyLng = hasCompanyCoords ? Number(selectedCompany.lng) : NaN;

  const getGPSLocation = () => {
    setLoadingLoc(true);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy
          });
          setLoadingLoc(false);
        },
        () => {
          showToast("Gagal mendapatkan lokasi. Pastikan GPS aktif dan izinkan browser mengakses lokasi.", "error");
          setLoadingLoc(false);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } else {
      showToast("Browser tidak mendukung Geolocation", "error");
      setLoadingLoc(false);
    }
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      compressImage(file, { maxWidth: 600, maxHeight: 600, quality: 0.8 })
        .then(compressedBase64 => setPhoto(compressedBase64))
        .catch(() => showToast("Gagal memproses foto kunjungan. Coba ulangi.", "error"));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCompany || !Number.isFinite(companyLat) || !Number.isFinite(companyLng)) {
      showToast("Lokasi penugasan PKL belum memiliki koordinat yang valid. Hubungi Hubin.", "error");
      return;
    }
    if (!location || !photo) {
      showToast("Harap ambil lokasi GPS dan foto kunjungan terlebih dahulu!", "warning");
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      const res = await fetch('/api/pkl/kunjungan-guru', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'X-Session-Id': `${sessionId}` } : {})
        },
        body: JSON.stringify({
          location_id: selectedCompany?.id || null,
          lat: location.lat,
          lng: location.lng,
          photo,
          notes
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setVisitResult(data.data || null);
        setSuccess(true);
        fetchVisitHistory();
        if (data.data && data.data.is_valid_radius === false) {
          showToast(`Kunjungan dicatat di luar radius (${data.data.distance_meters} m > ${data.data.allowed_radius} m).`, "warning");
        } else {
          showToast("Check-in kunjungan PKL berhasil disimpan!");
        }
      } else {
        showToast(data.error || "Gagal menyimpan check-in kunjungan.", "error");
      }
    } catch {
      showToast("Terjadi kesalahan koneksi saat menyimpan.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-300">
      <div className="bg-white p-6 rounded-[var(--ui-radius-card)] shadow-sm border border-slate-200/80">
        <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2">
          <MapPin className="h-6 w-6" /> Check-in Kunjungan PKL
        </h1>
        <p className="text-sm text-slate-500 mt-1">Sistem deteksi lokasi (GPS) dan radius kunjungan otomatis.</p>
      </div>

      {success ? (
        <div className={`border p-8 rounded-[var(--ui-radius-small)] text-center space-y-4 ${
          visitResult?.is_valid_radius === false
            ? 'bg-amber-50 border-amber-200'
            : 'bg-emerald-50 border-emerald-200'
        }`}>
          <CheckCircle2 className="mx-auto h-12 w-12" />
          <h2 className={`text-xl font-bold ${visitResult?.is_valid_radius === false ? 'text-amber-800' : 'text-emerald-800'}`}>
            {visitResult?.is_valid_radius === false ? 'Check-in Tercatat (Di Luar Radius)' : 'Check-in Berhasil!'}
          </h2>
          <p className={`text-sm ${visitResult?.is_valid_radius === false ? 'text-amber-700' : 'text-emerald-600'}`}>
            {visitResult
              ? `Jarak tercatat ${visitResult.distance_meters} meter dari lokasi DUDI (batas radius ${visitResult.allowed_radius} meter).`
              : 'Data kunjungan Anda beserta foto telah tersimpan di sistem.'}
          </p>
          <Button variant="outline" onClick={() => { setSuccess(false); setVisitResult(null); setLocation(null); setPhoto(null); setNotes(""); }}>
            Check-in Lokasi Lain</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-[var(--ui-radius-card)] shadow-sm border border-slate-200/80 space-y-6">
          
          {/* Company Selection Section */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
              1. Pilih Mitra Perusahaan (DUDI)
            </label>
            {loadingCompanies ? (
              <p className="text-xs text-slate-500 flex items-center gap-2 py-2"><Loader2 className="h-4 w-4 animate-spin" /> Memuat daftar perusahaan bimbingan...</p>
            ) : companies.length === 0 ? (
              <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-[var(--ui-radius-control)] p-3">
                Belum ada perusahaan PKL aktif yang ditugaskan ke akun Anda. Hubungi Tim Hubin untuk penugasan pembimbing.
              </p>
            ) : (
              <UISelect
                ariaLabel="Mitra Perusahaan"
                value={selectedCompanyId}
                onChange={e => setSelectedCompanyId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] text-sm font-semibold text-slate-800 focus:outline-none focus:border-[var(--ui-primary)]"
              >
                {companies.map(c => (
                  <option key={c.id} value={c.id}>
                    {`${c.nama_perusahaan || 'Mitra DUDI'}${c.jurusan ? ` - ${c.jurusan}` : ''}`}
                  </option>
                ))}
              </UISelect>
            )}
            {selectedCompany && Number.isFinite(companyLat) && Number.isFinite(companyLng) && (companyLat !== 0 || companyLng !== 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--ui-radius-small)] bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs">
                <span className="text-slate-600 truncate">{selectedCompany.alamat || `Koordinat: ${companyLat.toFixed(5)}, ${companyLng.toFixed(5)}`}</span>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${companyLat},${companyLng}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 font-bold text-sky-700 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Buka di Google Maps</span>
                </a>
              </div>
            )}
          </div>

          {/* GPS Section */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">2. Deteksi Lokasi (Wajib)</label>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-4 bg-slate-50 rounded-[var(--ui-radius-small)] border border-slate-200/80">
              <Button type="button" variant="outline" onClick={getGPSLocation} disabled={loadingLoc} className="flex items-center gap-2 shrink-0">
                {loadingLoc && <Loader2 className="h-4 w-4 animate-spin" />} {loadingLoc ? 'Mencari GPS…' : 'Ambil Koordinat GPS'}
              </Button>
              
              <div className="flex-1">
                {location ? (
                  <div className="text-sm text-slate-700">
                    <p className="font-bold text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Lokasi Ditemukan</p>
                    <p className="font-mono text-xs mt-1 text-slate-500">Lat: {location.lat.toFixed(6)}, Lng: {location.lng.toFixed(6)}</p>
                    {Number.isFinite(companyLat) && Number.isFinite(companyLng) ? (() => {
                      const dist = Math.round(getDistance(location.lat, location.lng, companyLat, companyLng));
                      const inRange = dist <= allowedRadius;
                      return (
                        <p className={`text-xs font-bold mt-1 ${inRange ? 'text-emerald-700' : 'text-amber-700'}`}>
                          Perkiraan jarak ke perusahaan: {dist} m (batas radius: {allowedRadius} m · {inRange ? 'Dalam Radius' : 'Di Luar Radius'}).
                        </p>
                      );
                    })() : <p className="text-xs font-bold mt-1 text-rose-600">Koordinat perusahaan belum tersedia.</p>}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400 font-medium">Klik tombol untuk mendeteksi lokasi Anda saat ini.</p>
                )}
              </div>
            </div>
          </div>

          {/* Photo Section */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">3. Foto Bukti Kunjungan (Wajib)</label>
            <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-slate-300 rounded-[var(--ui-radius-small)] cursor-pointer hover:border-[var(--ui-primary)] hover:bg-slate-50 transition-all overflow-hidden relative group">
              {photo ? (
                <>
                  <img src={photo} alt="Preview" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <p className="text-white font-bold text-sm flex items-center gap-2"><Camera className="h-4 w-4" /> Ganti Foto</p>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <Camera className="h-8 w-8" />
                  <span className="text-sm font-bold text-slate-600">Ambil Foto / Pilih dari Galeri</span>
                  <span className="text-xs">Foto bukti kunjungan langsung ke lokasi DUDI</span>
                </div>
              )}
              <input type="file" className="hidden" accept="image/*" capture="environment" onChange={handlePhotoUpload} />
            </label>
          </div>

          {/* Notes Section */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">4. Catatan Kunjungan (Opsional)</label>
            <textarea 
              rows="3" 
              value={notes} 
              onChange={e => setNotes(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-small)] text-sm font-medium focus:outline-none focus:border-[var(--ui-primary)] resize-none"
              placeholder="Catatan mengenai perkembangan siswa, kendala, dll..."
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <Button type="submit" disabled={isSubmitting || !location || !photo || !selectedCompany} className="w-full sm:w-auto">
              {isSubmitting ? 'Menyimpan...' : 'Submit Check-in'}
            </Button>
          </div>
        </form>
      )}

      {/* Riwayat Kunjungan Pembimbing */}
      <div className="bg-white p-5 sm:p-6 rounded-[var(--ui-radius-card)] shadow-sm border border-slate-200/80 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--ui-primary)]" /> Riwayat Kunjungan Saya
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">Catatan kunjungan terbaru yang tersimpan di server.</p>
          </div>
          <span className="px-2.5 py-1 rounded-[var(--ui-radius-small)] bg-slate-100 text-slate-700 text-xs font-bold">
            {visitHistory.length} Kunjungan
          </span>
        </div>

        {loadingHistory ? (
          <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Memuat riwayat kunjungan...
          </div>
        ) : visitHistory.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-[var(--ui-radius-small)] border border-dashed border-slate-200">
            Belum ada catatan kunjungan DUDI yang tersimpan.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {visitHistory.slice(0, 15).map((item) => (
              <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate">{item.nama_perusahaan || `Lokasi #${item.location_id}`}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB'
                      : '-'}
                    {item.distance_meters !== null && item.distance_meters !== undefined ? ` · Jarak ${Math.round(Number(item.distance_meters))} m` : ''}
                  </p>
                  {item.notes && <p className="text-xs text-slate-600 mt-1 italic">&ldquo;{item.notes}&rdquo;</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                  {item.photo && (
                    <button
                      type="button"
                      onClick={() => setPhotoPreview(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] text-[10.5px] font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer transition-colors"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Lihat Foto</span>
                    </button>
                  )}
                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] text-[10.5px] font-bold border ${
                    item.is_valid_radius
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}>
                    {item.is_valid_radius ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                    <span>{item.is_valid_radius ? 'Dalam Radius' : 'Di Luar Radius'}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {photoPreview && (
        <Modal
          isOpen={Boolean(photoPreview)}
          onClose={() => setPhotoPreview(null)}
          title={photoPreview.nama_perusahaan || `Bukti Kunjungan #${photoPreview.id}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-3">
            <div className="rounded-[var(--ui-radius-small)] overflow-hidden border border-slate-200/80 bg-slate-50">
              <img
                src={photoPreview.photo}
                alt={`Bukti kunjungan ${photoPreview.nama_perusahaan || ''}`}
                className="w-full max-h-[60vh] object-contain bg-slate-900/5"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                {photoPreview.created_at
                  ? new Date(photoPreview.created_at).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Jakarta',
                    }) + ' WIB'
                  : '-'}
                {photoPreview.distance_meters !== null && photoPreview.distance_meters !== undefined
                  ? ` · Jarak ${Math.round(Number(photoPreview.distance_meters))} m`
                  : ''}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small)] text-[10.5px] font-bold border ${
                photoPreview.is_valid_radius
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {photoPreview.is_valid_radius ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                <span>{photoPreview.is_valid_radius ? 'Dalam Radius' : 'Di Luar Radius'}</span>
              </span>
            </div>
            {photoPreview.notes && (
              <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-small)] p-3 italic">
                &ldquo;{photoPreview.notes}&rdquo;
              </p>
            )}
          </div>
        </Modal>
      )}

      {toast && (
        <div className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 px-4 py-3 rounded-[var(--ui-radius-small)] shadow-lg font-medium text-xs sm:text-sm flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[160] ${
          toast.type === 'error' ? 'bg-rose-600' : toast.type === 'warning' ? 'bg-amber-600' : 'bg-emerald-600'
        }`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
