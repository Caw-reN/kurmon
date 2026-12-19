import { getSchoolName, normalizeSchoolBranding } from './schoolIdentity.js';

const pxToMm = 25.4 / 96;
const number = (value, fallback, max) => Math.min(max, Math.max(0, Number.isFinite(Number(value ?? NaN)) ? Number(value) : fallback));
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
export function letterhead(settings = {}) {
  settings = normalizeSchoolBranding(settings);
  const profile = settings.schoolProfile || {};
  const banner = settings.useKopSuratGambar && settings.kopSuratGambar;
  const contact = [profile.telepon && 'Telp: '+profile.telepon, profile.website, profile.email].filter(Boolean).join(' | ');
  return {
    banner, logo: settings.kopSuratLogo || profile.logo_url || settings.logoUrl,
    lines: [settings.kopSuratBaris1, settings.kopSuratBaris2, settings.kopSuratBaris3 || getSchoolName(settings), settings.kopSuratAlamat || profile.alamat || profile.address, settings.kopSuratKontak || contact],
    top: number(settings.kopMarginTop,15,50), side: number(settings.kopMarginSide,20,50), bottom: number(settings.kopMarginBottom,15,50),
    logoSize: number(settings.kopLogoSize,72,180)*pxToMm, bannerHeight: number(settings.kopBannerHeight,130,300)*pxToMm,
    spacing: number(settings.kopSpacing,20,100)*pxToMm, align: settings.kopAlign === 'left' ? 'left' : 'center',
    divider: settings.kopDivider ?? (banner ? 'none' : 'double')
  };
}
export function printLetterhead(settings, orientation = 'landscape') {
  const h = letterhead(settings);
  const image = (src, style) => '<img alt="" src="'+escape(src)+'" style="display:block;'+style+'">';
  const border = ({double:'3px double', single:'1px solid', thick:'2px solid', dashed:'1px dashed'})[h.divider] || 'none';
  const portrait = orientation === 'portrait';
  const text = h.lines.map((line,i) => line ? '<div style="font-size:'+ (portrait ? [9,10,13,9,8] : [10,11,15,10,9])[i]+'px;font-weight:'+(i<3?700:400)+';line-height:1.25">'+escape(line)+'</div>' : '').join('');
  const logoSize = Math.min(h.logoSize, portrait ? 22 : 28);
  const logo = h.logo ? image(h.logo,'object-fit:contain;flex:none;width:'+logoSize+'mm;height:'+logoSize+'mm;') : '';
  const content = h.banner ? '<img alt="Kop sekolah" data-print-kop="banner" src="'+escape(h.banner)+'" style="display:block;object-fit:contain;width:100%;height:auto;max-height:'+Math.max(h.bannerHeight, 55)+'mm;">' : logo+'<div style="flex:1;min-width:0;text-align:'+h.align+';overflow-wrap:anywhere">'+text+'</div>';
  return '<header style="display:flex;align-items:center;gap:3mm;max-width:100%;break-inside:avoid;break-after:avoid;padding-bottom:2mm;border-bottom:'+border+';margin-bottom:'+h.spacing+'mm">'+content+'</header>';
}
export function printPageStyle(settings, orientation = 'landscape', paperSize = settings?.defaultPaperSize) {
  const h = letterhead(settings);
  const paper = paperSize === 'F4'
    ? (orientation === 'portrait' ? '215mm 330mm' : '330mm 215mm')
    : 'A4 '+orientation;
  return '@page{size:'+paper+';margin:'+h.top+'mm '+h.side+'mm '+h.bottom+'mm}@media print{body{margin:0!important}}';
}

export async function waitForPrintImages(documentRef) {
  const images = Array.from(documentRef?.images || []);
  await Promise.all(images.map(image => {
    if (image.complete) return Promise.resolve();
    if (typeof image.decode === 'function') return image.decode().catch(() => {});
    return new Promise(resolve => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }));
  for (const image of images) {
    if (image.getAttribute?.('data-print-kop') !== 'banner' || !image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 8_000_000) continue;
    try {
      const canvas = documentRef.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) continue;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
      for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        if (pixels[i + 3] > 20 && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 238) {
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
      if (right < left || bottom < top) continue;
      const pad = Math.round(Math.min(canvas.width, canvas.height) * 0.015);
      left = Math.max(0, left - pad); top = Math.max(0, top - pad);
      right = Math.min(canvas.width - 1, right + pad); bottom = Math.min(canvas.height - 1, bottom + pad);
      if (right - left + 1 > canvas.width * 0.95 && bottom - top + 1 > canvas.height * 0.95) continue;
      const cropped = documentRef.createElement('canvas');
      cropped.width = right - left + 1; cropped.height = bottom - top + 1;
      cropped.getContext('2d').drawImage(canvas, left, top, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
      image.src = cropped.toDataURL('image/png');
      await image.decode?.().catch(() => {});
    } catch { /* External images may block canvas reads; keep the original banner. */ }
  }
}
