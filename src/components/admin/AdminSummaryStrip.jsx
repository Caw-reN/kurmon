export default function AdminSummaryStrip({ items = [] }) {
  return (
    <dl className="ui-card grid grid-cols-2 gap-px overflow-hidden rounded-[var(--ui-radius-card)] border border-slate-200 bg-slate-200 shadow-xs sm:grid-cols-3">
      {items.map(({ label, value, icon: Icon, tone = 'text-sky-700 bg-sky-50' }, index) => (
        <div key={label} className={`flex min-w-0 items-center gap-2.5 bg-white px-3 py-3 sm:px-4 ${items.length % 2 === 1 && index === items.length - 1 ? 'col-span-2 sm:col-span-1' : ''}`}>
          {Icon && <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--ui-radius-small)] ${tone}`}><Icon size={16} /></span>}
          <div className="min-w-0">
            <dt className="text-[11px] text-slate-500">{label}</dt>
            <dd className="truncate text-sm font-semibold text-slate-900" title={String(value ?? '')}>{value ?? '—'}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
