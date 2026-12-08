import { cn } from '@/lib/utils';
import { publicIcons } from './publicIcons.js';

const STATE = {
  loading: { iconSrc: publicIcons.loading, title: 'Memuat data', tone: 'text-sky-800 bg-sky-50 border-sky-200' },
  empty: { iconSrc: publicIcons.inbox, title: 'Belum ada data', tone: 'text-slate-700 bg-slate-50 border-slate-200' },
  error: { iconSrc: publicIcons.statusDanger, title: 'Data tidak tersedia', tone: 'text-rose-800 bg-rose-50 border-rose-200' },
};

export default function DataStateNotice({ state, title, description, onRetry, onAction, actionLabel, className = '' }) {
  const config = STATE[state] || STATE.empty;
  const action = onAction || onRetry;
  if (state === 'loading') {
    return (
      <div role="status" aria-label={title || config.title} className={cn('flex min-w-0 items-center gap-2 rounded-[var(--ui-radius-card)] border px-3 py-2 text-xs font-medium', config.tone, className)}>
        <img src={config.iconSrc} alt="" className="h-4 w-4 shrink-0 animate-spin object-contain" />
        <span aria-hidden="true">Memuat…</span>
      </div>
    );
  }
  return (
    <div role={state === 'error' ? 'alert' : 'status'} className={cn('flex min-w-0 items-start gap-3 rounded-[var(--ui-radius-card)] border p-4 text-sm', config.tone, className)}>
      <img src={config.iconSrc} alt="" className={cn('mt-0.5 h-[18px] w-[18px] shrink-0 object-contain', state === 'loading' && 'animate-spin')} />
      <div className="min-w-0">
        <p className="font-semibold">{title || config.title}</p>
        {description && <p className="mt-1 text-xs leading-relaxed opacity-90">{description}</p>}
        {action && <button type="button" onClick={action} className="mt-2 rounded-[var(--ui-radius-small)] border border-current px-2.5 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">{actionLabel || (state === 'error' ? 'Coba lagi' : 'Lanjutkan')}</button>}
      </div>
    </div>
  );
}
