import { getSchoolDate } from '../utils/schoolDate.js';
import { Button } from '../components/ui.jsx';
import ThemeToggleButton from '../components/ui/ThemeToggleButton.jsx';
import DashboardPrayerSchedule from '../components/common/DashboardPrayerSchedule.jsx';
import PrintOptionsModal from '../components/ui/PrintOptionsModal.jsx';
/*  */import React, { lazy, Suspense, useMemo, useState, useEffect, useCallback } from "react";
import {
  Users, HelpCircle, X, X as CloseIcon, FileText,
  BookOpen,
  Calendar,
  CalendarDays,
  School,
  DoorOpen,
  TrendingUp,
  Activity,
  CheckCircle2,
  GraduationCap,
  LayoutGrid,
  Building2,
  AlertTriangle,
  Clock,
  Clock3,
  Shield,
  ShieldAlert,
  FileSpreadsheet,
  Trophy,
  Briefcase,
  BarChart3,
  UserCheck, MessageSquare, ChevronLeft, ChevronRight, ChevronDown, Megaphone, Bell, BellRing, Zap, Pin
} from '../components/ui/publicIconComponents.js';
import { useAppStore } from "../store/useAppStore";
import { useDataStore } from "../store/useDataStore.js";
import { SharedDashboardLogs } from "../components/monitoring/ui/index.js";
import InteractiveMascot from "../components/InteractiveMascot.jsx";
import { getAcademicDayStatus } from '../utils/academicCalendar.js';
import {
  resolveDashboardCalendarNote,
  getRecentPastSchoolDates,
  computeTeacherMissedJournals,
} from '../utils/dashboardCalendarStatus.js';

const DashboardCharts = lazy(() => import("./DashboardCharts.jsx"));
const KepsekExecutiveDashboard = lazy(() => import("../components/admin/KepsekExecutiveDashboard.jsx"));
const LiveUserActivityLog = lazy(() => import("../components/admin/LiveUserActivityLog.jsx"));
const SuperadminSystemHealthStrip = lazy(() => import("../components/admin/SuperadminSystemHealthStrip.jsx"));
const ACTIVITY_PAGE_SIZE = 6;

const DashboardChartsFallback = () => (
  <div className="w-full h-full flex items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="w-10 h-10 rounded-full border-4 border-slate-100 border-t-[var(--ui-primary)] animate-spin" />
      <p className="text-xs font-bold text-slate-400">Memuat grafik...</p>
    </div>
  </div>
);

const messageTone = (priority) => {
  if (priority === 'high') return 'bg-rose-50 text-rose-600';
  if (priority === 'medium') return 'bg-amber-50 text-amber-600';
  return 'bg-indigo-50 text-indigo-600';
};

const getInitials = (name = "Pengguna") => {
  const words = String(name || '').trim().split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (words[0]?.length >= 2) return words[0].slice(0, 2).toUpperCase();
  return (name ? String(name).slice(0, 2) : "GR").toUpperCase();
};

export const getShortcutIcon = (tab) => {
  switch (tab) {
    case 'jurnal_harian':
    case 'silabusguru':
    case 'silabus':
      return BookOpen;
    case 'walas_report':
    case 'catatan_walikelas':
      return GraduationCap;
    case 'generate':
      return Calendar;
    case 'akademik':
      return CalendarDays;
    case 'absensiguru':
    case 'ketersediaan':
      return Clock;
    case 'beban':
      return BarChart3;
    case 'kedisiplinan_absensi':
    case 'absensi':
    case 'laporan_absensi':
    case 'hikvision_report_siswa':
      return CheckCircle2;
    case 'pesan':
      return MessageSquare;
    case 'riwayat_prestasi':
      return Trophy;
    case 'kedisiplinan_bpbk':
    case 'tatib_skor':
      return Shield;
    case 'kedisiplinan_piket':
      return ShieldAlert;
    case 'siswa':
    case 'datasiswa':
      return Users;
    case 'data_pegawai':
    case 'guru':
      return UserCheck;
    case 'ruangan':
      return DoorOpen;
    case 'kelas':
      return Building2;
    case 'pkl_dashboard':
    case 'pkl_data_siswa':
    case 'pkl_data_perusahaan':
    case 'pkl_jurnal':
    case 'pkl_administrasi':
      return Briefcase;
    default:
      return FileText;
  }
};

