import React, { useMemo, useState, useEffect } from 'react';
import {
  Trophy, Search,
  FileSpreadsheet, Users, ChevronRight
} from 'lucide-react';
import { CustomSelect } from '../../CustomSelect.jsx';
import { PaginationControls } from '../../ui/PaginationControls.jsx';
import { rankDiligentStudents, rankDiligentClasses } from '../../../utils/studentDiligenceRanking.mjs';
import { getSchoolDate } from '../../../utils/schoolDate.js';

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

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
  const [rankingMode, setRankingMode] = useState('student');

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
  const schoolToday = getSchoolDate();
  const currentYear = Number(schoolToday.slice(0, 4));
  const periodKey = `${filter?.year || currentYear}-${String(filter?.month || 1).padStart(2, '0')}`;
  const isProvisional = periodKey >= schoolToday.slice(0, 7);
  const yearOptions = useMemo(() => {
    const yrs = [];
    for (let y = currentYear - 2; y <= currentYear + 1; y++) yrs.push(y);
    return yrs;
  }, [currentYear]);

  const eligibleStudents = useMemo(() => (data || [])
      .filter(d => {
        if (isWalasOnly && user?.walasClass) {
          return String(d.class_name || '').trim().toLowerCase() === String(user.walasClass).trim().toLowerCase();
        }
        if (majorFilter !== 'all' && extractMajorFromClass(d.class_name) !== majorFilter) {
          return false;
        }
        return true;
      }), [data, isWalasOnly, user?.walasClass, majorFilter]);

  const rankedStudents = useMemo(() => rankDiligentStudents(
    eligibleStudents.filter(student => !student.is_mutasi), Number(filter?.year || currentYear), Number(filter?.month || new Date().getMonth() + 1)
  ), [eligibleStudents, filter?.month, filter?.year]);
  const rankedClasses = useMemo(() => rankDiligentClasses(
    eligibleStudents, Number(filter?.year || currentYear), Number(filter?.month || new Date().getMonth() + 1)
  ), [eligibleStudents, filter?.month, filter?.year]);

  const filteredRanked = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const ranking = rankingMode === 'class' ? rankedClasses : rankedStudents;
    if (!q) return ranking;
    return ranking.filter(item =>
      String(item.name || '').toLowerCase().includes(q) ||
      String(item.nis || '').toLowerCase().includes(q) ||
      String(item.class_name || '').toLowerCase().includes(q)
    );
  }, [rankedStudents, rankedClasses, rankingMode, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, majorFilter, filter?.month, filter?.year, filter?.class_name, rankingMode]);

  const paginatedRanked = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRanked.slice(start, start + itemsPerPage);
  }, [filteredRanked, currentPage, itemsPerPage]);

  const openClassDetails = className => {
    setSearchQuery('');
    setFilter(previous => ({ ...previous, class_name: className }));
    setRankingMode('student');
  };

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
      const sheet = workbook.addWorksheet(rankingMode === 'class' ? 'Kelas Terajin' : 'Siswa Terajin');

      if (rankingMode === 'class') {
        sheet.addRow([`PERINGKAT KELAS TERAJIN BULAN ${monthName.toUpperCase()} ${filter.year}`]).font = { bold: true, size: 13 };
        sheet.addRow([`Status: ${isProvisional ? 'Sementara' : 'Periode selesai'} | Hanya hari sekolah yang selesai. Izin/sakit resmi, PKL, dan libur dikeluarkan dari penyebut; mutasi dihitung sebelum tanggal keluar. Nomor peringkat: minimal 5 hari dan 80% siswa dinilai. Saat kehadiran sama-sama 100%, rata-rata jam masuk lebih awal diutamakan. Seri lainnya: tepat waktu, rasio alpa, jumlah hari, lalu nama kelas.`]);
        sheet.addRow([]);
        sheet.addRow(['Peringkat', 'Kelas', 'Siswa Terdaftar', 'Siswa Dinilai', 'Hari Selesai', 'Kesempatan Hadir', 'Scan Sah', 'Tepat Waktu', 'Terlambat', 'Izin', 'Sakit', 'Alpa', 'Tanpa Scan Sah', 'Kehadiran (%)', 'Tepat Waktu (%)', 'Rata-rata Jam Masuk']).font = { bold: true };
        filteredRanked.forEach(group => sheet.addRow([
          group.rank ?? 'Data belum cukup', group.class_name, group.studentCount, group.activeStudents, group.completedSchoolDays,
          group.eligibleDays, group.hadir, group.tepatWaktu, group.terlambat,
          group.izin, group.sakit, group.alpa, group.tanpaScan,
          group.attendancePct, group.onTimePct, group.avgArrivalTime,
        ]));
        sheet.columns.forEach(col => { col.width = 19; });
        sheet.getColumn(2).width = 24;
        const buffer = await workbook.xlsx.writeBuffer();
        saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Kelas_Terajin_${monthName}_${filter.year}.xlsx`);
        showToast?.('Peringkat kelas terajin berhasil diunduh.', 'success');
        return;
      }

      sheet.addRow([`PERINGKAT SISWA TERAJIN BULAN ${monthName.toUpperCase()} ${filter.year}`]).font = { bold: true, size: 13 };
      sheet.addRow([`Kelas: ${filter.class_name === 'all' ? 'Semua Kelas' : filter.class_name} | Poin hanya dari scan biometrik masuk yang valid pada Senin-Jumat; PKL dan libur tidak dihitung`]);
      sheet.addRow([]);

      const headerRow = sheet.addRow([
        "Peringkat", "NIS", "Nama Siswa", "Kelas",
        "Hadir Tepat Waktu", "Total Scan Sah", "Terlambat", "Izin", "Sakit", "Alpa", "Hadir Tanpa Scan Sah",
        "Rata-rata Jam Masuk", "Scan Sah (%)"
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
          s.tanpaScan,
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

  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      {/* Toolbar Filter Periode, Kelas, Search & Export */}
      <div className="ui-card border border-[var(--ui-card-border-color,transparent)] shadow-[var(--ui-card-shadow,var(--ui-shadow-card))] rounded-[var(--ui-radius-card)] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[var(--ui-radius-control)] bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Trophy size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 leading-snug">
                Peringkat {rankingMode === 'class' ? 'Kelas' : 'Siswa'} Terajin — {monthName} {filter?.year}
              </h3>
              <p className="mt-1 text-sm text-slate-600">{rankingMode === 'class' ? 'Kehadiran dinilai per kesempatan hadir agar jumlah siswa berbeda tetap sebanding. PKL dan libur dikecualikan.' : 'Peringkat dari scan biometrik masuk yang valid, Senin–Jumat. PKL dan hari libur tidak menambah poin.'}</p>
              {rankingMode === 'class' && <span className="mt-2 inline-flex rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">{isProvisional ? 'Peringkat sementara' : 'Periode selesai'}</span>}
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || filteredRanked.length === 0}
            className="inline-flex min-h-10 items-center justify-center gap-2 px-3.5 py-2 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 disabled:opacity-50 text-white text-sm font-semibold transition-all cursor-pointer shrink-0 self-start"
          >
            <FileSpreadsheet size={14} />
            <span>{isExporting ? "Menyiapkan..." : "Export Excel"}</span>
          </button>
        </div>

        <div className="flex w-fit gap-1 rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 p-1" role="group" aria-label="Jenis peringkat">
          {[{ id: 'student', label: 'Siswa' }, { id: 'class', label: 'Kelas' }].map(option => <button key={option.id} type="button" onClick={() => setRankingMode(option.id)} aria-pressed={rankingMode === option.id} className={`rounded-[var(--ui-radius-small)] px-3 py-1.5 text-xs font-semibold transition-colors ${rankingMode === option.id ? 'bg-white text-[var(--ui-primary)] shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>{option.label}</button>)}
        </div>
        {rankingMode === 'class' && <p className="text-xs text-slate-500">Rumus: scan masuk sah ÷ kesempatan hadir pada hari sekolah yang sudah selesai. Izin/sakit resmi, libur, dan PKL dikecualikan; alpa serta hadir tanpa scan sah tetap dihitung. Nomor peringkat muncul setelah 5 hari selesai dan sedikitnya 80% siswa dinilai. Jika sama-sama 100%, rata-rata jam masuk lebih awal diutamakan; berikutnya tepat waktu, rasio alpa, jumlah hari, lalu nama kelas.</p>}

        <div className={`grid grid-cols-2 ${isWalasOnly ? 'lg:grid-cols-4' : 'lg:grid-cols-5'} gap-2.5 pt-3 border-t border-slate-100 items-center`}>
          {/* Search */}
          <div className="relative col-span-2 lg:col-span-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={rankingMode === 'class' ? 'Cari kelas' : 'Cari siswa, NIS, atau kelas'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-10 pl-9 pr-3 bg-slate-50 border border-slate-200/80 rounded-[var(--ui-radius-control)] text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[var(--ui-primary)] transition-all"
            />
          </div>

          {/* Month (CustomSelect) */}
          <CustomSelect
            value={filter?.month}
            onChange={(val) => setFilter(prev => ({ ...prev, month: Number(val) }))}
            options={MONTH_NAMES.map((m, idx) => ({ value: idx + 1, label: m }))}
            searchable={false}
            className="[&>[data-slot=select-trigger]]:min-h-10 [&>[data-slot=select-trigger]]:text-sm"
          />

          {/* Year (CustomSelect) */}
          <CustomSelect
            value={filter?.year}
            onChange={(val) => setFilter(prev => ({ ...prev, year: Number(val) }))}
            options={yearOptions.map(y => ({ value: y, label: `Tahun ${y}` }))}
            searchable={false}
            className="[&>[data-slot=select-trigger]]:min-h-10 [&>[data-slot=select-trigger]]:text-sm"
          />

          {/* Jurusan Filter (CustomSelect - Untuk Kesiswaan/Admin/Role Keseluruhan) */}
          {!isWalasOnly && (
            <CustomSelect
              value={majorFilter}
              onChange={(val) => {
                setMajorFilter(val);
                setFilter(prev => ({ ...prev, class_name: 'all' }));
              }}
              options={[
                { value: 'all', label: 'Semua Jurusan' },
                ...majorOptions.map(m => ({ value: m, label: `Jurusan ${m}` }))
              ]}
              searchable={false}
              className="[&>[data-slot=select-trigger]]:min-h-10 [&>[data-slot=select-trigger]]:text-sm"
            />
          )}

          {/* Class (CustomSelect or Walas badge) */}
          {isWalasOnly && user?.walasClass ? (
            <div className="col-span-2 lg:col-span-1 min-h-10 px-3 bg-emerald-50/70 border border-emerald-200/80 rounded-[var(--ui-radius-control)] text-sm font-semibold text-emerald-800 flex items-center justify-between">
              <span className="truncate">Kelas Binaan: {user.walasClass}</span>
            </div>
          ) : (
            <CustomSelect
              value={filter?.class_name || "all"}
              onChange={(val) => setFilter(prev => ({ ...prev, class_name: val }))}
              options={[
                { value: 'all', label: 'Semua Kelas' },
                ...availableClasses.map(c => {
                  const cName = typeof c === 'string' ? c : (c.name || c.class_name);
                  return { value: cName, label: cName };
                })
              ]}
              searchable={true}
              className="[&>[data-slot=select-trigger]]:min-h-10 [&>[data-slot=select-trigger]]:text-sm"
            />
          )}
        </div>
      </div>

      {/* Tabel Peringkat (Desktop) & Card List (Mobile) */}
      <div className="ui-card border border-[var(--ui-card-border-color,transparent)] shadow-[var(--ui-card-shadow,var(--ui-shadow-card))] rounded-[var(--ui-radius-card)] bg-white overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs font-bold text-slate-400 animate-pulse">
            Menghitung peringkat {rankingMode === 'class' ? 'kelas' : 'siswa'} terajin bulan {monthName}...
          </div>
        ) : paginatedRanked.length === 0 ? (
          <div className="p-10 text-center text-slate-400 space-y-2">
            <Users size={32} className="mx-auto opacity-30" />
            <p className="text-sm font-bold text-slate-600">Belum Ada Data Kehadiran di Periode Ini</p>
            <p className="text-xs text-slate-400">Pilih bulan, tahun, atau kelas lain yang memiliki data scan kehadiran.</p>
          </div>
        ) : (
          <>
            {rankingMode === 'class' ? (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200/80"><tr>
                      <th className="px-4 py-3 w-16 text-center">Peringkat</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3 text-center">Siswa dinilai</th>
                      <th className="px-4 py-3 text-center">Scan sah</th>
                      <th className="px-4 py-3 text-center">Tepat waktu</th>
                      <th className="px-4 py-3 text-center">Rata-rata masuk</th>
                      <th className="px-4 py-3 text-right">Kehadiran</th>
                      <th className="px-4 py-3 text-right">Rincian</th>
                    </tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedRanked.map(group => <tr key={group.class_name} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-center font-bold text-slate-700">{group.rank ? `#${group.rank}` : '—'}</td>
                        <td className="px-4 py-3"><span className="font-semibold text-slate-900">{group.class_name}</span><span className="block text-xs text-slate-500">{group.studentCount} siswa · {group.completedSchoolDays} hari selesai</span>{!group.canRank && <span className="block text-[11px] font-semibold text-amber-700">Data belum cukup</span>}</td>
                        <td className="px-4 py-3 text-center text-slate-700">{group.activeStudents}/{group.studentCount}</td>
                        <td className="px-4 py-3 text-center text-slate-700">{group.hadir}/{group.eligibleDays} hari-siswa <span className="block text-[11px] text-slate-500">Izin {group.izin} · Sakit {group.sakit} · Alpa {group.alpa}</span></td>
                        <td className="px-4 py-3 text-center text-slate-700">{group.tepatWaktu} hari-siswa <span className="block text-xs text-slate-500">{group.onTimePct}%</span></td>
                        <td className="px-4 py-3 text-center font-mono text-slate-700">{group.avgArrivalTime}</td>
                        <td className="px-4 py-3 text-right font-bold text-[var(--ui-primary)]">{group.attendancePct}%</td>
                        <td className="px-4 py-3 text-right"><button type="button" onClick={() => openClassDetails(group.class_name)} className="rounded-[var(--ui-radius-small)] border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Lihat siswa</button></td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
                <div className="md:hidden divide-y divide-slate-100">
                  {paginatedRanked.map(group => <button type="button" key={group.class_name} onClick={() => openClassDetails(group.class_name)} className="flex w-full items-center gap-3 p-3.5 text-left hover:bg-slate-50">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">{group.rank ? `#${group.rank}` : '—'}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{group.class_name}</p><p className="text-xs text-slate-500">{group.activeStudents}/{group.studentCount} siswa · {group.completedSchoolDays} hari selesai</p><p className="text-xs text-slate-500">{group.hadir}/{group.eligibleDays} scan sah · Masuk {group.avgArrivalTime}</p><p className="text-[11px] text-slate-500">Izin {group.izin} · Sakit {group.sakit} · Alpa {group.alpa}</p>{!group.canRank && <p className="text-[11px] font-semibold text-amber-700">Data belum cukup</p>}</div>
                    <span className="shrink-0 text-right"><span className="block text-sm font-bold text-[var(--ui-primary)]">{group.attendancePct}%</span><span className="text-[10px] text-slate-500">Lihat siswa</span></span>
                  </button>)}
                </div>
              </>
            ) : (
              <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-slate-50/90 text-slate-600 text-xs border-b border-slate-200/80">
                  <tr>
                    <th className="px-4 py-3 text-center w-16">Peringkat</th>
                    <th className="px-4 py-3">Siswa</th>
                    <th className="px-3 py-3">Kelas</th>
                    <th className="px-3 py-3 text-center">Tepat Waktu</th>
                    <th className="px-3 py-3 text-center">Rata-rata Masuk</th>
                    <th className="px-4 py-3 text-right">Scan Sah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {paginatedRanked.map(s => (
                    <tr
                      key={`row_${s.nis}`}
                      onClick={() => onSelectStudent?.(s)}
                      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectStudent?.(s); } }}
                      tabIndex={0}
                      aria-label={`Lihat detail ${s.name}, peringkat ${s.rank}`}
                      className="hover:bg-slate-50/80 focus-visible:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600 transition-colors cursor-pointer"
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
                        <p className="font-semibold text-slate-800">{s.name}</p>
                        <p className="text-xs text-slate-500">NIS {s.nis}</p>
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-600">{s.class_name}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="font-semibold text-emerald-700">{s.tepatWaktu} hari</span>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="font-mono text-slate-700">{s.avgArrivalTime}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="font-semibold text-slate-700">{s.attendancePct}%</span>
                        {s.tanpaScan > 0 && <span className="block text-[10px] text-amber-700">{s.tanpaScan} hari tanpa scan sah</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {paginatedRanked.map(s => (
                <button
                  type="button"
                  key={`mob_${s.nis}`}
                  onClick={() => onSelectStudent?.(s)}
                  className="w-full p-4 hover:bg-slate-50/70 transition-colors cursor-pointer flex items-center gap-3 text-left"
                >
                    <span className={`w-9 h-9 rounded-[var(--ui-radius-small)] text-sm font-bold border flex items-center justify-center shrink-0 ${
                      s.rank === 1 ? 'bg-amber-100 text-amber-800 border-amber-200' :
                      s.rank === 2 ? 'bg-slate-200 text-slate-800 border-slate-300' :
                      s.rank === 3 ? 'bg-orange-100 text-orange-800 border-orange-200' :
                      'bg-slate-50 text-slate-600 border-slate-200/80'
                    }`}>
                      #{s.rank}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 truncate">{s.name}</span>
                      <span className="block text-xs text-slate-500 truncate">{s.class_name} · Rata-rata masuk {s.avgArrivalTime}{s.tanpaScan > 0 ? ` · ${s.tanpaScan} hari tanpa scan sah` : ''}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold text-emerald-700">{s.tepatWaktu} hari</span>
                      <span className="block text-xs text-slate-500">tepat waktu</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
              </>
            )}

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
