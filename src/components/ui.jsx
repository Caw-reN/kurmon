import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { X, Clock } from './ui/publicIconComponents.js';
import SharedButton from './monitoring/ui/Button.jsx';
import { CustomSelect } from './CustomSelect.jsx';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag.js';


export const UISelect = ({ value, onChange, children, className = '', required, disabled, placeholder = 'Pilih...', prefix = '', ariaLabel }) => {
  const options = [];
  const parseChildren = (childList, group = null) => {
    React.Children.forEach(childList, child => {
      if (!React.isValidElement(child)) return;
      if (child.type === 'option') {
        options.push({
          value: child.props.value !== undefined ? child.props.value : child.props.children,
          label: child.props.children,
          disabled: child.props.disabled,
          group,
        });
      } else if (child.type === 'optgroup') {
        parseChildren(child.props.children, child.props.label || 'Kategori');
      }
    });
  };
  parseChildren(children);

  const layoutKeywords = ['w-', 'min-w-', 'max-w-', 'flex-', 'grid-', 'col-', 'row-', 'absolute', 'relative', 'fixed', 'top-', 'left-', 'right-', 'bottom-', 'z-', 'm-', 'my-', 'mx-', 'mt-', 'mb-', 'ml-', 'mr-', 'shrink', 'grow', 'order', 'self-', 'justify-', 'items-', 'align-'];
  const wrapperClasses = [];
  const triggerClasses = [];
  String(className).split(/\s+/).filter(Boolean).forEach(token => {
    (layoutKeywords.some(keyword => token.startsWith(keyword)) ? wrapperClasses : triggerClasses).push(token);
  });

  return <CustomSelect
    value={value}
    onChange={selectedValue => onChange?.({ target: { value: selectedValue } })}
    options={options}
    placeholder={placeholder}
    prefix={prefix}
    required={required}
    disabled={disabled}
    searchable={options.length > 5}
    menuMinWidth={220}
    ariaLabel={ariaLabel}
    className={cn('w-full', wrapperClasses.join(' '))}
    triggerClassName={triggerClasses.join(' ')}
  />;
};
// Modal — wraps shadcn Dialog / Responsive Bottom Sheet on mobile
export const Modal = ({ isOpen, onClose, title, children, maxWidth = "max-w-xl", scrollable = true }) => {
  const { dragHandlers, sheetStyle } = useBottomSheetDrag({ onClose });

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm transition-opacity animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />
      <div 
        data-slot="dialog-content" 
        role="dialog"
        aria-modal="true"
        style={sheetStyle}
        className={cn(
          "bg-white w-full rounded-t-3xl sm:rounded-[var(--ui-radius-card)] shadow-[var(--ui-shadow-modal)] overflow-hidden flex flex-col relative z-10 border-t sm:border border-[var(--ui-border-muted)] animate-in slide-in-from-bottom-6 sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-250", 
          maxWidth,
          "max-h-[92dvh] sm:max-h-[85dvh]"
        )}
      >
        {/* Mobile Top Drag Handle (drag down to close) */}
        <div
          {...dragHandlers}
          className="w-full flex justify-center pt-2.5 pb-1.5 sm:hidden shrink-0 touch-none cursor-grab active:cursor-grabbing"
          aria-label="Tarik ke bawah untuk menutup"
        >
          <div className="w-12 h-1.5 rounded-full bg-slate-300/80" />
        </div>

        {title ? (
          <div
            {...dragHandlers}
            className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-4 border-b border-[var(--ui-border-muted)] shrink-0 touch-pan-x sm:touch-auto"
          >
            <h3 className="text-sm font-bold text-slate-800 tracking-tight min-w-0 line-clamp-2 break-words leading-snug">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--ui-radius-control)] text-slate-400 hover:text-[var(--ui-primary)] hover:bg-[var(--ui-surface-muted)] transition-colors border-none bg-transparent cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2.5} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="absolute right-3.5 top-3 sm:top-4 z-50 inline-flex items-center justify-center w-8 h-8 rounded-[var(--ui-radius-control)] text-[var(--ui-text-muted)] hover:text-[var(--ui-primary)] hover:bg-[var(--ui-surface-muted)] transition-colors border-none bg-transparent cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2.5} />
          </button>
        )}
        <div className={cn("p-4 sm:p-5 flex-1 min-h-0 pb-[calc(16px+env(safe-area-inset-bottom))] sm:pb-5", scrollable ? "overflow-y-auto custom-scrollbar" : "flex flex-col")}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const Button = ({ className = '', ...props }) => (
  <SharedButton {...props} className={cn('print:hidden', className)} />
);

