export default function StudentPageHeader({ title, children }) {
  return (
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h1 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">{title}</h1>
      {children && <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-slate-600">{children}</div>}
    </header>
  );
}
