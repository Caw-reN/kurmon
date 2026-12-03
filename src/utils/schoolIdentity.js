export const DEFAULT_SCHOOL_NAME = 'SMK Karya Guna 2 Bekasi';

const LEGACY_SCHOOL_NAME_PATTERNS = [
  /smk\s+negeri\s+1/i,
  /integrated\s+school/i,
  /smk\s*\/\s*sma\s+kurmon/i,
];

export function isLegacySchoolName(value) {
  const name = String(value || '').trim();
  return Boolean(name) && LEGACY_SCHOOL_NAME_PATTERNS.some((pattern) => pattern.test(name));
}

export function resolveSchoolName(...candidates) {
  const validName = candidates
    .map((value) => String(value || '').trim())
    .find((value) => value && !isLegacySchoolName(value));

  return validName || DEFAULT_SCHOOL_NAME;
}
