import { createHash } from 'node:crypto';
import sharp from 'sharp';

const DATA_IMAGE_PATTERN = /^data:(image\/(?:png|jpeg|webp|gif|avif|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/i;
const optimizedAssets = new Map();

export async function optimizePublicImage(asset, width) {
  if (!width || asset.contentType === 'image/gif') return asset;
  const key = `${asset.version}:${width}`;
  if (!optimizedAssets.has(key)) {
    if (optimizedAssets.size >= 32) optimizedAssets.delete(optimizedAssets.keys().next().value);
    const rendering = sharp(asset.bytes, { limitInputPixels: 25_000_000 })
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer()
      .then(bytes => bytes.length < asset.bytes.length
        ? { ...asset, bytes, contentType: 'image/webp' }
        : asset)
      .catch(() => asset);
    optimizedAssets.set(key, rendering);
  }
  return optimizedAssets.get(key);
}

const brandingField = /^(logo(?:Url|WebUrl|MobileUrl)|kopSurat(?:Logo|Gambar)|faviconImage|partnerImage[1-9]\d*|serviceIconImage[1-8])$/;
const PUBLIC_HERO_URL_RE = /^\/api\/data\/public-hero\?v=[a-f0-9]{16}$/;
const PUBLIC_BRAND_URL_RE = /^\/api\/data\/public-brand-image\?field=([^&]+)&v=[a-f0-9]{16}$/;

export function publicBrandImageUrl(image, field) {
  if (typeof image !== 'string' || !image.startsWith('data:')) return image;
  const asset = getPublicHeroAsset(image);
  return asset ? `/api/data/public-brand-image?field=${encodeURIComponent(field)}&v=${asset.version}` : undefined;
}

export function readPublicBrandImage(settings, field) {
  if (!settings || typeof settings !== 'object') return undefined;
  if (field === 'settingsSchoolLogo') return settings.schoolProfile?.logo_url;
  if (brandingField.test(field)) return settings[field];
  const partner = /^partner\.(\d{1,3})$/.exec(field);
  return partner ? settings.mitraKerjasama?.[Number(partner[1])]?.image : undefined;
}

export function hasCompactBrandImageUrls(settings) {
  if (!settings || typeof settings !== 'object') return false;
  if (PUBLIC_HERO_URL_RE.test(settings.heroImage ?? '')) return true;
  if (PUBLIC_BRAND_URL_RE.test(settings.schoolProfile?.logo_url ?? '')) return true;
  for (const [field, value] of Object.entries(settings)) {
    if (brandingField.test(field) && PUBLIC_BRAND_URL_RE.test(value ?? '')) return true;
  }
  if (Array.isArray(settings.mitraKerjasama)) {
    for (const partner of settings.mitraKerjasama) {
      if (PUBLIC_BRAND_URL_RE.test(partner?.image ?? '')) return true;
    }
  }
  return false;
}

export function restoreCompactBrandSettings(incoming, stored) {
  if (!incoming || typeof incoming !== 'object' || !stored || typeof stored !== 'object') return incoming;
  const resolveBrandValue = (value, fallback) => {
    const match = PUBLIC_BRAND_URL_RE.exec(value ?? '');
    if (!match) return value;
    const field = decodeURIComponent(match[1]);
    return readPublicBrandImage(stored, field) ?? fallback ?? '';
  };
  if (PUBLIC_HERO_URL_RE.test(incoming.heroImage ?? '')) {
    incoming.heroImage = stored.heroImage ?? '';
  }
  for (const [field, value] of Object.entries(incoming)) {
    if (brandingField.test(field) && PUBLIC_BRAND_URL_RE.test(value ?? '')) {
      incoming[field] = resolveBrandValue(value, stored[field]);
    }
  }
  if (incoming.schoolProfile && PUBLIC_BRAND_URL_RE.test(incoming.schoolProfile.logo_url ?? '')) {
    incoming.schoolProfile = {
      ...incoming.schoolProfile,
      logo_url: resolveBrandValue(incoming.schoolProfile.logo_url, stored.schoolProfile?.logo_url),
    };
  }
  if (Array.isArray(incoming.mitraKerjasama)) {
    incoming.mitraKerjasama = incoming.mitraKerjasama.map((partner, index) => {
      if (!partner || !PUBLIC_BRAND_URL_RE.test(partner.image ?? '')) return partner;
      return {
        ...partner,
        image: resolveBrandValue(partner.image, stored.mitraKerjasama?.[index]?.image),
      };
    });
  }
  return incoming;
}

export function compactPublicSettings(settings = {}) {
  const result = { ...settings };
  const urls = new Map();
  for (const [field, value] of Object.entries(result)) {
    if (!brandingField.test(field) || typeof value !== 'string' || !value.startsWith('data:')) continue;
    if (field.startsWith('kopSurat') || field === 'faviconImage') {
      result[field] = publicBrandImageUrl(value, field);
    } else {
      if (!urls.has(value)) urls.set(value, publicBrandImageUrl(value, field));
      result[field] = urls.get(value);
    }
  }
  if (Array.isArray(result.mitraKerjasama)) {
    result.mitraKerjasama = result.mitraKerjasama.map((partner, index) => ({
      ...partner,
      image: publicBrandImageUrl(partner?.image, `partner.${index}`),
    }));
  }
  if (result.schoolProfile?.logo_url) {
    result.schoolProfile = { ...result.schoolProfile, logo_url: publicBrandImageUrl(result.schoolProfile.logo_url, 'settingsSchoolLogo') };
  }
  if (result.heroImage) result.heroImage = publicHeroUrl(result.heroImage);
  return result;
}

export function getPublicHeroAsset(heroImage) {
  if (typeof heroImage !== 'string') return null;
  const match = DATA_IMAGE_PATTERN.exec(heroImage);
  if (!match) return null;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) return null;
  const version = createHash('sha256').update(heroImage).digest('hex').slice(0, 16);
  return { bytes, contentType: match[1].toLowerCase(), version };
}

export function publicHeroUrl(heroImage) {
  if (typeof heroImage !== 'string') return heroImage;
  const match = DATA_IMAGE_PATTERN.exec(heroImage);
  if (!match || match[2].length > Math.ceil(10 * 1024 * 1024 * 4 / 3) + 2) return heroImage;
  const version = createHash('sha256').update(heroImage).digest('hex').slice(0, 16);
  return `/api/data/public-hero?v=${version}`;
}
