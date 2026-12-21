import { getSchoolDate } from '../../../utils/schoolDate.js';
import { useState, useEffect } from 'react';
import { 
  MapPin, Camera, QrCode, PenLine, Settings, Clock, CheckCircle2, AlertCircle, CalendarRange,
  BookOpen, PieChart, FileText
} from '../../../components/ui/publicIconComponents.js';
import useAbsensiStore from '../../../store/monitoring/absensiStore';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { CustomSelect } from '../../../components/CustomSelect.jsx';

const getToken = () => {
  try {
    const raw = sessionStorage.getItem("school_schedule_session_v1") || localStorage.getItem("school_schedule_session_v1");
    if (raw) return JSON.parse(raw)?.authToken || null;
  } catch (e) {}
  return null;
};

const METODE_CONFIG = [
  {
    key: 'gps',
    label: 'GPS Radius (Geofencing)',
    description: 'Siswa wajib berada dalam radius koordinat lokasi DUDI mitra untuk melakukan absensi.',
    icon: MapPin,
    badge: 'Rekomendasi Utama',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    detailNote: 'Menggunakan sensor GPS perangkat siswa dengan validasi koordinat latitude & longitude DUDI.',
  },
  {
    key: 'selfie',
    label: 'Verifikasi Foto Selfie',
    description: 'Siswa diwajibkan mengambil foto selfie langsung di tempat kerja sebagai bukti kehadiran fisik.',
    icon: Camera,
    badge: 'Anti-Kecurangan',
    badgeCls: 'bg-sky-50 text-sky-700 border-sky-200',
    detailNote: 'Siswa wajib melampirkan selfie saat check-in jika metode ini aktif.',
  },
  {
    key: 'qrCode',
    label: 'Scan QR Code DUDI',
    description: 'Absensi dilakukan dengan memindai kode QR fisik yang dipasang di tempat magang PKL.',
    icon: QrCode,
    badge: 'Cepat & Praktis',
    badgeCls: 'bg-purple-50 text-purple-700 border-purple-200',
    detailNote: 'Check-in dengan QR Code belum tersedia.',
    unavailable: true,
  },
  {
    key: 'manual',
    label: 'Absensi Manual (Kondisi Darurat)',
    description: 'Siswa mengisi keterangan kendala secara manual saat tidak ada koneksi atau izin luar.',
    icon: PenLine,
    badge: 'Metode Cadangan',
    badgeCls: 'bg-amber-50 text-amber-700 border-amber-200',
    detailNote: 'Check-in manual belum tersedia.',
    unavailable: true,
  },
];

const PRESETS_PERIODE = [
  { label: "3 Bulan (1 Jun - 31 Agu)", start: "2026-06-01", end: "2026-08-31", months: 3 },
  { label: "3 Bulan (1 Jul - 30 Sep)", start: "2026-07-01", end: "2026-09-30", months: 3 },
  { label: "4 Bulan (1 Jun - 30 Sep)", start: "2026-06-01", end: "2026-09-30", months: 4 },
  { label: "Hingga 12 Okt (1 Jun - 12 Okt)", start: "2026-06-01", end: "2026-10-12", months: 4 },
  { label: "Semester Ganjil (1 Jul - 31 Des)", start: "2026-07-01", end: "2026-12-31", months: 6 },
];

