import { useEffect, useState } from 'react';
import {
  buildAttendanceAnalytics,
  dateRangePdfTable,
  fetchAttendanceMatrix,
  selectedDateRange,
} from '../../utils/monthlyAttendancePdf.mjs';
import { getSchoolDate } from '../../utils/schoolDate.js';
import { Printer } from '../ui/publicIconComponents.js';
import { CustomSelect } from '../CustomSelect.jsx';

const GROUPS = [
  { value: 'siswa', label: 'Siswa' },
  { value: 'guru', label: 'Guru' },
  { value: 'karyawan', label: 'Karyawan' },
];

const formatPercent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 1 });
const formatCount = new Intl.NumberFormat('id-ID');

function AttendanceMetrics({ sessionId, type, startDate, endDate }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!sessionId) return;
    const controller = new AbortController();
    async function load() {
      try {
        const { dates, months } = selectedDateRange(startDate, endDate);
        const matrix = await fetchAttendanceMatrix({
          ...months[0], type, sessionId, signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const table = dateRangePdfTable([matrix], dates);
        setResult({ analytics: buildAttendanceAnalytics([table]) });
      } catch {
        if (!controller.signal.aborted) setResult({ error: true });
      }
    }
    load();
    return () => controller.abort();
  }, [sessionId, type, startDate, endDate, attempt]);

  if (!sessionId) return <p role="status">Sesi diperlukan untuk memuat ringkasan kehadiran.</p>;
  if (!result) return <p role="status">Memuat ringkasan kehadiran…</p>;
  if (result.error) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p role="status">Ringkasan kehadiran gagal dimuat.</p>
        <button
          type="button"
          className="rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-1 font-bold dark:border-zinc-700"
          onClick={() => {
            setResult(null);
            setAttempt(attempt + 1);
          }}
        >
          Coba lagi
        </button>
      </div>
    );
  }

  const stats = result.analytics;
  if (!stats.totalEffective) return <p role="status">Belum ada data kehadiran pada periode ini.</p>;

  const metrics = [
    ['Kehadiran', stats.overallAttendancePct, `${formatCount.format(stats.totalHadir)} dari ${formatCount.format(stats.totalEffective)} hari-orang`],
    ['Tepat waktu', stats.totalHadir ? stats.overallOnTimePct : null, 'Dari total hadir'],
    ['Terlambat', stats.totalHadir ? stats.overallLatePct : null, 'Dari total hadir'],
    ['Izin / sakit', stats.overallIzinSakitPct, 'Dari hari efektif'],
    ['Alpa', stats.overallAlpaPct, 'Dari hari efektif'],
  ];

  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {metrics.map(([label, percentage, detail]) => (
        <div key={label} className="rounded-[var(--ui-radius-control)] border border-slate-200/80 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-800">
          <dt className="font-semibold">{label}</dt>
          <dd className="text-xl font-black tabular-nums text-slate-900 dark:text-white">
            {percentage === null ? '—' : formatPercent.format(percentage / 100)}
          </dd>
          <dd className="text-xs">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function KepsekAttendanceSummary({ sessionId, onOpenReport }) {
  const today = getSchoolDate();
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [type, setType] = useState('siswa');
  const startDate = `${month}-01`;
  const [year, monthNumber] = month.split('-').map(Number);
  const endDate = month === currentMonth
    ? today
    : new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);

  return (
    <section aria-labelledby="kepsek-attendance-heading" className="space-y-3 rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-4 text-sm text-slate-600 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="kepsek-attendance-heading" className="font-black text-slate-900 dark:text-white">
          Ringkasan Analitik &amp; Persentase Kehadiran
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-32">
            <CustomSelect options={GROUPS} value={type} onChange={setType} ariaLabel="Kelompok kehadiran" />
          </div>
          <input
            type="month"
            aria-label="Bulan kehadiran"
            value={month}
            min="1900-01"
            max={currentMonth}
            onChange={(event) => {
              const value = event.target.value;
              if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= '1900-01' && value <= currentMonth) setMonth(value);
            }}
            className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          {typeof onOpenReport === 'function' && (
            <button
              type="button"
              onClick={() => onOpenReport(type)}
              className="inline-flex items-center gap-1.5 rounded-[var(--ui-radius-control)] bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs transition-colors border-none cursor-pointer active:scale-95"
              title="Buka & cetak rekap absensi bulanan lengkap"
            >
              <Printer size={13} />
              <span>Rekap / Cetak</span>
            </button>
          )}
        </div>
      </div>
      <AttendanceMetrics
        key={`${type}-${startDate}-${endDate}`}
        sessionId={sessionId}
        type={type}
        startDate={startDate}
        endDate={endDate}
      />
    </section>
  );
}
