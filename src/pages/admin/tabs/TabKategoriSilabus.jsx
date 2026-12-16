import React, { useState, useMemo } from 'react';
import { Button, UISelect } from '../../../components/ui.jsx';
import { Edit2, Trash2, BookOpen, Search, X } from '../../../components/ui/publicIconComponents.js';
import { PageHeader } from '../../../components/monitoring/ui/index.js';

const CATEGORY_COLOR_STYLES = {
  blue: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  sky: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  yellow: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  red: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
  purple: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
  teal: 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300',
  cyan: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export default function TabKategoriSilabus(props) {
  const { openModal, syllabusCategories = [], handleRemoveSyllabusCategorySafe, setActiveTab } = props;
  const [searchTerm, setSearchTerm] = useState('');
  const [colorFilter, setColorFilter] = useState('Semua');

  const availableColors = useMemo(() => {
    const set = new Set();
    (syllabusCategories || []).forEach((c) => {
      const color = String(c?.color || 'blue').trim().toLowerCase();
      if (color) set.add(color);
    });
    return ['Semua', ...Array.from(set).sort()];
  }, [syllabusCategories]);

  const filteredCategories = useMemo(() => {
    const q = String(searchTerm || '').trim().toLowerCase();
    return (syllabusCategories || []).filter((c) => {
      const color = String(c?.color || 'blue').trim().toLowerCase();
      const matchColor = colorFilter === 'Semua' || color === colorFilter;
      const matchSearch = !q || String(c?.name || '').toLowerCase().includes(q) || color.includes(q);
      return matchColor && matchSearch;
    });
  }, [syllabusCategories, searchTerm, colorFilter]);

  const hasActiveFilter = Boolean(searchTerm.trim()) || colorFilter !== 'Semua';

  return (
    <div className="flex flex-col gap-4 h-full w-full animate-in fade-in duration-300 relative z-10 pb-10">
      <PageHeader
        title="Kategori Modul Ajar"
        icon={BookOpen}
        description="Kelola kategori untuk mengelompokkan materi modul ajar."
        onBack={setActiveTab ? () => setActiveTab("modul_ajar") : undefined}
      />
      <div className="ui-card bg-white dark:bg-[#111114] rounded-[var(--ui-radius-card)] p-4 sm:p-6 flex flex-col flex-1 overflow-hidden min-h-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama atau warna kategori..."
                className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-zinc-900 rounded-[var(--ui-radius-control)] text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Hapus pencarian kategori"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {availableColors.length > 1 && (
              <UISelect
                prefix="Warna:"
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                className="text-xs font-bold rounded-[var(--ui-radius-control)]"
              >
                {availableColors.map((col) => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </UISelect>
            )}

            {hasActiveFilter && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchTerm('');
                  setColorFilter('Semua');
                }}
                className="h-8 px-2.5 text-xs font-bold gap-1 text-rose-600 dark:text-rose-400"
              >
                <X size={13} />
                <span>Reset</span>
              </Button>
            )}
          </div>

          <Button
            variant="primary"
            onClick={() => openModal("kategori_silabus", "add")}
          >
            Tambah Kategori
          </Button>
        </div>

        <div className="overflow-x-auto flex-1 custom-scrollbar">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50/70 dark:bg-zinc-900/80 sticky top-0 z-10">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Nama Kategori
                </th>
                <th className="px-6 py-3.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Warna / Label
                </th>
                <th className="px-6 py-3.5 text-right text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
              {filteredCategories.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    className="px-6 py-12 text-center text-slate-400 font-medium"
                  >
                    {syllabusCategories.length === 0
                      ? 'Belum ada kategori modul ajar.'
                      : 'Tidak ada kategori yang sesuai filter.'}
                  </td>
                </tr>
              ) : (
                filteredCategories.map((c) => {
                  const colorKey = String(c.color || 'blue').trim().toLowerCase();
                  const badgeStyle = CATEGORY_COLOR_STYLES[colorKey] || CATEGORY_COLOR_STYLES.blue;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-zinc-900/50 transition-colors"
                    >
                      <td className="px-6 py-4 font-bold text-slate-800 dark:text-slate-100">
                        {c.name}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-[var(--ui-radius-small)] text-[10px] font-black uppercase tracking-widest ${badgeStyle}`}
                        >
                          {c.color || 'blue'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openModal("kategori_silabus", "edit", c)}
                            className="cursor-pointer"
                            title="Edit Kategori"
                          >
                            <Edit2 size={14} />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRemoveSyllabusCategorySafe(c.id)}
                            className="cursor-pointer text-rose-500 hover:text-rose-600"
                            title="Hapus Kategori"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
