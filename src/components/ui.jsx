import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { ChevronDown, Check, X, ChevronRight, Clock } from 'lucide-react';


export const UISelect = ({ value, onChange, children, className = "", required, disabled, placeholder = "Pilih...", prefix = "" }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);
  const options = [];

  const parseChildren = (childList, currentGroup = null) => {
    React.Children.forEach(childList, child => {
      if (!React.isValidElement(child)) return;
      if (child.type === 'option') {
        options.push({
          value: child.props.value !== undefined ? child.props.value : child.props.children,
          label: child.props.children,
          disabled: child.props.disabled,
          group: currentGroup
        });
      } else if (child.type === 'optgroup') {
        parseChildren(child.props.children, child.props.label || 'Kategori');
      }
    });
  };

  parseChildren(children);

  const filteredOptions = options.filter(opt => {
    if (value !== undefined && String(opt.value) === String(value)) {
      return true;
    }
    const label = opt.label ? String(opt.label).toLowerCase() : "";
    const group = opt.group ? String(opt.group).toLowerCase() : "";
    return label.includes(search.toLowerCase()) || group.includes(search.toLowerCase());
  });

  const activeOption = options.find(opt => String(opt.value) === String(value));
  const displayLabel = activeOption ? activeOption.label : placeholder;

  const [dropdownStyle, setDropdownStyle] = useState({});

  const handleOpen = () => {
    if (open) {
      setOpen(false);
      setSearch("");
      return;
    }
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setDropdownStyle({
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 220),
      });
    }
    setOpen(true);
    setSearch("");
  };

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event) => {
      if (
        containerRef.current && 
        !containerRef.current.contains(event.target) &&
        !event.target.closest('.ui-select-portal')
      ) {
        setOpen(false);
        setSearch("");
      }
    };
    
    const handleScroll = (e) => {
      if (open && !e.target.closest('.ui-select-portal')) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);
    
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [open]);

  const splitClassName = (cls) => {
    if (!cls) return { wrapperClass: "", buttonClass: "" };
    const tokens = String(cls).split(/\s+/);
    const layoutKeywords = [
      'w-', 'min-w-', 'max-w-', 'flex-', 'grid-', 'col-', 'row-',
      'absolute', 'relative', 'fixed', 'top-', 'left-', 'right-', 'bottom-',
      'z-', 'm-', 'my-', 'mx-', 'mt-', 'mb-', 'ml-', 'mr-',
      'shrink', 'grow', 'order', 'self-', 'justify-', 'items-', 'align-'
    ];
    const wrapperTokens = [];
    const buttonTokens = [];
    tokens.forEach(token => {
      const isLayout = layoutKeywords.some(keyword => token.startsWith(keyword));
      if (isLayout) {
        wrapperTokens.push(token);
      } else {
        buttonTokens.push(token);
      }
    });
    return {
      wrapperClass: wrapperTokens.join(" "),
      buttonClass: buttonTokens.join(" ")
    };
  };

  const { wrapperClass, buttonClass } = splitClassName(className);

  return (
    <div className={cn("relative w-full font-inherit", wrapperClass)} ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        data-slot="select-trigger"
        className={cn("w-full h-9 bg-white border border-[var(--ui-border-soft,#e5e5e5)] pl-3 pr-2 rounded-[var(--ui-radius-control,8px)] text-xs font-semibold text-[var(--ui-text,#4b4b4b)] transition-colors cursor-pointer flex items-center justify-between focus:outline-none focus:border-[var(--ui-primary,#58cc02)] hover:border-[#d4d4d4]",
          disabled && "cursor-not-allowed opacity-50 bg-[#f7f7f7]",
          buttonClass
        )}
      >
        <span className="flex-1 text-left truncate mr-2">
          {prefix}{displayLabel}
        </span>
        <div 
          className="flex items-center justify-center shrink-0 transition-transform duration-200 text-slate-400" 
          style={{ 
            transform: open ? 'rotate(180deg)' : 'rotate(0)' 
          }}
        >
          <ChevronDown size={14} className="stroke-[2.5]" />
        </div>
      </button>

      {open && createPortal(
        <div 
          className="ui-select-portal fixed bg-white border border-[#e5e5e5] rounded-[var(--ui-radius-control,8px)] shadow-[var(--ui-shadow-popover)] p-1.5 min-w-[200px] z-[99999] animate-in fade-in zoom-in-95 duration-150 font-inherit"
          style={dropdownStyle}
        >
          {options.length > 5 && (
            <div className="uiselect-search-container sticky top-0 z-10 bg-white pb-1.5 pt-0.5 px-0.5">
              <input
                type="text"
                placeholder="Cari kata kunci…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-8 px-2.5 bg-[var(--ui-surface-muted,#f7f7f7)] border border-[var(--ui-border-soft,#e5e5e5)] rounded-[var(--ui-radius-small,6px)] text-xs font-medium text-[var(--ui-text,#4b4b4b)] placeholder:text-[#afafaf] focus:outline-none focus:bg-white focus:border-[var(--ui-primary,#58cc02)]"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.stopPropagation();
                  }
                }}
              />
            </div>
          )}
          <div className="max-h-60 overflow-y-auto space-y-0.5">
            {filteredOptions.map((opt, idx) => {
              const showGroupHeader = opt.group && (idx === 0 || filteredOptions[idx - 1]?.group !== opt.group);
              const isSelected = String(opt.value) === String(value);

              return (
                <React.Fragment key={idx}>
                  {showGroupHeader && (
                    <div className="px-2 pt-2 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 bg-[var(--ui-surface-muted)] rounded-[var(--ui-radius-small)] mt-1">
                      {opt.group}
                    </div>
                  )}
                  <div
                    onClick={() => {
                      if (opt.disabled) return;
                      if (onChange) onChange({ target: { value: opt.value } });
                      setOpen(false);
                      setSearch("");
                    }}
                    className={cn(
                      "px-2.5 py-2 text-xs font-semibold rounded-[var(--ui-radius-small)] cursor-pointer transition-all flex items-center justify-between text-slate-700 hover:bg-[var(--ui-primary)]/10 hover:text-[var(--ui-primary)]",
                      opt.disabled && "cursor-not-allowed opacity-50 hover:bg-transparent hover:text-slate-400",
                      isSelected && "bg-[var(--ui-primary)]/15 text-[var(--ui-primary)] font-black"
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check size={14} className="text-[var(--ui-primary)] shrink-0 ml-2 stroke-[2.5]" />}
                  </div>
                </React.Fragment>
              );
            })}
            {filteredOptions.length === 0 && (
              <div className="text-center py-3 text-xs font-bold text-slate-400">
                Tidak ada opsi cocok
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

// Modal — wraps shadcn Dialog / Responsive Bottom Sheet on mobile
export const Modal = ({ isOpen, onClose, title, children, maxWidth = "max-w-xl", scrollable = true }) => {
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
        className={cn(
          "bg-white w-full rounded-t-3xl sm:rounded-[var(--ui-radius-card)] shadow-[var(--ui-shadow-modal)] overflow-hidden flex flex-col relative z-10 border-t sm:border border-[var(--ui-border-muted)] animate-in slide-in-from-bottom-6 sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-250", 
          maxWidth,
          "max-h-[92vh] sm:max-h-[85vh]"
        )}
      >
        {/* Mobile Top Drag Handle */}
        <div className="w-full flex justify-center pt-2.5 pb-1 sm:hidden shrink-0">
          <div className="w-12 h-1.5 rounded-full bg-slate-300/80" />
        </div>

        {title ? (
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 sm:py-4 border-b border-[var(--ui-border-muted)] shrink-0">
            <h3 className="text-sm font-bold text-slate-800 tracking-tight min-w-0 truncate">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-[var(--ui-radius-control)] p-1.5 text-slate-400 hover:text-[var(--ui-primary)] hover:bg-[var(--ui-surface-muted)] transition-colors border-none bg-transparent cursor-pointer shrink-0"
            >
              <X size={16} strokeWidth={2.5} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
              className="absolute right-4 top-3 sm:top-4 z-50 inline-flex items-center justify-center rounded-[var(--ui-radius-control)] p-1.5 text-[var(--ui-text-muted)] hover:text-[var(--ui-primary)] hover:bg-[var(--ui-surface-muted)] transition-colors border-none bg-transparent cursor-pointer shrink-0"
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

export const Button = ({ children, variant = "primary", size = "default", type = "button", className = "", ...props }) => {
  const variantStyles = {
    primary: 'bg-[var(--ui-primary-btn,var(--ui-primary,#58cc02))] hover:brightness-105 text-white border border-black/10 active:scale-[0.98]',
    default: 'bg-[var(--ui-primary-btn,var(--ui-primary,#58cc02))] hover:brightness-105 text-white border border-black/10 active:scale-[0.98]',
    outline: 'border border-[var(--ui-border-soft,#e5e5e5)] bg-white text-[var(--ui-text,#4b4b4b)] hover:bg-[var(--ui-surface-muted,#f7f7f7)] hover:border-[var(--ui-primary,#58cc02)]/40 active:scale-[0.98]',
    secondary: 'bg-[var(--ui-surface-muted,#f7f7f7)] text-[var(--ui-text,#4b4b4b)] hover:bg-[#efefef] border border-[var(--ui-border-soft,#e5e5e5)] active:scale-[0.98]',
    accent: 'bg-[var(--ui-accent,#1cb0f6)] text-white hover:brightness-105 border border-black/10 active:scale-[0.98]',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 border border-rose-700/20 active:scale-[0.98]',
    destructive: 'bg-rose-600 text-white hover:bg-rose-700 border border-rose-700/20 active:scale-[0.98]',
    ghost: 'bg-transparent hover:bg-[var(--ui-surface-muted,#f7f7f7)] text-[#777777] hover:text-[var(--ui-text,#4b4b4b)]',
  };

  const sizeStyles = {
    default: 'h-9 px-4 text-xs sm:text-sm font-semibold rounded-[var(--ui-radius-control,8px)] gap-1.5',
    md: 'h-9 px-4 text-xs sm:text-sm font-semibold rounded-[var(--ui-radius-control,8px)] gap-1.5',
    sm: 'h-8 px-3 text-xs font-semibold rounded-[var(--ui-radius-control,8px)] gap-1.5',
    xs: 'h-6 px-2 text-[10px] font-semibold rounded-[var(--ui-radius-small,6px)] gap-1',
    lg: 'h-10 px-5 text-sm font-semibold rounded-[var(--ui-radius-control,8px)] gap-2',
    icon: 'w-9 h-9 p-2 flex-shrink-0 rounded-[var(--ui-radius-control,8px)] flex items-center justify-center',
  };

  const baseStyles = 'inline-flex items-center justify-center transition-all duration-200 outline-none select-none disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap cursor-pointer';

  const variantClass = variantStyles[variant] || variantStyles.primary;
  const sizeClass = sizeStyles[size] || sizeStyles.default;

  return (
    <button
      type={type}
      data-slot="button"
      data-variant={variant}
      className={cn(baseStyles, variantClass, sizeClass, "print:hidden", className)}
      {...props}
    >
      {children}
    </button>
  );
};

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
              {React.createElement(icon, { size: 14, strokeWidth: isActive ? 2.4 : 1.9 })}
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
            "w-9 h-9 flex items-center justify-center rounded-lg border-none transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25",
            isActive
              ? "bg-primary/10 text-primary font-bold"
              : "text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          )}
        >
          {icon && React.createElement(icon, { size: 18, strokeWidth: isActive ? 2.5 : 2 })}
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
              ? "bg-primary text-white" 
              : "bg-slate-100/90 text-slate-500 group-hover:bg-slate-200/80 group-hover:text-slate-800"
          )}>
            {React.createElement(icon, { size: 15, strokeWidth: isActive ? 2.4 : 2 })}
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
      setDropdownPos({
        top: rect.bottom + window.scrollY + 4,
        left: rect.left + window.scrollX,
        width: 220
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
