import { useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '../CustomSelect.jsx';
import { buildKbmTeacherSchedule, fetchKbmJournals, getKbmPeriodDates, getKbmSlots, getKbmWeekday, requestKbm, selectKbmScheduleVersion } from '../../utils/principalKbmJournals.js';

const statuses = [
  { value: 'all', label: 'Semua status' },
  { value: 'filled', label: 'Terisi' },
  { value: 'missing', label: 'Belum diisi' },
  { value: 'unmatched', label: 'Belum cocok dengan jadwal' },
];
const controlClass = 'rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900';
const pageSize = 20;

export default function KepsekJournalPeriod({ sessionId, today, teachers, schedule, timeSlots, academicCalendar, calendarCategories, onQuickFill, onFollowUp, journalRevision }) {
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [request, setRequest] = useState(null);
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [validation, setValidation] = useState('');
  const [exportState, setExportState] = useState('');

  useEffect(() => {
    if (!request || !sessionId) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ start: request.start, end: request.end });
    Promise.all([
      fetchKbmJournals({ start: request.start, end: request.end, sessionId, signal: controller.signal }),
      requestKbm(`versi-jadwal?${params}`, sessionId, { signal: controller.signal }),
    ])
      .then(([journals, versions]) => { if (!controller.signal.aborted) setResult({ request, journals, versions }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ request, error: true }); });
    return () => controller.abort();
  }, [request, sessionId, journalRevision]);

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
      const version = selectKbmScheduleVersion(activeResult.versions, date);
      const slots = getKbmSlots((version?.timeSlots ?? timeSlots)?.[getKbmWeekday(date)]);
      return buildKbmTeacherSchedule({
        teachers, schedule: version?.schedule ?? schedule, slots, journals: byDate.get(date),
        kbmDate: date, academicCalendar, calendarCategories,
      }).flatMap(teacher => [...teacher.journalGroups.values()].map(group => ({
        ...group, date, code: teacher.code, teacher: teacher.name,
      })));
    });
  }, [activeResult, academicCalendar, calendarCategories, schedule, teachers, timeSlots]);
  const filled = rows.filter(row => row.journal).length;
  const matchedIds = new Set(rows.map(row => row.journal?.id).filter(id => id != null));
  const unmatched = (activeResult?.journals || []).filter(journal => !matchedIds.has(journal.id)).map(journal => ({
    unmatched: true, journal, date: journal.tanggal, code: journal.teacher_code,
    teacher: journal.teacher_name || journal.teacher_code, className: journal.kelas,
    subject: journal.mapel, periods: [journal.jam_ke],
  }));
  const rowStatus = row => row.unmatched ? 'Belum cocok dengan jadwal' : row.journal ? 'Terisi' : 'Belum diisi';
  const needle = query.trim().toLowerCase();
  const filtered = (status === 'unmatched' ? unmatched : rows).filter(row =>
    (status === 'all' || status === 'unmatched' || Boolean(row.journal) === (status === 'filled'))
    && (!needle || `${row.teacher} ${row.className} ${row.subject}`.toLowerCase().includes(needle))
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  const rowValues = row => [row.date, row.teacher, row.className, row.subject,
    [...row.periods].sort((a, b) => a - b).join(', '), rowStatus(row),
    row.journal?.submitted_at?.replace('T', ' ') || '—'];
  const columns = ['Tanggal', 'Guru', 'Kelas', 'Mata Pelajaran', 'Jam', 'Status', 'Waktu Pengisian (WIB)'];

  async function exportPeriod() {
    setExportState('Menyiapkan Excel…');
    try {
      const [excel, saver] = await Promise.all([import('exceljs'), import('file-saver')]);
      const workbook = new (excel.default || excel).Workbook();
      const sheet = workbook.addWorksheet('Rekap Jurnal KBM');
      sheet.addRow(columns);
      sheet.getRow(1).font = { bold: true };
      sheet.columns.forEach(column => { column.width = 24; });
      filtered.forEach(row => sheet.addRow(rowValues(row)));
      const saveAs = saver.saveAs || saver.default?.saveAs || saver.default;
      saveAs(new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `Jurnal-KBM-${request.start}-${request.end}.xlsx`);
      setExportState(`${filtered.length} baris diekspor.`);
    } catch {
      setExportState('Ekspor gagal. Silakan coba lagi.');
    }
  }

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
        <button type="submit" disabled={!sessionId} className="rounded-[var(--ui-radius-control)] bg-amber-600 px-3 py-1.5 font-bold text-white disabled:opacity-60">Tampilkan Rekap</button>
      </form>
      {validation && <p className="mt-2 text-rose-700" role="alert">{validation}</p>}
      {request && !activeResult && <p className="mt-3" role="status">Memuat jurnal periode…</p>}
      {activeResult?.error && <p className="mt-3" role="alert">Data jurnal gagal dimuat. Coba tampilkan ulang.</p>}
      {activeResult?.journals && (
        <>
          <p className="mt-3 font-semibold" role="status">
            {request.start} s.d. {request.end} · {rows.length} sesi · {filled} terisi · {rows.length - filled} belum diisi · {unmatched.length} jurnal belum cocok
          </p>
          {!selectKbmScheduleVersion(activeResult.versions, request.start) && (
            <p className="mt-1 text-slate-500 dark:text-zinc-400">Tanggal sebelum versi pertama memakai jadwal reguler yang tersedia sekarang.</p>
          )}
          <div className="my-3 flex flex-wrap gap-2">
            <div className="w-40">
              <CustomSelect ariaLabel="Status jurnal periode" searchable={false} options={statuses} value={status} onChange={value => { setStatus(value); setPage(1); }} />
            </div>
            <input type="search" aria-label="Cari jurnal periode" placeholder="Cari guru, kelas, atau mapel" className={controlClass} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
            <button type="button" className={controlClass} disabled={!filtered.length || exportState === 'Menyiapkan Excel…'} onClick={exportPeriod}>Ekspor Rekap Jurnal (Excel)</button>
            {exportState && <span role="status">{exportState}</span>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead className="bg-slate-50 dark:bg-zinc-800">
                <tr>{[...columns, 'Tindakan'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr>
              </thead>
              <tbody>
                {filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(row => (
                  <tr key={row.unmatched ? `unmatched-${row.journal.id}` : JSON.stringify([row.date, row.code, row.className, row.subject])} className="border-b border-slate-100 dark:border-zinc-800">
                    {rowValues(row).map((value, index) => <td key={index} className="p-2">{value}</td>)}
                    <td className="space-y-1 p-2">
                      {!row.journal && row.date < today && <button type="button" className={controlClass} onClick={() => onQuickFill(row)}>Isi Cepat</button>}
                      {(row.unmatched || !row.journal) && <button type="button" className={controlClass} onClick={() => onFollowUp(`Jurnal ${row.date} · ${row.teacher} · ${row.className} · ${row.subject}`, row.teacher)}>Tindak Lanjut</button>}
                    </td>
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
