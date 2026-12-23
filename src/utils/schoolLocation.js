export const DEFAULT_SCHOOL_LAT = -6.2328;
export const DEFAULT_SCHOOL_LNG = 107.0292;

export function getSchoolLocation(settings = {}, profile = settings.schoolProfile) {
  const configured = [
    [settings.schoolLat, settings.schoolLng],
    [profile?.lat, profile?.lng],
  ];
  for (const [rawLat, rawLng] of configured) {
    if (!String(rawLat ?? '').trim() || !String(rawLng ?? '').trim()) continue;
    const latitude = Number(rawLat);
    const longitude = Number(rawLng);
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 &&
        (latitude !== 0 || longitude !== 0) &&
        !(latitude === -6.2 && longitude === 106.816666)) {
      return { latitude, longitude };
    }
  }
  return { latitude: DEFAULT_SCHOOL_LAT, longitude: DEFAULT_SCHOOL_LNG };
}
