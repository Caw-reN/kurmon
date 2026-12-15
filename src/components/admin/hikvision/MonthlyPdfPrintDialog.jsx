import React, { useState } from 'react';
import { UISelect } from '../../ui.jsx';
import { useDataStore } from '../../../store/useDataStore.js';
import { downloadMonthlyAttendancePdf, selectedMonths } from '../../../utils/monthlyAttendancePdf.mjs';

export default function MonthlyPdfPrintDialog({ type, filter, authToken, search = '', className = 'all', onClose, onError }) {
  const current = `${filter.year}-${String(filter.month).padStart(2, '0')}`;
  const [startMonth, setStartMonth] = useState(current);
  const [endMonth, setEndMonth] = useState(current);
  const [paperSize, setPaperSize] = useState('F4');
  const [busy, setBusy] = useState(false);
  const label = type === 'siswa' ? 'Siswa' : type === 'guru' ? 'Guru' : 'Karyawan';
  const download = async () => {
    try {
      selectedMonths(startMonth, endMonth);
      setBusy(true);
      const store = useDataStore.getState();
      await downloadMonthlyAttendancePdf({
        type, authToken, className, search, startMonth, endMonth, paperSize,
        settings: { ...(store.appSettings || {}), schoolProfile: store.schoolProfile || store.appSettings?.schoolProfile },
      });
      onClose();
    } catch (error) {
      onError?.(error.message || 'Gagal membuat PDF.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={`Unduh rekap absensi ${label}`}>
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 p-4">
          <div><h3 className="text-xs font-black uppercase tracking-wider text-slate-900">Rekap Kehadiran {label}</h3><p className="mt-1 text-[11px] text-slate-500">Satu format bulanan, digabung menjadi satu PDF.</p></div>
          <button type="button" onClick={onClose} className="text-slate-500" aria-label="Tutup">×</button>
        </div>
        <div className="space-y-3 p-4 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <label className="font-bold text-slate-700">Dari bulan<input type="month" value={startMonth} onChange={event => setStartMonth(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2" /></label>
            <label className="font-bold text-slate-700">Sampai bulan<input type="month" value={endMonth} onChange={event => setEndMonth(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2" /></label>
          </div>
          <p className="text-[11px] text-slate-600">Pilih 1–6 bulan. Setiap bulan dimulai di halaman baru; bulan yang panjang dapat berlanjut ke halaman berikutnya.</p>
          <label className="block font-bold text-slate-700">Ukuran PDF
            <UISelect value={paperSize} onChange={event => setPaperSize(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2">
              <option value="F4">F4/Folio landscape</option><option value="A4">A4 landscape</option>
            </UISelect>
          </label>
          <p className="text-[11px] text-slate-600">Kop disusun otomatis dari identitas sekolah. PDF langsung diunduh tanpa memilih jenis laporan lain.</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold">Batal</button>
          <button type="button" onClick={download} disabled={busy} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Membuat PDF...' : 'Unduh 1 PDF'}</button>
        </div>
      </div>
    </div>
  );
}
