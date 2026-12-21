import { cn } from '@/lib/utils';
import { HelpCircle } from '../../ui/publicIconComponents.js';
import Button from './Button.jsx';

export default function PageHeader({
  icon: Icon,
  iconSrc,
  title,
  description,
  tabs = [],
  activeTab,
  onTabChange,
  onGuideClick,
  guideText = "Panduan",
  variant = "default",
  onBack,
  actions,
  rightContent,
  customButtons,
  children,
  className,
  compact = false,
  showOnMobile = false
}) {
  const resolvedActions = actions || rightContent || customButtons || null;
  const mappedTabs = tabs.map(tab => ({
    ...tab,
    isActive: tab.isActive !== undefined ? tab.isActive : tab.id === activeTab,
    onClick: tab.onClick || (onTabChange ? () => onTabChange(tab.id) : undefined)
  }));

  const isPlain = variant === "plain";

  return (
    <div className={cn("relative z-20 flex flex-col", compact ? "gap-1.5" : "gap-2.5", isPlain ? '-mb-2' : '')}>
      {/* Mobile Actions Bar (Only if actions/children/guide exist, without duplicating header title/icon with AdminHeader) */}
      {!isPlain && !showOnMobile && (resolvedActions || children || onGuideClick) && (
        <div className="sm:hidden flex flex-wrap items-center justify-end gap-2 px-1 py-0.5">
          {resolvedActions}
          {children}
          {onGuideClick && (
            <button
              type="button"
              onClick={onGuideClick}
              className="px-2.5 py-1.5 rounded-[var(--ui-radius-control)] border border-slate-200 bg-white text-xs font-bold text-slate-600 cursor-pointer"
            >
              Panduan
            </button>
          )}
        </div>
      )}

      {/* Mobile Sub-Nav Tabs (Shown on Mobile screens when not plain and mappedTabs has more than 1 item) */}
      {!isPlain && !showOnMobile && mappedTabs.length > 1 && (
        <div className="sm:hidden w-full pt-1 mb-2">
          <div 
            role="tablist" 
            aria-label={title || "Navigasi Sub-Tab"}
            className={cn("grid gap-1.5 w-full", mappedTabs.length === 1 ? "grid-cols-1" : "grid-cols-2")}
          >
            {mappedTabs.map((tab, idx) => {
              const isLastOdd = mappedTabs.length % 2 !== 0 && idx === mappedTabs.length - 1;
              return (
                <button
                  key={tab.id || tab.label}
                  type="button"
                  role="tab"
                  aria-selected={tab.isActive}
                  onClick={tab.onClick}
                  className={cn(
                    "flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors border cursor-pointer w-full text-center leading-tight min-h-[36px]",
                    isLastOdd ? "col-span-2" : "",
                    tab.isActive
                      ? "text-white font-bold border-transparent"
                      : "bg-white text-[#777777] hover:text-[#4b4b4b] border-[#e5e5e5]"
                  )}
                  style={tab.isActive ? { backgroundColor: 'var(--ui-primary, #58cc02)' } : undefined}
                >
                  <span className="leading-tight text-[10.5px] font-extrabold text-center line-clamp-2 break-words">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Desktop & Default Header Container */}
      <div
        className={cn(
          !isPlain 
            ? compact
              ? cn(showOnMobile ? 'flex' : 'hidden sm:flex', showOnMobile ? 'flex-row flex-wrap' : 'flex-col md:flex-row', 'ui-card items-start md:items-center justify-between gap-3 relative rounded-[var(--ui-radius-card)] w-full py-2 px-3.5 bg-white text-[var(--ui-text)] transition-colors')
              : cn(showOnMobile ? 'flex' : 'hidden sm:flex', showOnMobile ? 'flex-row flex-wrap' : 'flex-col md:flex-row', 'ui-card items-start md:items-center justify-between gap-3 sm:gap-4 relative rounded-[var(--ui-radius-card)] w-full p-3.5 sm:p-5 bg-white text-[var(--ui-text)] transition-colors')
            : 'flex flex-col md:flex-row items-start md:items-center justify-between gap-3 relative rounded-lg w-full p-0',
          className
        )}
      >
        <div className={cn('flex items-center gap-2.5 sm:gap-3 relative z-10 min-w-0', showOnMobile ? 'flex-1' : 'w-full md:w-auto')}>
          {(Icon || iconSrc) && (
            <div 
              className={cn(
                "rounded-lg flex items-center justify-center shrink-0 border border-[var(--ui-border-soft,#e5e5e5)] bg-[var(--ui-surface-muted,#f7f7f7)] text-[var(--ui-primary,#58cc02)]",
                compact ? "w-8 h-8" : "w-10 h-10"
              )}
            >
              {iconSrc ? <img src={iconSrc} alt="" className={compact ? 'h-4 w-4 shrink-0 object-contain' : 'h-5 w-5 shrink-0 object-contain'} /> : <Icon size={compact ? 16 : 19} className="shrink-0" />}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className={cn(
              "font-bold tracking-tight leading-tight break-words text-[var(--ui-text)]",
              compact ? "text-sm" : "text-base md:text-lg"
            )}>
              {title}
            </h1>
            {description && (
              <p className={cn(
                "font-medium leading-tight text-[var(--ui-text-muted)]",
                compact ? "text-[11px] mt-0.5 line-clamp-1" : "text-xs mt-0.5 line-clamp-2 md:line-clamp-none"
              )}>
                {description}
              </p>
            )}
          </div>
        </div>

        {/* Actions or Tabs */}
        {(mappedTabs.length > 1 || resolvedActions || children || onGuideClick) && (
          <div className={cn('overflow-x-auto scrollbar-none relative z-10 shrink-0', showOnMobile ? 'w-auto max-w-full' : 'w-full md:w-auto')}>
            <div 
              role={mappedTabs.length > 1 ? "tablist" : undefined}
              aria-label={title || "Navigasi Sub-Tab"}
              className="flex items-center gap-1.5 sm:gap-2 w-max md:w-auto shrink-0"
            >
              {mappedTabs.length > 1 && mappedTabs.map((tab) => {
                const isActive = tab.isActive;
                
                return (
                  <button
                    key={tab.id || tab.label}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={tab.onClick}
                    className={cn(
                      "shrink-0 rounded-xl text-xs font-bold transition-all cursor-pointer border flex items-center gap-1.5 shadow-2xs",
                      compact ? "px-2.5 py-1" : "px-3.5 py-1.5",
                      isActive
                        ? "text-white font-extrabold shadow-xs border-transparent"
                        : "bg-white text-slate-600 hover:text-slate-900 border-slate-200/80 hover:bg-slate-50"
                    )}
                    style={isActive ? { backgroundColor: 'var(--ui-primary, #064e3b)' } : undefined}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}

              {resolvedActions}
              {children}

              {onGuideClick && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={onGuideClick}
                  title={guideText || "Panduan"}
                  className="shrink-0 rounded-xl w-9 h-9 flex items-center justify-center transition-colors border text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-slate-200/80"
                >
                  <HelpCircle size={15} className="shrink-0" />
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
