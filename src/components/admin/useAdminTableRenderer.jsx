import React from'react';
import { cn } from'@/lib/utils';
import { normalizeText } from'../../utils/adminHelpers.js';
import { DEFAULT_TABLE_SORTS, TABLE_SORT_OPTIONS } from'../../utils/constants.js';
import { ArrowUpDown, Search, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, X } from'../ui/publicIconComponents.js';
import { UISelect, Button } from'../ui.jsx';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from'../ui/table.jsx';
import { PageHeader } from '../monitoring/ui/index.js';


const CANONICAL_TAB_MAP = {
  datasiswa: "siswa",
  dataguru: "guru"
};

const SERVER_SUPPORTED_FILTERS = {
  siswa: ["class_name"],
  guru: ["type", "role"],
  karyawan: ["division"]
};

const TAB_FILTER_KEYS = {
  jurusan: [
    { key: "rombelStatus", label: "Status Rombel" }
  ],
  kelas: [
    { key: "grade", label: "Tingkat", derived: true },
    { key: "major", label: "Jurusan" },
    { key: "homeroomStatus", label: "Status Wali", derived: true }
  ],
  guru: [
    { key: "type", label: "Kategori" },
    { key: "role", label: "Peran" },
    { key: "preferredGrade", label: "Prioritas Tingkat" }
  ],
  mapel: [
    { key: "grade", label: "Tingkat" },
    { key: "major", label: "Jurusan" },
    { key: "roomType", label: "Tipe Ruang" }
  ],
  ruangan: [
    { key: "type", label: "Tipe Ruang" },
    { key: "major", label: "Jurusan" },
    { key: "targetGrade", label: "Target Tingkat" },
    { key: "priorityStatus", label: "Prioritas", derived: true }
  ],
  karyawan: [
    { key: "division", label: "Divisi" }
  ],
  siswa: [
    { key: "grade", label: "Tingkat", derived: true },
    { key: "major", label: "Jurusan", derived: true },
    { key: "class_name", label: "Kelas", altKeys: ["kelas", "class"] },
    { key: "gender", label: "Gender", derived: true }
  ],
  beban: [
    { key: "targetGrade", label: "Tingkat" },
    { key: "targetMajor", label: "Jurusan" }
  ]
};

const extractGradeFromText = (text) => {
  const match = String(text || "").trim().match(/^(XII|XI|X)\b/i);
  return match ? match[1].toUpperCase() : "";
};

const extractMajorFromClass = (className, classesList = []) => {
  const cls = String(className || "").trim();
  if (!cls) return "";
  const found = (classesList || []).find((c) => String(c?.name || "").trim().toLowerCase() === cls.toLowerCase());
  if (found?.major) return String(found.major).trim();
  const match = cls.match(/^(?:XII|XI|X)\s+([A-Za-z0-9/]+)/i);
  return match ? match[1].toUpperCase() : "";
};

const extractFilterFieldValue = (tabKey, item, filterKey, altKeys = [], classesList = []) => {
  if (!item) return "";
  if (filterKey === "grade" && (tabKey === "siswa" || tabKey === "kelas")) {
    const direct = item.grade || item.tingkat;
    if (direct) return String(direct).trim().toUpperCase();
    const clsName = tabKey === "siswa" ? (item.class_name || item.kelas || item.class) : item.name;
    return extractGradeFromText(clsName);
  }
  if (filterKey === "major" && tabKey === "siswa") {
    const direct = item.major || item.jurusan;
    if (direct) return String(direct).trim();
    return extractMajorFromClass(item.class_name || item.kelas || item.class, classesList);
  }
  if (filterKey === "gender" && tabKey === "siswa") {
    const g = String(item.gender || item.jenis_kelamin || "").trim().toUpperCase();
    if (g === "L" || g.startsWith("LAKI")) return "Laki-laki";
    if (g === "P" || g.startsWith("PEREM")) return "Perempuan";
    return "";
  }
  if (filterKey === "homeroomStatus" && tabKey === "kelas") {
    const hr = String(item.homeroom || "").trim();
    return hr && hr !== "-" ? "Memiliki Wali" : "Tanpa Wali";
  }
  if (filterKey === "priorityStatus" && tabKey === "ruangan") {
    return item.isPriority || item.priority ? "Prioritas" : "Reguler";
  }

  let val = item[filterKey];
  if (val === undefined && altKeys) {
    for (const alt of altKeys) {
      if (item[alt] !== undefined) {
        val = item[alt];
        break;
      }
    }
  }
  return val;
};

