import React, { useState, useEffect, useMemo } from 'react';
import { getSchoolDate } from '../../../utils/schoolDate.js';
import { Users, Clock, Building, FileBarChart2, MapIcon, CheckCircle2, AlertTriangle, GraduationCap, LayoutDashboard, Briefcase, UserCheck, FileSpreadsheet, Printer } from '../../../components/ui/publicIconComponents.js';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { PageHeader } from '../../../components/monitoring/ui/index.js';
import { Button } from '../../../components/ui.jsx';
import PklRegionBreakdownPanel from '../../../components/monitoring/ui/PklRegionBreakdownPanel.jsx';
import { openPrintDocument } from '../../../utils/pklDocuments.js';
import {
  classifyPklRegion,
  resolveLocationMapCoords,
  buildPklRegionBreakdown,
  hasExactLocationCoords,
} from '../../../utils/pklRegionBreakdown.js';

// Leaflet default icon fix
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

// Custom colored leaflet marker icon
const createCustomIcon = (color = '#059669') => {
  return L.divIcon({
    className: 'custom-leaflet-marker',
    html: `
      <div style="
        background-color: ${color};
        width: 32px;
        height: 32px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
        border: 3px solid white;
        box-shadow: 0 4px 12px rgba(0,0,0,0.25);
      ">
        <div style="
          width: 10px;
          height: 10px;
          background: white;
          border-radius: 50%;
          transform: rotate(45deg);
        "></div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
};

const getToken = () => {
  try {
    const raw = sessionStorage.getItem("school_schedule_session_v1") || localStorage.getItem("school_schedule_session_v1");
    return raw ? JSON.parse(raw)?.sessionId || null : null;
  } catch {
    return null;
  }
};

// Component to handle dynamic map recentering
function ChangeMapView({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.flyTo(center, zoom || 11, { duration: 1.2 });
    }
  }, [center, zoom, map]);
  return null;
}

export default function DashboardPKL({ activeTab = 'pkl_dashboard', setActiveTab }) {
  const [stats, setStats] = useState({
    totalSiswa: 0,
    totalPerusahaan: 0,
    totalGuru: 0,
    totalKuota: 0,
    kuotaTerisi: 0,
    jurnalPending: [],
    byMajor: {},
    byLocation: []
  });
  
  const [journals, setJournals] = useState([]);
  const [locations, setLocations] = useState([]);
  const [pklSettings, setPklSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [exportingRegions, setExportingRegions] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  
  // UI Controls
  const [selectedRegion, setSelectedRegion] = useState('ALL');
  const [selectedSubRegion, setSelectedSubRegion] = useState('ALL');
  const [focusCoord, setFocusCoord] = useState(null);
  const [viewMode, setViewMode] = useState('map'); // 'map' | 'list'
  const [activeSideTab, setActiveSideTab] = useState('journals'); // 'journals' | 'majors'

  const fetchData = () => {
    const token = getToken();
    setLoading(true);
    setError(null);

    const headers = token ? { 'X-Session-Id': `${token}` } : {};
    Promise.all([
      fetch("/api/pkl/dashboard-stats", { headers }).then(r => r.json()).catch(() => ({ ok: false })),
      fetch("/api/pkl/logbooks?limit=500", { headers }).then(r => r.json()).catch(() => ({ ok: false, data: [] })),
      fetch("/api/pkl/locations", { headers }).then(r => r.json()).catch(() => ({ ok: false, data: [] })),
      fetch("/api/settings/pkl", { headers }).then(r => r.json()).catch(() => ({ ok: false })),
    ]).then(([statsData, journalsData, locData, settingsData]) => {
      if (statsData?.ok) setStats(statsData.data || {});
      else setError("Gagal memuat statistik PKL dari server.");
      
      if (journalsData?.ok) setJournals(Array.isArray(journalsData.data) ? journalsData.data : []);
      if (locData?.ok) setLocations(Array.isArray(locData.data) ? locData.data : []);
      if (settingsData?.ok && settingsData.data) setPklSettings(settingsData.data);
      
      setLastUpdated(new Date());
      setLoading(false);
    }).catch(err => {
      console.error("[DashboardPKL]", err);
      setError("Koneksi ke server gagal.");
      setLoading(false);
    });
  };

  useEffect(() => { fetchData(); }, []);

  // Sertakan semua lokasi aktif/terverifikasi maupun lokasi yang memiliki siswa PKL
  const visibleLocations = useMemo(() => {
    return locations.filter((loc) => {
      const placed = Number(loc?.placed_count || 0);
      const isVerifiedActive = Boolean(loc?.verified) && String(loc?.status || '').toLowerCase() === 'aktif';
      return isVerifiedActive || placed > 0;
    });
  }, [locations]);

  const regionBreakdown = useMemo(() => buildPklRegionBreakdown(visibleLocations), [visibleLocations]);

  const listedLocations = useMemo(() => {
    return visibleLocations.filter((loc) => {
      const info = classifyPklRegion(loc);
      if (selectedRegion !== 'ALL' && info.parentRegion !== selectedRegion) return false;
      if (selectedSubRegion !== 'ALL' && info.subRegion !== selectedSubRegion) return false;
      return true;
    });
  }, [visibleLocations, selectedRegion, selectedSubRegion]);

  // Semua lokasi PKL dipetakan (GPS presisi + fallback estimasi wilayah bila GPS belum diatur)
  const filteredLocations = useMemo(() =>
    listedLocations.map((loc, idx) => {
      const coords = resolveLocationMapCoords(loc, idx);
      const regionInfo = classifyPklRegion(loc);
      return {
        ...loc,
        mapLat: coords.lat,
        mapLng: coords.lng,
        isEstimatedCoord: coords.isEstimated,
        regionInfo,
      };
    }), [listedLocations]);

  const exactGpsCount = useMemo(
    () => listedLocations.filter(hasExactLocationCoords).length,
    [listedLocations]
  );

  // Dynamic map center based on selected region or filtered locations
  const mapCenter = useMemo(() => {
    if (focusCoord && focusCoord[0] && focusCoord[1]) return focusCoord;
    if (filteredLocations.length === 0) return [-6.2618, 107.0005]; // Default to Bekasi / Tambun
    const avgLat = filteredLocations.reduce((s, l) => s + Number(l.mapLat), 0) / filteredLocations.length;
    const avgLng = filteredLocations.reduce((s, l) => s + Number(l.mapLng), 0) / filteredLocations.length;
    return Number.isFinite(avgLat) && Number.isFinite(avgLng) ? [avgLat, avgLng] : [-6.2618, 107.0005];
  }, [filteredLocations, focusCoord]);

  // Actual pending logbooks count (never miscounts approved journals as pending!)
  const actualPendingCount = useMemo(() => {
    const fromFullList = journals.filter(j => j.status === 'pending').length;
    if (journals.length > 0) return fromFullList;
    return Array.isArray(stats?.jurnalPending) ? stats.jurnalPending.length : 0;
  }, [stats, journals]);

  // Feed items: pending logbooks first, fallback to recent journals for activity display
  const pendingJurnals = useMemo(() => {
    if (stats?.jurnalPending && stats.jurnalPending.length > 0) return stats.jurnalPending;
    const pendingList = journals.filter(j => j.status === 'pending');
    if (pendingList.length > 0) return pendingList.slice(0, 10);
    return journals.slice(0, 8);
  }, [stats, journals]);

  // Major distribution data directly from database
  const majorDistribution = useMemo(() => {
    if (stats?.byMajor && typeof stats.byMajor === 'object') {
      return stats.byMajor;
    }
    return {};
  }, [stats]);

  const totalPlacedCount = useMemo(() => {
    return Object.values(majorDistribution).reduce((a, b) => a + Number(b), 0);
  }, [majorDistribution]);

  const escapeHtml = (v) => String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const handleExportRegionalExcel = async () => {
    if (exportingRegions || regionBreakdown.length === 0) return;
    setExportingRegions(true);
    try {
      const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
        import('exceljs'),
        import('file-saver'),
      ]);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Kurmon Hubin PKL';
      workbook.created = new Date();

      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };

      // Sheet 1: Ringkasan Sebaran Wilayah & Sub-Wilayah
      const wsSummary = workbook.addWorksheet('Sebaran Wilayah');
      wsSummary.columns = [
        { header: 'Wilayah Induk', key: 'parent', width: 20 },
        { header: 'Sub-Wilayah', key: 'sub', width: 26 },
        { header: 'Jumlah Lokasi', key: 'locs', width: 15 },
        { header: 'GPS Presisi', key: 'exact', width: 14 },
        { header: 'Estimasi Wilayah', key: 'est', width: 18 },
        { header: 'Siswa Ditempatkan', key: 'students', width: 18 },
      ];
      wsSummary.getRow(1).eachCell((cell) => {
        cell.fill = headerFill;
        cell.font = headerFont;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
      regionBreakdown.forEach((group) => {
        (group.subRegions || []).forEach((sub) => {
          wsSummary.addRow({
            parent: group.region,
            sub: sub.subRegion,
            locs: sub.locationCount,
            exact: sub.exactGpsCount,
            est: sub.estimatedGpsCount,
            students: sub.studentCount,
          });
        });
      });

      // Sheet 2: Detail Lokasi PKL
      const wsDetail = workbook.addWorksheet('Detail Lokasi PKL');
      wsDetail.columns = [
        { header: 'No', key: 'no', width: 6 },
        { header: 'Nama Perusahaan', key: 'nama', width: 34 },
        { header: 'Wilayah Induk', key: 'parent', width: 18 },
        { header: 'Sub-Wilayah', key: 'sub', width: 22 },
        { header: 'Alamat', key: 'alamat', width: 42 },
        { header: 'Jurusan', key: 'jurusan', width: 18 },
        { header: 'Siswa Terisi', key: 'terisi', width: 14 },
        { header: 'Kuota', key: 'kuota', width: 10 },
        { header: 'Status GPS', key: 'gps', width: 18 },
      ];
      wsDetail.getRow(1).eachCell((cell) => {
        cell.fill = headerFill;
        cell.font = headerFont;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
      visibleLocations.forEach((loc, idx) => {
        const info = classifyPklRegion(loc);
        wsDetail.addRow({
          no: idx + 1,
          nama: loc.nama_perusahaan || loc.name || '-',
          parent: info.parentRegion,
          sub: info.subRegion,
          alamat: loc.alamat || loc.kota || '-',
          jurusan: loc.jurusan || 'Umum',
          terisi: Number(loc.placed_count || 0),
          kuota: Number(loc.kuota || 0),
          gps: hasExactLocationCoords(loc) ? 'GPS Presisi' : 'Estimasi Wilayah',
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `Sebaran-Wilayah-PKL-${getSchoolDate()}.xlsx`
      );
    } catch (err) {
      console.error('[DashboardPKL] Export regional error:', err);
    } finally {
      setExportingRegions(false);
    }
  };

  const handlePrintRegionalRecap = async () => {
    const todayId = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const rowsHtml = regionBreakdown.flatMap((group) =>
      (group.subRegions || []).map((sub, idx) => `<tr>
        <td>${idx === 0 ? `<strong>${escapeHtml(group.region)}</strong> (${group.locationCount} lokasi)` : ''}</td>
        <td>${escapeHtml(sub.subRegion)}</td>
        <td style="text-align:center">${sub.locationCount}</td>
        <td style="text-align:center">${sub.exactGpsCount}</td>
        <td style="text-align:center">${sub.estimatedGpsCount}</td>
        <td style="text-align:center"><strong>${sub.studentCount}</strong></td>
      </tr>`)
    ).join('');
    const html = `<!doctype html><html lang="id"><head><meta charset="utf-8" /><title>Sebaran Wilayah Lokasi PKL</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 20px; color: #0f172a; font-size: 11px; }
        h1 { margin: 0 0 4px; font-size: 16px; }
        p { margin: 0 0 14px; color: #475569; font-size: 11px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
        th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 10px; }
        @media print { body { padding: 0; } }
      </style>
    </head><body>
      <h1>Rekap Sebaran Wilayah Lokasi PKL</h1>
      <p>Dicetak pada ${escapeHtml(todayId)} &bull; Total ${visibleLocations.length} lokasi di ${regionBreakdown.length} wilayah utama</p>
      <table>
        <thead><tr><th>Wilayah Induk</th><th>Sub-Wilayah</th><th>Lokasi</th><th>GPS Presisi</th><th>Estimasi</th><th>Siswa</th></tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center">Belum ada data lokasi PKL.</td></tr>'}</tbody>
      </table>
    </body></html>`;
    await openPrintDocument(html);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[380px] bg-white rounded-[var(--ui-radius-card)] border border-[var(--ui-border-muted)] p-8 shadow-[var(--ui-shadow-card)] gap-3">
        <div className="animate-spin h-9 w-9 border-4 border-[var(--ui-primary)] border-t-transparent rounded-full" />
        <p className="text-sm font-bold text-slate-700">Memuat Dashboard PKL...</p>
        <p className="text-xs text-slate-400">Menyinkronkan data mitra DUDI, siswa, dan logbook</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[350px] bg-white rounded-[var(--ui-radius-card)] border border-[var(--ui-border-muted)] p-8 shadow-[var(--ui-shadow-card)] text-center gap-3">
        <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-500">
          <AlertTriangle size={24} />
        </div>
        <h3 className="text-sm font-bold text-slate-800">Gagal Memuat Data PKL</h3>
        <p className="text-xs text-slate-500 max-w-sm">{error}</p>
        <Button variant="outline" size="sm" onClick={fetchData} className="mt-2 flex items-center gap-1.5">
          Coba Muat Ulang
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in w-full pb-8">
      {pklSettings.endDate && String(pklSettings.endDate).slice(0, 10) < getSchoolDate() && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Periode PKL berakhir pada {String(pklSettings.endDate).slice(0, 10)}.
        </p>
      )}
      {/* Header */}
      <PageHeader
        icon={FileBarChart2}
        title="Dashboard PKL"
        description="Monitoring sebaran penempatan Praktek Kerja Lapangan dan aktivitas logbook siswa secara real-time."
        tabs={[
          { id: 'pkl_dashboard', label: 'Dashboard Monitoring', icon: LayoutDashboard },
          { id: 'pkl_data_siswa', label: 'Data Siswa PKL', icon: Users },
          { id: 'pkl_data_perusahaan', label: 'Data Perusahaan (DUDI)', icon: Briefcase },
          { id: 'pkl_penugasan', label: 'Penugasan Guru', icon: UserCheck },
        ]}
        activeTab={activeTab || 'pkl_dashboard'}
        onTabChange={setActiveTab}
        rightContent={
          <div className="flex flex-wrap items-center gap-2">
            {lastUpdated && (
              <span className="text-[11px] font-semibold text-slate-400 hidden lg:inline-block">
                Diperbarui: <strong className="text-slate-600">{lastUpdated.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB</strong>
              </span>
            )}
            {regionBreakdown.length > 0 && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportingRegions}
                  onClick={handleExportRegionalExcel}
                  className="flex items-center gap-1.5 font-bold text-emerald-700 border-emerald-200/80 bg-emerald-50 hover:bg-emerald-100"
                >
                  <FileSpreadsheet size={13} />
                  <span>{exportingRegions ? 'Mengekspor...' : 'Ekspor Sebaran'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintRegionalRecap}
                  className="flex items-center gap-1.5 font-bold text-indigo-700 border-indigo-200/80 bg-indigo-50 hover:bg-indigo-100"
                >
                  <Printer size={13} />
                  <span>Cetak Sebaran</span>
                </Button>
              </>
            )}
            <Button 
              variant="outline" 
              size="sm" 
              onClick={fetchData} 
              className="flex items-center gap-1.5 font-bold"
            >
              Refresh Data
            </Button>
          </div>
        }
      />

      {stats.pendingActions && (
        <section aria-labelledby="pkl-pending-title">
          <h2 id="pkl-pending-title" className="mb-2 font-bold text-[var(--ui-text)]">Tindakan PKL Tertunda</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              ['surat', 'Surat pengantar', 'pkl_administrasi'],
              ['jurnal', 'Validasi jurnal', 'pkl_jurnal'],
              ['mutasi', 'Permohonan mutasi', 'pkl_administrasi'],
            ].map(([key, label, tab]) => (
              <a
                key={key}
                href={`/dashboard?pklReview=${key}#${tab}`}
                onClick={event => {
                  if (!setActiveTab || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  setActiveTab(tab, { pklReview: key });
                }}
                className="flex items-center justify-between gap-3 rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] bg-[var(--ui-surface)] p-3 text-sm font-semibold text-[var(--ui-text)] hover:underline"
              >
                {label}
                <span className="tabular-nums">{stats.pendingActions[key]}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* 4 Premium KPI Stat Cards (2x2 on Mobile, 4x1 on Desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Card 1: Mitra DUDI */}
        <div className="ui-card bg-white rounded-[var(--ui-radius-card)] p-3 sm:p-5 border border-slate-200/80 flex flex-col justify-between overflow-hidden group">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-indigo-600 block mb-0.5 truncate">
                Mitra DUDI
              </span>
              <div className="flex items-baseline gap-1 sm:gap-2">
                <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight">
                  {stats.totalPerusahaan !== undefined ? stats.totalPerusahaan : locations.length}
                </h3>
                <span className="text-[10px] sm:text-xs font-bold text-slate-400">Industri</span>
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/60 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-all">
              <Building size={18} strokeWidth={2.5} className="sm:w-[22px] sm:h-[22px]" />
            </div>
          </div>
          <div className="mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px]">
            <span className="font-bold text-indigo-700 bg-indigo-50 px-1.5 sm:px-2 py-0.5 rounded-md border border-indigo-200/60 truncate">
              {stats.totalKuota || 0} Kuota
            </span>
            <span className="font-bold text-slate-400 hidden sm:inline">
              {exactGpsCount} Titik GPS
            </span>
          </div>
        </div>

        {/* Card 2: Siswa PKL Aktif */}
        <div className="ui-card bg-white rounded-[var(--ui-radius-card)] p-3 sm:p-5 border border-slate-200/80 flex flex-col justify-between overflow-hidden group">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-600 block mb-0.5 truncate">
                Siswa Aktif
              </span>
              <div className="flex items-baseline gap-1 sm:gap-2">
                <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight">
                  {stats.totalSiswa || totalPlacedCount || 0}
                </h3>
                <span className="text-[10px] sm:text-xs font-bold text-slate-400">Siswa</span>
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-all">
              <Users size={18} strokeWidth={2.5} className="sm:w-[22px] sm:h-[22px]" />
            </div>
          </div>
          <div className="mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px]">
            <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded-md border border-emerald-200/60 truncate">
              Kelas {pklSettings?.eligibleClass || 'XII'}
            </span>
            <span className="font-bold text-slate-400 hidden sm:inline">
              {Object.keys(majorDistribution).filter(k => Number(majorDistribution[k]) > 0).length} Konsentrasi
            </span>
          </div>
        </div>

        {/* Card 3: Guru Pembimbing */}
        <div className="ui-card bg-white rounded-[var(--ui-radius-card)] p-3 sm:p-5 border border-slate-200/80 flex flex-col justify-between overflow-hidden group">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-indigo-600 block mb-0.5 truncate">
                Guru Pembimbing
              </span>
              <div className="flex items-baseline gap-1 sm:gap-2">
                <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight">
                  {stats.totalGuru || 0}
                </h3>
                <span className="text-[10px] sm:text-xs font-bold text-slate-400">Guru</span>
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/60 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-all">
              <GraduationCap size={18} strokeWidth={2.5} className="sm:w-[22px] sm:h-[22px]" />
            </div>
          </div>
          <div className="mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px]">
            <span className="font-bold text-indigo-700 bg-indigo-50 px-1.5 sm:px-2 py-0.5 rounded-md border border-indigo-200/60 truncate">
              Monitoring
            </span>
            <span className="font-bold text-slate-400 hidden sm:inline">
              Terverifikasi
            </span>
          </div>
        </div>

        {/* Card 4: Jurnal & Validasi */}
        <div className="ui-card bg-white rounded-[var(--ui-radius-card)] p-3 sm:p-5 border border-slate-200/80 flex flex-col justify-between overflow-hidden group">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[9px] sm:text-[11px] font-black uppercase tracking-wider text-amber-600 block mb-0.5 truncate">
                Jurnal PKL
              </span>
              <div className="flex items-baseline gap-1 sm:gap-2">
                <h3 className="text-xl sm:text-3xl font-black text-slate-800 tracking-tight">
                  {actualPendingCount}
                </h3>
                <span className="text-[10px] sm:text-xs font-bold text-slate-400">Pending</span>
              </div>
            </div>
            <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-lg bg-amber-50 text-amber-600 border border-amber-200/60 flex items-center justify-center shrink-0 group-hover:bg-amber-500 group-hover:text-white transition-all">
              <Clock size={18} strokeWidth={2.5} className="sm:w-[22px] sm:h-[22px]" />
            </div>
          </div>
          <div className="mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] sm:text-[11px]">
            <span className={`font-bold px-1.5 sm:px-2 py-0.5 rounded-md border truncate ${
              actualPendingCount > 0
                ? 'text-amber-700 bg-amber-50 border-amber-200/60'
                : 'text-emerald-700 bg-emerald-50 border-emerald-200/60'
            }`}>
              {actualPendingCount > 0 ? `${actualPendingCount} Review` : 'Semua Valid'}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab && setActiveTab('pkl_jurnal')}
              className="font-bold text-slate-500 hover:text-[var(--ui-primary)] hidden sm:inline bg-transparent border-none cursor-pointer"
            >
              Lihat &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* Regional Hierarchy Breakdown Panel (Daerah & Sub-Daerah) */}
      <PklRegionBreakdownPanel
        breakdown={regionBreakdown}
        totalLocations={visibleLocations.length}
        selectedRegion={selectedRegion}
        selectedSubRegion={selectedSubRegion}
        isPublic={false}
        compact={true}
        onSelectRegion={(region, center) => {
          setSelectedRegion(region);
          setSelectedSubRegion('ALL');
          setFocusCoord(region === 'ALL' ? null : center);
        }}
        onSelectSubRegion={(region, subRegion, center) => {
          setSelectedRegion(region);
          setSelectedSubRegion(subRegion);
          setFocusCoord(center || null);
        }}
        onReset={() => {
          setSelectedRegion('ALL');
          setSelectedSubRegion('ALL');
          setFocusCoord(null);
        }}
      />

      {/* Main Grid: Interactive Map & Live Activity Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        
        {/* Left Column (2/3): Interactive Leaflet Map & DUDI Directory */}
        <div className="ui-card xl:col-span-2 bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 overflow-hidden flex flex-col h-[520px]">
          {/* Map Controls Header */}
          <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--ui-border-muted)] bg-[var(--ui-surface-muted)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/60 flex items-center justify-center shrink-0">
                <MapIcon size={16} strokeWidth={2.5} />
              </div>
              <div>
                <h3 className="font-black text-slate-800 text-xs sm:text-sm tracking-tight">Pemetaan Sebaran Lokasi DUDI</h3>
                <p className="text-[10px] text-slate-400 font-medium">Titik kemitraan industri &amp; penempatan siswa PKL</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Active Region Label */}
              <span className="text-[10.5px] font-bold text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-[var(--ui-border-soft)]">
                {selectedSubRegion !== 'ALL'
                  ? `${selectedRegion} • ${selectedSubRegion}`
                  : selectedRegion !== 'ALL'
                    ? selectedRegion
                    : `Semua Wilayah (${regionBreakdown.length})`}
              </span>

              {/* View Toggle */}
              <div className="flex items-center gap-1 p-0.5 bg-white rounded-lg border border-[var(--ui-border-soft)]">
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer border-none flex items-center gap-1 ${
                    viewMode === 'map'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-500 hover:text-slate-800 bg-transparent'
                  }`}
                >
                  Peta
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer border-none flex items-center gap-1 ${
                    viewMode === 'list'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-500 hover:text-slate-800 bg-transparent'
                  }`}
                >
                  List
                </button>
              </div>
            </div>
          </div>

          {/* Map / List View Body */}
          <div className="flex-1 w-full relative z-0 overflow-hidden bg-slate-50">
            {viewMode === 'map' ? (
              filteredLocations.length > 0 ? (
                <MapContainer 
                  center={mapCenter} 
                  zoom={11} 
                  scrollWheelZoom={true} 
                  className="w-full h-full" 
                  style={{ zIndex: 0 }}
                >
                  <ChangeMapView center={mapCenter} zoom={selectedSubRegion !== 'ALL' ? 13 : selectedRegion !== 'ALL' ? 12 : 11} />
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  {filteredLocations.map(loc => {
                    const latNum = loc.mapLat;
                    const lngNum = loc.mapLng;
                    if (isNaN(latNum) || isNaN(lngNum)) return null;

                    return (
                      <Marker 
                        key={loc.id} 
                        position={[latNum, lngNum]}
                        icon={createCustomIcon(loc.isEstimatedCoord ? '#D97706' : '#059669')}
                      >
                        <Popup>
                          <div className="p-2 min-w-[220px] text-slate-800 font-sans">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60">
                                {loc.bidang || "Mitra Industri PKL"}
                              </span>
                              <span className="text-[9px] font-black text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/70">
                                {loc.regionInfo?.parentRegion} &bull; {loc.regionInfo?.subRegion}
                              </span>
                            </div>
                            <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm mb-1 leading-snug">
                              {loc.nama_perusahaan || loc.name}
                            </h4>
                            <p className="text-[11px] text-slate-500 leading-relaxed mb-2 font-medium">
                              {loc.alamat || loc.kota || "Kawasan Industri"}
                            </p>
                            {loc.isEstimatedCoord && (
                              <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 rounded px-2 py-1 mb-2">
                                Estimasi wilayah (koordinat GPS belum diisi)
                              </p>
                            )}
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px]">
                              {loc.jurusan && (
                                <span className="font-black text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200/60">
                                  {loc.jurusan}
                                </span>
                              )}
                              <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60">
                                Terisi: {Number(loc.placed_count || 0)} / {loc.kuota ?? 0} Siswa
                              </span>
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>
              ) : (
                <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-400 p-6 text-center">
                  <MapIcon size={36} className="opacity-30" />
                  <p className="text-xs font-bold text-slate-600">Tidak ada titik lokasi pada filter ini</p>
                  <p className="text-[11px] text-slate-400 max-w-xs">Coba pilih &quot;Semua&quot; untuk menampilkan seluruh sebaran DUDI.</p>
                </div>
              )
            ) : (
              <div className="h-full overflow-y-auto custom-scrollbar divide-y divide-[var(--ui-border-muted)] p-2">
                {!listedLocations.length && <p className="p-4 text-sm text-slate-600">Tidak ada mitra pada filter ini.</p>}
                {listedLocations.map(loc => (
                  <div key={loc.id} className="p-3 bg-white hover:bg-[var(--ui-surface-muted)] rounded-[var(--ui-radius-control)] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-transparent hover:border-[var(--ui-border-soft)] mb-1">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-black text-slate-800 truncate">{loc.nama_perusahaan}</h4>
                        {loc.jurusan && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded border border-indigo-200/60 uppercase">
                            {loc.jurusan}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">{loc.alamat || loc.kota || '-'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-[var(--ui-radius-pill)] border border-emerald-200/60">
                        Kuota: {loc.kuota ?? 0} Siswa
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Map Bar Summary */}
          <div className="px-4 py-2.5 bg-[var(--ui-surface-muted)] border-t border-[var(--ui-border-muted)] flex items-center justify-between text-[11px] font-semibold text-slate-500 shrink-0">
            <span>
              <strong>{filteredLocations.length}</strong> lokasi ditampilkan di peta (<strong>{exactGpsCount}</strong> GPS presisi{filteredLocations.length - exactGpsCount > 0 ? `, ${filteredLocations.length - exactGpsCount} estimasi wilayah` : ''})
            </span>
            <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-[var(--ui-radius-pill)] border border-emerald-200/60 hidden sm:inline-block">
              Semua Tempat PKL Terpetakan
            </span>
          </div>
        </div>

        {/* Right Column (1/3): Real-time Logbook Feed & Major Statistics */}
        <div className="ui-card bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-[var(--ui-shadow-card)] flex flex-col h-[520px] overflow-hidden">
          {/* Header Segmented Tabs */}
          <div className="px-4 py-3.5 border-b border-[var(--ui-border-muted)] bg-[var(--ui-surface-muted)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1 p-1 bg-white rounded-[var(--ui-radius-control)] border border-[var(--ui-border-soft)] shadow-xs w-full">
              <button
                type="button"
                onClick={() => setActiveSideTab('journals')}
                className={`flex-1 py-1.5 px-2 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                  activeSideTab === 'journals'
                    ? 'bg-[var(--ui-primary)] text-white border-transparent shadow-xs'
                    : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                }`}
              >
                
                <span>Aktivitas Jurnal</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSideTab('majors')}
                className={`flex-1 py-1.5 px-2 rounded-[var(--ui-radius-small)] text-xs font-black transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                  activeSideTab === 'majors'
                    ? 'bg-[var(--ui-primary)] text-white border-transparent shadow-xs'
                    : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
                }`}
              >
                
                <span>Sebaran Jurusan</span>
              </button>
            </div>
          </div>

          {/* Body Feed */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-3.5 space-y-2.5">
            {activeSideTab === 'journals' ? (
              pendingJurnals.length > 0 ? (
                pendingJurnals.map((j, idx) => (
                  <div 
                    key={j.id || idx}
                    className="p-3 bg-[var(--ui-surface-muted)] hover:bg-white rounded-[var(--ui-radius-card)] border border-[var(--ui-border-muted)] hover:border-[var(--ui-border-soft)] hover:shadow-xs transition-all duration-200 flex flex-col gap-1.5 group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center justify-center shrink-0">
                          {j.student_name ? j.student_name.charAt(0).toUpperCase() : 'S'}
                        </span>
                        <p className="text-xs font-black text-slate-800 truncate group-hover:text-[var(--ui-primary)] transition-colors">
                          {j.student_name || j.student_nis || "Siswa PKL"}
                        </p>
                      </div>
                      <span className={`text-[9px] font-black px-2 py-0.5 rounded-[var(--ui-radius-pill)] border uppercase shrink-0 ${
                        j.status === 'pending'
                          ? 'bg-amber-50 text-amber-700 border-amber-200/60'
                          : j.status === 'revision'
                            ? 'bg-rose-50 text-rose-700 border-rose-200/60'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                      }`}>
                        {j.status === 'pending' ? 'Perlu Review' : j.status === 'revision' ? 'Perlu Revisi' : 'Tervalidasi'}
                      </span>
                    </div>

                    <p className="text-[11px] font-medium text-slate-600 line-clamp-2 leading-relaxed bg-white/70 p-2 rounded-[var(--ui-radius-small)] border border-slate-100">
                      {j.kegiatan || j.activity || "Melakukan aktivitas teknis harian di industri."}
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold pt-1">
                      <span>{j.class_name ? `Kelas: ${j.class_name}` : 'Siswa DUDI'}</span>
                      <span>{j.created_at ? new Date(j.created_at).toLocaleDateString("id-ID", { day: 'numeric', month: 'short' }) : 'Hari ini'}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center gap-2.5 p-6">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shadow-xs">
                    <CheckCircle2 size={24} strokeWidth={2.5} />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-700">Semua Jurnal Tervalidasi</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed max-w-[200px] mx-auto">
                      Seluruh logbook aktivitas harian siswa PKL telah direview oleh guru pembimbing.
                    </p>
                  </div>
                </div>
              )
            ) : (
              /* Sebaran Jurusan Progress Bars */
              <div className="space-y-3.5 pt-1">
                <div className="p-3 bg-[var(--ui-surface-muted)] rounded-[var(--ui-radius-control)] border border-[var(--ui-border-muted)]">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Total Penempatan</span>
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-xl font-black text-slate-800">{totalPlacedCount} Siswa</h3>
                    <span className="text-xs font-bold text-emerald-600">100% Tersebar</span>
                  </div>
                </div>

                <div className="space-y-3">
                  {[
                    { key: 'TKJ', label: 'Teknik Komputer & Jaringan (TKJ)', count: majorDistribution.TKJ || 0, color: 'bg-indigo-500' },
                    { key: 'TKR', label: 'Teknik Kendaraan Ringan (TKR)', count: majorDistribution.TKR || 0, color: 'bg-orange-500' },
                    { key: 'MP', label: 'Manajemen Perkantoran (MPLB)', count: majorDistribution.MP || 0, color: 'bg-emerald-500' },
                    { key: 'AKL', label: 'Akuntansi & Keuangan (AKL)', count: majorDistribution.AKL || 0, color: 'bg-pink-500' },
                    ...(Number(majorDistribution.RPL || 0) > 0 ? [{ key: 'RPL', label: 'Rekayasa Perangkat Lunak (RPL)', count: majorDistribution.RPL, color: 'bg-cyan-500' }] : []),
                    ...(Number(majorDistribution.Lainnya || 0) > 0 ? [{ key: 'Lainnya', label: 'Konsentrasi Lainnya', count: majorDistribution.Lainnya, color: 'bg-slate-500' }] : [])
                  ].map(item => {
                    const percent = totalPlacedCount > 0 ? Math.round((item.count / totalPlacedCount) * 100) : 0;
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-700 text-[11px] truncate">{item.label}</span>
                          <span className="text-slate-500 text-[11px] shrink-0">{item.count} Siswa ({percent}%)</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div 
                            className={`h-full rounded-full ${item.color} transition-all duration-500`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Side Footer */}
          <div className="px-4 py-2.5 bg-[var(--ui-surface-muted)] border-t border-[var(--ui-border-muted)] flex items-center justify-between text-[11px] font-semibold text-slate-500 shrink-0">
            <span>Sinkronisasi Pembimbing PKL</span>
            <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-[var(--ui-radius-pill)] border border-emerald-200/60">
              Aktif
            </span>
          </div>
        </div>

      </div>
    </div>
  );
}
