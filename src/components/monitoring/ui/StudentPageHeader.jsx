import PageHeader from './PageHeader.jsx';

export default function StudentPageHeader({ title, children }) {
  return (
    <div className="pb-2">
      <PageHeader title={title} variant="plain"
        className="min-w-0 flex-row flex-wrap items-center gap-2 rounded-[var(--ui-radius-card)] bg-[var(--ui-primary)] p-3.5 text-[var(--ui-on-primary,#fff)] sm:p-4 [&>div:first-child]:w-auto [&_h1]:text-xl [&_h1]:leading-tight [&_h1]:text-[var(--ui-on-primary,#fff)] md:[&_h1]:text-2xl">
        {children && (
          <div className="flex items-center gap-2 text-xs [&>button]:bg-[var(--ui-on-primary,#fff)] [&>button]:text-[var(--ui-primary)]">
            {children}
          </div>
        )}
      </PageHeader>
    </div>
  );
}
