import React, { useState } from 'react';
import { UISelect } from '../../ui.jsx';
import { Calendar, Printer } from '../../ui/publicIconComponents.js';
import { printAttendanceQuickSummary } from '../../../utils/attendanceQuickPrint.mjs';

export default function AttendanceQuickPrint({ type, filter, sessionId, search, academicCalendar, calendarCategories, onError }) {
  const [mode, setMode] = useState('three_months');
  const [startMonth, setStartMonth] = useState(Math.max(1, Number(filter.month || 1) - 2));
  const [semester, setSemester] = useState('ganjil');
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const [weekStart, setWeekStart] = useState(today);
  const [weekEnd, setWeekEnd] = useState(today);
  const [printing, setPrinting] = useState(false);
  const [showFormatChoice, setShowFormatChoice] = useState(false);
  const [format, setFormat] = useState('summary');
  const [paperSize, setPaperSize] = useState('A4');

  const handlePrint = async () => {
    setShowFormatChoice(true);
  };

  const confirmPrint = async () => {
    let startDate;
    let endDate;
    if (mode === 'three_months') {
      startDate = `${filter.year}-${String(startMonth).padStart(2, '0')}-01`;
      endDate = new Date(Date.UTC(filter.year, startMonth + 2, 0)).toISOString().slice(0, 10);
    } else if (mode === 'semester') {
      startDate = `${filter.year}-${semester === 'ganjil' ? '07' : '01'}-01`;
      endDate = `${filter.year}-${semester === 'ganjil' ? '12-31' : '06-30'}`;
    } else {
      startDate = weekStart;
      endDate = weekEnd;
      const days = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000 + 1;
      if (!Number.isFinite(days) || days < 1 || days > 42) {
        onError?.('Rentang minggu harus antara 1 dan 42 hari.');
        return;
      }
    }
    setShowFormatChoice(false);
    setPrinting(true);
    try {
      await printAttendanceQuickSummary({
        type, sessionId, className: filter.class_name || 'all', search,
        startDate, endDate, academicCalendar, calendarCategories, format, paperSize
      });
    } catch (error) {
      onError?.(error.message);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="rounded-[var(--ui-radius-card)] border border-indigo-200/80 bg-indigo-50/50 p-3 space-y-3">
      <div className="flex items-center gap-2 text-indigo-950">
        <Calendar size={14} />
        <span className="text-[11px] font-black">Rekap Cepat</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[
          ['three_months', '3 Bulan'], ['week_range', 'Rentang Minggu'], ['semester', 'Semester']
        ].map(([value, label]) => (
          <button key={value} type="button" onClick={() => setMode(value)}
            className={`rounded-[var(--ui-radius-small)] border px-1.5 py-2 text-[10px] font-bold cursor-pointer ${mode === value ? 'border-indigo-500 bg-white text-indigo-900 shadow-xs' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'three_months' && (
        <label className="block text-[10px] font-semibold text-slate-700">
          Mulai bulan (3 bulan berurutan)
          <UISelect value={startMonth} onChange={event => setStartMonth(Number(event.target.value))} className="mt-1 w-full rounded-[var(--ui-radius-small)] border border-slate-200 bg-white p-2 text-xs">
            {Array.from({ length: 12 }, (_, index) => index + 1).map(month => (
              <option key={month} value={month}>{new Date(filter.year, month - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })} – {new Date(filter.year, month + 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</option>
            ))}
          </UISelect>
        </label>
      )}
      {mode === 'week_range' && (
        <div className="grid grid-cols-2 gap-2 text-[10px] font-semibold text-slate-700">
          <label>Mulai<input type="date" value={weekStart} onChange={event => setWeekStart(event.target.value)} className="mt-1 w-full rounded-[var(--ui-radius-small)] border border-slate-200 bg-white p-2 text-xs" /></label>
          <label>Sampai<input type="date" value={weekEnd} onChange={event => setWeekEnd(event.target.value)} className="mt-1 w-full rounded-[var(--ui-radius-small)] border border-slate-200 bg-white p-2 text-xs" /></label>
        </div>
      )}
      {mode === 'semester' && (
        <UISelect value={semester} onChange={event => setSemester(event.target.value)} className="w-full rounded-[var(--ui-radius-small)] border border-slate-200 bg-white p-2 text-xs">
          <option value="ganjil">Juli – Desember {filter.year}</option>
          <option value="genap">Januari – Juni {filter.year}</option>
        </UISelect>
      )}
      <p className="text-[10px] text-slate-600">Rekap asli sesuai rentang pilihan. Kertas potret; hanya bulan yang diperlukan dimuat saat cetak.</p>
      <button type="button" onClick={handlePrint} disabled={printing}
        className="flex w-full items-center justify-center gap-1.5 rounded-[var(--ui-radius-small)] bg-indigo-600 px-3 py-2 text-[11px] font-black text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 cursor-pointer">
        <Printer size={13} />{printing ? 'Menyiapkan rekap...' : 'Cetak Rekap Cepat'}
      </button>
      {showFormatChoice && (
        <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Pilih jenis rekap">
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-xl bg-white p-5 shadow-xl space-y-4 text-slate-800">
            <div><h3 className="text-sm font-black">Pilih jenis rekap sebelum mencetak</h3><p className="mt-1 text-xs text-slate-600">Pilihan ini menentukan isi dan orientasi kertas. Periode yang sudah dipilih tetap digunakan.</p></div>
            <div className="space-y-2">
              {[['summary', 'Ringkas', 'Satu baris per orang: jumlah hadir, terlambat, izin, sakit, alpa, dan persentase. Cocok untuk rekap umum; kertas portrait.'], ['detail', 'Detail dengan jam', 'Satu baris per orang per tanggal: status, jam masuk, jam pulang, dan keterangan. Cocok untuk pemeriksaan presensi; kertas landscape.']].map(([value, title, description]) => (
                <label key={value} className={`flex cursor-pointer gap-2 rounded-lg border p-3 ${format === value ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
                  <input type="radio" name="quick-recap-format" value={value} checked={format === value} onChange={() => setFormat(value)} className="mt-0.5" />
                  <span><strong className="block text-xs">{title}</strong><span className="mt-1 block text-[11px] leading-relaxed text-slate-600">{description}</span></span>
                </label>
              ))}
            </div>
            <p className="text-[11px] text-slate-600">Jam hanya tampil jika tercatat di data absensi. Hari libur tanpa scan tidak masuk rekap.</p>
            <label className="block text-xs font-bold">Ukuran kertas
              <UISelect value={paperSize} onChange={event => setPaperSize(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-xs">
                <option value="A4">A4 (210 × 297 mm)</option><option value="F4">F4/Folio (215 × 330 mm)</option>
              </UISelect>
            </label>
            <p className="text-[11px] text-slate-600">Samakan ukuran kertas di dialog printer dengan pilihan ini. Kop akan mengikuti lebar halaman.</p>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setShowFormatChoice(false)} className="rounded-lg border px-3 py-2 text-xs font-bold">Batal</button><button type="button" onClick={confirmPrint} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white">Lanjut Cetak</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
