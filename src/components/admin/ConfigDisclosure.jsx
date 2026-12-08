import { useState } from 'react';
import { ChevronDown } from '../ui/publicIconComponents.js';

export default function ConfigDisclosure({ title, description, icon: Icon, status, defaultOpen = false, tone = 'default', children }) {
  const [open, setOpen] = useState(defaultOpen);
  const palette = {
    default: { border: 'border-slate-200', header: 'from-slate-50/70', icon: 'bg-slate-100 text-slate-700', badge: 'bg-slate-100 text-slate-700' },
    emerald: { border: 'border-emerald-200', header: 'from-emerald-50/80', icon: 'bg-emerald-100 text-emerald-700', badge: 'bg-emerald-100 text-emerald-800' },
    sky: { border: 'border-sky-200', header: 'from-sky-50/80', icon: 'bg-sky-100 text-sky-700', badge: 'bg-sky-100 text-sky-800' },
    cyan: { border: 'border-cyan-200', header: 'from-cyan-50/80', icon: 'bg-cyan-100 text-cyan-700', badge: 'bg-cyan-100 text-cyan-800' },
    violet: { border: 'border-violet-200', header: 'from-violet-50/80', icon: 'bg-violet-100 text-violet-700', badge: 'bg-violet-100 text-violet-800' },
    amber: { border: 'border-amber-200', header: 'from-amber-50/80', icon: 'bg-amber-100 text-amber-700', badge: 'bg-amber-100 text-amber-800' },
    rose: { border: 'border-rose-200', header: 'from-rose-50/80', icon: 'bg-rose-100 text-rose-700', badge: 'bg-rose-100 text-rose-800' },
  }[tone === 'danger' ? 'rose' : tone] || null;
  const colors = palette || { border: 'border-slate-200', header: 'from-slate-50/70', icon: 'bg-slate-100 text-slate-700', badge: 'bg-slate-100 text-slate-700' };
  return (
    <section className={`overflow-hidden rounded-[var(--ui-radius-card)] border bg-white shadow-xs ${colors.border}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className={`flex w-full items-center gap-3 border-0 bg-gradient-to-r ${colors.header} to-white px-4 py-3.5 text-left hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)] transition-all sm:px-5`}
      >
        {Icon && <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ${colors.icon}`}><Icon size={18} strokeWidth={2.2} /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-800">{title}</span>
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{description}</span>}
        </span>
        {status && <span className={`inline-flex shrink-0 rounded-[var(--ui-radius-pill)] px-2 py-1 text-[10px] font-semibold sm:px-2.5 sm:text-[11px] ${colors.badge}`}>{status}</span>}
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-slate-100 p-4 sm:p-5">{children}</div>}
    </section>
  );
}
