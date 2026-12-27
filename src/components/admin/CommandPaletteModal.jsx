import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  ArrowRight,
  Users,
  GraduationCap,
  LayoutDashboard,
  BookOpen,
} from '../ui/publicIconComponents.js';
import { MENU_REGISTRY } from '../../utils/menuRegistry.js';

/**
 * CommandPaletteModal — Pencarian cepat global (Ctrl+K / Cmd+K)
 * untuk pindah menu yang diizinkan atau melompat cepat ke data Guru, Siswa, dan Kelas.
 */
export default function CommandPaletteModal({
  isOpen,
  onClose,
  onSelectTab,
  checkIsAllowed,
  teachers = [],
  staffs = [],
  students = [],
  classes = [],
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const allowedMenus = useMemo(() => {
    const seen = new Set();
    return MENU_REGISTRY.filter((item) => {
      if (!item?.id || !item?.label) return false;
      if (seen.has(item.id)) return false;
      if (typeof checkIsAllowed === 'function' && !checkIsAllowed(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [checkIsAllowed]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [];

    // 1. Menu Navigasi
    const menuMatches = allowedMenus
      .filter((m) => {
        if (!q) return true;
        return (
          String(m.label || '').toLowerCase().includes(q) ||
          String(m.id || '').toLowerCase().includes(q) ||
          String(m.adminGroup || m.section || '').toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 10)
      .map((m) => ({
        key: `menu:${m.id}`,
        category: 'Menu',
        title: m.label,
        subtitle: m.adminGroup || m.section || 'Navigasi Portal',
        tabId: m.id,
        icon: LayoutDashboard,
      }));
    list.push(...menuMatches);

    if (q.length >= 2) {
      // 2. Guru & Staf
      if (typeof checkIsAllowed !== 'function' || checkIsAllowed('guru') || checkIsAllowed('data_pegawai')) {
        const guruTab = typeof checkIsAllowed === 'function' && checkIsAllowed('guru') ? 'guru' : 'data_pegawai';
        const guruMatches = [...(teachers || []), ...(staffs || [])]
          .filter((p) => {
            const name = String(p?.name || p?.nama || '').toLowerCase();
            const code = String(p?.code || p?.staff_code || '').toLowerCase();
            const mapel = String(p?.mapel || '').toLowerCase();
            return name.includes(q) || code.includes(q) || mapel.includes(q);
          })
          .slice(0, 5)
          .map((p, idx) => ({
            key: `person:${p.code || idx}`,
            category: 'Guru & Staf',
            title: p.name || p.nama || p.code,
            subtitle: `${p.code || p.staff_code || '-'} · ${p.mapel && p.mapel !== '-' ? p.mapel : (p.role || 'Pegawai')}`,
            tabId: guruTab,
            icon: Users,
          }));
        list.push(...guruMatches);
      }

      // 3. Siswa
      if (typeof checkIsAllowed !== 'function' || checkIsAllowed('datasiswa') || checkIsAllowed('siswa')) {
        const siswaTab = typeof checkIsAllowed === 'function' && checkIsAllowed('datasiswa') ? 'datasiswa' : 'siswa';
        const studentMatches = (students || [])
          .filter((s) => {
            const name = String(s?.name || s?.nama || '').toLowerCase();
            const nis = String(s?.nis || '').toLowerCase();
            const kelas = String(s?.class_name || s?.kelas || '').toLowerCase();
            return name.includes(q) || nis.includes(q) || kelas.includes(q);
          })
          .slice(0, 5)
          .map((s, idx) => ({
            key: `student:${s.nis || idx}`,
            category: 'Siswa',
            title: s.name || s.nama || s.nis,
            subtitle: `NIS ${s.nis || '-'} · ${s.class_name || s.kelas || 'Kelas'}`,
            tabId: siswaTab,
            icon: GraduationCap,
          }));
        list.push(...studentMatches);
      }

      // 4. Kelas
      if (typeof checkIsAllowed !== 'function' || checkIsAllowed('kelas')) {
        const classMatches = (classes || [])
          .filter((c) => String(c?.name || '').toLowerCase().includes(q) || String(c?.major || '').toLowerCase().includes(q))
          .slice(0, 4)
          .map((c, idx) => ({
            key: `class:${c.name || idx}`,
            category: 'Kelas',
            title: c.name,
            subtitle: c.major ? `Jurusan ${c.major}` : 'Data Kelas',
            tabId: 'kelas',
            icon: BookOpen,
          }));
        list.push(...classMatches);
      }
    }

    return list;
  }, [query, allowedMenus, checkIsAllowed, teachers, staffs, students, classes]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleSelectItem = (item) => {
    if (!item) return;
    onSelectTab?.(item.tabId);
    onClose?.();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose?.();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (event.key === 'Enter' && results[activeIndex]) {
      event.preventDefault();
      handleSelectItem(results[activeIndex]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian Cepat Portal"
      className="fixed inset-0 z-[9999] flex items-start justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6 pt-[8vh] sm:pt-[12vh] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#111114] border border-slate-200/90 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[76dvh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 dark:border-white/10">
          <Search size={17} className="text-slate-400 dark:text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu, nama guru, siswa, NIS, atau kelas..."
            className="flex-1 min-w-0 bg-transparent border-none outline-none text-sm font-semibold text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500"
          />
          <kbd className="hidden sm:inline-flex items-center rounded-md border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:text-zinc-400">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-300 hover:text-slate-800 dark:hover:text-white border-none cursor-pointer shrink-0"
            aria-label="Tutup pencarian cepat"
          >
            <X size={14} />
          </button>
        </div>

        {/* Result List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs font-semibold text-slate-400 dark:text-zinc-500">
              Tidak ditemukan hasil yang cocok untuk &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelectItem(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors border-none cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-100'
                      : 'bg-transparent text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-emerald-100 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-[13px] font-bold truncate leading-tight">
                        {item.title}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400">
                      {item.category}
                    </span>
                    <ArrowRight size={13} className="text-slate-400 dark:text-zinc-500" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2 border-t border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-zinc-400">
          <span>Ketik minimal 2 huruf untuk mencari Guru, Siswa, dan Kelas</span>
          <span className="hidden sm:inline font-mono text-[10px]">↑↓ Pilih · Enter Buka</span>
        </div>
      </div>
    </div>
  );
}
