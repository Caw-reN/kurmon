import { useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '../CustomSelect.jsx';
import { buildKbmTeacherSchedule, fetchKbmJournals, getKbmPeriodDates, getKbmSlots } from '../../utils/principalKbmJournals.js';

const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' });
const statuses = [
  { value: 'all', label: 'Semua status' },
  { value: 'filled', label: 'Terisi' },
  { value: 'missing', label: 'Belum diisi' },
];
const controlClass = 'rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900';
const pageSize = 20;

export default function KepsekJournalPeriod({ authToken, today, teachers, schedule, timeSlots, academicCalendar, calendarCategories }) {
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [request, setRequest] = useState(null);
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [validation, setValidation] = useState('');

  useEffect(() => {
    if (!request || !authToken) return;
    const controller = new AbortController();
    fetchKbmJournals({ start: request.start, end: request.end, authToken, signal: controller.signal })
      .then(journals => { if (!controller.signal.aborted) setResult({ request, journals }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ request, error: true }); });
    return () => controller.abort();
  }, [request, authToken]);

  const activeResult = result?.request === request ? result : null;
  const rows = useMemo(() => {
    if (!activeResult?.journals) return [];
    const byDate = new Map();
    for (const journal of activeResult.journals) {
      const date = journal.tanggal;
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date).push(journal);
    }
    return activeResult.request.dates.flatMap(date => {
      const day = weekday.format(new Date(`${date}T12:00:00+07:00`));
      return buildKbmTeacherSchedule({
        teachers, schedule, slots: getKbmSlots(timeSlots?.[day]), journals: byDate.get(date),
        kbmDate: date, academicCalendar, calendarCategories,
      }).flatMap(teacher => [...teacher.journalGroups.values()].map(group => ({
        ...group, date, code: teacher.code, teacher: teacher.name,
      })));
    });
  }, [activeResult, academicCalendar, calendarCategories, schedule, teachers, timeSlots]);
  const filled = rows.filter(row => row.journal).length;
  const needle = query.trim().toLowerCase();
  const filtered = rows.filter(row =>
    (status === 'all' || Boolean(row.journal) === (status === 'filled'))
    && (!needle || `${row.teacher} ${row.className} ${row.subject}`.toLowerCase().includes(needle))
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  function showPeriod(event) {
    event.preventDefault();
    const dates = getKbmPeriodDates(start, end);
    if (!dates.length || end > today) {
      setValidation('Pilih rentang 1–31 hari dengan tanggal akhir paling lambat hari ini.');
      return;
    }
    setValidation('');
    setPage(1);
    setRequest({ start, end, dates });
  }

  return (
    <details className="mx-4 my-3 rounded-[var(--ui-radius-card)] border border-slate-200/80 p-3 text-xs shadow-2xs dark:border-zinc-700">
      <summary className="cursor-pointer font-bold">Rekap Jurnal per Periode</summary>
      <form onSubmit={showPeriod} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="grid gap-1">Tanggal mulai
          <input required type="date" value={start} max={today} onChange={event => setStart(event.target.value)} className={controlClass} />
        </label>
        <label className="grid gap-1">Tanggal akhir
          <input required type="date" value={end} max={today} onChange={event => setEnd(event.target.value)} className={controlClass} />
        </label>
        <button type="submit" disabled={!authToken} className="rounded-[var(--ui-radius-control)] bg-amber-600 px-3 py-1.5 font-bold text-white disabled:opacity-60">Tampilkan Rekap</button>
      </form>
      {validation && <p className="mt-2 text-rose-700" role="alert">{validation}</p>}
      {request && !activeResult && <p className="mt-3" role="status">Memuat jurnal periode…</p>}
      {activeResult?.error && <p className="mt-3" role="alert">Data jurnal gagal dimuat. Coba tampilkan ulang.</p>}
      {activeResult?.journals && (
        <>
          <p className="mt-3 font-semibold" role="status">
            {request.start} s.d. {request.end} · {rows.length} sesi · {filled} terisi · {rows.length - filled} belum diisi
          </p>
          <p className="mt-1 text-slate-500 dark:text-zinc-400">Sesi dihitung dari jadwal reguler yang tersimpan dan pengecualian kalender akademik pada tanggal terpilih.</p>
          <div className="my-3 flex flex-wrap gap-2">
            <div className="w-40">
              <CustomSelect ariaLabel="Status jurnal periode" searchable={false} options={statuses} value={status} onChange={value => { setStatus(value); setPage(1); }} />
            </div>
            <input type="search" aria-label="Cari jurnal periode" placeholder="Cari guru, kelas, atau mapel" className={controlClass} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead className="bg-slate-50 dark:bg-zinc-800">
                <tr>{['Tanggal', 'Guru', 'Kelas', 'Mata Pelajaran', 'Jam', 'Status', 'Waktu Pengisian (WIB)'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr>
              </thead>
              <tbody>
                {filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(row => (
                  <tr key={JSON.stringify([row.date, row.code, row.className, row.subject])} className="border-b border-slate-100 dark:border-zinc-800">
                    {[row.date, row.teacher, row.className, row.subject, [...row.periods].sort((a, b) => a - b).join(', '),
                      row.journal ? 'Terisi' : 'Belum diisi', row.journal?.submitted_at?.replace('T', ' ') || '—']
                      .map((value, index) => <td key={index} className="p-2">{value}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!filtered.length && <p className="p-2">Tidak ada sesi yang sesuai.</p>}
          {pageCount > 1 && (
            <div className="mt-2 flex items-center gap-2">
              <button type="button" className={controlClass} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button>
              <span>Halaman {currentPage} dari {pageCount}</span>
              <button type="button" className={controlClass} disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Berikutnya</button>
            </div>
          )}
        </>
      )}
    </details>
  );
}
