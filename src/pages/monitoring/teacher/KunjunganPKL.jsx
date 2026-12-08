import { Button, UISelect } from '../../../components/ui.jsx';
import { useState, useEffect } from 'react';
import useAuthStore from '../../../store/monitoring/authStore.js';
import { compressImage } from '../../../utils/imageUtils.js';
import { publicIcons } from '../../../components/monitoring/ui/publicIcons.js';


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
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [location, setLocation] = useState(null);
  const [loadingLoc, setLoadingLoc] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };
  const authToken = useAuthStore(state => state.user?.authToken);
  const user = useAuthStore(state => state.user);

  // B5-MINOR-A FIX: Gunakan useEffect bukan useState untuk fetch side-effect.
  // Sebelumnya menggunakan useState(() => fetch()) yang merupakan anti-pattern:
  // tidak bisa di-cleanup dan tidak refresh jika authToken berubah.
  useEffect(() => {
    if (!authToken) return;
    fetch('/api/monitoring/pkl-students', {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
    })
      .then(r => r.json())
      .then(res => {
        if (res.ok && Array.isArray(res.data)) {
          const teacherCode = String(user?.code || user?.username || user?.id || '').trim().toLowerCase();
          const assigned = res.data.filter(item => String(item.teacher_code || '').trim().toLowerCase() === teacherCode);
          const uniqueCompanies = Array.from(new Map(assigned
            .filter(item => item.location_id)
            .map(item => [String(item.location_id), {
              id: item.location_id,
              nama_perusahaan: item.company_name,
              kota: item.company_address,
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
      .catch(() => {});
  }, [authToken, user?.code, user?.username, user?.id]);

  const selectedCompany = companies.find(c => String(c.id) === String(selectedCompanyId));
  const companyLat = Number(selectedCompany?.lat);
  const companyLng = Number(selectedCompany?.lng);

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
      compressImage(file, { maxWidth: 600, maxHeight: 600, quality: 0.8 }).then(compressedBase64 => {
        setPhoto(compressedBase64);
      });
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
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          location_id: selectedCompany?.id || null,
          lat: location.lat,
          lng: location.lng,
          photo,
          notes
        })
      });
      const data = await res.json();
      if (data.ok) {
        setSuccess(true);
        showToast("Check-in kunjungan PKL berhasil disimpan!");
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
      <div className="bg-white p-6 rounded-[var(--ui-radius-card)] shadow-sm border-none">
        <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2">
          <img src={publicIcons.mapPin} alt="" className="h-6 w-6 object-contain" /> Check-in Kunjungan PKL
        </h1>
        <p className="text-sm text-slate-500 mt-1">Sistem deteksi lokasi (GPS) dan radius kunjungan otomatis.</p>
      </div>

      {success ? (
        <div className="bg-emerald-50 border border-emerald-200 p-8 rounded-[var(--ui-radius-small)] text-center space-y-4">
          <img src={publicIcons.statusSuccess} alt="" className="mx-auto h-12 w-12 object-contain" />
          <h2 className="text-xl font-bold text-emerald-800">Check-in Berhasil!</h2>
          <p className="text-sm text-emerald-600">Data kunjungan Anda beserta foto telah tersimpan di sistem.</p>
          <Button variant="outline" onClick={() =>{ setSuccess(false); setLocation(null); setPhoto(null); setNotes(""); }}>
            Check-in Lokasi Lain</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-[var(--ui-radius-card)] shadow-sm border-none space-y-6">
          
          {/* Company Selection Section */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
              1. Pilih Mitra Perusahaan (DUDI)
            </label>
            <UISelect
              ariaLabel="Mitra Perusahaan"
              value={selectedCompanyId}
              onChange={e => setSelectedCompanyId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control)] text-sm font-semibold text-slate-800 focus:outline-none focus:border-[var(--ui-primary)]"
            >
              {companies.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nama_perusahaan} ({c.kota || 'Bekasi'} - {c.jurusan || 'Umum'})
                </option>
              ))}
            </UISelect>
          </div>

          {/* GPS Section */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">2. Deteksi Lokasi (Wajib)</label>
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center p-4 bg-slate-50 rounded-[var(--ui-radius-small)] border-none">
              <Button type="button" variant="outline" onClick={getGPSLocation} disabled={loadingLoc} className="flex items-center gap-2 shrink-0">
                <img src={loadingLoc ? publicIcons.loading : publicIcons.scan} alt="" className={`h-4 w-4 object-contain ${loadingLoc ? 'animate-spin' : ''}`} /> {loadingLoc ? 'Mencari GPS…' : 'Ambil Koordinat GPS'}
              </Button>
              
              <div className="flex-1">
                {location ? (
                  <div className="text-sm text-slate-700">
                    <p className="font-bold text-emerald-600 flex items-center gap-1"><img src={publicIcons.statusSuccess} alt="" className="h-3.5 w-3.5 object-contain" /> Lokasi Ditemukan</p>
                    <p className="font-mono text-xs mt-1 text-slate-500">Lat: {location.lat.toFixed(6)}, Lng: {location.lng.toFixed(6)}</p>
                    {Number.isFinite(companyLat) && Number.isFinite(companyLng) ? (() => {
                      const dist = Math.round(getDistance(location.lat, location.lng, companyLat, companyLng));
                      return (
                        <p className="text-xs font-bold mt-1 text-slate-600">
                          Perkiraan jarak ke perusahaan: {dist} meter. Validasi radius dilakukan oleh server.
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
                    <p className="text-white font-bold text-sm flex items-center gap-2"><img src={publicIcons.camera} alt="" className="h-4 w-4 object-contain brightness-0 invert" /> Ganti Foto</p>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400">
                  <img src={publicIcons.camera} alt="" className="h-8 w-8 object-contain" />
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
              className="w-full px-4 py-3 bg-slate-50 border-none rounded-[var(--ui-radius-small)] text-sm font-medium focus:outline-none focus:border-[var(--ui-primary)] resize-none"
              placeholder="Catatan mengenai perkembangan siswa, kendala, dll..."
            />
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <Button type="submit" disabled={isSubmitting || !location || !photo} className="w-full sm:w-auto">
              {isSubmitting ?'Menyimpan...' :'Submit Check-in'}
            </Button>
          </div>
        </form>
      )}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-small)] shadow-sm font-medium text-sm flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${toast.type ==='error' ?'bg-rose-600' :'bg-emerald-600'}`}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
