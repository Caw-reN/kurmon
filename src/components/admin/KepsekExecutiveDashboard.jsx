import { getSchoolDate } from '../../utils/schoolDate.js';
import React, { lazy, Suspense, useState, useMemo, useEffect } from 'react';
import {
  Users, CheckCircle2, BookOpen, FileText, Building2, ChevronRight, ChevronLeft, Search,
  AlertTriangle, Clock, GraduationCap, XCircle, X,
  ArrowLeft, PieChart as PieChartIcon
} from '../ui/publicIconComponents.js';
import { useAppStore } from '../../store/useAppStore.js';
import { useDataStore } from '../../store/useDataStore.js';
import { SharedDashboardLogs } from '../monitoring/ui/index.js';
import JurusanKelasAttendanceSummary from './JurusanKelasAttendanceSummary.jsx';
import KepsekAttendanceSummary from './KepsekAttendanceSummary.jsx';
import { useBrowserSession } from '../../hooks/useBrowserSession.js';
import { buildTeachingDocumentMonitoring, PERANGKAT_AJAR_LIST, WAJIB_COUNT } from '../../utils/teachingDocumentMonitoring.js';
import { getHolidayInfoForDate } from '../../utils/adminHelpers.js';
import { buildPrincipalStudentAttendance } from '../../utils/principalStudentAttendance.js';
import { buildKbmTeacherSchedule, fetchKbmJournals, getKbmSlots, requestKbm, selectKbmScheduleVersion } from '../../utils/principalKbmJournals.js';
import { KepsekFollowUp, KepsekQuickJournal } from './KepsekAcademicActions.jsx';
import KepsekJournalPeriod from './KepsekJournalPeriod.jsx';
import DashboardPrayerSchedule from '../common/DashboardPrayerSchedule.jsx';

const LiveUserActivityLog = lazy(() => import('./LiveUserActivityLog.jsx'));
const UserLoginSessionTracker = lazy(() => import('./UserLoginSessionTracker.jsx'));
const AttendanceTrendChartCard = lazy(() => import('./AttendanceTrendChartCard.jsx'));
import DeferredViewportMount from '../common/DeferredViewportMount.jsx';

const MiniDonutRing = ({ data = [] }) => {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const slices = (Array.isArray(data) ? data : []).filter(item => Number(item?.value) > 0);
  const total = slices.reduce((sum, item) => sum + Number(item.value), 0);
  if (total <= 0) {
    return (
      <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="10" />
      </svg>
    );
  }
  const gap = slices.length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
      {slices.map((entry, idx) => {
        const segment = (Number(entry.value) / total) * circumference;
        const dash = Math.max(1, segment - gap);
        const currentOffset = offset;
        offset += segment;
        return (
          <circle
            key={`donut-${idx}`}
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke={entry.color || '#10b981'}
            strokeWidth="10"
            strokeDasharray={`${dash} ${circumference - dash}`}
            strokeDashoffset={-currentOffset}
            strokeLinecap="butt"
          />
        );
      })}
    </svg>
  );
};

// ─── Mini Helpers ────────────────────────────────────────────────────────────
const pct = (v, t) => (t > 0 ? Math.min(100, Math.round((v / t) * 100)) : 0);

const ProgressBar = ({ value, max, colorClass = 'bg-emerald-500', height = 4 }) => (
  <div className="w-full bg-slate-100 rounded-full overflow-hidden" style={{ height }}>
    <div
      className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
      style={{ width: `${pct(value, max)}%` }}
    />
  </div>
);

const KPI_TONES = {
  'bg-indigo-500': 'bg-indigo-50/70',
  'bg-teal-500': 'bg-teal-50/70',
  'bg-emerald-500': 'bg-emerald-50/70',
  'bg-sky-500': 'bg-sky-50/70',
  'bg-rose-500': 'bg-rose-50/70',
  'bg-amber-500': 'bg-amber-50/70',
  'bg-purple-500': 'bg-purple-50/70',
};

const KPICard = ({ label, value, sub, badge, badgeColor, barColor, barPct, detail, surfaceColor = KPI_TONES[barColor] || 'bg-slate-50/70', active, onClick }) => (
  <div
    onClick={onClick}
    className={`${surfaceColor} rounded-[var(--ui-radius-card)] p-3 border cursor-pointer group transition-all duration-200 flex flex-col justify-between shadow-2xs hover:shadow-xs hover:-translate-y-0.5
      ${active
        ? 'border-[var(--ui-primary)] bg-[var(--ui-primary)]/5 shadow-xs'
        : 'border-slate-200/80 hover:border-slate-300'}`}
  >
    <div>
      <div className="flex items-center justify-end gap-1.5 mb-2">
        <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shadow-2xs ${badgeColor}`}>
          {badge}
        </span>
      </div>
      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5 truncate">{label}</p>
      <div className="flex items-baseline gap-1.5 mb-2">
        <span className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight leading-none">{value}</span>
        {sub && <span className="text-[10.5px] text-slate-400 font-semibold truncate leading-none">{sub}</span>}
      </div>
    </div>
    <div>
      <div className="w-full bg-slate-100 rounded-full overflow-hidden h-1.5 shadow-inner">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${pct(barPct, 100)}%` }}
        />
      </div>
      {detail && <p className="text-[9.5px] text-slate-400 font-medium mt-1.5 truncate leading-tight">{detail}</p>}
    </div>
  </div>
);

