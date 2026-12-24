import React, { useState } from 'react';
import { Printer, X, Check } from './publicIconComponents.js';

const PAPER_SIZES = [
  { id: 'A4', label: 'A4', desc: '210 × 297 mm', portrait: '210mm 297mm', landscape: '297mm 210mm' },
  { id: 'F4', label: 'F4 / Folio', desc: '215 × 330 mm', portrait: '215mm 330mm', landscape: '330mm 215mm' },
  { id: 'Legal', label: 'Legal', desc: '216 × 356 mm', portrait: '216mm 356mm', landscape: '356mm 216mm' },
];

const MARGIN_PRESETS = [
  { id: '6', label: 'Hemat (6 mm)', value: '6mm' },
  { id: '10', label: 'Standar (10 mm)', value: '10mm' },
  { id: '15', label: 'Lebar (15 mm)', value: '15mm' },
];

const SCALE_PRESETS = [
  { id: '100', label: '100% (Normal)', zoom: '1' },
  { id: '90', label: '90% (Padat)', zoom: '0.9' },
  { id: '80', label: '80% (Muat Banyak)', zoom: '0.8' },
];

export function triggerConfiguredPrint({
  paperSize = 'A4',
  orientation = 'landscape',
  margin = '8mm',
  zoom = '1',
}) {
  const paper = PAPER_SIZES.find((p) => p.id === paperSize) || PAPER_SIZES[0];
  const sizeValue = orientation === 'portrait' ? paper.portrait : paper.landscape;

  const existing = document.getElementById('kurmon-dynamic-print-style');
  if (existing) existing.remove();

  const styleEl = document.createElement('style');
  styleEl.id = 'kurmon-dynamic-print-style';
  styleEl.textContent = `
    @page { size: ${sizeValue} !important; margin: ${margin} !important; }
    @page landscape-layout { size: ${sizeValue} !important; margin: ${margin} !important; }
    @page portrait-layout { size: ${sizeValue} !important; margin: ${margin} !important; }
    @media print {
      body { zoom: ${zoom}; }
    }
  `;
  document.head.appendChild(styleEl);

  const cleanup = () => {
    const el = document.getElementById('kurmon-dynamic-print-style');
    if (el) el.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);

  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 3000);
  }, 120);
}

export default function PrintOptionsModal({
  isOpen,
  onClose,
  title = 'Pengaturan Cetak Dokumen',
  subtitle = 'Atur ukuran kertas, orientasi, margin, dan skala sebelum mencetak atau simpan ke PDF.',
  defaultPaper = 'A4',
  defaultOrientation = 'landscape',
  defaultMargin = '6',
  defaultScale = '100',
  onPrint,
}) {
  const [paperSize, setPaperSize] = useState(defaultPaper);
  const [orientation, setOrientation] = useState(defaultOrientation);
  const [marginId, setMarginId] = useState(defaultMargin);
  const [scaleId, setScaleId] = useState(defaultScale);

  if (!isOpen) return null;

  const handleConfirm = () => {
    const marginObj = MARGIN_PRESETS.find((m) => m.id === marginId) || MARGIN_PRESETS[0];
    const scaleObj = SCALE_PRESETS.find((s) => s.id === scaleId) || SCALE_PRESETS[0];
    const config = {
      paperSize,
      orientation,
      margin: marginObj.value,
      zoom: scaleObj.zoom,
    };
    onClose?.();
    if (typeof onPrint === 'function') {
      onPrint(config);
    } else {
      triggerConfiguredPrint(config);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs print:hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-[var(--ui-radius-card,16px)] bg-white dark:bg-[#111114] text-slate-900 dark:text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-1.5 rounded-full bg-slate-200 dark:bg-zinc-700 mx-auto mt-2.5 sm:hidden shrink-0" />
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-3.5 pb-3 border-b border-slate-100 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[var(--ui-radius-control,8px)] bg-emerald-50 dark:bg-emerald-500/15 text-[#3DAA37] flex items-center justify-center shrink-0">
              <Printer size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-zinc-100 leading-snug break-words">{title}</h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug mt-0.5">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 sm:w-8 sm:h-8 rounded-[var(--ui-radius-control,8px)] bg-slate-100 dark:bg-[#18181C] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
        {/* Ukuran Kertas */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Ukuran Kertas
          </label>
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {PAPER_SIZES.map((p) => {
              const active = paperSize === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPaperSize(p.id)}
                  className={`px-2 sm:px-2.5 py-2 rounded-[var(--ui-radius-control,8px)] text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#3DAA37] text-white'
                      : 'bg-slate-100 dark:bg-[#18181C] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#222228]'
                  }`}
                >
                  <div className="text-xs font-bold leading-tight">{p.label}</div>
                  <div className={`text-[9.5px] sm:text-[10px] mt-0.5 whitespace-nowrap ${active ? 'text-white/85' : 'text-slate-500 dark:text-zinc-400'}`}>
                    {p.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Orientasi */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Orientasi Halaman
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { id: 'landscape', label: 'Landscape (Mendatar)' },
              { id: 'portrait', label: 'Portrait (Tegak)' },
            ].map((o) => {
              const active = orientation === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setOrientation(o.id)}
                  className={`px-3 py-2.5 sm:py-2 rounded-[var(--ui-radius-control,8px)] text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    active
                      ? 'bg-[#3DAA37] text-white'
                      : 'bg-slate-100 dark:bg-[#18181C] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#222228]'
                  }`}
                >
                  {active && <Check size={13} className="shrink-0" />}
                  <span>{o.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Margin & Skala */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Margin Kertas
            </label>
            <div className="flex flex-col gap-1.5">
              {MARGIN_PRESETS.map((m) => {
                const active = marginId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMarginId(m.id)}
                    className={`px-2.5 py-1.5 rounded-[var(--ui-radius-control,8px)] text-xs font-semibold text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3DAA37] text-white'
                        : 'bg-slate-100 dark:bg-[#18181C] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#222228]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Skala Isi
            </label>
            <div className="flex flex-col gap-1.5">
              {SCALE_PRESETS.map((s) => {
                const active = scaleId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setScaleId(s.id)}
                    className={`px-2.5 py-1.5 rounded-[var(--ui-radius-control,8px)] text-xs font-semibold text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#3DAA37] text-white'
                        : 'bg-slate-100 dark:bg-[#18181C] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-[#222228]'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-4 sm:px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:pb-4 border-t border-slate-100 dark:border-white/10 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-3.5 py-2.5 sm:py-2 rounded-[var(--ui-radius-control,8px)] text-xs font-bold bg-slate-100 dark:bg-[#18181C] text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-[#222228] cursor-pointer text-center"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-[var(--ui-radius-control,8px)] text-xs font-bold bg-[#2E8B27] hover:bg-[#257320] text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer size={14} className="shrink-0" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