// SidebarNavItem (Modern UI Style)
export const SidebarNavItem = ({ id, icon, label, badge, isActive, onClick, collapsed, isSubMenu }) => {
  if (isSubMenu) {
    return (
      <button
        onClick={() => onClick(id)}
        type="button"
        title={collapsed ? label : undefined}
        className={cn(
          "group relative flex w-full items-center justify-between border-none text-left transition-all cursor-pointer",
          "px-2 py-1.5 text-xs rounded-lg my-0.5 font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25",
          isActive
            ? "text-primary font-bold bg-primary/10"
            : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/70"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon ? (
            <div className={cn(
              "w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors",
              isActive ? "text-primary" : "text-slate-400 group-hover:text-slate-700"
            )}>
              {React.createElement(icon, {
                size: 14,
                className: "transition-colors",
              })}
            </div>
          ) : (
            <span 
              className={cn(
                "w-1.5 h-1.5 rounded-full shrink-0 transition-colors",
                isActive ? "bg-primary" : "bg-slate-300 group-hover:bg-slate-500"
              )} 
              aria-hidden="true"
            />
          )}
          <span className="truncate">{label}</span>
        </div>
        
        {badge && (
          <span className={cn(
            "ml-2 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
            isActive ? "bg-primary text-primary-foreground" : "bg-slate-100 text-slate-600 border border-slate-200/60"
          )}>
            {badge}
          </span>
        )}
      </button>
    );
  }

  if (collapsed) {
    return (
      <div className="mb-1 flex justify-center">
        <button
          onClick={() => onClick(id)}
          type="button"
          data-sidebar-tooltip={label}
          aria-label={label}
          className={cn(
            "group w-9 h-9 flex items-center justify-center rounded-lg border-none transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25",
            isActive
              ? "bg-primary/10 text-primary font-bold"
              : "text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          )}
        >
          {icon && React.createElement(icon, {
            size: 18,
            className: "transition-colors",
          })}
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => onClick(id)}
      type="button"
      className={cn(
        "group relative mb-0.5 flex w-full items-center justify-between border-none text-left transition-all cursor-pointer overflow-hidden",
        "px-2.5 py-1.5 text-xs font-semibold rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25",
        isActive
          ? "bg-primary/10 text-primary font-bold"
          : "text-slate-700 hover:bg-slate-100/70 hover:text-slate-900"
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <div className={cn(
            "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors",
            isActive 
              ? "bg-white shadow-2xs ring-1 ring-primary/15 text-primary" 
              : "bg-transparent text-slate-500 group-hover:text-slate-800"
          )}>
            {React.createElement(icon, {
              size: 15,
              className: "transition-colors",
            })}
          </div>
        )}
        <span className="truncate">{label}</span>
      </div>
      {badge && (
        <span className={cn(
          "ml-2 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold",
          isActive ? "bg-primary text-primary-foreground" : "bg-slate-100 text-slate-600 border border-slate-200/60"
        )}>
          {badge}
        </span>
      )}
    </button>
  );
};

// DebouncedSearchInput
export const DebouncedSearchInput = ({ value, onChange, placeholder, className, icon: IconComponent }) => {
  const [localValue, setLocalValue] = useState(value ||'');

  useEffect(() => {
    setLocalValue(value ||'');
  }, [value]);

  useEffect(() => {
    const timer = setTimeout(() => { onChange(localValue); }, 300);
    return () => clearTimeout(timer);
  }, [localValue, onChange]);

  return (
    <div className="relative flex-1">
      {IconComponent && <IconComponent size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />}
      <input
        type="text"
        placeholder={placeholder}
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        className={className || cn("h-9 w-full min-w-0 rounded-[var(--ui-radius-control,8px)] border border-[var(--ui-border-soft,#e5e5e5)] bg-[var(--ui-surface-muted,#f7f7f7)] py-1.5 text-xs transition-colors outline-none","placeholder:text-[#afafaf] text-[var(--ui-text,#4b4b4b)] hover:border-[#d4d4d4] focus-visible:bg-white focus-visible:border-[var(--ui-primary,#58cc02)]","font-medium",
          IconComponent ?"pl-9 pr-3.5" :"px-3.5"
        )}
      />
    </div>
  );
};

export const TablePagination = ({ 
  currentPage, 
  totalPages, 
  totalItems, 
  itemsPerPage = 20, 
  onPageChange, 
  onItemsPerPageChange,
  isLoading 
}) => {
  if (isLoading || totalItems === 0) return null;

  const computedTotalPages = totalPages || Math.ceil(totalItems / itemsPerPage) || 1;

  return (
    <div className="px-5 py-4 border-t border-[var(--ui-border-muted)] flex flex-wrap items-center justify-between gap-4 bg-[var(--ui-surface-muted)] rounded-b-[var(--ui-radius-card)]">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
          Menampilkan {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, totalItems)} dari {totalItems} data
        </span>
        {onItemsPerPageChange ? (
          <UISelect 
            value={itemsPerPage} 
            onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
            className="!w-auto min-w-[92px] text-xs border border-slate-200 rounded-[var(--ui-radius-small)] px-2.5 py-1 text-slate-600 bg-white cursor-pointer font-bold outline-none focus:ring-1 focus:ring-primary"
          >
            <option value={10}>10 baris</option>
            <option value={15}>15 baris</option>
            <option value={20}>20 baris</option>
            <option value={50}>50 baris</option>
            <option value={100}>100 baris</option>
          </UISelect>
        ) : (
          <span className="text-xs text-slate-600 font-bold bg-white px-2 py-1 rounded border border-slate-200">
            {itemsPerPage} baris
          </span>
        )}
      </div>
      {computedTotalPages > 1 && (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onPageChange(Math.max(1, currentPage - 1))} disabled={currentPage === 1}>
            Sebelumnya
          </Button>
          <span className="text-xs font-bold text-slate-600 px-2">{currentPage} / {computedTotalPages}</span>
          <Button variant="outline" size="sm" onClick={() => onPageChange(Math.min(computedTotalPages, currentPage + 1))} disabled={currentPage === computedTotalPages}>
            Selanjutnya
          </Button>
        </div>
      )}
    </div>
  );
};

