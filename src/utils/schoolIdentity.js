export const DEFAULT_SCHOOL_NAME = 'SMK Karya Guna 2 Bekasi';

const LEGACY_SCHOOL_NAME_PATTERNS = [
  /\b(?:smk\s+negeri|smkn)\s*1\b/i,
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

export function getSchoolName(settings = {}, profile = settings?.schoolProfile) {
  return resolveSchoolName(
    profile?.nama_sekolah, profile?.namaSekolah, profile?.school_name, profile?.schoolName, profile?.name,
    settings?.schoolName, settings?.instansiName,
  );
}

export function normalizeSchoolProfile(profile, schoolName = getSchoolName({}, profile)) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return profile;
  const result = { ...profile };
  for (const key of ['nama_sekolah', 'namaSekolah', 'school_name', 'schoolName', 'name']) {
    if (isLegacySchoolName(result[key])) result[key] = schoolName;
  }
  return result;
}

export function normalizeSchoolBranding(settings, profile = settings?.schoolProfile) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return settings;
  const name = getSchoolName(settings, profile);
  const result = { ...settings };
  for (const key of ['schoolName', 'instansiName', 'kopSuratBaris3']) {
    if (isLegacySchoolName(result[key])) result[key] = name;
  }
  for (const key of ['siteTitle', 'appSubtitle', 'topRibbonLeftText', 'topRibbonRightText']) {
    if (typeof result[key] !== 'string') continue;
    for (const pattern of LEGACY_SCHOOL_NAME_PATTERNS) {
      result[key] = result[key].replace(new RegExp(pattern.source, 'gi'), name);
    }
  }
  if (settings.schoolProfile) result.schoolProfile = normalizeSchoolProfile(settings.schoolProfile, name);
  return result;
}