export function useAdminTableRenderer(context) {
  const {
    activeTab,
    getTabPermissionLevel,
    activeUserRole,
    getActiveSortConfig,
    selectedRows,
    getSearchTextForTab,
    searchTerm,
    getTableSort,
    itemsPerPage,
    tablePage,
    getRowKeyForTab,
    tabSubtitles,
    setSearchTerm,
    setTablePage,
    handleSelectAll,
    handleSort,
    renderTableFilters,
    handleBulkDelete,
    setShowImportModal,
    openModal,
    deletedHistory,
    undoLastDelete,
    handleResetRuangan,
    setItemsPerPage,
    setTableSorts,
    updateSelectionForTab,
    currentUser,
    classes
  } = context;

  const [showRowsDropdown, setShowRowsDropdown] = React.useState(false);
  const [tableFilters, setTableFilters] = React.useState({});

  const [serverData, setServerData] = React.useState({});
  const [serverTotal, setServerTotal] = React.useState({});
  const [isLoadingServerData, setIsLoadingServerData] = React.useState(false);

  // Map semua alias activeTab ke canonical key yang digunakan server-side
  const getTabsToFetch = (tab) => {
    if (tab === "data_pegawai") return ["guru", "karyawan"];
    if (["guru", "dataguru"].includes(tab)) return ["guru"];
    if (["siswa", "datasiswa"].includes(tab)) return ["siswa"];
    if (tab === "karyawan") return ["karyawan"];
    return [];
  };

  React.useEffect(() => {
    const tabsToFetch = getTabsToFetch(activeTab);
    if (tabsToFetch.length === 0) return;
    const authToken = currentUser?.authToken || '';
    if (!authToken) return;
    
    const fetchServerData = async () => {
      setIsLoadingServerData(true);
      try {
        await Promise.all(tabsToFetch.map(async (canonicalTab) => {
          const page = typeof tablePage === 'object' ? (tablePage[canonicalTab] || 1) : (tablePage || 1);
          const search = searchTerm || "";
          
          let filterQuery = "";
          if (canonicalTab === "siswa") {
            const classFilter = tableFilters[`siswa_class_name`] || "Semua";
            if (classFilter !== "Semua") filterQuery += `&class_name=${encodeURIComponent(classFilter)}`;
          } else if (canonicalTab === "guru") {
            const typeFilter = tableFilters[`guru_type`] || "Semua";
            const roleFilter = tableFilters[`guru_role`] || "Semua";
            if (typeFilter !== "Semua") filterQuery += `&type=${encodeURIComponent(typeFilter)}`;
            if (roleFilter !== "Semua") filterQuery += `&role=${encodeURIComponent(roleFilter)}`;
          } else if (canonicalTab === "karyawan") {
            const divFilter = tableFilters[`karyawan_division`] || "Semua";
            if (divFilter !== "Semua") filterQuery += `&division=${encodeURIComponent(divFilter)}`;
          }
          
          const apiPath = canonicalTab === "karyawan" ? "staffs" : canonicalTab === "guru" ? "teachers" : "students";
          const res = await fetch(`/api/${apiPath}?page=${page}&limit=${itemsPerPage}&search=${encodeURIComponent(search)}${filterQuery}`, {
            headers: { Authorization: `Bearer ${authToken}` }
          });
          const json = await res.json();
          
          if (json.ok) {
            setServerData(prev => ({ ...prev, [canonicalTab]: json.data }));
            setServerTotal(prev => ({ ...prev, [canonicalTab]: json.meta.total }));
          }
        }));
      } catch (err) {
        console.error("Failed to fetch server data", err);
      } finally {
        setIsLoadingServerData(false);
      }
    };
    
    const timeout = setTimeout(fetchServerData, 300);
    return () => clearTimeout(timeout);
  }, [activeTab, tablePage, searchTerm, itemsPerPage, tableFilters, currentUser?.authToken]);
  const renderTable = (title, columns, data, renderRow, options = {}) => {
    const rawTabKey = options.tabKey || activeTab;
    const tabKey = CANONICAL_TAB_MAP[rawTabKey] || rawTabKey;
    const permLevel = getTabPermissionLevel(rawTabKey);
    const isViewOnly = permLevel ==="view" || (permLevel ==="otomatis" && activeUserRole ==="kepsek");

    // Dynamic Filter lists & application
    const activeFilters = TAB_FILTER_KEYS[tabKey] || [];
    const isServerSide = ["siswa", "guru", "karyawan"].includes(tabKey);
    const hasClientOnlyFilter = isServerSide && activeFilters.some((f) => {
      const val = tableFilters[`${tabKey}_${f.key}`] || "Semua";
      return val !== "Semua" && !(SERVER_SUPPORTED_FILTERS[tabKey] || []).includes(f.key);
    });

    const getFilterValues = (filterKey, altKeys = []) => {
      const values = new Set();
      if (tabKey === "siswa" && filterKey === "class_name") {
        (classes || []).forEach(c => { if (c?.name) values.add(c.name); });
      }
      if (tabKey === "siswa" && filterKey === "grade") {
        ["X", "XI", "XII"].forEach(v => values.add(v));
      }
      if (tabKey === "siswa" && filterKey === "major") {
        (classes || []).forEach(c => { if (c?.major) values.add(c.major); });
      }
      if (tabKey === "siswa" && filterKey === "gender") {
        ["Laki-laki", "Perempuan"].forEach(v => values.add(v));
      }
      if (tabKey === "guru" && filterKey === "type") {
        ["Umum", "Kejuruan", "BP/BK", "Agama", "Lainnya"].forEach(v => values.add(v));
      }
      if (tabKey === "guru" && filterKey === "role") {
        ["guru", "waka", "kepsek", "kurikulum", "kesiswaan", "admin", "superadmin"].forEach(v => values.add(v));
      }
      if (tabKey === "karyawan" && filterKey === "division") {
        ["Tata Usaha", "Kebersihan", "Keamanan", "Perpustakaan", "Teknisi", "Lainnya"].forEach(v => values.add(v));
      }
      (data || []).forEach(item => {
        const val = extractFilterFieldValue(tabKey, item, filterKey, altKeys, classes);
        if (val) {
          String(val).split(",").map(v => v.trim()).filter(Boolean).forEach(v => {
            const lowerV = v.toLowerCase();
            if (lowerV !=="semua" && lowerV !=="all") {
              values.add(v);
            }
          });
        }
      });
      return ["Semua", ...Array.from(values).sort()];
    };

    let processedData = data || [];
    activeFilters.forEach(f => {
      const selectedValue = tableFilters[`${tabKey}_${f.key}`] ||"Semua";
      if (selectedValue !=="Semua") {
        processedData = processedData.filter(item => {
          const val = extractFilterFieldValue(tabKey, item, f.key, f.altKeys, classes);
          if (!val) return false;
          const itemValues = String(val).split(",").map(v => v.trim().toLowerCase());
          return itemValues.includes(selectedValue.toLowerCase());
        });
      }
    });

    const hasActiveTableFilters = Boolean(String(searchTerm || "").trim()) || activeFilters.some(f => (tableFilters[`${tabKey}_${f.key}`] || "Semua") !== "Semua");
    const resetActiveTableFilters = () => {
      setSearchTerm("");
      setTableFilters(prev => {
        const next = { ...prev };
        activeFilters.forEach(f => {
          delete next[`${tabKey}_${f.key}`];
        });
        return next;
      });
      setTablePage(1);
    };

    const sortOptions = options.sortOptions || TABLE_SORT_OPTIONS[tabKey] || [];
    const sortConfig = getActiveSortConfig(tabKey);
    const selectedKeys = selectedRows[tabKey] || [];
    
    let paginatedData = [];
    let totalPages = 1;
    let actualTotal = 0;
    
    if (isServerSide && !hasClientOnlyFilter && serverData[tabKey] !== undefined) {
      paginatedData = serverData[tabKey] || [];
      actualTotal = serverTotal[tabKey] || 0;
      totalPages = Math.ceil(actualTotal / itemsPerPage) || 1;
    } else {
      const filteredData = processedData.filter(item => normalizeText(getSearchTextForTab(tabKey, item)).includes(normalizeText(searchTerm)));
      const sortedData = getTableSort(tabKey, filteredData);
      
      actualTotal = sortedData.length;
      totalPages = Math.ceil(actualTotal / itemsPerPage) || 1;
      const safeTablePage = Math.max(1, Math.min(typeof tablePage === 'object' ? (tablePage[tabKey] || 1) : (tablePage || 1), totalPages));
      paginatedData = sortedData.slice((safeTablePage - 1) * itemsPerPage, safeTablePage * itemsPerPage);
    }
    
    const safeTablePage = Math.max(1, Math.min(typeof tablePage === 'object' ? (tablePage[tabKey] || 1) : (tablePage || 1), totalPages));
    const visibleKeys = paginatedData.map(item => getRowKeyForTab(tabKey, item));
    const allVisibleSelected = visibleKeys.length > 0 && visibleKeys.every(key => selectedKeys.includes(key));
    const selectedCount = selectedKeys.length;

    const defaultSubtitles = {
      siswa: "Kelola data induk siswa, kelas, jurusan, serta status keaktifan akademik siswa.",
      kelas: "Kelola data rombongan belajar (rombel), tingkat kelas, dan wali kelas.",
      jurusan: "Kelola daftar kompetensi keahlian dan konsentrasi keahlian sekolah.",
      data_pegawai: "Kelola data induk seluruh pegawai sekolah, guru, serta staf tata usaha.",
      guru: "Kelola data induk guru, beban mengajar, dan target jam mengajar.",
      karyawan: "Kelola data induk staf dan karyawan sekolah serta status absensi.",
      mapel: "Kelola daftar mata pelajaran beserta alokasi waktu dan jenis ruangannya.",
      ruangan: "Kelola sarana prasarana sekolah, daftar ruangan kelas, laboratorium, dan bengkel.",
      fasilitas: "Kelola sarana prasarana sekolah, daftar ruangan kelas, laboratorium, dan bengkel.",
      beban: "Kelola dan susun pembagian beban mengajar guru untuk setiap mata pelajaran.",
    };

    const actualPageHeader = options.pageHeader !== undefined 
      ? options.pageHeader 
      : <PageHeader 
          title={title} 
          description={(tabSubtitles && tabSubtitles[tabKey]) || defaultSubtitles[tabKey] || `Kelola & pantau data ${title.toLowerCase()} sekolah secara terpusat.`} 
        />;

    return (
      <div className="flex flex-col gap-4 w-full animate-in fade-in duration-300 relative z-10">
        {actualPageHeader}
        <section className="ui-card rounded-[var(--ui-radius-card)] bg-white flex flex-col flex-1 overflow-hidden layout-contained">
          {options.customTabs && (
            <div className="px-4 pt-4 pb-2 border-b border-border bg-muted/30">
              {options.customTabs}
            </div>
          )}

          {/* Toolbar */}
          <div className="p-3.5 md:p-4 border-b border-border bg-white flex flex-col gap-3 shrink-0 filter-reflow-isolated">
            {/* Top Toolbar Row: Search Input + Primary Actions */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-0 w-full md:max-w-lg">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={`Cari ${title.toLowerCase().startsWith('kelola ') ? title.slice(7).toLowerCase() : title.toLowerCase()}...`}
                  value={searchTerm}
                  onChange={e => { setSearchTerm(e.target.value); setTablePage(1); }}
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200/80 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-[var(--ui-primary)] focus:bg-white focus:ring-2 focus:ring-[var(--ui-primary)]/20 transition-all placeholder:text-slate-400 shadow-2xs"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 justify-start md:justify-end">
                {options.customHeaderButtons}

                {!isViewOnly && (
                  <Button 
                    type="button"
                    variant="outline" 
                    onClick={() => openModal("bulk","add")} 
                    className="text-xs font-bold gap-1.5 rounded-lg border-slate-200/90 hover:bg-slate-50 text-slate-700 h-8.5 shadow-2xs transition-all"
                  >
                    Import Teks
                  </Button>
                )}

                {deletedHistory.length > 0 && (
                  <Button 
                    type="button"
                    variant="outline" 
                    onClick={undoLastDelete} 
                    className="text-xs font-bold gap-1.5 rounded-lg border-slate-200/90 text-slate-700 hover:bg-slate-50 h-8.5 shadow-2xs transition-all"
                  >
                    Undo Hapus
                  </Button>
                )}

                {selectedCount > 0 && !isViewOnly && (
                  <>
                    <Button 
                      type="button"
                      variant="outline" 
                      onClick={() => openModal('bulk_edit', 'edit', { tabKey, ids: selectedKeys })} 
                      className="text-xs font-bold gap-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200 rounded-lg h-8.5 shadow-2xs transition-all"
                    >
                      Edit Massal ({selectedCount})
                    </Button>
                    <Button 
                      type="button"
                      variant="destructive" 
                      onClick={() => handleBulkDelete(tabKey, selectedKeys)} 
                      className="text-xs font-bold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg h-8.5 shadow-2xs transition-all"
                    >
                      Hapus ({selectedCount})
                    </Button>
                  </>
                )}

                {tabKey === "ruangan" && (
                  <Button 
                    type="button"
                    variant="destructive" 
                    onClick={handleResetRuangan} 
                    className="text-xs font-bold gap-1.5 rounded-lg h-8.5 shadow-2xs transition-all"
                  >
                    Kosongkan Semua
                  </Button>
                )}

                {!isViewOnly && (
                  <Button 
                    type="button"
                    onClick={() => openModal(tabKey,"add")} 
                    className="text-xs font-extrabold gap-1.5 bg-[var(--ui-primary)] hover:opacity-90 text-white rounded-lg px-3.5 h-8.5 active:scale-95 transition-all border-none shadow-2xs"
                  >
                    Tambah Data
                  </Button>
                )}
              </div>
            </div>

            {/* Bottom Toolbar Row: Stats Info + Filters & Sorting */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-500 flex items-center gap-2">
                <span>Menampilkan <strong className="text-slate-800">{paginatedData.length}</strong> dari total {actualTotal} data</span>
                {selectedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-black">
                    {selectedCount} Dipilih
                  </span>
                )}
              </div>

              {/* Filters & Sorting Controls */}
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {sortOptions.length > 0 && (
                  <div className="flex items-center gap-1">
                    <UISelect
                      prefix="Sort:"
                      value={sortConfig.key}
                      onChange={e => setTableSorts(prev => ({
                        ...prev,
                        [tabKey]: { ...(prev[tabKey] || DEFAULT_TABLE_SORTS[tabKey]), key: e.target.value }
                      }))}
                      className="text-xs font-bold border-slate-200 rounded-lg"
                    >
                      {sortOptions.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </UISelect>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setTableSorts(prev => ({
                        ...prev,
                        [tabKey]: { ...(prev[tabKey] || DEFAULT_TABLE_SORTS[tabKey]), dir: sortConfig.dir === "asc" ? "desc" : "asc" }
                      }))}
                      title={sortConfig.dir === "asc" ? "Urutan A-Z" : "Urutan Z-A"}
                      className="h-8 w-8 rounded-lg border-slate-200"
                    >
                      <ArrowUpDown size={13} />
                    </Button>
                  </div>
                )}

                {/* Dynamic Filters */}
                {activeFilters.map(f => {
                  const optionsList = getFilterValues(f.key, f.altKeys);
                  if (optionsList.length <= 1) return null;
                  const currentValue = tableFilters[`${tabKey}_${f.key}`] || "Semua";
                  return (
                    <div key={f.key} className="flex items-center gap-1">
                      <UISelect
                        prefix={`${f.label}:`}
                        value={currentValue}
                        onChange={e => {
                          setTableFilters(prev => ({
                            ...prev,
                            [`${tabKey}_${f.key}`]: e.target.value
                          }));
                          setTablePage(1);
                        }}
                        className="text-xs font-bold border-slate-200 rounded-lg"
                      >
                        {optionsList.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </UISelect>
                    </div>
                  );
                })}

                {hasActiveTableFilters && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={resetActiveTableFilters}
                    className="h-8 px-2.5 text-xs font-bold gap-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    title="Reset pencarian & semua filter aktif"
                  >
                    <X size={13} />
                    <span>Reset</span>
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-1">
            <Table label={title}>
              <TableHeader className="bg-muted/50 sticky top-0 z-10">
                <TableRow className="border-border">
                  <TableHead className="w-10 text-center px-3">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={e => updateSelectionForTab(tabKey, current => {
                        const currentSet = new Set(current);
                        if (e.target.checked) {
                          visibleKeys.forEach(key => currentSet.add(key));
                        } else {
                          visibleKeys.forEach(key => currentSet.delete(key));
                        }
                        return [...currentSet];
                      })}
                      className="accent-primary cursor-pointer w-3.5 h-3.5"
                      aria-label={`Pilih semua ${tabKey} yang tampil`}
                    />
                  </TableHead>
                  <TableHead 
                    className="w-12 text-center text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-3 cursor-pointer hover:bg-muted/80 transition-colors select-none"
                    onClick={() => {
                      const numberKey = tabKey === "guru" || tabKey === "karyawan" ? "code" : tabKey === "siswa" ? "nis" : tabKey === "ruangan" ? "id" : tabKey === "beban" ? "teacherCode" : "code";
                      setTableSorts(prev => {
                        const current = prev[tabKey] || DEFAULT_TABLE_SORTS[tabKey] || { key: numberKey, dir: "asc" };
                        return {
                          ...prev,
                          [tabKey]: { key: numberKey, dir: current.key === numberKey && current.dir === "asc" ? "desc" : "asc" }
                        };
                      });
                    }}
                    title="Klik untuk mengurutkan berdasarkan Nomor/Kode"
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>No</span>
                      {(sortConfig.key === "code" || sortConfig.key === "nis" || sortConfig.key === "id" || sortConfig.key === "teacherCode") && (
                        sortConfig.dir === "asc" ? <ChevronUp size={11} className="text-primary inline shrink-0" /> : <ChevronDown size={11} className="text-primary inline shrink-0" />
                      )}
                    </div>
                  </TableHead>
                  {columns.map((col, idx) => {
                    const name = String(col).toLowerCase();
                    let alignClass = "text-left";
                    if (
                      name.includes("kode") || 
                      name.includes("nis") || 
                      name.includes("wali") || 
                      name.includes("jp") || 
                      name.includes("alat") || 
                      name.includes("status") || 
                      name.includes("hari") || 
                      name.includes("jam") ||
                      name.includes("lantai")
                    ) {
                      alignClass = "text-center";
                    }

                    const getSortKeyForCol = (colStr) => {
                      const s = String(colStr).toLowerCase();
                      if (s.includes("kode") || s.includes("nis") || s.includes("id ruang")) {
                        return tabKey === "guru" || tabKey === "karyawan" ? "code" : tabKey === "siswa" ? "nis" : tabKey === "ruangan" ? "id" : "code";
                      }
                      if (s.includes("nama")) return "name";
                      if (s.includes("jurusan")) return "major";
                      if (s.includes("tingkat")) return "grade";
                      if (s.includes("divisi")) return "division";
                      if (s.includes("tipe") || s.includes("kategori")) return "type";
                      if (s.includes("jp")) return "targetWeeklyJp";
                      return null;
                    };

                    const targetSortKey = getSortKeyForCol(col);
                    const isActiveSort = targetSortKey && sortConfig.key === targetSortKey;

                    return (
                      <TableHead 
                        key={idx} 
                        className={cn(
                          "text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 select-none",
                          alignClass,
                          targetSortKey ? "cursor-pointer hover:bg-muted/80 hover:text-foreground transition-colors" : ""
                        )}
                        onClick={() => {
                          if (!targetSortKey) return;
                          setTableSorts(prev => {
                            const current = prev[tabKey] || DEFAULT_TABLE_SORTS[tabKey] || { key: targetSortKey, dir: "asc" };
                            return {
                              ...prev,
                              [tabKey]: { key: targetSortKey, dir: current.key === targetSortKey && current.dir === "asc" ? "desc" : "asc" }
                            };
                          });
                        }}
                        title={targetSortKey ? `Klik untuk mengurutkan berdasarkan ${col}` : undefined}
                      >
                        <div className={cn("flex items-center gap-1", alignClass === "text-center" ? "justify-center" : "justify-start")}>
                          <span>{col}</span>
                          {isActiveSort && (
                            <span className="inline-flex items-center text-primary ml-0.5">
                              {sortConfig.dir === "asc" ? (
                                <ChevronUp size={11} strokeWidth={2.6} />
                              ) : (
                                <ChevronDown size={11} strokeWidth={2.6} />
                              )}
                            </span>
                          )}
                        </div>
                      </TableHead>
                    );
                  })}
                  <TableHead className="text-right text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3">
                    Aksi
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoadingServerData ? (
                  <TableRow>
                    <TableCell colSpan={columns.length + 3} className="px-6 py-14 text-center">
                      <div className="mx-auto mb-2 w-6 h-6 border-2 border-[var(--ui-primary)] border-t-transparent rounded-full animate-spin"></div>
                      <p className="text-sm font-semibold text-foreground">Memuat data...</p>
                    </TableCell>
                  </TableRow>
                ) : paginatedData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length + 3} className="px-6 py-14 text-center">
                      <Search size={22} className="mx-auto mb-2 text-muted-foreground/40" />
                      <p className="text-sm font-semibold text-foreground">Tidak ada data yang cocok.</p>
                      <p className="mt-1 text-xs text-muted-foreground">Coba ubah kata pencarian atau tambah data baru.</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedData.map((item, idx) => renderRow(item, idx, selectedKeys.includes(getRowKeyForTab(tabKey, item))))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination — always visible */}
          <div className="p-2.5 border-t border-border bg-muted/20 flex items-center justify-between shrink-0 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-medium">
                  {actualTotal === 0 ? 0 : (safeTablePage - 1) * itemsPerPage + 1}–{Math.min(safeTablePage * itemsPerPage, actualTotal)} dari {actualTotal}
                </span>
                <div className="relative inline-block text-left">
                  <button
                    type="button"
                    onClick={() => setShowRowsDropdown(!showRowsDropdown)}
                    className="h-6 rounded-md border border-border bg-card px-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition-all flex items-center gap-1 cursor-pointer select-none"
                  >
                    <span>{itemsPerPage} baris</span>
                    <ChevronDown size={11} className="text-slate-400 shrink-0" />
                  </button>

                  {showRowsDropdown && (
                    <>
                      <div 
                        className="fixed inset-0 z-40 bg-transparent" 
                        onClick={() => setShowRowsDropdown(false)}
                      />
                      <div className="absolute left-0 bottom-7 min-w-[90px] bg-card border border-slate-200/80 rounded-lg p-1 z-50 flex flex-col gap-0.5 animate-in fade-in slide-in-from-bottom-1 duration-150">
                        {[20, 50, 100].map(val => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              setItemsPerPage(val);
                              setTablePage(p => ({ ...p, [tabKey]: 1 }));
                              setShowRowsDropdown(false);
                            }}
                            className={cn("w-full text-left px-2.5 py-1.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer",
                              itemsPerPage === val 
                                ?"bg-primary text-white" 
                                :"text-slate-600 hover:bg-slate-50 hover:text-slate-800"
                            )}
                          >
                            {val} baris
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setTablePage(p => ({ ...p, [tabKey]: Math.max(1, (p[tabKey] || 1) - 1) }))}
                  disabled={safeTablePage === 1}
                >
                  <ChevronLeft size={13} />
                </Button>
                <span className="text-[11px] font-medium text-muted-foreground px-2">
                  {safeTablePage} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setTablePage(p => ({ ...p, [tabKey]: Math.min(totalPages, (p[tabKey] || 1) + 1) }))}
                  disabled={safeTablePage === totalPages}
                >
                  <ChevronRight size={13} />
                </Button>
              </div>
            </div>
        </section>
      </div>
    );
  };

  return { renderTable };
}