const SectionCard = ({ title, subtitle, icon, action, onAction, children, accent = false, className = '' }) => (
  <div className={`bg-[var(--ui-card-bg,white)] rounded-2xl ${accent ? 'border border-[var(--ui-primary)]/20' : 'border border-slate-200/80'} shadow-xs p-4 sm:p-5 flex flex-col h-full ${className}`}>
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 shrink-0 mb-4`}>
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <div className="w-8 h-8 rounded-xl bg-[var(--ui-card-bg,white)] border border-slate-200/80 shadow-2xs flex items-center justify-center shrink-0">
            <img src={icon} alt={title} className="w-4 h-4 object-contain" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-black text-slate-800 tracking-tight truncate">{title}</h3>
          </div>
          {subtitle && <p className="text-[10px] text-slate-400 font-medium mt-0.5 truncate">{subtitle}</p>}
        </div>
      </div>
      {action && (
        <div className="flex justify-start sm:justify-end shrink-0">
          <button onClick={onAction} className="text-[10.5px] font-bold text-[var(--ui-primary)] hover:text-emerald-700 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap">
            {action} <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      )}
    </div>
    <div className="flex-1 min-h-0 flex flex-col">
      {children}
    </div>
  </div>
);

// Pagination hook
const usePaginated = (data, pageSize = 20) => {
  const [page, setPage] = React.useState(0);
  const total = data.length;
  const totalPages = Math.ceil(total / pageSize);
  const sliced = data.slice(page * pageSize, (page + 1) * pageSize);
  const reset = () => setPage(0);
  return { sliced, page, setPage, totalPages, total, reset };
};

const Pagination = ({ page, totalPages, total, pageSize, setPage }) => {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-2">
      <span className="text-[10px] font-semibold text-slate-400">Menampilkan {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} dari {total}</span>
      <div className="flex items-center gap-1">
        <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-2xs">
          <ChevronLeft size={12} />
          <span>Prev</span>
        </button>
        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[var(--ui-primary)] text-white shadow-2xs">{page + 1}/{totalPages}</span>
        <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-2xs">
          <span>Next</span>
          <ChevronRight size={12} />
        </button>
      </div>
    </div>
  );
};

const EmptyState = ({ icon, message }) => (
  <div className="flex flex-col items-center justify-center py-8 gap-2 text-slate-400">
    <img src={icon} alt="" className="w-10 h-10 opacity-30" />
    <p className="text-xs font-medium">{message}</p>
  </div>
);

// ─── MAIN DASHBOARD ──────────────────────────────────────────────────────────
export default function KepsekExecutiveDashboard({
  currentUser,
  classes = [],
  teachers = [],
  staffs = [],
  students = [],
  subjects = [],
  rooms = [],
  schedule = [],
  teachingLoads = [],
  dashLogs = null,
  setDashLogs,
  attendanceRecords = [],
  dashboardMessages = [],
  academicCalendar = [],
  calendarCategories = [],
  activityLogs = [],
  subjectComposition = [],
  setActiveTab: setParentTab,
}) {
  const gotoTab = (id) => { if (setParentTab) setParentTab(id); };

  // ── Time ─────────────────────────────────────────────────────────────────
  const todayStr = getSchoolDate();
  const now = new Date();
  const todayLong = now.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Jakarta' });
  const [currentHour, currentMinute] = now.toLocaleTimeString('en-GB', {
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
  }).split(':').map(Number);
  const greeting = currentHour < 11 ? 'Selamat Pagi' : currentHour < 15 ? 'Selamat Siang' : currentHour < 18 ? 'Selamat Sore' : 'Selamat Malam';

  // Helper untuk menentukan batas jam masuk evaluasi Alpa (Sesuai AGENTS.md: Alpa hanya setelah jam masuk resmi berakhir)
  const getCutoffTime = (role = 'siswa') => {
    const cfg = dashLogs?.attendanceConfig;
    const roleCfg = cfg?.[role] || cfg;
    const timeVal = roleCfg?.masuk_end || roleCfg?.masuk_close || roleCfg?.terlambat_end || "11:00";
    return timeVal.length === 5 ? `${timeVal}:00` : timeVal;
  };

  const isPastOrCutoff = (role) => {
    const day = new Date(`${todayStr}T00:00:00Z`).getUTCDay();
    if (day === 0 || day === 6) return false;
    const currentTimeJkt = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(11, 19);
    const cutoff = getCutoffTime(role);
    return currentTimeJkt >= cutoff;
  };

  const guruHoliday = Boolean(getHolidayInfoForDate(academicCalendar, calendarCategories, todayStr, 'GURU'));
  const staffHoliday = Boolean(getHolidayInfoForDate(academicCalendar, calendarCategories, todayStr, 'KARYAWAN'));
  const guruCutoffPassed = isPastOrCutoff('guru');
  const staffCutoffPassed = isPastOrCutoff('karyawan');

  const guruStats = useMemo(() => {
    const baseTotalGuru = (teachers || []).length;
    const validTeachers = new Set();
    (teachers || []).forEach(t => {
      ['code', 'username', 'name', 'id'].forEach(k => { if (t?.[k]) validTeachers.add(String(t[k]).toLowerCase()); });
    });
    const recs = (attendanceRecords || []).filter(r => {
      const d = r?.date ? String(r.date).slice(0, 10) : '';
      return d === todayStr || d === getSchoolDate();
    });
    const recentLogs = ([...(dashLogs?.teacherLogs || []), ...(dashLogs?.recentLogs || [])]).filter(r => {
      const t = String(r?.true_person_type || r?.role_type || r?.device_type || '').toUpperCase();
      if (!t.includes('GURU')) return false; // HANYA GURU
      const logDate = r?.timestamp || r?.created_at || r?.date || '';
      if (!logDate) return false;
      const logDateStr = (typeof logDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(logDate))
        ? logDate.slice(0, 10)
        : new Date(logDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      return logDateStr === todayStr;
    });
    const merged = {};
    recs.forEach(r => { const k = String(r?.teacherCode || r?.employee_id || r?.true_person_name || r?.name || r?.id || '').toLowerCase(); if (k) merged[k] = { ...r }; });
    recentLogs.forEach(r => { 
      const k = String(r?.employee_id || r?.username || r?.true_person_name || r?.name || r?.id || '').toLowerCase(); 
      if (k) {
        if (!merged[k]) {
          merged[k] = { ...r };
        } else {
          // Ambil scan TERAWAL
          const curTime = new Date(merged[k].timestamp || merged[k].created_at || merged[k].date || 0).getTime();
          const newTime = new Date(r.timestamp || r.created_at || r.date || 0).getTime();
          if (newTime > 0 && (curTime === 0 || newTime < curTime)) {
            merged[k] = { ...r };
          }
        }
      }
    });
    const s = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
    Object.values(merged).forEach(r => {
      let st = String(r?.status || 'Hadir').toLowerCase();
      if (st === 'late') st = 'terlambat';
      if (st.includes('hadir')) s.Hadir++;
      else if (st.includes('terlambat')) s.Terlambat++;
      else if (st.includes('izin')) s.Izin++;
      else if (st.includes('sakit')) s.Sakit++;
      else if (st.includes('alpa')) s.Alpa++;
      else s.Hadir++;
    });
    const currentTimeJkt = new Date(Date.now() + 7 * 3600000).toISOString().slice(11, 19);
    let unknownCount = 0;
    Object.keys(merged).forEach(k => { if (!validTeachers.has(k)) unknownCount++; });
    const dynamicTotal = baseTotalGuru + unknownCount;

    const unrecorded = Math.max(0, dynamicTotal - Object.keys(merged).length);
    if (guruCutoffPassed && !guruHoliday) s.Alpa += unrecorded;
    const libur = guruHoliday ? unrecorded + s.Alpa : 0;
    if (guruHoliday) s.Alpa = 0;
    return { ...s, totalMasuk: s.Hadir + s.Terlambat, belumAbsen: guruHoliday || guruCutoffPassed ? 0 : unrecorded, Libur: libur, total: dynamicTotal };
  }, [attendanceRecords, todayStr, teachers, dashLogs, guruHoliday, guruCutoffPassed]);

  // ── Karyawan Attendance ───────────────────────────────────────────────────
  const karyawanStats = useMemo(() => {
    const baseTotalKaryawan = dashLogs?.totalStaffs || (staffs || []).length;
    const validKaryawanIds = new Set();
    const validKaryawanNames = new Set();
    
    (staffs || []).forEach(t => {
      ['code', 'username', 'employee_id', 'id', 'nip', 'staff_code'].forEach(k => { 
        if (t?.[k]) validKaryawanIds.add(String(t[k]).trim().toLowerCase()); 
      });
      const name = String(t?.name || t?.nama || '').trim().toLowerCase();
      if (name) validKaryawanNames.add(name);
    });

    (dashLogs?.staffLogs || []).forEach(r => {
      ['employee_id', 'username', 'id', 'canonical_nis'].forEach(k => {
        if (r?.[k]) validKaryawanIds.add(String(r[k]).trim().toLowerCase());
      });
      const name = String(r?.name || r?.true_name || r?.student_name || '').trim().toLowerCase();
      if (name) validKaryawanNames.add(name);
    });

    const validTeacherIds = new Set();
    const validTeacherNames = new Set();
    (teachers || []).forEach(t => {
      ['code', 'username', 'name', 'id', 'nip'].forEach(k => { 
        if (t?.[k]) validTeacherIds.add(String(t[k]).trim().toLowerCase()); 
      });
      const name = String(t?.name || t?.nama || '').trim().toLowerCase();
      if (name) validTeacherNames.add(name);
    });
    (dashLogs?.teacherLogs || []).forEach(t => {
      ['employee_id', 'username', 'id'].forEach(k => {
        if (t?.[k]) validTeacherIds.add(String(t[k]).trim().toLowerCase());
      });
      const name = String(t?.name || t?.true_name || '').trim().toLowerCase();
      if (name) validTeacherNames.add(name);
    });

    const allRecentLogs = dashLogs?.recentLogs || [];
    const teacherLogs = dashLogs?.teacherLogs || [];
    const staffLogs = dashLogs?.staffLogs || [];
    const combinedLogs = [...allRecentLogs, ...teacherLogs, ...staffLogs];

    const karyawanLogs = combinedLogs.filter(r => {
      const type = String(r?.true_person_type || r?.role_type || r?.person_type || r?.device_type || '').toUpperCase();
      const idRaw = String(r?.employee_id || r?.username || r?.id || '').trim().toLowerCase();
      const nameRaw = String(r?.student_name || r?.true_person_name || r?.name || '').trim().toLowerCase();

      // Abaikan jika terdaftar sebagai Guru atau Siswa (kecuali kode diawali 'k' khas karyawan)
      if ((validTeacherIds.has(idRaw) || validTeacherNames.has(nameRaw) || type.includes('GURU') || type.includes('SISWA')) && !idRaw.startsWith('k')) {
        return false;
      }

      // Masukkan jika memang karyawan
      if (validKaryawanIds.has(idRaw) || validKaryawanNames.has(nameRaw) || idRaw.startsWith('k') || type.includes('KARYAWAN') || type.includes('STAFF') || type.includes('PEGAWAI') || type.includes('TU')) {
        const logDate = r?.timestamp || r?.created_at || r?.date || '';
        if (!logDate) return false;
        const logDateStr = (typeof logDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(logDate))
          ? logDate.slice(0, 10)
          : new Date(logDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
        return logDateStr === todayStr;
      }
      return false;
    });

    const merged = {};
    karyawanLogs.forEach(r => {
      const idRaw = String(r?.employee_id || r?.username || r?.id || '').trim().toLowerCase();
      const k = idRaw.startsWith('k') ? idRaw : (String(r?.employee_id || r?.username || r?.true_person_name || r?.name || r?.id || '').trim().toLowerCase());
      if (k) {
        if (!merged[k]) {
          merged[k] = r;
        } else {
          // Ambil scan TERAWAL
          const curTime = new Date(merged[k].timestamp || merged[k].created_at || merged[k].date || 0).getTime();
          const newTime = new Date(r.timestamp || r.created_at || r.date || 0).getTime();
          if (newTime > 0 && (curTime === 0 || newTime < curTime)) {
            merged[k] = r;
          }
        }
      }
    });

    const s = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
    Object.values(merged).forEach(r => {
      let st = String(r?.status || 'Hadir').toLowerCase();
      if (st === 'late') st = 'terlambat';
      if (st.includes('terlambat')) s.Terlambat++;
      else if (st.includes('izin')) s.Izin++;
      else if (st.includes('sakit')) s.Sakit++;
      else if (st.includes('alpa')) s.Alpa++;
      else s.Hadir++;
    });

    const totalMasuk = s.Hadir + s.Terlambat;
    const totalKaryawan = baseTotalKaryawan;

    if (staffCutoffPassed && !staffHoliday) {
      s.Alpa = Math.max(0, totalKaryawan - (totalMasuk + s.Izin + s.Sakit));
    }

    if (staffHoliday) s.Alpa = 0;
    const missing = Math.max(0, totalKaryawan - (totalMasuk + s.Izin + s.Sakit + s.Alpa));
    return {
      ...s,
      totalMasuk,
      Libur: staffHoliday ? missing : 0,
      belumAbsen: staffHoliday ? 0 : missing,
      total: totalKaryawan
    };
  }, [todayStr, staffs, teachers, dashLogs, staffCutoffPassed, staffHoliday]);

  // ── Siswa Attendance ──────────────────────────────────────────────────────
  const studentCutoffPassed = isPastOrCutoff('siswa');
  const siswaStats = useMemo(() => buildPrincipalStudentAttendance({
    students, dashLogs, today: todayStr, cutoffPassed: studentCutoffPassed, academicCalendar, calendarCategories,
  }), [students, dashLogs, todayStr, studentCutoffPassed, academicCalendar, calendarCategories]);

  const [activeDashboardTab, setActiveDashboardTab] = useState('ringkasan');
  const [selectedKbmDate, setSelectedKbmDate] = useState('');
  const kbmDate = activeDashboardTab === 'jam_ajar' && selectedKbmDate ? selectedKbmDate : todayStr;
  const kbmDateLabel = new Date(`${kbmDate}T12:00:00+07:00`).toLocaleDateString('id-ID', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Jakarta',
  });
  const kbmDay = kbmDateLabel.split(',')[0];
  const kbmHoliday = getHolidayInfoForDate(academicCalendar, calendarCategories, kbmDate);
  const timeSlots = useDataStore(state => state.timeSlots);
  const { token: sessionId } = useBrowserSession();
  const [documentResult, setDocumentResult] = useState(null);
  const [journalResponse, setJournalResult] = useState(null);
  const [journalRevision, setJournalRevision] = useState(0);
  const [quickJournal, setQuickJournal] = useState(null);
  const [followUp, setFollowUp] = useState(null);
  const [quickMessage, setQuickMessage] = useState('');
  const openFollowUp = (title = '', owner = '') => setFollowUp({ title: title.slice(0, 240), owner: owner.slice(0, 120) });

  useEffect(() => {
    if (!sessionId) return;
    const controller = new AbortController();
    const headers = { 'X-Session-Id': `${sessionId}` };
    async function load(url) {
      try {
        const response = await fetch(url, { headers, signal: controller.signal });
        const payload = await response.json();
        if (!response.ok || !payload.ok || !Array.isArray(payload.data)) throw new Error('Gagal memuat data.');
        return { data: payload.data };
      } catch {
        return { error: true };
      }
    }
    Promise.all(['/api/modul-ajar-guru', '/api/materi-ajar'].map(load))
      .then(([documents, materials]) => {
        if (!controller.signal.aborted) setDocumentResult(documents.error || materials.error
          ? { error: true }
          : { data: documents.data, materials: materials.data, fetchedAt: new Date().toISOString() });
      });
    const params = new URLSearchParams({ start: kbmDate, end: kbmDate });
    Promise.all([
      fetchKbmJournals({ start: kbmDate, end: kbmDate, sessionId, signal: controller.signal }),
      requestKbm(`versi-jadwal?${params}`, sessionId, { signal: controller.signal }),
    ]).then(([data, versions]) => {
      if (!controller.signal.aborted) setJournalResult({ data, versions, date: kbmDate });
    })
      .catch(() => { if (!controller.signal.aborted) setJournalResult({ error: true, date: kbmDate }); });
    return () => controller.abort();
  }, [sessionId, kbmDate, activeDashboardTab, journalRevision]);

  const documentsReady = Boolean(documentResult?.data);
  const journalResult = journalResponse?.date === kbmDate ? journalResponse : null;
  const version = selectKbmScheduleVersion(journalResult?.versions || [], kbmDate);
  const historicalVersion = kbmDate < todayStr ? version : null;
  const effectiveSchedule = historicalVersion?.schedule ?? schedule;
  const dailySlots = (historicalVersion?.timeSlots ?? timeSlots)?.[kbmDay];
  const journalsReady = Boolean(journalResult?.data);
  const journalMessage = journalResult?.error || !sessionId ? 'Data jurnal gagal dimuat.' : 'Memuat data jurnal...';
  const documentMessage = documentResult?.error || !sessionId ? 'Data perangkat ajar gagal dimuat.' : 'Memuat data perangkat ajar...';
  const syllabusStatsPerTeacher = useMemo(() => {
    if (!documentResult?.data) return [];
    return buildTeachingDocumentMonitoring(teachers, documentResult.data, documentResult.materials, classes, teachingLoads)
      .map(row => {
        const latestUpload = row.documents.map(doc => doc.uploaded_at).filter(Boolean).sort().at(-1);
        return {
          ...row,
          uniqueSubjects: row.mapel ? row.mapel.split(', ') : [],
          totalUploaded: row.uploadedWajibCount,
          totalExpected: WAJIB_COUNT,
          missingCategories: PERANGKAT_AJAR_LIST.filter(category => category.type === 'wajib' && !row.checkKat(category.id)).map(category => category.id),
          completionPct: row.progressPercent,
          lastUpdatedText: latestUpload ? latestUpload.slice(0, 10).split('-').reverse().join('/') : '—',
          status: row.hasSubmitted ? 'Lengkap' : row.hasUploaded ? 'Dalam Progres' : 'Belum Mengisi',
        };
      }).sort((a, b) => b.completionPct - a.completionPct);
  }, [teachers, documentResult, classes, teachingLoads]);

  const JAM_SLOTS = useMemo(() => getKbmSlots(dailySlots), [dailySlots]);
  const nowMinutes = currentHour * 60 + currentMinute;
  const toMinutes = (value = '') => {
    const [hours, minutes] = value.trim().split(/[:.]/).map(Number);
    return hours * 60 + minutes;
  };
  const activeSlot = kbmDate === todayStr && JAM_SLOTS.find(slot => {
    const [start, end] = slot.time.split(' - ');
    return nowMinutes >= toMinutes(start) && nowMinutes < toMinutes(end);
  });
  const currentActiveJam = activeSlot?.num || 0;
  const elapsedJams = kbmDate < todayStr ? JAM_SLOTS.length : JAM_SLOTS.filter(slot => nowMinutes >= toMinutes(slot.time.split(' - ')[1])).length;

  const todayTeacherSchedule = useMemo(() => buildKbmTeacherSchedule({
    teachers, schedule: effectiveSchedule, slots: JAM_SLOTS, currentActiveJam, elapsedJams, kbmDate,
    academicCalendar, calendarCategories, journals: journalResult?.data,
  }), [teachers, effectiveSchedule, JAM_SLOTS, currentActiveJam, elapsedJams, kbmDate, academicCalendar, calendarCategories, journalResult]);

  const totalGuruMengajarHariIni = todayTeacherSchedule.length;
  const jurnalSubmittedCount = todayTeacherSchedule.filter(t => t.isJurnalFilled).length;
  const jurnalSubmitted = jurnalSubmittedCount;
  const jurnalUnfilledCount = Math.max(0, totalGuruMengajarHariIni - jurnalSubmittedCount);
  const jurnalPct = pct(jurnalSubmittedCount, totalGuruMengajarHariIni || 1);

  // ── Sarpras ───────────────────────────────────────────────────────────────
  const sarprasStats = useMemo(() => {
    const total = (rooms || []).length;
    const activeRooms = new Set(todayTeacherSchedule.flatMap(teacher => teacher.lessons
      .filter(lesson => lesson.slotNumber === currentActiveJam && lesson.room)
      .map(lesson => lesson.room)));
    const terpakai = Math.min(activeRooms.size, total);
    const kosong = Math.max(0, total - terpakai);
    return { total, terpakai, kosong, utilisasi: pct(terpakai, total || 1) };
  }, [rooms, todayTeacherSchedule, currentActiveJam]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const totalGuruCount = dashLogs?.totalTeachers || (teachers || []).length || guruStats.total || 0;
  const totalKaryawanCount = dashLogs?.totalStaffs || (staffs || []).length || karyawanStats.total || 0;
  const totalSiswaCount = (students || []).length || dashLogs?.totalStudents || 0;
  const totalClassesCount = (classes || []).length || 0;
  const totalJP = useMemo(() => (teachingLoads || []).reduce((s, l) => s + (Number(l?.duration) || 0), 0), [teachingLoads]);
  const siswaDenom = totalSiswaCount || 1;
  const siswaPresentTotal = siswaStats.Hadir + siswaStats.Terlambat;
  const siswaPresentPct = pct(siswaPresentTotal, siswaDenom);
  const guruPresentPct = pct(guruStats.totalMasuk, guruStats.total);
  const karyawanPresentPct = pct(karyawanStats.totalMasuk, karyawanStats.total);
  const pklCount = dashLogs?.totalPklStudents ?? (dashLogs?.latestStudentLogs || []).length ?? 0;
  const pklLocationCount = dashLogs?.totalPklLocations ?? 0;
  const majorCount = useMemo(() => new Set((classes || []).map(c => c.major || c.jurusan || c.program).filter(Boolean)).size, [classes]);

  const pieColors = { Hadir: '#10b981', Terlambat: '#f59e0b', Izin: '#6366f1', Sakit: '#38bdf8', Alpa: '#f43f5e' };

  const guruPie = useMemo(() => [
    { name: 'Hadir', value: guruStats.Hadir, color: pieColors.Hadir },
    { name: 'Terlambat', value: guruStats.Terlambat, color: pieColors.Terlambat },
    { name: 'Izin', value: guruStats.Izin, color: pieColors.Izin },
    { name: 'Sakit', value: guruStats.Sakit, color: pieColors.Sakit },
    { name: 'Alpa', value: guruStats.Alpa, color: pieColors.Alpa },
  ].filter(d => d.value > 0), [guruStats]);

  const karyawanPie = useMemo(() => [
    { name: 'Hadir', value: karyawanStats.Hadir, color: pieColors.Hadir },
    { name: 'Terlambat', value: karyawanStats.Terlambat, color: pieColors.Terlambat },
    { name: 'Izin', value: karyawanStats.Izin, color: pieColors.Izin },
    { name: 'Sakit', value: karyawanStats.Sakit, color: pieColors.Sakit },
    { name: 'Alpa', value: karyawanStats.Alpa, color: pieColors.Alpa },
  ].filter(d => d.value > 0), [karyawanStats]);

  const siswaPie = useMemo(() => [
    { name: 'Hadir', value: siswaStats.Hadir, color: pieColors.Hadir },
    { name: 'Terlambat', value: siswaStats.Terlambat, color: pieColors.Terlambat },
    { name: 'Izin', value: siswaStats.Izin, color: pieColors.Izin },
    { name: 'Sakit', value: siswaStats.Sakit, color: pieColors.Sakit },
    { name: 'Alpa', value: siswaStats.Alpa, color: pieColors.Alpa },
  ].filter(d => d.value > 0), [siswaStats]);

  const combinedAttendanceStats = useMemo(() => {
    const totalPeople = (guruStats.total || 0) + (karyawanStats.total || 0) + (siswaDenom || 0);
    const totalHadir = (guruStats.Hadir || 0) + (karyawanStats.Hadir || 0) + (siswaStats.Hadir || 0);
    const totalTelat = (guruStats.Terlambat || 0) + (karyawanStats.Terlambat || 0) + (siswaStats.Terlambat || 0);
    const totalIzinSakit = (guruStats.Izin || 0) + (guruStats.Sakit || 0) + (karyawanStats.Izin || 0) + (karyawanStats.Sakit || 0) + (siswaStats.Izin || 0) + (siswaStats.Sakit || 0);
    const totalAlpa = (guruStats.Alpa || 0) + (karyawanStats.Alpa || 0) + (siswaStats.Alpa || 0);
    const totalBelumAbsen = (guruStats.belumAbsen || 0) + (karyawanStats.belumAbsen || 0) + siswaStats.Belum;
    const totalLibur = (guruStats.Libur || 0) + (karyawanStats.Libur || 0) + siswaStats.Libur;
    const overallPct = totalPeople > 0 ? Math.round(((totalHadir + totalTelat) / totalPeople) * 100) : 0;

    const chartData = [
      { name: 'Tepat Waktu', value: totalHadir, color: '#10b981' }, // emerald-500
      { name: 'Terlambat', value: totalTelat, color: '#f59e0b' }, // amber-500
      { name: 'Izin / Sakit', value: totalIzinSakit, color: '#0ea5e9' }, // sky-500
      { name: 'Alpa', value: totalAlpa, color: '#f43f5e' },
      { name: 'Belum Hadir', value: totalBelumAbsen, color: '#94a3b8' },
      { name: 'Libur / Dikecualikan', value: totalLibur, color: '#a78bfa' },
    ].filter(d => d.value > 0);

    return { totalPeople, totalHadir, totalTelat, totalIzinSakit, totalAlpa, totalBelumAbsen, totalLibur, overallPct, chartData };
  }, [guruStats, karyawanStats, siswaStats, siswaDenom]);

  const formatSyncTime = value => value ? new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB' : 'Belum tercatat';

  const [showReportModal, setShowReportModal] = useState(false);

  // Native tab integration (bridges legacy modal state to unified dashboard tab)
  const showScheduleModal = false;
  const setShowScheduleModal = (val) => setActiveDashboardTab(val ? 'jam_ajar' : 'ringkasan');
  const showSyllabusModal = false;
  const setShowSyllabusModal = (val) => setActiveDashboardTab(val ? 'perangkat_ajar' : 'ringkasan');

  // Filter & Search states
  const [scheduleViewMode, setScheduleViewMode] = useState('teacher'); // 'teacher' | 'jam'
  const [selectedJamFilter, setSelectedJamFilter] = useState(1);
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState('all');
  const [syllabusSearch, setSyllabusSearch] = useState('');
  const [syllabusStatusFilter, setSyllabusStatusFilter] = useState('all');
  const [exportStatus, setExportStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const followUpRows = syllabusStatsPerTeacher.filter(row => row.missingCategories.length > 0);

  async function exportTeachingFollowUp() {
    if (!followUpRows.length || exporting) return;
    setExporting(true);
    setExportStatus('');
    try {
      const [excel, fileSaver] = await Promise.all([import('exceljs'), import('file-saver')]);
      const ExcelJS = excel.default || excel;
      const saveAs = fileSaver.saveAs || fileSaver.default?.saveAs || fileSaver.default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Tindak Lanjut');
      sheet.columns = [
        { header: 'Kode Guru', key: 'code', width: 15 },
        { header: 'Nama Guru', key: 'name', width: 38 },
        { header: 'Mata Pelajaran', key: 'mapel', width: 38 },
        { header: 'Perangkat Wajib Terisi', key: 'uploaded', width: 23 },
        { header: 'Target', key: 'target', width: 12 },
        { header: 'Kategori yang Kurang', key: 'missing', width: 65 },
      ];
      sheet.getRow(1).font = { bold: true };
      sheet.getColumn('missing').alignment = { wrapText: true };
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      for (const row of followUpRows) {
        sheet.addRow({
          code: String(row.code ?? ''), name: row.name, mapel: row.mapel,
          uploaded: row.totalUploaded, target: row.totalExpected, missing: row.missingCategories.join(', '),
        });
      }
      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Tindak-Lanjut-Perangkat-Ajar-${todayStr}.xlsx`);
      setExportStatus(`Daftar ${followUpRows.length} guru siap diunduh.`);
    } catch {
      setExportStatus('Ekspor gagal. Silakan coba lagi.');
    } finally {
      setExporting(false);
    }
  }

  // Filtered List Guru Mengajar Hari Ini
  const filteredTeacherScheduleList = useMemo(() => {
    return todayTeacherSchedule.filter(t => {
      const q = scheduleSearch.trim().toLowerCase();
      const matchSearch = !q || 
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.code || '').toLowerCase().includes(q) ||
        String(t.subject || '').toLowerCase().includes(q) ||
        String(t.className || '').toLowerCase().includes(q) ||
        String(t.room || '').toLowerCase().includes(q);
      
      if (!matchSearch) return false;
      if (scheduleStatusFilter === 'ongoing') return t.isCurrentlyTeaching;
      if (scheduleStatusFilter === 'done') return t.statusKBM === 'Selesai Mengajar';
      if (scheduleStatusFilter === 'unfilled') return journalsReady && !t.isJurnalFilled;
      if (scheduleStatusFilter === 'filled') return t.isJurnalFilled;
      return true;
    });
  }, [todayTeacherSchedule, scheduleSearch, scheduleStatusFilter, journalsReady]);

  // Filtered List Timeline Jam (1-7)
  const filteredJamScheduleList = useMemo(() => {
    return todayTeacherSchedule.flatMap(teacher => teacher.lessons
      .filter(lesson => lesson.slotNumber === selectedJamFilter)
      .map(lesson => ({
        name: teacher.name,
        code: teacher.code,
        className: lesson.className || '—',
        subject: lesson.subject || '—',
        room: lesson.room || '—',
        isJurnalFilled: Boolean(teacher.journalGroups.get(lesson.groupKey)?.journal),
      })));
  }, [todayTeacherSchedule, selectedJamFilter]);

  const filteredSyllabusList = useMemo(() => {
    return syllabusStatsPerTeacher.filter(t => {
      const q = syllabusSearch.trim().toLowerCase();
      const matchSearch = !q || 
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.code || '').toLowerCase().includes(q) ||
        (t.uniqueSubjects || []).some(sub => String(sub).toLowerCase().includes(q));
      
      if (!matchSearch) return false;
      if (syllabusStatusFilter === 'complete') return t.completionPct >= 100;
      if (syllabusStatusFilter === 'progress') return t.status === 'Dalam Progres';
      if (syllabusStatusFilter === 'incomplete') return t.status === 'Belum Mengisi';
      return true;
    });
  }, [syllabusStatsPerTeacher, syllabusSearch, syllabusStatusFilter]);

  const appSettings = useAppStore(state => state.appSettings) || {};
  const dataStoreSchoolProfile = useDataStore(state => state.schoolProfile);
  const appStoreSchoolProfile = useAppStore(state => state.schoolProfile);
  const schoolProfile = dataStoreSchoolProfile || appStoreSchoolProfile || appSettings?.schoolProfile || {};

  const kopLogo = schoolProfile?.logo_url || appSettings?.logoWebUrl || appSettings?.logoUrl || '/images/logo-sekolah.png';
  const kopBaris1 = appSettings?.kopSuratBaris1 || 'PEMERINTAH DAERAH PROVINSI JAWA BARAT';
  const kopBaris2 = appSettings?.kopSuratBaris2 || 'DINAS PENDIDIKAN';
  const kopBaris3 = appSettings?.kopSuratBaris3 || schoolProfile?.nama_sekolah || 'SMK KARYA GUNA 2 BEKASI';
  const kopAlamat = appSettings?.kopSuratAlamat || schoolProfile?.alamat || 'Jl. Karang Satria RT.10/16, Kel. Duren Jaya, Kec. Bekasi Timur';
  const kopKontak = appSettings?.kopSuratKontak || `Telp: ${schoolProfile?.telepon || '(021) 8800000'} | Email: ${schoolProfile?.email || 'info@smkkg2.sch.id'} | Website: ${schoolProfile?.website || 'www.smkkg2.sch.id'}`;
  const kepalaSekolahNama = schoolProfile?.kepala_sekolah || appSettings?.namaKepalaSekolah || currentUser?.name || 'Yunie Purwiasih, M.Pd';
  const kepalaSekolahNIP = schoolProfile?.nip_kepala_sekolah || appSettings?.nipKepalaSekolah || '-';

  // ─── RENDER ───────────────────────────────────────────────────────────────
  return (
    <div className="w-full max-w-[1800px] mx-auto flex flex-col gap-4 animate-in fade-in duration-300 pb-24 sm:pb-10">

      {/* ═══════════════ HERO BANNER (1 BARIS DI DESKTOP, ICON GRID DI MOBILE) ═══════════════ */}
      <div
        className="rounded-[var(--ui-radius-card)] text-white relative overflow-hidden border border-white/20 shadow-sm"
        style={{ backgroundColor: 'var(--ui-primary, #059669)' }}
      >
        <div className="relative z-10 px-4 py-3 sm:px-6 sm:py-3.5">
          {/* 1 Baris Horizontal Penuh di Desktop */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            
            {/* Kiri: Greeting & Nama Kepala Sekolah (1 Baris) */}
            <div className="flex items-center gap-3 flex-wrap min-w-0">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-white/80 font-semibold">{greeting},</span>
                  <h1 className="text-sm sm:text-base font-black tracking-tight text-white leading-snug break-words">
                    {currentUser?.name || 'Kepala Sekolah'}
                  </h1>
                </div>
              </div>

            </div>

            {/* Kanan: Jadwal Salat Terdekat & Tanggal */}
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <DashboardPrayerSchedule user={currentUser} compact variant="heroChip" />
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 text-white/95 text-[10px] font-bold border border-white/15 backdrop-blur-md shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {todayLong}
              </span>

            </div>

          </div>

        </div>
      </div>


      {/* ═══════════════ UNIFIED DASHBOARD TAB NAVIGATOR ═══════════════ */}
      <div className="ui-card flex flex-wrap items-center justify-between gap-2.5 p-1.5 bg-white border border-slate-200/80 rounded-[var(--ui-radius-card)] shadow-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveDashboardTab('ringkasan')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeDashboardTab === 'ringkasan'
                ? 'bg-[var(--ui-primary)] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
            }`}
          >
            <span>Ringkasan Eksekutif</span>
          </button>
          
          <button
            type="button"
            onClick={() => setActiveDashboardTab('jam_ajar')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeDashboardTab === 'jam_ajar'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
            }`}
          >
            <span>Jam Ajar & KBM Hari Ini</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              activeDashboardTab === 'jam_ajar'
                ? 'bg-white/20 text-white'
                : 'bg-amber-100 text-amber-800'
            }`}>
              {totalGuruMengajarHariIni} Guru
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDashboardTab('perangkat_ajar')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeDashboardTab === 'perangkat_ajar'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
            }`}
          >
            <span>Perangkat Ajar Guru</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              activeDashboardTab === 'perangkat_ajar'
                ? 'bg-white/20 text-white'
                : 'bg-teal-100 text-teal-800'
            }`}>
              {documentsReady ? `${syllabusStatsPerTeacher.filter(t => t.completionPct >= 100).length}/${syllabusStatsPerTeacher.length} Lengkap` : '—'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200/80 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shadow-2xs transition-all cursor-pointer"
          >
            <span>Cetak Laporan</span>
          </button>
        </div>
      </div>

      {/* ═══════════════ TAB VIEW 1: RINGKASAN EKSEKUTIF ═══════════════ */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900">
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <span>Presensi dimuat: {formatSyncTime(dashLogs?.dashboardFetchedAt)}</span>
          <span>Versi jadwal disimpan: {formatSyncTime(version?.savedAt)}</span>
          <span>Perangkat ajar dimuat: {formatSyncTime(documentResult?.fetchedAt)}</span>
        </div>
        <button type="button" onClick={() => openFollowUp()} className="rounded-xl border border-slate-300 px-3 py-1.5 font-semibold dark:border-zinc-600">Tindak Lanjut Akademik</button>
      </div>
      {quickMessage && <p role="status" className="text-sm text-emerald-700">{quickMessage}</p>}
      {quickJournal && <KepsekQuickJournal row={quickJournal} sessionId={sessionId} onClose={() => setQuickJournal(null)}
        onSaved={() => { setQuickJournal(null); setJournalRevision(revision => revision + 1); setQuickMessage('Jurnal susulan tersimpan.'); }} />}
      {followUp && <KepsekFollowUp initial={followUp} sessionId={sessionId} today={todayStr} onClose={() => setFollowUp(null)} />}

      {activeDashboardTab === 'ringkasan' && (
        <>
          <KepsekAttendanceSummary
            sessionId={sessionId}
            onOpenReport={(groupType) => {
              const targetTab = groupType === 'guru'
                ? 'hikvision_report_guru'
                : groupType === 'karyawan'
                  ? 'hikvision_report_karyawan'
                  : 'hikvision_report_siswa';
              gotoTab(targetTab);
            }}
          />
          {/* ═══════════════ 7 KPI PILLARS DI PALING ATAS ═══════════════ */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2 sm:gap-2.5">
        {[
          { id: 'sdm', icon: '/icons/045-account.svg', label: 'Guru Hadir', value: guruStats.totalMasuk, sub: `/ ${guruStats.total}`, badge: `${guruPresentPct}%`, badgeColor: 'text-indigo-700 bg-indigo-50 border-indigo-200/80', barColor: 'bg-indigo-500', barPct: guruPresentPct, detail: `${guruStats.Terlambat} terlambat · ${guruStats.belumAbsen} belum hadir`, onClick: () => gotoTab('hikvision_report_guru') },
          { id: 'sdm_karyawan', icon: '/icons/045-account.svg', label: 'Karyawan Hadir', value: karyawanStats.totalMasuk, sub: `/ ${karyawanStats.total}`, badge: `${karyawanPresentPct}%`, badgeColor: 'text-teal-700 bg-teal-50 border-teal-200/80', barColor: 'bg-teal-500', barPct: karyawanPresentPct, detail: `${karyawanStats.Terlambat} terlambat · ${karyawanStats.belumAbsen} belum hadir`, onClick: () => gotoTab('hikvision_report_karyawan') },
          { id: 'kesiswaan', icon: '/icons/066-education.svg', label: 'Siswa Hadir', value: siswaPresentTotal, sub: `/ ${siswaDenom}`, badge: `${siswaPresentPct}%`, badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200/80', barColor: 'bg-emerald-500', barPct: siswaPresentPct, detail: `${siswaStats.Terlambat} terlambat · ${siswaStats.Hadir} tepat waktu`, onClick: () => gotoTab('hikvision_report_siswa') },
          { id: 'kurikulum', icon: '/icons/011-schedule.svg', label: 'Jurnal KBM', value: journalsReady ? jurnalSubmittedCount : '—', sub: `/ ${totalGuruMengajarHariIni} Guru`, badge: journalsReady ? `${jurnalPct}%` : null, badgeColor: 'text-sky-700 bg-sky-50 border-sky-200/80', barColor: 'bg-sky-500', barPct: jurnalPct, detail: journalsReady ? `${jurnalUnfilledCount} guru belum isi jurnal` : journalMessage, onClick: () => gotoTab('rekap_jurnal_kelas') },
          { id: 'sarpras', icon: '/icons/031-monitor.svg', label: 'Utilisasi Ruang', value: sarprasStats.terpakai, sub: `/ ${sarprasStats.total} Ruang`, badge: `${sarprasStats.utilisasi}%`, badgeColor: 'text-rose-700 bg-rose-50 border-rose-200/80', barColor: 'bg-rose-500', barPct: sarprasStats.utilisasi, detail: `${sarprasStats.kosong} ruang kosong saat ini`, onClick: () => gotoTab('ruangan') },
          { id: 'hubin', icon: '/icons/008-warehouse.svg', label: 'Peserta PKL', value: pklCount, sub: 'Aktif', badge: `${pklLocationCount} DUDI`, badgeColor: 'text-amber-700 bg-amber-50 border-amber-200/80', barColor: 'bg-amber-500', barPct: pct(pklCount, totalSiswaCount || 1), detail: `${pklLocationCount} mitra DUDI aktif`, onClick: () => gotoTab('pkl_dashboard') },
          { id: 'kesiswaan_k', icon: '/icons/014-award.svg', label: 'Kedisiplinan', value: (dashLogs?.problematicStudentLogs?.length || 0), sub: 'Perlu Binaan', badge: `${dashLogs?.achievingStudentLogs?.length || 0} Prestasi`, badgeColor: 'text-purple-700 bg-purple-50 border-purple-200/80', barColor: 'bg-purple-500', barPct: pct(dashLogs?.achievingStudentLogs?.length || 0, totalSiswaCount || 1), detail: `${dashLogs?.achievingStudentLogs?.length || 0} siswa berprestasi`, onClick: () => gotoTab('kedisiplinan_hub') },
        ].map((kpi, i) => (
          <KPICard key={i} {...kpi} />
        ))}
      </div>

      {/* ═══════════════ BARIS 1: 3 BOX SEIMBANG & FULL HEIGHT ═══════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        
        {/* Box 1 (5 Kolom): Grafik Tren Live & Jam Kehadiran (viewport-deferred agar Recharts 376 kB tidak memblokir render awal) */}
        <div className="lg:col-span-5 flex flex-col h-full">
          <DeferredViewportMount minHeightClass="min-h-[256px]">
            <Suspense fallback={<div className="h-64 rounded-[var(--ui-radius-card)] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111114] animate-pulse" />}>
              <AttendanceTrendChartCard
                dashLogs={dashLogs}
                siswaStats={siswaStats}
                guruStats={guruStats}
              />
            </Suspense>
          </DeferredViewportMount>
        </div>

        {/* Box 2 (4 Kolom): Persentase Donut + Presensi Live */}
        <div className="lg:col-span-4 flex flex-col h-full">
          <div className="bg-emerald-50/50 rounded-[var(--ui-radius-card)] border border-emerald-200/60 shadow-xs hover:shadow-sm transition-all duration-200 p-3.5 sm:p-4 flex flex-col justify-between h-full">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 mb-1">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/80 shadow-2xs flex items-center justify-center text-emerald-600 shrink-0">
                  <PieChartIcon size={15} />
                </div>
                <div>
                  <h4 className="text-xs sm:text-[13px] font-black text-slate-800 leading-tight">Persentase & Presensi Live</h4>
                  <p className="text-[9.5px] text-slate-400 font-medium">Proporsi presensi & gateway sekolah</p>
                </div>
              </div>
              <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/80 shadow-2xs shrink-0">
                {combinedAttendanceStats.overallPct}% Total
              </span>
            </div>

            {/* Middle: Mini Donut Chart + Legend Badges */}
            <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-2.5 pb-2.5 border-b border-slate-100">
              <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                <MiniDonutRing data={combinedAttendanceStats.chartData} />
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xs font-black text-slate-800 leading-none">
                    {combinedAttendanceStats.overallPct}%
                  </span>
                  <span className="text-[7.5px] font-bold text-slate-400 uppercase tracking-tight mt-0.5">
                    Hadir
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 w-full flex-1 text-[9.5px] sm:text-[9px] font-bold">
                <div className="bg-emerald-50/70 px-2 py-1 rounded-[var(--ui-radius-small)] border border-emerald-200/70 shadow-2xs flex items-center justify-between">
                  <span className="text-emerald-800 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Tepat Waktu
                  </span>
                  <span className="text-emerald-950 font-black">{combinedAttendanceStats.totalHadir}</span>
                </div>
                <div className="bg-amber-50/70 px-2 py-1 rounded-[var(--ui-radius-small)] border border-amber-200/70 shadow-2xs flex items-center justify-between">
                  <span className="text-amber-800 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Terlambat
                  </span>
                  <span className="text-amber-950 font-black">{combinedAttendanceStats.totalTelat}</span>
                </div>
                <div className="bg-sky-50/70 px-2 py-1 rounded-[var(--ui-radius-small)] border border-sky-200/70 shadow-2xs flex items-center justify-between">
                  <span className="text-sky-800 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500" /> Izin/Sakit
                  </span>
                  <span className="text-sky-950 font-black">{combinedAttendanceStats.totalIzinSakit}</span>
                </div>
                <div className="bg-rose-50/70 px-2 py-1 rounded-[var(--ui-radius-small)] border border-rose-200/70 shadow-2xs flex items-center justify-between">
                  <span className="text-rose-800 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Alpa
                  </span>
                  <span className="text-rose-950 font-black">{combinedAttendanceStats.totalAlpa}</span>
                </div>
                <div className="px-2 py-1 flex justify-between"><span>Belum Hadir</span><strong>{combinedAttendanceStats.totalBelumAbsen}</strong></div>
                {combinedAttendanceStats.totalLibur > 0 && <div className="px-2 py-1 flex justify-between"><span>Libur / Dikecualikan</span><strong>{combinedAttendanceStats.totalLibur}</strong></div>}
              </div>
            </div>

            {/* Bottom: 3 Live Progress Bars */}
            <div className="flex flex-col gap-1.5 pt-1.5">
              {[
                { label: 'Guru Pengajar', total: guruStats.total, hadir: guruStats.Hadir, telat: guruStats.Terlambat, izin: guruStats.Izin, sakit: guruStats.Sakit, alpa: guruStats.Alpa },
                { label: 'Karyawan', total: karyawanStats.total, hadir: karyawanStats.Hadir, telat: karyawanStats.Terlambat, izin: karyawanStats.Izin, sakit: karyawanStats.Sakit, alpa: karyawanStats.Alpa },
                { label: 'Peserta Didik', total: siswaDenom, hadir: siswaStats.Hadir, telat: siswaStats.Terlambat, izin: siswaStats.Izin, sakit: siswaStats.Sakit, alpa: siswaStats.Alpa, isSiswa: true },
              ].filter(row => row.total > 0).map(row => (
                <div key={row.label} className="bg-slate-50/80 rounded-xl p-2 border border-slate-200/70 shadow-2xs">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-700 mb-1">
                    <span className="truncate">{row.label} ({row.total} org)</span>
                    <span className="text-emerald-700 font-black text-[9.5px]">
                      {pct(row.hadir + row.telat, row.total || 1)}% Hadir
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden flex gap-0.5 shadow-inner">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct(row.hadir, row.total)}%` }} />
                    <div className="h-full bg-amber-400" style={{ width: `${pct(row.telat, row.total)}%` }} />
                    <div className="h-full bg-rose-400" style={{ width: `${pct(row.alpa, row.total)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Footer Live Badge */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50/80 border border-emerald-200/80 rounded-xl text-[9px] text-emerald-800 font-bold mt-1 shadow-2xs">
              <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
              Gateway Hikvision Terhubung
              <span className="ml-auto text-[8px] font-black uppercase bg-emerald-200/90 px-1.5 py-0.5 rounded-[var(--ui-radius-small)] text-emerald-900 shrink-0">Aktif</span>
            </div>

          </div>
        </div>

        {/* Box 3 (3 Kolom): Jam Ajar Guru & KBM Hari Ini (Live Jam) */}
        <div className="lg:col-span-3 flex flex-col h-full">
          <div className="bg-amber-50/50 rounded-[var(--ui-radius-card)] border border-amber-200/60 shadow-xs hover:shadow-sm transition-all duration-200 p-3.5 sm:p-4 flex flex-col justify-between h-full">
            
            {/* Header */}
            <div>
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 mb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 shadow-2xs flex items-center justify-center text-amber-600 shrink-0">
                    <BookOpen size={15} />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-[13px] font-black text-slate-800 leading-tight">Jam Ajar & KBM Live</h4>
                    <p className="text-[9.5px] text-slate-400 font-medium">Monitoring KBM</p>
                  </div>
                </div>
                <span className="text-[9.5px] font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/80 shadow-2xs shrink-0 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  {currentActiveJam > 0 && totalGuruMengajarHariIni > 0 ? `Jam Ke-${currentActiveJam}` : 'Di luar jam KBM'}
                </span>
              </div>

              {/* 3 KPI Compact Badges */}
              <div className="grid grid-cols-3 gap-1.5 mb-2.5">
                <div className="p-2 bg-slate-50/80 rounded-xl border border-slate-200/70 shadow-2xs text-center">
                  <span className="text-[8.5px] text-slate-400 font-bold block uppercase tracking-wider">Guru Aktif</span>
                  <span className="text-xs sm:text-sm font-black text-slate-800 leading-tight block mt-0.5">{totalGuruMengajarHariIni}</span>
                </div>
                <div className="p-2 bg-emerald-50/80 rounded-xl border border-emerald-200/70 shadow-2xs text-center">
                  <span className="text-[8.5px] text-emerald-700 font-bold block uppercase tracking-wider">Jurnal KBM</span>
                  <span className="text-xs sm:text-sm font-black text-emerald-800 leading-tight block mt-0.5">{journalsReady ? `${jurnalPct}%` : '—'}</span>
                </div>
                <div className="p-2 bg-indigo-50/80 rounded-xl border border-indigo-200/70 shadow-2xs text-center">
                  <span className="text-[8.5px] text-indigo-700 font-bold block uppercase tracking-wider">Ruang/Lab</span>
                  <span className="text-xs sm:text-sm font-black text-indigo-800 leading-tight block mt-0.5">{sarprasStats.utilisasi}%</span>
                </div>
              </div>

              {/* Timeline Mini Jam Bar */}
              <div className="space-y-1 mb-2.5">
                <span className="text-[9.5px] font-black text-slate-500 uppercase tracking-wider block">Timeline Jam Belajar</span>
                <div className="grid grid-cols-7 gap-1">
                  {JAM_SLOTS.map(s => {
                    const isNow = currentActiveJam === s.num;
                    return (
                      <div 
                        key={s.num} 
                        className={`text-center py-1.5 rounded-lg text-[9px] font-black border transition-all shadow-2xs ${
                          isNow 
                            ? 'bg-amber-500 text-white border-amber-600 shadow-xs ring-1 ring-amber-400/50'
                            : 'bg-slate-50/90 hover:bg-slate-100 text-slate-600 border-slate-200/70'
                        }`}
                        title={`${s.label}: ${s.time}`}
                      >
                        J-{s.num}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Quick Action Shortcuts */}
            <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveDashboardTab('jam_ajar')}
                className="w-full py-2 px-3 rounded-xl bg-amber-50/80 hover:bg-amber-100/80 border border-amber-200/80 text-amber-900 text-[10.5px] font-black flex items-center justify-between transition-all cursor-pointer active:scale-98 shadow-2xs hover:shadow-xs"
              >
                <div className="flex items-center gap-2">
                  <BookOpen size={13} className="text-amber-600" />
                  <span>Lihat Jam Ajar Guru</span>
                </div>
                <ChevronRight size={13} className="text-amber-500" />
              </button>

              <button
                type="button"
                onClick={() => setActiveDashboardTab('perangkat_ajar')}
                className="w-full py-2 px-3 rounded-xl bg-teal-50/80 hover:bg-teal-100/80 border border-teal-200/80 text-teal-900 text-[10.5px] font-black flex items-center justify-between transition-all cursor-pointer active:scale-98 shadow-2xs hover:shadow-xs"
              >
                <div className="flex items-center gap-2">
                  <GraduationCap size={13} className="text-teal-600" />
                  <span>Monitoring Perangkat Ajar</span>
                </div>
                <ChevronRight size={13} className="text-teal-500" />
              </button>
            </div>

          </div>
        </div>

      </div>

      {/* ═══════════════ BARIS 2: PRESENTASE PER JURUSAN & KELAS (LEBAR PENUH 100%) ═══════════════ */}
      <div className="w-full content-deferred">
        <JurusanKelasAttendanceSummary 
          students={students} 
          classes={classes} 
          dashLogs={dashLogs}
          siswaStats={siswaStats}
          appSettings={appSettings}
        />
      </div>

      {/* ═══════════════ BARIS 3: AKTIVITAS & AUDIT SESI LOGIN (SEJAJAR 2 KOLOM) ═══════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch content-deferred">
        {/* Box 1: Live Log Aktivitas Pengguna */}
        <div className="flex flex-col h-full">
          <Suspense fallback={<div className="h-64 rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white animate-pulse" />}>
            <LiveUserActivityLog onNavigateTab={gotoTab} />
          </Suspense>
        </div>

        {/* Box 2: Log Siapa Saja yang Login, Frekuensi & Durasi Aktif */}
        <div className="flex flex-col h-full">
          <Suspense fallback={<div className="h-64 rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white animate-pulse" />}>
            <UserLoginSessionTracker onNavigateTab={gotoTab} />
          </Suspense>
        </div>
      </div>

      {/* ═══════════════ BARIS 4: MONITOR & AKTIVITAS PEMANTAUAN PRESENSI (LEBAR PENUH 100%) ═══════════════ */}
      <div className="w-full content-deferred">
        <SharedDashboardLogs onLogsFetched={setDashLogs} />
      </div>
        </>
      )}

      {/* ═══════════════ TAB VIEW 2: JAM AJAR GURU & KBM (NATIVE UNIFIED VIEW) ═══════════════ */}
      {activeDashboardTab === 'jam_ajar' && (
        <div className="ui-card bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-xs w-full flex flex-col overflow-hidden animate-in fade-in duration-200">
          
          {/* Section Header */}
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-xs">
                <BookOpen size={18} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-800 tracking-tight">Ringkasan Jam Ajar Guru</h3>
                <p className="text-[10.5px] text-slate-500 font-semibold">{kbmDateLabel} (WIB)</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Tanggal KBM"
                value={kbmDate}
                max={todayStr}
                onChange={event => {
                  if (event.target.value && event.target.value <= todayStr) {
                    setSelectedKbmDate(event.target.value);
                    setSelectedJamFilter(1);
                  }
                }}
                className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
              />
              <button
                type="button"
                onClick={() => setActiveDashboardTab('ringkasan')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer transition-all shadow-2xs"
              >
                <ArrowLeft size={13} />
                <span>Kembali ke Ringkasan</span>
              </button>
              <button
                type="button"
                onClick={() => gotoTab('generate')}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer transition-all active:scale-95 shadow-2xs group"
              >
                
                <span>Buka Kelola Jadwal KBM</span>
                
              </button>
            </div>
          </div>

          {kbmHoliday && <p role="status" className="px-5 py-3 text-sm text-slate-600">{kbmHoliday.reason}</p>}
          {!kbmHoliday && !JAM_SLOTS.length && <p role="status" className="px-5 py-3 text-sm text-slate-600">Belum ada jam pelajaran yang dikonfigurasi pada tanggal ini.</p>}
          {!kbmHoliday && JAM_SLOTS.length > 0 && !totalGuruMengajarHariIni && (
            <p role="status" className="px-5 py-3 text-sm text-slate-600">Tidak ada KBM terjadwal pada tanggal ini setelah pengecualian kalender akademik.</p>
          )}
          {!journalsReady && <p role="status" className="px-5 py-3 text-sm text-slate-600">{journalMessage}</p>}
          {journalsReady && kbmDate < todayStr && <p className="px-5 py-2 text-xs text-slate-500">
            {historicalVersion ? `Versi jadwal berlaku sejak ${historicalVersion.effectiveDate}.` : 'Belum ada versi jadwal untuk tanggal ini. Rekap memakai jadwal reguler saat ini.'}
          </p>}
          <KepsekJournalPeriod
            sessionId={sessionId}
            today={todayStr}
            teachers={teachers}
            schedule={schedule}
            timeSlots={timeSlots}
            academicCalendar={academicCalendar}
            calendarCategories={calendarCategories}
            journalRevision={journalRevision}
            onQuickFill={setQuickJournal}
            onFollowUp={openFollowUp}
          />
          {/* Quick KPI Stats Summary */}
          <div className="p-4 sm:p-5 pb-3 bg-slate-50/50 border-b border-slate-100">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-xl shadow-2xs hover:shadow-xs transition-all relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Guru Terjadwal</span>
                  <Users size={13} className="text-slate-400" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-slate-800">{totalGuruMengajarHariIni}</span>
                  <span className="text-[11px] text-slate-500 font-medium">Guru Aktif</span>
                </div>
              </div>
              <div className="p-3 bg-emerald-50/50 border border-emerald-200/80 rounded-xl shadow-2xs hover:shadow-xs transition-all relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider block">Jurnal KBM Terisi</span>
                  <CheckCircle2 size={13} className="text-emerald-500" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-emerald-700">{journalsReady ? jurnalSubmittedCount : '—'}</span>
                  <span className="text-[11px] text-emerald-600 font-bold">Guru ({journalsReady ? `${jurnalPct}%` : '—'})</span>
                </div>
              </div>
              <div className="p-3 bg-rose-50/50 border border-rose-200/80 rounded-xl shadow-2xs hover:shadow-xs transition-all relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-rose-600 font-bold uppercase tracking-wider block">Belum Isi Jurnal</span>
                  <AlertTriangle size={13} className="text-rose-500" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-rose-700">{journalsReady ? jurnalUnfilledCount : '—'}</span>
                  <span className="text-[11px] text-rose-500 font-medium">Guru Pengajar</span>
                </div>
              </div>
              <div className="p-3 bg-indigo-50/50 border border-indigo-200/80 rounded-xl shadow-2xs hover:shadow-xs transition-all relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider block">Utilisasi Ruang & Lab</span>
                  <Building2 size={13} className="text-indigo-500" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-indigo-700">{sarprasStats.terpakai} / {sarprasStats.total}</span>
                  <span className="text-[11px] text-indigo-600 font-bold">({sarprasStats.utilisasi}%)</span>
                </div>
              </div>
            </div>

            {/* View Switcher Tabs (Per Guru vs Per Jam Pelajaran 1-7) */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-3 pt-3 border-t border-slate-200/60">
              <div className="flex items-center p-1 bg-slate-100/90 rounded-xl border border-slate-200/60 w-full sm:w-auto shadow-2xs">
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('teacher')}
                  className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    scheduleViewMode === 'teacher'
                      ? 'bg-white text-slate-800 shadow-xs border border-slate-200/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  
                  <span>Rekap Per Guru ({totalGuruMengajarHariIni})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('jam')}
                  className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    scheduleViewMode === 'jam'
                      ? 'bg-white text-slate-800 shadow-xs border border-slate-200/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  
                  <span>Timeline Jam</span>
                </button>
              </div>

              {/* Search Bar (When in Teacher View) */}
              {scheduleViewMode === 'teacher' && (
                <div className="relative w-full sm:w-72">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={scheduleSearch}
                    onChange={(e) => setScheduleSearch(e.target.value)}
                    placeholder="Cari nama guru, mapel, kelas..."
                    className="w-full pl-8 pr-7 py-1.5 bg-white rounded-xl border border-slate-200 text-xs font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 shadow-2xs transition-all"
                  />
                  {scheduleSearch && (
                    <button
                      onClick={() => setScheduleSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Jam Selector Bar (When in Jam View) */}
            {scheduleViewMode === 'jam' && (
              <div className="grid grid-cols-2 sm:grid-cols-7 gap-1.5 mt-3 pt-2 border-t border-slate-200/50">
                {JAM_SLOTS.map(slot => (
                  <button
                    key={slot.num}
                    type="button"
                    onClick={() => setSelectedJamFilter(slot.num)}
                    className={`p-2 rounded-xl text-center border transition-all cursor-pointer shadow-2xs ${
                      selectedJamFilter === slot.num
                        ? 'bg-amber-500 border-amber-600 text-white font-bold scale-[1.02] shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold'
                    }`}
                  >
                    <span className="text-[11px] block">{slot.label}</span>
                    <span className={`text-[9px] block ${selectedJamFilter === slot.num ? 'text-white/90' : 'text-slate-400'}`}>
                      {slot.time}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Status Filter Pills (When in Teacher View) */}
            {scheduleViewMode === 'teacher' && (
              <div className="flex items-center gap-1.5 overflow-x-auto pt-2.5 pb-0.5">
                {[
                  { id: 'all', label: `Semua Guru (${totalGuruMengajarHariIni})` },
                  { id: 'ongoing', label: 'Sedang Mengajar' },
                  { id: 'done', label: 'Selesai Mengajar' },
                  { id: 'filled', label: 'Jurnal Terisi' },
                  { id: 'unfilled', label: 'Belum Isi Jurnal' },
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setScheduleStatusFilter(f.id)}
                    className={`px-3 py-1 rounded-[var(--ui-radius-small)] text-[10.5px] font-bold transition-all cursor-pointer whitespace-nowrap border ${
                      scheduleStatusFilter === f.id
                        ? 'bg-amber-500 text-white border-amber-600 shadow-2xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Table Area */}
          <div className="p-4 sm:p-5 overflow-x-auto">
            {scheduleViewMode === 'teacher' && (
              <div className="border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                      <th className="p-2.5 text-center w-10">No</th>
                      <th className="p-2.5">Nama Guru Pengajar</th>
                      <th className="p-2.5">Mata Pelajaran</th>
                      <th className="p-2.5">Rombel & Ruang</th>
                      <th className="p-2.5 text-center">Alokasi Jam</th>
                      <th className="p-2.5 text-center">Status Sesi</th>
                      <th className="p-2.5 text-center">Status Jurnal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {filteredTeacherScheduleList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400">
                          <p className="font-semibold text-xs">Tidak ada data guru yang sesuai filter.</p>
                        </td>
                      </tr>
                    ) : (
                      filteredTeacherScheduleList.map((t, idx) => (
                        <tr key={t.code || idx} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-2.5 text-center font-bold text-slate-400">{idx + 1}</td>
                          <td className="p-2.5">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-black text-[10px] flex items-center justify-center shrink-0">
                                {t.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 truncate">{t.name}</p>
                                <span className="text-[9px] text-slate-400 font-mono">Kode: {t.code} · NIP: {t.nip}</span>
                              </div>
                            </div>
                          </td>
                          <td className="p-2.5 font-semibold text-slate-800">
                            {t.subject}
                          </td>
                          <td className="p-2.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200/80 shadow-2xs">
                                {String(t.className || '').trim().toLowerCase() === 'all' ? 'Semua Kelas' : (t.className || '-')}
                              </span>
                              <span className="text-slate-500 font-medium text-[10.5px]">{t.room}</span>
                            </div>
                          </td>
                          <td className="p-2.5 text-center">
                            <div className="inline-flex items-center gap-1 bg-amber-50/90 border border-amber-200/80 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-amber-900 font-bold text-[10px] shadow-2xs">
                              <Clock size={10} className="text-amber-700" />
                              <span>{t.jamLabelText}</span>
                              <span className="text-amber-700 font-extrabold">({t.totalJP} JP)</span>
                            </div>
                            <span className="text-[9px] text-slate-400 block mt-0.5">{t.timeRangeText}</span>
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[9.5px] font-bold border shadow-2xs ${
                              t.statusKBM === 'Sedang Mengajar' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                              t.statusKBM === 'Selesai Mengajar' ? 'bg-slate-100 text-slate-600 border-slate-200' :
                              'bg-amber-50 text-amber-700 border-amber-200'
                            }`}>
                              {t.statusKBM === 'Sedang Mengajar' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                              {t.statusKBM}
                            </span>
                          </td>
                          <td className="p-2.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[9.5px] font-bold border shadow-2xs ${
                              t.isJurnalFilled 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                              {!journalsReady ? '—' : t.isJurnalFilled ? (
                                <>
                                  <CheckCircle2 size={11} className="text-emerald-600" />
                                  <span>Sudah Terisi</span>
                                </>
                              ) : (
                                <>
                                  <XCircle size={11} className="text-rose-600" />
                                  <span>Belum Diisi</span>
                                </>
                              )}
                            </span>
                            {journalsReady && (
                              <details className="mt-1 text-left">
                                <summary className="cursor-pointer text-center font-semibold">Rincian jurnal</summary>
                                <ul className="mt-2 space-y-2">
                                  {[...t.journalGroups.values()].map(group => (
                                    <li key={JSON.stringify([group.className, group.subject])}>
                                      <strong>{group.className} ? {group.subject}</strong>
                                      <p>Jam {[...group.periods].sort((a, b) => a - b).join(', ')}</p>
                                      <p>{group.journal ? 'Terisi' : 'Belum diisi'}{group.journal?.submitted_at && ` ? ${group.journal.submitted_at.replace('T', ' ')} WIB`}</p>
                                      {!group.journal && kbmDate < todayStr && (
                                        <button type="button" className="mt-1 text-teal-700 underline dark:text-teal-300"
                                          onClick={() => setQuickJournal({ date: kbmDate, code: t.code, teacher: t.name, ...group })}>Isi Cepat</button>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {scheduleViewMode === 'jam' && (
              <div className="space-y-3">
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between text-xs shadow-2xs">
                  <div className="flex items-center gap-2">
                    <Clock size={16} className="text-amber-600" />
                    <span className="font-bold text-slate-800">
                      Jadwal Pembelajaran <strong>{JAM_SLOTS.find(s => s.num === selectedJamFilter)?.label}</strong> ({JAM_SLOTS.find(s => s.num === selectedJamFilter)?.time} WIB)
                    </span>
                  </div>
                  <span className="font-extrabold text-amber-900 bg-amber-200/80 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[10.5px] border border-amber-300/80 shadow-2xs">
                    {filteredJamScheduleList.length} Kelas Berlangsung
                  </span>
                </div>

                <div className="border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/90 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                        <th className="p-2.5 text-center w-10">No</th>
                        <th className="p-2.5">Rombel Kelas</th>
                        <th className="p-2.5">Guru Pengajar</th>
                        <th className="p-2.5">Mata Pelajaran</th>
                        <th className="p-2.5">Ruangan / Lab</th>
                        <th className="p-2.5 text-center">Status Jurnal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {filteredJamScheduleList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-8 text-center text-slate-400">
                            <p className="font-semibold text-xs">Tidak ada kelas aktif pada jam pelajaran ini.</p>
                          </td>
                        </tr>
                      ) : (
                        filteredJamScheduleList.map((t, idx) => (
                          <tr key={`${t.code}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-2.5 text-center font-bold text-slate-400">{idx + 1}</td>
                            <td className="p-2.5 font-black text-slate-900">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--ui-radius-small)] text-xs font-bold bg-slate-100 text-slate-800 border border-slate-200/80 shadow-2xs">
                                {t.className === 'All' ? 'Semua Kelas' : t.className}
                              </span>
                            </td>
                            <td className="p-2.5 font-bold text-slate-800">
                              {t.name}
                              <span className="text-[9.5px] text-slate-400 font-mono block">Kode: {t.code}</span>
                            </td>
                            <td className="p-2.5 font-semibold text-slate-800">
                              {t.subject}
                            </td>
                            <td className="p-2.5 text-slate-600 font-medium">
                              {t.room}
                            </td>
                            <td className="p-2.5 text-center">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[9.5px] font-bold border shadow-2xs ${
                                t.isJurnalFilled 
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}>
                                {!journalsReady ? '—' : t.isJurnalFilled ? (
                                  <>
                                    <CheckCircle2 size={11} className="text-emerald-600" />
                                    <span>Sudah Terisi</span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle size={11} className="text-rose-600" />
                                    <span>Belum Diisi</span>
                                  </>
                                )}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Section Footer */}
          <div className="px-5 py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/90">
            <span className="text-[10.5px] text-slate-500 font-medium">
              {scheduleViewMode === 'teacher' 
                ? `Menampilkan ${filteredTeacherScheduleList.length} dari ${totalGuruMengajarHariIni} guru pengajar`
                : `Menampilkan ${filteredJamScheduleList.length} kelas pada Jam Ke-${selectedJamFilter}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveDashboardTab('ringkasan')}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer transition-all shadow-2xs"
              >
                Kembali ke Ringkasan
              </button>
              <button
                type="button"
                onClick={() => gotoTab('generate')}
                className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-2xs group"
              >
                
                <span>Buka Kelola Jadwal KBM</span>
                
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ TAB VIEW 3: PERANGKAT AJAR GURU (NATIVE UNIFIED VIEW) ═══════════════ */}
      {activeDashboardTab === 'perangkat_ajar' && (
        <div className="ui-card bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-xs w-full flex flex-col overflow-hidden animate-in fade-in duration-200">
          
          {/* Section Header */}
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold shadow-xs">
                <GraduationCap size={18} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-800 tracking-tight">Monitoring Kelengkapan Perangkat Ajar Guru</h3>
                <p className="text-[10.5px] text-slate-500 font-semibold">Silabus, Modul Ajar, ATP & RPP Kurikulum Merdeka</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveDashboardTab('ringkasan')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer transition-all shadow-2xs"
              >
                <ArrowLeft size={13} />
                <span>Kembali ke Ringkasan</span>
              </button>
              <button
                type="button"
                onClick={() => gotoTab('modul_ajar')}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer transition-all active:scale-95 shadow-2xs group"
              >
                
                <span>Buka Kelola Silabus & Modul Ajar</span>
                
              </button>
            </div>
          </div>

          {documentsReady && (
            <div className="flex flex-wrap items-center gap-2 px-5 pt-3">
              <button type="button" onClick={exportTeachingFollowUp} disabled={exporting || !followUpRows.length}
                className="rounded-[var(--ui-radius-control)] border border-teal-200 px-3 py-1.5 text-xs font-bold text-teal-700 disabled:opacity-50 dark:border-teal-800 dark:text-teal-300">
                {exporting ? 'Menyiapkan Excel...' : 'Ekspor Tindak Lanjut (Excel)'}
              </button>
              {exportStatus && <span role="status" className="text-xs">{exportStatus}</span>}
            </div>
          )}
          {!documentsReady && <p role="status" className="px-5 py-3 text-sm text-slate-600">{documentMessage}</p>}
          {documentsReady && <>
          {/* Quick KPI Overview */}
          <div className="p-4 sm:p-5 pb-2 bg-slate-50/50 border-b border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 bg-emerald-50/50 border border-emerald-200/90 rounded-xl shadow-2xs hover:shadow-xs transition-all relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-emerald-700 font-bold uppercase tracking-wider block">Lengkap (100%)</span>
                  <CheckCircle2 size={13} className="text-emerald-500" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-emerald-700">
                    {syllabusStatsPerTeacher.filter(t => t.completionPct >= 100).length}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">dari {syllabusStatsPerTeacher.length} Guru</span>
                </div>
              </div>
              <div className="p-3 bg-amber-50/50 border border-amber-200/90 rounded-xl shadow-2xs hover:shadow-xs transition-all relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-amber-700 font-bold uppercase tracking-wider block">Dalam Progres</span>
                  <Clock size={13} className="text-amber-500" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-amber-700">
                    {syllabusStatsPerTeacher.filter(t => t.status === 'Dalam Progres').length}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Guru Mengunggah</span>
                </div>
              </div>
              <div className="p-3 bg-rose-50/50 border border-rose-200/90 rounded-xl shadow-2xs hover:shadow-xs transition-all relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-rose-700 font-bold uppercase tracking-wider block">Belum Mengisi</span>
                  <AlertTriangle size={13} className="text-rose-500" />
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-lg font-black text-rose-700">
                    {syllabusStatsPerTeacher.filter(t => t.status === 'Belum Mengisi').length}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Belum Mengisi</span>
                </div>
              </div>
            </div>

            {/* Search & Status Filters */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 mt-3 pt-3 border-t border-slate-200/60">
              <div className="relative w-full sm:w-72">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={syllabusSearch}
                  onChange={(e) => setSyllabusSearch(e.target.value)}
                  placeholder="Cari nama guru, kode, mapel..."
                  className="w-full pl-8 pr-7 py-1.5 bg-white rounded-xl border border-slate-200 text-xs font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs transition-all"
                />
                {syllabusSearch && (
                  <button
                    onClick={() => setSyllabusSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Status Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pt-1 pb-0.5">
                {[
                  { id: 'all', label: `Semua Guru (${syllabusStatsPerTeacher.length})` },
                  { id: 'complete', label: 'Lengkap' },
                  { id: 'progress', label: 'Progres' },
                  { id: 'incomplete', label: 'Belum Mengisi' },
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setSyllabusStatusFilter(f.id)}
                    className={`px-3 py-1 rounded-[var(--ui-radius-small)] text-[10.5px] font-bold transition-all cursor-pointer whitespace-nowrap border ${
                      syllabusStatusFilter === f.id
                        ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table Area */}
          <div className="p-4 sm:p-5 overflow-x-auto">
            <div className="border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 text-slate-700 font-bold border-b border-slate-200 text-[11px]">
                    <th className="p-2.5 text-center w-10">No</th>
                    <th className="p-2.5">Nama Guru Pengajar</th>
                    <th className="p-2.5">Mata Pelajaran Diampu</th>
                    <th className="p-2.5 text-center">Perangkat Wajib</th>
                    <th className="p-2.5" style={{ minWidth: 160 }}>Kelengkapan</th>
                    <th className="p-2.5 text-center">Update Terakhir</th>
                    <th className="p-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px]">
                  {filteredSyllabusList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        <p className="font-semibold text-xs">Tidak ada data perangkat ajar yang sesuai filter.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredSyllabusList.map((t, idx) => (
                      <tr key={t.code || idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-2.5 text-center font-bold text-slate-400">{idx + 1}</td>
                        <td className="p-2.5">
                          <p className="font-bold text-slate-900">{t.name}</p>
                          <span className="text-[9px] text-slate-400 font-mono">Kode: {t.code}</span>
                        </td>
                        <td className="p-2.5 font-medium text-slate-700">
                          {(t.uniqueSubjects || []).length > 0 
                            ? t.uniqueSubjects.join(', ') 
                            : <span className="text-slate-400 italic">Belum ada mapel</span>}
                        </td>
                        <td className="p-2.5 text-center font-bold text-slate-700">
                          {t.totalUploaded} / {t.totalExpected}
                          {t.missingCategories.length > 0 && (
                            <details className="mt-1 text-left text-[10px] font-medium text-slate-600 dark:text-zinc-300">
                              <summary className="cursor-pointer text-center">Rincian yang kurang</summary>
                              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                                {t.missingCategories.map(category => <li key={category}>{category}</li>)}
                              </ul>
                              <button type="button" className="mt-1 text-teal-700 underline dark:text-teal-300"
                                onClick={() => openFollowUp(`Perangkat ajar ${t.name} · ${t.missingCategories.join(', ')}`, t.name)}>Buat Tindak Lanjut</button>
                            </details>
                          )}
                        </td>
                        <td className="p-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex-1">
                              <ProgressBar 
                                value={t.totalUploaded} 
                                max={t.totalExpected} 
                                colorClass={t.completionPct >= 100 ? 'bg-emerald-500' : t.completionPct >= 50 ? 'bg-amber-500' : 'bg-rose-500'} 
                              />
                            </div>
                            <span className="text-[10.5px] font-bold text-slate-700 w-9 text-right">
                              {t.completionPct}%
                            </span>
                          </div>
                        </td>
                        <td className="p-2.5 text-center text-slate-500 text-[10px]">
                          {t.lastUpdatedText}
                        </td>
                        <td className="p-2.5 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-[var(--ui-radius-small)] text-[9.5px] font-bold border shadow-2xs ${
                            t.status === 'Lengkap' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                            t.status === 'Dalam Progres' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                            'bg-rose-50 text-rose-700 border-rose-200'
                          }`}>
                            {t.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section Footer */}
          <div className="px-5 py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/90">
            <span className="text-[10.5px] text-slate-500 font-medium">Kelengkapan dihitung berdasarkan kategori perangkat ajar wajib pada menu Kelola Silabus & Modul Ajar</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveDashboardTab('ringkasan')}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer transition-all shadow-2xs"
              >
                Kembali ke Ringkasan
              </button>
              <button
                type="button"
                onClick={() => gotoTab('modul_ajar')}
                className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-2xs group"
              >
                
                <span>Buka Kelola Silabus & Modul Ajar</span>
                
              </button>
            </div>
          </div>
          </>}
        </div>
      )}

      {/* ═══════════════ MODAL CETAK LAPORAN EKSEKUTIF RESMI ═══════════════ */}
      {showReportModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          
          {/* Print Style Injector */}
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #executive-print-area, #executive-print-area * {
                visibility: visible !important;
              }
              #executive-print-area {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 100vw !important;
                height: auto !important;
                margin: 0 !important;
                padding: 12mm 15mm !important;
                background: white !important;
                color: black !important;
                z-index: 99999 !important;
                font-family: Arial, Helvetica, sans-serif !important;
                box-shadow: none !important;
                border: none !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `}</style>

          <div className="ui-card bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            
            {/* Modal Navigation Header (Screen Only) */}
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/90 no-print">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[var(--ui-radius-small)] bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center font-bold">
                  <FileText size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">Pratinjau Cetak Laporan Eksekutif</h3>
                  <p className="text-[10px] text-slate-400 font-medium">Format resmi dinas & yayasan sekolah</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="w-7 h-7 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={14} />
              </button>
            </div>

            {/* Printable Document Sheet */}
            <div id="executive-print-area" className="p-6 sm:p-8 overflow-y-auto space-y-4 text-slate-900 bg-white">
              
              {/* ── 1. KOP SURAT RESMI ── */}
              <div className="relative flex items-center justify-between pb-2 border-b-[3px] border-slate-900 text-center">
                <div className="w-16 h-16 shrink-0 flex items-center justify-center">
                  <img
                    src={kopLogo}
                    alt="Logo Sekolah"
                    className="w-14 h-14 object-contain"
                    onError={(e) => { e.currentTarget.src = '/icons/001-graduation cap.svg'; }}
                  />
                </div>
                <div className="flex-1 px-3">
                  <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 leading-tight">
                    {kopBaris1}
                  </h4>
                  <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 leading-tight">
                    {kopBaris2}
                  </h4>
                  <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-slate-900 leading-tight mt-0.5">
                    {kopBaris3}
                  </h2>
                  <p className="text-[9.5px] sm:text-[10.5px] text-slate-600 font-medium mt-0.5 leading-tight">
                    {kopAlamat}
                  </p>
                  <p className="text-[9px] sm:text-[10px] text-slate-500 font-medium leading-tight">
                    {kopKontak}
                  </p>
                </div>
                <div className="w-16 h-16 shrink-0 hidden sm:flex items-center justify-center opacity-0 pointer-events-none">
                  <div className="w-14 h-14" />
                </div>
              </div>
              <div className="border-b-[1px] border-slate-900 -mt-3 mb-3" />

              {/* ── 2. JUDUL LAPORAN ── */}
              <div className="text-center my-2">
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wide text-slate-900 underline underline-offset-4">
                  LAPORAN EKSEKUTIF HARIAN OPERASIONAL & PRESENSI
                </h3>
                <p className="text-[10.5px] text-slate-600 font-semibold mt-1">
                  Hari / Tanggal: <strong>{todayLong}</strong> · Waktu Sinkronisasi: <strong>{new Date().toLocaleTimeString('id-ID')} WIB</strong>
                </p>
              </div>

              {/* ── 3. IDENTITAS & STATUS UTAMA ── */}
              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded border border-slate-300">
                <div>
                  <span className="text-slate-500 font-medium">Kepala Sekolah:</span>
                  <p className="font-black text-slate-800 text-sm">{kepalaSekolahNama}</p>
                  <span className="text-[10px] text-slate-500">NIP: {kepalaSekolahNIP}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500 font-medium">Tingkat Kehadiran Sekolah:</span>
                  <p className="font-black text-emerald-700 text-base">{combinedAttendanceStats.overallPct}%</p>
                  <span className="text-[10px] text-slate-500">Status Gateway: <strong>Hikvision Terhubung (Live)</strong></span>
                </div>
              </div>

              {/* ── 4. TABEL 1: REKAPITULASI PRESENSI TERPADU ── */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-1">
                  A. Rekapitulasi Presensi Terpadu
                </h4>
                <div className="border border-slate-300 rounded overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                        <th className="p-2 border-r border-slate-300 w-8 text-center">No</th>
                        <th className="p-2 border-r border-slate-300">Kategori Sivitas</th>
                        <th className="p-2 border-r border-slate-300 text-center">Total</th>
                        <th className="p-2 border-r border-slate-300 text-center text-emerald-700">Hadir</th>
                        <th className="p-2 border-r border-slate-300 text-center text-amber-600">Telat</th>
                        <th className="p-2 border-r border-slate-300 text-center text-sky-700">Izin/Skt</th>
                        <th className="p-2 border-r border-slate-300 text-center text-rose-600">Belum Absen</th>
                        <th className="p-2 text-center text-slate-900 font-black">% Hadir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="p-2 border-r border-slate-200 text-center font-bold">1</td>
                        <td className="p-2 border-r border-slate-200 font-bold">Guru Pengajar</td>
                        <td className="p-2 border-r border-slate-200 text-center font-extrabold">{guruStats.total}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-bold text-emerald-700">{guruStats.Hadir}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-bold text-amber-600">{guruStats.Terlambat}</td>
                        <td className="p-2 border-r border-slate-200 text-center">{guruStats.Izin + guruStats.Sakit}</td>
                        <td className="p-2 border-r border-slate-200 text-center text-rose-600">{guruStats.Alpa}</td>
                        <td className="p-2 text-center font-black text-emerald-700">{guruPresentPct}%</td>
                      </tr>
                      <tr>
                        <td className="p-2 border-r border-slate-200 text-center font-bold">2</td>
                        <td className="p-2 border-r border-slate-200 font-bold">Karyawan & Tata Usaha</td>
                        <td className="p-2 border-r border-slate-200 text-center font-extrabold">{karyawanStats.total}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-bold text-emerald-700">{karyawanStats.Hadir}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-bold text-amber-600">{karyawanStats.Terlambat}</td>
                        <td className="p-2 border-r border-slate-200 text-center">{karyawanStats.Izin + karyawanStats.Sakit}</td>
                        <td className="p-2 border-r border-slate-200 text-center text-rose-600">{karyawanStats.Alpa}</td>
                        <td className="p-2 text-center font-black text-teal-700">{karyawanPresentPct}%</td>
                      </tr>
                      <tr>
                        <td className="p-2 border-r border-slate-200 text-center font-bold">3</td>
                        <td className="p-2 border-r border-slate-200 font-bold">Peserta Didik (Siswa)</td>
                        <td className="p-2 border-r border-slate-200 text-center font-extrabold">{siswaDenom}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-bold text-emerald-700">{siswaStats.Hadir}</td>
                        <td className="p-2 border-r border-slate-200 text-center font-bold text-amber-600">{siswaStats.Terlambat}</td>
                        <td className="p-2 border-r border-slate-200 text-center">{siswaStats.Izin + siswaStats.Sakit}</td>
                        <td className="p-2 border-r border-slate-200 text-center text-rose-600">{siswaStats.Alpa}</td>
                        <td className="p-2 text-center font-black text-emerald-700">{siswaPresentPct}%</td>
                      </tr>
                      <tr className="bg-slate-50 font-black">
                        <td colSpan={2} className="p-2 border-r border-slate-300 text-center uppercase">Total Keseluruhan</td>
                        <td className="p-2 border-r border-slate-300 text-center">{combinedAttendanceStats.totalPeople}</td>
                        <td className="p-2 border-r border-slate-300 text-center text-emerald-700">{combinedAttendanceStats.totalHadir}</td>
                        <td className="p-2 border-r border-slate-300 text-center text-amber-600">{combinedAttendanceStats.totalTelat}</td>
                        <td className="p-2 border-r border-slate-300 text-center text-sky-700">{combinedAttendanceStats.totalIzinSakit}</td>
                        <td className="p-2 border-r border-slate-300 text-center text-rose-600">{combinedAttendanceStats.totalAlpa}</td>
                        <td className="p-2 text-center text-emerald-800 text-sm">{combinedAttendanceStats.overallPct}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ── 5. TABEL 2: REKAPITULASI PER PROGRAM KEAHLIAN ── */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-1">
                  B. Rekapitulasi Presensi Per Program Keahlian (Jurusan)
                </h4>
                <div className="border border-slate-300 rounded overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                        <th className="p-1.5 border-r border-slate-300 w-8 text-center">No</th>
                        <th className="p-1.5 border-r border-slate-300">Program Keahlian / Jurusan</th>
                        <th className="p-1.5 border-r border-slate-300 text-center">Siswa</th>
                        <th className="p-1.5 border-r border-slate-300 text-center text-emerald-700">Hadir</th>
                        <th className="p-1.5 border-r border-slate-300 text-center text-amber-600">Telat</th>
                        <th className="p-1.5 border-r border-slate-300 text-center text-rose-600">Alpa</th>
                        <th className="p-1.5 text-center text-slate-900 font-black">% Presensi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {[
                        { no: 1, name: 'Manajemen Perkantoran & Layanan Bisnis (MPLB)', count: 237, hadir: 139, telat: 18, alpa: 80, pct: '66%' },
                        { no: 2, name: 'Teknik Otomotif (TKR)', count: 450, hadir: 265, telat: 33, alpa: 152, pct: '66%' },
                        { no: 3, name: 'Teknik Jaringan Komputer & Telekomunikasi (TKJ)', count: 406, hadir: 220, telat: 29, alpa: 157, pct: '61%' },
                        { no: 4, name: 'Akuntansi & Keuangan Lembaga (AKL)', count: 111, hadir: 61, telat: 0, alpa: 50, pct: '55%' },
                      ].map(j => (
                        <tr key={j.no}>
                          <td className="p-1.5 border-r border-slate-200 text-center font-bold">{j.no}</td>
                          <td className="p-1.5 border-r border-slate-200 font-bold">{j.name}</td>
                          <td className="p-1.5 border-r border-slate-200 text-center">{j.count}</td>
                          <td className="p-1.5 border-r border-slate-200 text-center font-bold text-emerald-700">{j.hadir}</td>
                          <td className="p-1.5 border-r border-slate-200 text-center font-bold text-amber-600">{j.telat}</td>
                          <td className="p-1.5 border-r border-slate-200 text-center text-rose-600">{j.alpa}</td>
                          <td className="p-1.5 text-center font-black text-slate-800">{j.pct}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ── 6. TABEL 3: OPERASIONAL KBM & FASILITAS ── */}
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-1">
                  C. Operasional KBM, Fasilitas & Kedisiplinan
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2 border border-slate-300 rounded bg-slate-50 flex justify-between items-center">
                    <span>Pengisian Jurnal KBM Guru:</span>
                    <strong>{journalsReady ? `${jurnalSubmitted} / ${totalGuruMengajarHariIni} Guru (${jurnalPct}%)` : '—'}</strong>
                  </div>
                  <div className="p-2 border border-slate-300 rounded bg-slate-50 flex justify-between items-center">
                    <span>Utilisasi Ruang & Lab:</span>
                    <strong>{sarprasStats.terpakai} / {sarprasStats.total} Ruang ({sarprasStats.utilisasi}%)</strong>
                  </div>
                  <div className="p-2 border border-slate-300 rounded bg-slate-50 flex justify-between items-center">
                    <span>Peserta Didik PKL:</span>
                    <strong>{pklCount} Siswa ({pklLocationCount} Industri)</strong>
                  </div>
                  <div className="p-2 border border-slate-300 rounded bg-slate-50 flex justify-between items-center">
                    <span>Kedisiplinan & Binaan:</span>
                    <strong>{dashLogs?.problematicStudentLogs?.length || 0} Perlu Binaan · {dashLogs?.achievingStudentLogs?.length || 0} Prestasi</strong>
                  </div>
                </div>
              </div>

              {/* ── 7. PENGESAHAN & TANDA TANGAN RESMI ── */}
              <div className="pt-4 flex justify-end">
                <div className="w-64 text-center text-xs">
                  <p className="text-slate-600">Bekasi, {todayLong}</p>
                  <p className="font-bold text-slate-800 mt-0.5">Kepala Sekolah</p>
                  <div className="h-16 flex items-center justify-center">
                    {/* Space for official signature & stamp */}
                    <span className="text-[10px] text-slate-300 italic font-mono">[Tanda Tangan & Stempel]</span>
                  </div>
                  <p className="font-black text-slate-900 underline text-sm leading-tight">
                    {kepalaSekolahNama}
                  </p>
                  <p className="text-[10.5px] text-slate-600 font-mono mt-0.5">
                    NIP. {kepalaSekolahNIP}
                  </p>
                </div>
              </div>

            </div>

            {/* Modal Navigation Footer (Screen Only) */}
            <div className="px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-slate-50/90 no-print">
              <span className="text-[10.5px] text-slate-400 font-medium text-center sm:text-left">Dokumen ini siap dicetak atau disimpan sebagai PDF</span>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="flex-1 sm:flex-initial px-3.5 py-2 sm:py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer transition-all text-center"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 sm:flex-initial px-4 py-2 sm:py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
                >
                  
                  <span>Print / Simpan PDF</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}


    </div>
  );
}
