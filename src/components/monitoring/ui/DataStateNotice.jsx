import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const STATE = {
  loading: { Icon: Loader2, title: 'Memuat data', tone: 'text-sky-800 bg-sky-50 border-sky-200' },
  empty: { Icon: Inbox, title: 'Belum ada data', tone: 'text-slate-700 bg-slate-50 border-slate-200' },
  error: { Icon: AlertTriangle, title: 'Data tidak tersedia', tone: 'text-rose-800 bg-rose-50 border-rose-200' },
};

export default function DataStateNotice({ state, title, description, onRetry, onAction, actionLabel, className = '' }) {
  const config = STATE[state] || STATE.empty;
  const { Icon } = config;
  const action = onAction || onRetry;
  return (
    <div role={state === 'error' ? 'alert' : 'status'} className={cn('flex min-w-0 items-start gap-3 rounded-[var(--ui-radius-card)] border p-4 text-sm', config.tone, className)}>
      <Icon size={18} aria-hidden="true" className={cn('mt-0.5 shrink-0', state === 'loading' && 'animate-spin')} />
      <div className="min-w-0">
        <p className="font-semibold">{title || config.title}</p>
        {description && <p className="mt-1 text-xs leading-relaxed opacity-90">{description}</p>}
        {action && <button type="button" onClick={action} className="mt-2 rounded-[var(--ui-radius-small)] border border-current px-2.5 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">{actionLabel || (state === 'error' ? 'Coba lagi' : 'Lanjutkan')}</button>}
      </div>
    </div>
  );
}
