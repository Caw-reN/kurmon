import React, { forwardRef } from'react';
import { cn } from '@/lib/utils';
import { Loader2 } from '../../ui/publicIconComponents.js';

const variantStyles = {
  primary: 'bg-[var(--ui-primary-btn,var(--ui-primary,#064e3b))] hover:brightness-105 text-white border border-black/10 active:scale-[0.98]',
  default: 'bg-[var(--ui-primary-btn,var(--ui-primary,#064e3b))] hover:brightness-105 text-white border border-black/10 active:scale-[0.98]',
  outline: 'border border-[var(--ui-border-soft,#e5e5e5)] bg-white text-[var(--ui-text,#0f172a)] hover:bg-[var(--ui-surface-muted,#f7f7f7)] hover:border-[var(--ui-primary,#064e3b)]/40 active:scale-[0.98]',
  accent: 'bg-[var(--ui-accent,#a3e635)] text-slate-900 hover:brightness-95 border border-black/10 active:scale-[0.98]',
  secondary: 'bg-[var(--ui-surface-muted,#f7f7f7)] text-[var(--ui-text,#4b4b4b)] hover:bg-[#efefef] border border-[var(--ui-border-soft,#e5e5e5)] active:scale-[0.98]',
  ghost: 'bg-transparent hover:bg-[var(--ui-surface-muted,#f7f7f7)] text-[#777777] hover:text-[var(--ui-text,#4b4b4b)]',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 border border-rose-700/20 active:scale-[0.98]',
  destructive: 'bg-rose-600 text-white hover:bg-rose-700 border border-rose-700/20 active:scale-[0.98]',
};

const sizeStyles = {
  default: 'min-h-9 py-1.5 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold rounded-[var(--ui-radius-control,8px)] gap-1.5',
  md: 'min-h-9 py-1.5 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold rounded-[var(--ui-radius-control,8px)] gap-1.5',
  sm: 'min-h-8 py-1 px-2.5 sm:px-3 text-xs font-semibold rounded-[var(--ui-radius-control,8px)] gap-1.5',
  xs: 'min-h-6 py-0.5 px-2 text-[10px] font-semibold rounded-[var(--ui-radius-small,6px)] gap-1',
  lg: 'min-h-10 py-2 px-4 sm:px-5 text-sm font-semibold rounded-[var(--ui-radius-control,8px)] gap-2',
  icon: 'w-9 h-9 p-2 flex-shrink-0 rounded-[var(--ui-radius-control,8px)] flex items-center justify-center',
  'icon-sm': 'w-8 h-8 p-1.5 flex-shrink-0 rounded-[var(--ui-radius-control,8px)] flex items-center justify-center',
  'icon-xs': 'w-6 h-6 p-1 flex-shrink-0 rounded-[var(--ui-radius-small,6px)] flex items-center justify-center',
  'icon-lg': 'w-10 h-10 p-2 flex-shrink-0 rounded-[var(--ui-radius-control,8px)] flex items-center justify-center',
};

const baseStyles = 'inline-flex items-center justify-center text-center leading-tight transition-all duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-[var(--ui-primary)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 whitespace-normal sm:whitespace-nowrap cursor-pointer';

const Button = forwardRef(({
  children,
  variant ='primary',
  size ='md',
  loading = false,
  fullWidth = false,
  icon: Icon,
  iconPosition ='left',
  disabled,
  className ='',
  type ='button',
  ...props
}, ref) => {
  const isDisabled = disabled || loading;
  
  const variantClass = variantStyles[variant] || variantStyles.primary;
  const sizeClass = sizeStyles[size] || sizeStyles.md;
  const widthClass = fullWidth ?'w-full' :'';

  const finalClassName = cn(baseStyles, variantClass, sizeClass, widthClass, className);

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      data-slot="button"
      data-variant={variant}
      aria-busy={loading || undefined}
      className={finalClassName}
      {...props}
    >
      {loading ? (
        <Loader2 size={16} className="mr-2 shrink-0 animate-spin" />
      ) : (
        Icon && iconPosition ==='left' && <Icon size={16} className="mr-2 shrink-0" />
      )}
      
      {/* If children exist, render them */}
      {children}
      
      {!loading && Icon && iconPosition ==='right' && <Icon size={16} className="ml-2 shrink-0" />}
    </button>
  );
});

Button.displayName ='Button';

export default Button;
