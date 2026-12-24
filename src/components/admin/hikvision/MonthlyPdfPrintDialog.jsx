import React, { useEffect, useRef, useState } from 'react';
import { CustomSelect } from '../../CustomSelect.jsx';
import { ArrowLeft, Download, ExternalLink, Eye, Printer, RefreshCw, X } from '../../ui/publicIconComponents.js';
import { useDataStore } from '../../../store/useDataStore.js';
import {
  downloadMonthlyAttendancePdf,
  normalizePdfMargins,
  selectedDateRange,
  selectedMonths,
} from '../../../utils/monthlyAttendancePdf.mjs';

const STORAGE_KEY = 'kurmon_pdf_print_prefs_v1';

const PAPER_OPTIONS = [
  { value: 'F4', label: 'F4 / Folio (330 × 215 mm)' },
  { value: 'A4', label: 'A4 (297 × 210 mm)' },
  { value: 'Legal', label: 'Legal (356 × 216 mm)' },
];

const ORIENTATION_OPTIONS = [
  { value: 'landscape', label: 'Landscape (Mendatar)' },
  { value: 'portrait', label: 'Portrait (Tegak)' },
];

const DETAIL_OPTIONS = [
  { value: 'time', label: 'Detail Jam (Masuk & Pulang)' },
  { value: 'code', label: 'Kode Ringkas (H / T / I / S / A)' },
];

const MARGIN_PRESETS = [
  { id: 'narrow', label: 'Hemat Kertas (6 mm)', value: 6 },
  { id: 'standard', label: 'Standar (8 mm)', value: 8 },
  { id: 'medium', label: 'Sedang (12 mm)', value: 12 },
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function monthStr(year, month) {
  return `${year}-${pad2(month)}`;
}

function shiftMonth(year, month, delta) {
  const total = year * 12 + (month - 1) + delta;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

function lastDayOfMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function loadSavedPrefs(defaultPaper = 'F4') {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw);
    return {
      paperSize: ['F4', 'A4', 'Legal'].includes(parsed.paperSize) ? parsed.paperSize : defaultPaper,
      orientation: ['landscape', 'portrait'].includes(parsed.orientation) ? parsed.orientation : 'landscape',
      margins: normalizePdfMargins(parsed.margins),
      detailMode: ['time', 'code'].includes(parsed.detailMode) ? parsed.detailMode : 'time',
      showLegend: parsed.showLegend !== false,
      highlightViolations: parsed.highlightViolations !== false,
      includePeriodRecap: parsed.includePeriodRecap !== false,
      recapOnly: parsed.recapOnly === true,
      includeSummary: parsed.includeSummary !== false,
    };
  } catch {
    return {
      paperSize: ['F4', 'A4', 'Legal'].includes(defaultPaper) ? defaultPaper : 'F4',
      orientation: 'landscape',
      margins: { top: 6, right: 6, bottom: 6, left: 6 },
      detailMode: 'time',
      showLegend: true,
      highlightViolations: true,
      includePeriodRecap: true,
      recapOnly: false,
      includeSummary: true,
    };
  }
}

