import { Fragment, useState, useRef, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, Check } from './ui/publicIconComponents.js';
import { cn } from '@/lib/utils';


export function CustomSelect({ 
  value, 
  onChange, 
  options = [], 
  placeholder = "Pilih...", 
  className = "",
  triggerClassName = "",
  searchable = true,
  disabled = false,
  required = false,
  prefix = "",
  menuMinWidth = 0,
  ariaLabel,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const inputRef = useRef(null);
  const menuId = useId();
  const [dropdownStyle, setDropdownStyle] = useState({});

  const handleOpen = () => {
    if (disabled) return;
    if (isOpen) {
      setIsOpen(false);
      setSearchTerm("");
      return;
    }
    if (dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const menuHeight = Math.min(260, options.length * 44 + (searchable ? 52 : 0));
      const showAbove = spaceBelow < menuHeight && spaceAbove > spaceBelow;
      const menuWidth = Math.min(Math.max(rect.width, menuMinWidth), window.innerWidth - 16);
      setDropdownStyle({
        top: showAbove ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 6,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8)),
        width: menuWidth,
      });
    }
    setIsOpen(true);
    setSearchTerm("");
  };

  useEffect(() => {
    function handleClickOutside(event) {
      if (
        dropdownRef.current && 
        !dropdownRef.current.contains(event.target) &&
        !event.target.closest('.custom-select-portal')
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    }
    function handleScroll(e) {
      if (isOpen && !e.target.closest?.('.custom-select-portal')) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleScroll, true);
    function handleResize() {
      if (document.activeElement !== inputRef.current) setIsOpen(false);
    }
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        setSearchTerm("");
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && searchable && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen, searchable]);

  const handleMenuKeyDown = (event) => {
    if (event.key === 'Enter' && event.target === inputRef.current) {
      const firstEnabled = filteredOptions.find(option => !option.disabled);
      if (firstEnabled) {
        event.preventDefault();
        onChange?.(firstEnabled.value);
        setIsOpen(false);
        setSearchTerm('');
        triggerRef.current?.focus();
      }
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = Array.from(menuRef.current?.querySelectorAll('[role="option"]:not(:disabled)') || []);
    if (!buttons.length) return;
    const current = buttons.indexOf(document.activeElement);
    const next = (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  const selectedOption = (options || []).find(opt => opt && String(opt.value) === String(value)) || null;
  const displayLabel = selectedOption?.label ?? placeholder;
  const hasValue = selectedOption !== null;

  const filteredOptions = searchable 
    ? (options || []).filter(opt => opt && String(opt.searchText ?? `${opt.label ?? ''} ${opt.group ?? ''} ${opt.value ?? ''}`).toLowerCase().includes(String(searchTerm || "").toLowerCase()))
    : (options || []);

  return (
    <div className={cn('relative min-w-0', className)} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        data-slot="select-trigger"
        type="button"
        onClick={handleOpen}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!isOpen) handleOpen();
            else menuRef.current?.querySelector('[role="option"]:not(:disabled)')?.focus();
          }
        }}
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-haspopup="listbox"
        aria-required={required || undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 px-3 text-xs font-semibold whitespace-nowrap bg-[var(--ui-surface)] border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ui-primary)] disabled:opacity-50 disabled:cursor-not-allowed',
          isOpen ? 'border-[var(--ui-primary)]' : 'hover:border-[var(--ui-primary)]/40',
          triggerClassName,
        )}
      >
        <span className={`truncate ${hasValue ? 'text-[var(--ui-text)]' : 'text-[var(--ui-text-muted)]'}`}>
          {prefix}{displayLabel}
        </span>
        <ChevronDown 
          size={14} 
          strokeWidth={2.5}
          className={`text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[var(--ui-primary)]' : ''}`} 
        />
      </button>
      
      {/* Dropdown Portal */}
      {isOpen && createPortal(
        <div 
          ref={menuRef}
          onKeyDown={handleMenuKeyDown}
          className="custom-select-portal fixed z-[99999] flex flex-col bg-[var(--ui-surface)] border border-[var(--ui-border-soft)] rounded-[var(--ui-radius-control)] overflow-hidden"
          style={{ 
            ...dropdownStyle,
            maxHeight: '260px',
            boxShadow: 'var(--ui-shadow-popover, 0 8px 20px rgba(15,23,42,0.08))',
            animation: 'cs-fade-in 0.15s ease-out',
          }}
        >
          <style>{`
            @keyframes cs-fade-in {
              from { opacity: 0; transform: translateY(-6px) scale(0.98); }
              to   { opacity: 1; transform: translateY(0) scale(1); }
            }
            .custom-select-portal .cs-opt:hover {
              background-color: var(--ui-surface-muted, #f5f8fb);
              color: var(--ui-text, #1e293b);
            }
          `}</style>

          {searchable && (
            <div className="px-2 pt-2 pb-1.5 border-b border-[var(--ui-border-muted,#e8edf5)] shrink-0">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={12} />
                <input 
                  ref={inputRef}
                  type="text" 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Ketik untuk mencari..."
                  className="w-full pl-7 pr-3 py-1.5 bg-[var(--ui-surface-muted,#f5f8fb)] border border-[var(--ui-border-muted,#e8edf5)] rounded-[var(--ui-radius-small)] text-xs font-semibold text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[var(--ui-primary)]"
                  onClick={e => e.stopPropagation()}
                />
              </div>
            </div>
          )}

          <div id={menuId} role="listbox" className="overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
            {filteredOptions.length === 0 ? (
              <div className="px-4 py-5 text-xs font-semibold text-slate-400 text-center">
                Tidak ada pilihan ditemukan
              </div>
            ) : (
              filteredOptions.map((opt, index) => {
                const isSelected = String(opt.value) === String(value);
                const showGroup = opt.group && (index === 0 || filteredOptions[index - 1]?.group !== opt.group);
                return (
                  <Fragment key={`${opt.group ?? ''}-${opt.value ?? ''}-${index}`}>
                    {showGroup && <div role="presentation" className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wide text-[var(--ui-text-muted)]">{opt.group}</div>}
                    <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange?.(opt.value);
                      setIsOpen(false);
                      setSearchTerm("");
                      triggerRef.current?.focus();
                    }}
                    className={`cs-opt w-full text-left flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold border-none transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ui-primary)] disabled:opacity-50 disabled:cursor-not-allowed ${
                      isSelected 
                        ? 'bg-[color-mix(in_srgb,var(--ui-primary,#064e3b)_10%,transparent)] text-[var(--ui-primary,#064e3b)] font-black' 
                        : 'text-slate-600'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check size={13} className="shrink-0 text-[var(--ui-primary,#064e3b)]" strokeWidth={3} />
                    )}
                    </button>
                  </Fragment>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