export const UITimeInput24 = ({
  value = "",
  onChange,
  className = "",
  placeholder = "00:00",
  disabled = false,
  required = false
}) => {
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState(value || "");
  const containerRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    setInputValue(value || "");
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        containerRef.current && !containerRef.current.contains(e.target) &&
        dropdownRef.current && !dropdownRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const emitChange = (val) => {
    setInputValue(val);
    if (onChange) {
      onChange({ target: { value: val } });
    }
  };

  const handleInputChange = (e) => {
    let raw = e.target.value.replace(/[^0-9:]/g, "");
    if (raw.length === 2 && !raw.includes(":") && inputValue.length < raw.length) {
      raw = raw + ":";
    }
    if (raw.length > 5) raw = raw.slice(0, 5);
    setInputValue(raw);
    if (onChange) {
      onChange({ target: { value: raw } });
    }
  };

  const handleBlur = () => {
    if (!inputValue) return;
    const parts = inputValue.split(":");
    let h = parseInt(parts[0] || "0", 10);
    let m = parseInt(parts[1] || "0", 10);
    if (isNaN(h) || h < 0) h = 0;
    if (h > 23) h = 23;
    if (isNaN(m) || m < 0) m = 0;
    if (m > 59) m = 59;
    const formatted = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    emitChange(formatted);
  };

  const selectHour = (h) => {
    const parts = (inputValue || "00:00").split(":");
    const m = parts[1] || "00";
    const formatted = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    emitChange(formatted);
  };

  const selectMinute = (m) => {
    const parts = (inputValue || "00:00").split(":");
    const h = parts[0] || "00";
    const formatted = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    emitChange(formatted);
    setOpen(false);
  };

  const [dropdownPos, setDropdownPos] = useState({});

  const handleFocus = () => {
    if (disabled) return;
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const width = Math.min(220, window.innerWidth - 16);
      const left = Math.max(8, Math.min(rect.left + window.scrollX, window.scrollX + window.innerWidth - width - 8));
      setDropdownPos({
        top: rect.bottom + window.scrollY + 4,
        left,
        width
      });
    }
    setOpen(true);
  };

  const currentHour = parseInt((inputValue || "00:00").split(":")[0] || "0", 10);
  const currentMinute = parseInt((inputValue || "00:00").split(":")[1] || "0", 10);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  return (
    <div ref={containerRef} className="relative inline-block w-full">
      <div className="relative flex items-center">
        <input
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onBlur={handleBlur}
          onFocus={handleFocus}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          maxLength={5}
          className={cn(
            "w-full border border-[var(--ui-border-soft)] bg-white rounded-[var(--ui-radius-control)] px-3 py-2 text-xs font-bold focus:border-[var(--ui-primary)] focus:shadow-[var(--ui-focus-ring)] outline-none tracking-wider text-slate-800",
            className
          )}
        />
        <Clock
          size={14}
          className="absolute right-2.5 text-slate-400 pointer-events-none"
        />
      </div>

      {open && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: 'absolute',
            top: `${dropdownPos.top}px`,
            left: `${dropdownPos.left}px`,
            width: `${dropdownPos.width}px`,
            zIndex: 99999
          }}
          className="bg-white border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] shadow-[var(--ui-shadow-popover)] p-2 animate-in fade-in-50 zoom-in-95"
        >
          <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1 px-1 flex justify-between">
            <span>Pilih Jam (24H)</span>
            <span>Menit</span>
          </div>
          <div className="grid grid-cols-2 gap-1 h-44">
            {/* Hours column 00 - 23 */}
            <div className="overflow-y-auto pr-1 custom-scrollbar space-y-0.5 border-r border-[var(--ui-border-muted)]">
              {hours.map(h => {
                const formattedH = String(h).padStart(2, "0");
                const isSelected = currentHour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => selectHour(h)}
                    className={cn(
                      "w-full text-center py-1 text-xs font-bold rounded-[var(--ui-radius-small)] cursor-pointer transition-colors",
                      isSelected
                        ? "bg-[var(--ui-primary)] text-white"
                        : "text-slate-700 hover:bg-[var(--ui-surface-muted)]"
                    )}
                  >
                    {formattedH}:00
                  </button>
                );
              })}
            </div>
            {/* Minutes column */}
            <div className="overflow-y-auto pl-1 custom-scrollbar space-y-0.5">
              {minutes.map(m => {
                const formattedM = String(m).padStart(2, "0");
                const isSelected = Math.abs(currentMinute - m) < 3;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => selectMinute(m)}
                    className={cn(
                      "w-full text-center py-1 text-xs font-bold rounded-[var(--ui-radius-small)] cursor-pointer transition-colors",
                      isSelected
                        ? "bg-[var(--ui-primary)] text-white"
                        : "text-slate-700 hover:bg-[var(--ui-surface-muted)]"
                    )}
                  >
                    :{formattedM}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