export const ALL_SHORTCUT_CANDIDATES = [
  { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600 border-teal-100", tab: "jurnal_harian" },
  { label: "Laporan Walas", icon: "/icons/063-follow.svg", color: "bg-indigo-50 text-indigo-600 border-indigo-100", tab: "walas_report" },
  { label: "Jadwal", icon: "/icons/011-schedule.svg", color: "bg-emerald-50 text-emerald-600 border-emerald-100", tab: "generate" },
  { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600 border-purple-100", tab: "modul_ajar" },
  { label: "Kehadiran Guru", icon: "/icons/079-checklist.svg", color: "bg-sky-50 text-sky-600 border-sky-100", tab: "absensiguru" },
  { label: "Ketersediaan", icon: "/icons/086-calendar.svg", color: "bg-amber-50 text-amber-600 border-amber-100", tab: "ketersediaan" },
  { label: "Beban Mengajar", icon: "/icons/035-graph bar.svg", color: "bg-indigo-50 text-indigo-600 border-indigo-100", tab: "beban" },
  { label: "Catatan Kelas", icon: "/icons/023-pencil.svg", color: "bg-amber-50 text-amber-600 border-amber-100", tab: "catatan_walikelas" },
  { label: "Kehadiran Siswa", icon: "/icons/079-checklist.svg", color: "bg-cyan-50 text-cyan-600 border-cyan-100", tab: "kedisiplinan_absensi" },
  { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-emerald-50 text-emerald-600 border-emerald-100", tab: "akademik" },
  { label: "Pesan", icon: "/icons/087-chat.svg", color: "bg-indigo-50 text-indigo-600 border-indigo-100", tab: "pesan" },
  { label: "Prestasi Siswa", icon: "/icons/063-follow.svg", color: "bg-violet-50 text-violet-600 border-violet-100", tab: "riwayat_prestasi" },
  { label: "Layanan BK", icon: "/icons/013-shield.svg", color: "bg-rose-50 text-rose-600 border-rose-100", tab: "kedisiplinan_bpbk" },
  { label: "Piket & Tatib", icon: "/icons/013-shield.svg", color: "bg-rose-50 text-rose-600 border-rose-100", tab: "kedisiplinan_piket" },
  { label: "Aturan Tatib", icon: "/icons/013-shield.svg", color: "bg-amber-50 text-amber-600 border-amber-100", tab: "tatib_skor" },
  { label: "Data Siswa", icon: "/icons/045-account.svg", color: "bg-emerald-50 text-emerald-600 border-emerald-100", tab: "siswa" },
  { label: "Data Kelas", icon: "/icons/008-warehouse.svg", color: "bg-purple-50 text-purple-600 border-purple-100", tab: "kelas" },
  { label: "Data Pegawai", icon: "/icons/045-account.svg", color: "bg-indigo-50 text-indigo-600 border-indigo-100", tab: "data_pegawai" },
  { label: "Data Ruangan", icon: "/icons/016-map pin.svg", color: "bg-amber-50 text-amber-600 border-amber-100", tab: "ruangan" },
  { label: "E-Surat", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600 border-teal-100", tab: "esurat" },
  { label: "Kartu Pelajar", icon: "/icons/045-account.svg", color: "bg-sky-50 text-sky-600 border-sky-100", tab: "kartu_pelajar" },
  { label: "Rekap Presensi", icon: "/icons/079-checklist.svg", color: "bg-sky-50 text-sky-600 border-sky-100", tab: "absensi" },
  { label: "Laporan Absensi", icon: "/icons/079-checklist.svg", color: "bg-teal-50 text-teal-600 border-teal-100", tab: "laporan_absensi" },
  { label: "Siswa PKL", icon: "/icons/045-account.svg", color: "bg-sky-50 text-sky-600 border-sky-100", tab: "pkl_data_siswa" },
  { label: "Mitra DUDI", icon: "/icons/008-warehouse.svg", color: "bg-amber-50 text-amber-600 border-amber-100", tab: "pkl_data_perusahaan" },
  { label: "Jurnal PKL", icon: "/icons/092-file.svg", color: "bg-emerald-50 text-emerald-600 border-emerald-100", tab: "pkl_jurnal" },
  { label: "Administrasi PKL", icon: "/icons/092-file.svg", color: "bg-indigo-50 text-indigo-600 border-indigo-100", tab: "pkl_administrasi" },
  { label: "Dashboard PKL", icon: "/icons/035-graph bar.svg", color: "bg-purple-50 text-purple-600 border-purple-100", tab: "pkl_dashboard" },
  { label: "Denah Bangunan", icon: "/icons/008-warehouse.svg", color: "bg-emerald-50 text-emerald-600 border-emerald-100", tab: "denah" },
  { label: "Tampilan Web", icon: "/icons/058-website.svg", color: "bg-teal-50 text-teal-600 border-teal-100", tab: "tampilan" },
  { label: "Pengaturan", icon: "/icons/098-setting.svg", color: "bg-slate-50 text-slate-600 border-slate-100", tab: "pengaturan" },
  { label: "Hak Akses", icon: "/icons/033-padlock.svg", color: "bg-indigo-50 text-indigo-600 border-indigo-100", tab: "hak_akses" },
  { label: "Kontrol Fitur", icon: "/icons/098-setting.svg", color: "bg-amber-50 text-amber-600 border-amber-100", tab: "fitur" },
];

export function ensureFourOrEightShortcuts(baseList, checkFn, priorityPool = []) {
  const isAllowed = (tab) => {
    if (!tab) return false;
    if (typeof checkFn === 'function') {
      try {
        return Boolean(checkFn(tab, null));
      } catch (e) {
        return false;
      }
    }
    return true;
  };

  // 1. Ambil shortcut awal yang diizinkan
  const allowed = (baseList || []).filter(item => item && item.tab && isAllowed(item.tab));
  const existingTabs = new Set(allowed.map(s => s.tab));
  const fullCandidates = [...priorityPool, ...ALL_SHORTCUT_CANDIDATES];

  // 2. Jika jumlahnya 5, 6, atau 7, otomatis lengkapi ke 8 dengan shortcut yang sesuai & diizinkan
  if (allowed.length > 4 && allowed.length < 8) {
    for (const cand of fullCandidates) {
      if (cand && cand.tab && !existingTabs.has(cand.tab) && isAllowed(cand.tab)) {
        allowed.push(cand);
        existingTabs.add(cand.tab);
        if (allowed.length === 8) break;
      }
    }
  } else if (allowed.length < 4) {
    // Jika jumlahnya kurang dari 4, otomatis lengkapi ke 4
    for (const cand of fullCandidates) {
      if (cand && cand.tab && !existingTabs.has(cand.tab) && isAllowed(cand.tab)) {
        allowed.push(cand);
        existingTabs.add(cand.tab);
        if (allowed.length === 4) break;
      }
    }
  }

  // 3. Pastikan strictly 4 atau 8 item agar layout grid 4-kolom rapi sempurna tanpa slot bolong
  if (allowed.length >= 8) {
    return allowed.slice(0, 8);
  }
  if (allowed.length >= 4) {
    return allowed.slice(0, 4);
  }
  return allowed;
}

function TeachingScheduleCard({
  todayClasses = [],
  selectedClass,
  selectedTodayClassIdx = 0,
  setSelectedTodayClassIdx,
  setActiveTab,
  isDesktop = false,
  calendarNote = null,
  missedJournals = [],
}) {
  const now = new Date();
  const curHhMm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  let stLabel = 'Tersedia';
  let stBadgeClass = 'bg-slate-100 text-slate-600 font-semibold';
  let isOngoing = false;

  if (selectedClass?.timeLabel && selectedClass.timeLabel.includes('-')) {
    const [start, end] = selectedClass.timeLabel.split('-').map(t => t.trim().replace('.', ':'));
    if (curHhMm >= start && curHhMm <= end) {
      stLabel = 'Sedang Berlangsung';
      stBadgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold';
      isOngoing = true;
    } else if (curHhMm < start) {
      stLabel = `Mulai pk ${start}`;
      stBadgeClass = 'bg-amber-50 text-amber-800 border border-amber-200/80 font-bold';
    } else {
      stLabel = 'Selesai';
      stBadgeClass = 'bg-slate-100 text-slate-500 font-medium';
    }
  }

  const [showAllTabs, setShowAllTabs] = React.useState(false);
  const academicStatus = selectedClass?.academicStatus;
  if (academicStatus?.exemptJournal) {
    stLabel = academicStatus.isHoliday ? 'Libur' : 'Bebas jurnal';
    isOngoing = false;
  }
  const visibleClasses = (!showAllTabs && todayClasses.length > 2) ? todayClasses.slice(0, 2) : todayClasses;

  return (
    <div className="flex flex-col gap-2 text-left">
      {/* Main Integrated Card (All-in-One Box) */}
      {calendarNote?.isHoliday ? (
        missedJournals.length > 0 ? (
          <div className="rounded-[var(--ui-radius-card)] p-3.5 bg-slate-50/90 dark:bg-[#18181C] text-left flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-amber-100/90 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle size={15} strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-black text-slate-800 dark:text-white leading-tight">
                    Jurnal Terlewat
                  </h4>
                  <p className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 leading-tight mt-0.5 truncate">
                    Lengkapi jurnal KBM dari hari aktif sebelumnya
                  </p>
                </div>
              </div>
              <span className="shrink-0 px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                {missedJournals.length} Sesi
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {missedJournals.slice(0, 2).map((m, idx) => (
                <button
                  key={`${m.date}-${m.className}-${idx}`}
                  type="button"
                  onClick={() => setActiveTab('jurnal_harian')}
                  className="w-full text-left px-3 py-2 rounded-[var(--ui-radius-control)] bg-white dark:bg-[#222228] hover:bg-amber-50/60 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {m.subject}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {new Date(`${m.date}T12:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })} &bull; {m.className}
                    </p>
                  </div>
                  <ChevronRight size={14} className="text-slate-400 shrink-0" />
                </button>
              ))}
              {missedJournals.length > 2 && (
                <p className="text-[10.5px] text-amber-700 dark:text-amber-400 font-bold px-1">
                  +{missedJournals.length - 2} jurnal terlewat lainnya
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('jurnal_harian')}
                className="w-full py-2 px-3 bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white font-bold text-[11px] rounded-[var(--ui-radius-control)] cursor-pointer active:scale-98 transition-all border-none truncate"
              >
                Isi Jurnal Terlewat ({missedJournals.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('akademik')}
                className="w-full py-2 px-3 bg-white dark:bg-[#222228] hover:bg-slate-100 text-slate-700 dark:text-slate-200 font-bold text-[11px] rounded-[var(--ui-radius-control)] cursor-pointer active:scale-98 transition-all truncate"
              >
                Kalender Akademik
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-[var(--ui-radius-card)] p-3.5 bg-slate-50/90 dark:bg-[#18181C] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[var(--ui-radius-control)] bg-sky-100/80 text-sky-600 flex items-center justify-center shrink-0">
                <Calendar size={17} strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-black text-slate-800 dark:text-white leading-tight truncate">
                  Tidak Ada KBM Hari Ini
                </h4>
                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 font-medium truncate mt-0.5">
                  Libur sesuai kalender akademik sekolah
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('akademik')}
              className="shrink-0 px-3 py-1.5 bg-white dark:bg-[#222228] hover:bg-slate-100 text-slate-700 dark:text-slate-200 font-bold text-[11px] rounded-[var(--ui-radius-control)] cursor-pointer active:scale-95 transition-all"
            >
              Kalender
            </button>
          </div>
        )
      ) : !selectedClass ? (
        <div className="ui-card rounded-[var(--ui-radius-card)] p-4 sm:p-5 bg-white border border-slate-200/80 text-center flex flex-col items-center justify-center gap-2.5">
          <div
            className="w-10 h-10 rounded-[var(--ui-radius-control)] border border-slate-200/60 flex items-center justify-center"
            style={{
              backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 12%, var(--ui-card-bg, #ffffff))",
              color: "var(--ui-primary, #16a34a)"
            }}
          >
            <Calendar size={18} strokeWidth={2.2} />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-slate-800">Tidak Ada Jadwal Mengajar Hari Ini</h4>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">
              Anda tidak memiliki slot KBM terjadwal untuk hari ini.
            </p>
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('jurnal_harian')}
              className="px-3.5 py-1.5 bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white font-bold text-xs rounded-[var(--ui-radius-control)] cursor-pointer active:scale-98 transition-all flex items-center gap-1.5 border-none"
            >
              
              <span>Buka Jurnal KBM</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('generate')}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/70 font-bold text-xs rounded-[var(--ui-radius-control)] cursor-pointer active:scale-98 transition-all"
            >
              Lihat Jadwal
            </button>
          </div>
        </div>
      ) : (
        <div className="ui-card rounded-[var(--ui-radius-card)] p-3.5 sm:p-4 bg-white border border-slate-200/80 flex flex-col gap-3 transition-all">
          {/* Card Header Inside 1 Box */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-800 tracking-tight truncate">Jadwal Mengajar Hari Ini</h3>
            {todayClasses.length > 0 && (
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className="px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[10.5px] font-extrabold border border-slate-200/60"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 12%, var(--ui-card-bg, #ffffff))",
                    color: "var(--ui-primary, #16a34a)"
                  }}
                >
                  {todayClasses.length} Sesi
                </span>
                {todayClasses.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTabs(prev => !prev)}
                    className="px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[10.5px] font-extrabold bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200/80 cursor-pointer transition-colors"
                  >
                    {showAllTabs ? 'Ringkas' : 'Lihat Semua'}
                  </button>
                )}
              </div>
            )}
          </div>
          {/* Integrated Segmented Class Switcher Tabs (1 Row Default + Expandable) */}
          {todayClasses.length > 1 && (
            <div className={`bg-slate-100/90 p-1 rounded-[var(--ui-radius-control)] grid gap-1 ${(!showAllTabs || todayClasses.length <= 2) ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
              {visibleClasses.map((cItem, cIdx) => {
                const isSelected = selectedTodayClassIdx === cIdx;
                let itemOngoing = false;
                if (cItem.timeLabel && cItem.timeLabel.includes('-')) {
                  const [st, en] = cItem.timeLabel.split('-').map(t => t.trim().replace('.', ':'));
                  if (!cItem.academicStatus?.exemptJournal && curHhMm >= st && curHhMm <= en) itemOngoing = true;
                }

                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setSelectedTodayClassIdx && setSelectedTodayClassIdx(cIdx)}
                    className={`w-full min-w-0 py-1.5 px-2 rounded-[var(--ui-radius-small)] text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer border-none ${isSelected
                      ? 'bg-[var(--ui-primary)] text-white'
                      : 'bg-transparent text-slate-500 hover:text-slate-700'
                      }`}
                  >
                    {itemOngoing && (
                      <span className={`w-1.5 h-1.5 rounded-full animate-pulse shrink-0 ${isSelected ? 'bg-white' : 'bg-[var(--ui-primary)]'}`} />
                    )}
                    <span className="truncate">{cItem.className}</span>
                    <span className={`text-[10px] shrink-0 font-semibold ${isSelected ? 'text-white/85' : 'text-slate-400'}`}>
                      ({cItem.jamLabel?.replace('Jam ', '') || cItem.jamLabel})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Theme-Consistent Inner Detail Box */}
          <div
            className="teacher-schedule-detail rounded-[var(--ui-radius-control)] p-3 border border-slate-200/70 flex flex-col gap-2.5"
            style={{ backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 6%, var(--ui-card-bg, #ffffff))" }}
          >
            {/* Time Slot & Status Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className="w-7 h-7 rounded-[var(--ui-radius-small)] flex items-center justify-center shrink-0 border border-slate-200/60"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 14%, var(--ui-card-bg, #ffffff))",
                    color: "var(--ui-primary, #16a34a)"
                  }}
                >
                  <Clock3 size={14} strokeWidth={2.4} />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-extrabold text-slate-800">
                    {selectedClass.jamLabel}
                  </span>
                  {selectedClass.timeLabel && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      • {selectedClass.timeLabel} WIB
                    </span>
                  )}
                </div>
              </div>

              <span className={`px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-bold tracking-wide flex items-center gap-1.5 shrink-0 border ${isOngoing ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : stLabel === 'Akan Datang' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-white text-slate-600 border-slate-200/80'}`}>
                {isOngoing && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-ping" />}
                <span>{stLabel}</span>
              </span>
            </div>

            {/* Subject & JP */}
            <div className="flex items-baseline justify-between gap-2 pt-0.5">
              <h4 className="text-base sm:text-lg font-black text-slate-900 leading-snug tracking-tight">
                {selectedClass.subject}
              </h4>
              {selectedClass.totalHours > 0 && (
                <span
                  className="text-xs font-extrabold px-2.5 py-0.5 rounded-[var(--ui-radius-small)] shrink-0 border border-slate-200/60"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 12%, var(--ui-card-bg, #ffffff))",
                    color: "var(--ui-primary, #16a34a)"
                  }}
                >
                  {selectedClass.totalHours} JP
                </span>
              )}
            </div>
          </div>

          {/* Action Button: Direct to Jurnal Harian */}
          {academicStatus?.exemptJournal ? (
            <div className="flex flex-wrap items-center gap-3 rounded-[var(--ui-radius-small)] border border-sky-200 bg-sky-50 p-2.5 text-sky-950">
              <div className="min-w-0 flex-1 basis-36" role="status">
                <p className="text-xs font-semibold leading-snug">{academicStatus.label}</p>
                <p className="mt-1 text-xs leading-snug">Bebas jurnal · {academicStatus.exemptAttendance ? 'Bebas absensi' : 'Absensi tetap berlaku'}</p>
              </div>
              {academicStatus.isExam && (
                <div className="flex shrink-0 flex-col items-center gap-1">
                  <button type="button" disabled aria-describedby="invigilation-development"
                    className="rounded-[var(--ui-radius-small)] border border-sky-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-500 cursor-not-allowed">
                    Lihat jadwal mengawas
                  </button>
                  <span id="invigilation-development" className="text-[11px] leading-tight text-slate-600">Dalam pengembangan</span>
                </div>
              )}
            </div>
          ) : (
          <button
            type="button"
            onClick={() => setActiveTab('jurnal_harian')}
            className="w-full py-2.5 px-3.5 hover:opacity-95 active:scale-[0.99] text-white font-extrabold text-xs sm:text-sm rounded-[var(--ui-radius-control)] flex items-center justify-between cursor-pointer transition-all touch-manipulation select-none group border-none shadow-2xs"
            style={{ backgroundColor: "var(--ui-primary-btn, var(--ui-primary, #16a34a))" }}
          >
            <div className="flex items-center gap-2">
              <FileText size={15} strokeWidth={2.2} className="text-white shrink-0" />
              <span>Isi Jurnal &amp; Absen Kelas {selectedClass.className}</span>
            </div>
            <ChevronRight size={15} strokeWidth={2.5} className="text-white/80 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage({
  currentUser,
  isGenerated: _isGenerated,
  classes: _classes,
  teachers: _teachers,
  subjects: _subjects,
  rooms: _rooms,
  schedule: _schedule,
  teachingLoads: _teachingLoads,
  subjectComposition: _subjectComposition,
  staffs: _staffs,
  setActiveTab,
  onOpenProfile,
  handleLogout,
  checkIsAllowed }) {
  const storeStaffs = useDataStore(state => state.staffs);
  const classes = _classes || [];
  const teachers = _teachers || [];
  const staffs = (_staffs && _staffs.length > 0) ? _staffs : (storeStaffs && storeStaffs.length > 0 ? storeStaffs : []);
  const subjects = _subjects || [];
  const rooms = _rooms || [];
  const schedule = _schedule || [];
  const isGenerated = Boolean(_isGenerated || (schedule && schedule.length > 0));
  const teachingLoads = _teachingLoads || [];
  const subjectComposition = _subjectComposition || [];
  const today = useMemo(() => new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }), []);
  const todayShort = useMemo(() => new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }), []);
  const todayLong = useMemo(() => new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), []);
  const [showPrintBebanModal, setShowPrintBebanModal] = useState(false);

  const {
    majorCount,
    productiveTeachers,
    practiceSubjects,
    usedRooms,
    roomUsagePercent,
    roomCapacityData,
    scheduleSlots } = useMemo(() => {
      const mCount = new Set((classes || []).map((item) => item?.major).filter(Boolean)).size;
      const pTeachers = (teachers || []).filter((teacher) => teacher?.type === "Jurusan").length;
      const nTeachers = (teachers || []).length - pTeachers;
      const prSubjects = (subjects || []).filter((subject) => subject?.isBlock).length;
      const uRooms = new Set((schedule || []).map((item) => item?.roomId).filter(Boolean));
      const ruPercent = (rooms || []).length > 0 ? Math.round((uRooms.size / (rooms || []).length) * 100) : 0;
      return {
        majorCount: mCount,
        productiveTeachers: pTeachers,
        normativeTeachers: nTeachers,
        practiceSubjects: prSubjects,
        usedRooms: uRooms,
        roomUsagePercent: ruPercent,
        roomCapacityData: [
          { name: "Terpakai", value: uRooms.size },
          { name: "Kosong", value: (rooms || []).length - uRooms.size }
        ],
        scheduleSlots: (schedule || []).length
      };
    }, [classes, teachers, subjects, schedule, rooms]);

  const rawRole = (currentUser?.role || "").toLowerCase().trim();
  const subrole = (currentUser?.subrole || "").toLowerCase().trim();
  const division = (currentUser?.division || "").toLowerCase().trim();

  const isSuperAdmin = rawRole === "superadmin" || rawRole === "admin";
  const isAdmin = isSuperAdmin;
  const isKepsek = rawRole === "kepsek";
  const isTU = rawRole === "tu" || rawRole === "tata_usaha" || subrole === "sekretaris_tu" || subrole === "bendahara";
  const isKaryawan = rawRole === "karyawan";

  // Waka & Bidang Tim
  const isWakaKesiswaan = rawRole === "waka_kesiswaan" || rawRole === "kesiswaan" || (rawRole === "waka" && division === "kesiswaan") || subrole === "waka_kesiswaan";
  const isWakaKurikulum = rawRole === "waka_kurikulum" || rawRole === "kurikulum" || (rawRole === "waka" && (division === "kurikulum" || !division)) || subrole === "waka_kurikulum";
  const isWakaSarpras = rawRole === "waka_sarpras" || rawRole === "sarpras" || (rawRole === "waka" && division === "sarpras") || subrole === "waka_sarpras";
  const isWakaHubin = rawRole === "waka_hubin" || rawRole === "hubin" || (rawRole === "waka" && division === "hubin") || subrole === "waka_hubin";
  const isWakaHumas = rawRole === "waka_humas" || rawRole === "humas" || (rawRole === "waka" && division === "humas") || subrole === "waka_humas";

  const isWaka = isWakaKurikulum || isWakaKesiswaan || isWakaSarpras || isWakaHubin || isWakaHumas || rawRole === "waka" || rawRole.startsWith("waka_");

  const activeDivision = isWakaKesiswaan ? "kesiswaan"
    : isWakaHubin ? "hubin"
      : isWakaSarpras ? "sarpras"
        : isWakaHumas ? "humas"
          : (rawRole === "waka" ? (division || "kurikulum") : (rawRole.startsWith("waka_") ? rawRole.replace("waka_", "") : "kurikulum"));

  const isBK = rawRole === "bpbk" || rawRole === "bk" || subrole === "bpbk" || subrole === "bk" || division === "bk" || division === "bpbk" || Boolean(currentUser?.isBK);
  const isWalas = Boolean(currentUser?.isWalas || currentUser?.walasClass || rawRole === 'walikelas' || subrole === 'walikelas');
  const isTeacher = rawRole === "guru" || (!isSuperAdmin && !isKepsek && !isTU && !isKaryawan && !isWaka);
  const activeRole = isSuperAdmin ? "admin" : (rawRole || "guru");

  const userRolesDisplay = useMemo(() => {
    if (!currentUser) return 'Guru / Pengajar';
    const parts = [];
    const r = (currentUser.role || '').toLowerCase();
    if (r === 'superadmin' || r === 'admin') parts.push('Super Admin');
    else if (r === 'kepsek') parts.push('Kepala Sekolah');
    else if (r === 'waka' || r.startsWith('waka_') || ['kesiswaan', 'kurikulum', 'hubin', 'sarpras', 'humas'].includes(r)) {
      const divRaw = currentUser.division || r.replace('waka_', '');
      const div = divRaw ? `Waka ${divRaw.charAt(0).toUpperCase() + divRaw.slice(1)}` : 'Waka';
      parts.push(div);
    } else if (r === 'tu' || r === 'tata_usaha') parts.push('Tata Usaha');
    else if (r === 'karyawan') parts.push('Karyawan');
    else if (r.startsWith('custom_')) {
      const custName = r.replace('custom_', '').split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      parts.push(custName);
    } else parts.push('Guru');

    if (currentUser.isWalas || currentUser.walasClass) {
      parts.push(`Wali Kelas ${currentUser.walasClass || ''}`.trim());
    }
    if (currentUser.subrole && !['walikelas', 'guru'].includes(currentUser.subrole.toLowerCase())) {
      const sub = currentUser.subrole.replace(/_/g, ' ').toUpperCase();
      parts.push(sub);
    }
    return parts.join(' • ');
  }, [currentUser]);

  const wakaProfiles = {
    kurikulum: {
      label: "Waka Kurikulum",
      subtitle: "Fokus pada jadwal, kalender akademik, silabus, dan beban mengajar.",
      actions: [
        { label: "Pantau Jadwal", tab: "generate", icon: Calendar, tone: "primary" },
        { label: "Beban Mengajar", tab: "beban", icon: Activity, tone: "white" },
        { label: "Silabus & Modul", tab: "modul_ajar", icon: BookOpen, tone: "white" },
      ]
    },
    kesiswaan: {
      label: "Waka Kesiswaan",
      subtitle: "Fokus pada presensi siswa, surat izin & sakit, kedisiplinan, dan prestasi.",
      actions: [
        { label: "Presensi Siswa", tab: "hikvision_report_siswa", icon: CheckCircle2, tone: "primary" },
        { label: "Izin & Sakit", tab: "kedisiplinan_absensi", icon: FileSpreadsheet, tone: "white" },
        { label: "Piket & Tatib", tab: "kedisiplinan_piket", icon: Shield, tone: "white" },
      ]
    },
    sarpras: {
      label: "Waka Sarpras",
      subtitle: "Fokus pada ruangan, denah, fasilitas, dan pemakaian ruang.",
      actions: [
        { label: "Data Ruangan", tab: "ruangan", icon: DoorOpen, tone: "primary" },
        { label: "Denah Bangunan", tab: "denah", icon: School, tone: "white" },
        { label: "Pantau Jadwal", tab: "generate", icon: Calendar, tone: "white" },
      ]
    },
    humas: {
      label: "Waka Humas",
      subtitle: "Fokus pada informasi publik, pesan dashboard, dan tampilan web.",
      actions: [
        { label: "Pesan & Info", tab: "pesan", icon: Activity, tone: "primary" },
        { label: "Tampilan Web", tab: "tampilan", icon: TrendingUp, tone: "white" },
        { label: "Kalender", tab: "akademik", icon: Calendar, tone: "white" },
      ]
    },
    hubin: {
      label: "Waka Hubin",
      subtitle: "Fokus pada Manajemen PKL, Data Siswa Praktik, dan Mitra DUDI.",
      actions: [
        { label: "Data Siswa PKL", tab: "pkl_data_siswa", icon: Users, tone: "primary" },
        { label: "Jurnal & Logbook", tab: "pkl_jurnal", icon: BookOpen, tone: "white" },
        { label: "Mitra DUDI", tab: "pkl_data_perusahaan", icon: Building2, tone: "white" },
      ]
    }
  };
  const wakaProfile = wakaProfiles[activeDivision] || wakaProfiles.kurikulum;

  const dashboardMode = (() => {
    if (isTU) return {
      label: "Dashboard Tata Usaha",
      subtitle: "Ringkasan administrasi sekolah, rekap absensi, persuratan, dan data siswa.",
      badge: "Tata Usaha",
      actions: [
        { label: "Data Siswa", tab: "siswa", icon: Users },
        { label: "Laporan Absensi", tab: "laporan_absensi", icon: CheckCircle2 },
        { label: "E-Surat", tab: "esurat", icon: FileText },
      ]
    };
    if (isKepsek) return {
      label: "Dashboard Kepala Sekolah",
      subtitle: "Pantau kondisi sekolah, jadwal, rekap absensi, dan aktivitas terbaru.",
      badge: "Level 2 · Monitoring",
      actions: [
        { label: "Pantau Jadwal", tab: "generate", icon: Calendar },
        { label: "Rekap Kehadiran", tab: "laporan_absensi", icon: CheckCircle2 },
        { label: "Pesan Dashboard", tab: "pesan", icon: Activity },
      ]
    };
    if (isWaka) return {
      label: `Dashboard ${wakaProfile.label}`,
      subtitle: wakaProfile.subtitle,
      badge: "Level 3 · Bidang",
      actions: wakaProfile.actions
    };
    if (isBK) return {
      label: "Dashboard Bimbingan Konseling (BK)",
      subtitle: "Monitoring kedisiplinan siswa, konseling, buku pembinaan, dan rekap prestasi.",
      badge: "Layanan Siswa",
      actions: [
        { label: "Layanan BK", tab: "kedisiplinan_bpbk", icon: Shield },
        { label: "Izin & Sakit", tab: "kedisiplinan_absensi", icon: CheckCircle2 },
        { label: "Prestasi Siswa", tab: "riwayat_prestasi", icon: Activity },
      ]
    };
    if (isSuperAdmin) return {
      label: "Dashboard Admin (Terpadu)",
      subtitle: "Ringkasan sistem terpadu (Kurikulum, Kesiswaan, Sarpras, & Humas). Kelola jadwal, fasilitas, SDM, dan konfigurasi utama.",
      badge: "Level 1 · Akses Penuh",
      actions: [
        { label: "Buat Jadwal", tab: "generate", icon: Calendar },
        { label: "Rekap Absensi", tab: "absensi", icon: CheckCircle2 },
        { label: "Kelola Ruangan", tab: "ruangan", icon: DoorOpen },
        { label: "Tampilan Web", tab: "tampilan", icon: TrendingUp },
      ]
    };
    return {
      label: "Dashboard",
      subtitle: "Ringkasan aktivitas dan data yang tersedia untuk akun Anda.",
      badge: "Akses Pengguna",
      actions: []
    };
  })();

  const teacherCode = currentUser?.code;
  const teacherData = useMemo(() => teachers.find((t) => t.code === teacherCode) || {}, [teachers, teacherCode]);

  const { myTeachingLoads, totalBebanJam, myClasses } = useMemo(() => {
    if (!isTeacher) return { myTeachingLoads: [], totalBebanJam: 0, myClasses: 0 };
    const rawLoads = teachingLoads.filter((load) => String(load.teacherCode || "").split(",").map((c) => c.trim()).includes(teacherCode));
    const matchesGrade = (targetGrade, className) => {
      if (!targetGrade || targetGrade === "All") return true;
      return String(targetGrade).split(",").map((g) => g.trim()).filter(Boolean).some((g) => String(className || "").startsWith(`${g} `));
    };
    const total = rawLoads.reduce((sum, load) => {
      const loadMajor = String(load.targetMajor || "All").trim().toLowerCase();
      const matchingClassesCount = classes.filter((cls) =>
        matchesGrade(load.targetGrade, cls.name) &&
        (loadMajor === "all" || String(cls.major || "").trim().toLowerCase() === loadMajor)
      ).length;
      const maxClasses = Number.parseInt(load.maxClasses, 10) || 0;
      const effectiveClasses = maxClasses > 0 ? Math.min(maxClasses, matchingClassesCount) : 0;
      return sum + ((Number(load.duration) || 0) * effectiveClasses);
    }, 0);
    const mClasses = rawLoads.reduce((sum, load) => {
      const loadMajor = String(load.targetMajor || "All").trim().toLowerCase();
      const matchingClassesCount = classes.filter((cls) =>
        matchesGrade(load.targetGrade, cls.name) &&
        (loadMajor === "all" || String(cls.major || "").trim().toLowerCase() === loadMajor)
      ).length;
      const maxClasses = Number.parseInt(load.maxClasses, 10) || 0;
      return sum + (maxClasses > 0 ? Math.min(maxClasses, matchingClassesCount) : 0);
    }, 0);

    // Deduplicate loads for table display to prevent identical or redundant rows
    const uniqueLoads = [];
    const seenMap = new Map();
    for (const load of rawLoads) {
      const normSub = String(load.subject || "").trim().toLowerCase();
      const normDur = String(load.duration || "").trim();
      const key = `${normSub}_${normDur}`;
      if (!seenMap.has(key)) {
        seenMap.set(key, load);
        uniqueLoads.push(load);
      } else {
        const existing = seenMap.get(key);
        const existingIsGeneric = !existing.targetMajor || existing.targetMajor === "All" || existing.targetGrade === "All";
        const newIsSpecific = (load.targetMajor && load.targetMajor !== "All") || (load.targetGrade && load.targetGrade !== "All");
        if (existingIsGeneric && newIsSpecific) {
          const idx = uniqueLoads.indexOf(existing);
          if (idx !== -1) uniqueLoads[idx] = load;
          seenMap.set(key, load);
        }
      }
    }

    return { myTeachingLoads: uniqueLoads, totalBebanJam: total, myClasses: mClasses };
  }, [classes, isTeacher, teachingLoads, teacherCode]);

  const syllabuses = useAppStore((state) => state.syllabuses);
  const activityLogs = useAppStore((state) => state.activityLogs);
  const dashboardMessages = useAppStore((state) => state.dashboardMessages);
  const updateDashboardMessage = useAppStore((state) => state.updateDashboardMessage);
  const removeDashboardMessage = useAppStore((state) => state.removeDashboardMessage);
  const featureSettings = useAppStore((state) => state.featureSettings);
  const attendanceRecords = useAppStore((state) => state.attendanceRecords);
  const academicCalendar = useAppStore((state) => state.academicCalendar);
  const calendarCategories = useAppStore((state) => state.calendarCategories);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [activityPage, setActivityPage] = React.useState(0);
  const [dashLogs, setDashLogs] = React.useState(null);
  const [logsLoading, setLogsLoading] = React.useState(true);
  const [logPages, setLogPages] = React.useState({});
  const [showPanduan, setShowPanduan] = React.useState(false);
  const [activeLogTab, setActiveLogTab] = React.useState('histori');
  const [activeMiddleTab, setActiveMiddleTab] = React.useState('ringkasan');
  const [showMobileNotif, setShowMobileNotif] = React.useState(false);
  const [showMobileProfileModal, setShowMobileProfileModal] = React.useState(false);
  const [showAllAnnouncementsModal, setShowAllAnnouncementsModal] = React.useState(false);
  const [activeAnnouncementDetail, setActiveAnnouncementDetail] = React.useState(null);

  const handleLihatSemuaPengumuman = () => {
    const userRole = (currentUser?.role || '').toLowerCase();
    if (['admin', 'superadmin', 'kepsek'].includes(userRole) || (userRole === 'waka' && (currentUser?.division || '').toLowerCase() === 'humas')) {
      setActiveTab('pesan');
    } else {
      setShowAllAnnouncementsModal(true);
    }
  };

  const triggerLogout = () => {
    if (handleLogout) {
      handleLogout();
    } else {
      sessionStorage.removeItem('school_schedule_session_v1');
      localStorage.removeItem('school_schedule_session_v1');
      window.location.reload();
    }
  };

  // NOTE: Dashboard logs are fetched by SharedDashboardLogs component — no duplicate polling needed here.
  React.useEffect(() => { setLogsLoading(false); }, []);

  const mySyllabuses = useMemo(() => {
    if (!isTeacher) return 0;
    return syllabuses.filter((s) => String(s.teacherCode || "").split(",").map((c) => c.trim()).includes(teacherCode)).length;
  }, [isTeacher, syllabuses, teacherCode]);

  const timeSlots = useDataStore((state) => state.timeSlots) || {};
  const [selectedTodayClassIdx, setSelectedTodayClassIdx] = useState(0);

  const todayClasses = useMemo(() => {
    if (!teacherCode || !schedule) return [];
    const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const currentDay = dayNames[new Date().getDay()];
    const todaySched = schedule.filter(s => {
      const isTeacherMatch = String(s.teacherCode || "").split(",").map(c => c.trim()).includes(teacherCode);
      const isDayMatch = String(s.day || "").trim().toLowerCase() === currentDay.toLowerCase();
      return isTeacherMatch && isDayMatch;
    });

    const dailySlots = timeSlots[currentDay] || [];
    const getSlotInfo = (slotId) => {
      let counter = 0;
      for (let i = 0; i < dailySlots.length; i++) {
        const slot = dailySlots[i];
        if (!slot.isBreak) {
          counter++;
          if (slot.id === slotId) return { index: counter, label: slot.label || '' };
        }
      }
      return { index: null, label: '' };
    };

    const mapped = todaySched.map((s, idx) => {
      const info = s.slotId ? getSlotInfo(s.slotId) : {};
      const jamNum = Number(s.jamKe) || info.index || (idx + 1);
      return {
        ...s,
        subject: s.subject || s.subjectName || "Mata Pelajaran",
        className: s.className || s.targetGrade || "-",
        academicStatus: getAcademicDayStatus(
          new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }),
          academicCalendar, calendarCategories, s.className || s.targetGrade || ''
        ),
        jamStart: jamNum,
        jamEnd: jamNum,
        room: s.roomName || s.roomId || "R. Kelas",
        timeLabel: info.label || s.time || '',
        slotId: s.slotId
      };
    });

    // Group consecutive slots for the same class and subject (Mapel Blok)
    const groupedMap = new Map();
    mapped.forEach(item => {
      const key = `${item.className}-${item.subject}-${item.room}`;
      if (!groupedMap.has(key)) groupedMap.set(key, []);
      groupedMap.get(key).push(item);
    });

    const result = [];
    groupedMap.forEach((groupItems) => {
      groupItems.sort((a, b) => a.jamStart - b.jamStart);
      const first = groupItems[0];
      const last = groupItems[groupItems.length - 1];
      const minJam = first.jamStart;
      const maxJam = last.jamStart;

      let rangeTime = first.timeLabel;
      if (groupItems.length > 1 && first.timeLabel && last.timeLabel) {
        const startPart = first.timeLabel.split('-')[0]?.trim();
        const endPart = last.timeLabel.split('-')[1]?.trim();
        if (startPart && endPart) rangeTime = `${startPart} - ${endPart}`;
      }

      result.push({
        ...first,
        jamStart: minJam,
        jamEnd: maxJam,
        jamLabel: minJam === maxJam ? `Jam Ke-${minJam}` : `Jam ${minJam} - ${maxJam}`,
        timeLabel: rangeTime || '',
        totalHours: groupItems.length
      });
    });

    return result.sort((a, b) => a.jamStart - b.jamStart);
  }, [schedule, teacherCode, timeSlots, academicCalendar, calendarCategories]);

  // Cari index kelas yang sedang berlangsung atau yang terdekat berikutnya
  const activeClassIdx = useMemo(() => {
    if (!todayClasses.length) return 0;
    const now = new Date();
    const curHhMm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    for (let i = 0; i < todayClasses.length; i++) {
      const tc = todayClasses[i];
      if (tc.timeLabel && tc.timeLabel.includes('-')) {
        const [start, end] = tc.timeLabel.split('-').map(t => t.trim().replace('.', ':'));
        if (curHhMm >= start && curHhMm <= end) return i;
      }
    }
    for (let i = 0; i < todayClasses.length; i++) {
      const tc = todayClasses[i];
      if (tc.timeLabel && tc.timeLabel.includes('-')) {
        const [start] = tc.timeLabel.split('-').map(t => t.trim().replace('.', ':'));
        if (curHhMm < start) return i;
      }
    }
    return 0;
  }, [todayClasses]);

  const selectedClass = todayClasses[selectedTodayClassIdx] || todayClasses[activeClassIdx] || todayClasses[0];

  const todayWibStr = getSchoolDate();
  const todayCalendarNote = useMemo(
    () => resolveDashboardCalendarNote({
      dateStr: todayWibStr,
      academicCalendar,
      calendarCategories,
      targetClassOrRole: '',
    }),
    [todayWibStr, academicCalendar, calendarCategories]
  );

  const [recentTeacherJournals, setRecentTeacherJournals] = useState([]);
  const pastCheckDates = useMemo(() => getRecentPastSchoolDates(todayWibStr, 14), [todayWibStr]);

  useEffect(() => {
    if (!teacherCode || pastCheckDates.length === 0) {
      setRecentTeacherJournals([]);
      return undefined;
    }
    let sessionId = currentUser?.sessionId || null;
    if (!sessionId) {
      try {
        const raw = sessionStorage.getItem('school_schedule_session_v1') || localStorage.getItem('school_schedule_session_v1');
        sessionId = raw ? JSON.parse(raw)?.sessionId || null : null;
      } catch {
        sessionId = null;
      }
    }
    if (!sessionId) return undefined;

    const controller = new AbortController();
    const start = pastCheckDates[pastCheckDates.length - 1];
    const end = pastCheckDates[0];
    fetch(`/api/jurnal/harian?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}&limit=500`, {
      headers: { 'X-Session-Id': `${sessionId}` },
      signal: controller.signal,
    })
      .then(res => (res.ok ? res.json() : null))
      .then(payload => {
        if (!controller.signal.aborted && payload?.ok && Array.isArray(payload.data)) {
          setRecentTeacherJournals(payload.data);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [teacherCode, currentUser?.sessionId, pastCheckDates]);

  const missedJournals = useMemo(
    () => computeTeacherMissedJournals({
      teacherCode,
      teacherAliases: [currentUser?.code, currentUser?.id, currentUser?.username],
      schedule,
      journals: recentTeacherJournals,
      academicCalendar,
      calendarCategories,
      dates: pastCheckDates,
    }),
    [teacherCode, currentUser?.code, currentUser?.id, currentUser?.username, schedule, recentTeacherJournals, academicCalendar, calendarCategories, pastCheckDates]
  );

  const myAttendanceInfo = useMemo(() => {
    const todayWib = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    const myCode = String(teacherCode || currentUser?.username || currentUser?.id || '').trim().toLowerCase();
    const myName = String(currentUser?.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

    // Cek log biometrik hari ini dari dashLogs
    const biometricLogs = [...(dashLogs?.teacherLogs || []), ...(dashLogs?.staffLogs || [])];
    const myBio = biometricLogs.find(l => {
      const lCode = String(l.employee_id || l.username || l.nis || '').trim().toLowerCase();
      const lName = String(l.name || l.student_name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const lDate = String(l.timestamp || l.created_at || '').slice(0, 10);
      return (lCode === myCode || (myName && lName && lName === myName)) && (!lDate || lDate === todayWib);
    });

    if (myBio) {
      const rawTime = String(myBio.timestamp || myBio.created_at || '').replace('T', ' ');
      const timeStr = rawTime.length >= 16 ? rawTime.substring(11, 16) : 'Tercatat';
      const isLate = myBio.status === 'terlambat';
      return {
        isAttended: true,
        status: isLate ? 'Terlambat' : 'Hadir',
        time: timeStr !== 'Tercatat' ? `${timeStr} WIB` : 'Tercatat',
        source: 'Mesin Biometrik'
      };
    }

    // Cek record manual di attendanceRecords
    const myRecord = (attendanceRecords || []).find(r => {
      const rCode = String(r.teacherCode || r.username || '').trim().toLowerCase();
      const rDate = String(r.date || '').slice(0, 10);
      return (rCode === myCode) && rDate === todayWib;
    });

    if (myRecord) {
      const isLate = String(myRecord.status || '').toLowerCase() === 'terlambat';
      return {
        isAttended: true,
        status: isLate ? 'Terlambat' : (myRecord.status || 'Hadir'),
        time: myRecord.time ? `${String(myRecord.time).slice(0, 5)} WIB` : 'Tercatat',
        source: myRecord.mode || 'Presensi Mandiri'
      };
    }

    if (todayCalendarNote?.isHoliday) {
      return {
        isAttended: false,
        isHoliday: true,
        status: todayCalendarNote.badgeLabel || 'Libur',
        time: 'Libur',
        source: todayCalendarNote.title
      };
    }

    if (todayCalendarNote?.exemptAttendance) {
      return {
        isAttended: false,
        isHoliday: false,
        isExempt: true,
        status: todayCalendarNote.badgeLabel || 'Agenda',
        time: 'Agenda',
        source: todayCalendarNote.title
      };
    }

    return {
      isAttended: false,
      status: 'Belum Presensi',
      time: '--:--',
      source: 'Belum Scan'
    };
  }, [teacherCode, currentUser, dashLogs, attendanceRecords, todayCalendarNote]);

  // Hooks harus selalu dipanggil di level atas komponen (bukan di dalam conditional)
  const students = useDataStore((state) => state.students) || [];
  // staffsStore dan studentsStore untuk view Kepsek/Admin — harus di level atas agar tidak melanggar Rules of Hooks
  const staffsStore = useDataStore((state) => state.staffs) || [];
  const studentsStore = students; // alias — students sudah include semua

  // Fallback siswaStats safe definition in DashboardPage level to prevent ReferenceError
  const siswaStats = useMemo(() => {
    const list = dashLogs?.hikvisionStudentToday || [];
    return {
      Hadir: list.length || 0,
      Terlambat: 0,
      Izin: 0,
      Sakit: 0,
      Alpa: 0,
      total: list.length || 0,
      totalSiswaInSchool: students.length || 0
    };
  }, [dashLogs?.hikvisionStudentToday, students.length]);

  const teacherShortcuts = useMemo(() => {
    if (!isTeacher) return [];
    const teacherSubrole = (currentUser?.subrole || '').toLowerCase().trim();
    const teacherDiv = (currentUser?.division || '').toLowerCase().trim();
    const isWalas = Boolean(currentUser?.isWalas || currentUser?.walasClass || teacherSubrole === 'walikelas');
    const canPiket = typeof checkIsAllowed === 'function' ? checkIsAllowed('kedisiplinan_piket', null) : true;
    const isBKRole = isBK || teacherSubrole === 'bpbk' || teacherSubrole === 'bk' || teacherDiv === 'bk' || teacherDiv === 'bpbk' || Boolean(currentUser?.isBK || currentUser?.isBPBK);
    const isKesiswaanSubrole = Boolean(currentUser?.isKesiswaan) || ['pembina_osis', 'sekretaris_osis', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'kesiswaan', 'waka_kesiswaan'].includes(teacherSubrole) || teacherDiv === 'kesiswaan' || teacherDiv === 'osis' || isWakaKesiswaan;

    let shortcuts = [];
    if (isBKRole) {
      shortcuts = [
        { label: "BK & Piket", icon: "/icons/013-shield.svg", color: "bg-rose-50 text-rose-600", tab: "kedisiplinan_bpbk" },
        { label: "Prestasi Siswa", icon: "/icons/063-follow.svg", color: "bg-indigo-50 text-indigo-600", tab: "riwayat_prestasi" },
        { label: "Kehadiran Siswa", icon: "/icons/079-checklist.svg", color: "bg-amber-50 text-amber-600", tab: "hikvision_report_siswa" },
        { label: "Izin & Sakit", icon: "/icons/079-checklist.svg", color: "bg-emerald-50 text-emerald-600", tab: "kedisiplinan_absensi" },
        { label: "Data Siswa", icon: "/icons/045-account.svg", color: "bg-purple-50 text-purple-600", tab: "siswa" },
        { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", tab: "jurnal_harian" },
        { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
        { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-sky-50 text-sky-600", tab: "akademik" },
      ];
    } else if (isKesiswaanSubrole) {
      shortcuts = [
        ...(canPiket ? [{ label: "Piket & BK", icon: "/icons/013-shield.svg", color: "bg-rose-50 text-rose-600", tab: "kedisiplinan_piket" }] : []),
        { label: "Kehadiran Siswa", icon: "/icons/079-checklist.svg", color: "bg-sky-50 text-sky-600", tab: "hikvision_report_siswa" },
        { label: "Izin & Sakit", icon: "/icons/079-checklist.svg", color: "bg-teal-50 text-teal-600", tab: "kedisiplinan_absensi" },
        { label: "Prestasi Siswa", icon: "/icons/063-follow.svg", color: "bg-indigo-50 text-indigo-600", tab: "riwayat_prestasi" },
        { label: "Layanan BK", icon: "/icons/013-shield.svg", color: "bg-rose-50 text-rose-600", tab: "kedisiplinan_bpbk" },
        { label: "Data Siswa", icon: "/icons/045-account.svg", color: "bg-purple-50 text-purple-600", tab: "siswa" },
        { label: "Rekap Jurnal", icon: "/icons/092-file.svg", color: "bg-cyan-50 text-cyan-600", tab: "rekap_jurnal_kelas" },
        { label: "Aturan Tatib", icon: "/icons/013-shield.svg", color: "bg-amber-50 text-amber-600", tab: "tatib_skor" },
        { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", tab: "jurnal_harian" },
        { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
        { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-emerald-50 text-emerald-600", tab: "akademik" },
      ];
    } else if (['sekretaris_kurikulum', 'anggota_kurikulum'].includes(teacherSubrole)) {
      shortcuts = [
        { label: "Pantau Jadwal", icon: "/icons/011-schedule.svg", color: "bg-emerald-50 text-emerald-600", tab: "generate" },
        { label: "Beban Mengajar", icon: "/icons/035-graph bar.svg", color: "bg-amber-50 text-amber-600", tab: "beban" },
        { label: "Silabus & Modul", icon: "/icons/092-file.svg", color: "bg-indigo-50 text-indigo-600", tab: "modul_ajar" },
        { label: "Ketersediaan", icon: "/icons/086-calendar.svg", color: "bg-sky-50 text-sky-600", tab: "ketersediaan" },
        { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", tab: "jurnal_harian" },
        { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
        { label: "Kehadiran Guru", icon: "/icons/079-checklist.svg", color: "bg-cyan-50 text-cyan-600", tab: "absensiguru" },
        { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-amber-50 text-amber-600", tab: "akademik" },
      ];
    } else if (['sekretaris_hubin', 'anggota_hubin'].includes(teacherSubrole)) {
      shortcuts = [
        { label: "Dashboard PKL", icon: "/icons/035-graph bar.svg", color: "bg-purple-50 text-purple-600", tab: "pkl_dashboard" },
        { label: "Siswa PKL", icon: "/icons/045-account.svg", color: "bg-sky-50 text-sky-600", tab: "pkl_data_siswa" },
        { label: "Mitra DUDI", icon: "/icons/008-warehouse.svg", color: "bg-amber-50 text-amber-600", tab: "pkl_data_perusahaan" },
        { label: "Jurnal PKL", icon: "/icons/092-file.svg", color: "bg-emerald-50 text-emerald-600", tab: "pkl_jurnal" },
        { label: "Administrasi PKL", icon: "/icons/092-file.svg", color: "bg-indigo-50 text-indigo-600", tab: "pkl_administrasi" },
        { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", tab: "jurnal_harian" },
        { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
        { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-amber-50 text-amber-600", tab: "akademik" },
      ];
    } else if (['sekretaris_sarpras', 'anggota_sarpras'].includes(teacherSubrole)) {
      shortcuts = [
        { label: "Data Ruangan", icon: "/icons/016-map pin.svg", color: "bg-amber-50 text-amber-600", tab: "ruangan" },
        { label: "Denah Bangunan", icon: "/icons/008-warehouse.svg", color: "bg-emerald-50 text-emerald-600", tab: "denah" },
        { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", tab: "jurnal_harian" },
        { label: "Jadwal KBM", icon: "/icons/011-schedule.svg", color: "bg-indigo-50 text-indigo-600", tab: "generate" },
        { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
        { label: "Kehadiran Guru", icon: "/icons/079-checklist.svg", color: "bg-sky-50 text-sky-600", tab: "absensiguru" },
        { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-amber-50 text-amber-600", tab: "akademik" },
        { label: "Pesan", icon: "/icons/087-chat.svg", color: "bg-indigo-50 text-indigo-600", tab: "pesan" },
      ];
    } else if (isWalas) {
      // Guru yang bertugas sebagai Wali Kelas: Fokus pada siswa binaan & kegiatan KBM
      shortcuts = [
        { label: "Laporan Walas", icon: "/icons/063-follow.svg", color: "bg-emerald-50 text-emerald-600", tab: "walas_report" },
        { label: "Surat Izin/Sakit", icon: "/icons/079-checklist.svg", color: "bg-sky-50 text-sky-600", tab: "kedisiplinan_absensi" },
        { label: "Catatan Walas", icon: "/icons/023-pencil.svg", color: "bg-amber-50 text-amber-600", tab: "catatan_walikelas" },
        { label: "Rekap Jurnal", icon: "/icons/092-file.svg", color: "bg-cyan-50 text-cyan-600", tab: "rekap_jurnal_kelas" },
        { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", tab: "jurnal_harian" },
        { label: "Jadwal", icon: "/icons/011-schedule.svg", color: "bg-indigo-50 text-indigo-600", tab: "generate" },
        { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
        { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-rose-50 text-rose-600", tab: "akademik" },
      ];
    } else {
      // Guru Pengajar Biasa (Bukan Walas, Bukan Tim Khusus)
      shortcuts = [
        { label: "Jurnal KBM", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", tab: "jurnal_harian" },
        { label: "Jadwal KBM", icon: "/icons/011-schedule.svg", color: "bg-emerald-50 text-emerald-600", tab: "generate" },
        { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
        { label: "Presensi Guru", icon: "/icons/079-checklist.svg", color: "bg-sky-50 text-sky-600", tab: "absensiguru" },
        { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-rose-50 text-rose-600", tab: "akademik" },
        { label: "Pesan", icon: "/icons/087-chat.svg", color: "bg-cyan-50 text-cyan-600", tab: "pesan" },
      ];
    }
    const fallbackPriority = isWalas ? [
      { label: "Rekap Jurnal", icon: "/icons/092-file.svg", color: "bg-cyan-50 text-cyan-600", tab: "rekap_jurnal_kelas" },
      { label: "Laporan Walas", icon: "/icons/063-follow.svg", color: "bg-sky-50 text-sky-600", tab: "walas_report" },
      { label: "Pesan", icon: "/icons/087-chat.svg", color: "bg-indigo-50 text-indigo-600", tab: "pesan" }
    ] : [
      { label: "Jadwal KBM", icon: "/icons/011-schedule.svg", color: "bg-emerald-50 text-emerald-600", tab: "generate" },
      { label: "Modul Ajar", icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", tab: "modul_ajar" },
      { label: "Kalender", icon: "/icons/086-calendar.svg", color: "bg-emerald-50 text-emerald-600", tab: "akademik" },
      { label: "Pesan", icon: "/icons/087-chat.svg", color: "bg-indigo-50 text-indigo-600", tab: "pesan" }
    ];
    return ensureFourOrEightShortcuts(shortcuts, checkIsAllowed, fallbackPriority);
  }, [isTeacher, currentUser?.subrole, currentUser?.isWalas, currentUser?.walasClass, checkIsAllowed]);

  const myStudentsCount = useMemo(() => {
    if (!isTeacher) return 0;
    const normCls = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const walasKey = normCls(currentUser?.walasClass);
    if (walasKey) {
      return (students || []).filter(s => {
        const candidates = [s.class_name, s.kelas, s.className, s.class_id, s.class].map(normCls).filter(Boolean);
        return candidates.includes(walasKey);
      }).length;
    }
    const taughtClassSet = new Set(
      (schedule || [])
        .filter(item => String(item.teacherCode || '').split(',').map(c => c.trim()).includes(teacherCode))
        .map(item => normCls(item.className || item.class_name || item.targetGrade))
        .filter(Boolean)
    );
    if (taughtClassSet.size === 0) return 0;
    return (students || []).filter(s => {
      const candidates = [s.class_name, s.kelas, s.className, s.class_id, s.class].map(normCls).filter(Boolean);
      return candidates.some(c => taughtClassSet.has(c));
    }).length;
  }, [isTeacher, students, currentUser?.walasClass, schedule, teacherCode]);

  const todayTotalJp = useMemo(
    () => todayClasses.reduce((sum, item) => sum + (Number(item.totalHours) || Math.max(1, (Number(item.jamEnd) || 1) - (Number(item.jamStart) || 1) + 1)), 0),
    [todayClasses]
  );

  const teacherStatCards = useMemo(() => [
    { label: "Siswa Saya", value: myStudentsCount, icon: "/icons/045-account.svg", color: "bg-cyan-50 text-cyan-600" },
    { label: "Kelas Saya", value: myClasses || 0, icon: "/icons/066-education.svg", color: "bg-amber-50 text-amber-600" },
    { label: "JP Aktual/Minggu", value: `${totalBebanJam || 0} JP`, icon: "/icons/035-graph bar.svg", color: "bg-indigo-50 text-indigo-600" },
    { label: "Modul Ajar", value: mySyllabuses || 0, icon: "/icons/092-file.svg", color: "bg-emerald-50 text-emerald-600" },
  ], [myStudentsCount, myClasses, totalBebanJam, mySyllabuses]);

  // ===================== GURU VIEW (early return) =====================
  if (isTeacher) {
    return (
      <div className="max-w-[1800px] mx-auto w-full flex-1 flex flex-col gap-3.5 animate-in fade-in duration-300 pb-24 sm:pb-8">
        {/* ======= MOBILE APP HERO GREETING HEADER (SINGLE COHESIVE ROW + FULL READABLE NAME) ======= */}
        <div className="sm:hidden flex items-start justify-between gap-2.5 pt-1 pb-0.5 relative z-20">
          {/* Left: Avatar + Unclipped Full Name */}
          <div className="relative min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setShowMobileProfileModal(prev => !prev)}
              className="flex items-center gap-3 min-w-0 text-left cursor-pointer group bg-transparent border-none p-0 focus:outline-none w-full"
              title="Lihat Profil & Pengaturan"
            >
              <div
                className="w-10 h-10 rounded-[var(--ui-radius-control)] text-white font-black text-xs flex items-center justify-center shrink-0 group-active:scale-95 transition-transform"
                style={{ backgroundColor: "var(--ui-primary, #064e3b)" }}
              >
                {getInitials(currentUser?.name || currentUser?.username)}
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <h1 className="text-[13.5px] font-black text-slate-800 dark:text-white tracking-tight leading-snug break-words group-hover:text-[var(--ui-primary)] transition-colors">
                  Hai, {currentUser?.name || currentUser?.username || 'Bapak/Ibu Guru'}
                </h1>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-semibold leading-tight break-words mt-0.5">
                  {userRolesDisplay}
                </span>
              </div>
            </button>

            {/* ======= TOP-LEFT DROPDOWN PROFILE POPOVER ======= */}
            {showMobileProfileModal && (
              <div
                className="absolute left-0 top-14 w-[calc(100vw-32px)] max-w-[320px] bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] shadow-xl p-4 z-[999999] flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-200 text-left"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 shrink-0">
                  <span className="font-black text-xs text-slate-800 tracking-tight">Profil &amp; Pengaturan</span>
                  <button
                    type="button"
                    onClick={() => setShowMobileProfileModal(false)}
                    className="text-slate-400 hover:text-slate-600 text-[10px] font-black bg-transparent border-none p-0 cursor-pointer uppercase tracking-wider"
                  >
                    TUTUP
                  </button>
                </div>

                <div className="bg-slate-50 rounded-[var(--ui-radius-control)] p-3 border border-slate-200/70 flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-full text-white font-black text-xs flex items-center justify-center border-2 border-white shrink-0"
                    style={{ background: "var(--ui-primary)" }}
                  >
                    {getInitials(currentUser?.name || currentUser?.username)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-black text-slate-800 truncate leading-snug">{currentUser?.name || currentUser?.username || 'Guru'}</h4>
                    <p className="text-[10.5px] font-semibold text-slate-400 truncate">@{currentUser?.username || 'user'}</p>
                    <span className="inline-block text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-[var(--ui-radius-pill)] bg-white text-slate-600 mt-0.5 border border-slate-200/70 truncate max-w-full">
                      {userRolesDisplay}
                    </span>
                  </div>
                </div>

                {/* TABBAR STYLE SELECTOR TOGGLE */}
                <div className="bg-slate-50 rounded-[var(--ui-radius-small)] p-2.5 border border-slate-200/70 flex flex-col gap-1.5">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Gaya TabBar Navigasi Mobile
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant={(localStorage.getItem('kurmon_tabbar_style') || 'floating') === 'floating' ? 'primary' : 'ghost'}
                      onClick={() => {
                        localStorage.setItem('kurmon_tabbar_style', 'floating');
                        window.dispatchEvent(new Event('kurmon_tabbar_style_changed'));
                      }}
                      className={`py-1.5 px-2 text-[10.5px] flex items-center justify-center gap-1 shrink-0 ${(localStorage.getItem('kurmon_tabbar_style') || 'floating') !== 'floating' ? 'text-slate-500' : ''
                        }`}
                    >
                      Mengambang
                    </Button>
                    <Button
                      variant={localStorage.getItem('kurmon_tabbar_style') === 'stay' ? 'primary' : 'ghost'}
                      onClick={() => {
                        localStorage.setItem('kurmon_tabbar_style', 'stay');
                        window.dispatchEvent(new Event('kurmon_tabbar_style_changed'));
                      }}
                      className={`py-1.5 px-2 text-[10.5px] flex items-center justify-center gap-1.5 shrink-0 ${localStorage.getItem('kurmon_tabbar_style') !== 'stay' ? 'text-slate-500' : ''
                        }`}
                    >
                      Menempel
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileProfileModal(false);
                      if (onOpenProfile) onOpenProfile();
                    }}
                    className="w-full py-2.5 px-3 rounded-[var(--ui-radius-control)] bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border border-[var(--ui-border-soft)] active:scale-98"
                  >
                    Edit Profil &amp; Kata Sandi
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileProfileModal(false);
                      triggerLogout();
                    }}
                    className="w-full py-2.5 px-3 rounded-[var(--ui-radius-control)] bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border border-rose-200/70 active:scale-98"
                  >
                    Keluar Akun (Logout)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Compact Utility Icons */}
          <div className="shrink-0 flex items-center gap-1.5 pt-0.5">
            <ThemeToggleButton size={16} className="bg-slate-100/80 dark:bg-[#18181C]" />
            <button
              type="button"
              onClick={() => setShowMobileNotif(true)}
              className="relative w-9 h-9 rounded-[var(--ui-radius-control)] bg-slate-100/80 dark:bg-[#18181C] flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#222228] active:scale-95 transition-all cursor-pointer"
              title="Notifikasi"
            >
              <Bell size={16} strokeWidth={2.1} />
              {todayClasses && todayClasses.length > 0 && !todayCalendarNote?.isHoliday && (
                <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--ui-primary)] text-white text-[9px] font-black flex items-center justify-center border border-white absolute -top-1 -right-1">
                  {todayClasses.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ======= MOBILE REFERENCE DASHBOARD LAYOUT (< sm) ======= */}
        <div className="sm:hidden flex flex-col gap-3 text-left mb-2">

          {/* 1. HERO BANNER PROMO / PENGUMUMAN (COLORFUL GRADIENT + CONSISTENT RADIUS) */}
          <div
            role="button"
            tabIndex="0"
            onClick={() => {
              if (dashboardMessages && dashboardMessages.length > 0) {
                setActiveAnnouncementDetail(dashboardMessages[0]);
              } else {
                setActiveTab('absensiguru');
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                if (dashboardMessages && dashboardMessages.length > 0) {
                  setActiveAnnouncementDetail(dashboardMessages[0]);
                } else {
                  setActiveTab('absensiguru');
                }
              }
            }}
            className="relative overflow-hidden rounded-[var(--ui-radius-card)] p-4 text-white cursor-pointer active:scale-[0.99] transition-transform"
            style={{ backgroundColor: "var(--ui-primary, #16a34a)" }}
          >
            <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/15 pointer-events-none" />
            <div className="absolute right-8 -bottom-10 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
            <div className="relative z-10 flex items-center justify-between gap-2">
              {(() => {
                const st = String(myAttendanceInfo?.status || '').toLowerCase();
                const hr = new Date().getHours();
                let mascotSrc = '/maskot/05-Ekspresi/kara-penasaran.svg';
                let headline = 'Jangan Lupa Absen!';
                let subNote = '';
                if (dashboardMessages && dashboardMessages.length > 0) {
                  mascotSrc = '/maskot/05-Ekspresi/kara-antusias.svg';
                  headline = dashboardMessages[0].title;
                } else if (todayCalendarNote?.isHoliday && !myAttendanceInfo?.isAttended) {
                  mascotSrc = missedJournals.length > 0
                    ? '/maskot/05-Ekspresi/kara-penasaran.svg'
                    : '/maskot/05-Ekspresi/kara-senyum.svg';
                  headline = todayCalendarNote.title;
                  subNote = missedJournals.length > 0
                    ? `Hari ini libur, tapi ada ${missedJournals.length} jurnal terlewat yang belum kamu isi.`
                    : todayCalendarNote.note;
                } else if (myAttendanceInfo?.isAttended) {
                  if (st.includes('terlambat') || st.includes('telat')) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-kaget.svg';
                    headline = 'Jangan Terlambat Lagi!';
                  } else if (st.includes('izin') || st.includes('sakit')) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-sedih.svg';
                    headline = 'Semoga Lekas Membaik!';
                  } else if (hr >= 12 && hr < 13) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-senyum.svg';
                    headline = 'Waktunya Istirahat!';
                  } else if (hr >= 17 || hr < 5) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-gembira.svg';
                    headline = 'Terima Kasih Hari Ini!';
                  } else if (hr < 10) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-gembira.svg';
                    headline = 'Semangat Mengajar!';
                  } else if (hr < 12) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-gembira.svg';
                    headline = 'Terus Menginspirasi!';
                  } else {
                    mascotSrc = '/maskot/05-Ekspresi/kara-gembira.svg';
                    headline = 'Tetap Semangat!';
                  }
                } else if (todayCalendarNote) {
                  mascotSrc = '/maskot/05-Ekspresi/kara-antusias.svg';
                  headline = todayCalendarNote.title;
                  subNote = todayCalendarNote.note;
                } else {
                  if (hr >= 0 && hr < 5) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-mengantuk.svg';
                    headline = 'Sudah Waktunya Istirahat!';
                  } else if (hr >= 5 && hr < 7) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-senyum.svg';
                    headline = 'Selamat Pagi, Semangat!';
                  } else if (hr >= 12 && hr < 13) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-senyum.svg';
                    headline = 'Sudah Waktunya Istirahat!';
                  } else if (hr >= 13 && hr < 17) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-penasaran.svg';
                    headline = 'Belum Ada Data Absen';
                  } else if (hr >= 17) {
                    mascotSrc = '/maskot/05-Ekspresi/kara-mengantuk.svg';
                    headline = 'Sudah Waktunya Istirahat!';
                  }
                }
                return (
                  <>
                    <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {dashboardMessages && dashboardMessages.length > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-white/20 text-[9.5px] font-extrabold uppercase tracking-wider text-white backdrop-blur-xs">
                            Informasi Sekolah
                          </span>
                        ) : todayCalendarNote ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-white/20 text-[9.5px] font-extrabold uppercase tracking-wider text-white backdrop-blur-xs">
                            {todayCalendarNote.badgeLabel}
                          </span>
                        ) : null}
                        <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-black/20 text-white text-[9.5px] font-bold backdrop-blur-xs">
                          {todayShort}
                        </span>
                      </div>
                      <h2 className="text-lg font-black tracking-tight leading-snug">
                        {headline}
                      </h2>
                      {subNote && (
                        <p className="text-[11px] font-medium text-white/90 line-clamp-2 leading-snug">
                          {subNote}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {!myAttendanceInfo.isHoliday && (
                          <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--ui-radius-small)] text-[10.5px] font-bold bg-white/20 text-white backdrop-blur-xs border border-white/20">
                            <Clock3 size={11} className="shrink-0" />
                            <span>
                              {myAttendanceInfo.isAttended
                                ? `${myAttendanceInfo.status}: ${myAttendanceInfo.time}`
                                : myAttendanceInfo.isExempt
                                  ? todayCalendarNote.badgeLabel
                                  : 'Belum Absen'}
                            </span>
                          </span>
                        )}
                        <DashboardPrayerSchedule user={currentUser} compact variant="heroChip" />
                      </div>
                    </div>
                    <InteractiveMascot
                      source={mascotSrc}
                      className="w-20 h-20 -my-2 -mr-1 shrink-0"
                      label="Pendamping dashboard guru"
                    />
                  </>
                );
              })()}
            </div>
          </div>

          {/* 2. JADWAL MENGAJAR HARI INI (1 BOX ISI JURNAL - SEPERTI SEBELUMNYA) */}
          <TeachingScheduleCard
            todayClasses={todayClasses}
            selectedClass={selectedClass}
            selectedTodayClassIdx={selectedTodayClassIdx}
            setSelectedTodayClassIdx={setSelectedTodayClassIdx}
            setActiveTab={setActiveTab}
            calendarNote={todayCalendarNote}
            missedJournals={missedJournals}
          />

          {/* 3. KARTU INFORMASI / PENGUMUMAN */}
          <div className="flex flex-col gap-2 text-left">
            {(!dashboardMessages || dashboardMessages.length === 0) ? (
              <div className="bg-slate-50/90 dark:bg-[#18181C] p-3.5 rounded-[var(--ui-radius-card)] flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-[var(--ui-radius-control)] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 14%, var(--ui-card-bg, #ffffff))",
                    color: "var(--ui-primary, #16a34a)"
                  }}
                >
                  <Megaphone size={17} strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-black text-slate-700 dark:text-slate-100">Belum ada informasi hari ini</h4>
                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 font-medium truncate mt-0.5">Pemberitahuan dan agenda penting akan tampil di sini.</p>
                </div>
              </div>
            ) : (
              dashboardMessages.slice(0, 2).map((msg, idx) => (
                <div
                  key={idx}
                  role="button"
                  tabIndex="0"
                  onClick={() => setActiveAnnouncementDetail(msg)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setActiveAnnouncementDetail(msg); }}
                  className="ui-card bg-white p-3.5 rounded-[var(--ui-radius-card)] border border-slate-200/80 flex items-center gap-3 cursor-pointer hover:bg-slate-50 active:scale-[0.98] transition-all touch-manipulation"
                >
                  <div
                    className="w-10 h-10 rounded-[var(--ui-radius-control)] border border-slate-200/60 flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 12%, var(--ui-card-bg, #ffffff))",
                      color: "var(--ui-primary, #16a34a)"
                    }}
                  >
                    <Megaphone size={18} strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span
                        className="text-[8.5px] font-black px-1.5 py-0.2 rounded-[var(--ui-radius-small)] uppercase"
                        style={{
                          backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 15%, var(--ui-card-bg, #ffffff))",
                          color: "var(--ui-primary, #16a34a)"
                        }}
                      >
                        {msg.priority === 'high' ? 'PENTING' : 'INFO'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-semibold">{msg.date || 'Hari ini'}</span>
                    </div>
                    <h4 className="text-xs font-black text-slate-800 truncate">{msg.title}</h4>
                    <p className="text-[10.5px] text-slate-500 font-medium truncate mt-0.5">{msg.content || msg.body}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* 3. WHITE CARD: PINTASAN CEPAT (1 BOX - 4 KOLOM) */}
          {teacherShortcuts.length > 0 && (
            <div className="ui-card bg-white p-3.5 rounded-[var(--ui-radius-card)] border border-slate-200/80">
              <div className="grid grid-cols-4 gap-x-2 gap-y-3">
                {teacherShortcuts.slice(0, 12).map((shortcut, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveTab(shortcut.tab)}
                    className="flex flex-col items-center gap-1.5 group cursor-pointer border-none bg-transparent p-1 focus:outline-none touch-manipulation active:scale-90 transition-transform select-none"
                  >
                    <div
                      className="w-11 h-11 rounded-[var(--ui-radius-control)] border border-slate-200/70 flex items-center justify-center transition-all"
                      style={{ backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 8%, var(--ui-card-bg, #ffffff))" }}
                    >
                      <img src={shortcut.icon} className="w-5 h-5 object-contain" alt="" />
                    </div>
                    <span className="text-[10px] font-bold text-slate-700 text-center leading-tight line-clamp-2">
                      {shortcut.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* ======= COLORFUL & CLEAN DESKTOP HERO BANNER (GURU) ======= */}
        <div
          className="hidden sm:flex relative overflow-hidden items-center justify-between gap-4 py-4 px-5 text-white rounded-[var(--ui-radius-card,12px)] mb-1"
          style={{ backgroundColor: "var(--ui-primary, #16a34a)" }}
        >
          <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-white/15 pointer-events-none" />
          <div className="absolute right-20 -bottom-12 w-28 h-28 rounded-full bg-white/10 pointer-events-none" />

          {(() => {
            const st = String(myAttendanceInfo?.status || '').toLowerCase();
            const hr = new Date().getHours();
            let mascotSrc = '/maskot/05-Ekspresi/kara-penasaran.svg';
            if (dashboardMessages && dashboardMessages.length > 0) {
              mascotSrc = '/maskot/05-Ekspresi/kara-antusias.svg';
            } else if (myAttendanceInfo?.isAttended) {
              if (st.includes('terlambat') || st.includes('telat')) {
                mascotSrc = '/maskot/05-Ekspresi/kara-kaget.svg';
              } else if (st.includes('izin') || st.includes('sakit')) {
                mascotSrc = '/maskot/05-Ekspresi/kara-sedih.svg';
              } else if (hr >= 12 && hr < 13) {
                mascotSrc = '/maskot/05-Ekspresi/kara-senyum.svg';
              } else if (hr >= 17 || hr < 5) {
                mascotSrc = '/maskot/05-Ekspresi/kara-gembira.svg';
              } else {
                mascotSrc = '/maskot/05-Ekspresi/kara-gembira.svg';
              }
            } else if (hr >= 17 || hr < 5) {
              mascotSrc = '/maskot/05-Ekspresi/kara-mengantuk.svg';
            } else if (hr >= 5 && hr < 7 || (hr >= 12 && hr < 13)) {
              mascotSrc = '/maskot/05-Ekspresi/kara-senyum.svg';
            }
            if (todayCalendarNote?.isHoliday && !myAttendanceInfo.isAttended) {
              mascotSrc = '/maskot/05-Ekspresi/kara-senyum.svg';
            }
            return (
              <div className="relative z-10 flex items-center gap-4 min-w-0 flex-1">
                <div className="w-16 h-16 -my-2 shrink-0 flex items-center justify-center select-none">
                  <img
                    src={mascotSrc}
                    alt="Kara Menyapa"
                    className="w-full h-full object-contain hover:scale-110 transition-transform"
                    onError={(e) => { e.currentTarget.src = "/maskot/05-Ekspresi/kara-senyum.svg"; }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="text-lg font-black text-white tracking-tight truncate">
                    Selamat Datang, {currentUser?.name || teacherData.name || currentUser?.username}!
                  </h1>
                  {todayCalendarNote && (
                    <p className="text-xs font-semibold text-white/90 truncate mt-0.5">
                      {todayCalendarNote.isHoliday && missedJournals.length > 0
                        ? `Hari ini libur (${todayCalendarNote.title}), tapi ada ${missedJournals.length} jurnal terlewat yang belum kamu isi.`
                        : `${todayCalendarNote.title} — ${todayCalendarNote.note}`}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-white/20 text-white border border-white/25 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] backdrop-blur-xs">
                      {myAttendanceInfo.isHoliday ? <Calendar size={12} strokeWidth={2.4} /> : <Clock3 size={12} strokeWidth={2.4} />}
                      {myAttendanceInfo.isAttended
                        ? `${myAttendanceInfo.status}: ${myAttendanceInfo.time}`
                        : myAttendanceInfo.isHoliday
                          ? todayCalendarNote.title
                          : myAttendanceInfo.isExempt
                            ? todayCalendarNote.badgeLabel
                            : 'Belum Absen'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-white/15 text-white border border-white/20 px-2.5 py-0.5 rounded-[var(--ui-radius-small)]">
                      <LayoutGrid size={12} strokeWidth={2.4} /> Guru / Pengajar
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-black/20 text-white px-2.5 py-0.5 rounded-[var(--ui-radius-small)]">
                      <Calendar size={12} strokeWidth={2} /> {todayShort}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="relative z-10 flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setShowPanduan(true)}
              title="Panduan Guru"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ui-radius-control)] bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-all cursor-pointer active:scale-95 backdrop-blur-xs"
            >
              
              <span>Panduan</span>
            </button>
          </div>
        </div>

        {/* ======= DESKTOP GRID LAYOUT (GURU) ======= */}
        <div className="hidden sm:grid grid-cols-1 lg:grid-cols-12 gap-4">

          {/* KOLOM KIRI (col-span-3): Pengumuman */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            {/* Kehadiran Hari Ini (Penting untuk absensi guru) */}
            <AttendanceTodaySection
              attendanceRecords={attendanceRecords}
              dashLogs={dashLogs}
              teachers={teachers}
              staffs={staffs}
              currentUser={currentUser}
              isSuperAdmin={isSuperAdmin}
              isKepsek={isKepsek}
              isWaka={isWaka}
              isTU={isTU}
              activeDivision={activeDivision}
              setActiveTab={setActiveTab}
            />

            <div className="ui-card bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex flex-col">
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                  Pengumuman Baru
                </h3>
                {dashboardMessages && dashboardMessages.length > 0 && (
                  <span className="text-[9.5px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded-md border border-slate-200/80">
                    {dashboardMessages.length}
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[160px] pr-1 custom-scrollbar">
                {(!dashboardMessages || dashboardMessages.length === 0) ? (
                  <div className="flex flex-col items-center justify-center text-center py-4 px-3 bg-slate-50/50 rounded-lg border border-dashed border-slate-200/80">
                    <MessageSquare size={18} className="text-slate-300 mb-1" />
                    <span className="text-[11px] font-semibold text-slate-500">Belum ada pengumuman</span>
                    <span className="text-[9.5px] text-slate-400 mt-0.5">Informasi dari sekolah akan tampil di sini</span>
                  </div>
                ) : (
                  dashboardMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      onClick={() => setActiveAnnouncementDetail(msg)}
                      className="bg-slate-50 p-2 sm:p-2.5 rounded-lg border border-slate-200/70 hover:bg-slate-100 hover:border-slate-300 cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="bg-rose-100 text-rose-700 text-[8px] font-bold px-1.5 py-0.2 rounded uppercase">
                          {msg.priority === 'high' ? 'PENTING' : 'INFO'}
                        </span>
                        <span className="text-[8.5px] font-medium text-slate-400 truncate">{msg.date || 'Hari ini'}</span>
                      </div>
                      <h4 className="text-[10.5px] font-bold text-slate-800 truncate leading-tight mb-0.5">{msg.title}</h4>
                      <p className="text-[9.5px] text-slate-500 font-medium line-clamp-2 leading-snug">{msg.content || msg.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Status Presensi & Agenda Mengajar Personal */}
            <div className="ui-card bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex flex-col gap-2.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <h3 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                  Presensi &amp; Agenda Saya
                </h3>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 border ${
                  myAttendanceInfo.isAttended
                    ? myAttendanceInfo.status === 'Terlambat'
                      ? "text-amber-700 bg-amber-50 border-amber-200/80"
                      : "text-emerald-700 bg-emerald-50 border-emerald-200/80"
                    : myAttendanceInfo.isHoliday
                      ? "text-sky-700 bg-sky-50 border-sky-200/80"
                      : "text-slate-600 bg-slate-50 border-slate-200/80"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    myAttendanceInfo.isAttended
                      ? myAttendanceInfo.status === 'Terlambat' ? "bg-amber-500" : "bg-emerald-500"
                      : myAttendanceInfo.isHoliday
                        ? "bg-sky-500"
                        : "bg-slate-400"
                  }`} />
                  {myAttendanceInfo.status}
                </span>
              </div>

              {/* Grid 2 Kolom: Jam Masuk & Total KBM */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-slate-50/80 border border-slate-200/60 rounded-lg p-2 flex flex-col justify-center">
                  <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Clock size={10} className="text-slate-400" /> Masuk Hari Ini
                  </span>
                  <span className="text-[12px] font-extrabold text-slate-800 mt-0.5">{myAttendanceInfo.time}</span>
                  <span className="text-[8px] text-slate-400 truncate" title={myAttendanceInfo.source}>{myAttendanceInfo.source}</span>
                </div>
                <div className="bg-slate-50/80 border border-slate-200/60 rounded-lg p-2 flex flex-col justify-center">
                  <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <BookOpen size={10} className="text-slate-400" /> Jadwal Mengajar
                  </span>
                  <span className="text-[12px] font-extrabold text-slate-800 mt-0.5">
                    {todayCalendarNote?.isHoliday
                      ? 'Libur KBM'
                      : todayClasses.length > 0
                        ? `${todayTotalJp} JP (${todayClasses.length} Sesi)`
                        : 'Tidak Ada KBM'}
                  </span>
                  <span className="text-[8px] text-slate-400 truncate" title={todayCalendarNote?.title || ''}>
                    {todayCalendarNote?.isHoliday
                      ? todayCalendarNote.title
                      : todayClasses.length > 0 ? 'Hari ini' : 'Bebas KBM'}
                  </span>
                </div>
              </div>

              {/* Agenda / Kelas Terdekat */}
              {todayCalendarNote?.isHoliday ? (
                <div className={`rounded-lg p-2.5 flex flex-col gap-2 border ${
                  missedJournals.length > 0
                    ? 'bg-amber-50/70 border-amber-200/80 text-amber-950'
                    : 'bg-sky-50/70 border-sky-200/70 text-sky-900'
                }`}>
                  <div className="flex items-start gap-2">
                    {missedJournals.length > 0
                      ? <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                      : <Calendar size={14} className="text-sky-600 shrink-0 mt-0.5" />}
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold leading-snug">{todayCalendarNote.title}</p>
                      <p className={`text-[9px] leading-snug mt-0.5 ${missedJournals.length > 0 ? 'text-amber-800' : 'text-sky-700/90'}`}>
                        {missedJournals.length > 0
                          ? `Hari ini libur, tapi ada ${missedJournals.length} jurnal KBM terlewat yang belum diisi.`
                          : todayCalendarNote.note}
                      </p>
                    </div>
                  </div>
                  {missedJournals.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('jurnal_harian')}
                      className="w-full py-1.5 px-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] rounded-md transition-colors cursor-pointer"
                    >
                      Isi Jurnal Terlewat ({missedJournals.length})
                    </button>
                  )}
                </div>
              ) : todayClasses.length > 0 && selectedClass ? (
                <div className="bg-slate-50/80 border border-slate-200/70 rounded-lg p-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-md bg-emerald-100/80 border border-emerald-200/60 flex items-center justify-center shrink-0">
                      <BookOpen size={12} className="text-emerald-700" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-slate-800 truncate">
                        {selectedClass.className} • {selectedClass.subject}
                      </p>
                      <p className="text-[8.5px] text-slate-500 font-medium truncate">
                        Jam Ke-{selectedClass.jamStart} • {selectedClass.room}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('jurnal_harian')}
                    className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[9px] font-bold rounded-md shrink-0 transition-colors cursor-pointer"
                    disabled={selectedClass.academicStatus?.exemptJournal}
                    title={selectedClass.academicStatus?.label || 'Buka Jurnal KBM'}
                  >
                    {selectedClass.academicStatus?.exemptJournal ? 'Bebas jurnal' : 'Jurnal'}
                  </button>
                </div>
              ) : (
                <div className="bg-slate-50/60 border border-slate-200/60 rounded-lg p-2 text-center text-slate-500 text-[9.5px] font-medium flex items-center justify-center gap-1.5">
                  <CheckCircle2 size={12} className="text-slate-400" />
                  <span>Tidak ada agenda tatap muka hari ini</span>
                </div>
              )}

              {/* Tombol Akses Cepat Presensi Mandiri / Kalender */}
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('absensiguru')}
                  className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10.5px] rounded-lg transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                >
                  
                  <span>Presensi Mandiri</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('akademik')}
                  className="py-1.5 px-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[10.5px] border border-slate-200/80 rounded-lg transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1"
                  title="Buka Kalender Akademik"
                >
                  
                  <span>Kalender</span>
                </button>
              </div>
            </div>
          </div>

          {/* KOLOM TENGAH (col-span-6): Menu Utama & Statistik */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            {/* MENU UTAMA Section */}
            <div className="ui-card bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5">
              <div className="flex items-center gap-1.5 mb-2.5">
                <Zap size={14} className="text-primary shrink-0" strokeWidth={2.4} />
                <h2 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight">Menu Utama</h2>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {teacherShortcuts.map((shortcut, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveTab(shortcut.tab)}
                    className="group bg-slate-50/60 hover:bg-white hover:border-primary/40 border border-slate-200/80 rounded-lg p-2 sm:p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer text-center active:scale-[0.98]"
                  >
                    <div className="w-7 h-7 rounded-md bg-white border border-slate-200/80 group-hover:bg-primary/10 group-hover:border-primary/20 flex items-center justify-center shrink-0 transition-colors">
                      <img src={shortcut.icon} className="w-4 h-4 object-contain" alt="" />
                    </div>
                    <span className="text-[10px] sm:text-[10.5px] font-semibold text-slate-700 group-hover:text-primary leading-tight text-center line-clamp-2 transition-colors">
                      {shortcut.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* DATA & INFORMASI STATISTIK Section */}
            <div className="ui-card bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex flex-col">
              <div className="flex items-center gap-1.5 mb-2.5">
                <Activity size={14} className="text-primary shrink-0" strokeWidth={2.4} />
                <h2 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight">Statistik Saya</h2>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {teacherStatCards.map((stat, i) => (
                  <div key={i} className="bg-slate-50/60 hover:bg-slate-50/90 border border-slate-200/70 rounded-lg p-2 sm:p-2.5 flex items-center justify-between gap-2 transition-colors">
                    <div className="min-w-0 flex-1">
                      <p className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider truncate">{stat.label}</p>
                      <p className="text-base sm:text-lg font-black text-slate-900 tracking-tight mt-0.5 truncate">{stat.value}</p>
                    </div>
                    <div className="w-7 h-7 rounded-md bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
                      <img src={stat.icon} className="w-4 h-4 object-contain" alt="" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* KOLOM KANAN (col-span-3): Beban Mengajar & Jadwal Hari Ini */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <div className="ui-card bg-white border border-slate-200/80 rounded-xl flex flex-col overflow-hidden">
              <div className="p-2.5 px-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/40">
                <div className="min-w-0 flex-1">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight truncate">Beban Mengajar</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrintBebanModal(true)}
                  className="shrink-0 flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-200/90 rounded-md text-[10px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-primary transition-colors cursor-pointer active:scale-95"
                  title="Cetak Beban Mengajar"
                >
                  Cetak
                </button>
                <PrintOptionsModal
                  isOpen={showPrintBebanModal}
                  onClose={() => setShowPrintBebanModal(false)}
                  title="Cetak Beban Mengajar"
                  subtitle="Atur ukuran kertas, orientasi, dan margin sebelum mencetak."
                  defaultPaper="A4"
                  defaultOrientation="portrait"
                  defaultMargin="10"
                  defaultScale="100"
                />
              </div>
              {myTeachingLoads.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 bg-white">
                  <GraduationCap size={22} className="text-slate-300 mx-auto mb-1.5" />
                  <p className="text-[10.5px] font-medium text-slate-400 max-w-[160px] text-center">Belum ada beban mengajar ditugaskan.</p>
                </div>
              ) : (
                <>
                  <div className="overflow-y-auto custom-scrollbar max-h-[160px]">
                    <table className="w-full text-left">
                      <thead className="sticky top-0 bg-white z-10 border-b border-slate-100">
                        <tr className="border-b border-slate-100">
                          <th className="py-1.5 px-3 font-bold text-slate-400 text-[8.5px] uppercase tracking-wider">Pelajaran</th>
                          <th className="py-1.5 px-2.5 font-bold text-slate-400 text-[8.5px] uppercase tracking-wider text-right">Durasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {myTeachingLoads.map((load, i) => (
                          <tr key={i} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-1.5 px-3">
                              <div className="flex flex-col min-w-0">
                                <span className="font-bold text-[10px] text-slate-700 leading-tight truncate">{load.subject}</span>
                                <div className="flex gap-1 items-center mt-0.5">
                                  <span className="text-[9px] text-slate-400 font-medium">
                                    {load.targetGrade !== "All" ? load.targetGrade : "Semua"} {load.targetMajor !== "All" ? load.targetMajor : ""}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="py-1.5 px-2.5 text-right whitespace-nowrap align-middle">
                              <span className="font-bold text-[10.5px] text-primary">{load.duration} JP</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="p-2 px-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold text-slate-700 shrink-0">
                    <span className="text-slate-400 font-medium text-[9.5px]">Total Jam:</span>
                    <span className="text-primary font-bold text-[11px] bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md">
                      {totalBebanJam || myTeachingLoads.reduce((s, l) => s + (Number(l.duration) || 0), 0)} JP
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Widget Jadwal Mengajar Hari Ini (Mengisi Space Kosong Kolom Kanan) */}
            <div className="ui-card bg-white border border-slate-200/80 rounded-xl flex flex-col overflow-hidden">
              <div className="p-2.5 px-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/40">
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight flex items-center gap-1.5 truncate">
                    Jadwal Mengajar Hari Ini
                  </h3>
                </div>
                <span className={`shrink-0 text-[9.5px] font-bold px-1.5 py-0.2 rounded-md border ${
                  todayCalendarNote?.isHoliday
                    ? 'text-sky-700 bg-sky-50 border-sky-200/70'
                    : 'text-indigo-700 bg-indigo-50 border-indigo-200/70'
                }`}>
                  {todayCalendarNote?.isHoliday
                    ? todayCalendarNote.badgeLabel
                    : todayClasses.length > 0 ? `${todayClasses.length} Sesi` : 'Libur'}
                </span>
              </div>

              <div className="p-2.5 flex flex-col gap-2 max-h-[210px] overflow-y-auto custom-scrollbar">
                {todayCalendarNote?.isHoliday ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-col items-center justify-center py-3 px-3 text-center bg-sky-50/60 rounded-lg border border-dashed border-sky-200/80">
                      <Calendar size={18} className="text-sky-600 mb-1" />
                      <span className="text-[11px] font-bold text-slate-800">{todayCalendarNote.title}</span>
                      <span className="text-[9.5px] text-slate-500 mt-0.5 leading-snug">
                        {missedJournals.length > 0
                          ? `Hari ini libur, tapi ada ${missedJournals.length} jurnal terlewat yang belum kamu isi.`
                          : todayCalendarNote.note}
                      </span>
                    </div>
                    {missedJournals.length > 0 && (
                      <div className="rounded-lg bg-amber-50/80 border border-amber-200/80 p-2 space-y-1">
                        {missedJournals.slice(0, 2).map((m, idx) => (
                          <button
                            key={`${m.date}-${m.className}-${idx}`}
                            type="button"
                            onClick={() => setActiveTab('jurnal_harian')}
                            className="w-full text-left px-2 py-1 rounded bg-white/80 hover:bg-white border border-amber-200/60 text-[10px] font-semibold text-amber-950 truncate cursor-pointer flex items-center justify-between gap-1"
                          >
                            <span className="truncate">
                              {new Date(`${m.date}T12:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })} · {m.className} · {m.subject}
                            </span>
                            <ChevronRight size={11} className="shrink-0 text-amber-600" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : todayClasses.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-4 px-2 text-center bg-slate-50/50 rounded-lg border border-dashed border-slate-200/80">
                    <CheckCircle2 size={18} className="text-emerald-500 mb-1" />
                    <span className="text-[11px] font-bold text-slate-700">Tidak Ada Jam Mengajar</span>
                    <span className="text-[9px] text-slate-400 mt-0.5">Hari ini bebas dari jadwal tatap muka.</span>
                  </div>
                ) : (
                  todayClasses.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => setActiveTab('jurnal_harian')}
                      className="p-2 bg-slate-50/80 hover:bg-indigo-50/40 border border-slate-200/70 hover:border-indigo-200 rounded-lg transition-all cursor-pointer flex items-center justify-between gap-2"
                      title="Klik untuk buka Jurnal KBM kelas ini"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10.5px] font-bold text-slate-800 truncate leading-tight">
                            {item.subject}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[9px] font-semibold text-slate-500 mt-0.5">
                          <span className="bg-white border border-slate-200/80 px-1.5 py-0.2 rounded text-slate-700">
                            {item.className}
                          </span>
                          <span>•</span>
                          <span>Jam {item.jamStart === item.jamEnd ? item.jamStart : `${item.jamStart}-${item.jamEnd}`}</span>
                          {item.room && (
                            <>
                              <span>•</span>
                              <span className="truncate">R. {item.room}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <ChevronRight size={13} className="text-slate-400 shrink-0" />
                    </div>
                  ))
                )}
              </div>

              {/* Action Footer: Link to Jurnal KBM */}
              <div className="p-2 px-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setActiveTab('jurnal_harian')}
                  className="w-full py-1.5 px-2 bg-white hover:bg-slate-50 border border-slate-200/90 rounded-md text-[10px] font-bold text-slate-700 hover:text-indigo-600 transition-colors flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                >
                  
                  <span>Buka Jurnal KBM &amp; Absensi</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ─────── Shared Activity Logs ─────── */}
        <div className="w-full">
          <SharedDashboardLogs onLogsFetched={setDashLogs} />
        </div>

        {/* Mobile Notification Popover (Non-Modal Dropdown) */}
        {showMobileNotif && (
          <>
            <div className="fixed inset-0 z-[998] bg-transparent" onClick={() => setShowMobileNotif(false)} />
            <div className="fixed left-4 right-4 top-[calc(4rem+env(safe-area-inset-top,0px))] bg-white border border-slate-200/90 rounded-[var(--ui-radius-card)] shadow-md z-[999] max-h-[60vh] flex flex-col animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">

              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-2.5 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center">
                    <Bell size={14} strokeWidth={2.5} />
                  </div>
                  <div className="flex flex-col text-left">
                    <h3 className="font-extrabold text-xs text-slate-800 tracking-tight leading-none">Notifikasi</h3>
                    <p className="text-[9.5px] text-slate-500 font-medium mt-0.5">Info &amp; Pengingat Hari Ini</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowMobileNotif(false)}
                  className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-slate-200/60 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition-colors border-none cursor-pointer active:scale-95"
                >
                  <X size={13} strokeWidth={2.5} />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="flex flex-col gap-2.5 p-3 overflow-y-auto custom-scrollbar">

                {/* Compact Realtime Notification Strip */}
                <div className="bg-[var(--ui-primary)]/10 border border-[var(--ui-primary)]/20 rounded-[var(--ui-radius-control)] px-3 py-2 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="bg-white p-1 rounded-[var(--ui-radius-small)] text-[var(--ui-primary)] shrink-0">
                      <BellRing className="w-3.5 h-3.5" strokeWidth={2.5} />
                    </div>
                    <div className="flex flex-col min-w-0 text-left">
                      <span className="text-[11.5px] font-black text-slate-800 leading-tight truncate">Notifikasi</span>
                      <span className="text-[10px] font-medium text-slate-500 truncate">Info absensi &amp; jadwal instan</span>
                    </div>
                  </div>
                  {typeof Notification !== 'undefined' && Notification.permission === 'granted' ? (
                    <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                      Aktif
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if ("Notification" in window) {
                          Notification.requestPermission().then(p => {
                            if (p === 'granted') alert('Notifikasi diaktifkan.');
                          });
                        }
                      }}
                      className="px-2.5 py-1 text-white font-bold text-[10.5px] rounded-[var(--ui-radius-small)] active:scale-95 transition-all border-none cursor-pointer shrink-0"
                      style={{ backgroundColor: "var(--ui-primary)" }}
                    >
                      Aktifkan
                    </button>
                  )}
                </div>

                {/* TODAY'S CLASS REMINDERS (Compact Rows) */}
                <div className="flex flex-col gap-1.5 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                      Jadwal Mengajar
                    </span>
                    {todayClasses?.length > 0 && (
                      <span className="text-[9.5px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded-[var(--ui-radius-small)]">
                        {todayClasses.length} Sesi
                      </span>
                    )}
                  </div>
                  {!todayClasses || todayClasses.length === 0 ? (
                    <div className="text-[11px] font-semibold text-slate-400 py-2.5 text-center bg-slate-50 rounded-[var(--ui-radius-small)] border border-slate-100 border-dashed">
                      Tidak ada jadwal mengajar hari ini.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {todayClasses.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50/70 border border-slate-200/70 rounded-[var(--ui-radius-small)]">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                              <Clock3 className="w-3.5 h-3.5" strokeWidth={2.3} />
                            </div>
                            <span className="text-[11.5px] font-extrabold text-slate-800 truncate">
                              {item.subject}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 shrink-0">
                            <span className="bg-white border border-slate-200/70 px-1.5 py-0.5 rounded-[var(--ui-radius-small)] text-slate-700">{item.className}</span>
                            <span>Jam {item.jamStart === item.jamEnd ? item.jamStart : `${item.jamStart}-${item.jamEnd}`}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* STATUS KEHADIRAN HARI INI (Compact) */}
                <div className="flex items-center gap-2.5 px-2.5 py-2 bg-slate-50/80 border border-slate-200/70 rounded-[var(--ui-radius-small)] text-left shrink-0">
                  <div className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[11px] font-extrabold text-slate-800 truncate">
                      {myAttendanceInfo?.status ? `Status: ${myAttendanceInfo.status}` : 'Presensi Hari Ini'}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 truncate">
                      {myAttendanceInfo?.time
                        ? `Tercatat hadir pukul ${myAttendanceInfo.time}`
                        : 'Belum ada data scan presensi hari ini'}
                    </span>
                  </div>
                </div>

              </div>
            </div>
          </>
        )}

        {/* Spacer comment */}
        {showAllAnnouncementsModal && (
          <div className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex flex-col justify-end animate-in fade-in duration-200 sm:p-4 sm:items-center sm:justify-center">
            <div className="bg-white rounded-t-2xl sm:rounded-[var(--ui-radius-card)] border-t sm:border border-slate-200/80 w-full sm:max-w-lg overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[85vh] animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              <div className="w-full flex justify-center pt-3 pb-1 sm:hidden"><div className="w-12 h-1.5 rounded-full bg-slate-200"></div></div>
              <div className="px-4 pb-4 pt-1 sm:pt-4 border-b border-slate-100 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center">
                    <Megaphone size={16} strokeWidth={2.5} />
                  </div>
                  <h3 className="text-sm font-black text-slate-800">Semua Pemberitahuan</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllAnnouncementsModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors border-none cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex flex-col gap-3 custom-scrollbar">
                {(!dashboardMessages || dashboardMessages.length === 0) ? (
                  <div className="text-center py-8 text-xs font-bold text-slate-400">
                    Belum ada informasi terbaru saat ini.
                  </div>
                ) : (
                  dashboardMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      onClick={() => { setShowAllAnnouncementsModal(false); setActiveAnnouncementDetail(msg); }}
                      className="p-4 rounded-[var(--ui-radius-card)] border border-slate-100 bg-slate-50 hover:bg-white hover:border-[var(--ui-primary)]/30 transition-all cursor-pointer flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="bg-rose-100 text-rose-700 text-[8.5px] font-black px-2 py-0.5 rounded uppercase">
                          {msg.priority === 'high' ? 'PENTING' : 'INFO'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold">{msg.date || 'Hari ini'}</span>
                      </div>
                      <h4 className="text-xs font-black text-slate-800">{msg.title}</h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">{msg.content || msg.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Detail Single Announcement */}
        {activeAnnouncementDetail && (
          <div className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex flex-col justify-end animate-in fade-in duration-200 sm:p-4 sm:items-center sm:justify-center">
            <div className="bg-white rounded-t-2xl sm:rounded-[var(--ui-radius-card)] border-t sm:border border-slate-200/80 w-full sm:max-w-md overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[85vh] animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              <div className="w-full flex justify-center pt-3 pb-1 sm:hidden"><div className="w-12 h-1.5 rounded-full bg-slate-200"></div></div>
              <div className="px-4 pb-4 pt-1 sm:pt-4 border-b border-slate-100 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                    <Megaphone size={16} strokeWidth={2.5} />
                  </div>
                  <h3 className="text-sm font-black text-slate-800">Detail Pengumuman</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveAnnouncementDetail(null)}
                  className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors border-none cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex flex-col gap-3">
                <div className="flex items-center gap-2 mb-1">
                  <span className="bg-rose-100 text-rose-700 text-[9px] font-black px-2 py-0.5 rounded uppercase">
                    {activeAnnouncementDetail.priority === 'high' ? 'PENTING' : 'INFO'}
                  </span>
                  <span className="text-xs text-slate-400 font-semibold">{activeAnnouncementDetail.date || 'Hari ini'}</span>
                </div>
                <h2 className="text-base font-black text-slate-900 leading-snug">
                  {activeAnnouncementDetail.title}
                </h2>
                <div className="text-xs text-slate-700 font-normal leading-relaxed whitespace-pre-line pt-2 border-t border-slate-100">
                  {activeAnnouncementDetail.content || activeAnnouncementDetail.body}
                </div>
              </div>

              <div className="p-3 bg-slate-50 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveAnnouncementDetail(null)}
                  className="px-4 py-2 bg-slate-800 text-white rounded-[var(--ui-radius-small)] text-xs font-bold border-none cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        <PanduanModal isOpen={showPanduan} onClose={() => setShowPanduan(false)} role={currentUser?.role || "admin"} division={currentUser?.division || ""} />
      </div>
    );
  }
  // ===================== ADMIN / KEPSEK / WAKA VIEW =====================
  // Summary data for table
  const summaryRows = (() => {
    const hasSchedule = Boolean(isGenerated || scheduleSlots > 0);
    const scheduleProgress = hasSchedule ? 100 : 0;

    const defaultRows = [
      {
        icon: School, iconBg: "bg-[var(--ui-primary)]/10", iconColor: "text-indigo-500",
        label: "Data Kelas", date: todayShort, count: `${classes.length} Kelas`,
        note: "Rombongan belajar aktif", progress: classes.length > 0 ? 100 : 0, type: "kelas",
        statusLabel: classes.length > 0 ? "Selesai" : "Belum Ada",
        statusCls: classes.length > 0 ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-slate-50 text-slate-400 border-slate-100",
        statusDot: classes.length > 0 ? "bg-emerald-500" : "bg-slate-300"
      },
      {
        icon: Users, iconBg: "bg-emerald-50", iconColor: "text-emerald-500",
        label: "Data Guru", date: todayShort, count: `${teachers.length} Guru`,
        note: "SDM pengajar terdaftar", progress: teachers.length > 0 ? 100 : 0, type: "guru",
        statusLabel: teachers.length > 0 ? "Selesai" : "Belum Ada",
        statusCls: teachers.length > 0 ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-slate-50 text-slate-400 border-slate-100",
        statusDot: teachers.length > 0 ? "bg-emerald-500" : "bg-slate-300"
      },
      {
        icon: BookOpen, iconBg: "bg-purple-50", iconColor: "text-purple-500",
        label: "Mata Pelajaran", date: todayShort, count: `${subjects.length} Mapel`,
        note: "Struktur kurikulum", progress: subjects.length > 0 ? 100 : 0, type: "mapel",
        statusLabel: subjects.length > 0 ? "Selesai" : "Belum Ada",
        statusCls: subjects.length > 0 ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-slate-50 text-slate-400 border-slate-100",
        statusDot: subjects.length > 0 ? "bg-emerald-500" : "bg-slate-300"
      },
      {
        icon: Calendar, iconBg: "bg-[var(--ui-primary)]/10", iconColor: "text-[var(--ui-primary)]",
        label: "Jadwal Pelajaran", date: todayShort, count: `${scheduleSlots} Slot`,
        note: hasSchedule ? "Total slot jadwal aktif terisi" : "Jadwal belum disusun",
        progress: scheduleProgress,
        type: "jadwal",
        statusLabel: hasSchedule ? "Selesai" : "Belum Ada",
        statusCls: hasSchedule ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-slate-50 text-slate-400 border-slate-100",
        statusDot: hasSchedule ? "bg-emerald-500" : "bg-slate-300"
      },
      {
        icon: DoorOpen, iconBg: "bg-amber-50", iconColor: "text-amber-500",
        label: "Data Ruangan", date: todayShort, count: `${rooms.length} Ruang`,
        note: "Kapasitas & Fasilitas (Sarpras)", progress: rooms.length > 0 ? 100 : 0, type: "ruangan",
        statusLabel: rooms.length > 0 ? "Selesai" : "Belum Ada",
        statusCls: rooms.length > 0 ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-slate-50 text-slate-400 border-slate-100",
        statusDot: rooms.length > 0 ? "bg-emerald-500" : "bg-slate-300"
      },
      {
        icon: CheckCircle2, iconBg: "bg-teal-50", iconColor: "text-teal-500",
        label: "Rekap Kehadiran", date: todayShort, count: "Pemantauan Aktif",
        note: "Absensi harian (Kesiswaan)", progress: 100, type: "absensi",
        statusLabel: "Selesai",
        statusCls: "bg-emerald-50 text-emerald-600 border-emerald-100",
        statusDot: "bg-emerald-500"
      },
      {
        icon: Users, iconBg: "bg-sky-50", iconColor: "text-sky-500",
        label: "Data Siswa PKL", date: todayShort, count: `${dashLogs?.totalPklStudents ?? 382} Siswa`,
        note: "Peserta Praktik Kerja Lapangan", progress: 100, type: "pkl_siswa",
        statusLabel: "Selesai",
        statusCls: "bg-emerald-50 text-emerald-600 border-emerald-100",
        statusDot: "bg-emerald-500"
      },
      {
        icon: BookOpen, iconBg: "bg-[var(--ui-primary)]/10", iconColor: "text-indigo-500",
        label: "Jurnal Harian PKL", date: todayShort, count: `Tersedia`,
        note: "Laporan kegiatan PKL siswa", progress: 100, type: "pkl_jurnal",
        statusLabel: "Selesai",
        statusCls: "bg-emerald-50 text-emerald-600 border-emerald-100",
        statusDot: "bg-emerald-500"
      },
    ];
    if (isTU) return defaultRows.filter(r => ['absensi', 'kelas', 'guru', 'pkl_siswa'].includes(r.type));
    if (isKepsek) return defaultRows;
    return defaultRows;
  })();

  // Define role-specific cards to ensure different content per role
  const allStatCards = {
    siswa: { label: "Total Siswa", value: students.length, icon: "/icons/045-account.svg", color: "bg-sky-50 text-sky-500", sub: "Siswa Aktif", subIcon: Users, tab: "siswa" },
    kelas: { label: "Total Kelas", value: classes.length, icon: "/icons/008-warehouse.svg", color: "bg-[var(--ui-primary)]/10 text-indigo-500", sub: `${majorCount} Jurusan aktif`, subIcon: TrendingUp, tab: "kelas" },
    guru: { label: "Total Guru", value: teachers.length, icon: "/icons/066-education.svg", color: "bg-emerald-50 text-emerald-500", sub: `${productiveTeachers} Produktif`, subIcon: TrendingUp, tab: "data_pegawai" },
    mapel: { label: "Total Mapel", value: subjects.length, icon: "/icons/092-file.svg", color: "bg-purple-50 text-purple-500", sub: `${practiceSubjects} Praktik`, subIcon: Activity, tab: "mapel" },
    ruangan: { label: "Total Ruangan", value: rooms.length, icon: "/icons/016-map pin.svg", color: "bg-amber-50 text-amber-500", sub: `${roomUsagePercent}% Terpakai`, subIcon: TrendingUp, tab: "ruangan" },
    jadwal: { label: "Slot Jadwal", value: scheduleSlots, icon: "/icons/086-calendar.svg", color: "bg-[var(--ui-primary)]/10 text-indigo-500", sub: "Aktif", subIcon: CheckCircle2, tab: "generate" },
    absen: { 
      label: "Kehadiran", 
      value: (dashLogs?.hikvisionStudentToday?.length && students.length > 0)
        ? `${Math.round((dashLogs.hikvisionStudentToday.length / students.length) * 100)}%` 
        : (dashLogs?.overallAttendanceRate ? `${dashLogs.overallAttendanceRate}%` : "0%"), 
      icon: "/icons/079-checklist.svg", 
      color: "bg-teal-50 text-teal-500", 
      sub: "Hari Ini", 
      subIcon: Activity, 
      tab: "laporan_absensi" 
    },
    presensiSiswa: { label: "Presensi Siswa", value: `${dashLogs?.hikvisionStudentToday?.length || 0} Hadir`, icon: "/icons/079-checklist.svg", color: "bg-emerald-50 text-emerald-600", sub: "Hari Ini", subIcon: CheckCircle2, tab: "hikvision_report_siswa" },
    beban: { label: "Total JP", value: teachingLoads.reduce((sum, load) => sum + (Number(load.duration) || 0), 0), icon: "/icons/035-graph bar.svg", color: "bg-rose-50 text-rose-500", sub: "Beban Mengajar", subIcon: BookOpen, tab: "beban" },
    pklSiswa: { label: "Siswa PKL", value: dashLogs?.totalPklStudents ?? (dashLogs?.latestStudentLogs?.length || 0), icon: "/icons/045-account.svg", color: "bg-sky-50 text-sky-500", sub: "Aktif", subIcon: Activity, tab: "pkl_data_siswa" },
    pklMitra: { label: "Mitra DUDI", value: dashLogs?.totalPklLocations ?? 0, icon: "/icons/008-warehouse.svg", color: "bg-amber-50 text-amber-500", sub: "Terdaftar", subIcon: TrendingUp, tab: "pkl_data_perusahaan" },
    pklJurnal: { label: "Jurnal PKL", value: dashLogs?.totalPklLogbooksPending ?? 0, icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-500", sub: "Pending", subIcon: AlertTriangle, tab: "pkl_jurnal" },
    modulAjar: { label: "Modul Ajar", value: dashLogs?.totalModulAjar ?? syllabuses?.length ?? 0, icon: "/icons/066-education.svg", color: "bg-purple-50 text-purple-600", sub: "Perangkat Ajar", subIcon: BookOpen, tab: "modul_ajar" },
    jurnalHarian: { label: "Jurnal Mengajar", value: todayClasses?.length || 0, icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", sub: "Sesi Hari Ini", subIcon: CheckCircle2, tab: "jurnal_harian" },
    presensiMandiri: { label: "Presensi Mandiri", value: "Tepat Waktu", icon: "/icons/079-checklist.svg", color: "bg-sky-50 text-sky-600", sub: "Kehadiran Guru", subIcon: Activity, tab: "absensiguru" },
    walasReport: { label: "Laporan Walas", value: myStudentsCount || 0, icon: "/icons/063-follow.svg", color: "bg-indigo-50 text-indigo-600", sub: `Kelas ${currentUser?.walasClass || ''}`, subIcon: Users, tab: "walas_report" },
    layananBK: { label: "Pusat BK", value: dashLogs?.problematicStudentLogs?.length || 0, icon: "/icons/013-shield.svg", color: "bg-rose-50 text-rose-600", sub: "Perlu Binaan", subIcon: AlertTriangle, tab: "kedisiplinan_hub" },
    prestasiSiswa: { label: "Prestasi Siswa", value: dashLogs?.achievingStudentLogs?.length || 0, icon: "/icons/014-award.svg", color: "bg-violet-50 text-violet-600", sub: "Siswa Berprestasi", subIcon: Activity, tab: "riwayat_prestasi" },
    kalender: { label: "Kalender", value: todayShort, icon: "/icons/086-calendar.svg", color: "bg-emerald-50 text-emerald-600", sub: "Agenda Sekolah", subIcon: Calendar, tab: "akademik" },
    pesan: { label: "Pengumuman", value: dashboardMessages?.length || 0, icon: "/icons/087-chat.svg", color: "bg-cyan-50 text-cyan-600", sub: "Informasi", subIcon: MessageSquare, tab: "pesan" },
    esurat: { label: "E-Surat", value: "Aktif", icon: "/icons/092-file.svg", color: "bg-teal-50 text-teal-600", sub: "Administrasi", subIcon: FileText, tab: "esurat" },
  };

  const topCards = isKepsek ? [allStatCards.guru, allStatCards.pklSiswa, allStatCards.absen, allStatCards.jadwal]
    : (isAdmin || isSuperAdmin) ? [allStatCards.siswa, allStatCards.presensiSiswa, allStatCards.guru, allStatCards.modulAjar]
    : isWaka ? (
      activeDivision === "kurikulum" ? [allStatCards.jadwal, allStatCards.beban, allStatCards.mapel, allStatCards.guru]
        : activeDivision === "sarpras" ? [allStatCards.ruangan, allStatCards.kelas, allStatCards.jadwal, allStatCards.guru]
          : activeDivision === "hubin" ? [allStatCards.pklSiswa, allStatCards.pklMitra, allStatCards.pklJurnal, allStatCards.guru]
            : [allStatCards.siswa, allStatCards.presensiSiswa, allStatCards.layananBK, allStatCards.prestasiSiswa]
    )
      : isBK ? [allStatCards.layananBK, allStatCards.presensiSiswa, allStatCards.siswa, allStatCards.prestasiSiswa]
      : isTU ? [allStatCards.absen, allStatCards.siswa, allStatCards.guru, allStatCards.esurat]
      : isWalas ? [allStatCards.walasReport, allStatCards.jurnalHarian, allStatCards.modulAjar, allStatCards.jadwal]
      : isKaryawan ? [allStatCards.presensiMandiri, allStatCards.kalender, allStatCards.pesan, { ...allStatCards.presensiMandiri, label: "Status Kehadiran", sub: "Kehadiran Mandiri", tab: "absensiguru" }]
      : [allStatCards.jadwal, allStatCards.jurnalHarian, allStatCards.modulAjar, allStatCards.presensiMandiri];

  if (isKepsek) {
    return (
      <Suspense fallback={<div className="min-h-[320px] flex items-center justify-center"><div className="w-8 h-8 rounded-full border-3 border-slate-200 border-t-[var(--ui-primary)] animate-spin" /></div>}>
        <KepsekExecutiveDashboard
          currentUser={currentUser}
          classes={classes}
          teachers={teachers}
          staffs={staffsStore}
          students={studentsStore}
          subjects={subjects}
          rooms={rooms}
          schedule={schedule}
          teachingLoads={teachingLoads}
          subjectComposition={subjectComposition}
          dashLogs={dashLogs}
          setDashLogs={setDashLogs}
          attendanceRecords={attendanceRecords}
          dashboardMessages={dashboardMessages}
          academicCalendar={academicCalendar || []}
          calendarCategories={calendarCategories || []}
          activityLogs={useAppStore.getState().activityLogs || []}
          setActiveTab={setActiveTab}
        />
      </Suspense>
    );
  }

  return (
    <div className="max-w-[1800px] mx-auto w-full flex-1 flex flex-col gap-3.5 sm:gap-3.5 animate-in fade-in duration-300 pb-24 sm:pb-8">

      {/* ======= MOBILE REFINED GREETING BAR (SINGLE COHESIVE ROW + FULL READABLE NAME) ======= */}
      <div className="sm:hidden flex items-start justify-between gap-2.5 pt-1 pb-0.5">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className="w-10 h-10 rounded-[var(--ui-radius-control)] text-white font-extrabold text-xs flex items-center justify-center shrink-0"
            style={{ background: "var(--ui-primary)" }}
          >
            {(currentUser?.name || currentUser?.username || 'AD').slice(0, 2).toUpperCase()}
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <h1 className="text-[13.5px] font-black text-slate-800 dark:text-white tracking-tight leading-snug break-words">
              Hai, {currentUser?.name || currentUser?.username || 'Pengguna'}
            </h1>
            <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-semibold leading-tight break-words mt-0.5">
              {dashboardMode.label || activeRole}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          <ThemeToggleButton size={16} className="bg-slate-100/80 dark:bg-[#18181C]" />
          <button
            type="button"
            onClick={() => setShowMobileNotif(true)}
            className="relative w-9 h-9 rounded-[var(--ui-radius-control)] bg-slate-100/80 dark:bg-[#18181C] flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#222228] active:scale-95 transition-all cursor-pointer"
            title="Notifikasi"
          >
            <Bell size={16} strokeWidth={2.1} />
            {todayClasses && todayClasses.length > 0 && !todayCalendarNote?.isHoliday && (
              <span className="min-w-[16px] h-4 px-1 rounded-full bg-[var(--ui-primary)] text-white text-[9px] font-black flex items-center justify-center border border-white dark:border-[#09090B] absolute -top-1 -right-1">
                {todayClasses.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ======= MOBILE REFERENCE DASHBOARD LAYOUT (ADMIN/MANAGEMENT) (< sm) ======= */}
      <div className="sm:hidden flex flex-col gap-3 text-left mb-2">

        {/* 1. HERO BANNER CARD (COLORFUL GRADIENT + CONSISTENT UI RADIUS) */}
        <div
          role="button"
          tabIndex="0"
          onClick={() => {
            if (dashboardMessages && dashboardMessages.length > 0) {
              setActiveAnnouncementDetail(dashboardMessages[0]);
            } else {
              setActiveTab(dashboardMode.actions?.[0]?.tab || 'generate');
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              if (dashboardMessages && dashboardMessages.length > 0) {
                setActiveAnnouncementDetail(dashboardMessages[0]);
              } else {
                setActiveTab(dashboardMode.actions?.[0]?.tab || 'generate');
              }
            }
          }}
          className="relative overflow-hidden rounded-[var(--ui-radius-card)] p-4 text-white cursor-pointer active:scale-[0.99] transition-transform"
          style={{ backgroundColor: "var(--ui-primary, #16a34a)" }}
        >
          <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/15 pointer-events-none" />
          <div className="absolute right-8 -bottom-10 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-white/20 text-[9.5px] font-extrabold uppercase tracking-wider text-white mb-1.5 backdrop-blur-xs">
                {dashboardMessages && dashboardMessages.length > 0
                  ? 'Informasi Sekolah'
                  : todayCalendarNote
                    ? todayCalendarNote.badgeLabel
                    : (activeRole || 'Sistem Sekolah')}
              </span>
              <h2 className="text-base font-black tracking-tight leading-snug truncate">
                {dashboardMessages && dashboardMessages.length > 0
                  ? dashboardMessages[0].title
                  : todayCalendarNote
                    ? todayCalendarNote.title
                    : (dashboardMode.label || "Kurikulum & KBM Sekolah")}
              </h2>
              <p className="text-[11px] font-medium text-white/90 truncate mt-0.5">
                {dashboardMessages && dashboardMessages.length > 0
                  ? (dashboardMessages[0].content || dashboardMessages[0].body)
                  : todayCalendarNote
                    ? todayCalendarNote.note
                    : (dashboardMode.subtitle || `Total ${classes.length} Kelas • ${teachers.length} Guru Terdaftar`)}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="inline-flex items-center h-7 px-2 rounded-[var(--ui-radius-small)] bg-black/20 text-white text-[10px] font-bold backdrop-blur-xs">
                  {todayShort}
                </span>
                <DashboardPrayerSchedule user={currentUser} compact variant="heroChip" />
              </div>
            </div>
            <InteractiveMascot
              source={dashboardMessages && dashboardMessages.length > 0 ? '/maskot/05-Ekspresi/kara-antusias.svg' : '/maskot/05-Ekspresi/kara-gembira.svg'}
              className="w-24 h-24 -my-3 -mr-1"
              label="Pendamping dashboard"
            />
          </div>
        </div>

        {/* 2. 2-COLUMN SPLIT SUMMARY CARD (COLORFUL + CONSISTENT UI RADIUS) */}
        {!isWaka && (
          <div className="ui-card bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 overflow-hidden">
            <div className="grid grid-cols-2 divide-x divide-slate-200/80 p-4">
              <div className="pr-3 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                    <span className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shrink-0">
                      <Building2 size={12} />
                    </span>
                    <span className="truncate">{isTU ? 'Total Siswa' : 'Total Kelas'}</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 tracking-tight mt-1.5 leading-none">
                    {isTU ? `${useDataStore.getState()?.students?.length || 0}` : `${classes.length} Kelas`}
                  </div>
                  <p className="text-[10.5px] font-semibold text-slate-400 mt-1 truncate">
                    {isTU ? 'Siswa terdaftar' : `${rooms.length} Ruang tersedia`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab(dashboardMode.actions?.[0]?.tab || (isTU ? 'siswa' : 'generate'))}
                  className="w-full py-2 px-3 rounded-[var(--ui-radius-control)] bg-[var(--ui-primary-btn,var(--ui-primary))] hover:opacity-90 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer border-none active:scale-95 shadow-2xs"
                >
                  <span className="truncate">{dashboardMode.actions?.[0]?.label || (isTU ? 'Data Siswa' : 'Jadwal')}</span>
                  <ChevronRight size={12} className="shrink-0" />
                </button>
              </div>

              <div className="pl-3 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                    <span className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-600 border border-indigo-200/70 flex items-center justify-center shrink-0">
                      <Users size={12} />
                    </span>
                    <span className="truncate">Guru Aktif</span>
                  </div>
                  <div className="text-xl font-black text-slate-900 tracking-tight mt-1.5 leading-none">
                    {teachers.length} Guru
                  </div>
                  <p className="text-[10.5px] font-semibold text-slate-400 mt-1 truncate">
                    {scheduleSlots} Slot terjadwal
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab(isTU ? 'laporan_absensi' : (isKepsek ? 'laporan_absensi' : 'absensiguru'))}
                  className="w-full py-2 px-3 rounded-[var(--ui-radius-control)] bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer border-none active:scale-95 shadow-2xs"
                >
                  <span className="truncate">{isTU || isKepsek ? 'Laporan' : 'Absensi'}</span>
                  <ChevronRight size={12} className="shrink-0" />
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab(isTU ? 'laporan_absensi' : (isKepsek ? 'laporan_absensi' : 'data_pegawai'))}
              className="w-full py-2 px-4 text-[11px] font-bold text-[var(--ui-primary)] hover:opacity-80 border-t border-slate-100 cursor-pointer transition-opacity border-x-0 border-b-0"
              style={{ backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 10%, var(--ui-card-bg, #ffffff))" }}
            >
              Lihat detail ringkasan
            </button>
          </div>
        )}

        {/* ======= JADWAL MENGAJAR & JURNAL KBM HARI INI (UNTUK WAKA) ======= */}
        {isWaka && (
          <TeachingScheduleCard
            todayClasses={todayClasses}
            selectedClass={selectedClass}
            selectedTodayClassIdx={selectedTodayClassIdx}
            setSelectedTodayClassIdx={setSelectedTodayClassIdx}
            setActiveTab={setActiveTab}
            calendarNote={todayCalendarNote}
            missedJournals={missedJournals}
          />
        )}

        {/* 2. PINTASAN CEPAT (KARTU PUTIH 4 KOLOM DENGAN UI RADIUS) */}
        <div className="ui-card bg-white p-3.5 rounded-[var(--ui-radius-card)] border border-slate-200/80">
          <div className="grid grid-cols-4 gap-x-2 gap-y-3">
            {(() => {
              let dynamicShortcuts = [];

              if (isTU) {
                dynamicShortcuts = [
                  { label: "Laporan Absensi", icon: "/icons/079-checklist.svg", tab: "laporan_absensi" },
                  { label: "E-Surat", icon: "/icons/092-file.svg", tab: "esurat" },
                  { label: "Data Siswa", icon: "/icons/045-account.svg", tab: "siswa" },
                  { label: "Kartu Pelajar", icon: "/icons/045-account.svg", tab: "kartu_pelajar" },
                  { label: "Data Pegawai", icon: "/icons/035-graph bar.svg", tab: "data_pegawai" },
                  { label: "Data Kelas", icon: "/icons/008-warehouse.svg", tab: "kelas" },
                  { label: "Siswa Keluar", icon: "/icons/045-account.svg", tab: "siswa_keluar" },
                  { label: "Rekap Presensi", icon: "/icons/079-checklist.svg", tab: "absensi" },
                ];
              } else if (isSuperAdmin) {
                dynamicShortcuts = [
                  { label: "Pegawai", icon: "/icons/045-account.svg", tab: "data_pegawai" },
                  { label: "Jadwal", icon: "/icons/011-schedule.svg", tab: "generate" },
                  { label: "Modul", icon: "/icons/066-education.svg", tab: "modul_ajar" },
                  { label: "Kalender", icon: "/icons/086-calendar.svg", tab: "akademik" },
                  { label: "Absensi", icon: "/icons/092-file.svg", tab: "absensi" },
                  { label: "Pengumuman", icon: "/icons/023-pencil.svg", tab: "pesan" },
                  { label: "Hak Akses", icon: "/icons/013-shield.svg", tab: "hak_akses" },
                  { label: "Pengaturan", icon: "/icons/063-follow.svg", tab: "pengaturan" },
                ];
              } else if (isKepsek) {
                dynamicShortcuts = [
                  { label: "Pantau Jadwal", icon: "/icons/086-calendar.svg", tab: "generate" },
                  { label: "Rekap Absensi", icon: "/icons/079-checklist.svg", tab: "absensi" },
                  { label: "Siswa PKL", icon: "/icons/045-account.svg", tab: "pkl_data_siswa" },
                  { label: "Jurnal PKL", icon: "/icons/092-file.svg", tab: "pkl_jurnal" },
                  { label: "Data Pegawai", icon: "/icons/045-account.svg", tab: "data_pegawai" },
                  { label: "Data Siswa", icon: "/icons/045-account.svg", tab: "siswa" },
                  { label: "Modul Ajar", icon: "/icons/092-file.svg", tab: "modul_ajar" },
                  { label: "Pesan", icon: "/icons/087-chat.svg", tab: "pesan" },
                ];
              } else if (isWaka) {
                if (activeDivision === 'kurikulum') {
                  dynamicShortcuts = [
                    { label: "Jadwal", icon: "/icons/011-schedule.svg", tab: "generate" },
                    { label: "Beban KBM", icon: "/icons/035-graph bar.svg", tab: "beban" },
                    { label: "Modul Ajar", icon: "/icons/092-file.svg", tab: "modul_ajar" },
                    { label: "Ketersediaan", icon: "/icons/086-calendar.svg", tab: "ketersediaan" },
                    { label: "Mapel", icon: "/icons/092-file.svg", tab: "mapel" },
                    { label: "Data Kelas", icon: "/icons/008-warehouse.svg", tab: "kelas" },
                    { label: "Data Pegawai", icon: "/icons/045-account.svg", tab: "data_pegawai" },
                    { label: "Jurnal KBM", icon: "/icons/092-file.svg", tab: "jurnal_harian" },
                  ];
                } else if (activeDivision === 'kesiswaan') {
                  dynamicShortcuts = [
                    { label: "Presensi Siswa", icon: "/icons/079-checklist.svg", tab: "hikvision_report_siswa" },
                    { label: "Izin & Sakit", icon: "/icons/079-checklist.svg", tab: "kedisiplinan_absensi" },
                    { label: "Piket & Tatib", icon: "/icons/013-shield.svg", tab: "kedisiplinan_piket" },
                    { label: "Layanan BK", icon: "/icons/045-account.svg", tab: "kedisiplinan_bpbk" },
                    { label: "Poin Tatib", icon: "/icons/013-shield.svg", tab: "tatib_skor" },
                    { label: "Prestasi", icon: "/icons/063-follow.svg", tab: "riwayat_prestasi" },
                    { label: "Catatan Walas", icon: "/icons/023-pencil.svg", tab: "catatan_walikelas" },
                    { label: "Pesan", icon: "/icons/087-chat.svg", tab: "pesan" },
                  ];
                } else if (activeDivision === 'hubin') {
                  dynamicShortcuts = [
                    { label: "Siswa PKL", icon: "/icons/045-account.svg", tab: "pkl_data_siswa" },
                    { label: "Mitra DUDI", icon: "/icons/008-warehouse.svg", tab: "pkl_data_perusahaan" },
                    { label: "Penugasan", icon: "/icons/066-education.svg", tab: "pkl_penugasan" },
                    { label: "Jurnal PKL", icon: "/icons/092-file.svg", tab: "pkl_jurnal" },
                    { label: "Administrasi", icon: "/icons/092-file.svg", tab: "pkl_administrasi" },
                    { label: "Laporan PKL", icon: "/icons/063-follow.svg", tab: "pkl_laporan" },
                    { label: "Presensi PKL", icon: "/icons/079-checklist.svg", tab: "pkl_absensi_setting" },
                    { label: "Pesan", icon: "/icons/087-chat.svg", tab: "pesan" },
                  ];
                } else if (activeDivision === 'sarpras') {
                  dynamicShortcuts = [
                    { label: "Data Ruangan", icon: "/icons/016-map pin.svg", tab: "ruangan" },
                    { label: "Denah Sekolah", icon: "/icons/008-warehouse.svg", tab: "denah" },
                    { label: "Sarana Fasilitas", icon: "/icons/008-warehouse.svg", tab: "fasilitas" },
                    { label: "Pantau Jadwal", icon: "/icons/086-calendar.svg", tab: "generate" },
                    { label: "Data Kelas", icon: "/icons/008-warehouse.svg", tab: "kelas" },
                    { label: "Jurnal KBM", icon: "/icons/092-file.svg", tab: "jurnal_harian" },
                    { label: "Pengumuman", icon: "/icons/023-pencil.svg", tab: "pesan" },
                    { label: "Presensi Mandiri", icon: "/icons/079-checklist.svg", tab: "absensiguru" },
                  ];
                } else if (activeDivision === 'humas') {
                  dynamicShortcuts = [
                    { label: "Pesan", icon: "/icons/087-chat.svg", tab: "pesan" },
                    { label: "Tampilan Web", icon: "/icons/063-follow.svg", tab: "tampilan" },
                    { label: "Kalender", icon: "/icons/086-calendar.svg", tab: "akademik" },
                    { label: "Jadwal", icon: "/icons/011-schedule.svg", tab: "generate" },
                    { label: "Modul Ajar", icon: "/icons/066-education.svg", tab: "modul_ajar" },
                    { label: "Presensi", icon: "/icons/079-checklist.svg", tab: "absensiguru" },
                    { label: "Ketersediaan", icon: "/icons/086-calendar.svg", tab: "ketersediaan" },
                    { label: "Jurnal KBM", icon: "/icons/092-file.svg", tab: "jurnal_harian" },
                  ];
                }
              } else if (isBK) {
                dynamicShortcuts = [
                  { label: "Layanan BK", icon: "/icons/045-account.svg", tab: "kedisiplinan_bpbk" },
                  { label: "Presensi Siswa", icon: "/icons/079-checklist.svg", tab: "hikvision_report_siswa" },
                  { label: "Izin & Sakit", icon: "/icons/079-checklist.svg", tab: "kedisiplinan_absensi" },
                  { label: "Piket", icon: "/icons/013-shield.svg", tab: "kedisiplinan_piket" },
                  { label: "Prestasi", icon: "/icons/063-follow.svg", tab: "riwayat_prestasi" },
                  { label: "Catatan Walas", icon: "/icons/023-pencil.svg", tab: "catatan_walikelas" },
                  { label: "Data Siswa", icon: "/icons/045-account.svg", tab: "siswa" },
                  { label: "Pesan", icon: "/icons/087-chat.svg", tab: "pesan" },
                ];
              } else if (isWalas) {
                dynamicShortcuts = [
                  { label: "Laporan Walas", icon: "/icons/063-follow.svg", tab: "walas_report" },
                  { label: "Surat Izin/Sakit", icon: "/icons/079-checklist.svg", tab: "kedisiplinan_absensi" },
                  { label: "Catatan Walas", icon: "/icons/023-pencil.svg", tab: "catatan_walikelas" },
                  { label: "Rekap Jurnal", icon: "/icons/092-file.svg", tab: "rekap_jurnal_kelas" },
                  { label: "Jurnal KBM", icon: "/icons/092-file.svg", tab: "jurnal_harian" },
                  { label: "Jadwal", icon: "/icons/011-schedule.svg", tab: "generate" },
                  { label: "Modul Ajar", icon: "/icons/066-education.svg", tab: "modul_ajar" },
                  { label: "Kalender", icon: "/icons/086-calendar.svg", tab: "akademik" },
                ];
              } else if (activeRole === 'karyawan') {
                dynamicShortcuts = [
                  { label: "Presensi Saya", icon: "/icons/045-account.svg", tab: "absensiguru" },
                  { label: "Kalender", icon: "/icons/086-calendar.svg", tab: "akademik" },
                  { label: "Pengumuman", icon: "/icons/087-chat.svg", tab: "pesan" },
                  { label: "Pusat Pesan", icon: "/icons/087-chat.svg", tab: "pesan" },
                ];
              } else {
                dynamicShortcuts = [
                  { label: "Jurnal KBM", icon: "/icons/092-file.svg", tab: "jurnal_harian" },
                  { label: "Jadwal KBM", icon: "/icons/011-schedule.svg", tab: "generate" },
                  { label: "Modul Ajar", icon: "/icons/066-education.svg", tab: "modul_ajar" },
                  { label: "Presensi Guru", icon: "/icons/079-checklist.svg", tab: "absensiguru" },
                  { label: "Ketersediaan", icon: "/icons/086-calendar.svg", tab: "ketersediaan" },
                  { label: "Jadwal Saya", icon: "/icons/011-schedule.svg", tab: "generate" },
                  { label: "Kalender", icon: "/icons/086-calendar.svg", tab: "akademik" },
                  { label: "Pesan", icon: "/icons/087-chat.svg", tab: "pesan" },
                ];
              }

              const allowedShortcuts = ensureFourOrEightShortcuts(dynamicShortcuts, checkIsAllowed);

              return allowedShortcuts.map((shortcut, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveTab(shortcut.tab)}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer border-none bg-transparent p-1 focus:outline-none touch-manipulation active:scale-90 transition-transform"
                >
                  <div
                    className="w-11 h-11 rounded-[var(--ui-radius-control)] border border-slate-200/70 flex items-center justify-center transition-transform"
                    style={{ backgroundColor: "color-mix(in srgb, var(--ui-primary, #3DAA37) 8%, var(--ui-card-bg, #ffffff))" }}
                  >
                    <img src={shortcut.icon} className="w-5 h-5 object-contain" alt="" />
                  </div>
                  <span className="text-[10px] font-bold text-slate-700 text-center leading-tight line-clamp-2">
                    {shortcut.label}
                  </span>
                </button>
              ));
            })()}
          </div>
        </div>

      </div>

      {/* ======= COLORFUL & CLEAN DESKTOP HERO BANNER (ADMIN/UMUM) ======= */}
      <div
        className="hidden sm:flex relative overflow-hidden items-center justify-between gap-4 py-4 px-5 text-white rounded-[var(--ui-radius-card,12px)] mb-1"
        style={{ backgroundColor: "var(--ui-primary, #16a34a)" }}
      >
        <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-white/15 pointer-events-none" />
        <div className="absolute right-20 -bottom-12 w-28 h-28 rounded-full bg-white/10 pointer-events-none" />

        <div className="relative z-10 flex items-center gap-4 min-w-0 flex-1">
          <div className="w-16 h-16 -my-2 shrink-0 flex items-center justify-center select-none">
            <img
              src={dashboardMessages && dashboardMessages.length > 0 ? '/maskot/05-Ekspresi/kara-antusias.svg' : '/maskot/05-Ekspresi/kara-gembira.svg'}
              alt="Kara Menyapa"
              className="w-full h-full object-contain hover:scale-110 transition-transform"
              onError={(e) => { e.currentTarget.src = "/maskot/05-Ekspresi/kara-senyum.svg"; }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-white tracking-tight truncate">
              Selamat Datang, {currentUser?.name || currentUser?.username || "Pengguna"}!
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-white/20 text-white border border-white/25 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] backdrop-blur-xs">
                <LayoutGrid size={12} strokeWidth={2.4} /> {dashboardMode.badge}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-black/20 text-white px-2.5 py-0.5 rounded-[var(--ui-radius-small)]">
                <Calendar size={12} strokeWidth={2} /> {todayShort}
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setShowPanduan(true)}
            title="Panduan Aplikasi"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ui-radius-control)] bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-all cursor-pointer active:scale-95 backdrop-blur-xs"
          >
            
            <span>Panduan</span>
          </button>
        </div>
      </div>

      {/* Backup Error Alert */}
      {dashLogs?.backupErrors?.length > 0 && isSuperAdmin && (
        <details className="group bg-rose-50 border border-rose-200 rounded-xl overflow-hidden open:pb-3 transition-all mb-4">
          <summary className="p-4 flex items-center justify-between cursor-pointer list-none select-none hover:bg-rose-100/30 transition-colors">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0 text-rose-600 group-open:bg-rose-600 group-open:text-white transition-colors duration-300">
                <AlertTriangle size={20} strokeWidth={2.5} />
              </div>
              <div>
                <h3 className="font-black text-rose-800 text-sm leading-tight">Peringatan: Proses Backup Gagal</h3>
                <p className="text-[11.5px] text-rose-600 font-semibold mt-0.5 group-open:hidden">
                  Terdapat {dashLogs.backupErrors.length} masalah backup yang belum terselesaikan. Klik untuk melihat detail.
                </p>
                <p className="text-[11px] text-rose-600 font-medium mt-0.5 hidden group-open:block">
                  Periksa pesan terbaru untuk setiap tujuan backup.
                </p>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-rose-100/80 flex items-center justify-center text-rose-500 group-open:rotate-180 transition-transform duration-300 shrink-0">
              <ChevronDown size={16} strokeWidth={2.5} />
            </div>
          </summary>
          <div className="px-4 pb-1">
            <div className="space-y-1.5 pt-2 border-t border-rose-200/60 max-h-[220px] overflow-y-auto custom-scrollbar pr-1">
              {dashLogs.backupErrors.map((err, i) => (
                <div key={i} className="flex flex-col gap-0.5 p-2 bg-white/70 rounded-lg border border-rose-100/80">
                  <span className="text-[10px] font-black uppercase text-rose-500 tracking-wider">
                    {new Date(err.time).toLocaleDateString('id-ID', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} • {err.action}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 leading-relaxed">{err.detail}</span>
                </div>
              ))}
            </div>
          </div>
        </details>
      )}

      {/* Superadmin Live System Health & Backup Strip */}
      {isSuperAdmin && (
        <Suspense fallback={null}>
          <SuperadminSystemHealthStrip onNavigate={setActiveTab} />
        </Suspense>
      )}

      {/* ======= 1. STATISTIK UTAMA (4 STAT CARDS) ======= */}
      <div className="hidden sm:grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {topCards.map((card, idx) => {
          const cardThemes = [
            { iconBg: 'bg-indigo-50 text-indigo-600 border-indigo-100', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200/60' },
            { iconBg: 'bg-sky-50 text-sky-600 border-sky-100', badge: 'bg-sky-50 text-sky-700 border-sky-200/60' },
            { iconBg: 'bg-amber-50 text-amber-600 border-amber-100', badge: 'bg-amber-50 text-amber-700 border-amber-200/60' },
            { iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-100', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/60' },
          ];
          const theme = cardThemes[idx % cardThemes.length];

          return (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveTab(card.tab)}
              className="bg-white hover:bg-slate-50/70 p-2.5 sm:p-3 rounded-xl border border-slate-200/80 hover:border-slate-300 flex items-center justify-between gap-3 active:scale-[0.98] transition-all duration-200 group cursor-pointer text-left w-full"
            >
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center shrink-0 border ${theme.iconBg}`}>
                  {typeof card.icon === 'string' ? (
                    <img src={card.icon} className="w-4 h-4 sm:w-4.5 sm:h-4.5 object-contain" alt="" />
                  ) : (
                    <card.icon size={16} strokeWidth={2.2} />
                  )}
                </div>
                <div className="min-w-0 flex flex-col">
                  <span className="text-[9.5px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate group-hover:text-primary transition-colors">
                    {card.label}
                  </span>
                  <span className="text-lg sm:text-xl font-black text-slate-800 tracking-tight leading-none mt-0.5">
                    {card.value}
                  </span>
                </div>
              </div>

              {card.sub && (
                <span className={`text-[8.5px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${theme.badge}`}>
                  {card.sub}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Dashboard Messages Carousel */}
      {dashboardMessages?.length > 0 && (
        <DashboardMessageCarousel dashboardMessages={dashboardMessages} />
      )}

      {/* ======= 2. KEHADIRAN HARI INI ======= */}
      <div className="hidden sm:block">
        <AttendanceTodaySection
          attendanceRecords={attendanceRecords}
          dashLogs={dashLogs}
          teachers={teachers}
          staffs={staffs}
          currentUser={currentUser}
          isSuperAdmin={isSuperAdmin}
          isKepsek={isKepsek}
          isWaka={isWaka}
          isTU={isTU}
          activeDivision={activeDivision}
          setActiveTab={setActiveTab}
        />
      </div>

      {/* ======= JADWAL MENGAJAR & JURNAL KBM HARI INI (UNTUK WAKA) ======= */}
      {isWaka && (
        <div className="hidden sm:block">
          <TeachingScheduleCard
            todayClasses={todayClasses}
            selectedClass={selectedClass}
            selectedTodayClassIdx={selectedTodayClassIdx}
            setSelectedTodayClassIdx={setSelectedTodayClassIdx}
            setActiveTab={setActiveTab}
            isDesktop={true}
            calendarNote={todayCalendarNote}
            missedJournals={missedJournals}
          />
        </div>
      )}

      {/* ======= 3. MONITOR & AKTIVITAS + LOG AKTIVITAS PENGGUNA ======= */}
      <div className="w-full flex flex-col xl:flex-row gap-3">
        {/* Monitor & Aktivitas (Lebih Besar & Kiri) */}
        <div className="flex-1 min-w-0">
          <SharedDashboardLogs onLogsFetched={setDashLogs} />
        </div>
        {/* Log Aktivitas & Login (Hanya Kepala Sekolah & Admin) */}
        {(isSuperAdmin || isKepsek) && (
          <div className="w-full xl:w-[420px] shrink-0">
            <Suspense fallback={<div className="ui-card h-48 rounded-[var(--ui-radius-card)] bg-white animate-pulse" />}>
              <LiveUserActivityLog onNavigateTab={setActiveTab} />
            </Suspense>
          </div>
        )}
      </div>


      {/* ======= MIDDLE SECTION: UNIFIED RINGKASAN & STATISTIK ======= */}
      <div className="w-full flex flex-col gap-3">

        {/* Full-width Ringkasan & Grafik Card */}
        <div className="bg-white border border-slate-200/80 rounded-xl p-2.5 sm:p-3 flex flex-col">

          {/* Header Bar: Tabs Navigation */}
          <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100/80 rounded-lg border border-slate-200/60">
              <button
                type="button"
                onClick={() => setActiveMiddleTab('ringkasan')}
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-bold transition-all cursor-pointer border-none ${activeMiddleTab === 'ringkasan'
                  ? 'bg-white text-slate-900 border border-slate-200/60'
                  : 'text-slate-500 hover:text-slate-700 bg-transparent'
                  }`}
              >
                <img src="/icons/046-report.svg" alt="Ringkasan" className="w-3.5 h-3.5 opacity-85" />
                <span>Ringkasan Sistem</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveMiddleTab('statistik')}
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-bold transition-all cursor-pointer border-none ${activeMiddleTab === 'statistik'
                  ? 'bg-white text-slate-900 border border-slate-200/60'
                  : 'text-slate-500 hover:text-slate-700 bg-transparent'
                  }`}
              >
                <img src="/icons/035-graph bar.svg" alt="Statistik" className="w-3.5 h-3.5 opacity-85" />
                <span>Statistik & Visualisasi</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
              <span className="hidden min-[420px]:inline">{summaryRows.length} Modul Terpantau</span>
            </div>
          </div>

          {/* TAB CONTENT: Ringkasan Sistem Sekolah */}
          {activeMiddleTab === 'ringkasan' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 animate-in fade-in duration-200">
              {summaryRows.map((row, i) => (
                <div
                  key={i}
                  className="p-2 sm:p-2.5 rounded-lg bg-slate-50/60 hover:bg-slate-50/90 border border-slate-200/80 hover:border-slate-300 transition-all flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center gap-2">
                    {/* Icon Box */}
                    <div className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border border-slate-100 ${row.iconBg} ${row.iconColor}`}>
                      <row.icon size={12} strokeWidth={2.2} />
                    </div>

                    {/* Title & Count */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-slate-800 text-[10.5px] truncate">{row.label}</span>
                        <span className={`inline-flex items-center px-1.5 py-0.2 rounded-md text-[8.5px] font-bold uppercase tracking-wider border shrink-0 ${row.statusLabel === 'Selesai'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                          : row.statusLabel === 'In Progress'
                            ? 'bg-amber-50 text-amber-700 border-amber-200/70'
                            : 'bg-slate-100 text-slate-600 border-slate-200/70'
                          }`}>
                          {row.statusLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-slate-400 font-medium mt-0.5">
                        <span className="truncate">{row.note}</span>
                        <span className="font-bold text-slate-600 shrink-0 ml-1">{row.count}</span>
                      </div>
                    </div>
                  </div>

                  {/* Micro Progress Bar - only shown when in progress to maintain clean minimalism */}
                  {row.progress < 100 && row.progress > 0 && (
                    <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden mt-0.5">
                      <div
                        className="h-full rounded-full transition-all duration-500 bg-amber-500"
                        style={{ width: `${row.progress}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* TAB CONTENT: Grafik Statistik Pembelajaran & Fasilitas */}
          {activeMiddleTab === 'statistik' && (
            <div className="flex-1 flex flex-col animate-in fade-in duration-200">
              <p className="text-[11px] text-slate-500 font-medium mb-3">Analisis beban kerja guru dan pemanfaatan ruang kelas</p>
              <div className="flex-1">
                <Suspense fallback={<DashboardChartsFallback />}>
                  <DashboardCharts
                    subjectComposition={subjectComposition || []}
                    subjectCount={subjects.length}
                    roomCapacityData={roomCapacityData || []}
                    roomUsagePercent={roomUsagePercent}
                    usedRoomCount={usedRooms.size}
                    roomCount={rooms.length}
                    teachers={teachers}
                    classes={classes}
                    schedule={schedule}
                    teachingLoads={teachingLoads}
                  />
                </Suspense>
              </div>
            </div>
          )}

        </div>

        {/* Rekomendasi Aksi System */}
        {isSuperAdmin && summaryRows.filter(r => r.statusLabel !== "Selesai").length > 0 && (
          <div className="bg-amber-50/80 border border-amber-200/70 rounded-[var(--ui-radius-card)] px-3 py-2 flex items-center gap-2.5">
            <div className="shrink-0 w-6 h-6 rounded-[var(--ui-radius-small)] bg-amber-400 text-slate-950 flex items-center justify-center">
              <AlertTriangle size={13} strokeWidth={2.2} />
            </div>
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[10px] font-black text-amber-950 uppercase tracking-tight">Rekomendasi:</span>
              {summaryRows.filter(r => r.statusLabel === "Belum Ada").slice(0, 1).map((r, i) => (
                <span key={i} className="text-[10px] text-amber-900 font-medium flex items-center gap-1">
                  Lengkapi <strong className="font-bold text-amber-950">{r.label}</strong>
                </span>
              ))}
              {summaryRows.filter(r => r.statusLabel === "In Progress").slice(0, 1).map((r, i) => (
                <span key={`p-${i}`} className="text-[10px] text-amber-900 font-medium flex items-center gap-1">
                  Lanjutkan <strong className="font-bold text-amber-950">{r.label}</strong> ({r.progress}%)
                </span>
              ))}
            </div>
          </div>
        )}
      </div>



      {/* Mobile Notification Popover (Non-Modal Dropdown) */}
      {showMobileNotif && (
        <>
          <div className="fixed inset-0 z-[998] bg-transparent" onClick={() => setShowMobileNotif(false)} />
          <div className="fixed left-4 right-4 top-[calc(4rem+env(safe-area-inset-top,0px))] bg-white border border-slate-200/90 rounded-[var(--ui-radius-card)] shadow-md z-[999] max-h-[60vh] flex flex-col animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">

            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3.5 py-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center">
                  <Bell size={14} strokeWidth={2.5} />
                </div>
                <div className="flex flex-col text-left">
                  <h3 className="font-extrabold text-xs text-slate-800 tracking-tight leading-none">Notifikasi</h3>
                  <p className="text-[9.5px] text-slate-500 font-medium mt-0.5">Info &amp; Pengingat Hari Ini</p>
                </div>
              </div>
              <button
                onClick={() => setShowMobileNotif(false)}
                className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-slate-200/60 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition-colors border-none cursor-pointer active:scale-95"
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex flex-col gap-2.5 p-3 overflow-y-auto custom-scrollbar">

              {/* Compact Realtime Notification Strip */}
              <div className="bg-[var(--ui-primary)]/10 border border-[var(--ui-primary)]/20 rounded-[var(--ui-radius-control)] px-3 py-2 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="bg-white p-1 rounded-[var(--ui-radius-small)] text-[var(--ui-primary)] shrink-0">
                    <BellRing className="w-3.5 h-3.5" strokeWidth={2.5} />
                  </div>
                  <div className="flex flex-col min-w-0 text-left">
                    <span className="text-[11.5px] font-black text-slate-800 leading-tight truncate">Notifikasi</span>
                    <span className="text-[10px] font-medium text-slate-500 truncate">Info absensi &amp; jadwal instan</span>
                  </div>
                </div>
                {typeof Notification !== 'undefined' && Notification.permission === 'granted' ? (
                  <span className="px-2 py-0.5 rounded-[var(--ui-radius-small)] bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                    Aktif
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if ("Notification" in window) {
                        Notification.requestPermission().then(p => {
                          if (p === 'granted') alert('Notifikasi diaktifkan.');
                        });
                      }
                    }}
                    className="px-2.5 py-1 text-white font-bold text-[10.5px] rounded-[var(--ui-radius-small)] active:scale-95 transition-all border-none cursor-pointer shrink-0"
                    style={{ backgroundColor: "var(--ui-primary)" }}
                  >
                    Aktifkan
                  </button>
                )}
              </div>

              {/* TODAY'S CLASS REMINDERS (Compact Rows) */}
              <div className="flex flex-col gap-1.5 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    Jadwal Mengajar
                  </span>
                  {todayClasses?.length > 0 && (
                    <span className="text-[9.5px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded-[var(--ui-radius-small)]">
                      {todayClasses.length} Sesi
                    </span>
                  )}
                </div>
                {!todayClasses || todayClasses.length === 0 ? (
                  <div className="text-[11px] font-semibold text-slate-400 py-2.5 text-center bg-slate-50 rounded-[var(--ui-radius-small)] border border-slate-100 border-dashed">
                    Tidak ada jadwal mengajar hari ini.
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {todayClasses.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50/70 border border-slate-200/70 rounded-[var(--ui-radius-small)]">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <Clock3 className="w-3.5 h-3.5" strokeWidth={2.3} />
                          </div>
                          <span className="text-[11.5px] font-extrabold text-slate-800 truncate">
                            {item.subject}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 shrink-0">
                          <span className="bg-white border border-slate-200/70 px-1.5 py-0.5 rounded-[var(--ui-radius-small)] text-slate-700">{item.className}</span>
                          <span>Jam {item.jamStart === item.jamEnd ? item.jamStart : `${item.jamStart}-${item.jamEnd}`}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SYSTEM NOTIFICATION STATUS (Compact) */}
              <div className="flex items-center gap-2.5 px-2.5 py-2 bg-slate-50/80 border border-slate-200/70 rounded-[var(--ui-radius-small)] text-left shrink-0">
                <div className="w-6 h-6 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.5} />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-[11px] font-extrabold text-slate-800 truncate">
                    Monitoring Real-Time Aktif
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 truncate">
                    {typeof Notification !== 'undefined' && Notification.permission === 'granted'
                      ? 'Izin notifikasi browser sudah aktif'
                      : 'Aktifkan notifikasi di atas untuk menerima pembaruan'}
                  </span>
                </div>
              </div>

            </div>
          </div>
        </>
      )}

      {/* Spacer comment */}
      {showAllAnnouncementsModal && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex flex-col justify-end animate-in fade-in duration-200 sm:p-4 sm:items-center sm:justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-[var(--ui-radius-card)] border-t sm:border border-slate-200/80 w-full sm:max-w-lg overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[85vh] animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="w-full flex justify-center pt-3 pb-1 sm:hidden"><div className="w-12 h-1.5 rounded-full bg-slate-200"></div></div>
            <div className="px-4 pb-4 pt-1 sm:pt-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center">
                  <Megaphone size={16} strokeWidth={2.5} />
                </div>
                <h3 className="text-sm font-black text-slate-800">Semua Pemberitahuan</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllAnnouncementsModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors border-none cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-3 custom-scrollbar">
              {(!dashboardMessages || dashboardMessages.length === 0) ? (
                <div className="text-center py-8 text-xs font-bold text-slate-400">
                  Belum ada informasi terbaru saat ini.
                </div>
              ) : (
                dashboardMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    onClick={() => { setShowAllAnnouncementsModal(false); setActiveAnnouncementDetail(msg); }}
                    className="p-4 rounded-[var(--ui-radius-card)] border border-slate-100 bg-slate-50 hover:bg-white hover:border-[var(--ui-primary)]/30 transition-all cursor-pointer flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="bg-rose-100 text-rose-700 text-[8.5px] font-black px-2 py-0.5 rounded uppercase">
                        {msg.priority === 'high' ? 'PENTING' : 'INFO'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-semibold">{msg.date || 'Hari ini'}</span>
                    </div>
                    <h4 className="text-xs font-black text-slate-800">{msg.title}</h4>
                    <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">{msg.content || msg.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Single Announcement */}
      {activeAnnouncementDetail && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex flex-col justify-end animate-in fade-in duration-200 sm:p-4 sm:items-center sm:justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-[var(--ui-radius-card)] border-t sm:border border-slate-200/80 w-full sm:max-w-md overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[85vh] animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="w-full flex justify-center pt-3 pb-1 sm:hidden"><div className="w-12 h-1.5 rounded-full bg-slate-200"></div></div>
            <div className="px-4 pb-4 pt-1 sm:pt-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Megaphone size={16} strokeWidth={2.5} />
                </div>
                <h3 className="text-sm font-black text-slate-800">Detail Pengumuman</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveAnnouncementDetail(null)}
                className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors border-none cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="bg-rose-100 text-rose-700 text-[9px] font-black px-2 py-0.5 rounded uppercase">
                  {activeAnnouncementDetail.priority === 'high' ? 'PENTING' : 'INFO'}
                </span>
                <span className="text-xs text-slate-400 font-semibold">{activeAnnouncementDetail.date || 'Hari ini'}</span>
              </div>
              <h2 className="text-base font-black text-slate-900 leading-snug">
                {activeAnnouncementDetail.title}
              </h2>
              <div className="text-xs text-slate-700 font-normal leading-relaxed whitespace-pre-line pt-2 border-t border-slate-100">
                {activeAnnouncementDetail.content || activeAnnouncementDetail.body}
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveAnnouncementDetail(null)}
                className="px-4 py-2 bg-slate-800 text-white rounded-[var(--ui-radius-small)] text-xs font-bold border-none cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <PanduanModal isOpen={showPanduan} onClose={() => setShowPanduan(false)} role={currentUser?.role || "admin"} division={currentUser?.division || ""} />
    </div>
  );
}

// ============================================================
// KOMPONEN: DashboardMessageCarousel
// Carousel/Slider Pengumuman Sekolah Modern (Responsive & Tema Web)
// ============================================================
function DashboardMessageCarousel({ dashboardMessages }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedMsg, setSelectedMsg] = useState(null);

  if (!dashboardMessages || dashboardMessages.length === 0) return null;

  const totalMsgs = dashboardMessages.length;
  const activeMsg = dashboardMessages[currentIndex] || dashboardMessages[0];

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % totalMsgs);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + totalMsgs) % totalMsgs);
  };

  return (
    <div className="flex flex-col gap-2.5 w-full animate-in fade-in duration-300">
      {/* Header bar matching reference */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <Megaphone size={18} className="text-[var(--ui-primary)] shrink-0" strokeWidth={2.5} />
          <h2 className="text-sm sm:text-base font-black text-slate-800 tracking-tight">
            Pengumuman Baru
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {totalMsgs > 1 && (
            <span className="text-[11px] font-bold text-[var(--ui-primary)] bg-[var(--ui-primary)]/10 px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] border border-[var(--ui-primary)]/20">
              {currentIndex + 1}/{totalMsgs}
            </span>
          )}
          {totalMsgs > 1 && (
            <div className="flex items-center gap-1">
              <button
                onClick={handlePrev}
                type="button"
                className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200/60 text-slate-600 flex items-center justify-center hover:bg-slate-200 cursor-pointer transition-all active:scale-95"
                title="Sebelumnya"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                onClick={handleNext}
                type="button"
                className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200/60 text-slate-600 flex items-center justify-center hover:bg-slate-200 cursor-pointer transition-all active:scale-95"
                title="Selanjutnya"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Card matching reference mockup — Ultra Compact & Slim */}
      <article
        onClick={() => setSelectedMsg(activeMsg)}
        className="rounded-[var(--ui-radius-small)] border border-slate-200/80 p-2.5 sm:p-3 relative overflow-hidden transition-all duration-300 bg-white hover:border-[var(--ui-primary)]/40 cursor-pointer group"
      >
        <div className="flex items-center gap-2.5">
          <Zap size={16} className="text-[var(--ui-primary)] shrink-0" strokeWidth={2.5} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {activeMsg.pinned && (
                <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-[var(--ui-radius-small)] bg-rose-100 text-rose-600 border border-rose-200/60 shrink-0 inline-flex items-center gap-1">
                  <Pin size={10} className="rotate-45" /> PINNED
                </span>
              )}
              <h3 className="font-black text-xs sm:text-sm text-slate-800 tracking-tight truncate group-hover:text-[var(--ui-primary)] transition-colors">
                {activeMsg.title}
              </h3>
            </div>
            <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
              {activeMsg.body}
            </div>
          </div>
          <span className="text-[10px] font-bold text-[var(--ui-primary)] shrink-0 hidden sm:inline group-hover:translate-x-0.5 transition-transform">
            Detail →
          </span>
        </div>
      </article>

      {/* Modal Popup Detail Pengumuman */}
      {selectedMsg && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-xs flex flex-col justify-end animate-in fade-in duration-200 sm:p-4 sm:items-center sm:justify-center">
          <div className="bg-white rounded-t-2xl sm:rounded-[var(--ui-radius-card)] border-t sm:border border-slate-200/80 w-full sm:max-w-md overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[85vh] animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            {/* Modal Header */}
            <div className="w-full flex justify-center pt-3 pb-1 sm:hidden"><div className="w-12 h-1.5 rounded-full bg-slate-200"></div></div>
            <div className="px-4 pb-4 pt-1 sm:pt-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center">
                  <Megaphone size={16} strokeWidth={2.5} />
                </div>
                <h3 className="text-sm font-black text-slate-800">Detail Pengumuman</h3>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedMsg(null); }}
                className="w-8 h-8 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors border-none cursor-pointer"
              >
                <CloseIcon size={14} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex flex-col gap-3">
              {selectedMsg.pinned && (
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-[var(--ui-radius-pill)] bg-rose-100 text-rose-600 border border-rose-200/60 inline-flex items-center gap-1">
                    <Pin size={11} className="text-rose-600 shrink-0" />
                    <span>PINNED ANNOUNCEMENT</span>
                  </span>
                </div>
              )}

              <h2 className="text-base font-black text-slate-900 leading-snug">
                {selectedMsg.title}
              </h2>

              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium pb-3 border-b border-slate-100">
                <span className="font-bold text-slate-700">{selectedMsg.createdBy || "Sistem"}</span>
                <span>•</span>
                <span>{new Date(selectedMsg.createdAt || new Date()).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
              </div>

              <div className="text-sm text-slate-700 font-normal leading-relaxed whitespace-pre-line">
                {selectedMsg.body}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                onClick={(e) => { e.stopPropagation(); setSelectedMsg(null); }}
                className="px-5 py-2 rounded-[var(--ui-radius-small)] text-xs font-bold text-white cursor-pointer active:scale-95 transition-transform border-none"
                style={{ backgroundColor: "var(--ui-primary)" }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// KOMPONEN: AttendanceTodaySection
// Statistik kehadiran hari ini — guru & siswa
// Warna mengikuti halaman absensi existing (MyAttendancePage, AbsensiKBM)
// ============================================================
function AttendanceTodaySection({ attendanceRecords = [], dashLogs, teachers = [], staffs: _staffs = [], currentUser, isSuperAdmin, isKepsek, isWaka, isTU, activeDivision, setActiveTab }) {
  const storeStaffs = useDataStore(state => state.staffs);
  const storeStudents = useDataStore(state => state.students);
  const academicCalendarStore = useAppStore(state => state.academicCalendar) || [];
  const calendarCategoriesStore = useAppStore(state => state.calendarCategories) || [];
  const staffs = (_staffs && _staffs.length > 0) ? _staffs : (storeStaffs && storeStaffs.length > 0 ? storeStaffs : []);
  const [todayStr, setTodayStr] = useState(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }));

  useEffect(() => {
    const timer = setInterval(() => {
      const nowStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      setTodayStr(prev => (prev !== nowStr ? nowStr : prev));
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const attendanceCalendarNote = useMemo(
    () => resolveDashboardCalendarNote({
      dateStr: todayStr,
      academicCalendar: academicCalendarStore,
      calendarCategories: calendarCategoriesStore,
      targetClassOrRole: '',
    }),
    [todayStr, academicCalendarStore, calendarCategoriesStore]
  );

  const isWeekendOrHoliday = Boolean(attendanceCalendarNote?.isHoliday);

  // ── Role-guard ──
  const isKaryawan = currentUser?.role === 'karyawan' || currentUser?.role === 'staf';
  const userSubrole = (currentUser?.subrole || '').toLowerCase().trim();
  const userDiv = (currentUser?.division || '').toLowerCase().trim();
  const isKesiswaanStaff = Boolean(currentUser?.isKesiswaan) || (isWaka && activeDivision === 'kesiswaan') ||
    ['kesiswaan', 'waka_kesiswaan', 'sekretaris_kesiswaan', 'anggota_kesiswaan', 'pembina_osis', 'sekretaris_osis'].includes(userSubrole) ||
    userDiv === 'kesiswaan' || userDiv === 'osis';
  const isBKMember = Boolean(currentUser?.isBK || currentUser?.isBPBK) || userSubrole === 'bpbk' || userSubrole === 'bk' || userDiv === 'bk' || userDiv === 'bpbk';
  const isWalasMember = Boolean(currentUser?.isWalas || currentUser?.walasClass || userSubrole === 'walikelas');

  const canSeeTeacherAttendance = isSuperAdmin || isKepsek || isTU ||
    (isWaka && (activeDivision === 'kurikulum' || activeDivision === 'kesiswaan'));
  const canSeeStudentAttendance = isSuperAdmin || isKepsek || isTU ||
    (isWaka && activeDivision === 'kesiswaan') || isKesiswaanStaff || isBKMember || isWalasMember;

  // Helper untuk menentukan batas jam masuk evaluasi Alpa (Sesuai AGENTS.md: Alpa hanya setelah jam masuk resmi berakhir)
  const getCutoffTime = useCallback((role = 'siswa') => {
    const cfg = dashLogs?.attendanceConfig;
    const roleCfg = cfg?.[role] || cfg;
    const timeVal = roleCfg?.masuk_end || roleCfg?.masuk_close || roleCfg?.terlambat_end || "11:00";
    return timeVal.length === 5 ? `${timeVal}:00` : timeVal;
  }, [dashLogs?.attendanceConfig]);

  const isPastOrCutoff = useCallback((role) => {
    const todayJkt = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    if (todayStr && todayStr < todayJkt) return true; // Hari kemarin sudah selesai
    if (isWeekendOrHoliday) return false; // Libur / Akhir pekan bebas alpa
    const currentTimeJkt = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(11, 19);
    const cutoff = getCutoffTime(role);
    return currentTimeJkt >= cutoff;
  }, [todayStr, isWeekendOrHoliday, getCutoffTime]);

  // ── Statistik Guru dari attendanceRecords & dashLogs ──
  const guruStats = useMemo(() => {
    // 1. Buat Set daftar guru valid dari master data & logs
    const validTeachers = new Set();
    const baseTotalGuru = dashLogs?.totalTeachers || (teachers || []).length;
    (teachers || []).forEach(t => {
      if (t.code) validTeachers.add(String(t.code).toLowerCase());
      if (t.username) validTeachers.add(String(t.username).toLowerCase());
      if (t.name) validTeachers.add(String(t.name).toLowerCase());
      if (t.id) validTeachers.add(String(t.id).toLowerCase());
      if (t.nip) validTeachers.add(String(t.nip).toLowerCase());
    });
    (dashLogs?.teacherLogs || []).forEach(t => {
      if (t.employee_id) validTeachers.add(String(t.employee_id).toLowerCase());
      if (t.username) validTeachers.add(String(t.username).toLowerCase());
      if (t.name) validTeachers.add(String(t.name).toLowerCase());
      if (t.true_name) validTeachers.add(String(t.true_name).toLowerCase());
    });

    const recs = (attendanceRecords || []).filter(r => {
      const recDate = r.date ? String(r.date).slice(0, 10) : '';
      return recDate === todayStr || recDate === getSchoolDate();
    });

    const extractJktDate = (val) => {
      if (!val) return '';
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
      try {
        return new Date(val).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      } catch (e) {
        return '';
      }
    };

    const candidateTeacherLogs = [
      ...(dashLogs?.teacherLogs || []),
      ...(dashLogs?.recentLogs || [])
    ];
    const recentTeacherLogs = candidateTeacherLogs.filter(r => {
      const type = String(r.true_person_type || r.role_type || r.device_type || '').toUpperCase();
      const empId = String(r.employee_id || '').toLowerCase();
      if (empId.startsWith('k') || type.includes('KARYAWAN')) return false;
      const isTeacherMatch = validTeachers.has(empId) || type.includes('GURU');
      if (!isTeacherMatch) return false;
      const logDate = r?.timestamp || r?.created_at || r?.date || '';
      if (!logDate) return false;
      return extractJktDate(logDate) === todayStr;
    });

    // 2. Gabungkan log absensi dari Apps & Hikvision untuk menghindari duplikat (ambil scan TERAWAL)
    const mergedLogs = {};
    recs.forEach(r => {
      const key = String(r.teacherCode || r.employee_id || r.true_person_name || r.name || r.id || '').toLowerCase();
      if (key) mergedLogs[key] = { ...r, source: 'app' };
    });
    recentTeacherLogs.forEach(r => {
      const key = String(r.employee_id || r.username || r.true_person_name || r.name || r.id || '').toLowerCase();
      if (key) {
        if (!mergedLogs[key]) {
          mergedLogs[key] = { ...r, source: 'machine' };
        } else {
          // Ambil scan TERAWAL
          const curTime = new Date(mergedLogs[key].timestamp || mergedLogs[key].created_at || mergedLogs[key].date || 0).getTime();
          const newTime = new Date(r.timestamp || r.created_at || r.date || 0).getTime();
          if (newTime > 0 && (curTime === 0 || newTime < curTime)) {
            mergedLogs[key] = { ...r, source: 'machine' };
          }
        }
      }
    });

    const statuses = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, 'Dinas Luar': 0, Alpa: 0 };
    let unknownCount = 0;
    Object.entries(mergedLogs).forEach(([key, r]) => {
      if (!validTeachers.has(key)) unknownCount++;
      let s = String(r.status || 'Hadir').toLowerCase();
      const hasScan = !!(r.timestamp || r.created_at || r.date || r.scan_time);
      if ((s.includes('alpa') || s.includes('absen')) && hasScan) {
        s = 'terlambat';
      }
      if (s === 'late') s = 'terlambat';
      if (s === 'dinas luar' || s === 'dinas_luar') s = 'dinas luar';
      if (s.includes('hadir')) statuses.Hadir++;
      else if (s.includes('terlambat')) statuses.Terlambat++;
      else if (s.includes('izin')) statuses.Izin++;
      else if (s.includes('sakit')) statuses.Sakit++;
      else if (s.includes('dinas')) statuses['Dinas Luar']++;
      else if (s.includes('alpa')) statuses.Alpa++;
      else statuses.Hadir++;
    });
    const totalGuru = baseTotalGuru + unknownCount;
    if (isPastOrCutoff('guru')) {
      const recordedTeachers = Object.keys(mergedLogs).filter(k => validTeachers.has(k)).length;
      statuses.Alpa += Math.max(0, baseTotalGuru - recordedTeachers);
    }
    const totalMasuk = statuses.Hadir + statuses.Terlambat;
    const belumAbsen = Math.max(0, totalGuru - Object.keys(mergedLogs).length);
    return { ...statuses, belumAbsen, totalMasuk, totalGuru };
  }, [attendanceRecords, todayStr, teachers, dashLogs, isWeekendOrHoliday, isPastOrCutoff]);

  // ── Statistik Karyawan ──
  const karyawanStats = useMemo(() => {
    const validStaffs = new Set();
    const currentStaffList = (staffs && staffs.length > 0) ? staffs : (storeStaffs && storeStaffs.length > 0 ? storeStaffs : []);
    const baseTotalKaryawan = dashLogs?.totalStaffs || currentStaffList.length;
    currentStaffList.forEach(t => {
      if (t.code) validStaffs.add(String(t.code).toLowerCase());
      if (t.username) validStaffs.add(String(t.username).toLowerCase());
      if (t.name) validStaffs.add(String(t.name).toLowerCase());
      if (t.id) validStaffs.add(String(t.id).toLowerCase());
      if (t.nip) validStaffs.add(String(t.nip).toLowerCase());
      if (t.staff_code) validStaffs.add(String(t.staff_code).toLowerCase());
    });
    (dashLogs?.staffLogs || []).forEach(r => {
      if (r.employee_id) validStaffs.add(String(r.employee_id).toLowerCase());
      if (r.username) validStaffs.add(String(r.username).toLowerCase());
      if (r.name) validStaffs.add(String(r.name).toLowerCase());
      if (r.true_name) validStaffs.add(String(r.true_name).toLowerCase());
    });

    const validTeachers = new Set();
    (teachers || []).forEach(t => {
      if (t.code) validTeachers.add(String(t.code).toLowerCase());
      if (t.username) validTeachers.add(String(t.username).toLowerCase());
      if (t.name) validTeachers.add(String(t.name).toLowerCase());
      if (t.id) validTeachers.add(String(t.id).toLowerCase());
      if (t.nip) validTeachers.add(String(t.nip).toLowerCase());
    });
    (dashLogs?.teacherLogs || []).forEach(t => {
      if (t.employee_id) validTeachers.add(String(t.employee_id).toLowerCase());
      if (t.username) validTeachers.add(String(t.username).toLowerCase());
      if (t.name) validTeachers.add(String(t.name).toLowerCase());
    });

    const candidateStaffLogs = [
      ...(dashLogs?.staffLogs || []),
      ...(dashLogs?.recentLogs || []),
      ...(dashLogs?.teacherLogs || [])
    ];

    const extractJktDate = (val) => {
      if (!val) return '';
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
      try {
        return new Date(val).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      } catch (e) {
        return '';
      }
    };

    const recentLogs = candidateStaffLogs.filter(r => {
      const type = String(r.true_person_type || r.role_type || r.device_type || '').toUpperCase();
      const empId = String(r.employee_id || r.username || r.id || '').toLowerCase();
      const name = String(r.true_name || r.true_person_name || r.name || '').toLowerCase();

      // Abaikan jika terdaftar sebagai Guru atau Siswa (kecuali kode diawali 'k' khas karyawan)
      if ((validTeachers.has(empId) || (name && validTeachers.has(name)) || type.includes('GURU') || type.includes('SISWA')) && !empId.startsWith('k')) {
        return false;
      }

      const isStaffMatch = validStaffs.has(empId) || (name && validStaffs.has(name)) || empId.startsWith('k') || type.includes('KARYAWAN') || type.includes('STAFF');
      if (!isStaffMatch) return false;

      const logDate = r?.timestamp || r?.created_at || r?.date || '';
      if (!logDate) return false;
      return extractJktDate(logDate) === todayStr;
    });

    const mergedLogs = {};
    recentLogs.forEach(r => {
      const empId = String(r.employee_id || r.username || r.id || '').toLowerCase();
      const key = empId.startsWith('k') ? empId : String(r.employee_id || r.username || r.true_person_name || r.name || r.id || '').toLowerCase();
      if (key) {
        if (!mergedLogs[key]) {
          mergedLogs[key] = { ...r, source: 'machine' };
        } else {
          // Ambil scan TERAWAL
          const curTime = new Date(mergedLogs[key].timestamp || mergedLogs[key].created_at || mergedLogs[key].date || 0).getTime();
          const newTime = new Date(r.timestamp || r.created_at || r.date || 0).getTime();
          if (newTime > 0 && (curTime === 0 || newTime < curTime)) {
            mergedLogs[key] = { ...r, source: 'machine' };
          }
        }
      }
    });

    const statuses = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, 'Dinas Luar': 0, Alpa: 0 };
    Object.values(mergedLogs).forEach((r) => {
      let s = String(r.status || 'Hadir').toLowerCase();
      const hasScan = !!(r.timestamp || r.created_at || r.date || r.scan_time);
      if ((s.includes('alpa') || s.includes('absen')) && hasScan) {
        s = 'terlambat';
      }
      if (s === 'late') s = 'terlambat';
      if (s === 'dinas luar' || s === 'dinas_luar') s = 'dinas luar';
      if (s.includes('hadir')) statuses.Hadir++;
      else if (s.includes('terlambat')) statuses.Terlambat++;
      else if (s.includes('izin')) statuses.Izin++;
      else if (s.includes('sakit')) statuses.Sakit++;
      else if (s.includes('dinas')) statuses['Dinas Luar']++;
      else if (s.includes('alpa')) statuses.Alpa++;
      else statuses.Hadir++;
    });

    const totalKaryawan = baseTotalKaryawan;
    const totalMasuk = statuses.Hadir + statuses.Terlambat;
    if (isPastOrCutoff('karyawan')) {
      const accounted = totalMasuk + statuses.Izin + statuses.Sakit + statuses['Dinas Luar'] + statuses.Alpa;
      statuses.Alpa += Math.max(0, totalKaryawan - accounted);
    }
    const belumAbsen = Math.max(0, totalKaryawan - (totalMasuk + statuses.Izin + statuses.Sakit + statuses['Dinas Luar'] + statuses.Alpa));
    return { ...statuses, belumAbsen, totalMasuk, totalKaryawan };
  }, [todayStr, staffs, storeStaffs, dashLogs, teachers, isWeekendOrHoliday, isPastOrCutoff]);

  // ── Statistik Siswa dari dashLogs.hikvisionStudentToday & dashLogs.recentLogs ──
  const siswaStats = useMemo(() => {
    const todayStrJkt = todayStr || new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    const extractJktDate = (val) => {
      if (!val) return '';
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
      try {
        return new Date(val).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      } catch (e) {
        return '';
      }
    };

    const hikLogs = (dashLogs?.hikvisionStudentToday || []).filter(r => {
      const logDate = r?.timestamp || r?.created_at || r?.date;
      if (!logDate) return false;
      return extractJktDate(logDate) === todayStrJkt;
    });

    const recentLogs = (dashLogs?.recentLogs || []).filter(r => {
      const type = String(r.true_person_type || r.person_type || 'siswa').toLowerCase();
      const empId = String(r.employee_id || r.nis || r.username || '');
      if (empId.toUpperCase().startsWith('K')) return false;
      if (type.includes('guru') || type.includes('karyawan')) return false;

      const logDate = r?.timestamp || r?.created_at || r?.date || '';
      if (!logDate) return false;
      return extractJktDate(logDate) === todayStrJkt;
    });

    const manualAbsenceLogs = (dashLogs?.studentAbsenceLogs || []).filter(r => {
      const logDate = r?.date || r?.tanggal || r?.created_at || '';
      if (!logDate) return false;
      return extractJktDate(logDate) === todayStrJkt;
    });

    // Combine logs
    let allLogs = [...hikLogs];
    if (allLogs.length === 0 && recentLogs.length > 0) {
      allLogs = [...recentLogs];
    }

    allLogs = [...allLogs, ...manualAbsenceLogs];

    // Build student lookup map for robust deduplication to canonical student NIS
    const studentNisMap = new Map();
    const studentNameMap = new Map();
    (storeStudents || []).forEach(s => {
      const cNis = String(s.nis || s.code || s.id || '').trim().toLowerCase();
      const sName = String(s.name || s.nama || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (cNis) {
        studentNisMap.set(cNis, cNis);
        if (cNis.length >= 6) {
          studentNisMap.set(cNis.slice(-8), cNis);
        }
      }
      if (sName) {
        studentNameMap.set(sName, cNis || sName);
      }
    });

    const uniqueSiswa = {};
    allLogs.forEach(r => {
      const idCandidates = [
        String(r.canonical_nis || '').trim().toLowerCase(),
        String(r.siswa_nis || '').trim().toLowerCase(),
        String(r.employee_id || '').trim().toLowerCase(),
        String(r.nis || '').trim().toLowerCase(),
        String(r.username || '').trim().toLowerCase()
      ].filter(Boolean);

      let key = '';
      for (const cand of idCandidates) {
        if (studentNisMap.has(cand)) {
          key = studentNisMap.get(cand);
          break;
        }
      }
      if (!key) {
        const normName = String(r.student_name || r.true_name || r.true_person_name || r.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normName && studentNameMap.has(normName)) {
          key = studentNameMap.get(normName);
        }
      }
      if (!key) {
        key = idCandidates[0] || String(r.name || r.id || '').trim().toLowerCase();
      }

      if (key) {
        if (!uniqueSiswa[key]) {
          uniqueSiswa[key] = r;
        } else {
          // Prioritaskan log manual (yang memiliki field siswa_nis) di atas log mesin
          if (r.siswa_nis && !uniqueSiswa[key].siswa_nis) {
            uniqueSiswa[key] = r;
          } else if (!r.siswa_nis && !uniqueSiswa[key].siswa_nis) {
            // Jika keduanya dari mesin, ambil scan TERAWAL
            const curTime = new Date(uniqueSiswa[key].timestamp || uniqueSiswa[key].created_at || uniqueSiswa[key].date || 0).getTime();
            const newTime = new Date(r.timestamp || r.created_at || r.date || 0).getTime();
            if (newTime > 0 && (curTime === 0 || newTime < curTime)) {
              uniqueSiswa[key] = r;
            }
          }
        }
      }
    });

    const statuses = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
    Object.values(uniqueSiswa).forEach(r => {
      let s = String(r.status || 'Hadir').toLowerCase();
      if (s === 'late') s = 'terlambat';

      if (s.includes('hadir')) statuses.Hadir++;
      else if (s.includes('terlambat')) statuses.Terlambat++;
      else if (s.includes('izin')) statuses.Izin++;
      else if (s.includes('sakit')) statuses.Sakit++;
      else if (s.includes('alpa')) statuses.Alpa++;
      else statuses.Hadir++;
    });
    const totalSiswaInSchool = (storeStudents || []).length || dashLogs?.totalStudents || 0;

    // Auto-calculate Alpa jika sudah lewat batas jam masuk resmi
    if (isPastOrCutoff('siswa') && totalSiswaInSchool > 0) {
      const unrecorded = Math.max(0, totalSiswaInSchool - (statuses.Hadir + statuses.Terlambat + statuses.Izin + statuses.Sakit + statuses.Alpa));
      statuses.Alpa += unrecorded;
    }

    return { ...statuses, total: Object.keys(uniqueSiswa).length, totalSiswaInSchool };
  }, [dashLogs, storeStudents, isWeekendOrHoliday, todayStr, isPastOrCutoff]);

  const guruPercent = guruStats.totalGuru > 0
    ? Math.min(100, Math.round(((guruStats.Hadir + guruStats.Terlambat) / guruStats.totalGuru) * 100))
    : 0;

  const siswaPercent = (siswaStats.totalSiswaInSchool > 0)
    ? Math.min(100, Math.round(((siswaStats.Hadir + siswaStats.Terlambat) / siswaStats.totalSiswaInSchool) * 100))
    : (siswaStats.total > 0 ? Math.min(100, Math.round((siswaStats.Hadir / siswaStats.total) * 100)) : 0);

  if (!canSeeTeacherAttendance && !canSeeStudentAttendance) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <CheckCircle2 size={15} className="text-primary shrink-0" strokeWidth={2.4} />
          <h2 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight truncate">Kehadiran Hari Ini</h2>
        </div>
        {attendanceCalendarNote && (
          <span
            className={`shrink-0 px-2 py-0.5 rounded-[var(--ui-radius-small)] text-[10px] font-bold border truncate max-w-[60%] ${
              attendanceCalendarNote.isHoliday
                ? 'bg-sky-50 text-sky-700 border-sky-200/80'
                : 'bg-amber-50 text-amber-700 border-amber-200/80'
            }`}
            title={attendanceCalendarNote.note}
          >
            {attendanceCalendarNote.title}
          </span>
        )}
      </div>
      <div className={`grid gap-2 sm:gap-2.5 ${canSeeTeacherAttendance && canSeeStudentAttendance ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1'}`}>

        {/* ── Panel Guru ── */}
        {canSeeTeacherAttendance && (
          <button
            type="button"
            onClick={() => setActiveTab(isSuperAdmin || isTU || isKepsek || (isWaka && activeDivision === 'kurikulum') ? 'hikvision_report_guru' : 'absensiguru')}
            className="bg-white rounded-xl border border-slate-200/80 p-2.5 sm:p-3 flex flex-col gap-1.5 sm:gap-2 hover:border-slate-300 hover:bg-slate-50/40 transition-all duration-200 text-left cursor-pointer w-full group"
          >
            <div className="flex flex-col 2xl:flex-row items-start 2xl:items-center justify-between gap-1 sm:gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 w-full">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
                  <img src="/icons/045-account.svg" alt="Guru" className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-85" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-[13px] font-bold text-slate-800 flex items-center gap-1 truncate">
                    Kehadiran Guru
                    
                  </h3>
                  <p className="text-[9px] sm:text-[10px] text-slate-400 font-medium truncate">
                    {guruStats.totalMasuk}/{guruStats.totalGuru} guru terdata
                  </p>
                </div>
              </div>
              <span className="text-[9.5px] sm:text-[10.5px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100/80 whitespace-nowrap shrink-0">
                {guruPercent}% Hadir
              </span>
            </div>

            {/* Segmented Progress Bar */}
            <div className="w-full h-1 sm:h-1.5 bg-slate-100 rounded-full overflow-hidden flex gap-0.5">
              <div style={{ width: `${(guruStats.Hadir / Math.max(guruStats.totalGuru, 1)) * 100}%` }} className="bg-emerald-500 h-full" title="Hadir" />
              <div style={{ width: `${(guruStats.Terlambat / Math.max(guruStats.totalGuru, 1)) * 100}%` }} className="bg-amber-500 h-full" title="Terlambat" />
              <div style={{ width: `${(guruStats.Izin / Math.max(guruStats.totalGuru, 1)) * 100}%` }} className="bg-indigo-500 h-full" title="Izin" />
              <div style={{ width: `${(guruStats.Sakit / Math.max(guruStats.totalGuru, 1)) * 100}%` }} className="bg-sky-400 h-full" title="Sakit" />
              <div style={{ width: `${(guruStats['Dinas Luar'] / Math.max(guruStats.totalGuru, 1)) * 100}%` }} className="bg-purple-500 h-full" title="Dinas Luar" />
              <div style={{ width: `${(guruStats.Alpa / Math.max(guruStats.totalGuru, 1)) * 100}%` }} className="bg-rose-500 h-full" title="Alpa" />
            </div>

            {/* Micro Metric List (Clean Text) */}
            <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 text-[9px] sm:text-[9.5px] font-medium text-slate-500 pt-1 border-t border-slate-100">
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Tepat: <b className="text-slate-800 font-bold">{guruStats.Hadir}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Telat: <b className="text-slate-800 font-bold">{guruStats.Terlambat}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" /> Izin: <b className="text-slate-800 font-bold">{guruStats.Izin}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" /> Sakit: <b className="text-slate-800 font-bold">{guruStats.Sakit}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500" /> Dinas: <b className="text-slate-800 font-bold">{guruStats['Dinas Luar']}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Alpa: <b className="text-slate-800 font-bold">{guruStats.Alpa}</b>
              </span>
            </div>
          </button>
        )}

        {/* ── Panel Karyawan ── */}
        {canSeeTeacherAttendance && (
          <button
            type="button"
            onClick={() => setActiveTab(isSuperAdmin || isTU || isKepsek ? 'hikvision_report_karyawan' : 'absensiguru')}
            className="bg-white rounded-xl border border-slate-200/80 p-2.5 sm:p-3 flex flex-col gap-1.5 sm:gap-2 hover:border-slate-300 transition-all duration-200 text-left cursor-pointer w-full group"
          >
            <div className="flex flex-col 2xl:flex-row items-start 2xl:items-center justify-between gap-1 sm:gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 w-full">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                  <img src="/icons/045-account.svg" alt="Karyawan" className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-85" style={{ filter: 'hue-rotate(90deg)' }} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-[13px] font-bold text-slate-800 flex items-center gap-1 truncate">
                    Kehadiran Karyawan
                    
                  </h3>
                  <p className="text-[9px] sm:text-[10px] text-slate-400 font-medium truncate">
                    {karyawanStats.totalMasuk}/{karyawanStats.totalKaryawan} karyawan terdata
                  </p>
                </div>
              </div>
              <span className="text-[9.5px] sm:text-[10.5px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-100/80 whitespace-nowrap shrink-0">
                {karyawanStats.totalKaryawan > 0 ? Math.round(((karyawanStats.Hadir + karyawanStats.Terlambat) / karyawanStats.totalKaryawan) * 100) : 0}% Hadir
              </span>
            </div>

            {/* Segmented Progress Bar */}
            <div className="w-full h-1 sm:h-1.5 bg-slate-100 rounded-full overflow-hidden flex gap-0.5">
              <div style={{ width: `${(karyawanStats.Hadir / Math.max(karyawanStats.totalKaryawan, 1)) * 100}%` }} className="bg-emerald-500 h-full" title="Hadir" />
              <div style={{ width: `${(karyawanStats.Terlambat / Math.max(karyawanStats.totalKaryawan, 1)) * 100}%` }} className="bg-amber-500 h-full" title="Terlambat" />
              <div style={{ width: `${(karyawanStats.Izin / Math.max(karyawanStats.totalKaryawan, 1)) * 100}%` }} className="bg-indigo-500 h-full" title="Izin" />
              <div style={{ width: `${(karyawanStats.Sakit / Math.max(karyawanStats.totalKaryawan, 1)) * 100}%` }} className="bg-sky-400 h-full" title="Sakit" />
              <div style={{ width: `${(karyawanStats['Dinas Luar'] / Math.max(karyawanStats.totalKaryawan, 1)) * 100}%` }} className="bg-purple-500 h-full" title="Dinas Luar" />
              <div style={{ width: `${(karyawanStats.Alpa / Math.max(karyawanStats.totalKaryawan, 1)) * 100}%` }} className="bg-rose-500 h-full" title="Alpa" />
            </div>

            {/* Micro Metric List (Clean Text) */}
            <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 text-[9px] sm:text-[9.5px] font-medium text-slate-500 pt-1 border-t border-slate-100">
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Tepat: <b className="text-slate-800 font-bold">{karyawanStats.Hadir}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Telat: <b className="text-slate-800 font-bold">{karyawanStats.Terlambat}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" /> Izin: <b className="text-slate-800 font-bold">{karyawanStats.Izin}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" /> Sakit: <b className="text-slate-800 font-bold">{karyawanStats.Sakit}</b>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Alpa: <b className="text-slate-800 font-bold">{karyawanStats.Alpa}</b>
              </span>
            </div>
          </button>
        )}

        {/* ── Panel Siswa ── */}
        {canSeeStudentAttendance && (() => {
          const totalSiswaDenominator = Math.max(siswaStats.totalSiswaInSchool || siswaStats.total || 1, 1);
          return (
            <button
              type="button"
              onClick={() => {
                if (isWalasMember) {
                  setActiveTab('walas_report');
                } else if (isSuperAdmin || isKepsek || isKesiswaanStaff || isBKMember || (isWaka && activeDivision === 'kesiswaan')) {
                  setActiveTab('hikvision_report_siswa');
                } else if (isTU) {
                  setActiveTab('hikvision_report_siswa');
                } else {
                  // Jangan mengalihkan ke tab terlarang jika user tidak memiliki izin
                  return;
                }
              }}
              className="bg-white rounded-xl border border-slate-200/80 p-2.5 sm:p-3 flex flex-col gap-1.5 sm:gap-2 hover:border-slate-300 transition-all duration-200 text-left cursor-pointer w-full group"
            >
              <div className="flex flex-col 2xl:flex-row items-start 2xl:items-center justify-between gap-1.5 sm:gap-2">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 w-full">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                    <img src="/icons/066-education.svg" alt="Siswa" className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-85" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-[13px] font-bold text-slate-800 flex items-center gap-1 truncate">
                      Kehadiran Siswa
                      
                    </h3>
                    <p className="text-[9px] sm:text-[10px] text-slate-400 font-medium truncate">
                      {siswaStats.totalSiswaInSchool > 0
                        ? `${siswaStats.total}/${siswaStats.totalSiswaInSchool} siswa terdata`
                        : (dashLogs?.hikvisionStudentToday ? `${siswaStats.total} record mesin` : 'Absensi Hikvision')
                      }
                    </p>
                  </div>
                </div>
                <span className="text-[9.5px] sm:text-[10.5px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100/80 whitespace-nowrap shrink-0">
                  {siswaPercent}% Hadir
                </span>
              </div>

              {/* Segmented Progress Bar */}
              <div className="w-full h-1 sm:h-1.5 bg-slate-100 rounded-full overflow-hidden flex gap-0.5">
                <div style={{ width: `${(siswaStats.Hadir / totalSiswaDenominator) * 100}%` }} className="bg-emerald-500 h-full" title="Hadir" />
                <div style={{ width: `${(siswaStats.Terlambat / totalSiswaDenominator) * 100}%` }} className="bg-amber-500 h-full" title="Terlambat" />
                <div style={{ width: `${(siswaStats.Izin / totalSiswaDenominator) * 100}%` }} className="bg-indigo-500 h-full" title="Izin" />
                <div style={{ width: `${(siswaStats.Sakit / totalSiswaDenominator) * 100}%` }} className="bg-sky-400 h-full" title="Sakit" />
                <div style={{ width: `${(siswaStats.Alpa / totalSiswaDenominator) * 100}%` }} className="bg-rose-500 h-full" title="Alpa" />
              </div>

              {/* Micro Metric List (Clean Text) */}
              <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 text-[9px] sm:text-[9.5px] font-medium text-slate-500 pt-1 border-t border-slate-100">
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Tepat: <b className="text-slate-800 font-bold">{siswaStats.Hadir}</b>
                </span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Telat: <b className="text-slate-800 font-bold">{siswaStats.Terlambat}</b>
                </span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" /> Izin: <b className="text-slate-800 font-bold">{siswaStats.Izin}</b>
                </span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400" /> Sakit: <b className="text-slate-800 font-bold">{siswaStats.Sakit}</b>
                </span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Alpa: <b className="text-slate-800 font-bold">{siswaStats.Alpa}</b>
                </span>
              </div>
            </button>
          );
        })()}
      </div>
    </div>
  );
}

const PanduanModal = ({ isOpen, onClose, role, division }) => {
  if (!isOpen) return null;

  const roleGuides = {
    admin: [
      { title: "Data Master", desc: "Kelola data Guru, Siswa, Kelas, Mata Pelajaran, Ruangan, dan Jurusan sebagai pondasi utama sistem." },
      { title: "Manajemen Kalender & Silabus", desc: "Atur Kalender Akademik, Data Silabus, dan Struktur Organisasi sekolah melalui menu Akademik." },
      { title: "Manajemen Jadwal", desc: "Tentukan beban mengajar, batasan ketersediaan waktu guru, dan gunakan fitur'Generate Jadwal' otomatis." },
      { title: "Manajemen PKL", desc: "Pantau penuh data perusahaan, penempatan siswa, jurnal harian, serta kelola administrasi surat PKL." },
      { title: "Manajemen Keamanan & Sistem", desc: "Atur device Hikvision, edit profil admin, radius absensi, dan kontrol seluruh modul sistem." },
    ],
    guru: [
      { title: "Dashboard Personal", desc: "Pantau jadwal mengajar hari ini, jumlah jam pelajaran, serta pengumuman terbaru dari sekolah secara langsung." },
      { title: "Absensi & Kehadiran", desc: "Gunakan menu'Absen Kelas' untuk mencatat kehadiran siswa (Hadir, Izin, Sakit, Alpa) pada jam pelajaran Anda." },
      { title: "Manajemen Pembelajaran", desc: "Akses'Kelola Silabus' untuk mengunggah dan mendistribusikan Modul Ajar/Materi kepada siswa." },
      { title: "Wali Kelas (Khusus)", desc: "Jika Anda Wali Kelas, akses menu'Laporan Wali Kelas' untuk memantau rekap kehadiran seluruh siswa di kelas Anda." },
    ],
    waka_kurikulum: [
      { title: "Monitoring Akademik", desc: "Pantau status Kalender Akademik, progres pengisian Silabus, dan struktur kelas secara keseluruhan." },
      { title: "Otomatisasi Jadwal", desc: "Akses menu Generate Jadwal, tentukan waktu istirahat, beban mengajar, dan atur waktu luang guru." },
      { title: "Manajemen Data Sekolah", desc: "Akses lengkap ke Data Guru, Siswa, Kelas, dan Mapel untuk memastikan kesiapan KBM." },
    ],
    waka_kesiswaan: [
      { title: "Monitoring Kehadiran", desc: "Pantau persentase kehadiran seluruh siswa secara real-time melalui menu Rekap Absensi Siswa." },
      { title: "Sistem Kedisiplinan", desc: "Gunakan fitur Poin Kedisiplinan (Pelanggaran/Prestasi) dan atur Jadwal Guru Piket harian." },
      { title: "Media Informasi", desc: "Buat Pengumuman (Pesan Dashboard) yang akan muncul langsung di beranda seluruh pengguna aplikasi." },
    ],
    waka_sarpras: [
      { title: "Manajemen Ruangan", desc: "Kelola daftar ruangan, kapasitas, dan peruntukan ruangan (Teori/Praktik) di lingkungan sekolah." },
      { title: "Visualisasi Denah", desc: "Gunakan fitur Denah Kelas untuk memetakan penempatan zona kelas secara visual." },
    ],
    waka_humas: [
      { title: "Komunikasi Publik", desc: "Buat Pengumuman/Pesan Dashboard untuk menyebarkan informasi resmi dari sekolah." },
      { title: "Pengaturan Tampilan", desc: "Kelola visualisasi sistem dan kalender akademik yang dapat diakses oleh civitas akademika." },
    ],
    waka_hubin: [
      { title: "Data Industri (DUDI)", desc: "Kelola daftar Perusahaan/Mitra Industri tempat pelaksanaan Praktik Kerja Lapangan." },
      { title: "Manajemen Siswa PKL", desc: "Lakukan plotting penempatan Siswa PKL ke berbagai perusahaan menggunakan sistem zonasi/jarak." },
      { title: "Administrasi PKL", desc: "Proses permohonan Surat Pengantar dan Mutasi PKL yang diajukan oleh siswa secara digital." },
      { title: "Monitoring Jurnal", desc: "Pantau laporan jurnal harian yang diisi oleh siswa PKL beserta absensi radius GPS." },
    ],
    kepsek: [
      { title: "Executive Dashboard", desc: "Pantau ringkasan statistik sekolah (Jumlah Siswa, Guru, Kehadiran, dan status Jadwal) secara terpusat." },
      { title: "Monitoring Absensi & PKL", desc: "Akses laporan kehadiran seluruh jenjang kelas, serta laporan akhir pelaksanaan PKL." },
      { title: "Siaran Pengumuman", desc: "Terbitkan pesan instruksi atau pengumuman penting yang akan tampil di seluruh dashboard civitas akademika." },
    ],
    siswa: [
      { title: "Sistem Absensi (GPS)", desc: "Buka menu Presensi untuk mencatat kehadiran harian PKL (Wajib berada di dalam radius lokasi perusahaan)." },
      { title: "Pengisian Jurnal", desc: "Akses menu Jurnal Harian untuk melaporkan kegiatan PKL setiap harinya dengan foto kegiatan." },
      { title: "Administrasi Digital", desc: "Ajukan permohonan Surat Pengantar atau perpindahan lokasi PKL langsung melalui menu Administrasi." },
    ]
  };

  const getGuide = () => {
    if (role === 'admin' || role === 'superadmin') return roleGuides.admin;
    if (role === 'kepsek') return roleGuides.kepsek;
    if (role === 'waka') {
      if (division === 'kurikulum') return roleGuides.waka_kurikulum;
      if (division === 'kesiswaan') return roleGuides.waka_kesiswaan;
      if (division === 'sarpras') return roleGuides.waka_sarpras;
      if (division === 'humas') return roleGuides.waka_humas;
      if (division === 'hubin') return roleGuides.waka_hubin;
      return roleGuides.waka_kurikulum; // default
    }
    if (role === 'siswa') return roleGuides.siswa;
    return roleGuides.guru; // default to guru
  };

  const currentRoleName = role === 'waka' ? `WAKA ${String(division || 'KURIKULUM').toUpperCase()}` : String(role).toUpperCase();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md animate-in fade-in duration-300">
      <div className="ui-card bg-white rounded-[var(--ui-radius-card)] w-full max-w-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-300 border border-slate-200/80">

        {/* Header */}
        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[var(--ui-radius-small)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)] flex items-center justify-center">
              <HelpCircle size={22} className="opacity-90" />
            </div>
            <div>
              <h2 className="font-black text-slate-800 text-lg tracking-tight">Buku Panduan Sistem</h2>
              <p className="text-[11px] font-bold text-slate-400 mt-0.5">Petunjuk lengkap penggunaan aplikasi sesuai peran Anda</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-[var(--ui-radius-small)] transition-all cursor-pointer">
            <CloseIcon size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[65vh] flex flex-col gap-4 bg-slate-50/50">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Hak Akses:</span>
            <span className="text-[10px] font-black px-3 py-1 bg-[var(--ui-primary)] text-white rounded-[var(--ui-radius-small)] tracking-wider">
              {currentRoleName}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {getGuide().map((item, idx) => (
              <div key={idx} className="flex gap-4 bg-white p-5 rounded-[var(--ui-radius-card)] border border-slate-200/80 hover:border-[var(--ui-primary)]/40 transition-colors group">
                <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 font-black text-sm group-hover:bg-[var(--ui-primary)] group-hover:text-white transition-colors">
                  {idx + 1}
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-800 mb-1.5 group-hover:text-[var(--ui-primary)] transition-colors">{item.title}</h3>
                  <p className="text-[11px] font-medium text-slate-500 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-slate-100 bg-white flex justify-between items-center">
          <p className="text-[10px] font-bold text-slate-400">
            Butuh bantuan lebih lanjut? Hubungi Tim IT / Administrator
          </p>
          <button onClick={onClose} className="px-6 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-[var(--ui-radius-small)] font-bold text-xs transition-all cursor-pointer flex items-center border-none gap-2">
            Saya Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};
