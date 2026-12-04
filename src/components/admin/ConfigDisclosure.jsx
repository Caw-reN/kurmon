import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function ConfigDisclosure({ title, description, icon: Icon, status, defaultOpen = false, tone = 'default', children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="overflow-hidden rounded-[var(--ui-radius-card)] border border-slate-200 bg-white shadow-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="flex w-full items-center gap-3 border-0 bg-transparent px-4 py-3.5 text-left hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)] transition-colors sm:px-5"
      >
        {Icon && <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ${tone === 'danger' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}`}><Icon size={17} /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-800">{title}</span>
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{description}</span>}
        </span>
        {status && <span className="inline-flex shrink-0 rounded-[var(--ui-radius-pill)] bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 sm:px-2.5 sm:text-[11px]">{status}</span>}
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-slate-100 p-4 sm:p-5">{children}</div>}
    </section>
  );
}
