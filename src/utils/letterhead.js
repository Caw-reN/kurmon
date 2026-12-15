const pxToMm = 25.4 / 96;
const number = (value, fallback, max) => Math.min(max, Math.max(0, Number.isFinite(Number(value ?? NaN)) ? Number(value) : fallback));
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
export function letterhead(settings = {}) {
  const profile = settings.schoolProfile || {};
  const banner = settings.useKopSuratGambar && settings.kopSuratGambar;
  const contact = [profile.telepon && 'Telp: '+profile.telepon, profile.website, profile.email].filter(Boolean).join(' | ');
  return {
    banner, logo: settings.kopSuratLogo || profile.logo_url || settings.logoUrl,
    lines: [settings.kopSuratBaris1, settings.kopSuratBaris2, settings.kopSuratBaris3 || profile.nama_sekolah || settings.schoolName || profile.schoolName, settings.kopSuratAlamat || profile.alamat || profile.address, settings.kopSuratKontak || contact],
    top: number(settings.kopMarginTop,15,50), side: number(settings.kopMarginSide,20,50), bottom: number(settings.kopMarginBottom,15,50),
    logoSize: number(settings.kopLogoSize,72,180)*pxToMm, bannerHeight: number(settings.kopBannerHeight,130,300)*pxToMm,
    spacing: number(settings.kopSpacing,20,100)*pxToMm, align: settings.kopAlign === 'left' ? 'left' : 'center',
    divider: settings.kopDivider ?? (banner ? 'none' : 'double')
  };
}
export function printLetterhead(settings, orientation = 'landscape') {
  const h = letterhead(settings);
  const image = (src, style) => '<img alt="" src="'+escape(src)+'" style="object-fit:contain;display:block;'+style+'">';
  const border = ({double:'3px double', single:'1px solid', thick:'2px solid', dashed:'1px dashed'})[h.divider] || 'none';
  const portrait = orientation === 'portrait';
  const text = h.lines.map((line,i) => line ? '<div style="font-size:'+ (portrait ? [9,10,13,9,8] : [10,11,15,10,9])[i]+'px;font-weight:'+(i<3?700:400)+';line-height:1.25">'+escape(line)+'</div>' : '').join('');
  const logoSize = Math.min(h.logoSize, portrait ? 22 : 28);
  const logo = h.logo ? image(h.logo,'flex:none;width:'+logoSize+'mm;height:'+logoSize+'mm;') : '';
  const content = h.banner ? image(h.banner,'width:100%;max-height:'+h.bannerHeight+'mm;') : logo+'<div style="flex:1;min-width:0;text-align:'+h.align+';overflow-wrap:anywhere">'+text+'</div>';
  return '<header style="display:flex;align-items:center;gap:3mm;max-width:100%;break-inside:avoid;break-after:avoid;padding-bottom:2mm;border-bottom:'+border+';margin-bottom:'+h.spacing+'mm">'+content+'</header>';
}
export function printPageStyle(settings, orientation = 'landscape') {
  const h = letterhead(settings);
  const paper = settings.defaultPaperSize === 'F4'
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
}
