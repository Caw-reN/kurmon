export function createNisResolver(values) {
  const exact = new Map();
  for (const value of values) {
    const id = String(value ?? '').trim();
    if (id) exact.set(id.toLowerCase(), id);
  }
  const suffixes = new Map();
  for (const nis of exact.values()) {
    if (!/^\d{9}$/.test(nis)) continue;
    const suffix = nis.slice(1);
    suffixes.set(suffix, suffixes.has(suffix) ? null : nis);
  }
  const resolve = value => {
    const id = String(value ?? '').trim().toLowerCase();
    return exact.get(id) ?? suffixes.get(id) ?? null;
  };
  resolve.isAmbiguous = value => {
    const id = String(value ?? '').trim();
    return !exact.has(id) && suffixes.get(id) === null;
  };
  return resolve;
}

export async function loadNisResolver(pool) {
  const { rows } = await pool.query("SELECT COALESCE(NULLIF(payload->>'nis', ''), NULLIF(payload->>'code', ''), id) AS nis FROM mst_students");
  return createNisResolver(rows.map(row => row.nis));
}
