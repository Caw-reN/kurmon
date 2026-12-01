import React, { useMemo, useState, useEffect } from 'react';
import {
  Trophy, Award, Medal, Clock, CheckCircle2, Search,
  FileSpreadsheet, Users, Calendar, ChevronRight, Sparkles
} from 'lucide-react';
import { PaginationControls } from '../../ui/PaginationControls.jsx';

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

/**
 * Mengubah string jam masuk (HH:MM atau HH:MM:SS) menjadi total detik sejak 00:00.
 * Mengembalikan null jika bukan waktu scan masuk yang valid.
 */
function parseCheckInSeconds(rawIn) {
  if (!rawIn) return null;
  const trimmed = String(rawIn).trim();
  if (!trimmed || /^(Libur|Alpa|Izin|Sakit|Mutasi|PKL|Pra-?PKL|-)$/i.test(trimmed)) {
    return null;
  }
  const match = trimmed.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/);
  if (!match) return null;
  const hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  const ss = match[3] ? parseInt(match[3], 10) : 0;
  if (
    Number.isNaN(hh) || Number.isNaN(mm) || Number.isNaN(ss) ||
    hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59
  ) {
    return null;
  }
  if (hh === 0 && mm === 0 && ss === 0) return null;
  return hh * 3600 + mm * 60 + ss;
}