const AbsensiSettings = ({ readOnly, activeTab = 'pkl_absensi_setting', setActiveTab }) => {
  const { metode, gpsConfig, hydrateFromServer } = useAbsensiStore();
  const [draftMetode, setDraftMetode] = useState(metode);
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [radius, setRadius] = useState(gpsConfig.radiusMeters || 150);
  const [jamMasuk, setJamMasuk] = useState("08:00");
  const [jamPulang, setJamPulang] = useState("17:00");
  const [toleransi, setToleransi] = useState(30);
  const [toast, setToast] = useState(null);

  // Pengaturan Periode PKL & Pembebasan Fingerprint
  const [startDate, setStartDate] = useState("2026-06-01");
  const [endDate, setEndDate] = useState("2026-09-30");
  const [durasiBulan, setDurasiBulan] = useState(3);
  const [eligibleClass, setEligibleClass] = useState("XII");
  const [autoExemptFingerprint, setAutoExemptFingerprint] = useState(true);
  const [syncToStudents, setSyncToStudents] = useState(true);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const activeCount = METODE_CONFIG.filter(cfg => !cfg.unavailable && draftMetode[cfg.key]).length;
  const toggleDraftMetode = (key) => {
    setDraftMetode(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const calculateDays = (start, end) => {
    if (!start || !end) return 0;
    const diff = new Date(end) - new Date(start);
    return Math.max(0, Math.round(diff / (1000 * 60 * 60 * 24)) + 1);
  };

  const applyPreset = (preset) => {
    setStartDate(preset.start);
    setEndDate(preset.end);
    setDurasiBulan(preset.months);
    showToast(`Preset diterapkan: ${preset.label}`);
  };

  useEffect(() => {
    const token = getToken();
    fetch("/api/settings/pkl", { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(res => res.json())
      .then(data => {
        if (data.ok && data.data) {
          hydrateFromServer(data.data);
          if (data.data.metode && typeof data.data.metode === 'object') {
            setDraftMetode(prev => ({ ...prev, ...data.data.metode }));
          }
          const parsedRadius = Number(data.data.radiusMeters);
          if (Number.isFinite(parsedRadius) && parsedRadius > 0) {
            setRadius(parsedRadius);
          }
          if (data.data.jamMasuk) setJamMasuk(data.data.jamMasuk);
          if (data.data.jamPulang) setJamPulang(data.data.jamPulang);
          if (data.data.toleransi !== undefined && data.data.toleransi !== null) setToleransi(data.data.toleransi);
          if (data.data.startDate) setStartDate(data.data.startDate);
          if (data.data.endDate) setEndDate(data.data.endDate);
          if (data.data.durasiBulan) setDurasiBulan(data.data.durasiBulan);
          if (data.data.eligibleClass) setEligibleClass(data.data.eligibleClass);
          if (typeof data.data.autoExemptFingerprint === 'boolean') {
            setAutoExemptFingerprint(data.data.autoExemptFingerprint);
          }
        }
      }).catch(() => {});
  }, [hydrateFromServer]);

  const handleSave = async () => {
    if (readOnly) return;
    if (!activeCount) {
      showToast("Aktifkan GPS atau selfie sebelum menyimpan.", "error");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showToast("Tanggal selesai PKL tidak boleh lebih awal dari tanggal mulai.", "error");
      return;
    }
    if (jamMasuk && jamPulang && jamPulang <= jamMasuk) {
      showToast("Jam pulang harus lebih akhir daripada jam masuk.", "error");
      return;
    }
    setLoading(true);
    const parsedRadius = Math.max(10, Number(radius) || 150);

    const token = getToken();
    try {
      const res = await fetch("/api/settings/pkl", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          radiusMeters: parsedRadius,
          metode: draftMetode,
          jamMasuk,
          jamPulang,
          toleransi: Number(toleransi),
          startDate,
          endDate,
          durasiBulan: Number(durasiBulan),
          eligibleClass,
          autoExemptFingerprint,
          syncToStudents
        })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        hydrateFromServer({ metode: draftMetode, radiusMeters: parsedRadius });
        setSaveSuccess(true);
        const msg = json.syncedCount 
          ? `Pengaturan absensi & periode PKL disimpan! (${json.syncedCount} siswa disinkronkan)`
          : "Pengaturan absensi & periode PKL berhasil disimpan ke server!";
        showToast(msg);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        showToast(json.error || "Gagal menyimpan ke server.", "error");
      }
    } catch (e) {
      showToast("Gagal menyimpan ke server. Periksa koneksi dan coba lagi.", "error");
    }
    setLoading(false);
  };

  const handleReset = () => {
    if (readOnly) return;
    setDraftMetode({ gps: true, selfie: false, qrCode: false, manual: false });
    setRadius(150);
    setJamMasuk("08:00");
    setJamPulang("17:00");
    setToleransi(30);
    setStartDate("2026-06-01");
    setEndDate("2026-09-30");
    setDurasiBulan(3);
    setEligibleClass("XII");
    setAutoExemptFingerprint(true);
    showToast("Draf pengaturan dikembalikan ke standar default. Klik Simpan Pengaturan untuk menerapkan.");
  };

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-300 pb-10">
      {/* Clean Page Header */}
      <PageHeader
        icon={Settings}
        title="Pengaturan Absensi PKL"
        description="Kelola metode validasi absensi harian siswa (Radius GPS, Foto Selfie, QR Code, dan Jam Kerja PKL)."
        tabs={[
          { id: 'pkl_jurnal', label: 'Jurnal Siswa PKL', icon: BookOpen },
          { id: 'pkl_laporan', label: 'Laporan PKL', icon: PieChart },
          { id: 'pkl_administrasi', label: 'Administrasi PKL', icon: FileText },
          { id: 'pkl_absensi_setting', label: 'Pengaturan GPS PKL', icon: Settings },
        ]}
        activeTab={activeTab || 'pkl_absensi_setting'}
        onTabChange={setActiveTab}
        rightContent={
          <span className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-[var(--ui-radius-pill)] border shadow-xs ${
            activeCount > 0 
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}>
            <span className={`w-2 h-2 rounded-full ${activeCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            {activeCount > 0 ? `${activeCount} Metode Aktif` : 'Tidak Ada Metode Aktif'}
          </span>
        }
      />

      {/* Warning alert if no methods are active */}
      {activeCount === 0 && (
        <div className="flex items-center gap-2.5 bg-rose-50 border border-rose-200 rounded-[var(--ui-radius-control)] p-3 text-xs text-rose-700 font-bold">
          <AlertCircle size={16} className="text-rose-600 shrink-0" />
          <span>Perhatian: Minimal 1 metode validasi absensi harus aktif agar siswa PKL dapat melakukan absensi.</span>
        </div>
      )}

      {/* 4 Main Validation Methods Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {METODE_CONFIG.map((cfg) => {
          const Icon = cfg.icon;
          const isChecked = !cfg.unavailable && Boolean(draftMetode[cfg.key]);

          return (
            <div
              key={cfg.key}
              className={`bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border transition-all duration-200 shadow-[var(--ui-shadow-card)] flex flex-col justify-between gap-3 ${
                isChecked 
                  ? 'border-[var(--ui-primary)] ring-1 ring-[var(--ui-primary)]/20' 
                  : 'border-slate-200/80 opacity-80'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-[var(--ui-radius-control)] flex items-center justify-center shrink-0 border ${
                      isChecked 
                        ? 'bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] border-[var(--ui-primary)]/20' 
                        : 'bg-slate-100 text-slate-400 border-slate-200'
                    }`}>
                      <Icon size={20} strokeWidth={2.2} />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900 leading-tight">{cfg.label}</h4>
                      <span className={`inline-block text-[9.5px] font-black uppercase px-2 py-0.5 rounded-[var(--ui-radius-pill)] border mt-1 ${cfg.badgeCls}`}>
                        {cfg.badge}
                      </span>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  {!readOnly && !cfg.unavailable && (
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleDraftMetode(cfg.key)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--ui-primary)]"></div>
                    </label>
                  )}
                </div>

                <p className="text-xs text-slate-500 font-medium leading-relaxed mt-2">{cfg.description}</p>
              </div>

              {/* GPS Radius Slider Setting */}
              {cfg.key === 'gps' && isChecked && (
                <div className="mt-2 pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">Radius Jarak Maksimal:</span>
                    <span className="font-mono font-black text-[var(--ui-primary)] bg-[var(--ui-primary)]/10 px-2 py-0.5 rounded">
                      {radius} Meter
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={500}
                    step={25}
                    value={radius}
                    disabled={readOnly}
                    onChange={(e) => setRadius(Number(e.target.value))}
                    className="w-full accent-[var(--ui-primary)] cursor-pointer h-2 bg-slate-100 rounded-[var(--ui-radius-control)]"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 font-bold">
                    <span>50m (Sangat Ketat)</span>
                    <span>150m (Standar)</span>
                    <span>500m (Longgar)</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Card Baru: Periode Pelaksanaan PKL & Pembebasan Fingerprint */}
      <div className="bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--ui-border-muted)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[var(--ui-radius-control)] bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shrink-0">
              <CalendarRange size={18} strokeWidth={2.2} />
            </div>
            <div>
              <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">Periode Resmi Pelaksanaan PKL & Pengecualian Absen Mesin</h4>
              <p className="text-[11px] text-slate-400 font-medium">Tentukan rentang tanggal PKL (misal 3 Bulan: 1 Juni s/d 30 September). Siswa otomatis bebas dari Alpa fingerprint sekolah selama rentang ini.</p>
            </div>
          </div>

          {/* Status Badge Periode */}
          {startDate && endDate && (
            <div className="shrink-0 flex items-center gap-2">
              {(() => {
                const todayStr = getSchoolDate();
                const isActive = todayStr >= startDate && todayStr <= endDate;
                const isPassed = todayStr > endDate;
                const totalDays = calculateDays(startDate, endDate);

                if (isActive) {
                  return (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      PKL Berjalan ({totalDays} Hari)
                    </span>
                  );
                } else if (isPassed) {
                  return (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-amber-50 text-amber-800 border border-amber-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Selesai per {endDate}
                    </span>
                  );
                } else {
                  return (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase px-2.5 py-1 rounded-[var(--ui-radius-pill)] bg-sky-50 text-sky-700 border border-sky-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                      Mulai {startDate}
                    </span>
                  );
                }
              })()}
            </div>
          )}
        </div>

        {/* Quick Presets Buttons */}
        {!readOnly && (
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1.5">Preset Cepat Periode PKL:</span>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS_PERIODE.map(p => {
                const isCurrent = startDate === p.start && endDate === p.end;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-[var(--ui-radius-pill)] border transition-all cursor-pointer ${
                      isCurrent 
                        ? 'bg-[var(--ui-primary)] text-white border-[var(--ui-primary)] shadow-xs scale-102' 
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Form Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Tanggal Mulai PKL
            </label>
            <input
              type="date"
              value={startDate}
              disabled={readOnly}
              onChange={e => setStartDate(e.target.value)}
              className="w-full h-9 px-3 font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:border-[var(--ui-primary)]"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Tanggal Selesai PKL
            </label>
            <input
              type="date"
              value={endDate}
              disabled={readOnly}
              onChange={e => setEndDate(e.target.value)}
              className="w-full h-9 px-3 font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:border-[var(--ui-primary)]"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Durasi PKL (Bulan)
            </label>
            <input
              type="number"
              min={1}
              max={12}
              value={durasiBulan}
              disabled={readOnly}
              onChange={e => setDurasiBulan(Number(e.target.value))}
              className="w-full h-9 px-3 font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:border-[var(--ui-primary)]"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              Kelas Peserta PKL
            </label>
            <CustomSelect
              value={eligibleClass}
              disabled={readOnly}
              onChange={val => setEligibleClass(val)}
              options={[
                { value: 'X', label: 'Kelas X' },
                { value: 'XI', label: 'Kelas XI' },
                { value: 'XII', label: 'Kelas XII' },
              ]}
              placeholder="Pilih Tingkat"
            />
          </div>
        </div>

        {/* Feature Switches & Checkboxes */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoExemptFingerprint}
              disabled={readOnly}
              onChange={e => setAutoExemptFingerprint(e.target.checked)}
              className="mt-0.5 rounded text-[var(--ui-primary)] focus:ring-[var(--ui-primary)]"
            />
            <div className="text-xs">
              <span className="font-bold text-slate-800">Otomatis Bebaskan Fingerprint Sekolah Selama Periode PKL (Bebas Alpa)</span>
              <p className="text-[11px] text-slate-500">
                Siswa kelas <span className="font-bold text-slate-700">{eligibleClass}</span> yang terdaftar di PKL secara otomatis berstatus <span className="font-bold text-indigo-600">PKL (Hadir)</span> di matriks kehadiran sekolah dan tidak dikenai sanksi Alpa sekolah pada tanggal <span className="font-semibold text-slate-700">{startDate || '-'}</span> s/d <span className="font-semibold text-slate-700">{endDate || '-'}</span>.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={syncToStudents}
              disabled={readOnly}
              onChange={e => setSyncToStudents(e.target.checked)}
              className="mt-0.5 rounded text-[var(--ui-primary)] focus:ring-[var(--ui-primary)]"
            />
            <div className="text-xs">
              <span className="font-bold text-slate-800">Sinkronkan Rentang Tanggal ke Database Penempatan Siswa PKL</span>
              <p className="text-[11px] text-slate-500">
                Saat tombol "Simpan Pengaturan" ditekan, tanggal mulai dan selesai ini akan otomatis disimpan ke seluruh data siswa PKL terdaftar di tabel <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[10px]">pkl_students</code>.
              </p>
            </div>
          </label>
        </div>
      </div>

      {/* Additional Card: Jam Operasional PKL & Toleransi */}
      <div className="bg-white rounded-[var(--ui-radius-card)] p-4 sm:p-5 border border-slate-200/80 shadow-[var(--ui-shadow-card)] space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-[var(--ui-border-muted)]">
          <div className="w-8 h-8 rounded-[var(--ui-radius-control)] bg-indigo-50 text-indigo-600 border border-indigo-200/60 flex items-center justify-center shrink-0">
            <Clock size={16} strokeWidth={2.2} />
          </div>
          <div>
            <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">Jadwal Jam Kerja PKL & Toleransi Keterlambatan</h4>
            <p className="text-[11px] text-slate-400 font-medium">Batas jam masuk dan pulang harian untuk perhitungan otomatis status hadir/terlambat.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Jam Masuk Standar</label>
            <input
              type="time"
              value={jamMasuk}
              disabled={readOnly}
              onChange={e => setJamMasuk(e.target.value)}
              className="w-full h-9 px-3 font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:border-[var(--ui-primary)]"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Jam Pulang Standar</label>
            <input
              type="time"
              value={jamPulang}
              disabled={readOnly}
              onChange={e => setJamPulang(e.target.value)}
              className="w-full h-9 px-3 font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:border-[var(--ui-primary)]"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Toleransi Terlambat (Menit)</label>
            <input
              type="number"
              min={0}
              max={120}
              value={toleransi}
              disabled={readOnly}
              onChange={e => setToleransi(Number(e.target.value))}
              className="w-full h-9 px-3 font-bold rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:border-[var(--ui-primary)]"
            />
          </div>
        </div>
      </div>

      {/* Action Footer Bar */}
      {!readOnly && (
        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 rounded-[var(--ui-radius-control)] border border-slate-200 flex items-center gap-1.5 cursor-pointer transition-all shadow-xs"
          >
            
            <span>Reset ke Standar</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={loading || activeCount === 0}
            className="px-5 py-2 text-xs font-bold text-white bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] rounded-[var(--ui-radius-control)] shadow-[var(--ui-shadow-control)] flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
          >
            
            <span>{loading ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-4 py-3 rounded-[var(--ui-radius-control)] shadow-[var(--ui-shadow-modal)] font-bold text-xs flex items-center gap-2 animate-in slide-in-from-bottom-5 text-white z-[100] ${
          toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} 
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

export default AbsensiSettings;
