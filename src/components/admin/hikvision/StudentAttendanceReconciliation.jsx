import { useMemo, useState } from 'react';
import { findIncompleteFingerprintDays } from '../../../utils/attendanceReconciliation.js';

const PAGE_SIZE = 10;
const localDate = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' });

export default function StudentAttendanceReconciliation({ students, days, period, loadedAt, loading, onReview }) {
  const [missing, setMissing] = useState('all');
  const [page, setPage] = useState(1);
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const cases = useMemo(() => loadedAt ? findIncompleteFingerprintDays(students, days, period, today) : [],
    [students, days, period, today, loadedAt]);
  const matching = cases.filter(({ timeIn, timeOut }) => missing === 'all' || (missing === 'in' ? !timeIn : !timeOut));
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = matching.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <details className="ui-card min-w-0 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-slate-900">
        Rekonsiliasi fingerprint
        {loadedAt && !loading && <span className="ml-2 font-normal text-slate-600">{cases.length} catatan belum lengkap</span>}
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-600">Mencari tap fingerprint dengan salah satu jam kosong pada hari sekolah yang sudah lewat, sesuai filter matriks.</p>
        {loading ? <p role="status" className="text-sm">Memuat laporan…</p> : !loadedAt ? (
          <p className="text-sm text-slate-600">Laporan periode ini belum berhasil dimuat. Muat ulang matriks untuk memeriksa data.</p>
        ) : <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              Jenis temuan
              <select value={missing} onChange={event => { setMissing(event.target.value); setPage(1); }}
                className="rounded-[var(--ui-radius-control)] border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="all">Semua</option>
                <option value="in">Jam masuk kosong</option>
                <option value="out">Jam pulang kosong</option>
              </select>
            </label>
            <p className="text-xs text-slate-600">Laporan dimuat {new Date(loadedAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Jakarta' })} WIB</p>
          </div>
          {visible.length ? <ul className="divide-y divide-slate-200">
            {visible.map(({ student, day, date, timeIn, timeOut }) => (
              <li key={`${student.nis}-${date}`} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-4">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{student.name}</p>
                  <p className="break-words text-xs text-slate-600">{student.class_name} · NIS {student.nis} · {localDate.format(new Date(`${date}T00:00:00Z`))}</p>
                </div>
                <p className="text-sm tabular-nums">Masuk {timeIn || '—'} · Pulang {timeOut || '—'}</p>
                <button type="button" onClick={() => onReview(student, day)} className="justify-self-start rounded-[var(--ui-radius-control)] border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                  Lihat detail
                </button>
              </li>
            ))}
          </ul> : <p className="text-sm text-slate-600">Tidak ada catatan yang cocok dengan filter ini.</p>}
          {pages > 1 && <nav aria-label="Halaman rekonsiliasi" className="flex flex-wrap items-center gap-3 text-xs">
            <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="font-semibold disabled:opacity-50">Sebelumnya</button>
            <span>{currentPage} dari {pages}</span>
            <button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="font-semibold disabled:opacity-50">Berikutnya</button>
          </nav>}
        </>}
      </div>
    </details>
  );
}
