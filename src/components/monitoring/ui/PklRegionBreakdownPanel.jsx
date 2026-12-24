import React from 'react';
import { MapPin, Building2, Compass, X, Users } from '../../ui/publicIconComponents.js';

/**
 * Panel rincian sebaran wilayah PKL berbasis hirarki (Daerah Induk -> Sub-Daerah).
 * - Mode publik (`isPublic={true}`): menampilkan SEBARAN LOKASI SAJA tanpa data siswa.
 * - Mode internal (`isPublic={false}`): menampilkan jumlah lokasi sekaligus total siswa ditempatkan.
 */
export default function PklRegionBreakdownPanel({
  breakdown = [],
  totalLocations = 0,
  selectedRegion = 'ALL',
  selectedSubRegion = 'ALL',
  onSelectRegion,
  onSelectSubRegion,
  onReset,
  isPublic = false,
  compact = false,
}) {
  if (!Array.isArray(breakdown) || breakdown.length === 0) return null;

  const hasSelection = selectedRegion !== 'ALL' || selectedSubRegion !== 'ALL';
  const totalEstimated = breakdown.reduce((sum, item) => sum + (item.estimatedGpsCount || 0), 0);

  return (
    <section
      aria-label="Sebaran Wilayah Lokasi PKL"
      className={`bg-white rounded-[var(--ui-radius-card,16px)] border border-slate-200/80 shadow-2xs ${
        compact ? 'p-3 sm:p-3.5' : 'p-3.5 sm:p-4'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center shrink-0">
            <Compass size={14} />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-black text-slate-800 leading-tight">
              Sebaran Wilayah Lokasi PKL
            </h3>
            <p className="text-[10.5px] font-medium text-slate-500">
              {isPublic
                ? `${totalLocations} lokasi mitra di ${breakdown.length} wilayah (publik: hanya sebaran lokasi, tanpa data siswa)`
                : `${totalLocations} lokasi mitra di ${breakdown.length} wilayah utama — klik daerah atau sub-daerah untuk fokus peta`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {totalEstimated > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small,8px)] bg-amber-50 text-amber-700 border border-amber-200/80 text-[10px] font-bold">
              <MapPin size={11} />
              <span>{totalEstimated} titik estimasi wilayah</span>
            </span>
          )}
          {hasSelection && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ui-radius-small,8px)] bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-[10.5px] font-bold cursor-pointer transition-colors"
            >
              <X size={11} />
              <span>Semua Wilayah</span>
            </button>
          )}
        </div>
      </div>

      {/* Parent Region Cards with Nested Sub-Region Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {breakdown.map((group) => {
          const isParentSelected = selectedRegion === group.region;
          return (
            <div
              key={group.region}
              className={`rounded-xl border p-3 transition-all ${
                isParentSelected
                  ? 'border-[var(--ui-primary,#059669)] bg-emerald-50/40 shadow-xs'
                  : 'border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-slate-300'
              }`}
            >
              {/* Parent Region Row */}
              <button
                type="button"
                onClick={() => {
                  if (!onSelectRegion) return;
                  if (isParentSelected && selectedSubRegion === 'ALL') {
                    onSelectRegion('ALL', null);
                  } else {
                    onSelectRegion(group.region, group.center);
                  }
                }}
                className="w-full flex items-center justify-between gap-2 text-left bg-transparent border-none p-0 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isParentSelected ? 'bg-[var(--ui-primary,#059669)]' : 'bg-slate-400'
                    }`}
                  />
                  <span className="text-xs sm:text-[13px] font-black text-slate-800 truncate">
                    {group.region}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small,8px)] border text-[10.5px] font-black shadow-2xs ${
                      isParentSelected
                        ? 'bg-[var(--ui-primary,#059669)] text-white border-transparent'
                        : 'bg-white text-slate-700 border-slate-200/80'
                    }`}
                  >
                    <Building2 size={10} />
                    <span>{group.locationCount} Lokasi</span>
                  </span>
                  {!isPublic && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small,8px)] bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-bold">
                      <Users size={10} />
                      <span>{group.studentCount}</span>
                    </span>
                  )}
                </div>
              </button>

              {/* Sub-Region Breakdown Pills */}
              {Array.isArray(group.subRegions) && group.subRegions.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap gap-1.5">
                  {group.subRegions.map((sub) => {
                    const isSubSelected =
                      isParentSelected && selectedSubRegion === sub.subRegion;
                    return (
                      <button
                        key={`${group.region}-${sub.subRegion}`}
                        type="button"
                        onClick={() => {
                          if (!onSelectSubRegion) return;
                          if (isSubSelected) {
                            onSelectSubRegion(group.region, 'ALL', group.center);
                          } else {
                            onSelectSubRegion(group.region, sub.subRegion, sub.center);
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--ui-radius-small,8px)] border text-[10px] font-bold cursor-pointer transition-all ${
                          isSubSelected
                            ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200/80 hover:border-slate-300 hover:text-slate-900'
                        }`}
                        title={
                          isPublic
                            ? `${sub.subRegion}: ${sub.locationCount} lokasi PKL`
                            : `${sub.subRegion}: ${sub.locationCount} lokasi · ${sub.studentCount} siswa`
                        }
                      >
                        <span className="truncate max-w-[140px]">{sub.subRegion}</span>
                        <span
                          className={`px-1.5 py-0 rounded-md text-[9.5px] font-black ${
                            isSubSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {sub.locationCount}
                        </span>
                        {!isPublic && sub.studentCount > 0 && (
                          <span
                            className={`text-[9.5px] font-bold ${
                              isSubSelected ? 'text-emerald-200' : 'text-emerald-700'
                            }`}
                          >
                            ({sub.studentCount})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