function formatSecondsToHHMM(totalSec) {
  if (totalSec === null || totalSec === undefined || Number.isNaN(totalSec)) return "--:--";
  const rounded = Math.round(totalSec);
  const hh = Math.floor(rounded / 3600);
  const mm = Math.floor((rounded % 3600) / 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function isWeekdayInMonth(year, month, dayNum) {
  if (!year || !month || !dayNum || Number.isNaN(dayNum)) return false;
  const dateObj = new Date(Number(year), Number(month) - 1, Number(dayNum));
  if (
    dateObj.getFullYear() !== Number(year) ||
    dateObj.getMonth() !== Number(month) - 1 ||
    dateObj.getDate() !== Number(dayNum)
  ) {
    return false;
  }
  const dow = dateObj.getDay();
  return dow >= 1 && dow <= 5; // Hanya Senin (1) s.d. Jumat (5); Sabtu (6) & Minggu (0) tidak dihitung
}

function extractMajorFromClass(clsObjOrName) {
  if (clsObjOrName && typeof clsObjOrName === 'object') {
    const explicit = clsObjOrName.major || clsObjOrName.jurusan || clsObjOrName.department;
    if (explicit) return String(explicit).trim().toUpperCase();
    clsObjOrName = clsObjOrName.name || clsObjOrName.class_name || clsObjOrName.kelas || '';
  }
  const str = String(clsObjOrName || '').trim().toUpperCase();
  if (!str) return '';
  const parts = str.split(/\s+/);
  if (parts.length >= 2 && /^(X|XI|XII|10|11|12)$/.test(parts[0])) {
    return parts[1];
  }
  return '';
}

export default function SiswaTerajinPanel({
  data = [],
  classes = [],
  filter,
  setFilter,
  isWalasReport = false,
  isKesiswaanOrAdmin = false,
  user,
  onSelectStudent,
  showToast,
  loading = false
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [majorFilter, setMajorFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [isExporting, setIsExporting] = useState(false);

  const isWalasOnly = Boolean((isWalasReport || (user?.isWalas && user?.walasClass)) && !isKesiswaanOrAdmin);

  const majorOptions = useMemo(() => {
    const set = new Set();
    (classes || []).forEach(c => {
      const m = extractMajorFromClass(c);
      if (m) set.add(m);
    });
    (data || []).forEach(d => {
      const m = extractMajorFromClass(d.class_name);
      if (m) set.add(m);
    });
    return Array.from(set).sort();
  }, [classes, data]);

  const availableClasses = useMemo(() => {
    return (classes || []).filter(c => {
      if (majorFilter === 'all') return true;
      return extractMajorFromClass(c) === majorFilter;
    });
  }, [classes, majorFilter]);

  const monthName = MONTH_NAMES[(Number(filter?.month || 1) - 1)] || "";
  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const yrs = [];
    for (let y = currentYear - 2; y <= currentYear + 1; y++) yrs.push(y);
    return yrs;
  }, [currentYear]);

  // Hitung peringkat siswa terajin bulanan HANYA pada hari biasa (Senin-Jumat; Sabtu & Minggu tidak dihitung)
  const rankedStudents = useMemo(() => {
    const targetMonth = Number(filter?.month || (new Date().getMonth() + 1));
    const targetYear = Number(filter?.year || new Date().getFullYear());

    const enriched = (data || [])
      .filter(d => {
        if (d.is_mutasi) return false;
        if (isWalasOnly && user?.walasClass) {
          return String(d.class_name || '').trim().toLowerCase() === String(user.walasClass).trim().toLowerCase();
        }
        if (majorFilter !== 'all' && extractMajorFromClass(d.class_name) !== majorFilter) {
          return false;
        }
        return true;
      })
      .map(student => {
        let hadir = 0;
        let terlambat = 0;
        let izin = 0;
        let sakit = 0;
        let alpa = 0;
        let sumSec = 0;
        let countSec = 0;

        Object.entries(student.days || {}).forEach(([dayKey, dayData]) => {
          const dayNum = parseInt(dayKey, 10);
          if (!isWeekdayInMonth(targetYear, targetMonth, dayNum)) return;
          if (!dayData || dayData.isHoliday || dayData.isWeekendHoliday || dayData.status === "Libur") return;
          if (dayData.status === "Mutasi" || dayData.isMutasi) return;

          let isScanAttendanceDay = false;
          if (dayData.status === "Izin") {
            izin += 1;
          } else if (dayData.status === "Sakit") {
            sakit += 1;
          } else if (dayData.status === "Alpa") {
            alpa += 1;
          } else if (
            dayData.status === "PKL" ||
            String(dayData.status || "").startsWith("PKL") ||
            dayData.status === "PraPKL" ||
            dayData.status === "Pra-PKL"
          ) {
            hadir += 1;
          } else if (dayData.status === "Hadir" || dayData.status === "Terlambat") {
            hadir += 1;
            isScanAttendanceDay = true;
            if (dayData.status === "Terlambat") terlambat += 1;
          } else if (dayData.in || dayData.out) {
            hadir += 1;
            isScanAttendanceDay = true;
            if (dayData.isLate) terlambat += 1;
          }

          if (isScanAttendanceDay && dayData.in) {
            const inPrefix = String(dayData.in).trim().substring(0, 5);
            const rawTap = Array.isArray(dayData.taps) && dayData.taps.length > 0 && String(dayData.taps[0]).startsWith(inPrefix)
              ? dayData.taps[0]
              : dayData.in;
            const sec = parseCheckInSeconds(rawTap);
            if (sec !== null) {
              sumSec += sec;
              countSec += 1;
            }
          }
        });

        const tepatWaktu = Math.max(0, hadir - terlambat);
        const totalRecordedDays = hadir + izin + sakit + alpa;
        const attendancePct = totalRecordedDays > 0 ? Math.round((hadir / totalRecordedDays) * 100) : 0;
        const onTimePct = hadir > 0 ? Math.round((tepatWaktu / hadir) * 100) : 0;
        const avgArrivalSeconds = countSec > 0 ? sumSec / countSec : null;
        const avgArrivalTime = formatSecondsToHHMM(avgArrivalSeconds);

        return {
          ...student,
          hadir,
          terlambat,
          izin,
          sakit,
          alpa,
          tepatWaktu,
          attendancePct,
          onTimePct,
          avgArrivalSeconds,
          avgArrivalTime
        };
      })
      .filter(student => student.hadir > 0);

    // Urutkan berdasarkan: Tepat Waktu terbanyak -> Alpa tersedikit -> Telat tersedikit -> Izin/Sakit tersedikit -> Jam datang paling pagi -> Nama
    enriched.sort((a, b) => {
      if (b.tepatWaktu !== a.tepatWaktu) return b.tepatWaktu - a.tepatWaktu;
      if (a.alpa !== b.alpa) return a.alpa - b.alpa;
      if (a.terlambat !== b.terlambat) return a.terlambat - b.terlambat;
      const aNonHadir = a.izin + a.sakit;
      const bNonHadir = b.izin + b.sakit;
      if (aNonHadir !== bNonHadir) return aNonHadir - bNonHadir;
      if (a.avgArrivalSeconds !== null && b.avgArrivalSeconds !== null && a.avgArrivalSeconds !== b.avgArrivalSeconds) {
        return a.avgArrivalSeconds - b.avgArrivalSeconds;
      }
      if (a.avgArrivalSeconds !== null && b.avgArrivalSeconds === null) return -1;
      if (a.avgArrivalSeconds === null && b.avgArrivalSeconds !== null) return 1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'id');
    });

    return enriched.map((item, idx) => ({
      ...item,
      rank: idx + 1
    }));
  }, [data, filter?.month, filter?.year, isWalasOnly, user?.walasClass, majorFilter]);

  const filteredRanked = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rankedStudents;
    return rankedStudents.filter(item =>
      String(item.name || '').toLowerCase().includes(q) ||
      String(item.nis || '').toLowerCase().includes(q) ||
      String(item.class_name || '').toLowerCase().includes(q)
    );
  }, [rankedStudents, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, majorFilter, filter?.month, filter?.year, filter?.class_name]);

  const paginatedRanked = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRanked.slice(start, start + itemsPerPage);
  }, [filteredRanked, currentPage, itemsPerPage]);

  const topThree = useMemo(() => rankedStudents.slice(0, 3), [rankedStudents]);

  const handleExportExcel = async () => {
    if (isExporting) return;
    if (filteredRanked.length === 0) {
      showToast?.("Tidak ada data peringkat siswa terajin untuk diekspor", "warning");
      return;
    }
    setIsExporting(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const { saveAs } = await import('file-saver');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Siswa Terajin');

      sheet.addRow([`PERINGKAT SISWA TERAJIN BULAN ${monthName.toUpperCase()} ${filter.year}`]).font = { bold: true, size: 13 };
      sheet.addRow([`Kelas: ${filter.class_name === 'all' ? 'Semua Kelas' : filter.class_name} | Perhitungan: Hari Biasa (Senin-Jumat), Sabtu & Minggu tidak dihitung`]);
      sheet.addRow([]);

      const headerRow = sheet.addRow([
        "Peringkat", "NIS", "Nama Siswa", "Kelas",
        "Hadir Tepat Waktu", "Total Hadir", "Terlambat", "Izin", "Sakit", "Alpa",
        "Rata-rata Jam Masuk", "Kehadiran (%)"
      ]);
      headerRow.font = { bold: true };

      filteredRanked.forEach(s => {
        sheet.addRow([
          s.rank,
          s.nis || "-",
          s.name || "-",
          s.class_name || "-",
          s.tepatWaktu,
          s.hadir,
          s.terlambat,
          s.izin,
          s.sakit,
          s.alpa,
          s.avgArrivalTime,
          `${s.attendancePct}%`
        ]);
      });

      sheet.columns.forEach(col => { col.width = 18; });
      sheet.getColumn(3).width = 30;

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      saveAs(blob, `Siswa_Terajin_${filter.class_name}_${monthName}_${filter.year}.xlsx`);
      showToast?.("Daftar Siswa Terajin berhasil diunduh!", "success");
    } catch (err) {
      console.error("Gagal export siswa terajin:", err);
      showToast?.("Gagal mengekspor Excel Siswa Terajin", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const getRankStyle = (rank) => {
    if (rank === 1) {
      return {
        card: "bg-amber-50/40 border-amber-200/90",
        badge: "bg-amber-100 text-amber-800 border-amber-200",
        iconBg: "bg-amber-100 text-amber-700 border-amber-200/80",
        Icon: Trophy,
        label: "Peringkat 1"
      };
    }
    if (rank === 2) {
      return {
        card: "bg-slate-50/80 border-slate-200/90",
        badge: "bg-slate-200/80 text-slate-800 border-slate-300/80",
        iconBg: "bg-slate-200/70 text-slate-700 border-slate-300/80",
        Icon: Medal,
        label: "Peringkat 2"
      };
    }
    return {
      card: "bg-orange-50/30 border-orange-200/80",
      badge: "bg-orange-100 text-orange-800 border-orange-200",
      iconBg: "bg-orange-100 text-orange-700 border-orange-200/80",
      Icon: Award,
      label: "Peringkat 3"
    };
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Toolbar Filter Periode, Kelas, Search & Export */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center shrink-0">
              <Trophy size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800 tracking-tight">
                Peringkat Siswa Terajin — {monthName} {filter?.year}
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                Hanya menghitung hari biasa (Senin–Jumat), Sabtu &amp; Minggu tidak dihitung. Dinilai dari hadir tepat waktu terbanyak, 0 alpa, minim terlambat, dan rata-rata jam datang paling pagi.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || filteredRanked.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0 self-start lg:self-auto"
          >
            <FileSpreadsheet size={14} />
            <span>{isExporting ? "Menyiapkan..." : "Export Excel"}</span>
          </button>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isWalasOnly ? 'lg:grid-cols-4' : 'lg:grid-cols-5'} gap-2.5 pt-2 border-t border-slate-100`}>
          {/* Search */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama, NIS, atau kelas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20"
            />
          </div>

          {/* Month */}
          <div className="relative">
            <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              value={filter?.month}
              onChange={(e) => setFilter(prev => ({ ...prev, month: Number(e.target.value) }))}
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-700 focus:outline-none focus:bg-white cursor-pointer"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
          </div>

          {/* Year */}
          <select
            value={filter?.year}
            onChange={(e) => setFilter(prev => ({ ...prev, year: Number(e.target.value) }))}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-700 focus:outline-none focus:bg-white cursor-pointer"
          >
            {yearOptions.map(y => (
              <option key={y} value={y}>Tahun {y}</option>
            ))}
          </select>

          {/* Jurusan Filter (Untuk Kesiswaan/Admin/Role Keseluruhan) */}
          {!isWalasOnly && (
            <select
              value={majorFilter}
              onChange={(e) => {
                setMajorFilter(e.target.value);
                setFilter(prev => ({ ...prev, class_name: 'all' }));
              }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-700 focus:outline-none focus:bg-white cursor-pointer"
            >
              <option value="all">Semua Jurusan</option>
              {majorOptions.map(m => (
                <option key={m} value={m}>Jurusan {m}</option>
              ))}
            </select>
          )}

          {/* Class */}
          {isWalasOnly && user?.walasClass ? (
            <div className="px-3 py-2 bg-emerald-50/70 border border-emerald-200/80 rounded-[var(--ui-radius-control)] text-xs font-black text-emerald-800 flex items-center justify-between">
              <span>Kelas Binaan: {user.walasClass}</span>
            </div>
          ) : (
            <select
              value={filter?.class_name || "all"}
              onChange={(e) => setFilter(prev => ({ ...prev, class_name: e.target.value }))}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-700 focus:outline-none focus:bg-white cursor-pointer"
            >
              <option value="all">Semua Kelas</option>
              {availableClasses.map(c => {
                const cName = typeof c === 'string' ? c : (c.name || c.class_name);
                return <option key={cName} value={cName}>{cName}</option>;
              })}
            </select>
          )}
        </div>
      </div>

      {/* Podium Top 3 */}
      {!loading && topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {topThree.map((student) => {
            const st = getRankStyle(student.rank);
            const RankIcon = st.Icon;
            return (
              <div
                key={`podium_${student.nis}_${student.rank}`}
                onClick={() => onSelectStudent?.(student)}
                className={`rounded-2xl border p-4 shadow-2xs hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3 ${st.card}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs ${st.iconBg}`}>
                      <RankIcon size={18} />
                    </div>
                    <div className="min-w-0">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small)] border text-[10px] font-black uppercase tracking-wider mb-1 ${st.badge}`}>
                        <Sparkles size={10} />
                        <span>{st.label}</span>
                      </span>
                      <h4 className="text-sm font-black text-slate-900 truncate">{student.name}</h4>
                      <p className="text-[11px] text-slate-500 font-semibold truncate">
                        {student.class_name} &bull; NIS {student.nis}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/60 text-center">
                  <div className="bg-white/90 rounded-xl border border-slate-200/70 p-2">
                    <span className="text-[10px] font-bold text-slate-400 block">Tepat Waktu</span>
                    <span className="text-sm font-black text-emerald-700">{student.tepatWaktu} Hari</span>
                  </div>
                  <div className="bg-white/90 rounded-xl border border-slate-200/70 p-2">
                    <span className="text-[10px] font-bold text-slate-400 block">Rata Masuk</span>
                    <span className="text-sm font-black text-slate-800 font-mono">{student.avgArrivalTime}</span>
                  </div>
                  <div className="bg-white/90 rounded-xl border border-slate-200/70 p-2">
                    <span className="text-[10px] font-bold text-slate-400 block">Kehadiran</span>
                    <span className="text-sm font-black text-indigo-700">{student.attendancePct}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tabel Peringkat (Desktop) & Card List (Mobile) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs font-bold text-slate-400 animate-pulse">
            Menghitung peringkat siswa terajin bulan {monthName}...
          </div>
        ) : paginatedRanked.length === 0 ? (
          <div className="p-10 text-center text-slate-400 space-y-2">
            <Users size={32} className="mx-auto opacity-30" />
            <p className="text-sm font-bold text-slate-600">Belum Ada Data Kehadiran di Periode Ini</p>
            <p className="text-xs text-slate-400">Pilih bulan, tahun, atau kelas lain yang memiliki data scan kehadiran.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50/90 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200/80">
                  <tr>
                    <th className="px-4 py-3 text-center w-16">Rank</th>
                    <th className="px-4 py-3">Siswa</th>
                    <th className="px-3 py-3">Kelas</th>
                    <th className="px-3 py-3 text-center">Tepat Waktu</th>
                    <th className="px-3 py-3 text-center">Total Hadir</th>
                    <th className="px-3 py-3 text-center">Telat</th>
                    <th className="px-3 py-3 text-center">I / S / A</th>
                    <th className="px-3 py-3 text-center">Rata-rata Masuk</th>
                    <th className="px-4 py-3 text-right">Skor Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {paginatedRanked.map(s => (
                    <tr
                      key={`row_${s.nis}`}
                      onClick={() => onSelectStudent?.(s)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-2.5 text-center">
                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-black border ${
                          s.rank === 1 ? 'bg-amber-100 text-amber-800 border-amber-200' :
                          s.rank === 2 ? 'bg-slate-200 text-slate-800 border-slate-300' :
                          s.rank === 3 ? 'bg-orange-100 text-orange-800 border-orange-200' :
                          'bg-slate-50 text-slate-600 border-slate-200/80'
                        }`}>
                          #{s.rank}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-extrabold text-slate-800">{s.name}</p>
                        <p className="text-[10.5px] font-mono text-slate-400">NIS {s.nis}</p>
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-600">{s.class_name}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-700 border border-emerald-200/70 font-black shadow-2xs">
                          <CheckCircle2 size={11} />
                          <span>{s.tepatWaktu}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold text-slate-700">{s.hadir}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`font-bold ${s.terlambat === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {s.terlambat}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-[11px] text-slate-500">
                        {s.izin} / {s.sakit} / <span className={s.alpa === 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-black'}>{s.alpa}</span>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-bold text-[11px] border border-slate-200/70">
                          <Clock size={11} className="text-slate-400" />
                          <span>{s.avgArrivalTime}</span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 font-black text-[11px]">
                          {s.attendancePct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {paginatedRanked.map(s => (
                <div
                  key={`mob_${s.nis}`}
                  onClick={() => onSelectStudent?.(s)}
                  className="p-3.5 hover:bg-slate-50/70 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-lg text-xs font-black border flex items-center justify-center shrink-0 ${
                      s.rank === 1 ? 'bg-amber-100 text-amber-800 border-amber-200' :
                      s.rank === 2 ? 'bg-slate-200 text-slate-800 border-slate-300' :
                      s.rank === 3 ? 'bg-orange-100 text-orange-800 border-orange-200' :
                      'bg-slate-50 text-slate-600 border-slate-200/80'
                    }`}>
                      #{s.rank}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-800 truncate">{s.name}</p>
                      <p className="text-[10.5px] text-slate-500 font-medium truncate">
                        {s.class_name} &bull; Masuk ~{s.avgArrivalTime}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <span className="text-xs font-black text-emerald-700 block">{s.tepatWaktu}x Tepat</span>
                      <span className="text-[10px] font-bold text-slate-400">{s.attendancePct}% Hadir</span>
                    </div>
                    <ChevronRight size={14} className="text-slate-400" />
                  </div>
                </div>
              ))}
            </div>

            <PaginationControls
              currentPage={currentPage}
              totalItems={filteredRanked.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={setItemsPerPage}
              pageSizeOptions={[10, 20]}
            />
          </>
        )}
      </div>
    </div>
  );
}
