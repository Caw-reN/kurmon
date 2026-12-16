export default function PublicPageHeader({ icon: Icon, title, description, stats = [], action, className = '' }) {
  return (
    <section className={`rounded-[var(--ui-radius-card)] border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-5 ${stats.length ? '' : 'hidden md:block'} ${className}`}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-5">
        <div className="hidden min-w-0 items-start gap-3 md:flex">
          {Icon && <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ui-radius-control)] border border-[color-mix(in_srgb,var(--ui-primary)_18%,transparent)] bg-[color-mix(in_srgb,var(--ui-primary)_10%,transparent)] text-[var(--ui-primary)]"><Icon size={20} aria-hidden="true" /></div>}
          <div className="min-w-0">
            <h1 className="text-lg font-bold leading-tight text-slate-900 sm:text-xl">{title}</h1>
            {description && <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">{description}</p>}
          </div>
        </div>
        {stats.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:shrink-0">
          {stats.map(({ label, value, icon: StatIcon }) => <div key={label} className="min-w-0 rounded-[var(--ui-radius-small)] border border-slate-200/70 bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">{StatIcon && <StatIcon size={13} className="shrink-0 text-[var(--ui-primary)]" aria-hidden="true" />}<span className="truncate">{label}</span></div>
            <div className="mt-0.5 truncate text-base font-bold leading-tight text-slate-900">{value}</div>
          </div>)}
        </div>}
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </section>
  );
}