export default function MonthlyPdfPrintDialog({
  type,
  filter,
  sessionId,
  search = '',
  className = 'all',
  sortBy = '',
  sortDir = 'asc',
  onClose,
  onError,
}) {
  const storeSettings = useDataStore.getState()?.appSettings || {};
  const defaultPaper = storeSettings.defaultPaperSize === 'A4' ? 'A4' : 'F4';
  const initialPrefs = loadSavedPrefs(defaultPaper);

  const activeYear = Number(filter?.year) || new Date().getFullYear();
  const activeMonth = Number(filter?.month) || (new Date().getMonth() + 1);
  const currentYm = monthStr(activeYear, activeMonth);
  const currentStartDate = `${currentYm}-01`;
  const currentEndDate = `${currentYm}-${pad2(lastDayOfMonth(activeYear, activeMonth))}`;

  const [periodMode, setPeriodMode] = useState('month_range');
  const [startMonth, setStartMonth] = useState(currentYm);
  const [endMonth, setEndMonth] = useState(currentYm);
  const [startDate, setStartDate] = useState(currentStartDate);
  const [endDate, setEndDate] = useState(currentEndDate);

  const [paperSize, setPaperSize] = useState(initialPrefs.paperSize);
  const [orientation, setOrientation] = useState(initialPrefs.orientation);
  const [margins, setMargins] = useState(initialPrefs.margins);
  const [detailMode, setDetailMode] = useState(initialPrefs.detailMode);
  const [showLegend, setShowLegend] = useState(initialPrefs.showLegend);
  const [highlightViolations, setHighlightViolations] = useState(initialPrefs.highlightViolations);
  const [includePeriodRecap, setIncludePeriodRecap] = useState(initialPrefs.includePeriodRecap);
  const [recapOnly, setRecapOnly] = useState(initialPrefs.recapOnly);
  const [includeSummary, setIncludeSummary] = useState(initialPrefs.includeSummary);

  const [busyAction, setBusyAction] = useState('');
  const [localError, setLocalError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewFilename, setPreviewFilename] = useState('');
  const printFrameRef = useRef(null);

  const label = type === 'siswa' ? 'Siswa' : type === 'guru' ? 'Guru' : 'Karyawan';

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        paperSize,
        orientation,
        margins,
        detailMode,
        showLegend,
        highlightViolations,
        includePeriodRecap,
        recapOnly,
        includeSummary,
      }));
    } catch {}
  }, [paperSize, orientation, margins, detailMode, showLegend, highlightViolations, includePeriodRecap, recapOnly, includeSummary]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const applyPreset = (presetId) => {
    setLocalError('');
    if (presetId === 'this_week') {
      const now = new Date();
      const dayOfWeek = now.getDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
      const sat = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 5);
      const fmt = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      setPeriodMode('date_range');
      setStartDate(fmt(mon));
      setEndDate(fmt(sat));
    } else if (presetId === 'this_month') {
      setPeriodMode('month_range');
      setStartMonth(currentYm);
      setEndMonth(currentYm);
    } else if (presetId === 'last_3_months') {
      const from = shiftMonth(activeYear, activeMonth, -2);
      setPeriodMode('month_range');
      setStartMonth(monthStr(from.year, from.month));
      setEndMonth(currentYm);
    } else if (presetId === 'semester') {
      const from = shiftMonth(activeYear, activeMonth, -5);
      setPeriodMode('month_range');
      setStartMonth(monthStr(from.year, from.month));
      setEndMonth(currentYm);
    }
  };

  const setUniformMargin = (val) => {
    setMargins({ top: val, right: val, bottom: val, left: val });
  };

  const updateMarginSide = (side, rawVal) => {
    const parsed = Number(rawVal);
    setMargins((prev) => ({ ...prev, [side]: Number.isFinite(parsed) ? parsed : prev[side] }));
  };

  const buildPayload = (outputMode) => {
    if (periodMode === 'date_range') {
      selectedDateRange(startDate, endDate);
    } else {
      selectedMonths(startMonth, endMonth);
    }
    const store = useDataStore.getState();
    return {
      type,
      sessionId,
      className,
      search,
      periodMode,
      startMonth,
      endMonth,
      startDate,
      endDate,
      paperSize,
      orientation,
      margins: normalizePdfMargins(margins),
      detailMode,
      showLegend,
      highlightViolations,
      includePeriodRecap: recapOnly ? true : includePeriodRecap,
      recapOnly,
      includeSummary,
      sortBy,
      sortDir,
      settings: {
        ...(store.appSettings || {}),
        schoolProfile: store.schoolProfile || store.appSettings?.schoolProfile,
      },
      save: outputMode === 'download',
      outputMode,
    };
  };

  const handleAction = async (action) => {
    setLocalError('');
    try {
      const payload = buildPayload(action === 'download' ? 'download' : 'bloburl');
      setBusyAction(action);
      const result = await downloadMonthlyAttendancePdf(payload);

      if (action === 'download') {
        onClose();
        return;
      }

      if (action === 'preview' && result?.blobUrl) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(result.blobUrl);
        setPreviewFilename(result.filename || 'rekap-absensi.pdf');
        return;
      }

      if (action === 'print' && result?.blobUrl) {
        const iframe = printFrameRef.current;
        if (iframe) {
          iframe.onload = () => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } catch {
              window.open(result.blobUrl, '_blank', 'noopener,noreferrer');
            }
          };
          iframe.src = result.blobUrl;
        } else {
          window.open(result.blobUrl, '_blank', 'noopener,noreferrer');
        }
      }
    } catch (error) {
      const msg = error?.message || 'Gagal membuat PDF.';
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setBusyAction('');
    }
  };

  const activeMarginPreset = MARGIN_PRESETS.find(
    (p) => margins.top === p.value && margins.right === p.value && margins.bottom === p.value && margins.left === p.value
  )?.id;

  const isPreviewOpen = Boolean(previewUrl);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Pengaturan cetak & PDF absensi ${label}`}
    >
      <iframe
        ref={printFrameRef}
        title="Cetak PDF Absensi"
        className="hidden"
        aria-hidden="true"
      />

      <div
        className={`w-full ${isPreviewOpen ? 'max-w-5xl' : 'max-w-2xl'} max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border-t sm:border border-slate-200/80 shadow-xl overflow-hidden transition-all`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
              Cetak & Ekspor PDF — Absensi {label}
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {isPreviewOpen
                ? `Pratinjau dokumen (${previewFilename}) — periksa margin & warna sebelum mencetak.`
                : 'Atur periode, ukuran kertas, margin, dan gaya tabel. Tidak langsung mengunduh sebelum Anda pilih aksi.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        {isPreviewOpen ? (
          <div className="flex-1 min-h-0 flex flex-col bg-slate-100 p-3 gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft size={14} />
                Ubah Pengaturan
              </button>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink size={14} />
                Buka di Tab Baru
              </a>
            </div>
            <iframe
              src={previewUrl}
              title={`Pratinjau PDF Absensi ${label}`}
              className="w-full h-[64vh] rounded-xl border border-slate-300 bg-white shadow-xs"
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            {localError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-700 font-semibold">
                {localError}
              </div>
            )}

            {/* Bagian 1: Periode Cetak */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  1. Periode Data
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 self-start">
                  <button
                    type="button"
                    onClick={() => { setPeriodMode('date_range'); setLocalError(''); }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      periodMode === 'date_range'
                        ? 'bg-[var(--ui-primary)] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rentang Tanggal
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPeriodMode('month_range'); setLocalError(''); }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      periodMode === 'month_range'
                        ? 'bg-[var(--ui-primary)] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Rentang Bulan (1–6 Bln)
                  </button>
                </div>
              </div>

              {/* Preset Cepat */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-semibold text-slate-500 mr-1">Preset cepat:</span>
                {[
                  { id: 'this_week', label: 'Minggu Ini' },
                  { id: 'this_month', label: 'Bulan Aktif' },
                  { id: 'last_3_months', label: '3 Bulan' },
                  { id: 'semester', label: 'Semester (6 Bln)' },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:border-[var(--ui-primary)] hover:text-[var(--ui-primary)] transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {periodMode === 'date_range' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="font-bold text-slate-700">
                    Dari Tanggal
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="mt-1 w-full rounded-[var(--ui-radius-control)] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[var(--ui-primary)] focus:outline-none"
                    />
                  </label>
                  <label className="font-bold text-slate-700">
                    Sampai Tanggal
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="mt-1 w-full rounded-[var(--ui-radius-control)] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[var(--ui-primary)] focus:outline-none"
                    />
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="font-bold text-slate-700">
                    Dari Bulan
                    <input
                      type="month"
                      value={startMonth}
                      onChange={(e) => setStartMonth(e.target.value)}
                      className="mt-1 w-full rounded-[var(--ui-radius-control)] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[var(--ui-primary)] focus:outline-none"
                    />
                  </label>
                  <label className="font-bold text-slate-700">
                    Sampai Bulan
                    <input
                      type="month"
                      value={endMonth}
                      onChange={(e) => setEndMonth(e.target.value)}
                      className="mt-1 w-full rounded-[var(--ui-radius-control)] border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-[var(--ui-primary)] focus:outline-none"
                    />
                  </label>
                </div>
              )}

              <p className="text-[10.5px] text-slate-500">
                {periodMode === 'date_range'
                  ? 'Rentang hingga 31 hari digabung dalam 1 tabel padat (mendukung lintas bulan). Lebih dari 31 hari dipadatkan bersambung per bulan hingga halaman penuh.'
                  : 'Pilih 1 sampai 6 bulan berurutan. Setiap bulan dipadatkan mengalir hingga halaman penuh dengan banner pembatas bulan yang jelas.'}
              </p>
            </div>

            {/* Bagian 2: Kertas, Orientasi & Margin */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-3">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                2. Kertas & Margin (mm)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ukuran Kertas</label>
                  <CustomSelect
                    value={paperSize}
                    onChange={(val) => setPaperSize(val)}
                    options={PAPER_OPTIONS}
                    placeholder="Pilih ukuran kertas"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Orientasi</label>
                  <CustomSelect
                    value={orientation}
                    onChange={(val) => setOrientation(val)}
                    options={ORIENTATION_OPTIONS}
                    placeholder="Pilih orientasi"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-semibold text-slate-500 mr-1">Preset margin:</span>
                  {MARGIN_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setUniformMargin(preset.value)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                        activeMarginPreset === preset.id
                          ? 'border-[var(--ui-primary)] bg-[var(--ui-primary)]/10 text-[var(--ui-primary)]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { key: 'top', label: 'Atas (mm)' },
                    { key: 'bottom', label: 'Bawah (mm)' },
                    { key: 'left', label: 'Kiri (mm)' },
                    { key: 'right', label: 'Kanan (mm)' },
                  ].map((side) => (
                    <label key={side.key} className="text-[11px] font-semibold text-slate-600">
                      {side.label}
                      <input
                        type="number"
                        min={4}
                        max={30}
                        step={1}
                        value={margins[side.key]}
                        onChange={(e) => updateMarginSide(side.key, e.target.value)}
                        className="mt-1 w-full rounded-[var(--ui-radius-control)] border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-800 focus:border-[var(--ui-primary)] focus:outline-none"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Bagian 3: Isi Sel & Kejelasan Warna */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-3">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                3. Tampilan Data & Warna
              </span>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Format Isi Sel Tanggal</label>
                <CustomSelect
                  value={detailMode}
                  onChange={(val) => setDetailMode(val)}
                  options={DETAIL_OPTIONS}
                  placeholder="Pilih format sel"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 cursor-pointer hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={showLegend}
                    onChange={(e) => setShowLegend(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 accent-[var(--ui-primary)]"
                  />
                  <div>
                    <div className="font-bold text-slate-800">Strip Keterangan Warna</div>
                    <div className="text-[10.5px] text-slate-500">
                      Tampilkan legenda warna Hadir, Telat, Izin, Sakit, Alpa, Libur di setiap halaman.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 cursor-pointer hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={highlightViolations}
                    onChange={(e) => setHighlightViolations(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 accent-[var(--ui-primary)]"
                  />
                  <div>
                    <div className="font-bold text-slate-800">
                      {type === 'siswa' ? 'Sorotan Peringatan Baris' : 'Sorotan Sering Telat / Tidak Masuk'}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {type === 'siswa'
                        ? 'Beri warna Kuning / Oranye / Merah / SP pada baris dengan akumulasi telat/alpa tinggi.'
                        : 'Tandai baris guru/karyawan yang sering terlambat atau tidak masuk (3x, 5x, 7x, >=10x).'}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 cursor-pointer hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={recapOnly ? true : includePeriodRecap}
                    disabled={recapOnly}
                    onChange={(e) => setIncludePeriodRecap(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 accent-[var(--ui-primary)]"
                  />
                  <div>
                    <div className="font-bold text-slate-800">Rekap Akumulasi Periode per {label}</div>
                    <div className="text-[10.5px] text-slate-500">
                      Buat tabel rekap total sesuai rentang pilihan (misal 3 bulan sekaligus + rincian per bulan) untuk setiap {label.toLowerCase()}.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 cursor-pointer hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={recapOnly}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRecapOnly(checked);
                      if (checked) setIncludePeriodRecap(true);
                    }}
                    className="mt-0.5 rounded border-slate-300 accent-[var(--ui-primary)]"
                  />
                  <div>
                    <div className="font-bold text-slate-800">Cetak Rekap Periode Saja (Hemat Kertas)</div>
                    <div className="text-[10.5px] text-slate-500">
                      Lewati matriks tanggal harian dan cetak langsung tabel rekap akumulasi per {label.toLowerCase()} sesuai rentang pilihan.
                    </div>
                  </div>
                </label>

                <label className="sm:col-span-2 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5 cursor-pointer hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={includeSummary}
                    onChange={(e) => setIncludeSummary(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 accent-[var(--ui-primary)]"
                  />
                  <div>
                    <div className="font-bold text-slate-800">Halaman Ringkasan & Persentase (3 Tabel Terpisah)</div>
                    <div className="text-[10.5px] text-slate-500">
                      Sertakan kartu persentase keseluruhan + daftar terpisah Kehadiran Terbaik, Sering Terlambat, dan Sering Tidak Masuk (Alpa) di bagian akhir PDF.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-slate-200/80 bg-slate-50/70 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:py-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busyAction)}
            className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 sm:py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer text-center"
          >
            Tutup
          </button>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
            {!isPreviewOpen && (
              <button
                type="button"
                onClick={() => handleAction('preview')}
                disabled={Boolean(busyAction)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 sm:py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'preview' ? <RefreshCw size={14} className="animate-spin shrink-0" /> : <Eye size={14} className="shrink-0" />}
                <span>{busyAction === 'preview' ? 'Menyiapkan...' : 'Pratinjau PDF'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleAction('print')}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 sm:py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'print' ? <RefreshCw size={14} className="animate-spin shrink-0" /> : <Printer size={14} className="shrink-0" />}
              <span>{busyAction === 'print' ? 'Menyiapkan...' : 'Cetak'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleAction('download')}
              disabled={Boolean(busyAction)}
              className={`${!isPreviewOpen ? 'col-span-2 sm:col-span-1' : ''} inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--ui-primary)] hover:bg-[var(--ui-primary-hover)] px-4 py-2.5 sm:py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 cursor-pointer`}
            >
              {busyAction === 'download' ? <RefreshCw size={14} className="animate-spin shrink-0" /> : <Download size={14} className="shrink-0" />}
              <span>{busyAction === 'download' ? 'Mengunduh...' : 'Unduh PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
