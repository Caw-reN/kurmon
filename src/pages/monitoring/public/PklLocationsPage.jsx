import React, { useState, useEffect, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { subscribeDatabaseSnapshot } from '../../../utils/dataSource.js';
import { loadInitialState } from '../../../utils/state.js';
import { 
  MapPin, 
  Search, 
  Users, 
  Building2, 
  Globe, 
  Navigation, 
  Briefcase, 
  X,
  Filter
} from '../../../components/ui/publicIconComponents.js';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import { CustomSelect } from '../../../components/CustomSelect.jsx';
import PublicPageHeader from '../../../components/layout/PublicPageHeader.jsx';
import PklRegionBreakdownPanel from '../../../components/monitoring/ui/PklRegionBreakdownPanel.jsx';
import {
  classifyPklRegion,
  resolveLocationMapCoords,
  buildPklRegionBreakdown,
  hasExactLocationCoords,
} from '../../../utils/pklRegionBreakdown.js';

// Fix Leaflet default marker icons for Webpack/Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Color mapping for jurusan / bidang
const JURUSAN_COLORS = {
  RPL: '#0284C7', // Sky Blue
  TKJ: 'var(--ui-primary, #059669)',
  TKR: '#D97706', // Amber
  TBSM: '#E11D48', // Rose
  Akuntansi: '#7C3AED', // Purple
  DKV: '#DB2777', // Pink
  Umum: 'var(--ui-primary, #059669)',
};

const getJurusanColor = (jurusanStr = '', fallback = 'var(--ui-primary, #059669)') => {
  const upper = String(jurusanStr).toUpperCase();
  if (upper.includes('RPL') || upper.includes('SOFTWARE') || upper.includes('IT')) return JURUSAN_COLORS.RPL;
  if (upper.includes('TKJ') || upper.includes('JARINGAN')) return fallback;
  if (upper.includes('TKR') || upper.includes('OTOMOTIF') || upper.includes('KENDARAAN')) return JURUSAN_COLORS.TKR;
  if (upper.includes('TBSM') || upper.includes('MOTOR')) return JURUSAN_COLORS.TBSM;
  if (upper.includes('AKUNTANSI') || upper.includes('KEUANGAN')) return JURUSAN_COLORS.Akuntansi;
  if (upper.includes('DKV') || upper.includes('DESAIN')) return JURUSAN_COLORS.DKV;
  return fallback;
};

// Helper extractor kota agar tidak pernah bernilai "0 Kota"
export const extractKota = (loc) => {
  if (loc?.kota && String(loc.kota).trim()) {
    return String(loc.kota).trim();
  }
  const alamat = String(loc?.alamat || '').trim();
  if (!alamat) return 'Bekasi';

  const matchBekasi = alamat.match(/bekasi/i);
  if (matchBekasi) return 'Bekasi';
  const matchCikarang = alamat.match(/cikarang/i);
  if (matchCikarang) return 'Cikarang';
  const matchTambun = alamat.match(/tambun/i);
  if (matchTambun) return 'Tambun';
  const matchJakarta = alamat.match(/jakarta\s*(timur|barat|pusat|selatan|utara)?/i);
  if (matchJakarta) return matchJakarta[0];
  const matchKarawang = alamat.match(/karawang/i);
  if (matchKarawang) return 'Karawang';
  const matchBogor = alamat.match(/bogor/i);
  if (matchBogor) return 'Bogor';
  const matchDepok = alamat.match(/depok/i);
  if (matchDepok) return 'Depok';

  if (alamat.includes(',')) {
    const parts = alamat.split(',');
    const candidate = parts[parts.length - 1].trim();
    if (candidate.length > 2 && candidate.length < 30) return candidate;
  }

  return 'Bekasi';
};

// Helper kuota riil dari database (0 jika belum diatur, tidak memalsukan nilai)
export const getLocKuota = (loc) => {
  const val = Number(loc?.kuota);
  return Number.isFinite(val) && val > 0 ? val : 0;
};

// Custom modern SVG pin icon generator
const createModernIcon = (color, isSelected = false) => L.divIcon({
  className: 'custom-leaflet-marker',
  html: `
    <div style="
      position: relative;
      width: ${isSelected ? '38px' : '32px'};
      height: ${isSelected ? '38px' : '32px'};
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      cursor: pointer;
    ">
      <div style="
        width: 100%;
        height: 100%;
        border-radius: 50% 50% 50% 0;
        background: ${color || 'var(--ui-primary, #059669)'};
        transform: rotate(-45deg);
        border: 2.5px solid #ffffff;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #ffffff;
          transform: rotate(45deg);
        "></div>
      </div>
      ${isSelected ? `
        <div style="
          position: absolute;
          inset: -4px;
          border-radius: 50%;
          border: 2px solid ${color || 'var(--ui-primary, #059669)'};
          animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
          opacity: 0.7;
        "></div>
      ` : ''}
    </div>
  `,
  iconSize: isSelected ? [38, 38] : [32, 32],
  iconAnchor: isSelected ? [19, 38] : [16, 32],
  popupAnchor: [0, -32],
});

// Helper component for smooth map camera fly-to
function MapFlyController({ targetCoord, zoomLevel, viewMode }) {
  const map = useMap();
  useEffect(() => {
    if (targetCoord && targetCoord[0] && targetCoord[1]) {
      map.flyTo(targetCoord, zoomLevel || 15, {
        animate: true,
        duration: 1.2
      });
    }
  }, [targetCoord, zoomLevel, map]);
  useEffect(() => {
    const timer = setTimeout(() => {
      try { map.invalidateSize(); } catch {}
    }, 150);
    return () => clearTimeout(timer);
  }, [viewMode, map]);
  return null;
}

export default function PklLocationsPublicPage() {
  const [locations, setLocations] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedJurusan, setSelectedJurusan] = useState('ALL');
  const [selectedKota, setSelectedKota] = useState('ALL');
  const [selectedRegion, setSelectedRegion] = useState('ALL');
  const [selectedSubRegion, setSelectedSubRegion] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [viewMode, setViewMode] = useState('map'); // 'map' | 'grid' | 'split'
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [mapCenter, setMapCenter] = useState([-6.2618, 107.0005]);
  const [mapZoom, setMapZoom] = useState(12);
  const [dataVersion, setDataVersion] = useState(0);

  // Real-time synchronization dengan perubahan admin
  useEffect(() => {
    const unsub = subscribeDatabaseSnapshot(() => setDataVersion((v) => v + 1));
    const handlePklUpdate = () => setDataVersion((v) => v + 1);
    window.addEventListener('pkl-locations-updated', handlePklUpdate);
    window.addEventListener('storage', handlePklUpdate);
    return () => {
      unsub();
      window.removeEventListener('pkl-locations-updated', handlePklUpdate);
      window.removeEventListener('storage', handlePklUpdate);
    };
  }, []);

  const outletContext = useOutletContext();
  const outletAppSettings = outletContext?.appSettings;

  const appSettings = useMemo(() => {
    void dataVersion;
    const defaults = {
      primaryColor: '#064e3b',
      accentColor: '#3DAA37',
      appName: 'SMK Karya Guna 2',
    };
    return { ...defaults, ...loadInitialState('appSettings', defaults), ...(outletAppSettings || {}) };
  }, [outletAppSettings, dataVersion]);

  const primaryColor = appSettings.primaryColor || 'var(--ui-primary, #064e3b)';

  // Fetch verified & active PKL locations from API dengan re-fetch realtime
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setLoadError(false);
    fetch('/api/monitoring/lokasi-pkl/public')
      .then((r) => r.ok ? r.json() : Promise.reject(r))
      .then((data) => {
        if (!isMounted) return;
        const dbData = Array.isArray(data?.data) ? data.data : [];
        setLocations(dbData);
        // Automatically focus map on first location with coordinates
        const firstWithCoords = dbData.find(l => parseFloat(l.lat) && parseFloat(l.lng));
        if (firstWithCoords) {
          setMapCenter([parseFloat(firstWithCoords.lat), parseFloat(firstWithCoords.lng)]);
        }
      })
      .catch(() => {
        if (isMounted) {
          setLocations([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => { isMounted = false; };
  }, [dataVersion]);

  // Extract unique cities (case-insensitive dedupe) & majors for filter chips
  const uniqueKotas = useMemo(() => {
    const kotasMap = new Map();
    locations.forEach(loc => {
      const k = extractKota(loc);
      if (k) {
        const lower = k.toLowerCase();
        if (!kotasMap.has(lower)) kotasMap.set(lower, k);
      }
    });
    return Array.from(kotasMap.values()).sort((a, b) => a.localeCompare(b));
  }, [locations]);

  const uniqueJurusans = useMemo(() => {
    const jurusans = new Set();
    locations.forEach(loc => {
      const raw = loc.jurusan || loc.bidang || '';
      raw.split(',').forEach(j => {
        const trimmed = j.trim();
        if (trimmed) jurusans.add(trimmed);
      });
    });
    return Array.from(jurusans).sort();
  }, [locations]);

  // Breakdown hirarki wilayah induk -> sub-wilayah (khusus sebaran lokasi, tanpa data siswa)
  const regionBreakdown = useMemo(() => buildPklRegionBreakdown(locations), [locations]);

  // Filtered list
  const filtered = useMemo(() => {
    return locations.filter((loc) => {
      const q = search.toLowerCase().trim();
      const nama = (loc.nama_perusahaan || loc.nama || '').toLowerCase();
      const bidang = (loc.bidang || '').toLowerCase();
      const jurusan = (loc.jurusan || '').toLowerCase();
      const alamat = (loc.alamat || '').toLowerCase();
      const kota = extractKota(loc).toLowerCase();
      const regionInfo = classifyPklRegion(loc);

      // Text search match
      const matchesSearch =
        !q ||
        nama.includes(q) ||
        bidang.includes(q) ||
        jurusan.includes(q) ||
        alamat.includes(q) ||
        kota.includes(q) ||
        regionInfo.parentRegion.toLowerCase().includes(q) ||
        regionInfo.subRegion.toLowerCase().includes(q);

      // Jurusan match
      const matchesJurusan = selectedJurusan === 'ALL' || jurusan.includes(selectedJurusan.toLowerCase()) || bidang.includes(selectedJurusan.toLowerCase());

      // Kota match
      const matchesKota = selectedKota === 'ALL' || kota === selectedKota.toLowerCase();

      // Regional hierarchy match
      const matchesRegion = selectedRegion === 'ALL' || regionInfo.parentRegion === selectedRegion;
      const matchesSubRegion = selectedSubRegion === 'ALL' || regionInfo.subRegion === selectedSubRegion;

      // Status match (Terverifikasi vs Menunggu)
      const isVerified = loc.verified || loc.status === 'aktif';
      const matchesStatus = filterStatus === 'ALL' || 
        (filterStatus === 'verified' && isVerified) || 
        (filterStatus === 'pending' && !isVerified);

      return matchesSearch && matchesJurusan && matchesKota && matchesRegion && matchesSubRegion && matchesStatus;
    });
  }, [locations, search, selectedJurusan, selectedKota, selectedRegion, selectedSubRegion, filterStatus]);

  // Semua lokasi terfilter dipetakan (GPS presisi + fallback estimasi wilayah bila GPS belum diisi)
  const filteredWithCoords = useMemo(() => {
    return filtered.map((loc, idx) => {
      const coords = resolveLocationMapCoords(loc, idx);
      const regionInfo = classifyPklRegion(loc);
      return {
        ...loc,
        mapLat: coords.lat,
        mapLng: coords.lng,
        isEstimatedCoord: coords.isEstimated,
        regionInfo,
      };
    });
  }, [filtered]);

  // KPI Statistics (Fokus sebaran lokasi publik tanpa data pribadi siswa)
  const stats = useMemo(() => {
    const totalDudi = locations.length;
    const verifiedDudi = locations.filter(l => l.verified || l.status === 'aktif').length;
    const pendingDudi = totalDudi - verifiedDudi;
    const totalKuota = locations.reduce((sum, l) => sum + getLocKuota(l), 0);
    const kotaCount = regionBreakdown.length > 0 ? regionBreakdown.length : (uniqueKotas.length || (locations.length > 0 ? 1 : 0));
    const subRegionCount = regionBreakdown.reduce((sum, g) => sum + (g.subRegions?.length || 0), 0);
    const terpetakanCount = locations.filter(hasExactLocationCoords).length;
    return { totalDudi, verifiedDudi, pendingDudi, totalKuota, kotaCount, subRegionCount, terpetakanCount };
  }, [locations, uniqueKotas, regionBreakdown]);

  // Handle focus to location
  const handleFocusLocation = (loc) => {
    const coords = resolveLocationMapCoords(loc, 0);
    setMapCenter([coords.lat, coords.lng]);
    setMapZoom(coords.isEstimated ? 13 : 16);
    setSelectedLocation({
      ...loc,
      mapLat: coords.lat,
      mapLng: coords.lng,
      isEstimatedCoord: coords.isEstimated,
      regionInfo: classifyPklRegion(loc),
    });
    if (viewMode === 'grid') {
      setViewMode('map');
    }
  };

  // Reset filter
  const handleResetFilters = () => {
    setSearch('');
    setSelectedJurusan('ALL');
    setSelectedKota('ALL');
    setSelectedRegion('ALL');
    setSelectedSubRegion('ALL');
    setFilterStatus('ALL');
    setSelectedLocation(null);
  };

  return (
    <div className="w-full flex flex-col gap-3 animate-in fade-in duration-300">
      
      {/* ── HERO HEADER CARD (SEJAJAR PERSIS DENGAN NAVBAR) ── */}
      <PublicPageHeader
        icon={Briefcase}
        title="Peta & Sebaran Tempat PKL"
        description="Sebaran wilayah lokasi mitra industri Praktik Kerja Lapangan (akses publik khusus data lokasi)."
        stats={[
          { label: 'Lokasi Mitra', value: stats.totalDudi, icon: Building2 },
          { label: 'Wilayah Utama', value: stats.kotaCount, icon: MapPin },
          { label: 'Sub-Wilayah', value: stats.subRegionCount, icon: Globe },
          { label: 'Titik GPS', value: stats.terpetakanCount, icon: Navigation },
        ]}
      />

      {/* ── SEBARAN WILAYAH HIRARKI (DAERAH & SUB-DAERAH, PUBLIK HANYA LOKASI) ── */}
      {!loading && !loadError && regionBreakdown.length > 0 && (
        <PklRegionBreakdownPanel
          breakdown={regionBreakdown}
          totalLocations={locations.length}
          selectedRegion={selectedRegion}
          selectedSubRegion={selectedSubRegion}
          isPublic={true}
          onSelectRegion={(region, center) => {
            setSelectedRegion(region);
            setSelectedSubRegion('ALL');
            setSelectedKota('ALL');
            setSelectedLocation(null);
            if (center) {
              setMapCenter(center);
              setMapZoom(region === 'ALL' ? 11 : 12);
            }
          }}
          onSelectSubRegion={(region, subRegion, center) => {
            setSelectedRegion(region);
            setSelectedSubRegion(subRegion);
            setSelectedKota('ALL');
            setSelectedLocation(null);
            if (center) {
              setMapCenter(center);
              setMapZoom(subRegion === 'ALL' ? 12 : 13);
            }
          }}
          onReset={() => {
            setSelectedRegion('ALL');
            setSelectedSubRegion('ALL');
            setSelectedKota('ALL');
            setSelectedLocation(null);
            setMapCenter([-6.2458, 107.0005]);
            setMapZoom(11);
          }}
        />
      )}
      <div className="ui-card flex flex-col gap-3 p-3.5 sm:p-4">
        
        {/* Row 1: Search Bar, Status Tabs & View Mode Toggle */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Search Input with Icon & Clear button */}
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama perusahaan, bidang, keahlian, atau alamat..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-11 pl-10 pr-9 bg-slate-50 border border-slate-200 rounded-[var(--ui-radius-control,12px)] text-xs sm:text-sm font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[var(--ui-primary,#059669)] focus:bg-white focus:ring-3 focus:ring-[var(--ui-primary,#059669)]/10 transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                title="Hapus pencarian"
              >
                <X size={15} strokeWidth={2.5} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
            {/* View Mode Switcher Buttons */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-[var(--ui-radius-control,12px)] shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`flex items-center gap-2 px-3.5 h-9 rounded-[var(--ui-radius-small,8px)] font-bold text-xs uppercase tracking-wider transition-all cursor-pointer border-none ${
                  viewMode === 'map'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                
                <span>Peta</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`flex items-center gap-2 px-3.5 h-9 rounded-[var(--ui-radius-small,8px)] font-bold text-xs uppercase tracking-wider transition-all cursor-pointer border-none ${
                  viewMode === 'grid'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                
                <span>Daftar</span>
              </button>

              {/* Split View on Large Screens */}
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`hidden lg:flex items-center gap-2 px-3.5 h-9 rounded-[var(--ui-radius-small,8px)] font-bold text-xs uppercase tracking-wider transition-all cursor-pointer border-none ${
                  viewMode === 'split'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Tampilkan peta dan daftar sekaligus"
              >
                
                <span>Split</span>
              </button>
            </div>
          </div>

        </div>

        {/* Row 2: Filter Chips (Jurusan & Kota) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          
          <div className="flex items-center gap-1.5 text-xs font-black text-slate-400 uppercase tracking-wider mr-1">
            <Filter size={13} strokeWidth={2.5} />
            <span>Keahlian:</span>
          </div>

          {/* ALL Chip */}
          <button
            type="button"
            onClick={() => setSelectedJurusan('ALL')}
            className={`px-3 py-1 rounded-full font-bold text-xs cursor-pointer transition-all border ${
              selectedJurusan === 'ALL'
                ? 'bg-[var(--ui-primary)] text-white border-[var(--ui-primary)] shadow-2xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Semua
          </button>

          {/* Dynamic Jurusan Chips */}
          {uniqueJurusans.map((j, idx) => {
            const isSelected = selectedJurusan.toLowerCase() === j.toLowerCase();
            const badgeColor = getJurusanColor(j);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedJurusan(isSelected ? 'ALL' : j)}
                className={`px-3 py-1 rounded-full font-bold text-xs cursor-pointer transition-all border flex items-center gap-1.5 ${
                  isSelected
                    ? 'text-white border-transparent shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
                style={isSelected ? { backgroundColor: badgeColor } : {}}
              >
                <span 
                  className="w-1.5 h-1.5 rounded-full" 
                  style={{ backgroundColor: isSelected ? '#ffffff' : badgeColor }}
                />
                <span>{j}</span>
              </button>
            );
          })}

          {/* Kota Selector Dropdown (Menggunakan CustomSelect Resmi Sistem Web) */}
          {uniqueKotas.length > 0 && (
            <div className="ml-auto flex items-center gap-2 w-full sm:w-auto min-w-[210px]">
              <CustomSelect
                value={selectedKota}
                onChange={(val) => {
                  setSelectedKota(val);
                  if (val !== 'ALL') {
                    setSelectedRegion('ALL');
                    setSelectedSubRegion('ALL');
                  }
                }}
                options={[
                  { value: 'ALL', label: `Semua Wilayah (${uniqueKotas.length} Kota)` },
                  ...uniqueKotas.map((kota) => ({ value: kota.toLowerCase(), label: kota }))
                ]}
                placeholder="Pilih Wilayah..."
                searchable={false}
                className="w-full"
              />
            </div>
          )}

          {/* Reset Filters button if any active */}
          {(search || selectedJurusan !== 'ALL' || selectedKota !== 'ALL' || selectedRegion !== 'ALL' || selectedSubRegion !== 'ALL' || filterStatus !== 'ALL') && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer ml-2 border-none bg-transparent"
            >
              
              <span>Reset</span>
            </button>
          )}

        </div>

      </div>

      {/* ── CONTENT DISPLAY: MAP, GRID, OR SPLIT ── */}
      {loading ? (
        <div className="w-full py-24 flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-200 shadow-xs">
          <div className="w-12 h-12 border-3 border-[#3DAA37]/20 border-t-[#3DAA37] rounded-full animate-spin mb-4" />
          <p className="text-sm font-black text-slate-700">Memuat direktori data tempat PKL...</p>
        </div>
      ) : loadError ? (
        <div className="w-full py-20 px-6 flex flex-col items-center justify-center text-center bg-white rounded-3xl border border-rose-200/80 shadow-xs">
          <div className="w-16 h-16 rounded-3xl bg-rose-50 flex items-center justify-center text-rose-500 mb-4 shadow-2xs">
            <Building2 size={32} strokeWidth={1.8} />
          </div>
          <h3 className="text-lg font-black text-slate-800">Gagal Memuat Direktori Tempat PKL</h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mt-1 mb-4 leading-relaxed">
            Koneksi ke server sedang terganggu. Silakan muat ulang untuk menampilkan daftar mitra DUDI.
          </p>
          <button
            type="button"
            onClick={() => setDataVersion(v => v + 1)}
            className="px-5 h-10 rounded-xl bg-[var(--ui-primary)] hover:opacity-90 text-white font-bold text-xs uppercase tracking-wider cursor-pointer border-none shadow-xs"
          >
            Muat Ulang
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="w-full py-20 px-6 flex flex-col items-center justify-center text-center bg-white rounded-3xl border border-slate-200 shadow-xs">
          <div className="w-16 h-16 rounded-3xl bg-slate-100 flex items-center justify-center text-slate-400 mb-4 shadow-2xs">
            <Building2 size={32} strokeWidth={1.8} />
          </div>
          <h3 className="text-lg font-black text-slate-800">Tidak Ditemukan Tempat PKL</h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mt-1 mb-4 leading-relaxed">
            Tidak ada data mitra industri yang sesuai dengan kata kunci pencarian atau filter yang Anda pilih.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-5 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider cursor-pointer border-none shadow-xs"
          >
            Tampilkan Semua Tempat PKL
          </button>
        </div>
      ) : (
        <div className="w-full">
          
          {/* VIEW 1: INTERACTIVE MAP (DEFAULT / MOBILE FRIENDLY) */}
          {(viewMode === 'map' || viewMode === 'split') && (
            <div className={`w-full flex flex-col ${viewMode === 'split' ? 'lg:grid lg:grid-cols-12 gap-6' : ''}`}>
              
              {/* Map Canvas Container */}
              <div className={`w-full relative rounded-3xl overflow-hidden shadow-sm border border-slate-200/80 bg-slate-100 ${
                viewMode === 'split' ? 'lg:col-span-7 h-[500px] lg:h-[680px]' : 'h-[440px] sm:h-[600px] lg:h-[650px]'
              }`}>
                
                {/* Floating Map Status Overlay Header */}
                <div className="absolute top-3 right-3 z-[1000] bg-white/95 backdrop-blur-md px-3.5 py-2 rounded-2xl shadow-md border border-slate-200/80 flex items-center gap-2 pointer-events-auto">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#3DAA37] animate-pulse" />
                  <span className="text-xs font-black text-slate-800">
                    {filteredWithCoords.length} Lokasi Terpetakan
                  </span>
                </div>

                {/* Leaflet Map Container */}
                <MapContainer 
                  center={mapCenter} 
                  zoom={mapZoom} 
                  style={{ height: '100%', width: '100%' }}
                  scrollWheelZoom={true}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  <MapFlyController targetCoord={mapCenter} zoomLevel={mapZoom} viewMode={viewMode} />

                  {/* Marker Pins for all filtered companies (exact GPS + regional estimate fallback) */}
                  {filteredWithCoords.map((loc) => {
                    const lat = loc.mapLat;
                    const lng = loc.mapLng;
                    const isSelected = selectedLocation?.id === loc.id;
                    const color = loc.isEstimatedCoord ? '#D97706' : getJurusanColor(loc.jurusan || loc.bidang);

                    return (
                      <Marker
                        key={loc.id}
                        position={[lat, lng]}
                        icon={createModernIcon(color, isSelected)}
                        eventHandlers={{
                          click: () => {
                            setSelectedLocation(loc);
                            setMapCenter([lat, lng]);
                          }
                        }}
                      >
                        <Popup>
                          <div className="p-1 max-w-[250px] font-sans text-left">
                            <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                              <span 
                                className="inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase text-white"
                                style={{ backgroundColor: getJurusanColor(loc.jurusan || loc.bidang) }}
                              >
                                {loc.bidang || loc.jurusan || 'Mitra PKL'}
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-100 text-slate-700 border border-slate-200/80">
                                {loc.regionInfo?.parentRegion} &bull; {loc.regionInfo?.subRegion}
                              </span>
                            </div>
                            
                            <h4 className="font-black text-sm text-slate-900 leading-tight mb-1">
                              {loc.nama_perusahaan || loc.nama}
                            </h4>
                            
                            <p className="text-[11px] text-slate-500 leading-relaxed mb-1.5">
                              {loc.alamat || extractKota(loc)}
                            </p>

                            {loc.isEstimatedCoord && (
                              <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 rounded-md px-2 py-1 mb-2">
                                Estimasi titik wilayah (koordinat presisi belum diatur)
                              </p>
                            )}

                            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                              <a
                                href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 h-7 rounded-lg text-white font-bold text-[10.5px] uppercase tracking-wider flex items-center justify-center gap-1 no-underline hover:opacity-95 shadow-2xs"
                                style={{ backgroundColor: 'var(--ui-primary, #059669)' }}
                              >
                                <Navigation size={11} />
                                <span>Rute</span>
                              </a>
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>

                {/* Floating Bottom Drawer / Card on Map when a location is tapped */}
                {selectedLocation && (
                  <div className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-auto sm:max-w-md z-[1000] bg-white/95 backdrop-blur-md rounded-2xl p-4 sm:p-5 shadow-xl border border-slate-200/80 animate-in slide-in-from-bottom duration-300">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <span 
                            className="px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase text-white"
                            style={{ backgroundColor: getJurusanColor(selectedLocation.jurusan || selectedLocation.bidang) }}
                          >
                            {selectedLocation.bidang || 'Mitra PKL'}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase border ${
                            selectedLocation.verified || selectedLocation.status === 'aktif'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                              : 'bg-amber-50 text-amber-700 border-amber-200/80'
                          }`}>
                            {selectedLocation.verified || selectedLocation.status === 'aktif' ? 'Terverifikasi' : 'Menunggu'}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500">
                            &bull; {(selectedLocation.regionInfo || classifyPklRegion(selectedLocation)).parentRegion} &bull; {(selectedLocation.regionInfo || classifyPklRegion(selectedLocation)).subRegion}
                          </span>
                        </div>
                        
                        <h3 className="font-black text-sm sm:text-base text-slate-900 leading-snug truncate">
                          {selectedLocation.nama_perusahaan || selectedLocation.nama}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedLocation(null)}
                        className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer border-none shrink-0"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
                      {selectedLocation.alamat}
                    </p>

                    <div className="flex items-center gap-2">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${selectedLocation.mapLat ?? selectedLocation.lat},${selectedLocation.mapLng ?? selectedLocation.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 h-9 rounded-xl text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-xs no-underline active:scale-95 transition-all hover:opacity-95"
                        style={{ backgroundColor: 'var(--ui-primary, #059669)' }}
                      >
                        <Navigation size={13} strokeWidth={2.5} />
                        <span>Buka Petunjuk Arah</span>
                      </a>

                    </div>
                  </div>
                )}

              </div>

              {/* Side List for Split View on Desktop */}
              {viewMode === 'split' && (
                <div className="hidden lg:flex lg:col-span-5 flex-col gap-3 h-[680px] overflow-y-auto pr-1">
                  <div className="text-xs font-black text-slate-400 uppercase tracking-wider px-1">
                    Daftar Tempat PKL ({filtered.length})
                  </div>
                  {filtered.map((loc) => (
                    <PklCardItem 
                      key={loc.id} 
                      loc={loc} 
                      isSelected={selectedLocation?.id === loc.id}
                      onSelect={() => handleFocusLocation(loc)} 
                    />
                  ))}
                </div>
              )}

            </div>
          )}

          {/* VIEW 2: FULL GRID OF BEAUTIFUL COMPANY CARDS */}
          {viewMode === 'grid' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {filtered.map((loc) => (
                <PklCardItem 
                  key={loc.id} 
                  loc={loc} 
                  isSelected={selectedLocation?.id === loc.id}
                  onSelect={() => handleFocusLocation(loc)} 
                />
              ))}
            </div>
          )}

        </div>
      )}

    </div>
  );
}

// ── SUBCOMPONENT: INDIVIDUAL PKL CARD ITEM (RICH AESTHETICS & RESPONSIVE) ──
function PklCardItem({ loc, isSelected, onSelect }) {
  const color = getJurusanColor(loc.jurusan || loc.bidang);
  const coords = resolveLocationMapCoords(loc, 0);
  const lat = coords.lat;
  const lng = coords.lng;
  const hasGps = !coords.isEstimated;
  const isVerified = loc.verified || loc.status === 'aktif';
  const displayKota = extractKota(loc);
  const regionInfo = classifyPklRegion(loc);

  return (
    <div 
      className={`rounded-[var(--ui-radius-card,20px)] p-5 border transition-all duration-300 flex flex-col justify-between select-none ${
        isSelected
          ? 'shadow-md ring-2'
          : 'bg-white hover:bg-slate-50/80 border-slate-200/80 hover:border-slate-300 shadow-xs hover:shadow-md hover:-translate-y-0.5'
      }`}
      style={isSelected ? {
        borderColor: 'var(--ui-primary, #059669)',
        backgroundColor: 'color-mix(in srgb, var(--ui-primary, #3DAA37) 5%, var(--ui-card-bg, #ffffff))',
        boxShadow: '0 4px 14px color-mix(in srgb, var(--ui-primary, #059669) 20%, transparent)'
      } : {}}
    >
      <div>
        {/* Top Badges & Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span 
            className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider truncate max-w-[140px]"
            style={{ 
              backgroundColor: color.startsWith('var(')
                ? `color-mix(in srgb, ${color} 14%, transparent)`
                : `${color}15`,
              color: color
            }}
          >
            {loc.bidang || loc.jurusan || 'Umum'}
          </span>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            {/* Status Badge (Sinkron dengan Admin) */}
            <span className={`px-2 py-0.5 rounded-[var(--ui-radius-pill,999px)] text-[9.5px] font-black uppercase shrink-0 border ${
              isVerified
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                : 'bg-amber-50 text-amber-700 border-amber-200/80'
            }`}>
              {isVerified ? 'Terverifikasi' : 'Menunggu'}
            </span>

            {/* Wilayah Sub-Daerah (Publik: hanya info wilayah tanpa data siswa) */}
            <span className="flex items-center gap-1 text-[10.5px] font-black text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full shrink-0 max-w-[140px] truncate">
              <MapPin size={10} className="text-slate-400 shrink-0" />
              <span className="truncate">{regionInfo.subRegion}</span>
            </span>
          </div>
        </div>

        {/* Company Avatar & Name */}
        <div className="flex items-start gap-3.5 mb-3">
          <div 
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs text-white font-black text-base"
            style={{ backgroundColor: color }}
          >
            <Building2 size={22} strokeWidth={2.2} />
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-black text-base text-slate-900 tracking-tight leading-snug line-clamp-2" title={loc.nama_perusahaan || loc.nama}>
              {loc.nama_perusahaan || loc.nama}
            </h3>
            {loc.jurusan && (
              <p className="text-[11px] font-bold text-slate-400 mt-0.5 truncate">
                Jurusan: <span className="text-slate-600">{loc.jurusan}</span>
              </p>
            )}
          </div>
        </div>

        {/* Address & City */}
        <div className="flex items-start gap-2 text-xs text-slate-500 font-medium mb-3 leading-relaxed">
          <MapPin size={14} className="text-slate-400 shrink-0 mt-0.5" />
          <span className="line-clamp-2">
            {loc.alamat || displayKota}
            {loc.alamat && !loc.alamat.toLowerCase().includes(displayKota.toLowerCase()) ? `, ${displayKota}` : ''}
          </span>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="pt-3 border-t border-slate-100 flex items-center gap-2 mt-2">
        <button
          type="button"
          onClick={onSelect}
          className="flex-1 h-9 rounded-[var(--ui-radius-control,10px)] bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer border-none transition-all active:scale-95 shadow-xs"
        >
          <span>{hasGps ? 'Lihat di Peta' : 'Lihat Estimasi Peta'}</span>
        </button>

        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="h-9 px-3 rounded-[var(--ui-radius-control,10px)] font-extrabold text-xs flex items-center justify-center gap-1 no-underline active:scale-95 transition-all shadow-2xs border"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--ui-primary, #3DAA37) 10%, var(--ui-card-bg, #ffffff))',
            borderColor: 'color-mix(in srgb, var(--ui-primary, #059669) 20%, transparent)',
            color: 'var(--ui-primary, #059669)'
          }}
          title="Buka rute di Google Maps"
        >
          <Navigation size={13} strokeWidth={2.4} />
          <span className="hidden sm:inline">Rute</span>
        </a>


        {loc.website && (
          <a
            href={loc.website.startsWith('http') ? loc.website : `https://${loc.website}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-9 h-9 rounded-[var(--ui-radius-control,10px)] bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center no-underline shrink-0 active:scale-95 transition-all"
            title="Kunjungi Website"
          >
            <Globe size={14} strokeWidth={2.2} />
          </a>
        )}
      </div>
    </div>
  );
}
