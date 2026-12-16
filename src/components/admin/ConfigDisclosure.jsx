import { useState } from 'react';
import { ChevronDown } from '../ui/publicIconComponents.js';

export default function ConfigDisclosure({ title, description, icon: Icon, status, defaultOpen = false, tone = 'default', children }) {
  const [open, setOpen] = useState(defaultOpen);
  const palette = {
    default: { icon: 'bg-slate-100 text-slate-700', badge: 'bg-slate-100 text-slate-700' },
    emerald: { icon: 'bg-emerald-100 text-emerald-700', badge: 'bg-emerald-100 text-emerald-800' },
    sky: { icon: 'bg-sky-100 text-sky-700', badge: 'bg-sky-100 text-sky-800' },
    cyan: { icon: 'bg-cyan-100 text-cyan-700', badge: 'bg-cyan-100 text-cyan-800' },
    violet: { icon: 'bg-violet-100 text-violet-700', badge: 'bg-violet-100 text-violet-800' },
    amber: { icon: 'bg-amber-100 text-amber-700', badge: 'bg-amber-100 text-amber-800' },
    rose: { icon: 'bg-rose-100 text-rose-700', badge: 'bg-rose-100 text-rose-800' },
  }[tone === 'danger' ? 'rose' : tone] || null;
  const colors = palette || { icon: 'bg-slate-100 text-slate-700', badge: 'bg-slate-100 text-slate-700' };
  return (
    <section className="ui-card overflow-hidden rounded-[var(--ui-radius-card)] bg-white dark:bg-[#111114]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="flex w-full items-center gap-3 border-0 bg-white dark:bg-[#111114] px-4 py-3.5 text-left hover:bg-slate-50/80 dark:hover:bg-zinc-900/60 focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)] transition-all sm:px-5"
      >
        {Icon && <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ${colors.icon}`}><Icon size={18} strokeWidth={2.2} /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">{title}</span>
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</span>}
        </span>
        {status && <span className={`inline-flex shrink-0 rounded-[var(--ui-radius-pill)] px-2 py-1 text-[10px] font-semibold sm:px-2.5 sm:text-[11px] ${colors.badge}`}>{status}</span>}
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-slate-100 dark:border-zinc-800/70 p-4 sm:p-5">{children}</div>}
    </section>
  );
}
