import PageHeader from './PageHeader.jsx';

export default function StudentPageHeader({ title, children }) {
  return (
    <div className="pb-2">
      <PageHeader title={title} variant="plain"
        className="min-w-0 flex-row flex-wrap items-center gap-2 rounded-[var(--ui-radius-card)] bg-[color-mix(in_srgb,var(--ui-primary)_46%,black)] p-3.5 text-white sm:p-4 [&>div:first-child]:w-auto [&_h1]:text-xl [&_h1]:leading-tight [&_h1]:text-white md:[&_h1]:text-2xl">
        {children && (
          <div className="flex items-center gap-2 text-sm [&>button]:bg-white [&>button]:text-slate-900">
            {children}
          </div>
        )}
      </PageHeader>
    </div>
  );
}
