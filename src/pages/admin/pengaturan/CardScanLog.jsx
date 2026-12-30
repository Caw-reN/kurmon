import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from '../../../components/ui/publicIconComponents.js';

const formatTime = (value) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Riwayat scan kartu pelajar untuk petugas: siapa, kapan, dari perangkat apa, dan sudah berapa kali. */
export default function CardScanLog() {
  const [query, setQuery] = useState('');
  const [data, setData] = useState({ scans: [], stats: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (search) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/student/card-scans?q=${encodeURIComponent(search)}`);
      const next = await res.json().catch(() => ({}));
      if (!res.ok || !next.ok) throw new Error(next.error || 'Riwayat scan belum bisa dimuat.');
      setData(next);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => load(query.trim()), query ? 350 : 0);
    return () => window.clearTimeout(id);
  }, [query, load]);

  const { stats = {} } = data;
  return (
    <section aria-label="Riwayat scan kartu" className="ui-card bg-white rounded-[var(--ui-radius-card)] border border-slate-200/80 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          <b className="text-slate-900">{stats.today || 0}</b> scan hari ini, <b className="text-slate-900">{stats.total || 0}</b> dalam setahun dari <b className="text-slate-900">{stats.students || 0}</b> siswa
        </p>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-64">
            <span className="sr-only">Cari nama atau NIS</span>
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama atau NIS" maxLength={80} className="h-10 w-full rounded-[var(--ui-radius-control)] border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm" />
          </label>
          <button type="button" onClick={() => load(query.trim())} disabled={loading} aria-label="Muat ulang riwayat" title="Muat ulang" className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--ui-radius-control)] border border-slate-200 bg-white text-slate-600 cursor-pointer">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error ? <p role="alert" className="text-sm font-semibold text-rose-600">{error}</p>
        : data.scans.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">{loading ? 'Memuat riwayat…' : query ? 'Tidak ada scan yang cocok.' : 'Belum ada kartu yang di-scan.'}</p>
          : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead><tr className="text-xs text-slate-500">{['Waktu', 'Siswa', 'Lewat', 'Perangkat', 'Total scan'].map((title) => <th key={title} className="px-2 py-2 font-semibold">{title}</th>)}</tr></thead>
                <tbody>
                  {data.scans.map((scan) => (
                    <tr key={scan.id} className="border-t border-slate-100 align-top">
                      <td className="whitespace-nowrap px-2 py-2.5 tabular-nums text-slate-600">{formatTime(scan.at)}</td>
                      <td className="px-2 py-2.5"><b className="block font-semibold text-slate-900">{scan.name || scan.nis}</b><span className="text-xs text-slate-500">{scan.nis}{scan.kelas ? `, ${scan.kelas}` : ''}</span></td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-slate-700">{scan.kind === 'live' ? 'QR digital' : 'Kartu fisik'}</td>
                      <td className="px-2 py-2.5 text-slate-700">{scan.device}</td>
                      <td className="px-2 py-2.5 font-semibold tabular-nums text-slate-900">{scan.total} kali</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.scans.length === 200 && <p className="px-2 pt-3 text-xs text-slate-500">Menampilkan 200 scan terbaru. Cari nama untuk melihat yang lebih lama.</p>}
            </div>
          )}
    </section>
  );
}
