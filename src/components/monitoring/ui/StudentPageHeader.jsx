import PageHeader from './PageHeader.jsx';

export default function StudentPageHeader({ title, children }) {
  return (
    <div className="pb-2">
      <PageHeader title={title} variant="plain"
        className="ui-card min-w-0 flex-row flex-wrap items-center gap-2 p-3.5 sm:p-4 [&>div:first-child]:w-auto">
        {children && <div className="flex items-center gap-2 text-xs text-[var(--ui-text-muted,#64748b)]">{children}</div>}
      </PageHeader>
    </div>
  );
}
