const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toIsoDate(raw) {
  if (!raw) return '';
  const str = String(raw).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function isoToUtcMs(iso) {
  if (!iso || iso.length !== 10) return NaN;
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatPermitDateRange(startIso, endIso) {
  const sIso = toIsoDate(startIso);
  const eIso = toIsoDate(endIso) || sIso;
  if (!sIso) return '-';

  const [sy, sm, sd] = sIso.split('-').map(Number);
  const [ey, em, ed] = eIso.split('-').map(Number);

  if (sIso === eIso) {
    const dow = SHORT_DAYS_ID[new Date(Date.UTC(sy, sm - 1, sd)).getUTCDay()];
    return `${dow}, ${sd} ${SHORT_MONTHS_ID[sm - 1]} ${sy}`;
  }
  if (sy === ey && sm === em) {
    return `${sd} – ${ed} ${SHORT_MONTHS_ID[sm - 1]} ${sy}`;
  }
  if (sy === ey) {
    return `${sd} ${SHORT_MONTHS_ID[sm - 1]} – ${ed} ${SHORT_MONTHS_ID[em - 1]} ${sy}`;
  }
  return `${sd} ${SHORT_MONTHS_ID[sm - 1]} ${sy} – ${ed} ${SHORT_MONTHS_ID[em - 1]} ${ey}`;
}

/**
 * Mengelompokkan data izin/sakit guru/karyawan pada hari-hari berurutan (rentang)
 * menjadi 1 baris ringkas dengan properti:
 * - recordIds: array semua record_id di dalam rentang
 * - startDate / endDate: tanggal awal & akhir (YYYY-MM-DD)
 * - dayCount: jumlah hari dalam rentang
 * - isRange: boolean (dayCount > 1)
 */
export function groupConsecutivePermits(items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const buckets = new Map();
  for (const item of items) {
    if (!item) continue;
    const iso = toIsoDate(item.tanggal);
    const key = [
      String(item.teacher_code || '').trim().toLowerCase(),
      String(item.person_type || 'guru').trim().toLowerCase(),
      String(item.status || '').trim().toLowerCase(),
      String(item.approval_status || 'approved').trim().toLowerCase(),
      String(item.note || '').trim(),
      String(item.admin_note || '').trim(),
    ].join('||');

    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ item, iso, ms: isoToUtcMs(iso) });
  }

  const grouped = [];

  for (const entries of buckets.values()) {
    entries.sort((a, b) => {
      if (Number.isFinite(a.ms) && Number.isFinite(b.ms)) return a.ms - b.ms;
      return String(a.iso).localeCompare(String(b.iso));
    });

    let current = null;

    const flush = () => {
      if (!current) return;
      const dayCount = current.dates.size || current.recordIds.length || 1;
      grouped.push({
        ...current.base,
        recordIds: current.recordIds,
        startDate: current.startDate,
        endDate: current.endDate,
        dayCount,
        isRange: dayCount > 1,
        groupKey: `${current.base.record_id || current.base.teacher_code}_${current.startDate}_${current.endDate}`,
      });
      current = null;
    };

    for (const entry of entries) {
      const { item, iso, ms } = entry;
      if (!current) {
        current = {
          base: item,
          recordIds: item.record_id ? [item.record_id] : [],
          dates: new Set(iso ? [iso] : []),
          startDate: iso,
          endDate: iso,
          lastMs: ms,
        };
        continue;
      }

      const diffDays =
        Number.isFinite(ms) && Number.isFinite(current.lastMs)
          ? Math.round((ms - current.lastMs) / 86400000)
          : Infinity;

      if (diffDays === 0 || diffDays === 1) {
        if (item.record_id && !current.recordIds.includes(item.record_id)) {
          current.recordIds.push(item.record_id);
        }
        if (iso) current.dates.add(iso);
        if (iso && iso > current.endDate) current.endDate = iso;
        if (Number.isFinite(ms)) current.lastMs = ms;
        if (!current.base.gdrive_url && item.gdrive_url) {
          current.base = { ...current.base, gdrive_url: item.gdrive_url };
        }
      } else {
        flush();
        current = {
          base: item,
          recordIds: item.record_id ? [item.record_id] : [],
          dates: new Set(iso ? [iso] : []),
          startDate: iso,
          endDate: iso,
          lastMs: ms,
        };
      }
    }
    flush();
  }

  return grouped.sort((a, b) => {
    const cmpEnd = String(b.endDate || '').localeCompare(String(a.endDate || ''));
    if (cmpEnd !== 0) return cmpEnd;
    const cmpStart = String(b.startDate || '').localeCompare(String(a.startDate || ''));
    if (cmpStart !== 0) return cmpStart;
    return String(a.name || a.teacher_code || '').localeCompare(String(b.name || b.teacher_code || ''), 'id');
  });
}
