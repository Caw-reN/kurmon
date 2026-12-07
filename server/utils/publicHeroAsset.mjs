import { createHash } from 'node:crypto';

const DATA_IMAGE_PATTERN = /^data:(image\/(?:png|jpeg|webp|gif|avif|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/i;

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
